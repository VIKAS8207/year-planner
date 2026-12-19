import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { Banner, Md, SourcePanel } from '../components.jsx';

const IDEAS = ['When did I feel most energized?', 'What was stressing me out in the autumn?', 'What did I say about my health goals?'];

export default function Chat() {
  const [msgs, setMsgs] = useState([]);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [cite, setCite] = useState('');
  const [evidence, setEvidence] = useState({});
  const end = useRef();
  useEffect(() => { api.get('/chat').then(setMsgs).catch(() => {}); }, []);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs, busy]);

  const ask = async (text) => {
    const question = (text ?? q).trim();
    if (!question) return;
    setQ(''); setErr(''); setBusy(true);
    setMsgs((m) => [...m, { _id: `tmp${Date.now()}`, role: 'user', content: question }]);
    try {
      const r = await api.post('/chat', { question });
      setEvidence((e) => ({ ...e, [r.message._id]: r.evidence }));
      setMsgs((m) => [...m, r.message]);
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  return (
    <>
      <h1>Chat with your year</h1>
      <p className="sub">Answers use only entries and events retrieved from your data, with footnotes. If the data doesn't say, it says so.</p>
      <div className="chat">
        {msgs.length === 0 && <div className="empty"><p>Try asking:</p>{IDEAS.map((i) => <p key={i}><button className="ghost" onClick={() => ask(i)}>{i}</button></p>)}</div>}
        {msgs.map((m) => (
          <div key={m._id} className={`msg ${m.role === 'user' ? 'u' : 'a'}`}>
            {m.role === 'user' ? m.content : <Md text={m.content} onCite={setCite} />}
            {m.stripped > 0 && <p className="muted small">{m.stripped} unverifiable sentence(s) were removed.</p>}
            {evidence[m._id] && <details><summary>Show the evidence that was sent ({evidence[m._id].length} items)</summary><pre>{evidence[m._id].join('\n')}</pre></details>}
          </div>
        ))}
        {busy && <div className="msg a muted">Searching your year…</div>}
        <div ref={end} />
      </div>
      <Banner>{err}</Banner>
      <div className="row" style={{ position: 'sticky', bottom: 10, background: 'var(--bg)', padding: '10px 0' }}>
        <input className="grow" placeholder="Ask about your year…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ask()} />
        <button onClick={() => ask()} disabled={busy || !q.trim()}>Ask</button>
        {msgs.length > 0 && <button className="ghost" onClick={async () => { await api.del('/chat'); setMsgs([]); }}>Clear</button>}
      </div>
      <SourcePanel refId={cite} onClose={() => setCite('')} />
    </>
  );
}
