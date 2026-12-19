import { Reflection } from '../models.js';
import { computeStats, statsToMarkdown, blindSpotsToMarkdown, monthKey } from '../stats/compute.js';
import { fetchRange, selectEvidence, evidenceText, intentText } from './retrieve.js';
import { makeRedactor } from './redact.js';
import { sourceStats } from '../stats/sources.js';
import { validateMarkdown } from './validate.js';
import { searchEvidence } from './retrieve.js';
import { httpError } from '../lib/errors.js';

export const SYSTEM = (minPoints) => `You write honest reflections from a person's own journal entries and calendar events.

Hard rules:
1. Use ONLY the EVIDENCE, INTENTS and STATS you are given. Never invent events, feelings, people or numbers.
2. Every sentence must carry at least one citation: [E12] for a journal entry, [V7] for a calendar event, [S] for a number from STATS. Cite only ids that appear in the input.
3. Include at least ${minPoints} specific data points (dates, counts, hours, short quoted phrases).
4. No generic self-help filler ("remember to prioritize yourself", "it's important to", "journey", "self-care"). Give no advice unless it follows directly from a cited pattern.
5. Write exactly these sections, in this order, as Markdown bullets with one claim per bullet:
   ## Highlights
   ## Patterns
   ## Contradictions
   Under Contradictions, compare what the person said they wanted (INTENTS) with what the data shows; cite BOTH sides. If there is none, write "None found in the evidence. [S]".
6. Do not write a stats block or a blind-spots section; they are added separately.`;

export function resolvePeriod(kind, period) {
  const bad = (m) => httpError(m, 400);
  if (kind === 'month') {
    const m = /^(\d{4})-(\d{2})$/.exec(period); if (!m) throw bad('Month must look like 2026-03');
    return { from: new Date(+m[1], +m[2] - 1, 1), to: new Date(+m[1], +m[2], 1), label: period };
  }
  if (kind === 'quarter') {
    const m = /^(\d{4})-Q([1-4])$/i.exec(period); if (!m) throw bad('Quarter must look like 2026-Q2');
    const sm = (+m[2] - 1) * 3;
    return { from: new Date(+m[1], sm, 1), to: new Date(+m[1], sm + 3, 1), label: `${m[1]}-Q${m[2]}` };
  }
  if (kind === 'year' || kind === 'theme') {
    const m = /^(\d{4})$/.exec(period); if (!m) throw bad('Year must look like 2026');
    return { from: new Date(+m[1], 0, 1), to: new Date(+m[1] + 1, 0, 1), label: period };
  }
  throw bad('kind must be month, quarter, year or theme');
}

const monthsIn = (from, to) => { const a = []; for (let d = new Date(from); d < to; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) a.push([new Date(d), new Date(d.getFullYear(), d.getMonth() + 1, 1)]); return a; };

// One generate -> validate -> (retry once with feedback) -> strip loop.
async function guarded(provider, messages, allowed) {
  let out = await provider.complete(messages);
  let v = validateMarkdown(out, allowed);
  let retried = false;
  if (v.invalid.length) {
    retried = true;
    const feedback = `These sentences were rejected (${v.invalid.slice(0, 6).map((i) => `"${i.sentence.slice(0, 80)}" → ${i.reason}`).join('; ')}). Rewrite the full answer. Cite only ids that appear in the input; every sentence needs a valid citation.`;
    out = await provider.complete([...messages, { role: 'assistant', content: out }, { role: 'user', content: feedback }]);
    v = validateMarkdown(out, allowed);
  }
  return { ...v, retried };
}

export async function generateReflection({ kind, period, theme = '', provider, settings, force = false, onProgress = () => {} }) {
  const { from, to, label } = resolvePeriod(kind, period);
  if (kind === 'theme' && !theme.trim()) throw Object.assign(new Error('Give a theme to explore, e.g. "burnout"'), { status: 400 });
  if (!force) {
    const cached = await Reflection.findOne({ kind, label, theme: theme.trim() });
    if (cached) return cached;
  }

  let { entries, events } = await fetchRange(from, to);
  let focus = null;
  if (kind === 'theme') {
    focus = await searchEvidence(theme, { from, to, maxEntries: 40, maxEvents: 25 });
    entries = focus.entries;
    const matchedSummaries = new Set(focus.eventGroups.map((g) => g.first.summary.toLowerCase()));
    events = events.filter((e) => matchedSummaries.has(e.summary.toLowerCase()));
  }
  if (!entries.length && !events.length) {
    throw Object.assign(new Error(kind === 'theme' ? `Nothing in ${label} matches "${theme}".` : `No journal entries or calendar events in ${label}. Import data first.`), { status: 422 });
  }

  const baseStats = computeStats(entries, events, { from, to });
  const redactor = makeRedactor({ enabled: settings.redact, names: settings.redactNames });
  const R = redactor.redact;
  // Music, screen time and searches join as locally computed [S] evidence.
  const extra = await sourceStats({ from, to, settings, redact: R });
  const stats = { ...baseStats, ...extra, blindSpots: [...baseStats.blindSpots, ...extra.blindSpots] };
  const allowed = new Set();
  const warnings = [];
  let stripped = 0;

  const months = kind === 'month' || kind === 'theme' ? null : monthsIn(from, to);
  // Slice the already-fetched range by month instead of re-querying MongoDB up to 24 times.
  const monthData = months
    ? months
      .map(([a, b]) => ({
        a,
        b,
        entries: entries.filter((e) => e.timestamp >= a && e.timestamp < b),
        events: events.filter((e) => e.start >= a && e.start < b),
      }))
      .filter((m) => m.entries.length || m.events.length)
    : null;
  onProgress({ total: (monthData?.length || 0) + 1, done: 0, message: 'Computing stats…' });

  const FOCUS = kind === 'theme' ? `THEME: ${R(theme)}\n` : '';
  const header = `PERIOD: ${label}\n${FOCUS}STATS (JSON, computed locally):\n${JSON.stringify({ ...stats, daily: undefined, journal: { ...stats.journal, byWeekday: undefined } })}\n`;

  let body;
  if (!monthData) {
    onProgress({ message: 'Retrieving evidence…' });
    const ev = kind === 'theme' ? focus : selectEvidence({ entries, events }, { maxEntries: 60, maxEvents: 30 });
    const et = evidenceText(ev, R);
    const it = intentText(entries, R);
    [...et.shown, ...it.shown].forEach((r) => allowed.add(r));
    onProgress({ message: `Generating with ${provider.name}…` });
    const g = await guarded(provider, [
      { role: 'system', content: SYSTEM(kind === 'month' ? 5 : 8) },
      { role: 'user', content: `${header}\nINTENTS:\n${it.text || '(none found)'}\n\nEVIDENCE:\n${et.text}` },
    ], allowed);
    body = g.clean; stripped += g.stripped; if (g.retried) warnings.push('First draft had unresolved citations; regenerated once.');
    onProgress({ done: 1 });
  } else {
    const digests = [];
    let i = 0;
    for (const m of monthData) {
      onProgress({ message: `Summarising ${monthKey(m.a)} (${++i}/${monthData.length})…` });
      const ev = selectEvidence(m);
      const et = evidenceText(ev, R);
      const it = intentText(m.entries, R);
      const monthAllowed = new Set([...et.shown, ...it.shown]);
      const mStats = computeStats(m.entries, m.events, { from: m.a, to: m.b });
      const g = await guarded(provider, [
        { role: 'system', content: SYSTEM(5) },
        { role: 'user', content: `PERIOD: ${monthKey(m.a)}\nSTATS (JSON, computed locally):\n${JSON.stringify({ ...mStats, daily: undefined, journal: { ...mStats.journal, byWeekday: undefined } })}\n\nINTENTS:\n${it.text || '(none found)'}\n\nEVIDENCE:\n${et.text}` },
      ], monthAllowed);
      monthAllowed.forEach((r) => allowed.add(r));
      stripped += g.stripped;
      digests.push(`### ${monthKey(m.a)}\n${g.clean}`);
      onProgress({ done: i });
    }
    onProgress({ message: `Synthesising ${label}…` });
    const it = intentText(entries, R);
    it.shown.forEach((r) => allowed.add(r));
    const g = await guarded(provider, [
      { role: 'system', content: SYSTEM(8) },
      { role: 'user', content: `${header}\nINTENTS:\n${it.text || '(none found)'}\n\nMONTHLY DIGESTS (already cited; reuse their citations, add no new ids):\n${digests.join('\n\n')}` },
    ], allowed);
    body = g.clean; stripped += g.stripped; if (g.retried) warnings.push('Synthesis had unresolved citations; regenerated once.');
  }

  if (stripped) warnings.push(`${stripped} sentence(s) removed because their citation did not resolve to real evidence.`);
  if (redactor.enabled) {
    const c = redactor.counts;
    warnings.push(`Redaction on: ${c.emails} emails, ${c.phones} phones, ${c.urls} URLs, ${c.names} names scrubbed before sending.`);
  }
  const contentMd = `${statsToMarkdown(stats)}\n\n${body || '_The model produced no sentence that passed citation validation._'}\n\n${blindSpotsToMarkdown(stats)}\n`;
  const doc = { kind, label, theme: theme.trim(), periodStart: from, periodEnd: to, contentMd, stats: { ...stats, daily: undefined }, provider: provider.name, model: provider.model, warnings, stripped, createdAt: new Date() };
  onProgress({ message: 'Saving…' });
  return Reflection.findOneAndUpdate({ kind, label, theme: doc.theme }, doc, { upsert: true, returnDocument: 'after' });
}
