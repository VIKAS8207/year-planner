import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, runJob, fmtDate } from '../api.js';
import { Banner, Md, SourcePanel } from '../components.jsx';

const thisYear = new Date().getFullYear();

export default function Reflections() {
  const { id } = useParams();
  const nav = useNavigate();
  const [list, setList] = useState([]);
  const [doc, setDoc] = useState(null);
  const [form, setForm] = useState({ kind: 'year', year: thisYear, month: '01', quarter: '1', theme: '' });
  const [job, setJob] = useState(null);
  const [err, setErr] = useState('');
  const [cite, setCite] = useState('');

  const refresh = () => api.get('/reflections').then(setList).catch(() => {});
  useEffect(() => { refresh(); }, []);
  useEffect(() => { setDoc(null); setCite(''); if (id) api.get(`/reflections/${id}`).then(setDoc).catch((e) => setErr(e.message)); }, [id]);

  const period = form.kind === 'month' ? `${form.year}-${form.month}` : form.kind === 'quarter' ? `${form.year}-Q${form.quarter}` : `${form.year}`;
  const generate = async (force = false) => {
    setErr(''); setJob({ done: 0, total: 1, message: 'Starting…' });
    try {
      const { jobId } = await api.post('/reflections', { kind: form.kind, period, theme: form.theme, force });
      const rid = await runJob(jobId, setJob);
      await refresh(); nav(`/reflections/${rid}`);
    } catch (e) { setErr(e.message); } finally { setJob(null); }
  };

  return (
    <>
      <h1>Reflections</h1>
      <p className="sub">Every sentence is footnoted to a real entry or event. Click a footnote to see the source. Sentences that cannot be traced are removed.</p>
      <div className="card">
        <div className="row">
          <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}><option value="year">Full year</option><option value="quarter">Quarter</option><option value="month">Month</option><option value="theme">Theme deep-dive</option></select>
          <input type="number" value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} style={{ width: 90 }} />
          {form.kind === 'month' && <select value={form.month} onChange={(e) => setForm({ ...form, month: e.target.value })}>{Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')).map((m) => <option key={m}>{m}</option>)}</select>}
          {form.kind === 'quarter' && <select value={form.quarter} onChange={(e) => setForm({ ...form, quarter: e.target.value })}>{[1, 2, 3, 4].map((q) => <option key={q} value={q}>Q{q}</option>)}</select>}
          {form.kind === 'theme' && <input className="grow" placeholder='Theme, e.g. "burnout" or "health"' value={form.theme} onChange={(e) => setForm({ ...form, theme: e.target.value })} />}
          <button onClick={() => generate(false)} disabled={!!job || (form.kind === 'theme' && !form.theme.trim())}>Generate</button>
        </div>
        {job && <div style={{ marginTop: 12 }}><div className="bar"><i style={{ width: `${Math.max(4, (job.done / Math.max(1, job.total)) * 100)}%` }} /></div><p className="muted small">{job.message}</p></div>}
        <Banner>{err}</Banner>
        <p className="muted small">Already-generated periods open instantly (cached). Use "Regenerate" on a reflection to pay for a fresh one.</p>
      </div>

      {!id && (list.length === 0
        ? <div className="empty">No reflections yet. Import data, then press Generate.</div>
        : <table><thead><tr><th>Period</th><th>Type</th><th>Engine</th><th>Created</th><th /></tr></thead><tbody>{list.map((r) => (
          <tr key={r._id}><td><a href={`/reflections/${r._id}`} onClick={(e) => { e.preventDefault(); nav(`/reflections/${r._id}`); }}>{r.label}{r.theme ? ` · ${r.theme}` : ''}</a></td><td>{r.kind}</td><td>{r.provider} · {r.model}</td><td>{fmtDate(r.createdAt)}</td>
            <td><button className="ghost" onClick={async () => { await api.del(`/reflections/${r._id}`); refresh(); }}>Delete</button></td></tr>))}</tbody></table>)}

      {doc && (<>
        <div className="row"><button className="ghost" onClick={() => nav('/reflections')}>← All reflections</button>
          <button className="ghost" disabled={!!job} onClick={() => { setForm({ ...form, kind: doc.kind, theme: doc.theme }); generate(true); }}>Regenerate</button>
          <span className="muted">{doc.provider} · {doc.model}</span></div>
        {doc.warnings.map((w, i) => <Banner key={i} kind={/removed|regenerated/.test(w) ? 'warn' : 'info'}>{w}</Banner>)}
        <div className="card"><Md text={doc.contentMd} onCite={setCite} /></div>
      </>)}
      <SourcePanel refId={cite} onClose={() => setCite('')} />
    </>
  );
}
