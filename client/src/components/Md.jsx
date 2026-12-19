import { useEffect, useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { api, fmtDate, fmtTime } from '../api.js';
import { Banner } from './ui.jsx';
import { useDialogFocus } from '../hooks.js';
import { safeUrlTransform } from '../lib/safeUrl.js';

// Turns [E12] / [V7, E3] into clickable footnote chips.
const CITE = /\[((?:[EV]\d+|S)(?:\s*[,;]\s*(?:[EV]\d+|S))*)\]/g;
const linkCites = (md) => md.replace(CITE, (_m, group) => group.split(/\s*[,;]\s*/).map((r) => `[${r}](cite:${r})`).join(''));

export { safeUrlTransform };

export function Md({ text, onCite }) {
  const linked = useMemo(() => linkCites(text || ''), [text]);
  return (
    <div className="md">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        urlTransform={safeUrlTransform}
        components={{
          a: ({ href, children }) => (href?.startsWith('cite:')
            ? <button type="button" className={`cite ${href === 'cite:S' ? 'stat' : ''}`} onClick={() => onCite?.(href.slice(5))} title={href === 'cite:S' ? 'From the locally computed stats block' : 'Show source'}>{children}</button>
            : href ? <a href={href} target="_blank" rel="noopener noreferrer">{children}<span className="sr-only"> (opens in new tab)</span></a> : <span>{children}</span>),
        }}
      >{linked}</ReactMarkdown>
    </div>
  );
}

// Slide-in panel showing the real entry/event behind a citation.
export function SourcePanel({ refId, onClose }) {
  if (!refId) return null;
  return <SourceDrawer refId={refId} onClose={onClose} />;
}

function SourceDrawer({ refId, onClose }) {
  const ref = useDialogFocus(onClose, { trap: false });
  const [items, setItems] = useState(null);
  useEffect(() => {
    if (!refId || refId === 'S') { setItems(null); return; }
    setItems(undefined);
    api.get(`/refs?ids=${refId}`).then(setItems).catch(() => setItems([]));
  }, [refId]);
  const it = items?.[0];
  return (
    <aside className="slideover" role="complementary" aria-label={`Source ${refId}`} ref={ref} tabIndex={-1}>
      <button className="ghost close" onClick={onClose}>Close</button>
      <h2>Source {refId}</h2>
      {refId === 'S' && <p className="muted">This number comes from the stats block computed locally from your imported data, with no AI involved.</p>}
      {items === undefined && <p className="muted">Loading…</p>}
      {items && !it && refId !== 'S' && <Banner>This id no longer exists (the source was deleted after the reflection was written).</Banner>}
      {it?.type === 'entry' && (<>
        <p className="muted">{fmtDate(it.timestamp)} · {it.sourceType}{it.meta?.dateGuessed ? ' · date guessed' : ''}</p>
        <h3>{it.title}</h3>
        <p className="pre">{it.body}</p>
        <p>{(it.tags || []).map((t) => <span className="tag" key={t}>{t}</span>)}</p>
        <p className="muted small">{it.sourcePath}</p>
      </>)}
      {it?.type === 'event' && (<>
        <p className="muted">{fmtDate(it.start)} {it.allDay ? '· all day' : `· ${fmtTime(it.start)}–${fmtTime(it.end)}`}</p>
        <h3>{it.summary}</h3>
        {it.location && <p>{it.location}</p>}
        {it.description && <p className="pre">{it.description}</p>}
        <p className="muted small">{it.calendarName}{it.attendees?.length ? ` · ${it.attendees.length} attendees` : ''}</p>
      </>)}
    </aside>
  );
}
