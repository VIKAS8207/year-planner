import express from 'express';
import { runAsk } from '../ask/index.js';
import { MAX_ASK_LENGTH, parseAsk } from '../ask/parse.js';
import { pickProvider, assertCanGenerate, bad } from './util.js';

export function askRoutes(ctx) {
  const r = express.Router();
  r.post('/ask', async (req, res) => {
    const text = String(req.body?.text ?? '');
    if (text.length > MAX_ASK_LENGTH) throw bad(`Keep it under ${MAX_ASK_LENGTH} characters.`);
    const parsed = parseAsk(text);
    // Only answer and plan modes need an AI provider; retrieval and compare work with no key or settings read.
    const needsAi = parsed.mode === 'answer' || parsed.mode === 'plan';
    const picked = needsAi ? await pickProvider(ctx) : {};
    if (needsAi) assertCanGenerate(picked);
    res.json(await runAsk({ text, parsed, ...picked }));
  });
  return r;
}
