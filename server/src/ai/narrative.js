import { makeRedactor } from './redact.js';
import { validateMarkdown } from './validate.js';

const SYSTEM = `You summarise a person's Google search habits for one year from COUNTS ONLY.
Rules: every sentence must end with the citation [S] (the stats block). Use only numbers and topics provided.
Never quote or reconstruct a raw search query unless a "QUERIES" section is provided, and then quote only from it.
No advice, no moralising, no filler. 4 to 8 bullet points.`;

// Redaction is mandatory for this source: it is the most sensitive one.
export async function generateSearchNarrative({ year, stats, provider, settings }) {
  if (!settings.redact) throw Object.assign(new Error('Turn redaction on in Settings first: search history is too sensitive to send unredacted.'), { status: 400 });
  if (!stats.total) throw Object.assign(new Error(`No searches in ${year}. Import a Google Takeout search export first.`), { status: 422 });
  const redactor = makeRedactor({ enabled: true, names: settings.redactNames });
  const summary = { year, total: stats.total, deltaPct: stats.deltaPct, lateNightShare: stats.lateNightShare, byMonth: stats.byMonth, topics: stats.topics };
  const queries = settings.includeExactSearches ? `\n\nQUERIES (redacted):\n${stats.topQueries.map((t) => `- ${redactor.redact(t.q)} (${t.count}×)`).join('\n')}` : '';
  const raw = await provider.complete([
    { role: 'system', content: SYSTEM },
    { role: 'user', content: `STATS (JSON):\n${JSON.stringify(summary)}${queries}` },
  ]);
  const checked = validateMarkdown(raw, new Set());
  return {
    contentMd: checked.clean || '_The model produced no sentence that passed validation._',
    stripped: checked.stripped,
    redaction: { ...redactor.counts, exactSearchesIncluded: settings.includeExactSearches },
  };
}
