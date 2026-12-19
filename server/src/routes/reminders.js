import express from 'express';
import { Reminder } from '../models.js';
import { loadSuggestions } from '../reminders/suggestions.js';
import { mirrorToApple } from '../reminders/apple.js';
import { buildIcs } from '../calendar/ics.js';
import { bad, icsResponse, isObjectId } from './util.js';

const PATCHABLE = ['text', 'dueAt', 'done', 'notify', 'notified'];
const pick = (body, keys) => Object.fromEntries(keys.filter((k) => body[k] !== undefined).map((k) => [k, body[k]]));

export function reminderRoutes() {
  const r = express.Router();

  r.get('/reminders', async (req, res) => {
    const now = new Date();
    const filters = { open: { done: false }, done: { done: true }, overdue: { done: false, dueAt: { $lt: now } } };
    res.json(await Reminder.find(filters[req.query.status] || {}).sort({ dueAt: 1 }).lean());
  });

  r.post('/reminders', async (req, res) => {
    const text = String(req.body?.text || '').trim();
    const dueAt = new Date(req.body?.dueAt);
    if (!text) throw bad('Reminder text is empty');
    if (Number.isNaN(+dueAt)) throw bad('Give a valid due date');
    res.status(201).json(await Reminder.create({ text, dueAt, source: req.body.source === 'suggestion' ? 'suggestion' : 'manual', link: req.body.link, notify: req.body.notify !== false }));
  });

  // Open reminders as a calendar file: import it and your phone rings at the right time.
  r.get('/reminders/export.ics', async (_req, res) => {
    const open = await Reminder.find({ done: false }).sort({ dueAt: 1 }).limit(500).lean();
    const events = open.map((x) => ({ uid: `${x._id}@yearreflector.local`, start: x.dueAt, summary: x.text, description: x.link?.type === 'plan' ? 'From a YearReflector plan' : 'YearReflector reminder' }));
    icsResponse(res, buildIcs(events, { name: 'YearReflector reminders' }), 'reminders.ics');
  });

  r.get('/reminders/suggestions', async (_req, res) => res.json(await loadSuggestions()));

  // Polled by the browser: what should notify right now, plus the badge count.
  r.get('/reminders/due', async (_req, res) => {
    const now = new Date();
    const [due, overdueCount] = await Promise.all([
      Reminder.find({ done: false, notify: true, notified: false, dueAt: { $lte: now } }).sort({ dueAt: 1 }).lean(),
      Reminder.countDocuments({ done: false, dueAt: { $lt: now } }),
    ]);
    res.json({ due, overdueCount });
  });

  r.patch('/reminders/:id', async (req, res) => {
    if (!isObjectId(req.params.id)) throw bad('Reminder not found', 404);
    const patch = pick(req.body || {}, PATCHABLE);
    if (patch.done !== undefined) patch.doneAt = patch.done ? new Date() : null;
    const doc = await Reminder.findByIdAndUpdate(req.params.id, patch, { returnDocument: 'after' }).lean();
    if (!doc) throw bad('Reminder not found', 404);
    res.json(doc);
  });

  r.delete('/reminders/:id', async (req, res) => {
    if (!isObjectId(req.params.id)) throw bad('Reminder not found', 404);
    await Reminder.deleteOne({ _id: req.params.id });
    res.json({ ok: true });
  });

  r.post('/reminders/:id/mirror-apple', async (req, res) => {
    if (!isObjectId(req.params.id)) throw bad('Reminder not found', 404);
    const reminder = await Reminder.findById(req.params.id);
    if (!reminder) throw bad('Reminder not found', 404);
    await mirrorToApple(reminder);
    reminder.mirroredToApple = true;
    await reminder.save();
    res.json(reminder);
  });

  return r;
}
