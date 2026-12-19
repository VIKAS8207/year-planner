import { AI_LIMITS, TIME } from '../config.js';
import { httpError } from '../lib/errors.js';
import { pad2 } from '../lib/dates.js';
import { cleanText } from '../lib/strings.js';

// The honesty gate for plans: an AI draft is only shown if every step is real, dated inside the window and explained.
export const MAX_STEPS = AI_LIMITS.maxPlanSteps;
export const MAX_TEXT = AI_LIMITS.maxPlanText;
const DEFAULT_HOUR = TIME.DEFAULT_DUE_HOUR;

const bad = (message) => httpError(message, 422);
const clean = cleanText;

// A bare date ("2027-03-06") means 09:00 local time.
export function parseDue(value) {
  const s = String(value ?? '').trim();
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T${pad2(DEFAULT_HOUR)}:00:00`) : new Date(s);
  return Number.isNaN(+d) ? null : d;
}

// -> { title, steps:[{text, why, dueAt:Date, source}], dropped:[{text, reason}] }. Throws 422 when nothing usable is left.
export function validatePlan(raw, window) {
  const title = clean(raw?.title).slice(0, 120);
  if (!title) throw bad('The plan has no title.');
  if (!Array.isArray(raw?.steps)) throw bad('The plan has no steps.');
  const steps = [], dropped = [];
  for (const s of raw.steps) {
    const text = clean(s?.text).slice(0, MAX_TEXT);
    const why = clean(s?.why).slice(0, MAX_TEXT);
    const dueAt = parseDue(s?.dueAt);
    const reason = !text ? 'empty text' : !dueAt ? 'no valid date' : (dueAt < window.from || dueAt >= window.to) ? 'date outside the planning window' : !why ? 'no rationale' : steps.length >= MAX_STEPS ? `more than ${MAX_STEPS} steps` : null;
    if (reason) dropped.push({ text: text || '(empty)', reason });
    else steps.push({ text, why, dueAt, done: false, source: 'ai' });
  }
  if (!steps.length) throw bad('None of the suggested steps passed validation, so no plan is shown. Try again or write your own steps.');
  return { title, steps: steps.sort((a, b) => a.dueAt - b.dueAt), dropped };
}

// Steps typed or edited by the user: same shape rules, but their own dates are never rejected for being outside a window.
export function sanitiseUserSteps(rawSteps) {
  if (!Array.isArray(rawSteps) || !rawSteps.length) throw bad('Add at least one step.');
  if (rawSteps.length > MAX_STEPS) throw bad(`A plan can have at most ${MAX_STEPS} steps.`);
  return rawSteps.map((s) => {
    const text = clean(s?.text).slice(0, MAX_TEXT);
    const dueAt = parseDue(s?.dueAt);
    if (!text) throw bad('A step has no text.');
    if (!dueAt) throw bad(`"${text}" needs a valid date.`);
    return { text, why: clean(s?.why).slice(0, MAX_TEXT), dueAt, done: Boolean(s?.done), source: s?.source === 'manual' ? 'manual' : 'ai' };
  });
}
