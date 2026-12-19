import express from 'express';
import { Plan, Reminder } from '../models.js';
import { buildIcs, stableUid } from '../calendar/ics.js';
import { sanitiseUserSteps } from '../plans/validate.js';
import { bad, icsResponse } from './util.js';

const STATUSES = ['draft', 'active', 'done'];
const objectId = (id) => /^[a-f0-9]{24}$/i.test(id);
const MAX_TITLE = 120, MAX_GOAL = 300;
const text = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);

async function load(id) {
  const plan = objectId(id) && await Plan.findById(id);
  if (!plan) throw bad('Plan not found', 404);
  return plan;
}

// A plan is done when every step is done; otherwise it is active again.
const settleStatus = (plan) => { if (plan.status !== 'draft') plan.status = plan.steps.length && plan.steps.every((s) => s.done) ? 'done' : 'active'; };

export function planRoutes() {
  const r = express.Router();

  r.get('/plans', async (_req, res) => res.json(await Plan.find().sort({ createdAt: -1 }).limit(100).lean()));

  // Saving is the user's explicit act: the draft they edited, not what the AI first returned.
  r.post('/plans', async (req, res) => {
    const title = text(req.body?.title, MAX_TITLE);
    if (!title) throw bad('Give the plan a title.');
    const status = STATUSES.includes(req.body?.status) ? req.body.status : 'active';
    const plan = await Plan.create({ title, goal: text(req.body?.goal, MAX_GOAL), rangeStart: req.body?.rangeStart, rangeEnd: req.body?.rangeEnd, status, steps: sanitiseUserSteps(req.body?.steps), provider: text(req.body?.provider, 30), model: text(req.body?.model, 60) });
    res.status(201).json(plan);
  });

  r.patch('/plans/:id', async (req, res) => {
    const plan = await load(req.params.id);
    if (req.body?.title !== undefined) plan.title = text(req.body.title, MAX_TITLE) || plan.title;
    if (req.body?.steps !== undefined) plan.steps = sanitiseUserSteps(req.body.steps);
    if (STATUSES.includes(req.body?.status)) plan.status = req.body.status;
    else settleStatus(plan);
    await plan.save();
    res.json(plan);
  });

  r.delete('/plans/:id', async (req, res) => { await load(req.params.id); await Plan.deleteOne({ _id: req.params.id }); res.json({ ok: true }); });

  // One click, many reminders: only unchecked steps, each linked back to its plan.
  r.post('/plans/:id/reminders', async (req, res) => {
    const plan = await load(req.params.id);
    const todo = plan.steps.filter((s) => !s.done);
    if (!todo.length) throw bad('Every step is already done.');
    const created = await Reminder.insertMany(todo.map((s) => ({ text: s.text, dueAt: s.dueAt, source: 'manual', link: { type: 'plan', id: String(plan._id) } })));
    res.status(201).json({ created: created.length });
  });

  // Stateless: turns a draft into a calendar file without saving anything.
  r.post('/plans/ics', (req, res) => {
    const title = text(req.body?.title, MAX_TITLE) || 'Plan';
    const steps = sanitiseUserSteps(req.body?.steps);
    const events = steps.map((s) => ({ uid: stableUid(title, s.text, s.dueAt.toISOString()), start: s.dueAt, summary: s.text, description: `From YearReflector plan "${title}"${s.why ? `. ${s.why}` : ''}` }));
    icsResponse(res, buildIcs(events, { name: title }), 'plan.ics');
  });

  return r;
}
