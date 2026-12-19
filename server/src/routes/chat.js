import express from 'express';
import { ChatMsg } from '../models.js';
import { answer } from '../ai/chat.js';
import { pickProvider } from './util.js';

export function chatRoutes(ctx) {
  const r = express.Router();
  r.get('/chat', async (_req, res) => res.json(await ChatMsg.find().sort({ createdAt: 1 }).limit(200).lean()));
  r.delete('/chat', async (_req, res) => { await ChatMsg.deleteMany({}); res.json({ ok: true }); });
  r.post('/chat', async (req, res) => {
    const { settings, provider } = await pickProvider(ctx);
    res.json(await answer({ question: req.body?.question, provider, settings }));
  });
  return r;
}
