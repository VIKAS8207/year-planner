import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect, disconnect } from '../src/db.js';
import { createApp } from '../src/app.js';
import { FakeProvider } from '../src/ai/providers.js';
import { stopWatching } from '../src/ingest/photos.js';

const fx = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'fixtures', 'sample');
let base, server, ctx, fake = new FakeProvider();

before(async () => {
  await connect({ dbName: 'yr_test' });
  const app = createApp({ providerFor: () => fake, fixturesDir: fx, dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'yr-v1-')) });
  ctx = app.locals.ctx;
  await new Promise((r) => { server = app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(async () => { server?.close(); await stopWatching(ctx); await disconnect(); });

const j = async (p, opts) => { const r = await fetch(base + p, opts); return { status: r.status, body: await r.json() }; };
const post = (p, body) => j(p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
async function waitJob(id) {
  for (let i = 0; i < 200; i++) { const { body } = await j(`/jobs/${id}`); if (body.status !== 'running') return body; await new Promise((r) => setTimeout(r, 50)); }
  throw new Error('job timeout');
}

test('import preview -> commit -> idempotent re-import', async () => {
  const form = () => { const f = new FormData(); f.append('files', new Blob([fs.readFileSync(path.join(fx, 'calendar.ics'))]), 'calendar.ics'); for (const n of fs.readdirSync(path.join(fx, 'journal')).slice(0, 5)) f.append('files', new Blob([fs.readFileSync(path.join(fx, 'journal', n))]), n); return f; };
  const prev = await (await fetch(`${base}/import/preview`, { method: 'POST', body: form() })).json();
  assert.equal(prev.entries.new, 5); assert.ok(prev.events.new > 150);
  const first = await (await fetch(`${base}/import`, { method: 'POST', body: form() })).json();
  assert.equal(first.imported.entries, 5);
  const second = await (await fetch(`${base}/import`, { method: 'POST', body: form() })).json();
  assert.equal(second.imported.entries, 0); assert.equal(second.imported.events, 0);
  assert.equal((await j('/entries')).body.length, 5);
});

test('demo data, manual entry and stats', async () => {
  assert.equal((await post('/demo', {})).status, 200);
  const m = await post('/entries', { body: 'Manual note: I felt proud today.', timestamp: '2026-05-05T10:00:00' });
  assert.equal(m.status, 201); assert.match(m.body.ref, /^E\d+$/);
  assert.equal((await post('/entries', { body: '  ' })).status, 400);
  const { body } = await j('/stats?year=2026');
  assert.ok(body.stats.journal.entries > 100);
  assert.ok(body.stats.halves.H2.lateShare > body.stats.halves.H1.lateShare, 'fixture has more late meetings in H2');
  assert.ok(body.stats.blindSpots.some((b) => /August/.test(b)), 'August has no calendar data');
  assert.ok(body.stats.blindSpots.some((b) => /after November/.test(b)));
  const hits = await j('/entries?q=launch');
  assert.ok(hits.body.length > 0);
});

test('year reflection: every citation resolves, stats + blind spots always present', async () => {
  fake = new FakeProvider();
  const { status, body } = await post('/reflections', { kind: 'year', period: '2026' });
  assert.equal(status, 202);
  const job = await waitJob(body.jobId);
  assert.equal(job.status, 'done', job.error);
  const ref = (await j(`/reflections/${job.result}`)).body;
  assert.match(ref.contentMd, /## Stats/); assert.match(ref.contentMd, /## Blind spots/);
  assert.match(ref.contentMd, /## Contradictions/);
  const cited = [...ref.contentMd.matchAll(/\[([EV]\d+)\]/g)].map((m) => m[1]);
  assert.ok(cited.length >= 8, `expected >=8 citations, got ${cited.length}`);
  for (const c of new Set(cited)) assert.ok(ref.citations[c], `citation ${c} does not resolve`);
  assert.ok(fake.calls.length > 5, 'map-reduce: monthly calls + final');
  assert.ok(ref.warnings.some((w) => /Redaction on/.test(w)));
});

test('forced hallucination is caught: bad sentence stripped, retry attempted', async () => {
  fake = new FakeProvider({ hallucinate: true });
  const { body } = await post('/reflections', { kind: 'month', period: '2026-03', force: true });
  const job = await waitJob(body.jobId);
  assert.equal(job.status, 'done', job.error);
  const ref = (await j(`/reflections/${job.result}`)).body;
  assert.doesNotMatch(ref.contentMd, /mountain|E99999/);
  assert.ok(ref.stripped >= 1);
  assert.equal(fake.calls.length, 2, 'one generate + one regenerate');
});

test('reflections are cached unless forced', async () => {
  fake = new FakeProvider();
  const before = fake.calls.length;
  const { body } = await post('/reflections', { kind: 'month', period: '2026-03' });
  assert.equal((await waitJob(body.jobId)).status, 'done');
  assert.equal(fake.calls.length, before);
});

test('redaction removes email/phone/names from what is sent to the provider', async () => {
  await j('/settings', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ redact: true, redactNames: ['Priya'] }) });
  fake = new FakeProvider();
  const { body } = await post('/reflections', { kind: 'month', period: '2026-03', force: true });
  assert.equal((await waitJob(body.jobId)).status, 'done');
  const sent = fake.calls.flat().map((m) => m.content).join('\n');
  assert.doesNotMatch(sent, /sam@example\.com|415-555-0134/);
  const prev = await post('/redact/preview', { text: 'Priya emailed a@b.co' });
  assert.match(prev.body.sample[0].sent, /\[PERSON-1\] emailed \[EMAIL\]/);
});

test('chat answers with resolvable citations, and admits when nothing matches', async () => {
  fake = new FakeProvider();
  const { body } = await post('/chat', { question: 'When was I tired?' });
  assert.ok(body.message.citations.length > 0);
  const refs = await j(`/refs?ids=${body.message.citations.join(',')}`);
  assert.equal(refs.body.length, body.message.citations.length);
  const none = await post('/chat', { question: 'zzzqqq xylophone' });
  assert.match(none.body.message.content, /nothing|could not/i);
});

test('friendly errors: bad period, empty period, missing key, key never returned', async () => {
  assert.equal((await post('/reflections', { kind: 'month', period: 'nope' })).status, 400);
  const empty = await post('/reflections', { kind: 'month', period: '2019-01' });
  const job = await waitJob(empty.body.jobId);
  assert.equal(job.status, 'error'); assert.match(job.error, /Import data first/);
  const put = await j('/settings', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ keys: { openai: 'sk-secret-123' } }) });
  assert.equal(put.body.hasKey.openai, true);
  assert.doesNotMatch(JSON.stringify((await j('/settings')).body), /sk-secret/);
});
