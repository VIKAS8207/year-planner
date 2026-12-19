import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv } from '../src/ingest/csv.js';
import { looksLikeSpotify, parseSpotifyRows, parseSpotifyCsv } from '../src/ingest/spotify.js';
import { looksLikeTakeout, parseTakeoutRows, assertNotHtml } from '../src/ingest/takeout.js';
import { parseUploads } from '../src/ingest/index.js';
import { musicStats } from '../src/stats/music.js';
import { searchStats } from '../src/stats/searches.js';
import { usageStats, categoryOf } from '../src/stats/usage.js';

const at = (m, d, h, min = 0) => new Date(2026, m - 1, d, h, min);

test('csv: quoted fields, escaped quotes, CRLF, blank lines', () => {
  const rows = parseCsv('a,b\r\n1,"x, ""y"""\r\n\r\n2,z\r\n');
  assert.deepEqual(rows, [{ a: '1', b: 'x, "y"' }, { a: '2', b: 'z' }]);
});

test('spotify: both export generations parse to the same shape; podcasts and junk are dropped', () => {
  const oldRows = [{ endTime: '2026-03-04 21:15', artistName: 'A', trackName: 'X', msPlayed: 1000 }];
  const newRows = [
    { ts: '2026-03-04T21:15:00Z', ms_played: 1000, master_metadata_track_name: 'X', master_metadata_album_artist_name: 'A', master_metadata_album_album_name: 'LP', spotify_track_uri: 'spotify:track:abc' },
    { ts: '2026-03-04T22:00:00Z', ms_played: 5, master_metadata_track_name: null, master_metadata_album_artist_name: null, episode_name: 'Podcast' },
    { ts: 'garbage', ms_played: 5, master_metadata_track_name: 'T', master_metadata_album_artist_name: 'A' },
  ];
  assert.ok(looksLikeSpotify(oldRows) && looksLikeSpotify(newRows));
  const [o] = parseSpotifyRows(oldRows);
  const n = parseSpotifyRows(newRows);
  assert.equal(n.length, 1);
  assert.equal(+o.ts, +n[0].ts);
  assert.equal(n[0].trackId, 'abc');
  assert.equal(n[0].album, 'LP');
  assert.notEqual(o.key, n[0].key);
  assert.equal(parseSpotifyRows([...oldRows, ...oldRows]).map((r) => r.key).length, 2); // same key: deduped later by the database
});

test('spotify csv: parsed, and a non-Spotify csv gets a clear error', () => {
  const rows = parseSpotifyCsv('endTime,artistName,trackName,msPlayed\n2026-03-04 21:15,A,"Song, the",1000\n');
  assert.equal(rows[0].track, 'Song, the');
  assert.throws(() => parseSpotifyCsv('foo,bar\n1,2\n'), /not a Spotify/);
});

test('takeout: only real searches; visited pages, bad dates and empty queries dropped; html rejected', () => {
  const rows = [
    { header: 'Search', title: 'Searched for Flight to Goa', time: '2026-03-04T10:00:00Z' },
    { header: 'Search', title: 'Visited https://example.com', time: '2026-03-04T10:01:00Z' },
    { header: 'Search', title: 'Searched for ', time: '2026-03-04T10:02:00Z' },
    { header: 'Search', title: 'Searched for x', time: 'nope' },
    { header: 'Other', title: 'Searched for locale-free', time: '2026-03-05T10:00:00Z' },
  ];
  assert.ok(looksLikeTakeout(rows));
  assert.deepEqual(parseTakeoutRows(rows).map((s) => s.q), ['Flight to Goa', 'locale-free']);
  assert.throws(() => assertNotHtml('<html><body>'), /JSON/);
});

test('parseUploads sniffs spotify / takeout / dayone json and explains unknown shapes', () => {
  const json = (v) => Buffer.from(JSON.stringify(v));
  const r = parseUploads([
    { name: 'h.json', buffer: json([{ endTime: '2026-03-04 21:15', artistName: 'A', trackName: 'X', msPlayed: 9 }]) },
    { name: 's.json', buffer: json([{ header: 'Search', title: 'Searched for a', time: '2026-03-04T10:00:00Z' }]) },
    { name: 'weird.json', buffer: json({ hello: 1 }) },
    { name: 'page.html', buffer: Buffer.from('<html></html>') },
  ]);
  assert.equal(r.listens.length, 1);
  assert.equal(r.searches.length, 1);
  assert.deepEqual(r.files.map((f) => f.kind), ['spotify', 'takeout']);
  assert.equal(r.skipped.length, 2);
  assert.match(r.skipped.find((s) => s.name === 'weird.json').reason, /Day One export, Spotify/);
});

test('music stats match hand-computed values', () => {
  const l = (ts, artist, track, msPlayed) => ({ ts, artist, track, msPlayed, album: '' });
  const listens = [
    l(at(3, 4, 23, 30), 'A', 'X', 1_800_000),
    l(at(3, 5, 1, 0), 'A', 'X', 20_000), // a skip, late night
    l(at(3, 5, 3, 0), 'B', 'Y', 1_800_000),
    l(at(3, 5, 3, 31), 'B', 'Y', 1_800_000), // starts 1 min after the previous ended: one binge
  ];
  const s = musicStats(listens, [l(at(3, 1, 12), 'A', 'X', 3_600_000)]);
  assert.equal(s.plays, 4);
  assert.equal(s.hours, 1.5);
  assert.equal(s.deltaPct, 51); // 1.505 h vs 1 h
  assert.equal(s.uniqueTracks, 2);
  assert.equal(s.uniqueArtists, 2);
  assert.equal(s.skipRatio, 25);
  assert.equal(s.lateNightShare, 75);
  assert.equal(s.longestBingeHours, 1);
  assert.equal(s.longestStreakDays, 2);
  assert.equal(s.byMonth[2], 1.5);
  assert.deepEqual(s.topArtists.map((a) => [a.artist, a.plays, a.hours]), [['B', 2, 1], ['A', 2, 0.5]]); // tie on plays -> more hours first
  assert.equal(s.byHour[at(3, 5, 3).getDay()][3], 1);
  assert.deepEqual(s.mostSkipped, [{ track: 'X', artist: 'A', skips: 1 }]);
});

test('music stats on no data are zeros, not NaN', () => {
  const s = musicStats([]);
  assert.equal(s.hours, 0); assert.equal(s.skipRatio, 0); assert.equal(s.deltaPct, null); assert.deepEqual(s.topTracks, []);
});

test('search stats: case-insensitive grouping, repeats, topics, late-night share', () => {
  const q = (text, ts) => ({ q: text, ts });
  const s = searchStats([
    q('Flight to Goa', at(3, 1, 10)), q('flight to goa ', at(3, 2, 23)), q('FLIGHT TO GOA', at(3, 3, 2)), q('react hooks', at(3, 3, 3)),
  ], [q('old', at(2, 1, 1)), q('older', at(2, 1, 2))]);
  assert.equal(s.total, 4);
  assert.equal(s.deltaPct, 100);
  assert.equal(s.uniqueQueries, 2);
  assert.deepEqual(s.repeated, [{ q: 'flight to goa', count: 3 }]);
  assert.equal(s.lateNightShare, 50);
  assert.deepEqual(s.topics, [{ topic: 'travel', count: 3 }, { topic: 'code', count: 1 }]);
  assert.equal(s.byHour[10], 1);
  assert.equal(s.byMonth[2], 4);
});

test('usage stats: hours, categories, deep-work ratio, honest coverage', () => {
  const sess = (app, start, end) => ({ app, start, end });
  const sessions = [
    sess('Code', at(3, 2, 9), at(3, 2, 11)), sess('Slack', at(3, 2, 11), at(3, 2, 12)),
    sess('Notes', at(3, 3, 10), at(3, 3, 11)), sess('YouTube', at(3, 3, 12), at(3, 3, 13)),
  ];
  const s = usageStats(sessions, { from: at(3, 1, 0), to: at(3, 11, 0) });
  assert.equal(s.hours, 5);
  assert.equal(s.topApps[0].app, 'Code');
  assert.equal(s.deepWorkRatio, 75); // Dev+Writing 3 h vs Comms+Social 1 h
  assert.equal(s.trackedDays, 2);
  assert.equal(s.coveragePct, 20); // 2 tracked days of a 10-day span
  assert.equal(categoryOf('YouTube', { youtube: 'Dev' }), 'Dev');
  assert.equal(categoryOf('Unknown App'), 'Other');
});
