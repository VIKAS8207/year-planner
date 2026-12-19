import express from 'express';
import { Birthday } from '../models.js';
import { onThisDay } from '../memories/onthisday.js';
import { upcomingBirthdays, birthdayAlbum } from '../memories/birthdays.js';
import { bad, isObjectId } from './util.js';

const FEED_BIRTHDAY_WINDOW = 7;
const MONTH_DAY = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export function memoryRoutes() {
  const r = express.Router();

  // The "today" view: this day in past years + birthdays coming up, each with last year's photos.
  r.get('/memories/feed', async (req, res) => {
    const date = req.query.date ? new Date(`${req.query.date}T12:00:00`) : new Date();
    if (Number.isNaN(+date)) throw bad('date must look like 2026-03-08');
    const [years, birthdays] = await Promise.all([onThisDay(date), upcomingBirthdays(FEED_BIRTHDAY_WINDOW, date)]);
    res.json({ date, years, birthdays: await Promise.all(birthdays.map(async (b) => ({ ...b, album: await birthdayAlbum(b, date) }))) });
  });

  r.get('/birthdays', async (req, res) => res.json(await upcomingBirthdays(Math.min(Number(req.query.window) || 30, 366))));

  r.post('/birthdays', async (req, res) => {
    const personName = String(req.body?.personName || '').trim();
    const monthDay = String(req.body?.monthDay || '');
    if (!personName || !MONTH_DAY.test(monthDay)) throw bad('Give a name and a date as MM-DD (e.g. 03-12)');
    res.status(201).json(await Birthday.findOneAndUpdate({ personName, monthDay }, { $setOnInsert: { source: 'manual' } }, { upsert: true, returnDocument: 'after' }));
  });

  r.delete('/birthdays/:id', async (req, res) => {
    if (!isObjectId(req.params.id)) throw bad('Birthday not found', 404);
    await Birthday.deleteOne({ _id: req.params.id });
    res.json({ ok: true });
  });

  return r;
}
