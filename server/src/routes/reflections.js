import express from 'express';
import { Entry, CalEvent, Reflection } from '../models.js';
import { generateReflection, resolvePeriod } from '../ai/reflect.js';
import { startJob, getJob } from '../ai/jobs.js';
import { extractRefs } from '../ai/validate.js';
import { bad, pickProvider, assertCanGenerate, isObjectId } from './util.js';

export function reflectionRoutes(ctx) {
  const r = express.Router();

  r.post('/reflections', async (req, res) => {
    const { kind, period, theme = '', force = false } = req.body || {};
    resolvePeriod(kind, period); // validates early -> 400
    const picked = await pickProvider(ctx);
    assertCanGenerate(picked);
    const job = startJob((set) => generateReflection({ kind, period, theme, force, onProgress: set, ...picked }).then((d) => String(d._id)));
    res.status(202).json({ jobId: job.id });
  });

  r.get('/jobs/:id', (req, res) => {
    const job = getJob(req.params.id);
    if (!job) throw bad('Unknown job', 404);
    res.json(job);
  });

  r.get('/reflections', async (_req, res) => res.json(await Reflection.find({}, '-contentMd -stats').sort({ createdAt: -1 }).lean()));

  r.get('/reflections/:id', async (req, res) => {
    if (!isObjectId(req.params.id)) throw bad('Reflection not found', 404);
    const doc = await Reflection.findById(req.params.id).lean();
    if (!doc) throw bad('Reflection not found', 404);
    const refs = [...extractRefs(doc.contentMd)].filter((x) => x !== 'S');
    const [entries, events] = await Promise.all([Entry.find({ ref: { $in: refs } }).lean(), CalEvent.find({ ref: { $in: refs } }).lean()]);
    const citations = Object.fromEntries([...entries.map((x) => [x.ref, { type: 'entry', ...x }]), ...events.map((x) => [x.ref, { type: 'event', ...x }])]);
    res.json({ ...doc, citations });
  });

  r.delete('/reflections/:id', async (req, res) => {
    if (!isObjectId(req.params.id)) throw bad('Reflection not found', 404);
    await Reflection.deleteOne({ _id: req.params.id });
    res.json({ ok: true });
  });

  return r;
}
