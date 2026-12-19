import { parseAsk } from './parse.js';
import { RETRIEVERS, compareCard } from './cards.js';
import { synthesizeAnswer } from './synthesize.js';
import { generatePlan } from '../plans/generate.js';

const rangeOut = (r) => r && { from: r.from.toISOString(), to: r.to.toISOString(), label: r.label };

// The Ask pipeline. Retrieval is local and key-free; only `answer` and `plan` call the provider you chose.
export async function runAsk({ text, now = new Date(), provider, settings, parsed: preParsed }) {
  const parsed = preParsed || parseAsk(text, now);
  if (!parsed.text) throw Object.assign(new Error('Type a question first.'), { status: 400 });
  const query = { text: parsed.text, mode: parsed.mode, sources: parsed.sources, query: parsed.query, range: rangeOut(parsed.range), compare: parsed.compare && { a: rangeOut(parsed.compare.a), b: rangeOut(parsed.compare.b) } };

  if (parsed.mode === 'plan') {
    const { plan, dropped } = await generatePlan({ goal: parsed.text, window: parsed.range, provider, settings, now });
    return { query, cards: [], plan, dropped };
  }
  if (parsed.mode === 'answer') {
    return { query, cards: [], answer: await synthesizeAnswer({ text: parsed.text, range: parsed.range, provider, settings, now }) };
  }
  if (parsed.mode === 'compare') return { query, cards: [await compareCard(parsed.compare.a, parsed.compare.b)] };

  const cards = (await Promise.all(parsed.sources.map((s) => RETRIEVERS[s]({ range: parsed.range, query: parsed.query })))).filter(Boolean);
  return { query, cards };
}
