import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import exifr from 'exifr';
import sharp from 'sharp';
import { watch } from 'chokidar';
import { Photo } from '../models.js';
import { MEDIA_LIMITS } from '../config.js';

export const THUMB_PX = MEDIA_LIMITS.thumbPx;
export const THUMB_QUALITY = MEDIA_LIMITS.thumbQuality;
const PHOTO_EXT = /\.(jpe?g|png|webp)$/i; // HEIC needs a codec sharp's prebuilt binaries lack
const CONCURRENCY = MEDIA_LIMITS.scanConcurrency;

export const thumbPath = (dataDir, hash) => path.join(dataDir, 'thumbs', `${hash}.jpg`);
const isHidden = (rel) => rel.split(path.sep).some((part) => part.startsWith('.'));

// EXIF capture date, else the file's modified time (flagged "mtime": a guess).
export async function readPhotoMeta(buffer, mtime, pipeline = sharp(buffer)) {
  const [exif, { width, height, orientation }] = await Promise.all([
    exifr.parse(buffer, { pick: ['DateTimeOriginal', 'CreateDate'] }).catch(() => null),
    pipeline.metadata(),
  ]);
  const exifDate = exif?.DateTimeOriginal || exif?.CreateDate;
  const swap = orientation >= 5; // rotated 90/270: display dimensions are swapped
  return {
    takenAt: exifDate instanceof Date && !Number.isNaN(+exifDate) ? exifDate : mtime,
    takenAtSource: exifDate ? 'exif' : 'mtime',
    width: swap ? height : width,
    height: swap ? width : height,
  };
}

// Returns 'added' | 'duplicate' | 'failed'. Idempotent: same path or same content is skipped.
export async function importPhoto(file, { dataDir, folder }) {
  try {
    if (await Photo.exists({ path: file })) return 'duplicate';
    const [buffer, stat] = await Promise.all([fs.readFile(file), fs.stat(file)]);
    const hash = crypto.createHash('sha256').update(buffer).digest('hex');
    if (await Photo.exists({ hash })) return 'duplicate';
    const pipeline = sharp(buffer);
    const meta = await readPhotoMeta(buffer, stat.mtime, pipeline);
    await fs.mkdir(path.dirname(thumbPath(dataDir, hash)), { recursive: true });
    // sharp drops metadata by default, so thumbnails never carry GPS or EXIF.
    await pipeline.rotate().resize({ width: THUMB_PX, height: THUMB_PX, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: THUMB_QUALITY }).toFile(thumbPath(dataDir, hash));
    await Photo.create({ path: file, hash, folder, ...meta });
    return 'added';
  } catch (e) {
    console.warn(`Skipped photo ${file}: ${e.message}`);
    return 'failed';
  }
}

async function inPool(items, size, worker) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) await worker(items[next++]);
  }));
}

// Backfill: import every photo under `folder`, reporting progress for a job bar.
export async function scanFolder(folder, ctx, onProgress = () => {}) {
  const files = (await fs.readdir(folder, { recursive: true }))
    .filter((rel) => PHOTO_EXT.test(rel) && !isHidden(rel)).map((rel) => path.join(folder, rel));
  const tally = { added: 0, duplicate: 0, failed: 0 };
  let done = 0;
  onProgress({ total: files.length, done: 0, message: `Found ${files.length} photos` });
  await inPool(files, CONCURRENCY, async (file) => {
    tally[await importPhoto(file, { dataDir: ctx.dataDir, folder })]++;
    onProgress({ done: ++done, message: `Imported ${tally.added} new photos (${done}/${files.length})` });
  });
  return { found: files.length, ...tally };
}

// Keep importing new files as they appear. One watcher per folder.
export function watchFolder(folder, ctx) {
  if (ctx.watchers.has(folder)) return ctx.watchers.get(folder);
  const watcher = watch(folder, { ignoreInitial: true, awaitWriteFinish: { stabilityThreshold: 500 }, ignored: (p, stats) => !!stats?.isFile() && !PHOTO_EXT.test(p) });
  watcher.on('add', (file) => importPhoto(file, { dataDir: ctx.dataDir, folder }));
  ctx.watchers.set(folder, watcher);
  return watcher;
}

export async function stopWatching(ctx) {
  await Promise.all([...ctx.watchers.values()].map((w) => w.close()));
  ctx.watchers.clear();
}
