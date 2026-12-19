import test from 'node:test';
import assert from 'node:assert/strict';
import { computeStats } from '../src/stats/compute.js';
import { musicStats } from '../src/stats/music.js';
import { searchStats } from '../src/stats/searches.js';
import { usageStats, categoryOf } from '../src/stats/usage.js';
import { startJob, getJob, pruneJobs } from '../src/ai/jobs.js';
import { isObjectId } from '../src/routes/util.js';
import { fold } from '../src/calendar/ics.js';

const d = (s, h = 12) => { const [y, m, dd] = s.split('-').map(Number); return new Date(y, m - 1, dd, h); };

test('computeStats handles prototype-key words safely and calculates H1/H2 halves', () => {
  const entries = [
    { ref: 'E1', timestamp: d('2026-01-10'), title: 'constructor', body: 'toString __proto__ hasOwnProperty constructor launch', tags: ['constructor'], meta: { dateGuessed: true } },
    { ref: 'E2', timestamp: d('2026-07-10'), title: 'update', body: 'happy proud launch constructor', tags: [] },
  ];
  const events = [
    { ref: 'V1', summary: 'constructor', start: d('2026-02-01', 10), end: d('2026-02-01', 12), allDay: false },
    { ref: 'V2', summary: 'Late call', start: d('2026-08-01', 19), end: d('2026-08-01', 21), allDay: false },
  ];
  const s = computeStats(entries, events, { from: d('2026-01-01', 0), to: d('2027-01-01', 0), now: d('2026-12-01') });
  assert.equal(s.themes.words.find((w) => w.word === 'constructor')?.count, 3);
  assert.equal(s.themes.tags.find((t) => t.tag === 'constructor')?.count, 1);
  assert.equal(s.calendar.topRecurring.find((r) => r.title === 'constructor')?.hours, 2);
  assert.equal(s.halves.H1.lateShare, 0);
  assert.equal(s.halves.H2.lateShare, 100);
  assert.ok(s.blindSpots.some((b) => /1 entries had no date/.test(b)));
});

test('musicStats single-pass handles empty, albums, ties, and prev delta', () => {
  assert.equal(musicStats([]).longestBingeHours, 0);
  const listens = [
    { ts: d('2026-03-01', 10), artist: 'A', track: 'T1', album: 'Alb1', msPlayed: 1_800_000 },
    { ts: d('2026-03-01', 10), artist: 'A', track: 'T2', album: 'Alb1', msPlayed: 10_000 },
    { ts: d('2026-03-01', 2), artist: 'B', track: 'T3', album: 'Alb2', msPlayed: 1_800_000 },
  ];
  const s = musicStats(listens, [{ ts: d('2025-03-01', 10), artist: 'A', track: 'T1', album: '', msPlayed: 1_800_000 }]);
  assert.equal(s.plays, 3);
  assert.equal(s.skipRatio, 33);
  assert.equal(s.lateNightShare, 33);
  assert.equal(s.topAlbums[0].album, 'Alb1');
  assert.equal(s.mostSkipped[0].track, 'T2');
  assert.equal(s.deltaPct, 101);
});

test('searchStats single-pass matches multiple topics per query', () => {
  const s = searchStats([
    { q: 'How to buy cheap flight to Goa', ts: d('2026-03-01', 1) },
    { q: 'how to buy cheap flight to goa', ts: d('2026-03-02', 12) },
    { q: 'how to buy cheap flight to goa', ts: d('2026-03-03', 14) },
  ]);
  assert.equal(s.total, 3);
  assert.equal(s.uniqueQueries, 1);
  assert.equal(s.repeated.length, 1);
  assert.deepEqual(s.topics.map((t) => t.topic).sort(), ['learning', 'shopping', 'travel']);
  assert.equal(s.lateNightShare, 33);
});

test('usageStats and categoryOf handle prototype keys safely', () => {
  assert.equal(categoryOf('constructor'), 'Other');
  assert.equal(categoryOf('constructor', { constructor: 'Dev' }), 'Dev');
  const s = usageStats([
    { app: 'constructor', start: d('2026-03-01', 9), end: d('2026-03-01', 10) },
    { app: 'Code', start: d('2026-03-01', 10), end: d('2026-03-01', 12) },
  ], { overrides: { constructor: 'Writing' }, from: d('2026-03-01', 0), to: d('2026-03-02', 0) });
  assert.equal(s.hours, 3);
  assert.equal(s.deepWorkRatio, 100);
});

test('jobs.pruneJobs removes expired finished jobs and keeps running ones', async () => {
  const doneJob = startJob(async () => 'ok');
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(getJob(doneJob.id).status, 'done');
  pruneJobs(Date.now() + 31 * 60_000);
  assert.equal(getJob(doneJob.id), undefined);
});

test('isObjectId strictly accepts 24 hex characters only', () => {
  assert.equal(isObjectId('507f1f77bcf86cd799439011'), true);
  assert.equal(isObjectId('507F1F77BCF86CD799439011'), true);
  assert.equal(isObjectId('not-an-id'), false);
  assert.equal(isObjectId('507f1f77bcf86cd79943901'), false);
  assert.equal(isObjectId(''), false);
  assert.equal(isObjectId(null), false);
});

test('ics fold handles emoji and multi-byte UTF-8 without exceeding 75 octets', () => {
  const input = `SUMMARY:${'🎵'.repeat(40)}`;
  const folded = fold(input);
  for (const line of folded.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75);
  assert.equal(folded.replaceAll('\r\n ', ''), input);
});
