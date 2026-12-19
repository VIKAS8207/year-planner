// Small helpers shared by the music, search and usage stats.
export const pad2 = (n) => String(n).padStart(2, '0');
export const r1 = (n) => Math.round(n * 10) / 10;
export const hours = (ms) => ms / 36e5;
export const pct = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0);
export const deltaPct = (cur, prev) => (prev > 0 ? Math.round(((cur - prev) / prev) * 100) : null);
export const dayNumber = (d) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
export const LATE_NIGHT_FROM = 0;
export const LATE_NIGHT_TO = 5; // hours [0, 5) count as late night

export const isLateNight = (d) => d.getHours() >= LATE_NIGHT_FROM && d.getHours() < LATE_NIGHT_TO;

// Count items by key and return the top n as [{ key, count, ...extra }].
export function topCounts(items, keyOf, n, extra = () => ({})) {
  const map = new Map();
  for (const it of items) {
    const k = keyOf(it);
    const cur = map.get(k) || { key: k, count: 0, sample: it };
    cur.count++;
    map.set(k, cur);
  }
  return [...map.values()].sort((a, b) => b.count - a.count || String(a.key).localeCompare(String(b.key))).slice(0, n).map(({ key, count, sample }) => ({ key, count, ...extra(sample) }));
}

// Longest run of consecutive days present in an iterable of Dates.
export function longestDayStreak(dates) {
  const days = [...new Set(dates.map(dayNumber))].sort((a, b) => a - b);
  let best = 0, run = 0;
  days.forEach((n, i) => { run = i && n - days[i - 1] === 1 ? run + 1 : 1; best = Math.max(best, run); });
  return best;
}

export const emptyMatrix = () => Array.from({ length: 7 }, () => new Array(24).fill(0)); // [weekday][hour]
