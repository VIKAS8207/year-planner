import express from 'express';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { Entry, CalEvent, Reflection, ChatMsg, ImportLog, Listening, SearchQuery, UsageSession, Photo, PhotoFolder, Person, FaceTag, Birthday, Reminder, Plan } from '../models.js';
import { parseUploads, previewImport, commitImport } from '../ingest/index.js';
import { syncBirthdays } from '../memories/birthdays.js';
import { scanFolder, watchFolder } from '../ingest/photos.js';
import { seedDummyData } from '../demo/seed.js';
import { QUERY_LIMITS } from '../config.js';
import { bad, upload, uploadedFiles } from './util.js';

const ALL_DATA = [Entry, CalEvent, Reflection, ChatMsg, ImportLog, Listening, SearchQuery, UsageSession, Photo, PhotoFolder, Person, FaceTag, Birthday, Reminder, Plan];
const DEMO_EXT = /\.(ics|md|json|csv)$/;

async function demoFiles(dir) {
  const rels = (await fs.readdir(dir, { recursive: true }))
    .filter((rel) => DEMO_EXT.test(rel) && !rel.startsWith('photos'));
  return Promise.all(rels.map(async (rel) => ({ name: rel, buffer: await fs.readFile(path.join(dir, rel)) })));
}

export function importRoutes(ctx) {
  const r = express.Router();
  const label = (files) => files.map((f) => f.name.split('/').pop()).slice(0, 3).join(', ') + (files.length > 3 ? ` +${files.length - 3}` : '');

  r.post('/import/preview', upload.array('files'), async (req, res) => {
    const files = uploadedFiles(req);
    if (!files.length) throw bad('No files uploaded');
    res.json(await previewImport(parseUploads(files)));
  });

  r.post('/import', upload.array('files'), async (req, res) => {
    const files = uploadedFiles(req);
    if (!files.length) throw bad('No files uploaded');
    const result = await commitImport(parseUploads(files), label(files));
    if (result.imported.events) await syncBirthdays();
    res.json(result);
  });

  r.get('/imports', async (_req, res) => res.json(await ImportLog.find().sort({ importedAt: -1 }).limit(QUERY_LIMITS.importLogLimit).lean()));

  // Loads the generated sample year, including the sample photo folder.
  r.post('/demo', async (_req, res) => {
    if (!ctx.fixturesDir || !existsSync(ctx.fixturesDir)) throw bad('Fixtures not found. Run "npm run fixtures" first.', 404);
    const result = await commitImport(parseUploads(await demoFiles(ctx.fixturesDir)), 'demo data');
    await syncBirthdays();
    const photoDir = path.join(ctx.fixturesDir, 'photos');
    if (existsSync(photoDir)) {
      await PhotoFolder.updateOne({ path: photoDir }, { $setOnInsert: { path: photoDir } }, { upsert: true });
      result.imported.photos = (await scanFolder(photoDir, ctx)).added;
      watchFolder(photoDir, ctx);
    }
    res.json(result);
  });

  // Fills every collection with the hand-written rows from demo/dummyData.js (safe to run twice).
  r.post('/dummy', async (_req, res) => res.json({ counts: await seedDummyData(ctx) }));

  r.delete('/data', async (req, res) => {
    if (req.query.confirm !== 'yes') throw bad('Pass ?confirm=yes. This deletes everything: entries, events, photos, listening, searches, reflections and chat.');
    await Promise.all(ALL_DATA.map((m) => m.deleteMany({})));
    res.json({ ok: true });
  });

  return r;
}
