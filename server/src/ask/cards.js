import { Photo, Listening, Entry, CalEvent, SearchQuery, UsageSession } from '../models.js';
import { musicStats } from '../stats/music.js';
import { searchStats } from '../stats/searches.js';
import { usageStats } from '../stats/usage.js';
import { computeStats } from '../stats/compute.js';
import { getSettings } from '../settings.js';
import { containsRe } from '../lib/regex.js';
import { snippet } from '../stats/compute.js';
import { r1 } from '../stats/util.js';

// One retriever per source: (range, query) -> a typed card, or null when there is nothing to show.
// card = { id, type, title, count, unit, lines[], photos[], link:{ to, params } }. Retrieval is plain database reads: it never lies and never leaves the machine.

const PREVIEW = 5;
const PHOTO_PREVIEW = 8;
const inRange = (field, range) => (range ? { [field]: { $gte: range.from, $lt: range.to } } : {});

// Deep link: the page it opens applies the same window and filter, and shows them as a removable chip.
function link(to, range, query, extra = {}) {
  const params = { ...extra };
  if (range) Object.assign(params, { from: range.from.toISOString(), to: range.to.toISOString(), label: range.label });
  if (query) params.q = query;
  return { to, params };
}

const card = (id, title, count, unit, lines, linkTo, extra = {}) => ({ id, type: id, title, count, unit, lines, link: linkTo, ...extra });

export const RETRIEVERS = {
  async photos({ range }) {
    const filter = inRange('takenAt', range);
    const [items, count] = await Promise.all([Photo.find(filter).sort({ takenAt: -1 }).limit(PHOTO_PREVIEW).lean(), Photo.countDocuments(filter)]);
    if (!count) return null;
    return card('photos', 'Photos', count, count === 1 ? 'photo' : 'photos', [], link('/memories', range, '', { tab: 'Gallery' }),
      { photos: items.map((p) => ({ _id: p._id, takenAt: p.takenAt, guessed: p.takenAtSource === 'mtime' })) });
  },

  async music({ range, query }) {
    const filter = { ...inRange('ts', range), ...(query && { $or: [{ track: containsRe(query) }, { artist: containsRe(query) }, { album: containsRe(query) }] }) };
    const s = musicStats(await Listening.find(filter, 'ts track artist album msPlayed').lean());
    if (!s.plays) return null;
    return card('music', 'Music', s.hours, 'h listened', [
      ...s.topTracks.slice(0, PREVIEW).map((t, i) => `${i + 1}. ${t.track} · ${t.artist}`),
      `${s.plays.toLocaleString()} plays, ${s.uniqueArtists} artists`,
    ], link('/music', range, query));
  },

  async entries({ range, query }) {
    const filter = { ...inRange('timestamp', range), ...(query && { $text: { $search: query } }) };
    const [items, count] = await Promise.all([Entry.find(filter).sort({ timestamp: -1 }).limit(PREVIEW).lean(), Entry.countDocuments(filter)]);
    if (!count) return null;
    return card('entries', 'Journal', count, count === 1 ? 'entry' : 'entries', items.map((e) => `${e.title || 'Untitled'}: ${snippet(e.body, 90)}`), link('/timeline', range, query, { source: 'entries' }));
  },

  async events({ range, query }) {
    const filter = { ...inRange('start', range), ...(query && { summary: containsRe(query) }) };
    const items = await CalEvent.find(filter).sort({ start: -1 }).limit(2000).lean();
    if (!items.length) return null;
    const hours = r1(items.filter((e) => !e.allDay && e.end > e.start).reduce((h, e) => h + (e.end - e.start) / 36e5, 0));
    const counts = new Map();
    for (const e of items) counts.set(e.summary, (counts.get(e.summary) || 0) + 1);
    const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, PREVIEW).map(([name, n]) => (n > 1 ? `${name} ×${n}` : name));
    return card('events', 'Calendar', items.length, items.length === 1 ? 'event' : 'events', [...top, `${hours} h in timed events`], link('/timeline', range, query, { source: 'events' }));
  },

  async searches({ range, query }) {
    const filter = { ...inRange('ts', range), ...(query && { q: containsRe(query) }) };
    const s = searchStats(await SearchQuery.find(filter, 'q ts').lean());
    if (!s.total) return null;
    return card('searches', 'Searches', s.total, s.total === 1 ? 'search' : 'searches', s.topQueries.slice(0, PREVIEW).map((q) => `${q.q}${q.count > 1 ? ` ×${q.count}` : ''}`), link('/searches', range, query));
  },

  async usage({ range }) {
    const settings = await getSettings();
    const sessions = await UsageSession.find(inRange('start', range), 'app start end').lean();
    const s = usageStats(sessions, { overrides: settings.usageCategories, ...(range && { from: range.from, to: range.to }) });
    if (!s.hours) return null;
    return card('usage', 'Screen time', s.hours, 'h tracked', s.topApps.slice(0, PREVIEW).map((a) => `${a.app} · ${a.hours} h (${a.category})`), link('/focus', range, ''));
  },

  async stats({ range }) {
    const [entries, events] = await Promise.all([Entry.find(inRange('timestamp', range), 'ref timestamp title body tags meta').lean(), CalEvent.find(inRange('start', range), 'summary start end allDay').lean()]);
    if (!entries.length && !events.length) return null;
    let minTs = Infinity;
    for (const e of entries) if (+e.timestamp < minTs) minTs = +e.timestamp;
    for (const e of events) if (+e.start < minTs) minTs = +e.start;
    const from = range?.from ?? new Date(minTs);
    const to = range?.to ?? new Date();
    const s = computeStats(entries, events, { from, to });
    const lines = [`${s.calendar.hours} h in meetings (${s.calendar.hoursPerWeek} h/week) [S]`, `${s.calendar.lateEveningShare}% of meetings start after 18:00 [S]`, `${s.journal.entries} journal entries, ${s.journal.words.toLocaleString()} words [S]`];
    if (s.calendar.busiestWeeks[0]) lines.push(`Busiest week: ${s.calendar.busiestWeeks[0].week}, ${s.calendar.busiestWeeks[0].hours} h [S]`);
    return card('stats', 'Numbers', s.calendar.hours, 'h in meetings', lines, link('/timeline', range, ''));
  },
};

// Headline numbers for one window, used by compare. Uses counts and projections to avoid loading full documents.
async function summarise(range) {
  const [entryCount, events, listens, searchCount, sessions] = await Promise.all([
    Entry.countDocuments(inRange('timestamp', range)),
    CalEvent.find(inRange('start', range), 'start end allDay').lean(),
    Listening.find(inRange('ts', range), 'msPlayed').lean(),
    SearchQuery.countDocuments(inRange('ts', range)),
    UsageSession.find(inRange('start', range), 'start end').lean(),
  ]);
  let timed = 0, late = 0, eventMs = 0;
  for (const e of events) {
    const dur = e.end - e.start;
    if (!e.allDay && dur > 0 && dur <= 12 * 36e5) {
      timed++;
      eventMs += dur;
      if (e.start.getHours() >= 18) late++;
    }
  }
  let listenMs = 0;
  for (const l of listens) listenMs += l.msPlayed;
  let usageMs = 0;
  for (const s of sessions) usageMs += s.end - s.start;
  return {
    'Meeting hours': r1(eventMs / 36e5),
    'Late-evening meetings (%)': timed ? Math.round((late / timed) * 100) : 0,
    'Journal entries': entryCount,
    'Hours listened': r1(listenMs / 36e5),
    Searches: searchCount,
    'Screen hours': r1(usageMs / 36e5),
  };
}

const change = (a, b) => (b > 0 ? Math.round(((a - b) / b) * 100) : null);

// Two windows side by side. Retrieval only: every number comes straight from the database.
export async function compareCard(a, b) {
  const [sa, sb] = await Promise.all([summarise(a), summarise(b)]);
  const rows = Object.keys(sa).map((metric) => ({ metric, a: sa[metric], b: sb[metric], deltaPct: change(sa[metric], sb[metric]) }));
  return { id: 'compare', type: 'compare', title: 'Comparison', count: rows.length, unit: 'metrics', lines: [], rows, labels: [a.label, b.label], link: link('/timeline', a, '') };
}
