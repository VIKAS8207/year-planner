import express from 'express';
import { UsageSession } from '../models.js';
import { usageStats } from '../stats/usage.js';
import { getSettings, saveSettings } from '../settings.js';
import { periodRange, dateRange } from './util.js';

export function usageRoutes(ctx) {
  const r = express.Router();

  r.get('/usage/stats', async (req, res) => {
    const { year, from, to, prevFrom } = periodRange(req.query);
    const [settings, cur, prev] = await Promise.all([
      getSettings(),
      UsageSession.find({ start: { $gte: from, $lt: to }, ...(req.query.app && { app: req.query.app }) }, 'app start end').lean(),
      UsageSession.find({ start: { $gte: prevFrom, $lt: from } }, 'start end').lean(),
    ]);
    res.json({ year, stats: usageStats(cur, { overrides: settings.usageCategories, prev, from, to }) });
  });

  r.get('/usage/sessions', async (req, res) => {
    res.json(await UsageSession.find(dateRange('start', req.query.from, req.query.to)).sort({ start: -1 }).limit(1000).lean());
  });

  r.post('/usage/categories', async (req, res) => {
    const map = Object.fromEntries(Object.entries(req.body?.map || {}).map(([app, cat]) => [app.toLowerCase(), String(cat)]));
    res.json({ usageCategories: (await saveSettings({ usageCategories: map })).usageCategories });
  });

  r.get('/usage/health', async (_req, res) => res.json({ ...ctx.sampler.health(), enabled: (await getSettings()).samplerEnabled }));

  return r;
}
