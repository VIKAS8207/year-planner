async function parse(res) {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
  return body;
}
export const api = {
  get: (p) => fetch(`/api${p}`).then(parse),
  post: (p, data) => fetch(`/api${p}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data || {}) }).then(parse),
  patch: (p, data) => fetch(`/api${p}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data || {}) }).then(parse),
  put: (p, data) => fetch(`/api${p}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data || {}) }).then(parse),
  del: (p) => fetch(`/api${p}`, { method: 'DELETE' }).then(parse),
  upload: (p, files) => { const f = new FormData(); files.forEach((x) => f.append('files', x, x.webkitRelativePath || x.name)); return fetch(`/api${p}`, { method: 'POST', body: f }).then(parse); },
};

export async function runJob(jobId, onTick) {
  for (;;) {
    const j = await api.get(`/jobs/${jobId}`);
    onTick?.(j);
    if (j.status === 'done') return j.result;
    if (j.status === 'error') throw new Error(j.error);
    await new Promise((r) => setTimeout(r, 600));
  }
}

export const fmtDate = (d) => new Date(d).toLocaleDateString('en', { year: 'numeric', month: 'short', day: 'numeric' });
export const fmtDay = (d) => new Date(d).toLocaleDateString('en', { weekday: 'long', month: 'long', day: 'numeric' });
export const fmtTime = (d) => new Date(d).toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit' });

export const isoDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const tomorrowNineAm = (now = new Date()) => { const d = new Date(now); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); return d; };
export const photoUrl = (id, kind = 'thumb') => `/api/photos/${id}/${kind}`;

// Saves a fetched file through the browser (used for .ics exports).
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// POSTs JSON and downloads the text/calendar response.
export async function downloadIcs(path, data, filename) {
  const res = await fetch(`/api${path}`, { method: data ? 'POST' : 'GET', headers: { 'content-type': 'application/json' }, body: data && JSON.stringify(data) });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `Export failed (${res.status})`);
  downloadBlob(await res.blob(), filename);
}
