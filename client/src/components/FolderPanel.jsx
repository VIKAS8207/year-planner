import { useState } from 'react';
import { api } from '../api.js';
import { useAsync, useJob } from '../hooks.js';
import { Async, Banner, Card, EmptyState, Modal, ProgressBar } from './ui.jsx';
import { useToast } from './toast.jsx';

// Connect a photo folder (watched and backfilled), and run opt-in face recognition per folder.
export default function FolderPanel({ onChanged }) {
  const folders = useAsync(() => api.get('/photos/folders'), []);
  const [path, setPath] = useState('');
  const [dialog, setDialog] = useState(null);
  const scan = useJob();
  const toast = useToast();

  const connect = async () => {
    try {
      const r = await scan.start(() => api.post('/photos/watch', { path }));
      toast(`${r.added} new photos imported (${r.duplicate} already there)`, 'ok');
      setPath(''); folders.reload(); onChanged?.();
    } catch (e) { toast(e.message, 'error'); }
  };
  const remove = async (folder) => {
    if (!confirm(`Stop watching and remove ${folder.photos} photos of this folder from YearReflector? Your original files are not touched.`)) return;
    await api.del(`/photos/folders?path=${encodeURIComponent(folder.path)}`);
    folders.reload(); onChanged?.();
  };

  return (
    <Card title="Photo folders">
      <div className="row">
        <input className="grow" placeholder="/Users/you/Pictures/2026" value={path} onChange={(e) => setPath(e.target.value)} aria-label="Photo folder path" />
        <button onClick={connect} disabled={!path.trim() || scan.running}>Watch folder</button>
      </div>
      <p className="muted small">Photos stay where they are. New files are picked up automatically; dates come from EXIF, or from the file date (marked with a dotted outline).</p>
      <ProgressBar job={scan.job} />
      <Async state={folders} isEmpty={(f) => !f.length} empty={<EmptyState title="No folder connected yet" />}>
        {(list) => list.map((f) => (
          <div className="row between" key={f.path} style={{ justifyContent: 'space-between', margin: '8px 0' }}>
            <div><b>{f.path}</b><div className="muted small">{f.photos} photos · {f.pending} untagged · {f.sentCount} sent to Gemini ever · {f.geminiConsent ? 'Gemini allowed' : 'Gemini not allowed'}</div></div>
            <div className="row">
              <button className="ghost sm" disabled={!f.pending} onClick={() => setDialog(f)}>Recognize people</button>
              {f.geminiConsent && <button className="ghost sm" onClick={async () => { await api.patch('/photos/folders', { path: f.path, geminiConsent: false }); folders.reload(); }}>Revoke Gemini</button>}
              <button className="ghost sm" onClick={() => remove(f)}>Remove</button>
            </div>
          </div>
        ))}
      </Async>
      {dialog && <RecognizeDialog folder={dialog} onClose={() => { setDialog(null); folders.reload(); onChanged?.(); }} />}
    </Card>
  );
}

// The consent step: says exactly how many thumbnails go to Google, and nothing runs until the user agrees.
function RecognizeDialog({ folder, onClose }) {
  const job = useJob();
  const [err, setErr] = useState('');
  const go = async () => {
    setErr('');
    try { await job.start(() => api.post('/photos/recognize', { folder: folder.path, consent: true })); onClose(); } catch (e) { setErr(e.message); }
  };
  return (
    <Modal title="Recognize people with Google Gemini?" onClose={job.running ? () => {} : onClose}
      actions={<><button className="ghost" onClick={onClose} disabled={job.running}>Cancel</button><button onClick={go} disabled={job.running}>Send {folder.pending} thumbnails</button></>}>
      <p><b>{folder.pending} thumbnails</b> from <code>{folder.path}</code> will be sent to Google Gemini to find faces.</p>
      <ul className="small muted">
        <li>Downscaled to 512 px, with no filenames, folder names or location data.</li>
        <li>Originals never leave this machine.</li>
        <li>Photos are tagged once and never sent again. You can revoke this folder at any time.</li>
        <li>Faces come back as unnamed groups; you name each group once and it applies to all its photos.</li>
      </ul>
      <ProgressBar job={job.job} />
      <Banner>{err}</Banner>
    </Modal>
  );
}
