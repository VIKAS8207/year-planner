import express from 'express';
import { Listening } from '../models.js';
import { musicStats } from '../stats/music.js';
import { yearRange } from './util.js';

export function musicRoutes() {
  const r = express.Router();
  const load = async (query) => {
    const { year, from, to, prevFrom } = yearRange(query.year);
    const [cur, prev] = await Promise.all([Listening.find({ ts: { $gte: from, $lt: to } }).lean(), Listening.find({ ts: { $gte: prevFrom, $lt: from } }).lean()]);
    return { year, stats: musicStats(cur, prev) };
  };

  r.get('/music/stats', async (req, res) => res.json(await load(req.query)));

  r.get('/music/top', async (req, res) => {
    const kind = req.query.kind === 'artists' ? 'topArtists' : 'topTracks';
    const { year, stats } = await load(req.query);
    res.json({ year, kind, items: stats[kind].slice(0, Math.min(+req.query.limit || 10, 10)) });
  });

  return r;
}
