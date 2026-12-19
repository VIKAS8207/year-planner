import express from 'express';
import { Listening } from '../models.js';
import { musicStats } from '../stats/music.js';
import { hours, r1 } from '../stats/util.js';
import { periodRange } from './util.js';

export function musicRoutes() {
  const r = express.Router();
  const load = async (query) => {
    const { year, from, to, prevFrom } = periodRange(query);
    const [cur, prev] = await Promise.all([
      Listening.find({ ts: { $gte: from, $lt: to } }, 'ts track artist album msPlayed').lean(),
      Listening.find({ ts: { $gte: prevFrom, $lt: from } }, 'ts msPlayed').lean(),
    ]);
    const prevByMonth = new Array(12).fill(0);
    let prevMs = 0;
    for (const l of prev) {
      prevMs += l.msPlayed;
      prevByMonth[l.ts.getMonth()] += hours(l.msPlayed);
    }
    return {
      year,
      stats: musicStats(cur, prev),
      prev: { hours: r1(hours(prevMs)), byMonth: prevByMonth.map(r1) },
    };
  };

  r.get('/music/stats', async (req, res) => res.json(await load(req.query)));

  r.get('/music/top', async (req, res) => {
    const kind = req.query.kind === 'artists' ? 'topArtists' : 'topTracks';
    const { year, stats } = await load(req.query);
    res.json({ year, kind, items: stats[kind].slice(0, Math.min(+req.query.limit || 10, 10)) });
  });

  return r;
}
