import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRightIcon } from '../components/icons.js';
import { Card, Delta } from '../components/ui.jsx';
import { Md, SourcePanel } from '../components/Md.jsx';
import { PhotoStrip } from '../components/PhotoGrid.jsx';
import { Lightbox } from '../components/Lightbox.jsx';
import { Button } from '../components/ui.jsx';

// One renderer per card type returned by POST /api/ask. Every card says what it counted, for which range, and where "Open" goes.
const toHref = ({ to, params }) => `${to}?${new URLSearchParams(params)}`;

function OpenLink({ link, label }) {
  return <Link className="open-link" to={toHref(link)} aria-label={`Open ${label} with this filter`}>Open <ArrowRightIcon aria-hidden="true" size={16} /></Link>;
}

function PhotosCard({ card, rangeLabel }) {
  const [open, setOpen] = useState(null);
  const photos = card.photos.map((p) => ({ ...p, takenAtSource: p.guessed ? 'mtime' : 'exif' }));
  return (
    <>
      <PhotoStrip photos={photos} onOpen={setOpen} />
      {card.count > photos.length && <p className="muted small">Showing {photos.length} of {card.count} {rangeLabel && `· ${rangeLabel}`}</p>}
      {open !== null && <Lightbox photos={photos} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />}
    </>
  );
}

function CompareCard({ card }) {
  const [a, b] = card.labels;
  return (
    <table className="ask-table">
      <caption className="sr-only">Comparison of {a} and {b}</caption>
      <thead><tr><th scope="col">Metric</th><th scope="col">{a}</th><th scope="col">{b}</th><th scope="col">Change</th></tr></thead>
      <tbody>{card.rows.map((r) => (
        <tr key={r.metric}><th scope="row">{r.metric}</th><td>{r.a}</td><td>{r.b}</td><td>{r.deltaPct === null ? '–' : <Delta value={r.deltaPct} />}</td></tr>
      ))}</tbody>
    </table>
  );
}

export function ResultCard({ card, rangeLabel }) {
  return (
    <Card title={card.title} action={<OpenLink link={card.link} label={card.title} />} className="ask-card">
      <p className="ask-count"><span className="big">{card.count.toLocaleString()}</span> {card.unit}{rangeLabel && <span className="muted"> · {rangeLabel}</span>}</p>
      {card.type === 'photos' && <PhotosCard card={card} rangeLabel={rangeLabel} />}
      {card.type === 'compare' && <CompareCard card={card} />}
      {card.lines.length > 0 && <ul className="ask-lines">{card.lines.map((l) => <li key={l}>{l}</li>)}</ul>}
    </Card>
  );
}

export function AnswerCard({ answer, onPlan }) {
  const [cite, setCite] = useState('');
  return (
    <Card title="Answer" className="ask-card" action={<span className="muted small">{answer.rangeLabel}</span>}>
      <Md text={answer.contentMd} onCite={setCite} />
      {answer.stripped > 0 && <p className="muted small">{answer.stripped} sentence(s) that could not be traced to your data were removed.</p>}
      {answer.redaction && <p className="muted small">Redacted before sending: {Object.entries(answer.redaction).filter(([, n]) => n).map(([k, n]) => `${n} ${k}`).join(', ') || 'nothing needed redacting'}.</p>}
      <div className="row"><Button variant="ghost" size="sm" onClick={onPlan}>Make a plan from this</Button></div>
      <SourcePanel refId={cite} onClose={() => setCite('')} />
    </Card>
  );
}
