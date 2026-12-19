import express from 'express';
import { Entry, CalEvent, Listening, Photo, SearchQuery } from '../models.js';
import { computeStats } from '../stats/compute.js';
import { fetchRange } from '../ai/retrieve.js';
import { yearRange } from './util.js';

const DATED_COLLECTIONS = [[Entry, 'timestamp'], [CalEvent, 'start'], [Listening, 'ts'], [Photo, 'takenAt'], [SearchQuery, 'ts']];

// Every year between the earliest and latest record of any source (for the year picker).
async function availableYears() {
  const edges = await Promise.all(DATED_COLLECTIONS.flatMap(([Model, field]) => [1, -1].map(
    (dir) => Model.findOne({}, { [field]: 1 }).sort({ [field]: dir }).lean().then((doc) => doc?.[field]),
  )));
  const years = edges.filter(Boolean).map((d) => d.getFullYear());
  if (!years.length) return [];
  const [min, max] = [Math.min(...years), Math.max(...years)];
  return Array.from({ length: max - min + 1 }, (_, i) => min + i);
}

export function statsRoutes() {
  const r = express.Router();
  r.get('/stats', async (req, res) => {
    const { year, from, to } = yearRange(req.query.year);
    const { entries, events } = await fetchRange(from, to);
    res.json({ year, availableYears: await availableYears(), stats: computeStats(entries, events, { from, to }) });
  });
  return r;
}
