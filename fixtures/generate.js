// Deterministic sample year (2026): node fixtures/generate.js
// Built-in quirks so the honesty features have something to find:
//  - a "year of health" intent in March, while late-evening meetings grow in H2
//  - no calendar data in August, no journal entries after Nov 9
//  - an email + phone number + a named colleague (Priya) to exercise redaction
//  - v2 sources: a yearly birthday event, Spotify exports (3 formats), a Takeout search file, photos (EXIF + none)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), 'sample');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'journal'), { recursive: true });
for (const d of ['dayone', 'spotify', 'takeout', 'photos']) fs.mkdirSync(path.join(out, d), { recursive: true });

let seed = 42;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const p2 = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const icsDt = (d) => `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}T${p2(d.getHours())}${p2(d.getMinutes())}00`;

// ---- calendar --------------------------------------------------------
const ev = [];
let uid = 0;
const add = (summary, start, hours, extra = '') => {
  const end = new Date(start.getTime() + hours * 36e5);
  ev.push(`BEGIN:VEVENT\nUID:fixture-${++uid}@yearreflector\nSUMMARY:${summary}\nDTSTART:${icsDt(start)}\nDTEND:${icsDt(end)}\n${extra}END:VEVENT`);
};
for (let d = new Date(2026, 0, 1); d < new Date(2026, 11, 1); d.setDate(d.getDate() + 1)) {
  if (d.getMonth() === 7) continue; // August: no calendar data
  const dow = d.getDay();
  if (dow === 0 || dow === 6) continue;
  const day = (h, m = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m);
  if (dow === 1 || dow === 3) add('Team standup', day(9, 30), 0.5);
  if (dow === 2 && rnd() < 0.8) add('Product review', day(14), 1.5, 'LOCATION:Meeting room 2\n');
  if (dow === 4 && rnd() < 0.7) add('1:1 with manager', day(11), 1, 'ATTENDEE:mailto:manager@example.com\n');
  const lateChance = d.getMonth() < 6 ? 0.06 : 0.38; // late meetings grow in H2
  if (rnd() < lateChance) add(pick(['Investor call', 'APAC sync', 'Customer dinner']), day(18 + Math.floor(rnd() * 2), 30), 1.5);
  if (d.getMonth() === 9 && rnd() < 0.6) add('Launch war room', day(15), 3); // October crunch
  if (rnd() < 0.15) add('Gym', day(7), 1); // only a few gym sessions
}
// Yearly all-day birthdays (first occurrence in 2025 so "last year's birthday" photos exist).
for (const [name, ymdStr] of [["Mom's birthday", '20250312'], ['Birthday: Priya', '20251105']]) {
  const next = new Date(+ymdStr.slice(0, 4), +ymdStr.slice(4, 6) - 1, +ymdStr.slice(6) + 1);
  ev.push(`BEGIN:VEVENT\nUID:fixture-bday-${ymdStr}@yearreflector\nSUMMARY:${name}\nDTSTART;VALUE=DATE:${ymdStr}\nDTEND;VALUE=DATE:${next.getFullYear()}${p2(next.getMonth() + 1)}${p2(next.getDate())}\nRRULE:FREQ=YEARLY\nEND:VEVENT`);
}
fs.writeFileSync(path.join(out, 'calendar.ics'), `BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//yearreflector fixture//EN\n${ev.join('\n')}\nEND:VCALENDAR\n`);

// ---- journal (markdown files with frontmatter) ------------------------
const moods = {
  good: ['I felt energized after the morning walk.', 'Proud of how the demo went.', 'Calm evening, finally rested.', 'Grateful for a quiet Saturday.'],
  bad: ['Exhausted again, the late calls are draining me.', 'Feeling overwhelmed and behind on everything.', 'Stressed about the launch, barely slept.', 'Tired, stuck in meetings all day.'],
};
const topics = ['the launch roadmap', 'hiring a designer', 'the pricing page', 'my reading list', 'a call with Priya about the budget', 'planning the offsite', 'running by the river', 'cooking with family'];
const files = [];
let n = 0;
for (let d = new Date(2026, 0, 2); d <= new Date(2026, 10, 9); d.setDate(d.getDate() + 1)) {
  const m = d.getMonth();
  if (m === 5 && d.getDate() > 10) continue; // a June gap
  if (rnd() > (m >= 9 ? 0.75 : 0.4)) continue;
  const bad = (m >= 6 && rnd() < 0.6) || rnd() < 0.2;
  let body = `${pick(bad ? moods.bad : moods.good)} Spent time on ${pick(topics)}. ${pick(bad ? moods.bad : moods.good)}`;
  if (ymd(d) === '2026-01-02') body = 'New year goal: this will be my year of health. I want to run three times a week and sleep before midnight.';
  if (ymd(d) === '2026-03-08') body = 'Resolution check: year of health, so I plan to protect my evenings and stop taking late calls. Reach me at sam@example.com or 415-555-0134 if the plan changes.';
  if (n === 7) body += ' Priya thinks we should rethink the roadmap.';
  const name = `${ymd(d)}-note.md`;
  fs.writeFileSync(path.join(out, 'journal', name), `---\ndate: ${ymd(d)}\ntags: [${bad ? 'work, stress' : 'life'}]\n---\n${body}\n`);
  n++;
}

// ---- Day One style export -------------------------------------------
const d1 = [];
for (let i = 0; i < 6; i++) {
  const d = new Date(2026, 1, 3 + i * 4, 21, 15);
  d1.push({ uuid: `D1-${i}`, creationDate: d.toISOString(), text: `# Day One note ${i + 1}\nStill tired but the launch is shipped. Grateful for the team.`, tags: ['dayone'], location: { placeName: 'Home' } });
}
fs.writeFileSync(path.join(out, 'dayone', 'Journal.json'), JSON.stringify({ metadata: { version: '1.0' }, entries: d1 }, null, 2));
// ---- Spotify: old JSON (2025), new JSON (2026), old CSV (2024) ----------------
const library = Array.from({ length: 12 }, (_, a) => ({ artist: `Artist ${a + 1}`, tracks: Array.from({ length: 4 }, (_, t) => ({ track: `Song ${a + 1}.${t + 1}`, id: `trk${a}x${t}` })) }));
const listensFor = (year, perDay, lateFrom) => {
  const rows = [];
  for (let d = new Date(Date.UTC(year, 0, 1)); d.getUTCFullYear() === year; d.setUTCDate(d.getUTCDate() + 1)) {
    for (let i = 0; i < perDay; i++) {
      const a = library[Math.floor(rnd() ** 2 * library.length)]; // skewed: low artists are favourites
      const t = pick(a.tracks);
      const late = d.getUTCMonth() >= lateFrom && rnd() < 0.3;
      const hour = late ? Math.floor(rnd() * 4) : 8 + Math.floor(rnd() * 14);
      rows.push({ ts: new Date(Date.UTC(year, d.getUTCMonth(), d.getUTCDate(), hour, Math.floor(rnd() * 60))), artist: a.artist, track: t.track, id: t.id, ms: rnd() < 0.12 ? 8000 : 120000 + Math.floor(rnd() * 120000) });
    }
  }
  return rows;
};
const utc = (d) => `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`;
fs.writeFileSync(path.join(out, 'spotify', 'StreamingHistory0.json'), JSON.stringify(listensFor(2025, 4, 13).map((l) => ({ endTime: utc(l.ts), artistName: l.artist, trackName: l.track, msPlayed: l.ms })), null, 1));
fs.writeFileSync(path.join(out, 'spotify', 'Streaming_History_Audio_2026.json'), JSON.stringify(listensFor(2026, 6, 6).map((l) => ({ ts: l.ts.toISOString(), ms_played: l.ms, master_metadata_track_name: l.track, master_metadata_album_artist_name: l.artist, master_metadata_album_album_name: `${l.artist} LP`, spotify_track_uri: `spotify:track:${l.id}` })), null, 1));
fs.writeFileSync(path.join(out, 'spotify', 'StreamingHistory_2024.csv'), `endTime,artistName,trackName,msPlayed\n${listensFor(2024, 2, 13).map((l) => `${utc(l.ts)},${l.artist},"${l.track}",${l.ms}`).join('\n')}\n`);

// ---- Google Takeout search history ----------------------------------------
const queries = ['how to use mongodb text index', 'flight to goa', 'react useEffect cleanup', 'best protein powder price', 'what is a visa on arrival', 'symptoms of burnout', 'python regex tutorial', 'cheap hotel in goa'];
const searches = [];
for (let i = 0; i < 400; i++) {
  const day = new Date(Date.UTC(2026, Math.floor(rnd() * 11), 1 + Math.floor(rnd() * 28), Math.floor(rnd() * 24), Math.floor(rnd() * 60)));
  searches.push({ header: 'Search', title: `Searched for ${pick(queries)}`, time: day.toISOString() });
}
for (let i = 0; i < 5; i++) searches.push({ header: 'Search', title: 'Searched for flight to goa', time: new Date(Date.UTC(2026, 11, 2 + i * 3, 21)).toISOString() }); // repeated this month
searches.push({ header: 'Search', title: 'Visited https://example.com', time: new Date(Date.UTC(2026, 5, 1)).toISOString() });
fs.writeFileSync(path.join(out, 'takeout', 'SearchHistory.json'), JSON.stringify(searches, null, 1));

// ---- Photos: EXIF-dated, plus one without EXIF (date falls back to modified time) ----
const photoDates = ['2024-03-08 10:15', '2025-03-08 16:40', '2025-03-11 12:05', '2025-03-12 19:30', '2025-03-12 20:10', '2024-12-19 09:20', '2025-12-19 18:45', '2026-03-08 11:00'];
const solid = (i) => sharp({ create: { width: 640, height: 480, channels: 3, background: { r: (i * 53) % 220 + 20, g: (i * 97) % 200 + 30, b: (i * 31) % 200 + 40 } } }).jpeg();
for (const [i, when] of photoDates.entries()) {
  await solid(i).withExif({ IFD2: { DateTimeOriginal: `${when.slice(0, 10).replaceAll('-', ':')} ${when.slice(11)}:00` } }).toFile(path.join(out, 'photos', `IMG_${1000 + i}.jpg`));
}
await solid(9).toFile(path.join(out, 'photos', 'Screenshot_no_exif.jpg'));

console.log(`Wrote ${ev.length} events, ${n} markdown entries, ${d1.length} Day One entries to ${out}`);
