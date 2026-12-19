import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { connect, disconnect } from '../src/db.js';
import { createApp } from '../src/app.js';
import { FakeProvider } from '../src/ai/providers.js';
import { createSampler } from '../src/usage/sampler.js';
import { stopWatching } from '../src/ingest/photos.js';
import { UsageSession, Person } from '../src/models.js';

const fx = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'fixtures', 'sample');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'yr-v2-'));
const photoDir = path.join(tmp, 'photos');
let base, server, ctx, fake = new FakeProvider();
const geminiCalls = [];
const sampler = createSampler({ supported: true, read: async () => ({ app: 'Code' }), store: { insert: async () => 'x', extend: async () => {} } });

// A stand-in for Gemini: every thumbnail gets one unknown face.
const fetchImpl = async (_url, init) => {
  geminiCalls.push(JSON.parse(init.body));
  const ids = geminiCalls.at(-1).contents[0].parts.filter((p) => p.text?.startsWith('Image id: ')).map((p) => p.text.slice(10));
  return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ images: ids.map((id) => ({ id, faces: [{ box: [0.1, 0.1, 0.3, 0.3], label: 'unknown#1' }] })) }) }] } }] }) };
};

before(async () => {
  await connect({ dbName: 'yr_test_v2' });
  const app = createApp({ providerFor: () => fake, fixturesDir: fx, dataDir: tmp, fetchImpl, sampler });
  ctx = app.locals.ctx;
  await new Promise((r) => { server = app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(async () => { server?.close(); sampler.stop(); await stopWatching(ctx); await disconnect(); fs.rmSync(tmp, { recursive: true, force: true }); });

const call = async (method, p, body) => {
  const r = await fetch(base + p, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body && JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
};
const get = (p) => call('GET', p);
const post = (p, b = {}) => call('POST', p, b);
const put = (p, b) => call('PUT', p, b);
const patch = (p, b) => call('PATCH', p, b);
async function waitJob(id) {
  for (let i = 0; i < 400; i++) { const { body } = await get(`/jobs/${id}`); if (body.status !== 'running') return body; await new Promise((r) => setTimeout(r, 50)); }
  throw new Error('job timeout');
}
const upload = async (p, files) => {
  const f = new FormData();
  for (const [name, content] of Object.entries(files)) f.append('files', new Blob([content]), name);
  const r = await fetch(base + p, { method: 'POST', body: f });
  return { status: r.status, body: await r.json() };
};
const fixture = (rel) => fs.readFileSync(path.join(fx, rel));

test('import: spotify (3 formats), takeout and calendar land in their collections, idempotently', async () => {
  const files = { 'calendar.ics': fixture('calendar.ics'), 'StreamingHistory0.json': fixture('spotify/StreamingHistory0.json'), 'Streaming_History_Audio_2026.json': fixture('spotify/Streaming_History_Audio_2026.json'), 'StreamingHistory_2024.csv': fixture('spotify/StreamingHistory_2024.csv'), 'SearchHistory.json': fixture('takeout/SearchHistory.json') };
  const prev = await upload('/import/preview', files);
  assert.ok(prev.body.listens.new > 3000, 'all three spotify generations');
  assert.equal(prev.body.searches.new > 380, true);
  assert.equal(prev.body.skipped.length, 0);
  const first = await upload('/import', files);
  assert.equal(first.body.imported.searches, prev.body.searches.new);
  const again = await upload('/import', files);
  assert.deepEqual([again.body.imported.listens, again.body.imported.searches, again.body.imported.events], [0, 0, 0]);
  const html = await upload('/import/preview', { 'MyActivity.html': '<html></html>' });
  assert.match(html.body.skipped[0].reason, /HTML/);
});

test('music and search stats endpoints', async () => {
  const m = (await get('/music/stats?year=2026')).body.stats;
  assert.ok(m.hours > 50 && m.plays > 1500);
  assert.equal(m.topArtists.length, 10);
  assert.ok(m.deltaPct !== null, 'compares with 2025');
  assert.ok(m.lateNightShare > 5, 'fixture listens later at night from July');
  const top = (await get('/music/top?kind=artists&year=2026&limit=3')).body;
  assert.equal(top.items.length, 3);
  const s = (await get('/searches/stats?year=2026')).body.stats;
  assert.ok(s.repeated.some((r) => r.q === 'flight to goa'));
  assert.ok(s.topics.some((t) => t.topic === 'travel'));
  assert.equal((await get('/searches/stats?year=2020')).body.stats.total, 0);
});

test('search narrative: needs redaction on, and never sends raw queries unless opted in', async () => {
  fake = new FakeProvider();
  await put('/settings', { redact: false });
  const off = await waitJob((await post('/searches/narrative', { year: 2026 })).body.jobId);
  assert.equal(off.status, 'error'); assert.match(off.error, /redaction on/i);
  await put('/settings', { redact: true, includeExactSearches: false });
  const ok = await waitJob((await post('/searches/narrative', { year: 2026 })).body.jobId);
  assert.equal(ok.status, 'done', ok.error);
  assert.match(ok.result.contentMd, /\[S\]/);
  const sent = fake.calls.flat().map((m) => m.content).join('\n');
  assert.doesNotMatch(sent, /flight to goa/i, 'topic counts only');
  await put('/settings', { includeExactSearches: true });
  const exact = await waitJob((await post('/searches/narrative', { year: 2026 })).body.jobId);
  assert.equal(exact.result.redaction.exactSearchesIncluded, true);
  assert.match(fake.calls.at(-1).map((m) => m.content).join('\n'), /flight to goa/i);
  await put('/settings', { includeExactSearches: false });
  const empty = await waitJob((await post('/searches/narrative', { year: 2019 })).body.jobId);
  assert.match(empty.error, /No searches in 2019/);
});

test('birthdays are detected from the calendar and counted down', async () => {
  const { body } = await get('/birthdays?window=366');
  const mom = body.find((b) => b.personName === 'Mom');
  assert.equal(mom.monthDay, '03-12');
  assert.ok(body.some((b) => b.personName === 'Priya' && b.monthDay === '11-05'));
  assert.ok(body.every((b, i) => i === 0 || body[i - 1].inDays <= b.inDays), 'sorted by countdown');
  assert.equal((await post('/birthdays', { personName: 'Sam', monthDay: '13-45' })).status, 400);
  const added = await post('/birthdays', { personName: 'Sam', monthDay: '07-01' });
  assert.equal(added.status, 201); assert.equal(added.body.source, 'manual');
  await call('DELETE', `/birthdays/${added.body._id}`);
});

test('photos: EXIF dates, guessed dates flagged, thumbnails stripped, idempotent scan, on-this-day', async () => {
  fs.cpSync(path.join(fx, 'photos'), photoDir, { recursive: true });
  const exifOnly = fs.readdirSync(photoDir).length;
  const watch = await post('/photos/watch', { path: photoDir });
  assert.equal(watch.status, 202);
  const job = await waitJob(watch.body.jobId);
  assert.equal(job.status, 'done', job.error);
  assert.equal(job.result.added, exifOnly);
  assert.equal((await waitJob((await post('/photos/watch', { path: photoDir })).body.jobId)).result.added, 0);

  const all = (await get('/photos')).body;
  assert.equal(all.total, exifOnly);
  const guessed = all.items.filter((p) => p.takenAtSource === 'mtime');
  assert.equal(guessed.length, 1, 'the screenshot has no EXIF');
  assert.equal((await get('/photos?year=2025&month=3')).body.total, 4);
  assert.equal((await get('/photos?year=2024')).body.total, 2);

  const thumb = await fetch(`${base}/photos/${all.items[0]._id}/thumb`);
  const buf = Buffer.from(await thumb.arrayBuffer());
  const meta = await sharp(buf).metadata();
  assert.equal(thumb.headers.get('content-type'), 'image/jpeg');
  assert.ok(Math.max(meta.width, meta.height) <= 512);
  assert.equal(meta.exif, undefined, 'thumbnail carries no EXIF/GPS');
  assert.equal((await get('/photos/not-an-id/thumb')).status, 404);
  assert.equal((await post('/photos/watch', { path: '/definitely/not/here' })).status, 400);

  const years = (await get('/photos/onthisday?date=2026-03-08')).body;
  assert.deepEqual(years.map((y) => y.year), [2025, 2024]);
  assert.equal(years[0].photos.length, 1);
  assert.equal((await get('/photos/onthisday?date=garbage')).status, 400);
});

test('memories feed: this day last year, plus the birthday coming up with last year\'s album', async () => {
  const feed = (await get('/memories/feed?date=2026-03-08')).body;
  assert.ok(feed.years.some((y) => y.year === 2025 && y.photos.length === 1));
  const mom = feed.birthdays.find((b) => b.personName === 'Mom');
  assert.equal(mom.inDays, 4);
  assert.equal(mom.album.length, 3, 'photos from 11-13 March 2025');
});

test('gemini: no consent means no network call; consent tags once, cluster naming and filtering work offline', async () => {
  await put('/settings', { keys: { gemini: 'test-key' } });
  const denied = await post('/photos/recognize', { folder: photoDir, consent: false });
  assert.equal(denied.status, 403);
  assert.equal(geminiCalls.length, 0, 'zero requests without consent');
  assert.equal((await post('/photos/recognize', { folder: '/nope', consent: true })).status, 404);

  const preview = (await get(`/photos/recognize/preview?folder=${encodeURIComponent(photoDir)}`)).body;
  assert.equal(preview.pending, 9);
  const job = await waitJob((await post('/photos/recognize', { folder: photoDir, consent: true })).body.jobId);
  assert.equal(job.status, 'done', job.error);
  assert.equal(geminiCalls.length, 1);
  const sentParts = geminiCalls[0].contents[0].parts;
  assert.equal(sentParts.filter((p) => p.inlineData).length, 9);
  assert.doesNotMatch(JSON.stringify(geminiCalls[0]), /IMG_|Screenshot|yr-v2/, 'no filenames or paths leave the machine');

  const folder = (await get('/photos/folders')).body[0];
  assert.equal(folder.sentCount, 9); assert.equal(folder.geminiConsent, true); assert.equal(folder.pending, 0);
  await post('/photos/recognize', { folder: photoDir, consent: true });
  assert.equal(geminiCalls.length, 1, 'tagged photos are never sent again');

  const unnamed = (await get('/people')).body.find((p) => p.provisional);
  assert.equal(unnamed.photos, 9);
  const named = await patch(`/people/${unnamed._id}`, { name: 'Mom' });
  assert.equal(named.body.provisional, false);
  assert.equal((await get(`/photos?person=${named.body._id}`)).body.total, 9);
  assert.equal((await patch(`/people/${named.body._id}`, { name: '  ' })).status, 400);

  // manual tagging works without Gemini and merges into the same person
  const first = (await get('/photos?year=2025&month=3')).body.items[0];
  assert.equal((await post(`/photos/${first._id}/tags`, { name: 'mom' })).status, 201);
  assert.equal((await get(`/photos/${first._id}`)).body.tags.length, 2);

  assert.equal((await patch('/photos/folders', { path: photoDir, geminiConsent: true })).status, 400);
  await patch('/photos/folders', { path: photoDir, geminiConsent: false });
  assert.equal((await get('/photos/folders')).body[0].geminiConsent, false);
  assert.equal((await post('/photos/recognize', { folder: photoDir, consent: false })).status, 403);
});

test('reminders: lifecycle, due polling, overdue badge, suggestions that disappear once used', async () => {
  const past = new Date(Date.now() - 60_000).toISOString();
  const made = await post('/reminders', { text: 'Buy a gift', dueAt: past });
  assert.equal(made.status, 201);
  assert.equal((await post('/reminders', { text: '', dueAt: past })).status, 400);
  assert.equal((await post('/reminders', { text: 'x', dueAt: 'nope' })).status, 400);

  let due = (await get('/reminders/due')).body;
  assert.deepEqual(due.due.map((r) => r.text), ['Buy a gift']);
  assert.equal(due.overdueCount, 1);
  await patch(`/reminders/${made.body._id}`, { notified: true });
  due = (await get('/reminders/due')).body;
  assert.equal(due.due.length, 0);
  assert.equal(due.overdueCount, 1, 'still overdue until done');
  const done = (await patch(`/reminders/${made.body._id}`, { done: true })).body;
  assert.ok(done.doneAt);
  assert.equal((await get('/reminders/due')).body.overdueCount, 0);
  assert.equal((await get('/reminders?status=done')).body.length, 1);
  assert.equal((await patch('/reminders/000000000000000000000000', { done: true })).status, 404);

  const tomorrow = new Date(Date.now() + 3 * 864e5);
  const md = `${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
  await Person.create({ name: 'Unknown 1', normalized: 'test:unknown#1', provisional: true }); // an unnamed face cluster
  await post('/birthdays', { personName: 'Asha', monthDay: md });
  const s = (await get('/reminders/suggestions')).body;
  const bday = s.find((x) => x.link.id === `birthday:Asha:${md}`);
  assert.match(bday.text, /Asha's birthday is in 3 days/);
  assert.ok(s.some((x) => x.link.type === 'photo'), 'unnamed-people rule counts face clusters');
  assert.ok(s.some((x) => x.link.id === 'search:flight to goa'), 'repeated-search rule');
  await post('/reminders', { text: bday.text, dueAt: bday.dueAt, source: 'suggestion', link: bday.link });
  assert.equal((await get('/reminders/suggestions')).body.some((x) => x.link.id === bday.link.id), false);
});

test('screen time: stats, categories override, and the sampler toggle', async () => {
  const at = (d, h) => new Date(2026, 2, d, h);
  await UsageSession.insertMany([
    { app: 'Code', start: at(2, 9), end: at(2, 11) }, { app: 'Slack', start: at(2, 11), end: at(2, 12) },
    { app: 'Figma', start: at(3, 10), end: at(3, 11) },
  ]);
  const s = (await get('/usage/stats?year=2026')).body.stats;
  assert.equal(s.hours, 4);
  assert.equal(s.topApps[0].app, 'Code');
  assert.equal(s.topApps.find((a) => a.app === 'Figma').category, 'Other');
  await post('/usage/categories', { map: { Figma: 'Writing' } });
  assert.equal((await get('/usage/stats?year=2026')).body.stats.topApps.find((a) => a.app === 'Figma').category, 'Writing');
  assert.equal((await get('/usage/stats?year=2026&app=Code')).body.stats.hours, 2);
  assert.equal((await get('/usage/sessions?from=2026-03-02&to=2026-03-03')).body.length, 2);

  assert.equal((await get('/usage/health')).body.running, false);
  await put('/settings', { samplerEnabled: true });
  const health = (await get('/usage/health')).body;
  assert.equal(health.running, true); assert.equal(health.enabled, true);
  await put('/settings', { samplerEnabled: false });
  assert.equal((await get('/usage/health')).body.running, false);
});

test('reflections include music, screen time and searches as [S] evidence, without raw queries', async () => {
  fake = new FakeProvider();
  await post('/import', {}); // no-op guard: the endpoint must reject an empty upload
  await upload('/import', { 'journal/2026-03-04-note.md': '---\ndate: 2026-03-04\n---\nI felt tired after a long day.' });
  await put('/settings', { redact: true, includeExactSearches: false });
  const { body } = await post('/reflections', { kind: 'month', period: '2026-03', force: true });
  const job = await waitJob(body.jobId);
  assert.equal(job.status, 'done', job.error);
  const doc = (await get(`/reflections/${job.result}`)).body;
  assert.match(doc.contentMd, /\*\*Music:\*\*/);
  assert.match(doc.contentMd, /\*\*Screen time:\*\*/);
  assert.match(doc.contentMd, /\*\*Searches:\*\*/);
  const prompt = fake.calls.flat().map((m) => m.content).join('\n');
  assert.match(prompt, /"music"/);
  assert.doesNotMatch(prompt, /flight to goa/i);
  assert.ok(doc.stats.blindSpots.some((b) => /screen-time sampler/.test(b)), 'low sampler coverage is declared');
});

test('stats lists every year that has data in any source; export and wipe cover the new collections', async () => {
  const { body } = await get('/stats?year=2026');
  assert.deepEqual(body.availableYears.slice(0, 3), [2024, 2025, 2026]);
  const exported = (await get('/export')).body;
  for (const key of ['listening', 'searches', 'photos', 'people', 'faceTags', 'birthdays', 'reminders', 'usage', 'photoFolders']) assert.ok(Array.isArray(exported[key]), key);
  assert.equal((await call('DELETE', '/data')).status, 400);
  assert.equal((await call('DELETE', '/data?confirm=yes')).status, 200);
  assert.equal((await get('/photos')).body.total, 0);
  assert.equal((await get('/music/stats?year=2026')).body.stats.plays, 0);
});
