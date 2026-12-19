// Shared client date constants and cached Intl.DateTimeFormat instances.
// Reusing formatters avoids allocating a new Intl object on every list row or render.

export const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const YEARS_BACK = 6;
export const GALLERY_YEARS_BACK = 12;

const FMT_DATE = new Intl.DateTimeFormat('en', { year: 'numeric', month: 'short', day: 'numeric' });
const FMT_DAY = new Intl.DateTimeFormat('en', { weekday: 'long', month: 'long', day: 'numeric' });
const FMT_TIME = new Intl.DateTimeFormat('en', { hour: '2-digit', minute: '2-digit' });
const FMT_MONTH_YEAR = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' });
const FMT_DATE_TIME = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' });

export const pad2 = (n) => String(n).padStart(2, '0');
export const fmtDate = (d) => FMT_DATE.format(new Date(d));
export const fmtDay = (d) => FMT_DAY.format(new Date(d));
export const fmtTime = (d) => FMT_TIME.format(new Date(d));
export const fmtMonthYear = (d) => FMT_MONTH_YEAR.format(new Date(d));
export const fmtDateTime = (d) => FMT_DATE_TIME.format(new Date(d));

export const isoDate = (d = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
export const toLocalInput = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
export const tomorrowNineAm = (now = new Date()) => {
  const d = new Date(now);
  d.setDate(d.getDate() + 1);
  d.setHours(9, 0, 0, 0);
  return d;
};
export const mondayOfThisWeek = (now = new Date()) => {
  const d = new Date(now);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  d.setHours(0, 0, 0, 0);
  return d;
};
