import { useCallback, useEffect, useState } from 'react';
import { api, fmtDate, fmtTime } from '../api.js';
import { Banner, SourcePanel } from '../components.jsx';

export default function Timeline() {
  const [items, setItems] = useState(null);
  const [f, setF] = useState({ source: 'all', q: '', tag: '' });
  const [err, setErr] = useState('');
  const [open, setOpen] = useState('');
  const [draft, setDraft] = useState({ title: '', body: '', date: new Date().toISOString().slice(0, 10) });

  const load = useCallback(() => {
    const p = new URLSearchParams();
    if (f.source !== 'all') p.set('source', f.source);
    if (f.q) p.set('q', f.q);
    if (f.tag) p.set('tag', f.tag);
    api.get(`/timeline?${p}`).then(setItems).catch((e) => setErr(e.message));
  }, [f]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const save = async () => {
    setErr('');
    try { await api.post('/entries', { title: draft.title, body: draft.body, timestamp: `${draft.date}T12:00:00` }); setDraft({ ...draft, title: '', body: '' }); load(); } catch (e) { setErr(e.message); }
  };
  const groups = [];
  (items || []).forEach((it) => { const k = new Date(it.at).toLocaleString('en', { month: 'long', year: 'numeric' }); (groups.at(-1)?.k === k ? groups.at(-1) : groups[groups.push({ k, list: [] }) - 1]).list.push(it); });

  return (
    <>
      <h1>Timeline</h1>
      <p className="sub">Calendar events and journal entries on one scrolling year. Click an item for the full source.</p>
      <Banner>{err}</Banner>
      <details className="card"><summary>Write a journal entry</summary>
        <div className="row"><input type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} /><input className="grow" placeholder="Title (optional)" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></div>
        <textarea placeholder="What happened? How did it feel?" value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
        <button onClick={save} disabled={!draft.body.trim()}>Save entry</button>
      </details>
      <div className="row" style={{ margin: '14px 0' }}>
        <input className="grow" placeholder="Search entries and events…" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
        <input placeholder="Tag" value={f.tag} onChange={(e) => setF({ ...f, tag: e.target.value })} style={{ width: 110 }} />
        <select value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })}><option value="all">Entries + events</option><option value="entries">Journal only</option><option value="events">Calendar only</option></select>
      </div>
      {items && !items.length && <div className="empty">Nothing here. Import data or loosen the filters.</div>}
      <div className="tl">
        {groups.map((g) => (
          <div key={g.k}><div className="mh">{g.k}</div>
            {g.list.map((it) => (
              <div key={it.ref} className={`item ${it.type}`} onClick={() => setOpen(it.ref)} style={{ cursor: 'pointer' }}>
                <div className="meta"><span>{fmtDate(it.at)}{it.type === 'event' && !it.allDay ? ` · ${fmtTime(it.at)}–${fmtTime(it.end)}` : ''}</span><span>{it.type === 'entry' ? `journal · ${it.source}` : 'calendar'}</span><span>{it.ref}</span></div>
                <b>{it.title}</b>
                {it.type === 'entry' && <p>{it.body.length > 220 ? `${it.body.slice(0, 220)}…` : it.body}</p>}
                {it.tags?.map((t) => <span className="tag" key={t}>{t}</span>)}
              </div>
            ))}
          </div>
        ))}
      </div>
      <SourcePanel refId={open} onClose={() => setOpen('')} />
    </>
  );
}
