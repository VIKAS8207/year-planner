import { pct, deltaPct, isLateNight, topCounts } from './util.js';

// Keyword buckets. No LLM: a query lands in every topic whose pattern matches.
export const TOPICS = {
  travel: /\b(flight|flights|hotel|visa|trip|airport|itinerary|booking|train|goa|passport)\b/i,
  health: /\b(symptom|symptoms|doctor|gym|diet|workout|yoga|sleep|pain|medicine|protein|calories)\b/i,
  money: /\b(price|loan|tax|invest|stock|mutual fund|emi|salary|bank|upi|insurance|crypto)\b/i,
  code: /\b(javascript|python|react|node|mongodb|error|api|css|git|docker|regex|npm|typescript)\b/i,
  shopping: /\b(buy|amazon|flipkart|discount|offer|deal|review|cheap)\b/i,
  learning: /\b(how to|what is|why does|tutorial|learn|course|meaning of|difference between)\b/i,
};

const normalise = (q) => q.toLowerCase().replace(/\s+/g, ' ').trim();
export const REPEAT_MIN = 3;

// queries: SearchQuery docs for one period; prev: the period before it.
export function searchStats(queries, prev = []) {
  const byMonth = new Array(12).fill(0);
  const byHour = new Array(24).fill(0);
  for (const s of queries) { byMonth[s.ts.getMonth()]++; byHour[s.ts.getHours()]++; }
  const counted = topCounts(queries, (s) => normalise(s.q), Infinity);
  const topics = Object.entries(TOPICS)
    .map(([topic, re]) => ({ topic, count: queries.filter((s) => re.test(s.q)).length }))
    .filter((t) => t.count).sort((a, b) => b.count - a.count);
  return {
    total: queries.length,
    deltaPct: deltaPct(queries.length, prev.length),
    uniqueQueries: counted.length,
    lateNightShare: pct(queries.filter((s) => isLateNight(s.ts)).length, queries.length),
    byMonth, byHour, topics,
    topQueries: counted.slice(0, 10).map(({ key, count }) => ({ q: key, count })),
    repeated: counted.filter((c) => c.count >= REPEAT_MIN).slice(0, 10).map(({ key, count }) => ({ q: key, count })),
  };
}
