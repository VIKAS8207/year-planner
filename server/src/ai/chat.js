import { ChatMsg } from '../models.js';
import { searchEvidence, evidenceText } from './retrieve.js';
import { makeRedactor } from './redact.js';
import { validateMarkdown } from './validate.js';

export const CITATION_SYSTEM = `You answer questions about one person's year using ONLY the EVIDENCE provided.
Rules: cite every sentence with [E12] (journal entry) or [V7] (calendar event). Cite only ids present in the evidence.
If the evidence does not answer the question, say exactly what is missing instead of guessing. No generic advice, no filler.`;

export async function answer({ question, provider, settings }) {
  if (!question?.trim()) throw Object.assign(new Error('Ask a question first'), { status: 400 });
  const ev = await searchEvidence(question, { maxEntries: 14, maxEvents: 8 });
  const redactor = makeRedactor({ enabled: settings.redact, names: settings.redactNames });
  const { text, shown } = evidenceText(ev, redactor.redact);
  await ChatMsg.create({ role: 'user', content: question });
  let content, stripped = 0;
  if (!shown.size) {
    content = 'I found nothing in your imported data that matches that question. Try different words, or import more entries.';
  } else {
    const raw = await provider.complete([
      { role: 'system', content: CITATION_SYSTEM },
      { role: 'user', content: `QUESTION: ${redactor.redact(question)}\n\nEVIDENCE:\n${text}` },
    ]);
    const v = validateMarkdown(raw, shown);
    stripped = v.stripped;
    content = v.clean || 'The model could not produce an answer whose citations check out against your data, so nothing is shown.';
  }
  const refs = [...new Set([...content.matchAll(/\[([EV]\d+)\]/g)].map((m) => m[1]))];
  const msg = await ChatMsg.create({ role: 'assistant', content, citations: refs, stripped });
  return { message: msg, evidence: text.split('\n').filter(Boolean) };
}
