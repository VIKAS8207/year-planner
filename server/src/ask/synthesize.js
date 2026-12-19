import { fetchRange, selectEvidence, evidenceText } from '../ai/retrieve.js';
import { makeRedactor } from '../ai/redact.js';
import { validateMarkdown } from '../ai/validate.js';
import { computeStats, statsToMarkdown } from '../stats/compute.js';
import { CITATION_SYSTEM } from '../ai/chat.js';

const DEFAULT_LOOKBACK_DAYS = 365;

// Answer mode: retrieval first, then one LLM call whose every sentence must cite what it was shown (same gate as Chat).
export async function synthesizeAnswer({ text, range, provider, settings, now = new Date() }) {
  const window = range ?? { from: new Date(now.getTime() - DEFAULT_LOOKBACK_DAYS * 864e5), to: now, label: 'Past 12 months' };
  const { entries, events } = await fetchRange(window.from, window.to);
  const redactor = makeRedactor({ enabled: settings.redact, names: settings.redactNames });
  const { text: evidence, shown } = evidenceText(selectEvidence({ entries, events }, { maxEntries: 20, maxEvents: 12 }), redactor.redact);
  if (!shown.size) return { contentMd: `Nothing in your imported data for ${window.label} answers that. Try another period or import more entries.`, stripped: 0, rangeLabel: window.label, redaction: null };
  const stats = statsToMarkdown(computeStats(entries, events, { from: window.from, to: window.to, now }));
  const raw = await provider.complete([
    { role: 'system', content: CITATION_SYSTEM },
    { role: 'user', content: `QUESTION: ${redactor.redact(text)}\n\nSTATS:\n${stats}\n\nEVIDENCE:\n${evidence}` },
  ]);
  const v = validateMarkdown(raw, shown);
  return {
    contentMd: v.clean || 'The model could not produce an answer whose citations check out against your data, so nothing is shown.',
    stripped: v.stripped, rangeLabel: window.label, redaction: settings.redact ? { ...redactor.counts } : null,
  };
}
