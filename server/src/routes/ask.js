import express from 'express';
import { runAsk } from '../ask/index.js';
import { MAX_ASK_LENGTH } from '../ask/parse.js';
import { pickProvider, assertCanGenerate, bad } from './util.js';
import { parseAsk } from '../ask/parse.js';

export function askRoutes(ctx) {
  const r = express.Router();
  r.post('/ask', async (req, res) => {
    const text = String(req.body?.text ?? '');
    if (text.length > MAX_ASK_LENGTH) throw bad(`Keep it under ${MAX_ASK_LENGTH} characters.`);
    // Only answer and plan modes need an AI provider; retrieval works with no key at all.
    const picked = await pickProvider(ctx);
    if (['answer', 'plan'].includes(parseAsk(text).mode)) assertCanGenerate(picked);
    res.json(await runAsk({ text, ...picked }));
  });
  return r;
}
