import { useId, useState } from 'react';
import { api } from '../api.js';
import { useAsync } from '../hooks.js';
import { Async, Banner, Button, Card, PageHeader, Select } from '../components/ui.jsx';
import { clearRecent, loadRecent } from '../lib/askHistory.js';
import { useToast } from '../components/toast.jsx';

const KEY_LABEL = { anthropic: 'Anthropic', openai: 'OpenAI', gemini: 'Google Gemini' };

function KeyField({ provider, hasKey, onSave }) {
  const [value, setValue] = useState('');
  const id = useId();
  return (<>
    <label htmlFor={id}>{KEY_LABEL[provider]} API key <span className="tag">{hasKey ? 'saved' : 'not set'}</span></label>
    <div className="row">
      <input id={id} type="password" className="grow" autoComplete="off" placeholder={hasKey ? '•••••••• (enter a new key to replace)' : 'Paste your key'} value={value} onChange={(e) => setValue(e.target.value)} />
      <button disabled={!value.trim()} onClick={async () => { await onSave({ keys: { [provider]: value } }, 'Key saved locally. It is never shown again.'); setValue(''); }}>Save key</button>
      {hasKey && <button className="ghost" onClick={() => onSave({ clearKey: provider }, 'Key removed.')}>Remove</button>}
    </div>
  </>);
}

function EngineCard({ s, save }) {
  const cloud = s.provider === 'anthropic' || s.provider === 'openai';
  const providerId = useId();
  const modelId = useId();
  const hostId = useId();
  return (
    <Card title="AI engine">
      <label htmlFor={providerId}>Provider</label>
      <Select id={providerId} value={s.provider} onChange={(e) => save({ provider: e.target.value })}>
        <option value="anthropic">Anthropic (cloud)</option><option value="openai">OpenAI (cloud)</option><option value="ollama">Ollama (local, zero egress)</option><option value="demo">Demo (offline, no AI: for trying the app)</option>
      </Select>
      {cloud && <Banner kind="warn">Cloud provider selected: reflection excerpts leave this machine when you press Generate. Check the redaction preview below first.</Banner>}
      {s.provider !== 'demo' && (<><label htmlFor={modelId}>Model</label><input id={modelId} key={s.provider} defaultValue={s.models[s.provider]} onBlur={(e) => e.target.value !== s.models[s.provider] && save({ models: { [s.provider]: e.target.value } })} /></>)}
      {s.provider === 'ollama' && (<><label htmlFor={hostId}>Ollama host</label><input id={hostId} defaultValue={s.ollamaHost} onBlur={(e) => save({ ollamaHost: e.target.value })} style={{ width: 320 }} /></>)}
      {cloud && <KeyField provider={s.provider} hasKey={s.hasKey[s.provider]} onSave={save} />}
    </Card>
  );
}

function GeminiCard({ s, save }) {
  const folders = useAsync(() => api.get('/photos/folders'), []);
  const modelId = useId();
  const sent = (folders.data || []).reduce((n, f) => n + f.sentCount, 0);
  return (
    <Card title="Face recognition (Google Gemini)">
      <p className="muted small">Optional. Only downscaled thumbnails are sent, only for folders you approve, each photo at most once. Manual tagging always works without it.</p>
      <KeyField provider="gemini" hasKey={s.hasKey.gemini} onSave={save} />
      <label htmlFor={modelId}>Vision model</label>
      <input id={modelId} defaultValue={s.geminiModel} onBlur={(e) => e.target.value !== s.geminiModel && save({ geminiModel: e.target.value })} />
      <p><b>{sent}</b> thumbnails sent to Gemini so far.</p>
      {(folders.data || []).filter((f) => f.geminiConsent).map((f) => (
        <div className="row" key={f.path}><span className="grow">{f.path}</span><button className="ghost sm" onClick={async () => { await api.patch('/photos/folders', { path: f.path, geminiConsent: false }); folders.reload(); }}>Revoke consent</button></div>
      ))}
    </Card>
  );
}

function RedactionCard({ s, save }) {
  const [names, setNames] = useState(s.redactNames.join(', '));
  const [preview, setPreview] = useState(null);
  const namesId = useId();
  const toast = useToast();
  const list = () => names.split(',').map((n) => n.trim()).filter(Boolean);
  return (
    <Card title="Redaction">
      <label className="row"><input type="checkbox" checked={s.redact} onChange={(e) => save({ redact: e.target.checked })} /> Scrub personal identifiers before anything is sent</label>
      <p className="muted small">Always removes emails, phone numbers and URLs. Names are only scrubbed if you list them (there is no reliable name detection offline).</p>
      <label htmlFor={namesId}>Names to replace (comma-separated)</label>
      <input id={namesId} value={names} onChange={(e) => setNames(e.target.value)} placeholder="Priya, Alex Chen" style={{ width: '100%' }} />
      <label className="row"><input type="checkbox" checked={s.includeExactSearches} onChange={(e) => save({ includeExactSearches: e.target.checked })} /> Include my exact searches in search narratives (still redacted)</label>
      <div className="row" style={{ marginTop: 10 }}>
        <button onClick={() => save({ redactNames: list() })}>Save names</button>
        <button className="ghost" onClick={async () => { try { setPreview(await api.post('/redact/preview', { names: list() })); } catch (e) { toast(e.message, 'error'); } }}>Preview what would be sent</button>
      </div>
      {preview && (<div style={{ marginTop: 12 }}>
        <p className="muted small">Scrubbed across your latest items (items with something to scrub are listed first): {preview.counts.emails} emails, {preview.counts.phones} phones, {preview.counts.urls} URLs, {preview.counts.names} names. {!preview.enabled && 'Redaction is currently OFF, so originals would be sent.'}</p>
        <table><caption className="sr-only">Redaction preview</caption><thead><tr><th scope="col">Id</th><th scope="col">Sent to the model</th></tr></thead><tbody>{preview.sample.map((x, i) => <tr key={i}><td>{x.ref}</td><td>{x.sent.length > 240 ? `${x.sent.slice(0, 240)}…` : x.sent}</td></tr>)}</tbody></table>
      </div>)}
    </Card>
  );
}

function PrivacyCard({ s }) {
  const rows = [
    ['Photos', 'Local; only thumbnails of approved folders go to Gemini, once', s.hasKey.gemini ? 'Gemini key set' : 'Gemini off'],
    ['Reminders, music, screen time', 'Local only', 'Never sent'],
    ['Search history', 'Local; narratives send topic counts after redaction', s.includeExactSearches ? 'Exact queries included' : 'Counts only'],
    ['Reflections and chat', `Sent to ${s.provider} when you press Generate or Ask`, s.redact ? 'Redaction on' : 'Redaction OFF'],
  ];
  return (
    <Card title="What leaves this machine">
      <table><caption className="sr-only">Outbound data summary</caption><thead><tr><th scope="col">Data</th><th scope="col">Where it goes</th><th scope="col">Status</th></tr></thead><tbody>{rows.map(([a, b, c]) => <tr key={a}><td>{a}</td><td>{b}</td><td>{c}</td></tr>)}</tbody></table>
    </Card>
  );
}

function DataCard() {
  const toast = useToast();
  const wipe = async () => {
    if (!confirm('Delete ALL data: entries, events, photos, listening, searches, reminders, reflections and chat? This cannot be undone.')) return;
    await api.del('/data?confirm=yes');
    toast('All data deleted.', 'ok');
  };
  return (
    <Card title="Your data"><div className="row"><a className="btn ghost" href="/api/export" download>Export everything (JSON)</a><button className="danger" onClick={wipe}>Delete all data</button></div></Card>
  );
}

function AskCard() {
  const [recent, setRecent] = useState(loadRecent);
  return (
    <Card title="Ask box">
      <p className="muted small">The Ask box on Home finds photos, songs, entries, searches and screen time with local search only. No AI key is needed, and nothing leaves this machine. Only “why” questions and plans use your AI engine. Recent questions are kept in this browser only.</p>
      {recent.length === 0 ? <p className="muted">No recent questions.</p> : <ul className="ask-lines">{recent.map((r) => <li key={r}>{r}</li>)}</ul>}
      <Button variant="ghost" disabled={!recent.length} onClick={() => { clearRecent(); setRecent([]); }}>Clear recent questions</Button>
    </Card>
  );
}

export default function Settings() {
  const state = useAsync(() => api.get('/settings'), []);
  const toast = useToast();
  const save = async (patch, note = 'Saved.') => {
    try { await api.put('/settings', patch); toast(note, 'ok'); state.reload(); } catch (e) { toast(e.message, 'error'); }
  };
  return (
    <>
      <PageHeader title="Settings" sub="Your data stays in the local database. Only what you approve is ever sent, and only to the engine you pick here." />
      <Async state={state}>
        {(s) => (<><EngineCard s={s} save={save} /><GeminiCard s={s} save={save} /><RedactionCard key={s.redactNames.join()} s={s} save={save} /><AskCard /><PrivacyCard s={s} /><DataCard /></>)}
      </Async>
    </>
  );
}
