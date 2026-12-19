import express from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { Entry, CalEvent, Reflection, ChatMsg, ImportLog, Setting } from '../models.js';
import { parseUploads, previewImport, commitImport, addManualEntry } from '../ingest/index.js';
import { computeStats } from '../stats/compute.js';
import { fetchRange, selectEvidence, evidenceText } from '../ai/retrieve.js';
import { makeRedactor } from '../ai/redact.js';
import { getSettings, publicSettings, saveSettings } from '../settings.js';
import { generateReflection, resolvePeriod } from '../ai/reflect.js';
import { answer } from '../ai/chat.js';
import { startJob, getJob } from '../ai/jobs.js';
import { extractRefs } from '../ai/validate.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024, files: 2000 } });
const bad = (message, status = 400) => Object.assign(new Error(message), { status });
const toFiles = (req) => (req.files || []).map((f) => ({ name: Buffer.from(f.originalname, 'latin1').toString('utf8'), buffer: f.buffer }));

export function createApi({ providerFor = null, fixturesDir = null } = {}) {
  const r = express.Router();
  const pickProvider = async () => {
    const settings = await getSettings();
    if (providerFor) return { settings, provider: providerFor(settings) };
    const { getProvider } = await import('../ai/providers.js');
    return { settings, provider: getProvider(settings) };
  };

  // ---- import ----------------------------------------------------------
  r.post('/import/preview', upload.array('files'), async (req, res) => {
    const files = toFiles(req);
    if (!files.length) throw bad('No files uploaded');
    res.json(await previewImport(parseUploads(files)));
  });
  r.post('/import', upload.array('files'), async (req, res) => {
    const files = toFiles(req);
    if (!files.length) throw bad('No files uploaded');
    const parsed = parseUploads(files);
    res.json(await commitImport(parsed, files.map((f) => f.name.split('/').pop()).slice(0, 3).join(', ') + (files.length > 3 ? ` +${files.length - 3}` : '')));
  });
  r.get('/imports', async (_q, res) => res.json(await ImportLog.find().sort({ importedAt: -1 }).limit(50).lean()));
  r.post('/demo', async (_q, res) => {
    if (!fixturesDir || !fs.existsSync(fixturesDir)) throw bad('Fixtures not found. Run "npm run fixtures" first.', 404);
    const files = [];
    const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((f) => (f.isDirectory() ? walk(path.join(d, f.name)) : /\.(ics|md|json)$/.test(f.name) && f.name !== 'package.json' && files.push({ name: path.relative(fixturesDir, path.join(d, f.name)), buffer: fs.readFileSync(path.join(d, f.name)) })));
    walk(fixturesDir);
    res.json(await commitImport(parseUploads(files), 'demo data'));
  });
  r.delete('/data', async (req, res) => {
    if (req.query.confirm !== 'yes') throw bad('Pass ?confirm=yes. This deletes all entries, events, reflections and chat.');
    await Promise.all([Entry, CalEvent, Reflection, ChatMsg, ImportLog].map((m) => m.deleteMany({})));
    res.json({ ok: true });
  });

  // ---- entries / events / timeline ------------------------------------
  r.post('/entries', async (req, res) => res.status(201).json(await addManualEntry(req.body || {})));
  r.delete('/entries/:ref', async (req, res) => { await Entry.deleteOne({ ref: req.params.ref }); res.json({ ok: true }); });
  r.get('/entries', async (req, res) => {
    const { from, to, q, tag } = req.query;
    const f = {};
    if (from || to) f.timestamp = { ...(from && { $gte: new Date(from) }), ...(to && { $lt: new Date(to) }) };
    if (tag) f.tags = tag;
    if (q) f.$text = { $search: String(q) };
    res.json(await Entry.find(f).sort({ timestamp: -1 }).limit(Math.min(+req.query.limit || 500, 2000)).lean());
  });
  r.get('/timeline', async (req, res) => {
    const { from, to, q, source, tag } = req.query;
    const range = (k) => (from || to ? { [k]: { ...(from && { $gte: new Date(from) }), ...(to && { $lt: new Date(to) }) } } : {});
    const wantE = source !== 'events', wantV = source !== 'entries';
    const ef = { ...range('timestamp'), ...(tag && { tags: tag }), ...(q && { $text: { $search: String(q) } }) };
    const vf = { ...range('start'), ...(q && { summary: new RegExp(String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') }) };
    const [entries, events] = await Promise.all([
      wantE ? Entry.find(ef).sort({ timestamp: -1 }).limit(1500).lean() : [],
      wantV && !tag ? CalEvent.find(vf).sort({ start: -1 }).limit(1500).lean() : [],
    ]);
    const items = [
      ...entries.map((e) => ({ type: 'entry', ref: e.ref, at: e.timestamp, title: e.title, body: e.body, tags: e.tags, source: e.sourceType })),
      ...events.map((v) => ({ type: 'event', ref: v.ref, at: v.start, end: v.end, allDay: v.allDay, title: v.summary, body: v.description, location: v.location })),
    ].sort((a, b) => b.at - a.at);
    res.json(items);
  });
  r.get('/refs', async (req, res) => {
    const ids = String(req.query.ids || '').split(',').map((s) => s.trim()).filter(Boolean);
    const [e, v] = await Promise.all([Entry.find({ ref: { $in: ids } }).lean(), CalEvent.find({ ref: { $in: ids } }).lean()]);
    res.json([...e.map((x) => ({ type: 'entry', ...x })), ...v.map((x) => ({ type: 'event', ...x }))]);
  });

  // ---- stats -----------------------------------------------------------
  r.get('/stats', async (req, res) => {
    const year = +req.query.year || new Date().getFullYear();
    const { from, to } = resolvePeriod('year', String(year));
    const { entries, events } = await fetchRange(from, to);
    const [minE, maxE] = await Promise.all([Entry.findOne().sort({ timestamp: 1 }).lean(), Entry.findOne().sort({ timestamp: -1 }).lean()]);
    const years = [...new Set([minE?.timestamp, maxE?.timestamp, (await CalEvent.findOne().sort({ start: 1 }).lean())?.start, (await CalEvent.findOne().sort({ start: -1 }).lean())?.start].filter(Boolean).map((d) => d.getFullYear()))];
    res.json({ year, availableYears: years, stats: computeStats(entries, events, { from, to }) });
  });

  // ---- reflections -----------------------------------------------------
  r.post('/reflections', async (req, res) => {
    const { kind, period, theme = '', force = false } = req.body || {};
    resolvePeriod(kind, period); // validates early -> 400
    const { settings, provider } = await pickProvider();
    if (provider.name === 'anthropic' && !settings.keys.anthropic) throw bad('No Anthropic API key. Add one in Settings, or switch to the demo/ollama provider.');
    if (provider.name === 'openai' && !settings.keys.openai) throw bad('No OpenAI API key. Add one in Settings, or switch provider.');
    const job = startJob((set) => generateReflection({ kind, period, theme, provider, settings, force, onProgress: set }).then((d) => String(d._id)));
    res.status(202).json({ jobId: job.id });
  });
  r.get('/jobs/:id', (req, res) => { const j = getJob(req.params.id); if (!j) throw bad('Unknown job', 404); res.json(j); });
  r.get('/reflections', async (_q, res) => res.json(await Reflection.find({}, '-contentMd -stats').sort({ createdAt: -1 }).lean()));
  r.get('/reflections/:id', async (req, res) => {
    const doc = await Reflection.findById(req.params.id).lean().catch(() => null);
    if (!doc) throw bad('Reflection not found', 404);
    const refs = [...extractRefs(doc.contentMd)].filter((x) => x !== 'S');
    const [e, v] = await Promise.all([Entry.find({ ref: { $in: refs } }).lean(), CalEvent.find({ ref: { $in: refs } }).lean()]);
    res.json({ ...doc, citations: Object.fromEntries([...e.map((x) => [x.ref, { type: 'entry', ...x }]), ...v.map((x) => [x.ref, { type: 'event', ...x }])]) });
  });
  r.delete('/reflections/:id', async (req, res) => { await Reflection.deleteOne({ _id: req.params.id }); res.json({ ok: true }); });

  // ---- chat ------------------------------------------------------------
  r.get('/chat', async (_q, res) => res.json(await ChatMsg.find().sort({ createdAt: 1 }).limit(200).lean()));
  r.delete('/chat', async (_q, res) => { await ChatMsg.deleteMany({}); res.json({ ok: true }); });
  r.post('/chat', async (req, res) => {
    const { settings, provider } = await pickProvider();
    res.json(await answer({ question: req.body?.question, provider, settings }));
  });

  // ---- settings / redaction / export ----------------------------------
  r.get('/settings', async (_q, res) => res.json(publicSettings(await getSettings())));
  r.put('/settings', async (req, res) => res.json(publicSettings(await saveSettings(req.body || {}))));
  r.post('/redact/preview', async (req, res) => {
    const s = await getSettings();
    const red = makeRedactor({ enabled: true, names: req.body?.names ?? s.redactNames });
    let sample;
    if (req.body?.text) sample = [{ ref: 'sample', original: String(req.body.text), sent: red.redact(String(req.body.text)) }];
    else {
      // Scan up to 1000 recent items and show the ones that actually contain something to scrub first.
      const [entries, events] = await Promise.all([Entry.find().sort({ timestamp: -1 }).limit(1000).lean(), CalEvent.find().sort({ start: -1 }).limit(300).lean()]);
      const ev = evidenceText({ entries, eventGroups: events.map((first) => ({ first, count: 1, hours: 0 })) }, (t) => t);
      const all = ev.text.split('\n').map((l) => ({ ref: l.slice(1, l.indexOf(']')), original: l, sent: red.redact(l) }));
      const changed = all.filter((x) => x.sent !== x.original);
      sample = [...changed.slice(0, 6), ...all.filter((x) => x.sent === x.original).slice(0, Math.max(2, 8 - changed.length))];
    }
    res.json({ enabled: s.redact, counts: red.counts, sample, note: 'Only these patterns and the names you list are scrubbed. Review the "sent" column before enabling a cloud provider.' });
  });
  r.get('/export', async (_q, res) => {
    const [entries, events, reflections, chat] = await Promise.all([Entry.find().lean(), CalEvent.find().lean(), Reflection.find().lean(), ChatMsg.find().lean()]);
    res.setHeader('content-disposition', 'attachment; filename="yearreflector-backup.json"');
    res.json({ exportedAt: new Date(), entries, events, reflections, chat });
  });

  return r;
}
