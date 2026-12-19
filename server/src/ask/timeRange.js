// Deterministic natural-language date ranges. No LLM: "last year march" must always mean the same thing.
// parseTimeRange(text, now, { future }) -> { from, to, label } | null   (to is exclusive)

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MONTH_RES = MONTHS.map((name) => new RegExp(`\\b${name}\\b`));
const MAY_CONTEXT_RE = /\b(?:in|of|during|from|last|this|next|early|late|mid)\s+may\b|\bmay\s+(?:19|20)\d{2}\b|\bmay\s+(?:last|this)\b/;
const ABBR = { jan: 0, feb: 1, apr: 3, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 }; // "mar" and "may" are too ambiguous as abbreviations
const ABBR_RE = /\b(jan|feb|apr|jun|jul|aug|sept?|oct|nov|dec)\b/;
const SEASONS = { spring: [2, 3], summer: [5, 3], autumn: [8, 3], fall: [8, 3], winter: [11, 3] }; // [start month, length in months]
const DAY = 864e5;

const label = (from, to) => {
  const last = new Date(to.getTime() - 1);
  const month = (d) => d.toLocaleString('en', { month: 'long', year: 'numeric' });
  if (from.getDate() === 1 && to.getDate() === 1 && (to.getMonth() - from.getMonth() + 12 * (to.getFullYear() - from.getFullYear())) === 1) return month(from);
  if (from.getMonth() === 0 && from.getDate() === 1 && to.getMonth() === 0 && to.getDate() === 1 && to.getFullYear() - from.getFullYear() === 1) return String(from.getFullYear());
  const short = (d) => d.toLocaleString('en', { month: 'short', day: 'numeric', year: 'numeric' });
  return `${short(from)} – ${short(last)}`;
};
const range = (from, to, text) => ({ from, to, label: text || label(from, to) });
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const monthRange = (y, m) => range(new Date(y, m, 1), new Date(y, m + 1, 1));

export const monthIndexIn = (t) => {
  for (let i = 0; i < MONTHS.length; i++) {
    if (MONTH_RES[i].test(t)) {
      if (i === 4 && !MAY_CONTEXT_RE.test(t)) continue; // "may I see…" is not a month
      return i;
    }
  }
  const abbr = ABBR_RE.exec(t);
  return abbr ? ABBR[abbr[1]] : -1;
};

const explicitYear = (t) => { const m = /\b((?:19|20)\d{2})\b/.exec(t); return m ? Number(m[1]) : null; };

// Most recent occurrence of a month that has already started.
function recentMonth(m, now) {
  const y = m > now.getMonth() ? now.getFullYear() - 1 : now.getFullYear();
  return monthRange(y, m);
}

function parseCore(t, now) {
  const today = startOfDay(now);
  let m;

  if ((m = /\b((?:19|20)\d{2})-(0[1-9]|1[0-2])\b/.exec(t))) return monthRange(+m[1], +m[2] - 1);

  if ((m = /\bq([1-4])(?:\s*,?\s*((?:19|20)\d{2}))?\b/.exec(t))) {
    const q = +m[1] - 1;
    let y = m[2] ? +m[2] : now.getFullYear();
    if (!m[2] && new Date(y, q * 3, 1) > now) y -= 1;
    return range(new Date(y, q * 3, 1), new Date(y, q * 3 + 3, 1), `Q${q + 1} ${y}`);
  }

  if ((m = /\b(spring|summer|autumn|fall|winter)\b(?:\s*((?:19|20)\d{2}))?/.exec(t))) {
    const [sm, len] = SEASONS[m[1]];
    let y = m[2] ? +m[2] : now.getFullYear();
    if (!m[2] && new Date(y, sm, 1) > now) y -= 1;
    return range(new Date(y, sm, 1), new Date(y, sm + len, 1), `${m[1][0].toUpperCase()}${m[1].slice(1)} ${y}`);
  }

  const mi = monthIndexIn(t);
  if (mi >= 0) {
    const y = explicitYear(t);
    if (y) return monthRange(y, mi);
    if (/\blast year\b/.test(t)) return monthRange(now.getFullYear() - 1, mi);
    if (/\bthis year\b/.test(t)) return monthRange(now.getFullYear(), mi);
    return recentMonth(mi, now);
  }

  if (/\bon this day\b|\bbirthday week\b/.test(t)) return range(addDays(today, -3), addDays(today, 4), 'Around today');
  if (/\btoday\b/.test(t)) return range(today, addDays(today, 1), 'Today');
  if (/\byesterday\b/.test(t)) return range(addDays(today, -1), today, 'Yesterday');
  if ((m = /\b(?:past|last|previous)\s+(\d{1,3})\s+days?\b/.exec(t))) return range(addDays(today, -Number(m[1])), addDays(today, 1), `Past ${m[1]} days`);
  const monday = addDays(today, -((today.getDay() + 6) % 7));
  if (/\blast week\b/.test(t)) return range(addDays(monday, -7), monday, 'Last week');
  if (/\bthis week\b/.test(t)) return range(monday, addDays(monday, 7), 'This week');
  if (/\blast month\b/.test(t)) return monthRange(now.getFullYear(), now.getMonth() - 1);
  if (/\bthis month\b/.test(t)) return monthRange(now.getFullYear(), now.getMonth());
  if (/\blast year\b/.test(t)) return range(new Date(now.getFullYear() - 1, 0, 1), new Date(now.getFullYear(), 0, 1), String(now.getFullYear() - 1));
  if (/\bthis year\b/.test(t)) return range(new Date(now.getFullYear(), 0, 1), new Date(now.getFullYear() + 1, 0, 1), String(now.getFullYear()));
  const y = explicitYear(t);
  if (y) return range(new Date(y, 0, 1), new Date(y + 1, 0, 1), String(y));
  return null;
}

// Forward-looking phrases ("next week", "next month") only make sense for plans.
function parseNext(t, now) {
  const today = startOfDay(now);
  const monday = addDays(today, -((today.getDay() + 6) % 7));
  if (/\bnext week\b/.test(t)) return range(addDays(monday, 7), addDays(monday, 14), 'Next week');
  if (/\bnext month\b/.test(t)) return monthRange(now.getFullYear(), now.getMonth() + 1);
  if (/\bnext year\b/.test(t)) return range(new Date(now.getFullYear() + 1, 0, 1), new Date(now.getFullYear() + 2, 0, 1), String(now.getFullYear() + 1));
  const m = /\bnext\s+(\w+)/.exec(t);
  if (m) { const mi = monthIndexIn(m[1]); if (mi >= 0) return monthRange(mi > now.getMonth() ? now.getFullYear() : now.getFullYear() + 1, mi); }
  return null;
}

const shiftYears = (r, n) => range(new Date(r.from.getFullYear() + n, r.from.getMonth(), r.from.getDate()), new Date(r.to.getFullYear() + n, r.to.getMonth(), r.to.getDate()));

export function parseTimeRange(text, now = new Date(), { future = false } = {}) {
  const t = String(text).toLowerCase();
  const next = parseNext(t, now);
  if (next) return next;
  const r = parseCore(t, now);
  if (!r || !future) return r;
  // Planning looks ahead: "a better March" means the coming March, not the one that already happened.
  let shifted = r, guard = 0;
  while (shifted.to <= now && guard++ < 50) shifted = shiftYears(shifted, 1);
  return shifted === r ? r : range(shifted.from, shifted.to, label(shifted.from, shifted.to));
}

export const DEFAULT_PLAN_DAYS = 14;
export const defaultPlanRange = (now = new Date()) => range(startOfDay(now), addDays(startOfDay(now), DEFAULT_PLAN_DAYS), `Next ${DEFAULT_PLAN_DAYS} days`);
export const dayMs = DAY;
