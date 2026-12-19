import { Birthday, CalEvent, FaceTag, Person, Photo } from '../models.js';
import { isLeap } from './onthisday.js';

const pad = (n) => String(n).padStart(2, '0');
const MAX_NAME = 40;
// "Mom's birthday" | "Birthday: Mom" | "Mom birthday"
const PATTERNS = [/^(.+?)['’]s\s+birthday\b/i, /\bbirthday\s*[:\-–]\s*(.+)$/i, /^(.+?)\s+birthday\b/i];

export const monthDayOf = (d) => `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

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

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

// Whole days until the next occurrence of MM-DD (0 = today). Feb 29 falls on Feb 28 in non-leap years.
export function daysUntil(monthDay, from = new Date()) {
  const [m, d] = monthDay.split('-').map(Number);
  const today = startOfDay(from);
  const occurrence = (y) => new Date(y, m - 1, m === 2 && d === 29 && !isLeap(y) ? 28 : d);
  let next = occurrence(today.getFullYear());
  if (next < today) next = occurrence(today.getFullYear() + 1);
  return Math.round((next - today) / 864e5);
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

// Photos from last year's birthday (±1 day). Narrowed to the person's tagged photos when tags exist.
export async function birthdayAlbum(birthday, from = new Date()) {
  const [m, d] = birthday.monthDay.split('-').map(Number);
  const year = from.getFullYear() - 1;
  const photos = await Photo.find({ takenAt: { $gte: new Date(year, m - 1, d - 1), $lt: new Date(year, m - 1, d + 2) } }).sort({ takenAt: 1 }).lean();
  const person = await Person.findOne({ normalized: birthday.personName.toLowerCase().replace(/\s+/g, ' ') }).lean();
  if (!person) return photos;
  const tagged = new Set((await FaceTag.distinct('photo', { person: person._id })).map(String));
  const mine = photos.filter((p) => tagged.has(String(p._id)));
  return mine.length ? mine : photos;
}
