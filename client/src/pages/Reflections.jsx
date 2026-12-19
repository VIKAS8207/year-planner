import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, fmtDate } from '../api.js';
import { useAsync, useJob } from '../hooks.js';
import { Async, Banner, Card, EmptyState, PageHeader, ProgressBar, Select } from '../components/ui.jsx';
import { Md, SourcePanel } from '../components/Md.jsx';
import { ArrowLeftIcon } from '../components/icons.js';

const pad2 = (n) => String(n).padStart(2, '0');

function Generator({ onDone }) {
  const [form, setForm] = useState({ kind: 'year', year: new Date().getFullYear(), month: '01', quarter: '1', theme: '' });
  const [err, setErr] = useState('');
  const job = useJob();
  const period = form.kind === 'month' ? `${form.year}-${form.month}` : form.kind === 'quarter' ? `${form.year}-Q${form.quarter}` : `${form.year}`;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const generate = async (force = false) => {
    setErr('');
    try { onDone(await job.start(() => api.post('/reflections', { kind: form.kind, period, theme: form.theme, force }))); } catch (e) { setErr(e.message); }
  };
  return (
    <Card>
      <div className="row">
        <Select value={form.kind} onChange={set('kind')} aria-label="Type"><option value="year">Full year</option><option value="quarter">Quarter</option><option value="month">Month</option><option value="theme">Theme deep-dive</option></Select>
        <input type="number" value={form.year} onChange={set('year')} style={{ width: 90 }} aria-label="Year" />
        {form.kind === 'month' && <Select value={form.month} onChange={set('month')} aria-label="Month">{Array.from({ length: 12 }, (_, i) => pad2(i + 1)).map((m) => <option key={m}>{m}</option>)}</Select>}
        {form.kind === 'quarter' && <Select value={form.quarter} onChange={set('quarter')} aria-label="Quarter">{[1, 2, 3, 4].map((q) => <option key={q} value={q}>Q{q}</option>)}</Select>}
        {form.kind === 'theme' && <input className="grow" placeholder='Theme, e.g. "burnout" or "health"' value={form.theme} onChange={set('theme')} aria-label="Theme" />}
        <button onClick={() => generate(false)} disabled={job.running || (form.kind === 'theme' && !form.theme.trim())}>Generate</button>
      </div>
      <ProgressBar job={job.job} />
      <Banner>{err}</Banner>
      <p className="muted small">Already-generated periods open instantly (cached). Reflections also draw on your music, screen-time and search stats when you have imported them.</p>
    </Card>
  );
}

function Viewer({ id }) {
  const navigate = useNavigate();
  const doc = useAsync(() => api.get(`/reflections/${id}`), [id]);
  const [cite, setCite] = useState('');
  const job = useJob();
  const [err, setErr] = useState('');
  const regenerate = async (d) => {
    setErr('');
    try { navigate(`/reflections/${await job.start(() => api.post('/reflections', { kind: d.kind, period: d.label, theme: d.theme, force: true }))}`); } catch (e) { setErr(e.message); }
  };
  return (
    <Async state={doc}>
      {(d) => (<>
        <div className="row"><button className="ghost" onClick={() => navigate('/reflections')}><ArrowLeftIcon aria-hidden="true" size={16} /> All reflections</button><button className="ghost" disabled={job.running} onClick={() => regenerate(d)}>Regenerate</button><span className="muted">{d.provider} · {d.model}</span></div>
        <ProgressBar job={job.job} /><Banner>{err}</Banner>
        {d.warnings.map((w) => <Banner key={w} kind={/removed|regenerated/.test(w) ? 'warn' : 'info'}>{w}</Banner>)}
        <Card><Md text={d.contentMd} onCite={setCite} /></Card>
        <SourcePanel refId={cite} onClose={() => setCite('')} />
      </>)}
    </Async>
  );
}

function List() {
  const navigate = useNavigate();
  const list = useAsync(() => api.get('/reflections'), []);
  return (
    <Async state={list} isEmpty={(r) => !r.length} empty={<EmptyState title="No reflections yet">Import data, then press Generate.</EmptyState>}>
      {(rows) => (
        <table><caption className="sr-only">Saved reflections</caption><thead><tr><th scope="col">Period</th><th scope="col">Type</th><th scope="col">Engine</th><th scope="col">Created</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead><tbody>{rows.map((r) => (
          <tr key={r._id}><td><a href={`/reflections/${r._id}`} onClick={(e) => { e.preventDefault(); navigate(`/reflections/${r._id}`); }}>{r.label}{r.theme ? ` · ${r.theme}` : ''}</a></td><td>{r.kind}</td><td>{r.provider} · {r.model}</td><td>{fmtDate(r.createdAt)}</td>
            <td><button className="ghost sm" onClick={async () => { await api.del(`/reflections/${r._id}`); list.reload(); }}>Delete</button></td></tr>
        ))}</tbody></table>
      )}
    </Async>
  );
}

export default function Reflections() {
  const { id } = useParams();
  const navigate = useNavigate();
  return (
    <>
      <PageHeader title="Reflections" sub="Every sentence is footnoted to a real source. Click a footnote to see it. Sentences that cannot be traced are removed." />
      <Generator onDone={(rid) => navigate(`/reflections/${rid}`)} />
      {id ? <Viewer id={id} /> : <List />}
    </>
  );
}
