import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { hostGuard, originGuard, securityHeaders, rateLimit, isSafePhotoFolder } from '../src/security.js';

async function serve(setup) {
  const app = express();
  setup(app);
  app.all('/x', (_req, res) => res.json({ ok: true }));
  const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  return { base: `http://127.0.0.1:${server.address().port}`, port: server.address().port, close: () => server.close() };
}

test('hostGuard blocks DNS-rebinding hosts', async () => {
  const s = await serve((a) => a.use(hostGuard()));
  assert.equal((await fetch(`${s.base}/x`)).status, 200);
  // fetch() forbids overriding Host, so use a raw request.
  const { request } = await import('node:http');
  const status = await new Promise((resolve) => request({ host: '127.0.0.1', port: s.port, path: '/x', headers: { Host: 'evil.example.com' } }, (r) => resolve(r.statusCode)).end());
  assert.equal(status, 403);
  s.close();
});

test('originGuard refuses cross-site writes but allows same-origin and header-less calls', async () => {
  const s = await serve((a) => a.use(originGuard()));
  const post = (headers) => fetch(`${s.base}/x`, { method: 'POST', headers });
  assert.equal((await post({ Origin: 'https://evil.example.com' })).status, 403);
  assert.equal((await post({ Origin: 'null' })).status, 403);
  assert.equal((await post({ Origin: `http://127.0.0.1:${s.port}` })).status, 200);
  assert.equal((await post({})).status, 200);
  assert.equal((await fetch(`${s.base}/x`, { headers: { Origin: 'https://evil.example.com' } })).status, 200); // reads are not state changes
  s.close();
});

test('securityHeaders sets CSP, nosniff and frame protection', async () => {
  const s = await serve((a) => a.use(securityHeaders));
  const h = (await fetch(`${s.base}/x`)).headers;
  assert.match(h.get('content-security-policy'), /default-src 'self'/);
  assert.match(h.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.equal(h.get('x-content-type-options'), 'nosniff');
  assert.equal(h.get('x-frame-options'), 'DENY');
  s.close();
});

test('rateLimit answers 429 with Retry-After, then recovers after the window', async () => {
  let t = 0;
  const s = await serve((a) => a.use(rateLimit({ max: 2, windowMs: 1000, now: () => t })));
  assert.equal((await fetch(`${s.base}/x`)).status, 200);
  assert.equal((await fetch(`${s.base}/x`)).status, 200);
  const blocked = await fetch(`${s.base}/x`);
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get('retry-after')) >= 1);
  t = 1500;
  assert.equal((await fetch(`${s.base}/x`)).status, 200);
  s.close();
});

test('isSafePhotoFolder rejects root, home, hidden and system folders', () => {
  const home = '/Users/sam';
  for (const bad of ['/', '/Users/sam', '/Users', '/Users/sam/.ssh', '/etc', '/etc/ssl', '/System/Library', '']) assert.equal(isSafePhotoFolder(bad, home), false, bad);
  for (const good of ['/Users/sam/Pictures', '/Volumes/Photos/2026']) assert.equal(isSafePhotoFolder(good, home), true, good);
});
