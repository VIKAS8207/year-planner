import fs from 'node:fs/promises';
import { Photo, PhotoFolder } from '../models.js';
import { detectFaces, BATCH_SIZE } from '../ai/gemini.js';
import { thumbPath } from '../ingest/photos.js';
import { recordFaces } from './faces.js';

const fail = (message, status) => Object.assign(new Error(message), { status });
const pending = (folderPath) => ({ folder: folderPath, taggedAt: null });

// What the consent dialog shows before anything is sent.
export const countPending = (folderPath) => Photo.countDocuments(pending(folderPath));

// Consent is checked first, so with consent=false there is never a network call.
export async function recognizeFolder({ folderPath, consent, settings, ctx, onProgress = () => {} }) {
  const folder = await PhotoFolder.findOne({ path: folderPath });
  if (!folder) throw fail('Unknown photo folder', 404);
  if (!folder.geminiConsent) {
    if (consent !== true) throw fail('Consent required: thumbnails would be sent to Google Gemini.', 403);
    Object.assign(folder, { geminiConsent: true, consentAt: new Date() });
    await folder.save();
  }
  const photos = await Photo.find(pending(folderPath)).sort({ takenAt: 1 });
  let done = 0;
  onProgress({ total: photos.length, done, message: `Tagging ${photos.length} photos…` });
  for (let i = 0; i < photos.length; i += BATCH_SIZE) {
    const batch = photos.slice(i, i + BATCH_SIZE);
    const images = await Promise.all(batch.map(async (p) => ({ id: String(p._id), data: await fs.readFile(thumbPath(ctx.dataDir, p.hash)) })));
    const result = await detectFaces({ apiKey: settings.keys.gemini, model: settings.geminiModel, images, fetchImpl: ctx.fetchImpl });
    for (const p of batch) await recordFaces(p, result.get(String(p._id)) || [], `${folder._id}:b${i / BATCH_SIZE}`);
    await PhotoFolder.updateOne({ _id: folder._id }, { $inc: { sentCount: batch.length } });
    done += batch.length;
    onProgress({ done, message: `Tagged ${done}/${photos.length}` });
  }
  return { tagged: done };
}
