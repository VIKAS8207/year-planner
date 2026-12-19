import { r1, hours, deltaPct, dayNumber, emptyMatrix } from './util.js';

export const DEFAULT_CATEGORIES = {
  'visual studio code': 'Dev', code: 'Dev', cursor: 'Dev', xcode: 'Dev', terminal: 'Dev', iterm2: 'Dev', 'intellij idea': 'Dev',
  slack: 'Comms', mail: 'Comms', messages: 'Comms', 'microsoft teams': 'Comms', 'zoom.us': 'Comms', discord: 'Comms', whatsapp: 'Comms',
  notes: 'Writing', obsidian: 'Writing', pages: 'Writing', notion: 'Writing', 'microsoft word': 'Writing',
  safari: 'Browsing', 'google chrome': 'Browsing', arc: 'Browsing', firefox: 'Browsing',
  youtube: 'Video', vlc: 'Video', 'quicktime player': 'Video', spotify: 'Video',
  twitter: 'Social', instagram: 'Social', reddit: 'Social',
};
const DEEP = new Set(['Dev', 'Writing']);
const SHALLOW = new Set(['Comms', 'Social']);

export const categoryOf = (app, overrides = {}) => {
  const key = app.toLowerCase();
  if (Object.hasOwn(overrides, key)) return overrides[key];
  return Object.hasOwn(DEFAULT_CATEGORIES, key) ? DEFAULT_CATEGORIES[key] : 'Other';
};

const sessionHours = (s) => hours(s.end - s.start);

// sessions: UsageSession docs in the period. Honest about gaps: coverage = days with any samples / days in span.
export function usageStats(sessions, { overrides = {}, prev = [], from, to } = {}) {
  const categories = Object.keys(overrides).length ? { ...DEFAULT_CATEGORIES, ...overrides } : DEFAULT_CATEGORIES;
  const resolveCategory = (app) => {
    const k = app.toLowerCase();
    return Object.hasOwn(categories, k) ? categories[k] : 'Other';
  };
  const byApp = new Map(), byCategory = new Map(), monthly = Array.from({ length: 12 }, () => ({ deep: 0, shallow: 0 }));
  const byHour = new Array(24).fill(0);
  const heat = emptyMatrix();
  const days = new Set();
  for (const s of sessions) {
    const h = sessionHours(s), cat = resolveCategory(s.app);
    byApp.set(s.app, (byApp.get(s.app) || 0) + h);
    byCategory.set(cat, (byCategory.get(cat) || 0) + h);
    byHour[s.start.getHours()] += h;
    heat[s.start.getDay()][s.start.getHours()] += h;
    if (DEEP.has(cat)) monthly[s.start.getMonth()].deep += h;
    if (SHALLOW.has(cat)) monthly[s.start.getMonth()].shallow += h;
    days.add(dayNumber(s.start));
  }
  const total = [...byApp.values()].reduce((a, b) => a + b, 0);
  const prevTotal = prev.reduce((a, s) => a + sessionHours(s), 0);
  const spanDays = from && to ? Math.max(1, Math.round((Math.min(to, Date.now()) - from) / 864e5)) : days.size;
  const deep = monthly.reduce((a, m) => a + m.deep, 0), shallow = monthly.reduce((a, m) => a + m.shallow, 0);
  return {
    hours: r1(total),
    deltaPct: deltaPct(total, prevTotal),
    trackedDays: days.size,
    coveragePct: Math.min(100, Math.round((days.size / spanDays) * 100)),
    deepWorkRatio: deep + shallow ? Math.round((deep / (deep + shallow)) * 100) : null,
    topApps: [...byApp].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([app, h]) => ({ app, hours: r1(h), category: resolveCategory(app) })),
    byCategory: [...byCategory].sort((a, b) => b[1] - a[1]).map(([category, h]) => ({ category, hours: r1(h) })),
    byHour: byHour.map(r1),
    heat: heat.map((row) => row.map(r1)),
    deepWorkByMonth: monthly.map((m) => (m.deep + m.shallow ? Math.round((m.deep / (m.deep + m.shallow)) * 100) : null)),
  };
}
