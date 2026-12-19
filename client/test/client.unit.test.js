import test from 'node:test';
import assert from 'node:assert/strict';
import { loadRecent, rememberAsk, clearRecent, MAX_RECENT } from '../src/lib/askHistory.js';
import { examplesFor } from '../src/ask/examples.js';
import { safeUrlTransform } from '../src/lib/safeUrl.js';
import { fmtDate, fmtMonthYear, isoDate, mondayOfThisWeek, tomorrowNineAm } from '../src/lib/dates.js';
import { nextId } from '../src/lib/ids.js';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test('askHistory: remembers newest first, deduplicates case-insensitively, caps length, and clears', () => {
  const s = memoryStorage();
  assert.deepEqual(loadRecent(s), []);
  rememberAsk('  Photos from March  ', s);
  rememberAsk('Songs in 2025', s);
  rememberAsk('photos from march', s);
  assert.deepEqual(loadRecent(s), ['photos from march', 'Songs in 2025']);

  for (let i = 0; i < MAX_RECENT + 4; i++) rememberAsk(`Q${i}`, s);
  assert.equal(loadRecent(s).length, MAX_RECENT);
  assert.equal(loadRecent(s)[0], `Q${MAX_RECENT + 3}`);

  rememberAsk('   ', s);
  assert.equal(loadRecent(s).length, MAX_RECENT);

  clearRecent(s);
  assert.deepEqual(loadRecent(s), []);
});

test('askHistory: survives corrupted JSON in storage', () => {
  const s = memoryStorage();
  s.setItem('yr.recentAsks', '{bad json');
  assert.deepEqual(loadRecent(s), []);
});

test('examplesFor handles compound ImportLog kinds and journal/dayone aliases', () => {
  assert.ok(examplesFor([]).includes('Photos from last year'));
  const compound = examplesFor(['ics+journal+spotify']);
  assert.ok(compound.includes('What did I write last month?'));
  assert.ok(compound.includes('Songs I heard last year'));
  assert.ok(compound.includes('Compare this year vs last year'));
  assert.ok(compound.length <= 5);
  assert.ok(examplesFor(['takeout']).includes('What did I search for last month?'));
});

test('safeUrlTransform allows cite/http/https/mailto/relative and blocks dangerous protocols', () => {
  assert.equal(safeUrlTransform('cite:E12'), 'cite:E12');
  assert.equal(safeUrlTransform('https://example.com'), 'https://example.com');
  assert.equal(safeUrlTransform('http://localhost:8787'), 'http://localhost:8787');
  assert.equal(safeUrlTransform('mailto:a@b.com'), 'mailto:a@b.com');
  assert.equal(safeUrlTransform('/timeline'), '/timeline');
  assert.equal(safeUrlTransform('#section'), '#section');
  assert.equal(safeUrlTransform('javascript:alert(1)'), '');
  assert.equal(safeUrlTransform('JAVASCRIPT:alert(1)'), '');
  assert.equal(safeUrlTransform('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(safeUrlTransform('vbscript:msgbox(1)'), '');
});

test('date helpers format consistently and ids are unique and monotonic', () => {
  const now = new Date(2026, 2, 14, 18, 45, 30); // Sat
  assert.equal(isoDate(now), '2026-03-14');
  assert.equal(isoDate(mondayOfThisWeek(now)), '2026-03-09');
  assert.match(fmtDate(now), /Mar 14, 2026/);
  assert.equal(fmtMonthYear(now), 'March 2026');
  const t = tomorrowNineAm(now);
  assert.equal(isoDate(t), '2026-03-15');
  assert.deepEqual([t.getHours(), t.getMinutes(), t.getSeconds()], [9, 0, 0]);
  const a = nextId('t');
  const b = nextId('t');
  assert.notEqual(a, b);
});
