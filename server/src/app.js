import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createApi } from './routes/index.js';
import { createSampler } from './usage/sampler.js';
import { hostGuard, originGuard, securityHeaders, rateLimit } from './security.js';
import { RATE_LIMITS, UPLOAD_LIMITS } from './config.js';

export function createApp({ providerFor, fixturesDir, clientDist, dataDir = path.resolve('data'), fetchImpl = fetch, sampler = createSampler() } = {}) {
  const ctx = { dataDir, fixturesDir, providerFor, fetchImpl, sampler, watchers: new Map() };
  const app = express();
  app.locals.ctx = ctx;
  app.disable('x-powered-by');
  app.use(securityHeaders);
  app.use(hostGuard());
  app.use('/api', originGuard());
  // Endpoints that can spend money on a cloud AI provider get a tight limit.
  app.use(['/api/reflections', '/api/chat', '/api/ask', '/api/searches/narrative', '/api/photos/recognize'], rateLimit({ windowMs: RATE_LIMITS.aiWindowMs, max: RATE_LIMITS.aiMaxRequests, message: 'Too many AI requests; wait a minute.' }));
  app.use(express.json({ limit: UPLOAD_LIMITS.jsonBodyLimit }));
  app.use('/api', createApi(ctx));
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

  if (clientDist && fs.existsSync(path.join(clientDist, 'index.html'))) {
    app.use(express.static(clientDist));
    app.get('/{*splat}', (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
  }

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    const status = err.status || (err.name === 'MulterError' ? 400 : err.code === 11000 ? 409 : 500);
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'Server error' : err.message });
  });
  return app;
}
