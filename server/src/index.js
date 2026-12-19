import 'dotenv/config';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { connect } from './db.js';
import { createApp } from './app.js';
import { PhotoFolder } from './models.js';
import { watchFolder } from './ingest/photos.js';
import { getSettings } from './settings.js';
import { seedDummyData } from './demo/seed.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const port = Number(process.env.PORT) || 8787;

console.log(process.env.MONGODB_URI ? 'Connecting to MongoDB…' : 'Starting local MongoDB (first run downloads the binary, ~1 min)…');
const dataDir = process.env.DATA_DIR || path.join(root, 'data'); // database files and photo thumbnails
await connect({ dbPath: process.env.MONGODB_URI ? undefined : path.join(dataDir, 'db') });

const app = createApp({ dataDir, fixturesDir: path.join(root, 'fixtures', 'sample'), clientDist: path.join(root, 'client', 'dist') });
const { ctx } = app.locals;

// Every page should show data out of the box. The dummy rows are keyed, so this is safe on every start and never
// duplicates; set DUMMY_DATA=off in server/.env to run with only your own data.
if (process.env.DUMMY_DATA !== 'off') {
  const counts = await seedDummyData(ctx);
  console.log(`Dummy data ready (${counts.entries} entries, ${counts.photos} photos, ${counts.reminders} reminders…). Set DUMMY_DATA=off to disable.`);
}

// Resume background work from the last run.
for (const { path: folder } of await PhotoFolder.find().lean()) if (fs.existsSync(folder)) watchFolder(folder, ctx);
if ((await getSettings()).samplerEnabled) ctx.sampler.start();

app.listen(port, '127.0.0.1', () => console.log(`YearReflector API on http://localhost:${port}  (UI: http://localhost:${process.env.NODE_ENV === 'production' ? port : 5173})`));
