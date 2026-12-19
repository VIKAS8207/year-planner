// Compact music / screen-time / search summaries that join a reflection's STATS block.
// Raw search queries never leave this module unless the user opted in, and then only redacted.
import { Listening, SearchQuery, UsageSession } from '../models.js';
import { musicStats } from './music.js';
import { searchStats } from './searches.js';
import { usageStats } from './usage.js';

const inRange = (field, from, to) => ({ [field]: { $gte: from, $lt: to } });
const names = (rows, key, n) => rows.slice(0, n).map((r) => r[key]);

export async function sourceStats({ from, to, settings, redact }) {
  const [listens, queries, sessions] = await Promise.all([
    Listening.find(inRange('ts', from, to)).lean(),
    SearchQuery.find(inRange('ts', from, to)).lean(),
    UsageSession.find(inRange('start', from, to)).lean(),
  ]);
  const out = { blindSpots: [] };
  if (listens.length) {
    const m = musicStats(listens);
    out.music = { hours: m.hours, plays: m.plays, topArtists: names(m.topArtists, 'artist', 5), lateNightShare: m.lateNightShare, skipRatio: m.skipRatio };
  }
  if (sessions.length) {
    const u = usageStats(sessions, { overrides: settings.usageCategories, from, to });
    out.usage = { hours: u.hours, topApps: u.topApps.slice(0, 5).map((a) => `${a.app} (${a.hours} h)`), deepWorkRatio: u.deepWorkRatio, coveragePct: u.coveragePct };
    if (u.coveragePct < 80) out.blindSpots.push(`The screen-time sampler recorded ${u.trackedDays} days, ${u.coveragePct}% of this period; app hours are a lower bound.`);
  }
  if (queries.length) {
    const s = searchStats(queries);
    out.searches = { total: s.total, topics: s.topics.slice(0, 5), lateNightShare: s.lateNightShare };
    if (settings.includeExactSearches) out.searches.topQueries = s.topQueries.slice(0, 5).map((t) => ({ q: redact(t.q), count: t.count }));
  }
  return out;
}
