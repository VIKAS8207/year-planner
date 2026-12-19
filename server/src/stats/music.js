import { r1, hours, pct, deltaPct, isLateNight, longestDayStreak, emptyMatrix } from './util.js';

export const SKIP_MS = 30_000; // plays shorter than this count as skips
const BINGE_GAP_MS = 10 * 60_000;

function longestBingeHours(listens) {
  if (!listens.length) return 0;
  const sorted = [...listens].sort((a, b) => a.ts - b.ts);
  let best = 0, run = 0, prevEnd = null;
  for (const l of sorted) {
    const start = l.ts - l.msPlayed;
    run = prevEnd !== null && start - prevEnd <= BINGE_GAP_MS ? run + l.msPlayed : l.msPlayed;
    prevEnd = +l.ts;
    if (run > best) best = run;
  }
  return r1(hours(best));
}

function addAgg(map, key, msPlayed, meta) {
  const row = map.get(key);
  if (row) { row.count++; row.ms += msPlayed; }
  else map.set(key, { key, count: 1, ms: msPlayed, ...meta });
}

// Top n by play count, ties broken by time listened, then key.
const rankByPlaysAndMs = (map, n) => [...map.values()]
  .sort((a, b) => b.count - a.count || b.ms - a.ms || a.key.localeCompare(b.key))
  .slice(0, n)
  .map(({ key, count, ms, ...rest }) => ({ ...rest, plays: count, hours: r1(hours(ms)) }));

// listens: Listening docs for one period. prevListens: same length of time before it (for the delta).
export function musicStats(listens, prevListens = []) {
  let totalMs = 0, skips = 0, lateNight = 0;
  const byMonth = new Array(12).fill(0);
  const byHour = emptyMatrix();
  const trackMap = new Map();
  const artistMap = new Map();
  const albumMap = new Map();
  const skipMap = new Map();
  const dates = [];

  for (const l of listens) {
    const h = hours(l.msPlayed);
    totalMs += l.msPlayed;
    byMonth[l.ts.getMonth()] += h;
    byHour[l.ts.getDay()][l.ts.getHours()] += h;
    dates.push(l.ts);

    const trackKey = `${l.artist} - ${l.track}`;
    addAgg(trackMap, trackKey, l.msPlayed, { track: l.track, artist: l.artist });
    addAgg(artistMap, l.artist, l.msPlayed, { artist: l.artist });
    if (l.album) addAgg(albumMap, `${l.artist} - ${l.album}`, l.msPlayed, { album: l.album, artist: l.artist });
    if (l.msPlayed < SKIP_MS) {
      skips++;
      addAgg(skipMap, trackKey, l.msPlayed, { track: l.track, artist: l.artist });
    }
    if (isLateNight(l.ts)) lateNight++;
  }

  let prevMs = 0;
  for (const l of prevListens) prevMs += l.msPlayed;
  const totalHours = hours(totalMs);
  const prevHours = hours(prevMs);

  return {
    plays: listens.length,
    hours: r1(totalHours),
    deltaPct: deltaPct(totalHours, prevHours),
    uniqueTracks: trackMap.size,
    uniqueArtists: artistMap.size,
    skipRatio: pct(skips, listens.length),
    lateNightShare: pct(lateNight, listens.length),
    longestBingeHours: longestBingeHours(listens),
    longestStreakDays: longestDayStreak(dates),
    byMonth: byMonth.map(r1),
    byHour: byHour.map((row) => row.map(r1)),
    topTracks: rankByPlaysAndMs(trackMap, 10),
    topArtists: rankByPlaysAndMs(artistMap, 10),
    topAlbums: rankByPlaysAndMs(albumMap, 5),
    mostSkipped: [...skipMap.values()]
      .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key))
      .slice(0, 5)
      .map(({ track, artist, count }) => ({ track, artist, skips: count })),
  };
}
