import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect } from './db.js';
import { createApp } from './app.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const port = Number(process.env.PORT) || 8787;

console.log(process.env.MONGODB_URI ? 'Connecting to MongoDB…' : 'Starting local MongoDB (first run downloads the binary, ~1 min)…');
await connect({ dbPath: process.env.MONGODB_URI ? undefined : (process.env.DB_PATH || path.join(root, 'data', 'db')) });
const app = createApp({ fixturesDir: path.join(root, 'fixtures', 'sample'), clientDist: path.join(root, 'client', 'dist') });
app.listen(port, '127.0.0.1', () => console.log(`YearReflector API on http://localhost:${port}  (UI: http://localhost:${process.env.NODE_ENV === 'production' ? port : 5173})`));
