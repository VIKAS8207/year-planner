import { Photo, CalEvent, Entry } from '../models.js';

const pad = (n) => String(n).padStart(2, '0');
export const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
export const localTz = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

// "MM-DD" keys that count as "this day" for `date`. A Feb 29 memory shows on Feb 28 in non-leap years.
export function monthDayKeys(date) {
  const keys = [`${pad(date.getMonth() + 1)}-${pad(date.getDate())}`];
  if (keys[0] === '02-28' && !isLeap(date.getFullYear())) keys.push('02-29');
  return keys;
}

const sameMonthDay = (field, keys, tz) => ({ $expr: { $in: [{ $dateToString: { format: '%m-%d', date: `$${field}`, timezone: tz } }, keys] } });

// Everything that happened on this calendar day in earlier years, grouped by year (newest first).
export async function onThisDay(date = new Date(), tz = localTz()) {
  const keys = monthDayKeys(date);
  const before = new Date(date.getFullYear(), 0, 1);
  const query = (field) => ({ [field]: { $lt: before }, ...sameMonthDay(field, keys, tz) });
  const [photos, events, entries] = await Promise.all([
    Photo.find(query('takenAt')).sort({ takenAt: 1 }).lean(),
    CalEvent.find(query('start')).sort({ start: 1 }).lean(),
    Entry.find(query('timestamp')).sort({ timestamp: 1 }).lean(),
  ]);
  const years = new Map();
  const bucket = (d) => years.get(d.getFullYear()) || years.set(d.getFullYear(), { year: d.getFullYear(), photos: [], events: [], entries: [] }).get(d.getFullYear());
  photos.forEach((p) => bucket(p.takenAt).photos.push(p));
  events.forEach((e) => bucket(e.start).events.push(e));
  entries.forEach((e) => bucket(e.timestamp).entries.push(e));
  return [...years.values()].sort((a, b) => b.year - a.year);
}
