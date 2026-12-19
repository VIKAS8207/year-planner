import express from 'express';
import { SearchQuery } from '../models.js';
import { searchStats } from '../stats/searches.js';
import { generateSearchNarrative } from '../ai/narrative.js';
import { startJob } from '../ai/jobs.js';
import { periodRange, pickProvider, assertCanGenerate } from './util.js';

export function searchRoutes(ctx) {
  const r = express.Router();
  const load = async (query) => {
    const { year, from, to, prevFrom } = periodRange(query);
    const [cur, prev] = await Promise.all([
      SearchQuery.find({ ts: { $gte: from, $lt: to } }, 'q ts').lean(),
      SearchQuery.find({ ts: { $gte: prevFrom, $lt: from } }, 'ts').lean(),
    ]);
    return { year, queries: cur, stats: searchStats(cur, prev) };
  };

  r.get('/searches/stats', async (req, res) => { const { year, stats } = await load(req.query); res.json({ year, stats }); });

  r.get('/searches/top', async (req, res) => {
    const { year, stats } = await load(req.query);
    res.json({ year, items: stats.topQueries.slice(0, Math.min(+req.query.limit || 10, 10)) });
  });

  r.post('/searches/narrative', async (req, res) => {
    const picked = await pickProvider(ctx);
    assertCanGenerate(picked);
    const { year, stats } = await load({ year: req.body?.year, from: req.body?.from, to: req.body?.to });
    const job = startJob(async (set) => {
      set({ message: `Writing ${year} search narrative with ${picked.provider.name}…` });
      return generateSearchNarrative({ year, stats, ...picked });
    });
    res.status(202).json({ jobId: job.id });
  });

  return r;
}
