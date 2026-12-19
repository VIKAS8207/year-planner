// Shared date/time helpers used across stats, ask, memories, ingest and AI modules.
import { TIME } from '../config.js';

export const DAY_MS = TIME.DAY_MS;
export const HOUR_MS = TIME.HOUR_MS;
export const MONTHS_LONG = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

const MONTH_YEAR_FMT = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' });
const SHORT_DATE_FMT = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' });
const MONTH_DAY_FMT = new Intl.DateTimeFormat('en', { month: 'long', day: 'numeric' });

export const pad2 = (n) => String(n).padStart(2, '0');
export const dayKey = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
export const monthKey = (d) => dayKey(d).slice(0, 7);
export const monthDayOf = (d) => `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
export const hm = (d) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
export const dayNumber = (d) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS);
export const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

export const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const localNoon = (y, m, d) => new Date(Number(y), Number(m) - 1, Number(d), 12, 0, 0);
export const atHour = (d, h = TIME.DEFAULT_DUE_HOUR) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h);
export const tomorrowAtHour = (now = new Date(), h = TIME.DEFAULT_DUE_HOUR) => atHour(addDays(now, 1), h);

export const formatMonthYear = (d) => MONTH_YEAR_FMT.format(d);
export const formatShortDate = (d) => SHORT_DATE_FMT.format(d);
export const formatMonthDay = (d) => MONTH_DAY_FMT.format(d);
export const inDateRange = (field, from, to) => ({ [field]: { $gte: from, $lt: to } });
