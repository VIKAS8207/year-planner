import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Banner } from '../components.jsx';

export default function Settings() {
  const [s, setS] = useState(null);
  const [key, setKey] = useState({ anthropic: '', openai: '' });
  const [names, setNames] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [prev, setPrev] = useState(null);

  const load = () => api.get('/settings').then((x) => { setS(x); setNames(x.redactNames.join(', ')); }).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);
  if (!s) return <><h1>Settings</h1><Banner>{err}</Banner></>;

  const save = async (patch, note = 'Saved.') => {
    setErr(''); setMsg('');
    try { const x = await api.put('/settings', patch); setS(x); setNames(x.redactNames.join(', ')); setKey({ anthropic: '', openai: '' }); setMsg(note); } catch (e) { setErr(e.message); }
  };
  const runPreview = async () => { try { setPrev(await api.post('/redact/preview', { names: names.split(',').map((n) => n.trim()).filter(Boolean) })); } catch (e) { setErr(e.message); } };
  const wipe = async () => { if (confirm('Delete ALL entries, events, reflections and chat history? This cannot be undone.')) { await api.del('/data?confirm=yes'); setMsg('All data deleted.'); } };
  const cloud = s.provider === 'anthropic' || s.provider === 'openai';

  return (
    <>
      <h1>Settings</h1>
      <p className="sub">Your data stays in the local database. Only the excerpts for a reflection or chat question are sent, and only to the engine you pick here.</p>
      <Banner>{err}</Banner><Banner kind="ok">{msg}</Banner>

      <div className="card"><h3>AI engine</h3>
        <label>Provider</label>
        <select value={s.provider} onChange={(e) => save({ provider: e.target.value })}>
          <option value="anthropic">Anthropic (cloud)</option><option value="openai">OpenAI (cloud)</option><option value="ollama">Ollama (local, zero egress)</option><option value="demo">Demo (offline, no AI: for trying the app)</option>
        </select>
        {cloud && <Banner kind="warn">Cloud provider selected: reflection excerpts leave this machine when you press Generate. Check the redaction preview below first.</Banner>}
        {s.provider !== 'demo' && (<><label>Model</label>
          <div className="row"><input className="grow" defaultValue={s.models[s.provider]} key={s.provider} onBlur={(e) => e.target.value !== s.models[s.provider] && save({ models: { [s.provider]: e.target.value } })} /></div></>)}
        {s.provider === 'ollama' && (<><label>Ollama host</label><input defaultValue={s.ollamaHost} onBlur={(e) => save({ ollamaHost: e.target.value })} style={{ width: 320 }} /></>)}
        {cloud && (<><label>{s.provider === 'anthropic' ? 'Anthropic' : 'OpenAI'} API key {s.hasKey[s.provider] ? <span className="tag">saved</span> : <span className="tag">not set</span>}</label>
          <div className="row"><input type="password" className="grow" placeholder={s.hasKey[s.provider] ? '•••••••• (enter a new key to replace)' : 'Paste your key'} value={key[s.provider]} onChange={(e) => setKey({ ...key, [s.provider]: e.target.value })} />
            <button disabled={!key[s.provider].trim()} onClick={() => save({ keys: { [s.provider]: key[s.provider] } }, 'Key saved locally. It is never shown again.')}>Save key</button>
            {s.hasKey[s.provider] && <button className="ghost" onClick={() => save({ clearKey: s.provider }, 'Key removed.')}>Remove</button>}</div>
          <p className="muted small">Stored in your local database, never returned by the API. You can also set ANTHROPIC_API_KEY / OPENAI_API_KEY in server/.env.</p></>)}
      </div>

      <div className="card"><h3>Redaction</h3>
        <label className="row"><input type="checkbox" checked={s.redact} onChange={(e) => save({ redact: e.target.checked })} /> Scrub personal identifiers before anything is sent</label>
        <p className="muted small">Always removes emails, phone numbers and URLs. Names are only scrubbed if you list them (there is no reliable name detection offline).</p>
        <label>Names to replace (comma-separated)</label>
        <input value={names} onChange={(e) => setNames(e.target.value)} placeholder="Priya, Alex Chen" style={{ width: '100%' }} />
        <div className="row" style={{ marginTop: 10 }}><button onClick={() => save({ redactNames: names.split(',').map((n) => n.trim()).filter(Boolean) })}>Save names</button><button className="ghost" onClick={runPreview}>Preview what would be sent</button></div>
        {prev && (<div style={{ marginTop: 12 }}>
          <p className="muted small">Scrubbed across your latest items (items with something to scrub are listed first): {prev.counts.emails} emails, {prev.counts.phones} phones, {prev.counts.urls} URLs, {prev.counts.names} names. {!prev.enabled && 'Redaction is currently OFF, so originals would be sent.'}</p>
          <table><thead><tr><th>Id</th><th>Sent to the model</th></tr></thead><tbody>{prev.sample.map((x, i) => <tr key={i}><td>{x.ref}</td><td>{x.sent.length > 240 ? `${x.sent.slice(0, 240)}…` : x.sent}</td></tr>)}</tbody></table></div>)}
      </div>

      <div className="card"><h3>Your data</h3>
        <div className="row"><a href="/api/export" download><button className="ghost">Export everything (JSON)</button></a><button className="danger" onClick={wipe}>Delete all data</button></div></div>
    </>
  );
}
