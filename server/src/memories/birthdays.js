import { Birthday, CalEvent, FaceTag, Person, Photo } from '../models.js';
import { DAY_MS, isLeap, monthDayOf, startOfDay } from '../lib/dates.js';
import { normalizeKey } from '../lib/strings.js';

export { monthDayOf };
const MAX_NAME = 40;
// "Mom's birthday" | "Birthday: Mom" | "Mom birthday"
const PATTERNS = [/^(.+?)['’]s\s+birthday\b/i, /\bbirthday\s*[:\-–]\s*(.+)$/i, /^(.+?)\s+birthday\b/i];

const GENERIC = /^(happy|my|your|the|a|our|his|her|their)$/i; // "Happy birthday!" names nobody

export function birthdayName(summary) {
  for (const re of PATTERNS) {
    const name = re.exec(summary.trim())?.[1]?.trim();
    if (name && name.length <= MAX_NAME && !GENERIC.test(name)) return name;
  }
  return null;
}

export function detectBirthdays(events) {
  const found = new Map();
  for (const e of events) {
    const personName = birthdayName(e.summary);
    if (personName) found.set(`${personName.toLowerCase()}|${monthDayOf(e.start)}`, { personName, monthDay: monthDayOf(e.start) });
  }
  return [...found.values()];
}

// Whole days until the next occurrence of MM-DD (0 = today). Feb 29 falls on Feb 28 in non-leap years.
export function daysUntil(monthDay, from = new Date()) {
  const [m, d] = monthDay.split('-').map(Number);
  const today = startOfDay(from);
  const occurrence = (y) => new Date(y, m - 1, m === 2 && d === 29 && !isLeap(y) ? 28 : d);
  let next = occurrence(today.getFullYear());
  if (next < today) next = occurrence(today.getFullYear() + 1);
  return Math.round((next - today) / DAY_MS);
}

export async function syncBirthdays() {
  const found = detectBirthdays(await CalEvent.find({ summary: /birthday/i }, 'summary start').lean());
  if (!found.length) return 0;
  await Birthday.bulkWrite(found.map((b) => ({
    updateOne: { filter: b, update: { $setOnInsert: { ...b, source: 'calendar' } }, upsert: true },
  })));
  return found.length;
}

export async function upcomingBirthdays(windowDays = 30, from = new Date()) {
  return (await Birthday.find().lean())
    .map((b) => ({ ...b, inDays: daysUntil(b.monthDay, from) }))
    .filter((b) => b.inDays <= windowDays)
    .sort((a, b) => a.inDays - b.inDays);
}

// Batched albums for upcoming birthdays (3 queries total instead of 3 per birthday).
export async function birthdayAlbums(birthdays, from = new Date()) {
  if (!birthdays.length) return [];
  const year = from.getFullYear() - 1;
  const windows = birthdays.map((b) => {
    const [m, d] = b.monthDay.split('-').map(Number);
    return {
      key: normalizeKey(b.personName),
      from: new Date(year, m - 1, d - 1),
      to: new Date(year, m - 1, d + 2),
    };
  });
  const [photos, people] = await Promise.all([
    Photo.find({ $or: windows.map((w) => ({ takenAt: { $gte: w.from, $lt: w.to } })) }).sort({ takenAt: 1 }).lean(),
    Person.find({ normalized: { $in: [...new Set(windows.map((w) => w.key))] } }, 'normalized').lean(),
  ]);
  const personByKey = new Map(people.map((p) => [p.normalized, String(p._id)]));
  const personIds = people.map((p) => p._id);
  const tags = personIds.length ? await FaceTag.find({ person: { $in: personIds } }, 'photo person').lean() : [];
  const photosByPerson = new Map();
  for (const t of tags) {
    const pid = String(t.person);
    if (!photosByPerson.has(pid)) photosByPerson.set(pid, new Set());
    photosByPerson.get(pid).add(String(t.photo));
  }
  return birthdays.map((b, i) => {
    const w = windows[i];
    const windowPhotos = photos.filter((p) => p.takenAt >= w.from && p.takenAt < w.to);
    const tagged = photosByPerson.get(personByKey.get(w.key));
    if (!tagged) return { ...b, album: windowPhotos };
    const mine = windowPhotos.filter((p) => tagged.has(String(p._id)));
    return { ...b, album: mine.length ? mine : windowPhotos };
  });
}

// Photos from last year's birthday (±1 day). Narrowed to the person's tagged photos when tags exist.
export async function birthdayAlbum(birthday, from = new Date()) {
  const [row] = await birthdayAlbums([birthday], from);
  return row ? row.album : [];
}
