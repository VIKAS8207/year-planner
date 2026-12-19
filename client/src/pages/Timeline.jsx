import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, fmtDate, fmtTime, isoDate, photoUrl } from '../api.js';
import { useAsync, useDebounced, useRangeFilter } from '../hooks.js';
import { Async, Card, EmptyState, FilterChip, PageHeader, Select } from '../components/ui.jsx';
import { SourcePanel } from '../components/Md.jsx';
import { Lightbox } from '../components/Lightbox.jsx';
import { useToast } from '../components/toast.jsx';

const monthOf = (d) => new Date(d).toLocaleString('en', { month: 'long', year: 'numeric' });
const groupByMonth = (items) => items.reduce((groups, it) => {
  const key = monthOf(it.at);
  (groups.at(-1)?.key === key ? groups.at(-1) : groups[groups.push({ key, list: [] }) - 1]).list.push(it);
  return groups;
}, []);

function EntryForm({ onSaved }) {
  const [draft, setDraft] = useState({ title: '', body: '', date: isoDate() });
  const toast = useToast();
  const save = async () => {
    try { await api.post('/entries', { title: draft.title, body: draft.body, timestamp: `${draft.date}T12:00:00` }); setDraft({ ...draft, title: '', body: '' }); onSaved(); } catch (e) { toast(e.message, 'error'); }
  };
  return (
    <details className="card"><summary>Write a journal entry</summary>
      <div className="row"><input type="date" aria-label="Entry date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} /><input className="grow" aria-label="Entry title" placeholder="Title (optional)" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></div>
      <textarea aria-label="Journal entry" placeholder="What happened? How did it feel?" value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
      <button onClick={save} disabled={!draft.body.trim()}>Save entry</button>
    </details>
  );
}

function Item({ it, onOpen }) {
  return (
    <div className={`item ${it.type}`} role="button" tabIndex={0} onClick={onOpen} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(); } }} aria-label={it.type === 'photo' ? `Open photo from ${fmtDate(it.at)}` : `Open source ${it.ref}: ${it.title}`}>
      <div className="meta">
        <span>{fmtDate(it.at)}{it.type === 'event' && !it.allDay ? ` · ${fmtTime(it.at)}–${fmtTime(it.end)}` : ''}</span>
        <span>{it.type === 'entry' ? `journal · ${it.source}` : it.type === 'event' ? 'calendar' : `photo${it.guessed ? ' · date guessed' : ''}`}</span>
        {it.type !== 'photo' && <span>{it.ref}</span>}
      </div>
      {it.type === 'photo' ? <img src={photoUrl(it.ref)} alt="" /> : <b>{it.title}</b>}
      {it.type === 'entry' && <p>{it.body.length > 220 ? `${it.body.slice(0, 220)}…` : it.body}</p>}
      {it.tags?.map((t) => <span className="tag" key={t}>{t}</span>)}
    </div>
  );
}

export default function Timeline() {
  const [params, setParams] = useSearchParams();
  const [filters, setFilters] = useState({ source: params.get('source') || 'all', tag: '' });
  const range = useRangeFilter();
  const q = params.get('q') || '';
  const debouncedQ = useDebounced(q);
  const state = useAsync(() => {
    const p = new URLSearchParams({ source: filters.source });
    if (debouncedQ) p.set('q', debouncedQ);
    if (filters.tag) p.set('tag', filters.tag);
    return api.get(`/timeline?${p}${range.query ? `&${range.query}` : ''}`);
  }, [debouncedQ, filters.source, filters.tag, range.query]);
  const [cite, setCite] = useState('');
  const [photo, setPhoto] = useState(null);

  return (
    <>
      <PageHeader title="Timeline" sub="Journal entries, calendar events and photos on one scrolling axis. Click an item for its source." />
      {range.range && <p><FilterChip label={range.range.label} onClear={range.clear} /></p>}
      <EntryForm onSaved={state.reload} />
      <div className="row" style={{ margin: '14px 0' }}>
        <input className="grow" placeholder="Search entries and events…" value={q} onChange={(e) => { const next = new URLSearchParams(params); if (e.target.value) next.set('q', e.target.value); else next.delete('q'); setParams(next, { replace: true }); }} aria-label="Search" />
        <input placeholder="Tag" value={filters.tag} onChange={(e) => setFilters({ ...filters, tag: e.target.value })} style={{ width: 110 }} aria-label="Tag" />
        <Select value={filters.source} onChange={(e) => setFilters({ ...filters, source: e.target.value })} aria-label="Source"><option value="all">Everything</option><option value="entries">Journal only</option><option value="events">Calendar only</option><option value="photos">Photos only</option></Select>
      </div>
      <Async state={state} isEmpty={(items) => !items.length} empty={<EmptyState title="Nothing here">Import data or loosen the filters.</EmptyState>}>
        {(items) => {
          const photos = items.filter((i) => i.type === 'photo').map((i) => ({ _id: i.ref, takenAt: i.at, takenAtSource: i.guessed ? 'mtime' : 'exif' }));
          const photoIndexById = new Map(photos.map((p, i) => [p._id, i]));
          return (
            <div className="tl">
              {groupByMonth(items).map((g) => (
                <div key={g.key}><div className="mh">{g.key}</div>
                  {g.list.map((it) => <Item key={`${it.type}${it.ref}`} it={it} onOpen={() => (it.type === 'photo' ? setPhoto(photoIndexById.get(it.ref) ?? 0) : setCite(it.ref))} />)}
                </div>
              ))}
              {photo !== null && <Lightbox photos={photos} index={photo} onIndex={setPhoto} onClose={() => setPhoto(null)} />}
            </div>
          );
        }}
      </Async>
      <SourcePanel refId={cite} onClose={() => setCite('')} />
    </>
  );
}
