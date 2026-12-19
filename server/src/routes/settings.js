import express from 'express';
import { Entry, CalEvent, Reflection, ChatMsg, Listening, SearchQuery, UsageSession, Photo, Person, FaceTag, Birthday, Reminder, PhotoFolder, Plan } from '../models.js';
import { getSettings, publicSettings, saveSettings } from '../settings.js';
import { makeRedactor } from '../ai/redact.js';
import { evidenceText } from '../ai/retrieve.js';
import { QUERY_LIMITS } from '../config.js';

const MAX_CHANGED_PREVIEW = 6;
const MAX_SAMPLE_PREVIEW = 8;
const EXPORTED = { entries: Entry, events: CalEvent, reflections: Reflection, chat: ChatMsg, listening: Listening, searches: SearchQuery, usage: UsageSession, photos: Photo, people: Person, faceTags: FaceTag, birthdays: Birthday, reminders: Reminder, photoFolders: PhotoFolder, plans: Plan };

export function settingsRoutes(ctx) {
  const r = express.Router();

  r.get('/settings', async (_req, res) => res.json(publicSettings(await getSettings())));

  r.put('/settings', async (req, res) => {
    const saved = await saveSettings(req.body || {});
    if (req.body?.samplerEnabled !== undefined) saved.samplerEnabled ? ctx.sampler.start() : ctx.sampler.stop();
    res.json(publicSettings(saved));
  });

  // Shows what would be sent to a model. Items that actually contain something to scrub come first.
  r.post('/redact/preview', async (req, res) => {
    const settings = await getSettings();
    const redactor = makeRedactor({ enabled: true, names: req.body?.names ?? settings.redactNames });
    let sample;
    if (req.body?.text) {
      sample = [{ ref: 'sample', original: String(req.body.text), sent: redactor.redact(String(req.body.text)) }];
    } else {
      const [entries, events] = await Promise.all([
        Entry.find().sort({ timestamp: -1 }).limit(QUERY_LIMITS.previewEntries).lean(),
        CalEvent.find().sort({ start: -1 }).limit(QUERY_LIMITS.previewEvents).lean(),
      ]);
      const text = evidenceText({ entries, eventGroups: events.map((first) => ({ first, count: 1, hours: 0 })) }, (t) => t).text;
      const changed = [];
      const unchanged = [];
      for (const line of text.split('\n')) {
        if (!line) continue;
        const ref = line.slice(1, line.indexOf(']'));
        const sent = redactor.redact(line);
        if (sent !== line) {
          if (changed.length < MAX_CHANGED_PREVIEW) changed.push({ ref, original: line, sent });
        } else if (unchanged.length < MAX_SAMPLE_PREVIEW) {
          unchanged.push({ ref, original: line, sent });
        }
        if (changed.length >= MAX_CHANGED_PREVIEW && unchanged.length >= 2) break;
      }
      sample = [...changed, ...unchanged.slice(0, Math.max(2, MAX_SAMPLE_PREVIEW - changed.length))];
    }
    res.json({ enabled: settings.redact, counts: redactor.counts, sample, note: 'Only these patterns and the names you list are scrubbed. Review the "sent" column before enabling a cloud provider.' });
  });

  r.get('/export', async (_req, res) => {
    const docs = await Promise.all(Object.values(EXPORTED).map((M) => M.find().lean()));
    res.setHeader('content-disposition', 'attachment; filename="yearreflector-backup.json"');
    res.json({ exportedAt: new Date(), ...Object.fromEntries(Object.keys(EXPORTED).map((k, i) => [k, docs[i]])) });
  });

  return r;
}
