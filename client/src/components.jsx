import { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { api, fmtDate, fmtTime } from './api.js';

export function Banner({ kind = 'error', children }) {
  return children ? <div className={`banner ${kind}`}>{children}</div> : null;
}

// Turns [E12] / [V7, E3] into clickable footnote chips.
const linkCites = (md) => md.replace(/\[((?:[EV]\d+|S)(?:\s*[,;]\s*(?:[EV]\d+|S))*)\]/g, (_m, g) => g.split(/\s*[,;]\s*/).map((r) => `[${r}](cite:${r})`).join(''));

export function Md({ text, onCite }) {
  return (
    <div className="md">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        urlTransform={(u) => u}
        components={{
          a: ({ href, children }) => href?.startsWith('cite:')
            ? <button className={`cite ${href === 'cite:S' ? 'stat' : ''}`} onClick={() => onCite?.(href.slice(5))} title={href === 'cite:S' ? 'From the locally computed stats block' : 'Show source'}>{children}</button>
            : <a href={href} target="_blank" rel="noreferrer">{children}</a>,
        }}
      >{linkCites(text || '')}</ReactMarkdown>
    </div>
  );
}

// Slide-in panel showing the real entry/event behind a citation.
export function SourcePanel({ refId, onClose }) {
  const [items, setItems] = useState(null);
  useEffect(() => {
    if (!refId || refId === 'S') { setItems(null); return; }
    setItems(undefined);
    api.get(`/refs?ids=${refId}`).then(setItems).catch(() => setItems([]));
  }, [refId]);
  if (!refId) return null;
  const it = items?.[0];
  return (
    <aside className="slideover">
      <button className="ghost close" onClick={onClose}>Close</button>
      <h3>Source {refId}</h3>
      {refId === 'S' && <p className="muted">This number comes from the stats block computed locally from your imported data, with no AI involved.</p>}
      {items === undefined && <p className="muted">Loading…</p>}
      {items && !it && refId !== 'S' && <Banner>This id no longer exists (the source was deleted after the reflection was written).</Banner>}
      {it?.type === 'entry' && (<>
        <p className="muted">{fmtDate(it.timestamp)} · {it.sourceType}{it.meta?.dateGuessed ? ' · date guessed' : ''}</p>
        <h4>{it.title}</h4>
        <p className="pre">{it.body}</p>
        <p>{(it.tags || []).map((t) => <span className="tag" key={t}>{t}</span>)}</p>
        <p className="muted small">{it.sourcePath}</p>
      </>)}
      {it?.type === 'event' && (<>
        <p className="muted">{fmtDate(it.start)} {it.allDay ? '· all day' : `· ${fmtTime(it.start)}–${fmtTime(it.end)}`}</p>
        <h4>{it.summary}</h4>
        {it.location && <p>📍 {it.location}</p>}
        {it.description && <p className="pre">{it.description}</p>}
        <p className="muted small">{it.calendarName}{it.attendees?.length ? ` · ${it.attendees.length} attendees` : ''}</p>
      </>)}
    </aside>
  );
}

export function Stat({ label, value, sub }) {
  return <div className="stat"><div className="v">{value}</div><div className="l">{label}</div>{sub && <div className="s">{sub}</div>}</div>;
}
