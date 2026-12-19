import path from 'node:path';
import AdmZip from 'adm-zip';
import { Entry, CalEvent, ImportLog, reserveRefs } from '../models.js';
import { parseIcs } from './ics.js';
import { parseMarkdown, hashEntry } from './markdown.js';
import { parseDayOne } from './dayone.js';

// Dispatch uploaded files ({ name, buffer }) to the right parser. Zips are unpacked.
export function parseUploads(files) {
  const res = { entries: [], events: [], skipped: [], files: [] };
  const handle = (name, buffer, mtime) => {
    const base = path.basename(name);
    const ext = path.extname(base).toLowerCase();
    if (base.startsWith('.') || name.includes('/.') || name.startsWith('__MACOSX')) return;
    try {
      if (ext === '.ics') {
        const ev = parseIcs(buffer.toString('utf8'), { calendarName: base.replace(/\.ics$/i, '') });
        res.events.push(...ev);
        res.files.push({ name, kind: 'ics', events: ev.length });
      } else if (['.md', '.markdown', '.txt'].includes(ext)) {
        const en = parseMarkdown(buffer.toString('utf8'), { name, mtime });
        res.entries.push(...en);
        res.files.push({ name, kind: 'journal', entries: en.length });
      } else if (ext === '.json') {
        const en = parseDayOne(JSON.parse(buffer.toString('utf8')), { name });
        if (!en) throw new Error('JSON is not a Day One export');
        res.entries.push(...en);
        res.files.push({ name, kind: 'dayone', entries: en.length });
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

export function summarize(parsed, existingHashes = new Set(), existingKeys = new Set()) {
  const seen = new Set();
  const newEntries = parsed.entries.filter((e) => !existingHashes.has(e.hash) && !seen.has(e.hash) && seen.add(e.hash));
  const seenK = new Set();
  const newEvents = parsed.events.filter((e) => !existingKeys.has(e.key) && !seenK.has(e.key) && seenK.add(e.key));
  return { newEntries, newEvents };
}

export async function previewImport(parsed) {
  const [h, k] = await Promise.all([
    Entry.find({ hash: { $in: parsed.entries.map((e) => e.hash) } }, 'hash').lean(),
    CalEvent.find({ key: { $in: parsed.events.map((e) => e.key) } }, 'key').lean(),
  ]);
  const { newEntries, newEvents } = summarize(parsed, new Set(h.map((x) => x.hash)), new Set(k.map((x) => x.key)));
  return {
    files: parsed.files, skipped: parsed.skipped,
    entries: { found: parsed.entries.length, new: newEntries.length, duplicates: parsed.entries.length - newEntries.length },
    events: { found: parsed.events.length, new: newEvents.length, duplicates: parsed.events.length - newEvents.length },
    guessedDates: parsed.entries.filter((e) => e.meta?.dateGuessed).length,
    sample: newEntries.slice(0, 5).map((e) => ({ timestamp: e.timestamp, title: e.title, words: e.body.split(/\s+/).length })),
    sampleEvents: newEvents.slice(0, 5).map((e) => ({ start: e.start, summary: e.summary })),
  };
}

export async function commitImport(parsed, name = 'upload') {
  const [h, k] = await Promise.all([
    Entry.find({ hash: { $in: parsed.entries.map((e) => e.hash) } }, 'hash').lean(),
    CalEvent.find({ key: { $in: parsed.events.map((e) => e.key) } }, 'key').lean(),
  ]);
  const { newEntries, newEvents } = summarize(parsed, new Set(h.map((x) => x.hash)), new Set(k.map((x) => x.key)));
  const eRefs = await reserveRefs('E', newEntries.length);
  const vRefs = await reserveRefs('V', newEvents.length);
  if (newEntries.length) await Entry.insertMany(newEntries.map((e, i) => ({ ...e, ref: eRefs[i] })));
  if (newEvents.length) await CalEvent.insertMany(newEvents.map((e, i) => ({ ...e, ref: vRefs[i] })));
  const log = await ImportLog.create({
    kind: parsed.files.map((f) => f.kind).filter((v, i, a) => a.indexOf(v) === i).join('+') || 'none',
    name, entryCount: newEntries.length, eventCount: newEvents.length,
    skipped: parsed.skipped.length + (parsed.entries.length - newEntries.length) + (parsed.events.length - newEvents.length),
  });
  return { imported: { entries: newEntries.length, events: newEvents.length }, log };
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
