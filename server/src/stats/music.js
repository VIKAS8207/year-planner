import { r1, hours, pct, deltaPct, isLateNight, topCounts, longestDayStreak, emptyMatrix } from './util.js';

export const SKIP_MS = 30_000; // plays shorter than this count as skips
const BINGE_GAP_MS = 10 * 60_000;

function longestBingeHours(listens) {
  const sorted = [...listens].sort((a, b) => a.ts - b.ts);
  let best = 0, run = 0, prevEnd = null;
  for (const l of sorted) {
    const start = l.ts - l.msPlayed;
    run = prevEnd !== null && start - prevEnd <= BINGE_GAP_MS ? run + l.msPlayed : l.msPlayed;
    prevEnd = +l.ts;
    best = Math.max(best, run);
  }
  return r1(hours(best));
}

// Top n by play count, ties broken by time listened.
const topBy = (listens, keyOf, n, label) => {
  const ms = new Map();
  for (const l of listens) ms.set(keyOf(l), (ms.get(keyOf(l)) || 0) + l.msPlayed);
  return topCounts(listens, keyOf, Infinity, label)
    .map((t) => ({ ...t, ms: ms.get(t.key) }))
    .sort((a, b) => b.count - a.count || b.ms - a.ms)
    .slice(0, n)
    .map(({ key, count, ms: played, ...rest }) => ({ ...rest, plays: count, hours: r1(hours(played)) }));
};

// listens: Listening docs for one period. prevListens: same length of time before it (for the delta).
export function musicStats(listens, prevListens = []) {
  const ms = listens.reduce((s, l) => s + l.msPlayed, 0);
  const byMonth = new Array(12).fill(0);
  const byHour = emptyMatrix();
  for (const l of listens) {
    byMonth[l.ts.getMonth()] += hours(l.msPlayed);
    byHour[l.ts.getDay()][l.ts.getHours()] += hours(l.msPlayed);
  }
  const prevHours = hours(prevListens.reduce((s, l) => s + l.msPlayed, 0));
  return {
    plays: listens.length,
    hours: r1(hours(ms)),
    deltaPct: deltaPct(hours(ms), prevHours),
    uniqueTracks: new Set(listens.map((l) => `${l.artist}-${l.track}`)).size,
    uniqueArtists: new Set(listens.map((l) => l.artist)).size,
    skipRatio: pct(listens.filter((l) => l.msPlayed < SKIP_MS).length, listens.length),
    lateNightShare: pct(listens.filter((l) => isLateNight(l.ts)).length, listens.length),
    longestBingeHours: longestBingeHours(listens),
    longestStreakDays: longestDayStreak(listens.map((l) => l.ts)),
    byMonth: byMonth.map(r1),
    byHour: byHour.map((row) => row.map(r1)),
    topTracks: topBy(listens, (l) => `${l.artist} - ${l.track}`, 10, (l) => ({ track: l.track, artist: l.artist })),
    topArtists: topBy(listens, (l) => l.artist, 10, (l) => ({ artist: l.artist })),
    topAlbums: topBy(listens.filter((l) => l.album), (l) => `${l.artist} - ${l.album}`, 5, (l) => ({ album: l.album, artist: l.artist })),
    mostSkipped: topCounts(listens.filter((l) => l.msPlayed < SKIP_MS), (l) => `${l.artist} - ${l.track}`, 5, (l) => ({ track: l.track, artist: l.artist })).map(({ key, count, ...t }) => ({ ...t, skips: count })),
  };
}
