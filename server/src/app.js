import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createApi } from './routes/api.js';

export function createApp({ providerFor, fixturesDir, clientDist } = {}) {
  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use('/api', createApi({ providerFor, fixturesDir }));
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

  if (clientDist && fs.existsSync(path.join(clientDist, 'index.html'))) {
    app.use(express.static(clientDist));
    app.get('/{*splat}', (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
  }

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    const status = err.status || (err.name === 'MulterError' ? 400 : err.code === 11000 ? 409 : 500);
    if (status >= 500) console.error(err);
    res.status(status).json({ error: err.message || 'Server error' });
  });
  return app;
}
