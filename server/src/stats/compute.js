// Pure analytics. No LLM, no DB. Everything the AI says about numbers comes from here.
const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const monthKey = (d) => dayKey(d).slice(0, 7);
const dnum = (d) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
const r1 = (n) => Math.round(n * 10) / 10;

function isoWeek(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const y0 = Date.UTC(t.getUTCFullYear(), 0, 1);
  return `${t.getUTCFullYear()}-W${pad(Math.ceil(((t - y0) / 864e5 + 1) / 7))}`;
}

const STOP = new Set(('about above after again also always another because been before being between both could did does doing done down during each even every feel felt from further get gets getting going gone good great had has have having here how into just keep kind know like little made make many more most much must need never next not now off once only other our out over own really said same should since some still such take than that the their them then there these they thing things think this those through today told too took under until upon very want was way week well went were what when where which while will with would year yesterday your you i\'m i\'ve it\'s don\'t didn\'t that\'s there\'s').split(/\s+/));
const POS = ['happy', 'excited', 'proud', 'grateful', 'energized', 'energised', 'calm', 'joy', 'love', 'motivated', 'relaxed', 'content', 'thrilled', 'accomplished', 'rested', 'inspired'];
const NEG = ['tired', 'exhausted', 'stressed', 'anxious', 'overwhelmed', 'frustrated', 'burnout', 'burned', 'sad', 'worried', 'drained', 'angry', 'lonely', 'behind', 'stuck', 'dread'];
const INTENT_RE = /\b(goal|resolution|this year|year of|i want to|i will|i'm going to|plan to|intend to|i need to|i should|i promise)\b/i;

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
  const timed = events.filter((e) => !e.allDay && (e.end - e.start) / 36e5 <= 12 && (e.end - e.start) > 0);
  const hrs = (e) => (e.end - e.start) / 36e5;
  const weeksInPeriod = Math.max(1, (asOf - from) / (7 * 864e5));

  // --- calendar ---------------------------------------------------------
  const byWeek = {}; const byMonth = {};
  for (const e of timed) {
    byWeek[isoWeek(e.start)] = (byWeek[isoWeek(e.start)] || 0) + hrs(e);
    byMonth[monthKey(e.start)] = (byMonth[monthKey(e.start)] || 0) + hrs(e);
  }
  const totalHours = timed.reduce((s, e) => s + hrs(e), 0);
  const late = timed.filter((e) => e.start.getHours() >= 18);
  const weekend = timed.filter((e) => [0, 6].includes(e.start.getDay()));
  const byTitle = {};
  for (const e of timed) { const k = e.summary.trim().toLowerCase(); (byTitle[k] ||= { title: e.summary.trim(), count: 0, hours: 0 }); byTitle[k].count++; byTitle[k].hours += hrs(e); }
  const calendar = {
    events: events.length, timedEvents: timed.length, hours: r1(totalHours), hoursPerWeek: r1(totalHours / weeksInPeriod),
    lateEveningEvents: late.length, lateEveningShare: timed.length ? Math.round((late.length / timed.length) * 100) : 0,
    weekendEvents: weekend.length,
    busiestWeeks: Object.entries(byWeek).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([week, h]) => ({ week, hours: r1(h) })),
    hoursByMonth: Object.fromEntries(Object.entries(byMonth).sort().map(([k, v]) => [k, r1(v)])),
    topRecurring: Object.values(byTitle).sort((a, b) => b.hours - a.hours).slice(0, 5).map((t) => ({ ...t, hours: r1(t.hours) })),
  };

  // --- journal ----------------------------------------------------------
  const days = [...new Set(entries.map((e) => dayKey(e.timestamp)))].sort();
  const nums = days.map((d) => { const [y, m, dd] = d.split('-').map(Number); return Math.floor(Date.UTC(y, m - 1, dd) / 864e5); });
  let longest = 0, run = 0, longestGap = 0;
  nums.forEach((n, i) => {
    run = i && n - nums[i - 1] === 1 ? run + 1 : 1; longest = Math.max(longest, run);
    if (i) longestGap = Math.max(longestGap, n - nums[i - 1] - 1);
  });
  const last = nums.length ? nums[nums.length - 1] : null;
  const today = dnum(asOf);
  let current = 0;
  if (last !== null && today - last <= 1) { current = 1; for (let i = nums.length - 2; i >= 0 && nums[i + 1] - nums[i] === 1; i--) current++; }
  const wc = entries.reduce((s, e) => s + words(e.body).length, 0);
  const byMonthE = {}; const byWeekday = [0, 0, 0, 0, 0, 0, 0];
  for (const e of entries) { byMonthE[monthKey(e.timestamp)] = (byMonthE[monthKey(e.timestamp)] || 0) + 1; byWeekday[e.timestamp.getDay()]++; }

  // --- themes + mood ----------------------------------------------------
  const freq = {}; const tagFreq = {}; const moodByMonth = {};
  const pos = new Set(POS), neg = new Set(NEG);
  let P = 0, N = 0;
  for (const e of entries) {
    const mk = monthKey(e.timestamp);
    const m = (moodByMonth[mk] ||= { positive: 0, negative: 0 });
    for (const w of words(`${e.title} ${e.body}`)) {
      if (pos.has(w)) { m.positive++; P++; }
      if (neg.has(w)) { m.negative++; N++; }
      if (w.length >= 4 && !STOP.has(w) && !pos.has(w) && !neg.has(w)) freq[w] = (freq[w] || 0) + 1;
    }
    for (const t of e.tags || []) tagFreq[t] = (tagFreq[t] || 0) + 1;
  }
  const top = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n);

  // --- coverage / blind spots ------------------------------------------
  const blindSpots = [];
  const months = [];
  for (let d = new Date(from.getFullYear(), from.getMonth(), 1); d <= asOf; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) months.push(monthKey(d));
  const monthName = (k) => new Date(`${k}-15T12:00:00`).toLocaleString('en', { month: 'long', year: 'numeric' });
  if (!entries.length) blindSpots.push('No journal entries in this period.');
  else {
    const missing = months.filter((m) => !byMonthE[m]);
    if (missing.length) blindSpots.push(`No journal entries in ${missing.map(monthName).join(', ')}.`);
    const lastE = new Date(entries.reduce((m, e) => Math.max(m, +e.timestamp), 0));
    if (dnum(asOf) - dnum(lastE) > 14) blindSpots.push(`No journal entries after ${lastE.toLocaleString('en', { month: 'long', day: 'numeric' })}.`);
  }
  if (!events.length) blindSpots.push('No calendar events in this period.');
  else {
    const missing = months.filter((m) => !byMonth[m] && !events.some((e) => monthKey(e.start) === m));
    if (missing.length) blindSpots.push(`No calendar data for ${missing.map(monthName).join(', ')}.`);
  }
  if (entries.length && entries.some((e) => e.meta?.dateGuessed)) blindSpots.push(`${entries.filter((e) => e.meta?.dateGuessed).length} entries had no date, so the file's modified time was used.`);

  // --- stated intent vs observed behaviour ------------------------------
  const halves = {};
  if (asOf - from > 90 * 864e5) {
    for (const [name, test] of [['H1', (d) => d.getMonth() < 6], ['H2', (d) => d.getMonth() >= 6]]) {
      const t = timed.filter((e) => test(e.start));
      const l = t.filter((e) => e.start.getHours() >= 18);
      halves[name] = { hours: r1(t.reduce((s, e) => s + hrs(e), 0)), events: t.length, lateEvening: l.length, lateShare: t.length ? Math.round((l.length / t.length) * 100) : 0 };
    }
  }

  const daily = {};
  for (const e of events) { const k = dayKey(e.start); (daily[k] ||= { hours: 0, events: 0, entries: 0 }); daily[k].events++; if (!e.allDay && e.end > e.start && hrs(e) <= 12) daily[k].hours = r1(daily[k].hours + hrs(e)); }
  for (const e of entries) { const k = dayKey(e.timestamp); (daily[k] ||= { hours: 0, events: 0, entries: 0 }); daily[k].entries++; }

  return {
    period: { from: dayKey(from), to: dayKey(new Date(to.getTime() - 1)) },
    calendar,
    journal: {
      entries: entries.length, words: wc, activeDays: days.length, longestStreak: longest, currentStreak: current, longestGapDays: longestGap,
      byMonth: Object.fromEntries(Object.entries(byMonthE).sort()), byWeekday,
    },
    themes: { words: top(freq, 15).map(([word, count]) => ({ word, count })), tags: top(tagFreq, 8).map(([tag, count]) => ({ tag, count })) },
    mood: { positive: P, negative: N, byMonth: Object.fromEntries(Object.entries(moodByMonth).sort()) },
    intents: findIntents(entries),
    halves, blindSpots, daily,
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
