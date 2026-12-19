import express from 'express';
import { importRoutes } from './import.js';
import { entryRoutes } from './entries.js';
import { statsRoutes } from './stats.js';
import { reflectionRoutes } from './reflections.js';
import { chatRoutes } from './chat.js';
import { settingsRoutes } from './settings.js';
import { musicRoutes } from './music.js';
import { searchRoutes } from './searches.js';
import { usageRoutes } from './usage.js';
import { photoRoutes } from './photos.js';
import { memoryRoutes } from './memories.js';
import { reminderRoutes } from './reminders.js';
import { askRoutes } from './ask.js';
import { planRoutes } from './plans.js';

// ctx carries everything a route needs from the outside world, so tests can swap it:
// { dataDir, fixturesDir, providerFor, fetchImpl, watchers, sampler }
export function createApi(ctx) {
  const api = express.Router();
  [importRoutes, entryRoutes, statsRoutes, reflectionRoutes, chatRoutes, settingsRoutes, musicRoutes, searchRoutes, usageRoutes, photoRoutes, memoryRoutes, reminderRoutes, askRoutes, planRoutes]
    .forEach((make) => api.use(make(ctx)));
  return api;
}
