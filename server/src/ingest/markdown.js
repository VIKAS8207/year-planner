import matter from 'gray-matter';
import crypto from 'node:crypto';

export const hashEntry = (ts, body) => crypto.createHash('sha1').update(`${ts.toISOString()}|${body.trim()}`).digest('hex');

const DATE_RE = /(\d{4})-(\d{2})-(\d{2})/;
const SECTION_RE = /^#{1,4}\s*(\d{4}-\d{2}-\d{2})\b[^\n]*$/gm;

const localNoon = (y, m, d) => new Date(Number(y), Number(m) - 1, Number(d), 12, 0, 0);
function toDate(v) {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

// One .md/.txt file -> 1..n entries. Supports Obsidian frontmatter and
// "## 2026-03-04" dated sections inside a single file.
export function parseMarkdown(text, { name = 'note.md', mtime = null, now = new Date() } = {}) {
  const fm = matter(text);
  const data = fm.data || {};
  const tags = [].concat(data.tags || data.tag || []).map((t) => String(t).replace(/^#/, ''));
  const baseTitle = data.title || name.replace(/\.[^.]+$/, '').split('/').pop();
  const sourceType = /\.txt$/i.test(name) ? 'text' : 'markdown';
  const mk = (ts, title, body, guessed) => {
    const text = body.trim();
    if (!text) return null;
    return { sourceType, sourcePath: name, timestamp: ts, title, body: text, tags, meta: guessed ? { dateGuessed: true } : {} };
  };

  const sections = [...fm.content.matchAll(SECTION_RE)];
  if (sections.length >= 2) {
    const out = [];
    sections.forEach((m, i) => {
      const [y, mo, d] = m[1].split('-');
      const body = fm.content.slice(m.index + m[0].length, sections[i + 1]?.index ?? undefined);
      const e = mk(localNoon(y, mo, d), `${baseTitle} · ${m[1]}`, body, false);
      if (e) out.push(e);
    });
    return out;
  }

  let ts = toDate(data.date || data.created || data.created_at);
  let guessed = false;
  if (!ts) {
    const m = name.match(DATE_RE);
    if (m) ts = localNoon(m[1], m[2], m[3]);
  }
  if (!ts) { ts = toDate(mtime) || now; guessed = true; }
  const e = mk(ts, baseTitle, fm.content, guessed);
  return e ? [e] : [];
}
