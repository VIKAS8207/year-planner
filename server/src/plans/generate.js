import { fetchRange, selectEvidence, evidenceText } from '../ai/retrieve.js';
import { makeRedactor } from '../ai/redact.js';
import { computeStats, statsToMarkdown } from '../stats/compute.js';
import { validatePlan } from './validate.js';
import { AI_LIMITS } from '../config.js';
import { DAY_MS, dayKey } from '../lib/dates.js';

const LOOKBACK_DAYS = AI_LIMITS.planLookbackDays;
const DAY = DAY_MS;
const SYSTEM = `You draft a short, realistic plan from one person's real data. Use ONLY the STATS and EVIDENCE given.
Return ONLY JSON: {"title": string, "steps": [{"text": string, "why": string, "dueAt": "YYYY-MM-DD"}]}.
Rules: at most 8 steps; every dueAt must fall inside the WINDOW; "why" must name the stat or evidence id ([S], [E12], [V7]) that motivates the step; no generic advice, no medical claims.`;

// Deterministic offline plan (Demo provider): steps spread across the window, motivated by the real stats.
export function cannedPlan({ goal, window, stats }) {
  const days = Math.max(1, Math.round((window.to - window.from) / DAY));
  const late = stats.calendar.lateEveningShare, weekly = stats.calendar.hoursPerWeek;
  const templates = [
    ['Block one no-meeting hour for focused work', `Meetings average ${weekly} h/week in your recent data [S].`],
    [late >= 15 ? 'Keep one evening completely free of meetings' : 'Protect one evening for something you enjoy', `${late}% of recent meetings started after 18:00 [S].`],
    ['Schedule your workout for the morning, before the day fills up', 'Mornings are the easiest slots to protect in your calendar [S].'],
    ['Write a short journal entry about how the week went', `You wrote ${stats.journal.entries} entries in the last ${LOOKBACK_DAYS} days [S].`],
    ['Review this plan: keep, move or drop each step', 'A weekly check-in keeps a plan realistic [S].'],
  ];
  const n = Math.min(templates.length, days);
  return {
    title: `Plan: ${goal.replace(/^plan\s+(?:a|an|for|my)?\s*/i, '').trim() || 'a better period'}`.slice(0, 120),
    steps: templates.slice(0, n).map(([text, why], i) => {
      const day = new Date(window.from.getFullYear(), window.from.getMonth(), window.from.getDate() + Math.floor((i * (days - 1)) / Math.max(1, n - 1)));
      return { text, why, dueAt: dayKey(day) };
    }),
  };
}

const extractJson = (text) => { const a = text.indexOf('{'), b = text.lastIndexOf('}'); if (a < 0 || b < a) return null; try { return JSON.parse(text.slice(a, b + 1)); } catch { return null; } };

// -> { plan:{title, goal, rangeStart, rangeEnd, steps, provider, model}, dropped }. Nothing is saved here.
export async function generatePlan({ goal, window, provider, settings, now = new Date() }) {
  const from = new Date(now.getTime() - LOOKBACK_DAYS * DAY);
  const { entries, events } = await fetchRange(from, now);
  const stats = computeStats(entries, events, { from, to: now, now });
  let raw;
  if (provider.name === 'demo') raw = cannedPlan({ goal, window, stats });
  else {
    const redactor = makeRedactor({ enabled: settings.redact, names: settings.redactNames });
    const { text } = evidenceText(selectEvidence({ entries, events }, { maxEntries: 20, maxEvents: 12 }), redactor.redact);
    const reply = await provider.complete([
      { role: 'system', content: SYSTEM },
      { role: 'user', content: `GOAL: ${redactor.redact(goal)}\nWINDOW: ${window.from.toISOString().slice(0, 10)} to ${new Date(window.to - 1).toISOString().slice(0, 10)}\n\nSTATS:\n${statsToMarkdown(stats)}\n\nEVIDENCE:\n${text}` },
    ], { json: true });
    raw = extractJson(reply);
    if (!raw) throw Object.assign(new Error('The model did not return a usable plan. Try again.'), { status: 502 });
  }
  const { title, steps, dropped } = validatePlan(raw, window);
  return { plan: { title, goal, rangeStart: window.from, rangeEnd: window.to, steps, provider: provider.name, model: provider.model }, dropped };
}
