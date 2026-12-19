import path from 'node:path';
import AdmZip from 'adm-zip';
import { Entry, CalEvent, Listening, SearchQuery, ImportLog, reserveRefs } from '../models.js';
import { parseIcs } from './ics.js';
import { parseMarkdown, hashEntry } from './markdown.js';
import { parseDayOne } from './dayone.js';
import { looksLikeSpotify, parseSpotifyRows, parseSpotifyCsv } from './spotify.js';
import { looksLikeTakeout, parseTakeoutRows, assertNotHtml } from './takeout.js';

const CHUNK = 5000;
// One row per importable collection: where it lives and which field dedupes it.
const KINDS = [
  { name: 'entries', Model: Entry, id: 'hash', refPrefix: 'E' },
  { name: 'events', Model: CalEvent, id: 'key', refPrefix: 'V' },
  { name: 'listens', Model: Listening, id: 'key' },
  { name: 'searches', Model: SearchQuery, id: 'key' },
];
const chunks = (arr) => Array.from({ length: Math.ceil(arr.length / CHUNK) }, (_, i) => arr.slice(i * CHUNK, (i + 1) * CHUNK));

// ---- parsing --------------------------------------------------------------
function parseJson(buffer, name, res) {
  const json = JSON.parse(buffer.toString('utf8'));
  if (looksLikeSpotify(json)) {
    const listens = parseSpotifyRows(json);
    res.listens.push(...listens);
    res.files.push({ name, kind: 'spotify', listens: listens.length });
  } else if (looksLikeTakeout(json)) {
    const searches = parseTakeoutRows(json);
    res.searches.push(...searches);
    res.files.push({ name, kind: 'takeout', searches: searches.length });
  } else {
    const entries = parseDayOne(json, { name });
    if (!entries) throw new Error('Unrecognised JSON: expected a Day One export, Spotify streaming history, or Google Takeout search activity');
    res.entries.push(...entries);
    res.files.push({ name, kind: 'dayone', entries: entries.length });
  }
}

// Dispatch uploaded files ({ name, buffer }) to the right parser. Zips are unpacked.
export function parseUploads(files) {
  const res = { entries: [], events: [], listens: [], searches: [], skipped: [], files: [] };
  const handle = (name, buffer, mtime) => {
    const base = path.basename(name);
    const ext = path.extname(base).toLowerCase();
    if (base.startsWith('.') || name.includes('/.') || name.startsWith('__MACOSX')) return;
    try {
      if (ext === '.ics') {
        const events = parseIcs(buffer.toString('utf8'), { calendarName: base.replace(/\.ics$/i, '') });
        res.events.push(...events);
        res.files.push({ name, kind: 'ics', events: events.length });
      } else if (['.md', '.markdown', '.txt'].includes(ext)) {
        const entries = parseMarkdown(buffer.toString('utf8'), { name, mtime });
        res.entries.push(...entries);
        res.files.push({ name, kind: 'journal', entries: entries.length });
      } else if (ext === '.json') {
        const text = buffer.toString('utf8');
        assertNotHtml(text);
        parseJson(buffer, name, res);
      } else if (ext === '.csv') {
        const listens = parseSpotifyCsv(buffer.toString('utf8'));
        res.listens.push(...listens);
        res.files.push({ name, kind: 'spotify', listens: listens.length });
      } else if (ext === '.html') {
        assertNotHtml(buffer.toString('utf8'));
      } else if (ext === '.zip') {
        for (const z of new AdmZip(buffer).getEntries()) {
          if (!z.isDirectory && !z.entryName.includes('.obsidian/')) handle(`${name}/${z.entryName}`, z.getData(), z.header.time);
        }
      } else {
        res.skipped.push({ name, reason: `Unsupported file type ${ext || '(none)'}` });
      }
    } catch (e) {
      res.skipped.push({ name, reason: e.message });
    }
  };
  for (const f of files) handle(f.name, f.buffer, f.mtime);
  for (const e of res.entries) e.hash = hashEntry(e.timestamp, e.body);
  return res;
}

// ---- dedupe against the database -----------------------------------------
async function findFresh(parsed) {
  const out = {};
  for (const { name, Model, id } of KINDS) {
    const unique = [...new Map(parsed[name].map((r) => [r[id], r])).values()];
    const existing = new Set();
    for (const ids of chunks(unique.map((r) => r[id]))) {
      (await Model.find({ [id]: { $in: ids } }, id).lean()).forEach((d) => existing.add(d[id]));
    }
    out[name] = { found: parsed[name].length, fresh: unique.filter((r) => !existing.has(r[id])) };
  }
  return out;
}

const countsOf = (fresh) => Object.fromEntries(Object.entries(fresh).map(([k, v]) => [k, { found: v.found, new: v.fresh.length, duplicates: v.found - v.fresh.length }]));

export async function previewImport(parsed) {
  const fresh = await findFresh(parsed);
  return {
    files: parsed.files,
    skipped: parsed.skipped,
    ...countsOf(fresh),
    guessedDates: parsed.entries.filter((e) => e.meta?.dateGuessed).length,
    sample: fresh.entries.fresh.slice(0, 5).map((e) => ({ timestamp: e.timestamp, title: e.title, words: e.body.split(/\s+/).length })),
    sampleEvents: fresh.events.fresh.slice(0, 5).map((e) => ({ start: e.start, summary: e.summary })),
  };
}

export async function commitImport(parsed, name = 'upload') {
  const fresh = await findFresh(parsed);
  const imported = {};
  let duplicates = 0;
  for (const { name: kind, Model, refPrefix } of KINDS) {
    const rows = fresh[kind].fresh;
    const refs = refPrefix ? await reserveRefs(refPrefix, rows.length) : [];
    for (const [i, batch] of chunks(rows).entries()) {
      await Model.insertMany(refPrefix ? batch.map((r, j) => ({ ...r, ref: refs[i * CHUNK + j] })) : batch, { ordered: false });
    }
    imported[kind] = rows.length;
    duplicates += fresh[kind].found - rows.length;
  }
  const log = await ImportLog.create({
    kind: [...new Set(parsed.files.map((f) => f.kind))].join('+') || 'none',
    name, entryCount: imported.entries, eventCount: imported.events, listenCount: imported.listens, searchCount: imported.searches,
    skipped: parsed.skipped.length + duplicates,
  });
  return { imported, log };
}

export async function addManualEntry({ title = '', body, timestamp, tags = [] }) {
  const ts = timestamp ? new Date(timestamp) : new Date();
  if (!body?.trim()) throw Object.assign(new Error('Entry body is empty'), { status: 400 });
  if (Number.isNaN(ts.getTime())) throw Object.assign(new Error('Invalid date'), { status: 400 });
  const hash = hashEntry(ts, body);
  const dup = await Entry.findOne({ hash });
  if (dup) return dup;
  const [ref] = await reserveRefs('E', 1);
  return Entry.create({ ref, hash, sourceType: 'manual', sourcePath: 'in-app', timestamp: ts, title: title || body.trim().split('\n')[0].slice(0, 60), body: body.trim(), tags, meta: {} });
}
