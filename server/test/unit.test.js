import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateMarkdown, extractRefs } from '../src/ai/validate.js';
import { makeRedactor } from '../src/ai/redact.js';
import { computeStats } from '../src/stats/compute.js';
import { parseIcs } from '../src/ingest/ics.js';
import { parseMarkdown } from '../src/ingest/markdown.js';
import { parseDayOne } from '../src/ingest/dayone.js';
import { parseUploads } from '../src/ingest/index.js';

const fx = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'fixtures', 'sample');
const d = (s, h = 12) => { const [y, m, dd] = s.split('-').map(Number); return new Date(y, m - 1, dd, h); };

test('validator keeps resolvable citations and strips hallucinated ones', () => {
  const md = '## Highlights\n- You ran on Mar 3 [E1].\n- You climbed Everest [E999].\n- A claim with no citation at all.\n- Total hours were 40 [S]. Also [V2].';
  const r = validateMarkdown(md, new Set(['E1', 'V2']));
  assert.match(r.clean, /ran on Mar 3 \[E1\]/);
  assert.doesNotMatch(r.clean, /Everest/);
  assert.doesNotMatch(r.clean, /no citation at all/);
  assert.match(r.clean, /Total hours were 40 \[S\]\. Also \[V2\]/);
  assert.equal(r.stripped, 2);
  assert.deepEqual(r.invalid.map((i) => i.reason), ['unresolved citation E999', 'no citation']);
});

test('validator rejects a cited ref that exists but was never shown to the model', () => {
  assert.equal(validateMarkdown('- Something [E5].', new Set(['E1'])).stripped, 1);
});

test('extractRefs handles combined citations', () => {
  assert.deepEqual([...extractRefs('x [E1, V2] y [S]')].sort(), ['E1', 'S', 'V2']);
});

test('redactor scrubs emails, phones, urls and listed names, but not dates', () => {
  const r = makeRedactor({ enabled: true, names: ['Priya'] });
  const out = r.redact('Mail sam@example.com or 415-555-0134 on 2026-03-04 10:00 at https://x.io/a. priya said hi; Priya left.');
  assert.match(out, /\[EMAIL\]/); assert.match(out, /\[PHONE\]/); assert.match(out, /\[URL\]/);
  assert.match(out, /2026-03-04 10:00/);
  assert.equal((out.match(/\[PERSON-1\]/g) || []).length, 2);
  assert.equal(makeRedactor({ enabled: false }).redact('a@b.co'), 'a@b.co');
});

test('stats match hand-computed values', () => {
  const entries = [
    { ref: 'E1', timestamp: d('2026-03-01'), title: 'a', body: 'I feel tired and stressed today. My goal is to rest.', tags: [] },
    { ref: 'E2', timestamp: d('2026-03-02'), title: 'b', body: 'Happy and proud.', tags: [] },
    { ref: 'E3', timestamp: d('2026-03-03'), title: 'c', body: 'Planning the launch.', tags: [] },
    { ref: 'E4', timestamp: d('2026-03-10'), title: 'd', body: 'Launch day, tired.', tags: [] },
  ];
  const events = [
    { ref: 'V1', summary: 'Standup', start: d('2026-03-02', 9), end: d('2026-03-02', 10), allDay: false },
    { ref: 'V2', summary: 'Dinner call', start: d('2026-03-03', 19), end: d('2026-03-03', 21), allDay: false },
    { ref: 'V3', summary: 'Holiday', start: d('2026-03-04', 0), end: d('2026-03-05', 0), allDay: true },
  ];
  const s = computeStats(entries, events, { from: d('2026-03-01', 0), to: d('2026-04-01', 0), now: d('2026-03-31') });
  assert.equal(s.calendar.hours, 3);
  assert.equal(s.calendar.timedEvents, 2);
  assert.equal(s.calendar.lateEveningEvents, 1);
  assert.equal(s.calendar.lateEveningShare, 50);
  assert.equal(s.journal.entries, 4);
  assert.equal(s.journal.activeDays, 4);
  assert.equal(s.journal.longestStreak, 3);
  assert.equal(s.journal.longestGapDays, 6);
  assert.equal(s.mood.negative, 3); // tired, stressed, tired
  assert.equal(s.mood.positive, 2); // happy, proud
  assert.equal(s.intents.length, 1);
  assert.equal(s.intents[0].ref, 'E1');
  assert.ok(s.blindSpots.some((b) => /after March 10/.test(b)));
});

test('stats report blind spots for empty months', () => {
  const s = computeStats([{ ref: 'E1', timestamp: d('2026-01-05'), title: '', body: 'x', tags: [] }], [], { from: d('2026-01-01', 0), to: d('2027-01-01', 0), now: d('2026-04-15') });
  assert.ok(s.blindSpots.some((b) => /February 2026/.test(b)));
  assert.ok(s.blindSpots.includes('No calendar events in this period.'));
});

test('ics parser: dedupe keys, all-day flag, recurrence expansion', () => {
  const ics = `BEGIN:VCALENDAR\nVERSION:2.0\nBEGIN:VEVENT\nUID:a1\nSUMMARY:Weekly\nDTSTART:20260105T090000\nDTEND:20260105T093000\nRRULE:FREQ=WEEKLY;COUNT=4\nEND:VEVENT\nBEGIN:VEVENT\nUID:a2\nSUMMARY:Holiday\nDTSTART;VALUE=DATE:20260301\nDTEND;VALUE=DATE:20260302\nEND:VEVENT\nEND:VCALENDAR`;
  const ev = parseIcs(ics, { now: new Date(2026, 5, 1) });
  assert.equal(ev.filter((e) => e.summary === 'Weekly').length, 4);
  assert.equal(new Set(ev.map((e) => e.key)).size, ev.length);
  assert.equal(ev.find((e) => e.summary === 'Holiday').allDay, true);
});

test('markdown parser: frontmatter, filename dates, dated sections, guessed dates', () => {
  const a = parseMarkdown('---\ndate: 2026-02-03\ntags: [work]\ntitle: Hi\n---\nBody', { name: 'x.md' })[0];
  assert.equal(a.timestamp.getMonth(), 1); assert.deepEqual(a.tags, ['work']); assert.equal(a.title, 'Hi');
  assert.equal(parseMarkdown('hello', { name: '2026-07-09-foo.md' })[0].timestamp.getDate(), 9);
  assert.equal(parseMarkdown('# 2026-01-01\nOne\n# 2026-01-02\nTwo', { name: 'j.md' }).length, 2);
  const g = parseMarkdown('no date here', { name: 'mystery.md', mtime: new Date(2026, 3, 4) })[0];
  assert.equal(g.meta.dateGuessed, true);
  assert.equal(parseMarkdown('   ', { name: 'e.md' }).length, 0);
});

test('Day One parser + non-DayOne json is skipped with a reason', () => {
  const en = parseDayOne({ entries: [{ creationDate: '2026-02-03T20:00:00Z', text: '# Title\nbody', tags: ['t'], uuid: 'u' }] });
  assert.equal(en[0].title, 'Title'); assert.equal(en[0].sourceType, 'dayone');
  assert.equal(parseDayOne({ nope: 1 }), null);
  const r = parseUploads([{ name: 'weird.json', buffer: Buffer.from('{"a":1}') }, { name: 'pic.png', buffer: Buffer.from('x') }, { name: 'broken.ics', buffer: Buffer.from('not ics') }]);
  assert.equal(r.skipped.length >= 2, true);
});

test('fixtures parse: expected counts', () => {
  const files = [{ name: 'calendar.ics', buffer: fs.readFileSync(path.join(fx, 'calendar.ics')) }];
  for (const f of fs.readdirSync(path.join(fx, 'journal'))) files.push({ name: `journal/${f}`, buffer: fs.readFileSync(path.join(fx, 'journal', f)) });
  const r = parseUploads(files);
  assert.ok(r.events.length > 150);
  assert.ok(r.entries.length > 80);
  assert.equal(r.skipped.length, 0);
});

test('validator does not split sentences inside quoted journal text', () => {
  const r = validateMarkdown('- You wrote "year of health. I want to run three times a week" [E1].', new Set(['E1']));
  assert.equal(r.stripped, 0);
  assert.match(r.clean, /I want to run/);
});
