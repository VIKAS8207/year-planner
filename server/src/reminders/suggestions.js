import { Entry, Person, Reminder, SearchQuery } from '../models.js';
import { upcomingBirthdays } from '../memories/birthdays.js';
import { topCounts } from '../stats/util.js';

export const BIRTHDAY_WINDOW_DAYS = 7;
export const SEARCH_WINDOW_DAYS = 30;
export const SEARCH_REPEATS = 4;

const nineAm = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 9);
const tomorrowNineAm = (now) => nineAm(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));

// Pure rules: turn local facts into suggestions. `existing` holds link ids that already have a reminder.
export function buildSuggestions({ birthdays, guessedDates, repeatedSearches, unnamedPeople, existing, now = new Date() }) {
  const out = [];
  for (const b of birthdays) {
    const when = b.inDays === 0 ? 'is today' : b.inDays === 1 ? 'is tomorrow' : `is in ${b.inDays} days`;
    const due = new Date(now.getFullYear(), now.getMonth(), now.getDate() + Math.max(0, b.inDays - 1));
    out.push({ id: `birthday:${b.personName}:${b.monthDay}`, type: 'birthday', text: `${b.personName}'s birthday ${when}: send wishes or a gift?`, dueAt: b.inDays === 0 ? now : nineAm(due) });
  }
  if (guessedDates > 0) out.push({ id: 'entry:guessed-dates', type: 'entry', text: `${guessedDates} journal entries have guessed dates: fix them so reflections are accurate`, dueAt: tomorrowNineAm(now) });
  for (const s of repeatedSearches) out.push({ id: `search:${s.q}`, type: 'search', text: `You searched "${s.q}" ${s.count}× this month: turn it into a reminder?`, dueAt: tomorrowNineAm(now) });
  if (unnamedPeople > 0) out.push({ id: 'photo:unnamed-people', type: 'photo', text: `${unnamedPeople} people in your photos are still unnamed`, dueAt: tomorrowNineAm(now) });
  return out.filter((s) => !existing.has(s.id)).map(({ id, type, ...s }) => ({ ...s, link: { type, id } }));
}

export async function loadSuggestions(now = new Date()) {
  const since = new Date(now.getTime() - SEARCH_WINDOW_DAYS * 864e5);
  const [birthdays, guessedDates, recent, unnamedPeople, existing] = await Promise.all([
    upcomingBirthdays(BIRTHDAY_WINDOW_DAYS, now),
    Entry.countDocuments({ 'meta.dateGuessed': true }),
    SearchQuery.find({ ts: { $gte: since } }, 'q').lean(),
    Person.countDocuments({ provisional: true }),
    Reminder.distinct('link.id'),
  ]);
  const repeatedSearches = topCounts(recent, (s) => s.q.toLowerCase().trim(), 3).filter((s) => s.count >= SEARCH_REPEATS).map((s) => ({ q: s.key, count: s.count }));
  return buildSuggestions({ birthdays, guessedDates, repeatedSearches, unnamedPeople, existing: new Set(existing), now });
}
