import test from 'node:test';
import assert from 'node:assert/strict';
import { monthDayKeys, isLeap } from '../src/memories/onthisday.js';
import { birthdayName, detectBirthdays, daysUntil, monthDayOf } from '../src/memories/birthdays.js';
import { buildSuggestions } from '../src/reminders/suggestions.js';
import { parseFaces, detectFaces, BATCH_SIZE } from '../src/ai/gemini.js';
import { createSampler, nextSession } from '../src/usage/sampler.js';
import { PermissionError } from '../src/usage/macos.js';

test('leap years and the Feb 29 rule for on-this-day', () => {
  assert.deepEqual([2024, 2026, 2100, 2000].map(isLeap), [true, false, false, true]);
  assert.deepEqual(monthDayKeys(new Date(2026, 1, 28)), ['02-28', '02-29']); // non-leap: Feb 29 memories surface on the 28th
  assert.deepEqual(monthDayKeys(new Date(2028, 1, 28)), ['02-28']);
  assert.deepEqual(monthDayKeys(new Date(2028, 1, 29)), ['02-29']);
  assert.deepEqual(monthDayKeys(new Date(2026, 11, 19)), ['12-19']);
});

test('birthday countdown: today, rollover to next year, Feb 29', () => {
  assert.equal(daysUntil('03-12', new Date(2026, 2, 12, 15)), 0);
  assert.equal(daysUntil('03-12', new Date(2026, 2, 9)), 3);
  assert.equal(daysUntil('01-01', new Date(2026, 11, 31)), 1);
  assert.equal(daysUntil('12-25', new Date(2026, 11, 26)), 364);
  assert.equal(daysUntil('02-29', new Date(2026, 1, 27)), 1); // falls on Feb 28 in 2026
  assert.equal(daysUntil('02-29', new Date(2027, 11, 1)), 90); // next real Feb 29 is 2028
  assert.equal(monthDayOf(new Date(2026, 2, 5)), '03-05');
});

test('birthday names are parsed from calendar titles, and generic phrases are rejected', () => {
  assert.equal(birthdayName("Mom's birthday"), 'Mom');
  assert.equal(birthdayName('Birthday: Priya'), 'Priya');
  assert.equal(birthdayName('Alex birthday party'), 'Alex');
  assert.equal(birthdayName('Happy birthday!'), null);
  assert.equal(birthdayName('Team offsite'), null);
  const found = detectBirthdays([{ summary: "Mom's birthday", start: new Date(2025, 2, 12) }, { summary: "Mom's birthday", start: new Date(2026, 2, 12) }, { summary: 'Standup', start: new Date(2026, 2, 12) }]);
  assert.deepEqual(found, [{ personName: 'Mom', monthDay: '03-12' }]); // yearly repeats collapse to one
});

test('suggestions: rules fire, dismissed ones stay hidden, due dates are sensible', () => {
  const now = new Date(2026, 2, 9, 8);
  const out = buildSuggestions({
    birthdays: [{ personName: 'Mom', monthDay: '03-12', inDays: 3 }],
    guessedDates: 2,
    repeatedSearches: [{ q: 'flight to goa', count: 5 }],
    unnamedPeople: 3,
    existing: new Set(['search:flight to goa']),
    now,
  });
  assert.deepEqual(out.map((s) => s.link.type), ['birthday', 'entry', 'photo']);
  assert.match(out[0].text, /Mom's birthday is in 3 days/);
  assert.deepEqual(out[0].link, { type: 'birthday', id: 'birthday:Mom:03-12' });
  assert.deepEqual(out[0].dueAt, new Date(2026, 2, 11, 9)); // 9am the day before
  const today = buildSuggestions({ birthdays: [{ personName: 'Mom', monthDay: '03-09', inDays: 0 }], guessedDates: 0, repeatedSearches: [], unnamedPeople: 0, existing: new Set(), now });
  assert.match(today[0].text, /is today/);
  assert.deepEqual(today[0].dueAt, now);
});

test('gemini parseFaces: drops unknown ids and malformed boxes, clamps, defaults labels', () => {
  const text = JSON.stringify({ images: [
    { id: 'a', faces: [{ box: [0.1, 0.2, 1.5, -1], label: 'Mom' }, { box: [1, 2], label: 'bad' }, { box: [0, 0, 0.1, 0.1], label: 'x'.repeat(80) }] },
    { id: 'zzz', faces: [{ box: [0, 0, 1, 1], label: 'ghost' }] },
  ] });
  const out = parseFaces(text, new Set(['a']));
  assert.deepEqual([...out.keys()], ['a']);
  assert.deepEqual(out.get('a'), [{ box: [0.1, 0.2, 1, 0], label: 'Mom' }, { box: [0, 0, 0.1, 0.1], label: 'unknown#1' }]);
});

test('gemini detectFaces: sends only thumbnail bytes and ids, enforces batch size and key', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => { calls.push({ url, init }); return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: '{"images":[{"id":"p1","faces":[]}]}' }] } }] }) }; };
  const out = await detectFaces({ apiKey: 'k', model: 'gemini-test', images: [{ id: 'p1', data: Buffer.from('jpegbytes') }], fetchImpl });
  assert.equal(out.get('p1').length, 0);
  assert.match(calls[0].url, /models\/gemini-test:generateContent/);
  assert.equal(calls[0].init.headers['x-goog-api-key'], 'k');
  const body = JSON.parse(calls[0].init.body);
  assert.equal(body.contents[0].parts.filter((p) => p.inlineData).length, 1);
  assert.equal(body.contents[0].parts.find((p) => p.inlineData).inlineData.mimeType, 'image/jpeg');
  assert.doesNotMatch(calls[0].init.body, /\.jpg|\/Users\//); // no filenames or paths
  await assert.rejects(detectFaces({ apiKey: 'k', model: 'm', images: Array.from({ length: BATCH_SIZE + 1 }, (_, i) => ({ id: String(i), data: Buffer.alloc(1) })), fetchImpl }), /At most 20/);
  await assert.rejects(detectFaces({ apiKey: '', model: 'm', images: [], fetchImpl }), /No Gemini API key/);
  await assert.rejects(detectFaces({ apiKey: 'k', model: 'm', images: [{ id: 'p', data: Buffer.alloc(1) }], fetchImpl: async () => ({ ok: false, status: 429, json: async () => ({ error: { message: 'quota' } }) }) }), /429: quota/);
});

test('sampler sessions: same app extends, app change or a gap starts a new session', async () => {
  assert.equal(nextSession(null, { app: 'Code' }, 0, 1000).isNew, true);
  const rows = [];
  const store = { insert: async (s) => rows.push({ ...s }) - 1, extend: async (id, end) => { rows[id].end = end; } };
  const script = ['Code', 'Code', 'Slack', 'Code'];
  let now = 0;
  const sampler = createSampler({ read: async () => ({ app: script.shift(), title: '' }), store, intervalMs: 1000, clock: () => now, supported: true });
  for (const t of [0, 1000, 2000, 10_000]) { now = t; await sampler.tick(); } // the last tick follows a long gap (laptop asleep)
  assert.deepEqual(rows.map((r) => [r.app, r.start, r.end]), [['Code', 0, 2000], ['Slack', 2000, 3000], ['Code', 10_000, 11_000]]);
  assert.equal(sampler.health().status, 'ok');
});

test('sampler health: permission denial is reported with a fix link, then recovers', async () => {
  let deny = true;
  const store = { insert: async () => 1, extend: async () => {} };
  const sampler = createSampler({ read: async () => { if (deny) throw new PermissionError('denied'); return { app: 'Code' }; }, store, supported: true });
  await sampler.tick();
  assert.equal(sampler.health().status, 'needs-permission');
  assert.match(sampler.health().fixUrl, /^x-apple\.systempreferences:/);
  deny = false;
  await sampler.tick();
  assert.equal(sampler.health().status, 'ok');
  assert.equal(sampler.health().fixUrl, null);
  assert.equal(createSampler({ supported: false }).health().status, 'unsupported');
});
