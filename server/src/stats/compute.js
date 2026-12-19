import { pad2, r1 } from './util.js';

// Pure analytics. No LLM, no DB. Everything the AI says about numbers comes from here.
export const dayKey = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
export const monthKey = (d) => dayKey(d).slice(0, 7);
const dnum = (d) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);

function isoWeek(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const y0 = Date.UTC(t.getUTCFullYear(), 0, 1);
  return `${t.getUTCFullYear()}-W${pad2(Math.ceil(((t - y0) / 864e5 + 1) / 7))}`;
}

const STOP = new Set(('about above after again also always another because been before being between both could did does doing done down during each even every feel felt from further get gets getting going gone good great had has have having here how into just keep kind know like little made make many more most much must need never next not now off once only other our out over own really said same should since some still such take than that the their them then there these they thing things think this those through today told too took under until upon very want was way week well went were what when where which while will with would year yesterday your you i\'m i\'ve it\'s don\'t didn\'t that\'s there\'s').split(/\s+/));
const POS_SET = new Set(['happy', 'excited', 'proud', 'grateful', 'energized', 'energised', 'calm', 'joy', 'love', 'motivated', 'relaxed', 'content', 'thrilled', 'accomplished', 'rested', 'inspired']);
const NEG_SET = new Set(['tired', 'exhausted', 'stressed', 'anxious', 'overwhelmed', 'frustrated', 'burnout', 'burned', 'sad', 'worried', 'drained', 'angry', 'lonely', 'behind', 'stuck', 'dread']);
const INTENT_RE = /\b(goal|resolution|this year|year of|i want to|i will|i'm going to|plan to|intend to|i need to|i should|i promise)\b/i;

const mapAdd = (map, key, inc = 1) => map.set(key, (map.get(key) || 0) + inc);
const topMap = (map, n) => [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n);
const sortedObj = (map, transform = (v) => v) => Object.fromEntries([...map.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([k, v]) => [k, transform(v)]));

export const words = (t) => (t || '').toLowerCase().match(/[a-z][a-z']+/g) || [];
export const snippet = (t, n = 200) => { const s = (t || '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };

export function findIntents(entries, limit = 12) {
  const out = [];
  for (const e of [...entries].sort((a, b) => a.timestamp - b.timestamp)) {
    const sentence = (e.body || '').split(/(?<=[.!?\n])\s+/).find((s) => INTENT_RE.test(s));
    if (sentence) out.push({ ref: e.ref, date: dayKey(e.timestamp), text: snippet(sentence, 180) });
    if (out.length >= limit) break;
  }
  return out;
}

export function computeStats(entries, events, { from, to, now = new Date() }) {
  const asOf = to < now ? new Date(to.getTime() - 1) : now;
  const hrs = (e) => (e.end - e.start) / 36e5;
  const weeksInPeriod = Math.max(1, (asOf - from) / (7 * 864e5));
  const trackHalves = asOf - from > 90 * 864e5;

  // --- calendar + daily (single pass) -----------------------------------
  const byWeek = new Map();
  const byMonth = new Map();
  const eventMonths = new Set();
  const byTitle = new Map();
  const daily = new Map();
  let timedEvents = 0, totalHours = 0, lateEveningEvents = 0, weekendEvents = 0;
  const halfAcc = { H1: { hours: 0, events: 0, lateEvening: 0 }, H2: { hours: 0, events: 0, lateEvening: 0 } };

  for (const e of events) {
    const dk = dayKey(e.start);
    const mk = dk.slice(0, 7);
    eventMonths.add(mk);
    const dayRow = daily.get(dk) || { hours: 0, events: 0, entries: 0 };
    dayRow.events++;
    const duration = hrs(e);
    const isTimed = !e.allDay && duration > 0 && duration <= 12;
    if (isTimed) {
      timedEvents++;
      totalHours += duration;
      dayRow.hours = r1(dayRow.hours + duration);
      mapAdd(byWeek, isoWeek(e.start), duration);
      mapAdd(byMonth, mk, duration);
      const isLate = e.start.getHours() >= 18;
      if (isLate) lateEveningEvents++;
      if (e.start.getDay() === 0 || e.start.getDay() === 6) weekendEvents++;
      const titleKey = e.summary.trim().toLowerCase();
      const row = byTitle.get(titleKey) || { title: e.summary.trim(), count: 0, hours: 0 };
      row.count++;
      row.hours += duration;
      byTitle.set(titleKey, row);
      if (trackHalves) {
        const h = halfAcc[e.start.getMonth() < 6 ? 'H1' : 'H2'];
        h.events++;
        h.hours += duration;
        if (isLate) h.lateEvening++;
      }
    }
    daily.set(dk, dayRow);
  }

  const calendar = {
    events: events.length,
    timedEvents,
    hours: r1(totalHours),
    hoursPerWeek: r1(totalHours / weeksInPeriod),
    lateEveningEvents,
    lateEveningShare: timedEvents ? Math.round((lateEveningEvents / timedEvents) * 100) : 0,
    weekendEvents,
    busiestWeeks: [...byWeek.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([week, h]) => ({ week, hours: r1(h) })),
    hoursByMonth: sortedObj(byMonth, r1),
    topRecurring: [...byTitle.values()].sort((a, b) => b.hours - a.hours).slice(0, 5).map((t) => ({ ...t, hours: r1(t.hours) })),
  };

  // --- journal + themes + mood (single pass) ----------------------------
  const daySet = new Set();
  const byMonthE = new Map();
  const byWeekday = [0, 0, 0, 0, 0, 0, 0];
  const freq = new Map();
  const tagFreq = new Map();
  const moodByMonth = new Map();
  let wc = 0, P = 0, N = 0, guessedCount = 0, lastEntryTs = 0;

  for (const e of entries) {
    const dk = dayKey(e.timestamp);
    const mk = dk.slice(0, 7);
    daySet.add(dk);
    mapAdd(byMonthE, mk);
    byWeekday[e.timestamp.getDay()]++;
    if (e.meta?.dateGuessed) guessedCount++;
    const ts = +e.timestamp;
    if (ts > lastEntryTs) lastEntryTs = ts;
    const dayRow = daily.get(dk) || { hours: 0, events: 0, entries: 0 };
    dayRow.entries++;
    daily.set(dk, dayRow);

    const mood = moodByMonth.get(mk) || { positive: 0, negative: 0 };
    const titleWords = words(e.title);
    const bodyWords = words(e.body);
    wc += bodyWords.length;
    for (const w of titleWords) {
      if (POS_SET.has(w)) { mood.positive++; P++; }
      else if (NEG_SET.has(w)) { mood.negative++; N++; }
      else if (w.length >= 4 && !STOP.has(w)) mapAdd(freq, w);
    }
    for (const w of bodyWords) {
      if (POS_SET.has(w)) { mood.positive++; P++; }
      else if (NEG_SET.has(w)) { mood.negative++; N++; }
      else if (w.length >= 4 && !STOP.has(w)) mapAdd(freq, w);
    }
    moodByMonth.set(mk, mood);
    for (const t of e.tags || []) mapAdd(tagFreq, t);
  }

  const days = [...daySet].sort();
  const nums = days.map((d) => { const [y, m, dd] = d.split('-').map(Number); return Math.floor(Date.UTC(y, m - 1, dd) / 864e5); });
  let longest = 0, run = 0, longestGap = 0;
  for (let i = 0; i < nums.length; i++) {
    run = i && nums[i] - nums[i - 1] === 1 ? run + 1 : 1;
    if (run > longest) longest = run;
    if (i) {
      const gap = nums[i] - nums[i - 1] - 1;
      if (gap > longestGap) longestGap = gap;
    }
  }
  const last = nums.length ? nums[nums.length - 1] : null;
  const today = dnum(asOf);
  let current = 0;
  if (last !== null && today - last <= 1) {
    current = 1;
    for (let i = nums.length - 2; i >= 0 && nums[i + 1] - nums[i] === 1; i--) current++;
  }

  // --- coverage / blind spots ------------------------------------------
  const blindSpots = [];
  const months = [];
  for (let d = new Date(from.getFullYear(), from.getMonth(), 1); d <= asOf; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) months.push(monthKey(d));
  const monthName = (k) => new Date(`${k}-15T12:00:00`).toLocaleString('en', { month: 'long', year: 'numeric' });
  if (!entries.length) blindSpots.push('No journal entries in this period.');
  else {
    const missing = months.filter((m) => !byMonthE.has(m));
    if (missing.length) blindSpots.push(`No journal entries in ${missing.map(monthName).join(', ')}.`);
    const lastE = new Date(lastEntryTs);
    if (dnum(asOf) - dnum(lastE) > 14) blindSpots.push(`No journal entries after ${lastE.toLocaleString('en', { month: 'long', day: 'numeric' })}.`);
  }
  if (!events.length) blindSpots.push('No calendar events in this period.');
  else {
    const missing = months.filter((m) => !eventMonths.has(m));
    if (missing.length) blindSpots.push(`No calendar data for ${missing.map(monthName).join(', ')}.`);
  }
  if (guessedCount > 0) blindSpots.push(`${guessedCount} entries had no date, so the file's modified time was used.`);

  // --- stated intent vs observed behaviour ------------------------------
  const halves = trackHalves
    ? {
      H1: { hours: r1(halfAcc.H1.hours), events: halfAcc.H1.events, lateEvening: halfAcc.H1.lateEvening, lateShare: halfAcc.H1.events ? Math.round((halfAcc.H1.lateEvening / halfAcc.H1.events) * 100) : 0 },
      H2: { hours: r1(halfAcc.H2.hours), events: halfAcc.H2.events, lateEvening: halfAcc.H2.lateEvening, lateShare: halfAcc.H2.events ? Math.round((halfAcc.H2.lateEvening / halfAcc.H2.events) * 100) : 0 },
    }
    : {};

  return {
    period: { from: dayKey(from), to: dayKey(new Date(to.getTime() - 1)) },
    calendar,
    journal: {
      entries: entries.length, words: wc, activeDays: days.length, longestStreak: longest, currentStreak: current, longestGapDays: longestGap,
      byMonth: sortedObj(byMonthE), byWeekday,
    },
    themes: { words: topMap(freq, 15).map(([word, count]) => ({ word, count })), tags: topMap(tagFreq, 8).map(([tag, count]) => ({ tag, count })) },
    mood: { positive: P, negative: N, byMonth: sortedObj(moodByMonth) },
    intents: findIntents(entries),
    halves, blindSpots, daily: Object.fromEntries(daily),
  };
}

export function statsToMarkdown(s) {
  const c = s.calendar, j = s.journal;
  const L = ['## Stats (computed locally, no AI) [S]', ''];
  L.push(`- **Period:** ${s.period.from} → ${s.period.to}`);
  L.push(`- **Calendar:** ${c.timedEvents} timed events, ${c.hours} h total (${c.hoursPerWeek} h/week); ${c.lateEveningEvents} started after 18:00 (${c.lateEveningShare}%), ${c.weekendEvents} on weekends`);
  if (c.busiestWeeks.length) L.push(`- **Busiest weeks:** ${c.busiestWeeks.map((w) => `${w.week} (${w.hours} h)`).join(', ')}`);
  L.push(`- **Journal:** ${j.entries} entries, ${j.words.toLocaleString('en')} words on ${j.activeDays} days; longest streak ${j.longestStreak} days, longest gap ${j.longestGapDays} days`);
  if (s.themes.words.length) L.push(`- **Top themes:** ${s.themes.words.slice(0, 8).map((t) => `${t.word} (${t.count})`).join(', ')}`);
  L.push(`- **Mood words:** ${s.mood.positive} positive vs ${s.mood.negative} negative`);
  if (s.music) L.push(`- **Music:** ${s.music.hours} h over ${s.music.plays} plays; top artists ${s.music.topArtists.join(', ')}; ${s.music.lateNightShare}% played after midnight, ${s.music.skipRatio}% skipped`);
  if (s.usage) L.push(`- **Screen time:** ${s.usage.hours} h tracked (${s.usage.coveragePct}% of days); top apps ${s.usage.topApps.join(', ')}${s.usage.deepWorkRatio === null ? '' : `; deep-work share ${s.usage.deepWorkRatio}%`}`);
  if (s.searches) L.push(`- **Searches:** ${s.searches.total} queries; topics ${s.searches.topics.map((t) => `${t.topic} (${t.count})`).join(', ') || 'none detected'}; ${s.searches.lateNightShare}% after midnight`);
  if (s.halves.H1 && s.halves.H2) L.push(`- **H1 vs H2 meetings:** ${s.halves.H1.hours} h → ${s.halves.H2.hours} h; late-evening share ${s.halves.H1.lateShare}% → ${s.halves.H2.lateShare}%`);
  return L.join('\n');
}

export function blindSpotsToMarkdown(s) {
  return ['## Blind spots (what this reflection cannot know) [S]', '', ...(s.blindSpots.length ? s.blindSpots.map((b) => `- ${b}`) : ['- No gaps detected in the imported data.'])].join('\n');
}
