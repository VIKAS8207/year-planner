// Recent asks live only in this browser (localStorage). They are never sent to the server.
const KEY = 'yr.recentAsks';
export const MAX_RECENT = 8;

export function loadRecent(storage = localStorage) {
  try {
    const list = JSON.parse(storage.getItem(KEY) || '[]');
    return Array.isArray(list) ? list.filter((x) => typeof x === 'string').slice(0, MAX_RECENT) : [];
  } catch { return []; }
}

// Newest first, no duplicates (case-insensitive), capped.
export function rememberAsk(text, storage = localStorage) {
  const clean = String(text).trim();
  if (!clean) return loadRecent(storage);
  const next = [clean, ...loadRecent(storage).filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, MAX_RECENT);
  storage.setItem(KEY, JSON.stringify(next));
  return next;
}

export function clearRecent(storage = localStorage) { storage.removeItem(KEY); }
