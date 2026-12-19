import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAsk } from '../src/ask/parse.js';

const NOW = new Date(2026, 11, 19, 10, 0, 0); // Sat 19 Dec 2026
const ALL = ['photos', 'music', 'entries', 'events', 'searches', 'usage', 'stats'];
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// [text, expected] where expected only lists what that row cares about.
const CASES = [
  ['grab me last year march photos', { mode: 'retrieve', sources: ['photos'], from: '2025-03-01', to: '2025-04-01', label: 'March 2025' }],
  ['march photos', { sources: ['photos'], from: '2026-03-01', to: '2026-04-01' }],
  ['photos from december', { sources: ['photos'], from: '2026-12-01', to: '2027-01-01' }],
  ['songs I heard in march 2025', { mode: 'retrieve', sources: ['music'], from: '2025-03-01', to: '2025-04-01' }],
  ['music 2025-03', { sources: ['music'], from: '2025-03-01', to: '2025-04-01' }],
  ['what I wrote march last year', { sources: ['entries'], from: '2025-03-01', to: '2025-04-01' }],
  ['my google searches about python last year', { sources: ['searches'], query: 'python', from: '2025-01-01', to: '2026-01-01', label: '2025' }],
  ['meetings last week', { sources: ['events'], from: '2026-12-07', to: '2026-12-14', label: 'Last week' }],
  ['photos yesterday', { sources: ['photos'], from: '2026-12-18', to: '2026-12-19' }],
  ['entries today', { sources: ['entries'], from: '2026-12-19', to: '2026-12-20' }],
  ['photos this week', { sources: ['photos'], from: '2026-12-14', to: '2026-12-21' }],
  ['songs last month', { sources: ['music'], from: '2026-11-01', to: '2026-12-01' }],
  ['songs this month', { sources: ['music'], from: '2026-12-01', to: '2027-01-01' }],
  ['screen time past 30 days', { sources: ['usage'], from: '2026-11-19', to: '2026-12-20', label: 'Past 30 days' }],
  ['photos from q2 2025', { sources: ['photos'], from: '2025-04-01', to: '2025-07-01', label: 'Q2 2025' }],
  ['photos q1', { sources: ['photos'], from: '2026-01-01', to: '2026-04-01' }],
  ['q4 songs', { sources: ['music'], from: '2026-10-01', to: '2027-01-01' }],
  ['summer photos', { sources: ['photos'], from: '2026-06-01', to: '2026-09-01', label: 'Summer 2026' }],
  ['winter 2025 photos', { sources: ['photos'], from: '2025-12-01', to: '2026-03-01' }],
  ['what happened on this day', { sources: ALL, from: '2026-12-16', to: '2026-12-23', label: 'Around today' }],
  ['everything from 2024', { sources: ALL, from: '2024-01-01', to: '2025-01-01', label: '2024' }],
  ['photos this year', { sources: ['photos'], from: '2026-01-01', to: '2027-01-01' }],
  ['photos of goa in 2025', { sources: ['photos'], query: 'goa', from: '2025-01-01', to: '2026-01-01' }],
  ['how many hours in meetings in march', { sources: ['events', 'stats'], from: '2026-03-01', to: '2026-04-01' }],
  ['photos', { sources: ['photos'], from: null }],
  ['may I see my photos', { sources: ['photos'], from: null }],
  ['photos in may 2025', { sources: ['photos'], from: '2025-05-01', to: '2025-06-01' }],
  ['when did I feel most stressed last year', { mode: 'answer', from: '2025-01-01', to: '2026-01-01' }],
  ['why was october so busy', { mode: 'answer', from: '2026-10-01', to: '2026-11-01' }],
  ['plan a better March', { mode: 'plan', from: '2027-03-01', to: '2027-04-01' }],
  ['help me stop staying up late', { mode: 'plan', label: 'Next 14 days' }],
  ['make me a schedule for next week', { mode: 'plan', from: '2026-12-21', to: '2026-12-28' }],
  ['compare march this year vs last year', { mode: 'compare', compareA: ['2026-03-01', '2026-04-01'], compareB: ['2025-03-01', '2025-04-01'] }],
  ['hours listened 2025 vs 2024', { mode: 'compare', compareA: ['2025-01-01', '2026-01-01'], compareB: ['2024-01-01', '2025-01-01'] }],
  ['compare banana vs apple', { mode: 'retrieve' }], // nothing comparable: falls back to plain retrieval
  ['', { mode: 'retrieve', from: null }],
];

for (const [text, want] of CASES) {
  test(`parseAsk: "${text}"`, () => {
    const p = parseAsk(text, NOW);
    if (want.mode) assert.equal(p.mode, want.mode);
    if (want.sources) assert.deepEqual(p.sources, want.sources);
    if (want.query !== undefined) assert.equal(p.query, want.query);
    if (want.from === null) assert.equal(p.range, null);
    if (want.from) assert.equal(ymd(p.range.from), want.from);
    if (want.to) assert.equal(ymd(p.range.to), want.to);
    if (want.label) assert.equal(p.range.label, want.label);
    if (want.compareA) { assert.deepEqual([ymd(p.compare.a.from), ymd(p.compare.a.to)], want.compareA); assert.deepEqual([ymd(p.compare.b.from), ymd(p.compare.b.to)], want.compareB); }
  });
}

test('parseAsk is pure and caps very long input', () => {
  const a = parseAsk('photos march', NOW), b = parseAsk('photos march', NOW);
  assert.deepEqual(a, b);
  assert.ok(parseAsk('x'.repeat(5000), NOW).text.length <= 500);
});
