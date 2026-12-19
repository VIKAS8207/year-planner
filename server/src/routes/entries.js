import express from 'express';
import { Entry, CalEvent, Photo } from '../models.js';
import { addManualEntry } from '../ingest/index.js';
import { dateRange } from './util.js';
import { containsRe } from '../lib/regex.js';
import { QUERY_LIMITS } from '../config.js';

export function entryRoutes() {
  const r = express.Router();

  r.post('/entries', async (req, res) => res.status(201).json(await addManualEntry(req.body || {})));
  r.delete('/entries/:ref', async (req, res) => { await Entry.deleteOne({ ref: req.params.ref }); res.json({ ok: true }); });

  // Lightweight count endpoint so dashboard KPIs do not download full entry bodies.
  r.get('/entries/count', async (req, res) => {
    const { from, to, tag } = req.query;
    const filter = { ...dateRange('timestamp', from, to), ...(tag && { tags: tag }) };
    res.json({ count: await Entry.countDocuments(filter) });
  });

  r.get('/entries', async (req, res) => {
    const { from, to, q, tag } = req.query;
    const filter = { ...dateRange('timestamp', from, to), ...(tag && { tags: tag }), ...(q && { $text: { $search: String(q) } }) };
    res.json(await Entry.find(filter).sort({ timestamp: -1 }).limit(Math.min(+req.query.limit || QUERY_LIMITS.entryDefaultLimit, QUERY_LIMITS.entryMaxLimit)).lean());
  });

  // Entries, calendar events and photos on one axis. `source` narrows to one of them.
  r.get('/timeline', async (req, res) => {
    const { from, to, q, source = 'all', tag } = req.query;
    const want = (s) => source === 'all' || source === s;
    const [entries, events, photos] = await Promise.all([
      want('entries') ? Entry.find({ ...dateRange('timestamp', from, to), ...(tag && { tags: tag }), ...(q && { $text: { $search: String(q) } }) }, 'ref timestamp title body tags sourceType').sort({ timestamp: -1 }).limit(QUERY_LIMITS.timelineLimit).lean() : [],
      want('events') && !tag ? CalEvent.find({ ...dateRange('start', from, to), ...(q && { summary: containsRe(String(q)) }) }, 'ref start end allDay summary description location').sort({ start: -1 }).limit(QUERY_LIMITS.timelineLimit).lean() : [],
      want('photos') && !tag && !q ? Photo.find(dateRange('takenAt', from, to), 'takenAt takenAtSource').sort({ takenAt: -1 }).limit(QUERY_LIMITS.entryDefaultLimit).lean() : [],
    ]);
    res.json([
      ...entries.map((e) => ({ type: 'entry', ref: e.ref, at: e.timestamp, title: e.title, body: e.body, tags: e.tags, source: e.sourceType })),
      ...events.map((v) => ({ type: 'event', ref: v.ref, at: v.start, end: v.end, allDay: v.allDay, title: v.summary, body: v.description, location: v.location })),
      ...photos.map((p) => ({ type: 'photo', ref: String(p._id), at: p.takenAt, title: 'Photo', guessed: p.takenAtSource === 'mtime' })),
    ].sort((a, b) => b.at - a.at).slice(0, QUERY_LIMITS.timelineLimit));
  });

  // Resolve citation ids (E12, V7) to their source documents.
  r.get('/refs', async (req, res) => {
    const ids = String(req.query.ids || '').split(',').map((s) => s.trim()).filter(Boolean);
    const [entries, events] = await Promise.all([Entry.find({ ref: { $in: ids } }).lean(), CalEvent.find({ ref: { $in: ids } }).lean()]);
    res.json([...entries.map((x) => ({ type: 'entry', ...x })), ...events.map((x) => ({ type: 'event', ...x }))]);
  });

  return r;
}
