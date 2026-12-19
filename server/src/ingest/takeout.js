// Google Takeout > My Activity > Search: JSON array of { header, title, time }.
export const looksLikeTakeout = (rows) => Array.isArray(rows) && rows.length > 0 && 'title' in rows[0] && 'time' in rows[0];

const PREFIX = /^Searched for /i;
const NOT_A_SEARCH = /^(Visited|Viewed|Used|Watched) /i; // other activity that Takeout files under "Search"

export function parseTakeoutRows(rows) {
  const out = [];
  for (const r of rows) {
    const title = String(r.title || '');
    if (NOT_A_SEARCH.test(title) || (r.header !== 'Search' && !PREFIX.test(title))) continue;
    const q = title.replace(PREFIX, '').trim();
    const ts = new Date(r.time);
    if (!q || Number.isNaN(ts.getTime())) continue;
    out.push({ q, ts, key: `${ts.toISOString()}|${q.toLowerCase()}` });
  }
  return out;
}

export function assertNotHtml(text) {
  if (/^\s*</.test(text)) throw new Error('This looks like HTML. In Google Takeout choose "My Activity", set the format to JSON, and select only Search.');
}
