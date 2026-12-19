import { parseTimeRange, monthIndexIn, defaultPlanRange } from './timeRange.js';
import { detectMode, detectSources, extractQuery } from './sources.js';

export const MAX_ASK_LENGTH = 500;
const MONTH_NAMES = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

// "compare march this year vs last year": the right-hand side inherits the month from the left when it has none.
function parseComparison(text, now) {
  const [left, right] = text.split(/\bvs\.?\b|\bversus\b|\bcompared? (?:to|with)\b/i);
  if (!right?.trim()) return null;
  const a = parseTimeRange(left, now);
  const month = monthIndexIn(left.toLowerCase());
  let b = parseTimeRange(right, now);
  if (b && month >= 0 && monthIndexIn(right.toLowerCase()) < 0) b = parseTimeRange(`${MONTH_NAMES[month]} ${right}`, now);
  return a && b ? { a, b } : null;
}

// Pure and local: the same text always parses the same way. -> { text, mode, sources, range, compare, query }
export function parseAsk(rawText, now = new Date()) {
  const text = String(rawText ?? '').trim().slice(0, MAX_ASK_LENGTH);
  const { sources, explicit } = detectSources(text);
  const mode = detectMode(text, { explicitSource: explicit });
  const compare = mode === 'compare' ? parseComparison(text, now) : null;
  let range = compare ? compare.a : parseTimeRange(text, now, { future: mode === 'plan' });
  if (mode === 'plan' && !range) range = defaultPlanRange(now);
  return { text, mode: mode === 'compare' && !compare ? 'retrieve' : mode, sources, range, compare, query: extractQuery(text) };
}
