import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as D from '../src/demo/dummyData.js';
import { connect, disconnect } from '../src/db.js';
import { createApp } from '../src/app.js';
import { stopWatching } from '../src/ingest/photos.js';

const MIN_ROWS = 5;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'yr-dummy-'));
let server, base, ctx;
before(async () => {
  await connect({ dbName: 'yr_test_dummy' });
  const app = createApp({ dataDir: tmp });
  ctx = app.locals.ctx;
  await new Promise((r) => { server = app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(async () => { server?.close(); await stopWatching(ctx); await disconnect(); fs.rmSync(tmp, { recursive: true, force: true }); });

test('the dummy data file has at least 5 rows for every collection', () => {
  const lists = { entries: D.entries, events: D.events, listens: D.listens, searches: D.searches, usageSessions: D.usageSessions, photoFolders: D.photoFolders, photos: D.photos, people: D.people, faceTags: D.faceTags, birthdays: D.birthdays, reminders: D.reminders, reflections: D.reflections, chatMessages: D.chatMessages, importLogs: D.importLogs, plans: D.plans };
  for (const [name, rows] of Object.entries(lists)) assert.ok(rows.length >= MIN_ROWS, `${name} has only ${rows.length}`);
});

test('POST /api/dummy fills every collection with 5+ rows, and running it twice adds nothing', async () => {
  const first = await (await fetch(`${base}/dummy`, { method: 'POST' })).json();
  for (const [name, n] of Object.entries(first.counts)) assert.ok(n >= MIN_ROWS, `${name} has ${n}`);
  const second = await (await fetch(`${base}/dummy`, { method: 'POST' })).json();
  assert.deepEqual(second.counts, first.counts);
});

test('seeded data is reachable through the normal API', async () => {
  const get = async (p) => (await fetch(base + p)).json();
  assert.ok((await get('/reminders?status=open')).length >= 4);
  assert.ok((await get('/photos')).total >= MIN_ROWS);
  assert.ok((await get('/people')).length >= MIN_ROWS);
  assert.ok((await get('/memories/feed')).birthdays.length >= 1);
  assert.ok((await get('/reflections')).length >= MIN_ROWS);
  assert.ok((await get('/chat')).length >= 6);
});
