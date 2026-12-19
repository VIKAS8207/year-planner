import { pct, deltaPct, isLateNight } from './util.js';

// Keyword buckets. No LLM: a query lands in every topic whose pattern matches.
export const TOPICS = {
  travel: /\b(flight|flights|hotel|visa|trip|airport|itinerary|booking|train|goa|passport)\b/i,
  health: /\b(symptom|symptoms|doctor|gym|diet|workout|yoga|sleep|pain|medicine|protein|calories)\b/i,
  money: /\b(price|loan|tax|invest|stock|mutual fund|emi|salary|bank|upi|insurance|crypto)\b/i,
  code: /\b(javascript|python|react|node|mongodb|error|api|css|git|docker|regex|npm|typescript)\b/i,
  shopping: /\b(buy|amazon|flipkart|discount|offer|deal|review|cheap)\b/i,
  learning: /\b(how to|what is|why does|tutorial|learn|course|meaning of|difference between)\b/i,
};
const TOPIC_ENTRIES = Object.entries(TOPICS);

const normalise = (q) => q.toLowerCase().replace(/\s+/g, ' ').trim();
export const REPEAT_MIN = 3;

// queries: SearchQuery docs for one period; prev: the period before it. Single pass over queries.
export function searchStats(queries, prev = []) {
  const byMonth = new Array(12).fill(0);
  const byHour = new Array(24).fill(0);
  const queryCounts = new Map();
  const topicCounts = new Map();
  let lateNight = 0;

  for (const s of queries) {
    byMonth[s.ts.getMonth()]++;
    byHour[s.ts.getHours()]++;
    if (isLateNight(s.ts)) lateNight++;
    const key = normalise(s.q);
    queryCounts.set(key, (queryCounts.get(key) || 0) + 1);
    for (const [topic, re] of TOPIC_ENTRIES) {
      if (re.test(s.q)) topicCounts.set(topic, (topicCounts.get(topic) || 0) + 1);
    }
  }

  const counted = [...queryCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([q, count]) => ({ q, count }));
  const topics = [...topicCounts.entries()]
    .map(([topic, count]) => ({ topic, count }))
    .sort((a, b) => b.count - a.count);

  return {
    total: queries.length,
    deltaPct: deltaPct(queries.length, prev.length),
    uniqueQueries: counted.length,
    lateNightShare: pct(lateNight, queries.length),
    byMonth, byHour, topics,
    topQueries: counted.slice(0, 10),
    repeated: counted.filter((c) => c.count >= REPEAT_MIN).slice(0, 10),
  };
}
