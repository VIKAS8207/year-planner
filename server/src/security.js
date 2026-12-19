// Dependency-free HTTP hardening for a local-first app that listens on 127.0.0.1.
// Threats covered: DNS rebinding (Host check), cross-site requests (Origin check), XSS/clickjacking (headers),
// runaway cost or abuse of the AI endpoints (rate limit), SSRF/path traversal, and leaking internals in 500 responses.
import { RATE_LIMITS } from './config.js';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const MODEL_NAME_RE = /^[a-z0-9][a-z0-9._:-]{0,63}$/i;

const hostname = (hostHeader = '') => hostHeader.replace(/:\d+$/, '').toLowerCase();
const forbidden = (res, message) => res.status(403).json({ error: message });

// Rejects requests whose Host is not a loopback name, so a hostile site cannot rebind its DNS to 127.0.0.1.
export function hostGuard(extraHosts = []) {
  const allowed = new Set([...LOCAL_HOSTS, ...extraHosts]);
  return (req, res, next) => (allowed.has(hostname(req.headers.host)) ? next() : forbidden(res, 'Unexpected Host header'));
}

// State-changing requests must come from this app: same-origin, or no Origin at all (curl, tests).
// Browsers always send Origin on cross-site POST/PUT/PATCH/DELETE, so other websites are refused.
export function originGuard(extraOrigins = []) {
  return (req, res, next) => {
    if (SAFE_METHODS.has(req.method)) return next();
    const origin = req.headers.origin;
    if (!origin) return next();
    let url;
    try { url = new URL(origin); } catch { return forbidden(res, 'Bad Origin header'); }
    const ok = extraOrigins.includes(origin) || (LOCAL_HOSTS.has(url.hostname) && url.host === req.headers.host) || (LOCAL_HOSTS.has(url.hostname) && process.env.NODE_ENV !== 'production' && url.port === '5173');
    return ok ? next() : forbidden(res, 'Cross-site requests are not allowed');
  };
}

// CSP allows only our own scripts and styles; photos are same-origin, charts are inline SVG.
const CSP = ["default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "connect-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'"].join('; ');

export function securityHeaders(_req, res, next) {
  res.setHeader('Content-Security-Policy', CSP);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.removeHeader('X-Powered-By');
  next();
}

// Fixed-window limiter per client. `max` requests per `windowMs`; the clock is injectable for tests.
export function rateLimit({ windowMs = RATE_LIMITS.aiWindowMs, max = 10, now = Date.now, message = 'Too many requests, slow down.' } = {}) {
  const hits = new Map();
  return (req, res, next) => {
    const key = req.ip;
    const t = now();
    const entry = hits.get(key);
    if (!entry || t - entry.start >= windowMs) {
      hits.set(key, { start: t, count: 1 });
      if (hits.size > RATE_LIMITS.maxTrackedClients) for (const [k, v] of hits) if (t - v.start >= windowMs) hits.delete(k);
      return next();
    }
    if (++entry.count > max) { res.setHeader('Retry-After', Math.ceil((entry.start + windowMs - t) / 1000)); return res.status(429).json({ error: message }); }
    return next();
  };
}

// Validates model identifiers before interpolating them into upstream API URLs.
export function isSafeModelName(model) {
  return typeof model === 'string' && MODEL_NAME_RE.test(model) && !model.includes('..');
}

// Restricts Ollama host URLs to http/https on loopback by default to prevent SSRF.
export function isSafeOllamaHost(rawHost, { allowRemote = process.env.ALLOW_REMOTE_OLLAMA === '1' } = {}) {
  if (typeof rawHost !== 'string' || !rawHost.trim()) return false;
  let url;
  try { url = new URL(rawHost.trim()); } catch { return false; }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
  if (url.username || url.password) return false;
  return allowRemote || LOCAL_HOSTS.has(url.hostname.toLowerCase());
}

// Rejects absolute paths, null bytes, and parent-directory traversal inside uploaded zip archives.
export function isSafeZipEntryName(entryName) {
  if (typeof entryName !== 'string' || !entryName || entryName.includes('\0')) return false;
  if (entryName.startsWith('/') || entryName.startsWith('\\') || /^[a-z]:/i.test(entryName)) return false;
  const parts = entryName.split(/[\\/]+/);
  return !parts.some((p) => p === '..');
}

// Folders the app must never index or serve from, even if asked.
const BLOCKED_PREFIXES = ['/etc', '/usr', '/bin', '/sbin', '/System', '/Library', '/dev', '/proc', '/sys', '/root', '/private/etc', '/private/var/db', '/var/db'];
export function isSafePhotoFolder(dir, home = process.env.HOME || '') {
  if (!dir || dir === '/' || (home && (dir === home || home.startsWith(`${dir}/`)))) return false;
  if (home && /^(\.|\/\.)/.test(dir.slice(home.length))) return false; // hidden dirs such as ~/.ssh
  return !BLOCKED_PREFIXES.some((p) => dir === p || dir.startsWith(`${p}/`));
}
