import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { Photo, PhotoFolder, Person, FaceTag } from '../models.js';
import { scanFolder, watchFolder, thumbPath } from '../ingest/photos.js';
import { onThisDay } from '../memories/onthisday.js';
import { tagManually, renamePerson, deletePerson } from '../memories/faces.js';
import { recognizeFolder, countPending } from '../memories/recognize.js';
import { faceAvatar } from '../memories/faceCrop.js';
import { getSettings } from '../settings.js';
import { startJob } from '../ai/jobs.js';
import { bad, dateRange, isObjectId } from './util.js';
import { isSafePhotoFolder } from '../security.js';
import { MEDIA_LIMITS } from '../config.js';

const IMAGE_EXT = /\.(jpe?g|png|webp|gif|tiff?|avif)$/i;

const PAGE_SIZE = MEDIA_LIMITS.pageSize;

async function photoFilter(q) {
  const { year, month, person, from, to } = q;
  const filter = { ...dateRange('takenAt', from, to) };
  if (year) {
    const y = Number(year);
    const start = month ? new Date(y, Number(month) - 1, 1) : new Date(y, 0, 1);
    filter.takenAt = { $gte: start, $lt: month ? new Date(y, Number(month), 1) : new Date(y + 1, 0, 1) };
  }
  if (person) {
    if (!isObjectId(person)) throw bad('Invalid person filter.');
    filter._id = { $in: await FaceTag.distinct('photo', { person }) };
  }
  return filter;
}

export function photoRoutes(ctx) {
  const r = express.Router();

  // ---- folders ----------------------------------------------------------
  r.post('/photos/watch', async (req, res) => {
    const dir = path.resolve(String(req.body?.path || ''));
    if (!req.body?.path || !fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) throw bad('That folder does not exist');
    if (!isSafePhotoFolder(dir)) throw bad('Choose a photo folder, not your home folder, a hidden folder or a system folder');
    await PhotoFolder.updateOne({ path: dir }, { $setOnInsert: { path: dir } }, { upsert: true });
    watchFolder(dir, ctx);
    const job = startJob(async (set) => {
      const result = await scanFolder(dir, ctx, set);
      await PhotoFolder.updateOne({ path: dir }, { lastScan: new Date() });
      return result;
    });
    res.status(202).json({ jobId: job.id, path: dir });
  });

  r.get('/photos/folders', async (_req, res) => {
    const [folders, counts] = await Promise.all([
      PhotoFolder.find().lean(),
      Photo.aggregate([
        { $group: { _id: '$folder', photos: { $sum: 1 }, pending: { $sum: { $cond: [{ $eq: ['$taggedAt', null] }, 1, 0] } } } },
      ]),
    ]);
    const byFolder = new Map(counts.map((c) => [c._id, c]));
    res.json(folders.map((f) => {
      const stat = byFolder.get(f.path);
      return { ...f, photos: stat?.photos || 0, pending: stat?.pending || 0 };
    }));
  });

  // Consent can only be revoked here; it is granted through the Recognize dialog.
  r.patch('/photos/folders', async (req, res) => {
    if (req.body?.geminiConsent !== false) throw bad('Consent is granted through the "Recognize people" dialog, and can only be revoked here.');
    await PhotoFolder.updateOne({ path: req.body.path }, { geminiConsent: false, consentAt: null });
    res.json({ ok: true });
  });

  r.delete('/photos/folders', async (req, res) => {
    const folder = String(req.query.path || '');
    await ctx.watchers.get(folder)?.close();
    ctx.watchers.delete(folder);
    const ids = await Photo.distinct('_id', { folder });
    await Promise.all([FaceTag.deleteMany({ photo: { $in: ids } }), Photo.deleteMany({ folder }), PhotoFolder.deleteOne({ path: folder })]);
    res.json({ ok: true });
  });

  // ---- gallery ----------------------------------------------------------
  r.get('/photos', async (req, res) => {
    const filter = await photoFilter(req.query);
    const page = Math.max(1, Number(req.query.page) || 1);
    const [items, total] = await Promise.all([
      Photo.find(filter).sort({ takenAt: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).lean(),
      Photo.countDocuments(filter),
    ]);
    res.json({ items, total, page, pageSize: PAGE_SIZE });
  });

  r.get('/photos/onthisday', async (req, res) => {
    const date = req.query.date ? new Date(`${req.query.date}T12:00:00`) : new Date();
    if (Number.isNaN(+date)) throw bad('date must look like 2026-03-08');
    res.json(await onThisDay(date));
  });

  // ---- recognition (Gemini) -----------------------------------------------
  r.get('/photos/recognize/preview', async (req, res) => res.json({ pending: await countPending(String(req.query.folder || '')) }));

  r.post('/photos/recognize', async (req, res) => {
    const { folder, consent } = req.body || {};
    const known = await PhotoFolder.findOne({ path: folder }).lean();
    if (!known) throw bad('Unknown photo folder', 404);
    if (!known.geminiConsent && consent !== true) throw bad('Consent required: thumbnails would be sent to Google Gemini.', 403);
    const settings = await getSettings();
    if (!settings.keys.gemini) throw bad('No Gemini API key. Add one in Settings (or set GEMINI_API_KEY).');
    const job = startJob((set) => recognizeFolder({ folderPath: folder, consent, settings, ctx, onProgress: set }));
    res.status(202).json({ jobId: job.id });
  });

  // ---- people and tags ------------------------------------------------------
  r.get('/people', async (_req, res) => {
    const people = await Person.find().sort({ provisional: 1, name: 1 }).lean();
    const counts = await FaceTag.aggregate([{ $group: { _id: '$person', photos: { $addToSet: '$photo' } } }]);
    const byPerson = new Map(counts.map((c) => [String(c._id), c.photos.length]));
    res.json(people.map((p) => ({ ...p, photos: byPerson.get(String(p._id)) || 0 })));
  });
  // The face the user sees when naming someone: the best-confirmed tagged box, cropped from the local thumbnail.
  r.get('/people/:id/face', async (req, res) => {
    if (!isObjectId(req.params.id)) throw bad('Person not found', 404);
    const tag = await FaceTag.findOne({ person: req.params.id }).sort({ confirmed: -1, source: 1 }).populate('photo', 'hash').lean();
    if (!tag?.photo) throw bad('No photo for this person', 404);
    res.set('Cache-Control', `private, max-age=${MEDIA_LIMITS.faceCacheSeconds}`).type('image/jpeg').send(await faceAvatar(thumbPath(ctx.dataDir, tag.photo.hash), tag.box));
  });
  r.patch('/people/:id', async (req, res) => res.json(await renamePerson(req.params.id, String(req.body?.name || ''))));
  r.delete('/people/:id', async (req, res) => { await deletePerson(req.params.id); res.json({ ok: true }); });

  r.patch('/photos/tags/:id', async (req, res) => {
    await FaceTag.updateOne({ _id: req.params.id }, { confirmed: req.body?.confirmed === true });
    res.json({ ok: true });
  });
  r.delete('/photos/tags/:id', async (req, res) => { await FaceTag.deleteOne({ _id: req.params.id }); res.json({ ok: true }); });

  // ---- single photo (registered last so it never shadows the routes above) --------
  r.get('/photos/:id', async (req, res) => {
    if (!isObjectId(req.params.id)) throw bad('Photo not found', 404);
    const photo = await Photo.findById(req.params.id).lean();
    if (!photo) throw bad('Photo not found', 404);
    res.json({ ...photo, tags: await FaceTag.find({ photo: photo._id }).populate('person', 'name provisional').lean() });
  });
  r.post('/photos/:id/tags', async (req, res) => res.status(201).json(await tagManually(req.params.id, String(req.body?.name || ''), req.body?.box)));
  r.get('/photos/:id/thumb', async (req, res) => {
    const photo = isObjectId(req.params.id) && await Photo.findById(req.params.id, 'hash').lean();
    if (!photo) throw bad('Photo not found', 404);
    // Thumbnails are content-addressed by SHA-256 hash, so they can be cached privately.
    res.set('Cache-Control', `private, max-age=${MEDIA_LIMITS.thumbCacheSeconds}, immutable`).sendFile(thumbPath(ctx.dataDir, photo.hash));
  });
  r.get('/photos/:id/file', async (req, res) => {
    const photo = isObjectId(req.params.id) && await Photo.findById(req.params.id, 'path').lean();
    if (!photo) throw bad('Photo not found', 404);
    // Serve only real image files that still sit inside a folder the user connected (or the demo photos): a tampered
    // database row or a symlink must never turn this route into a way to read arbitrary files.
    const real = await fs.promises.realpath(photo.path).catch(() => null);
    const roots = [...(await PhotoFolder.find({}, 'path').lean()).map((f) => f.path), ctx.fixturesDir && path.join(ctx.fixturesDir, 'photos')].filter(Boolean);
    const inside = real && roots.some((root) => real === root || real.startsWith(root + path.sep));
    if (!inside || !IMAGE_EXT.test(real)) throw bad('Photo not found', 404);
    res.sendFile(real, { dotfiles: 'allow' });
  });

  return r;
}
