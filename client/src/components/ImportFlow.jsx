import { useRef, useState } from 'react';
import { api } from '../api.js';
import { Banner } from './ui.jsx';
import { useToast } from './toast.jsx';

const KINDS = [['entries', 'journal entries'], ['events', 'calendar events'], ['listens', 'listens'], ['searches', 'searches']];

// One dropzone for every file type: the server sniffs each file, we preview, then confirm.
export default function ImportFlow({ hint, onImported }) {
  const [files, setFiles] = useState([]);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [over, setOver] = useState(false);
  const input = useRef();
  const folder = useRef();
  const toast = useToast();

  const pick = async (list) => {
    const picked = [...list].filter((f) => !f.name.startsWith('.'));
    setFiles(picked); setPreview(null); setErr('');
    if (!picked.length) return;
    setBusy(true);
    try { setPreview(await api.upload('/import/preview', picked)); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const confirm = async () => {
    setBusy(true); setErr('');
    try {
      const { imported } = await api.upload('/import', files);
      toast(KINDS.filter(([k]) => imported[k]).map(([k, label]) => `${imported[k].toLocaleString()} ${label}`).join(', ') || 'Nothing new to add', 'ok');
      setFiles([]); setPreview(null); onImported?.(imported);
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const nothingNew = preview && KINDS.every(([k]) => !preview[k].new);

  return (
    <>
      <div className={`drop ${over ? 'over' : ''}`} role="region" aria-label="File import dropzone" onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files); }}>
        <p>{hint || 'Drag files here, or'}</p>
        <div className="row" style={{ justifyContent: 'center' }}>
          <button onClick={() => input.current.click()}>Choose files</button>
          <button className="ghost" onClick={() => folder.current.click()}>Choose a folder</button>
        </div>
        <input ref={input} aria-label="Choose files" type="file" multiple hidden onChange={(e) => pick(e.target.files)} />
        <input ref={folder} aria-label="Choose a folder" type="file" multiple hidden webkitdirectory="" onChange={(e) => pick(e.target.files)} />
      </div>
      <Banner>{err}</Banner>
      {busy && <p className="muted">Working…</p>}
      {preview && (
        <div className="card" style={{ marginTop: 16 }}>
          <h3>Preview: nothing is saved yet</h3>
          <ul>{KINDS.filter(([k]) => preview[k].found).map(([k, label]) => <li key={k}><b>{preview[k].new.toLocaleString()}</b> new {label} ({preview[k].duplicates.toLocaleString()} already imported)</li>)}</ul>
          {preview.guessedDates > 0 && <Banner kind="warn">{preview.guessedDates} notes have no date in frontmatter or filename; the file's modified time will be used.</Banner>}
          {preview.skipped.length > 0 && <Banner kind="warn"><b>Skipped:</b><ul>{preview.skipped.slice(0, 8).map((s) => <li key={s.name}>{s.name}: {s.reason}</li>)}</ul></Banner>}
          <div className="row">
            <button onClick={confirm} disabled={busy || nothingNew}>{nothingNew ? 'Nothing new to import' : 'Import'}</button>
            <button className="ghost" onClick={() => { setFiles([]); setPreview(null); }}>Cancel</button>
          </div>
        </div>
      )}
    </>
  );
}
