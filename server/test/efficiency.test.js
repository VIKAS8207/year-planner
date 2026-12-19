import test from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { computeStats } from '../src/stats/compute.js';
import { musicStats } from '../src/stats/music.js';
import { searchStats } from '../src/stats/searches.js';
import { usageStats } from '../src/stats/usage.js';
import { fold } from '../src/calendar/ics.js';
import { parseCsv } from '../src/ingest/csv.js';
import { validateMarkdown } from '../src/ai/validate.js';
import { makeRedactor } from '../src/ai/redact.js';
import { isSafeModelName, isSafeOllamaHost, isSafeZipEntryName } from '../src/security.js';
import { containsRe } from '../src/lib/regex.js';
import { httpError } from '../src/lib/errors.js';
import { cleanText, normalizeKey } from '../src/lib/strings.js';
import { dayKey, monthKey, isLeap, tomorrowAtHour } from '../src/lib/dates.js';

const timed = (fn) => {
  const start = performance.now();
  const result = fn();
  return { result, ms: performance.now() - start };
};

test('efficiency: computeStats handles 10k entries + 10k events within budget', () => {
  const base = new Date(2026, 0, 1, 9, 0, 0).getTime();
  const entries = Array.from({ length: 10_000 }, (_, i) => ({
    ref: `E${i + 1}`,
    timestamp: new Date(base + (i % 330) * 86_400_000),
    title: `Note ${i % 50}`,
    body: i % 5 === 0 ? 'Happy and energized about launch planning and health goal.' : 'Tired after meetings on the roadmap.',
    tags: ['work'],
    meta: {},
  }));
  const events = Array.from({ length: 10_000 }, (_, i) => {
    const start = new Date(base + (i % 330) * 86_400_000 + (i % 12) * 3_600_000);
    return { ref: `V${i + 1}`, summary: `Meeting ${i % 25}`, start, end: new Date(start.getTime() + 3_600_000), allDay: false };
  });
  const { result, ms } = timed(() => computeStats(entries, events, { from: new Date(2026, 0, 1), to: new Date(2027, 0, 1), now: new Date(2026, 11, 1) }));
  assert.equal(result.journal.entries, 10_000);
  assert.equal(result.calendar.events, 10_000);
  assert.ok(ms < 1000, `computeStats took ${ms.toFixed(1)} ms (budget: 1000 ms)`);
});

test('efficiency: musicStats handles 25k listens within budget', () => {
  const base = new Date(2026, 0, 1, 10, 0, 0).getTime();
  const listens = Array.from({ length: 25_000 }, (_, i) => ({
    ts: new Date(base + i * 180_000),
    artist: `Artist ${i % 40}`,
    track: `Track ${i % 200}`,
    album: `Album ${i % 30}`,
    msPlayed: i % 9 === 0 ? 12_000 : 180_000,
  }));
  const { result, ms } = timed(() => musicStats(listens));
  assert.equal(result.plays, 25_000);
  assert.equal(result.uniqueArtists, 40);
  assert.ok(ms < 600, `musicStats took ${ms.toFixed(1)} ms (budget: 600 ms)`);
});

test('efficiency: searchStats handles 25k queries within budget', () => {
  const base = new Date(2026, 0, 1, 10, 0, 0).getTime();
  const samples = ['flight to goa', 'react hooks tutorial', 'best protein powder', 'mongodb index error', 'how to invest tax'];
  const queries = Array.from({ length: 25_000 }, (_, i) => ({ q: samples[i % samples.length], ts: new Date(base + i * 300_000) }));
  const { result, ms } = timed(() => searchStats(queries));
  assert.equal(result.total, 25_000);
  assert.equal(result.uniqueQueries, 5);
  assert.ok(ms < 500, `searchStats took ${ms.toFixed(1)} ms (budget: 500 ms)`);
});

test('efficiency: usageStats handles 25k sessions within budget', () => {
  const apps = ['Code', 'Slack', 'Notes', 'Safari', 'Terminal', 'CustomApp'];
  const base = new Date(2026, 0, 1, 9, 0, 0).getTime();
  const sessions = Array.from({ length: 25_000 }, (_, i) => {
    const start = new Date(base + i * 60_000);
    return { app: apps[i % apps.length], start, end: new Date(start.getTime() + 60_000) };
  });
  const { result, ms } = timed(() => usageStats(sessions, { overrides: { customapp: 'Dev' }, from: new Date(2026, 0, 1), to: new Date(2026, 1, 1) }));
  assert.equal(result.hours, 416.7);
  assert.ok(ms < 500, `usageStats took ${ms.toFixed(1)} ms (budget: 500 ms)`);
});

test('efficiency: ICS fold is linear on a 100 KB multi-byte line', () => {
  const input = `SUMMARY:${'é'.repeat(50_000)}`;
  const { result, ms } = timed(() => fold(input));
  assert.equal(result.replaceAll('\r\n ', ''), input);
  assert.ok(ms < 250, `fold took ${ms.toFixed(1)} ms (budget: 250 ms)`);
});

test('efficiency: parseCsv, validateMarkdown and makeRedactor stay fast on large input', () => {
  const csv = `a,b,c\n${Array.from({ length: 10_000 }, (_, i) => `${i},"val ${i}",ok`).join('\n')}`;
  const p = timed(() => parseCsv(csv));
  assert.equal(p.result.length, 10_000);
  assert.ok(p.ms < 500, `parseCsv took ${p.ms.toFixed(1)} ms`);

  const md = Array.from({ length: 1000 }, (_, i) => `- Claim ${i} about work [E1].`).join('\n');
  const v = timed(() => validateMarkdown(md, new Set(['E1'])));
  assert.equal(v.result.stripped, 0);
  assert.ok(v.ms < 250, `validateMarkdown took ${v.ms.toFixed(1)} ms`);

  const redactor = makeRedactor({ enabled: true, names: ['Priya', 'Alex'] });
  const r = timed(() => { for (let i = 0; i < 2000; i++) redactor.redact('Email priya@example.com or 415-555-0134 about Priya.'); });
  assert.ok(redactor.counts.emails === 2000);
  assert.ok(r.ms < 250, `redactor took ${r.ms.toFixed(1)} ms`);
});

test('security validators: model name, ollama host SSRF, zip-slip, regex escaping', () => {
  assert.equal(isSafeModelName('gemini-2.0-flash'), true);
  assert.equal(isSafeModelName('llama3.1:8b'), true);
  assert.equal(isSafeModelName('../other'), false);
  assert.equal(isSafeModelName('a/b'), false);
  assert.equal(isSafeModelName(''), false);

  assert.equal(isSafeOllamaHost('http://localhost:11434'), true);
  assert.equal(isSafeOllamaHost('http://127.0.0.1:11434'), true);
  assert.equal(isSafeOllamaHost('http://169.254.169.254/latest/meta-data'), false);
  assert.equal(isSafeOllamaHost('file:///etc/passwd'), false);
  assert.equal(isSafeOllamaHost('http://user:pass@localhost:11434'), false);
  assert.equal(isSafeOllamaHost('https://evil.example.com', { allowRemote: false }), false);
  assert.equal(isSafeOllamaHost('https://ollama.example.com', { allowRemote: true }), true);

  assert.equal(isSafeZipEntryName('journal/2026-01-01.md'), true);
  assert.equal(isSafeZipEntryName('../etc/passwd'), false);
  assert.equal(isSafeZipEntryName('a/../../b.md'), false);
  assert.equal(isSafeZipEntryName('/etc/passwd'), false);
  assert.equal(isSafeZipEntryName('a\0b.md'), false);

  assert.doesNotThrow(() => containsRe('c++ (test) [a-z]*?'));
  assert.equal(containsRe('c++').test('learning C++ today'), true);
});

test('shared lib helpers: errors, strings, dates', () => {
  const err = httpError('nope', 422);
  assert.equal(err.message, 'nope');
  assert.equal(err.status, 422);
  assert.equal(cleanText('  hi\x00\nthere  ', 20), 'hi there');
  assert.equal(normalizeKey('  Alex   Chen '), 'alex chen');
  const d = new Date(2026, 2, 5, 14, 0, 0);
  assert.equal(dayKey(d), '2026-03-05');
  assert.equal(monthKey(d), '2026-03');
  assert.equal(isLeap(2024), true);
  assert.equal(isLeap(2026), false);
  assert.equal(tomorrowAtHour(d).getHours(), 9);
});
