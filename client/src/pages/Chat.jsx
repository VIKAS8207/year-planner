import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { useAsync } from '../hooks.js';
import { Async, Banner, EmptyState, PageHeader } from '../components/ui.jsx';
import { Md, SourcePanel } from '../components/Md.jsx';

const IDEAS = ['When did I feel most energized?', 'What was stressing me out in the autumn?', 'What did I say about my health goals?'];

export default function Chat() {
  const history = useAsync(() => api.get('/chat'), []);
  const [pending, setPending] = useState([]); // messages added in this session, appended after the saved history
  const [evidence, setEvidence] = useState({});
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [cite, setCite] = useState('');
  const end = useRef();
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [pending, busy]);

  const ask = async (text) => {
    const question = (text ?? q).trim();
    if (!question) return;
    setQ(''); setErr(''); setBusy(true);
    setPending((m) => [...m, { _id: `q${Date.now()}`, role: 'user', content: question }]);
    try {
      const r = await api.post('/chat', { question });
      setEvidence((e) => ({ ...e, [r.message._id]: r.evidence }));
      setPending((m) => [...m, r.message]);
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const clear = async () => { await api.del('/chat'); setPending([]); history.reload(); };

  return (
    <>
      <PageHeader title="Chat with your year" sub="Answers use only entries and events retrieved from your data, with footnotes. If the data doesn't say, it says so." />
      <Async state={history}>
        {(saved) => {
          const msgs = [...saved, ...pending];
          return (<>
            <div className="chat" role="log" aria-label="Conversation" aria-live="polite">
              {msgs.length === 0 && <EmptyState title="Ask about your year"><p className="muted">Just want data? The Ask box on Home is faster.</p>{IDEAS.map((i) => <span key={i}><button className="ghost" onClick={() => ask(i)}>{i}</button> </span>)}</EmptyState>}
              {msgs.map((m) => (
                <div key={m._id} className={`msg ${m.role === 'user' ? 'u' : 'a'}`}>
                  <div className="who">{m.role === 'user' ? 'You' : 'YearReflector'}</div>
                  {m.role === 'user' ? <p>{m.content}</p> : <Md text={m.content} onCite={setCite} />}
                  {m.stripped > 0 && <p className="muted small">{m.stripped} unverifiable sentence(s) were removed.</p>}
                  {evidence[m._id] && <details><summary>Show the evidence that was sent ({evidence[m._id].length} items)</summary><pre>{evidence[m._id].join('\n')}</pre></details>}
                </div>
              ))}
              {busy && <div className="msg a" role="status"><div className="who">YearReflector</div><p className="muted">Searching your year…</p></div>}
              <div ref={end} />
            </div>
            <Banner>{err}</Banner>
            <form className="composer" onSubmit={(e) => { e.preventDefault(); ask(); }}>
              <input className="grow" placeholder="Ask about your year…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Question" />
              <button type="submit" disabled={busy || !q.trim()}>Ask</button>
              {msgs.length > 0 && <button type="button" className="ghost" onClick={clear}>Clear</button>}
            </form>
          </>);
        }}
      </Async>
      <SourcePanel refId={cite} onClose={() => setCite('')} />
    </>
  );
}
