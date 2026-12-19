import { useEffect, useRef, useState } from 'react';
import { api, fmtDate } from '../api.js';
import { Banner } from '../components.jsx';

export default function ImportPage() {
  const [files, setFiles] = useState([]);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const [over, setOver] = useState(false);
  const [history, setHistory] = useState([]);
  const input = useRef();
  const folder = useRef();
  const loadHistory = () => api.get('/imports').then(setHistory).catch(() => {});
  useEffect(() => { loadHistory(); }, []);

  const pick = async (list) => {
    const arr = [...list].filter((f) => !f.name.startsWith('.'));
    setFiles(arr); setPreview(null); setErr(''); setOk('');
    if (!arr.length) return;
    setBusy(true);
    try { setPreview(await api.upload('/import/preview', arr)); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const confirm = async () => {
    setBusy(true); setErr('');
    try {
      const r = await api.upload('/import', files);
      setOk(`Imported ${r.imported.entries} entries and ${r.imported.events} events.`);
      setFiles([]); setPreview(null); loadHistory();
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const demo = async () => {
    setBusy(true); setErr('');
    try { const r = await api.post('/demo'); setOk(`Demo year loaded: ${r.imported.entries} entries, ${r.imported.events} events.`); loadHistory(); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const nothing = preview && !preview.entries.new && !preview.events.new;

  return (
    <>
      <h1>Import</h1>
      <p className="sub">Calendar exports (.ics), Markdown/text notes, Obsidian vaults and Day One exports (.json), or a .zip of any of them. Re-importing the same files is safe: duplicates are skipped.</p>
      <Banner>{err}</Banner><Banner kind="ok">{ok}</Banner>
      <div className={`drop ${over ? 'over' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files); }}>
        <p>Drag files here, or</p>
        <div className="row" style={{ justifyContent: 'center' }}>
          <button onClick={() => input.current.click()}>Choose files</button>
          <button className="ghost" onClick={() => folder.current.click()}>Choose a folder</button>
          <button className="ghost" onClick={demo} disabled={busy}>Load demo year</button>
        </div>
        <input ref={input} type="file" multiple hidden onChange={(e) => pick(e.target.files)} />
        <input ref={folder} type="file" multiple hidden webkitdirectory="" onChange={(e) => pick(e.target.files)} />
      </div>

      {busy && <p className="muted">Working…</p>}
      {preview && (
        <div className="card" style={{ marginTop: 16 }}>
          <h3>Preview: nothing is saved yet</h3>
          <p><b>{preview.entries.new}</b> new journal entries ({preview.entries.duplicates} duplicates) · <b>{preview.events.new}</b> new calendar events ({preview.events.duplicates} duplicates)</p>
          {preview.guessedDates > 0 && <Banner kind="warn">{preview.guessedDates} notes have no date in frontmatter or filename; the file's modified time will be used. Add <code>date: 2026-03-04</code> to fix.</Banner>}
          {preview.skipped.length > 0 && <Banner kind="warn"><b>Skipped:</b><ul>{preview.skipped.slice(0, 8).map((s) => <li key={s.name}>{s.name}: {s.reason}</li>)}</ul></Banner>}
          {preview.sample.length > 0 && <table><thead><tr><th>Date</th><th>Entry</th><th>Words</th></tr></thead><tbody>{preview.sample.map((s, i) => <tr key={i}><td>{fmtDate(s.timestamp)}</td><td>{s.title}</td><td>{s.words}</td></tr>)}</tbody></table>}
          {preview.sampleEvents.length > 0 && <table><thead><tr><th>Date</th><th>Event</th></tr></thead><tbody>{preview.sampleEvents.map((s, i) => <tr key={i}><td>{fmtDate(s.start)}</td><td>{s.summary}</td></tr>)}</tbody></table>}
          <div className="row" style={{ marginTop: 12 }}>
            <button onClick={confirm} disabled={busy || nothing}>{nothing ? 'Nothing new to import' : 'Import'}</button>
            <button className="ghost" onClick={() => { setFiles([]); setPreview(null); }}>Cancel</button>
          </div>
        </div>
      )}

      <h2>Past imports</h2>
      {history.length === 0 ? <p className="muted">No imports yet.</p> : (
        <table><thead><tr><th>When</th><th>Source</th><th>Type</th><th>Entries</th><th>Events</th><th>Skipped</th></tr></thead>
          <tbody>{history.map((h) => <tr key={h._id}><td>{fmtDate(h.importedAt)}</td><td>{h.name}</td><td>{h.kind}</td><td>{h.entryCount}</td><td>{h.eventCount}</td><td>{h.skipped}</td></tr>)}</tbody></table>
      )}
    </>
  );
}
