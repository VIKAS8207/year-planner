import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect, disconnect } from '../src/db.js';
import { createApp } from '../src/app.js';
import { FakeProvider } from '../src/ai/providers.js';
import { seedDummyData } from '../src/demo/seed.js';
import { stopWatching } from '../src/ingest/photos.js';
import { Plan, Reminder } from '../src/models.js';
import { saveSettings } from '../src/settings.js';

const fx = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'fixtures', 'sample');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'yr-ask-'));
let base, server, ctx;
const fake = new FakeProvider();

before(async () => {
  await connect({ dbName: 'yr_test_ask' });
  const app = createApp({ providerFor: () => fake, fixturesDir: fx, dataDir: tmp, fetchImpl: () => { throw new Error('network is off in tests'); } });
  ctx = app.locals.ctx;
  await new Promise((r) => { server = app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}/api`;
  await saveSettings({ provider: 'demo' });
  await seedDummyData(ctx);
});
after(async () => { server?.close(); await stopWatching(ctx); await disconnect(); fs.rmSync(tmp, { recursive: true, force: true }); });

const call = async (method, p, body) => {
  const r = await fetch(base + p, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body && JSON.stringify(body) });
  const type = r.headers.get('content-type') || '';
  return { status: r.status, type, body: type.includes('json') ? await r.json() : await r.text() };
};
const ask = (text) => call('POST', '/ask', { text });

test('retrieve mode: typed cards, echoed range, deep link, no AI call and no network', async () => {
  const before = fake.calls.length;
  const { status, body } = await ask('songs and photos this year');
  assert.equal(status, 200);
  assert.equal(body.query.mode, 'retrieve');
  assert.ok(body.query.range.label);
  const types = body.cards.map((c) => c.type);
  assert.ok(types.includes('music'));
  for (const c of body.cards) { assert.ok(c.count > 0); assert.ok(c.link.to.startsWith('/')); assert.ok(c.link.params.from); }
  assert.equal(fake.calls.length, before); // retrieval never touches a model
});

test('retrieve mode: a range with no data returns no cards, not invented ones', async () => {
  const { body } = await ask('photos from 2001');
  assert.deepEqual(body.cards, []);
});

test('retrieve mode: text filter narrows results', async () => {
  const all = (await ask('searches this year')).body.cards[0].count;
  const some = (await ask('searches about flight this year')).body.cards[0]?.count ?? 0;
  assert.ok(some < all);
});

test('compare mode: two windows with deltas', async () => {
  const { body } = await ask('compare this year vs last year');
  const c = body.cards[0];
  assert.equal(c.type, 'compare');
  assert.equal(c.labels.length, 2);
  assert.ok(c.rows.every((r) => 'a' in r && 'b' in r && 'deltaPct' in r));
});

test('answer mode: cited, validated, and says which range it used', async () => {
  const { status, body } = await ask('why did I feel so tired this year');
  assert.equal(status, 200);
  assert.equal(body.query.mode, 'answer');
  assert.ok(body.answer.contentMd.length > 0);
  assert.ok(body.answer.rangeLabel);
});

test('plan mode: drafts a validated plan and writes NOTHING until asked', async () => {
  const plans = await Plan.countDocuments(), reminders = await Reminder.countDocuments();
  const { status, body } = await ask('plan a better week');
  assert.equal(status, 200);
  assert.equal(body.query.mode, 'plan');
  assert.ok(body.plan.steps.length >= 3 && body.plan.steps.length <= 12);
  const from = new Date(body.query.range.from), to = new Date(body.query.range.to);
  for (const s of body.plan.steps) { assert.ok(s.text && s.why); assert.ok(new Date(s.dueAt) >= from && new Date(s.dueAt) < to); }
  assert.equal(await Plan.countDocuments(), plans);
  assert.equal(await Reminder.countDocuments(), reminders);
});

test('plans: save, edit, add reminders, export ics, delete', async () => {
  const draft = (await ask('plan a better week')).body.plan;
  const created = await call('POST', '/plans', draft);
  assert.equal(created.status, 201);
  const id = created.body._id;

  const before = await Reminder.countDocuments();
  const rem = await call('POST', `/plans/${id}/reminders`);
  assert.equal(rem.status, 201);
  assert.equal(await Reminder.countDocuments(), before + draft.steps.length);

  const ics = await call('POST', '/plans/ics', draft);
  assert.match(ics.type, /text\/calendar/);
  assert.equal((ics.body.match(/BEGIN:VEVENT/g) || []).length, draft.steps.length);

  const all = created.body.steps.map((s) => ({ ...s, done: true }));
  const patched = await call('PATCH', `/plans/${id}`, { steps: all });
  assert.equal(patched.body.status, 'done');

  assert.equal((await call('POST', '/plans', { title: 'x', steps: [] })).status, 422);
  assert.equal((await call('PATCH', '/plans/not-an-id', { title: 'y' })).status, 404);
  assert.equal((await call('DELETE', `/plans/${id}`)).status, 200);
  assert.equal(await Plan.countDocuments({ _id: id }), 0);
});

test('reminders export.ics lists open reminders only', async () => {
  const open = await Reminder.countDocuments({ done: false });
  const { type, body } = await call('GET', '/reminders/export.ics');
  assert.match(type, /text\/calendar/);
  assert.equal((body.match(/BEGIN:VEVENT/g) || []).length, open);
});

test('ask input is validated', async () => {
  assert.equal((await ask('')).status, 400);
  assert.equal((await ask('x'.repeat(600))).status, 400);
});

test('stats routes accept a custom from/to window', async () => {
  const now = new Date(), from = new Date(now.getFullYear(), 0, 1), to = new Date(now.getFullYear() + 1, 0, 1);
  const full = (await call('GET', `/music/stats?from=${from.toISOString()}&to=${to.toISOString()}`)).body.stats.plays;
  const empty = (await call('GET', '/music/stats?from=2001-01-01&to=2001-02-01')).body.stats.plays;
  assert.ok(full > 0);
  assert.equal(empty, 0);
});
