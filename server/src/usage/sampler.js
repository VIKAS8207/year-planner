import { UsageSession } from '../models.js';
import { IS_MAC } from '../lib/osascript.js';
import { readFrontmost, PermissionError, PERMISSION_FIX_URL } from './macos.js';

export const SAMPLE_MS = 15_000;

// Pure. A sample at `now` extends the current session if it is the same app and no tick was missed
// (a laptop asleep for minutes leaves a gap, which is reported honestly rather than papered over).
export function nextSession(current, sample, now, intervalMs = SAMPLE_MS) {
  if (current && current.app === sample.app && now - current.end <= intervalMs) return { session: { ...current, end: now + intervalMs }, isNew: false };
  return { session: { app: sample.app, title: sample.title, start: now, end: now + intervalMs }, isNew: true };
}

const mongoStore = {
  insert: async (s) => String((await UsageSession.create({ ...s, start: new Date(s.start), end: new Date(s.end) }))._id),
  extend: (id, end) => UsageSession.updateOne({ _id: id }, { end: new Date(end) }),
};

// Everything external is injectable so the loop is testable without macOS.
export function createSampler({ read = readFrontmost, store = mongoStore, intervalMs = SAMPLE_MS, clock = Date.now, supported = IS_MAC } = {}) {
  let timer = null, current = null, currentId = null;
  const health = { status: supported ? 'stopped' : 'unsupported', lastSampleAt: null, error: null };

  async function tick() {
    try {
      const sample = await read();
      const now = clock();
      const { session, isNew } = nextSession(current, sample, now, intervalMs);
      if (isNew) currentId = await store.insert(session);
      else await store.extend(currentId, session.end);
      current = session;
      Object.assign(health, { status: 'ok', lastSampleAt: new Date(now), error: null });
    } catch (e) {
      current = null; // never stitch across a failure
      Object.assign(health, e instanceof PermissionError ? { status: 'needs-permission', error: e.message } : { status: 'error', error: e.message });
    }
  }

  return {
    tick,
    start() { if (supported && !timer) { tick(); timer = setInterval(tick, intervalMs); timer.unref(); } },
    stop() { clearInterval(timer); timer = null; current = null; if (health.status !== 'unsupported') health.status = 'stopped'; },
    health: () => ({ ...health, running: !!timer, supported, fixUrl: health.status === 'needs-permission' ? PERMISSION_FIX_URL : null }),
  };
}
