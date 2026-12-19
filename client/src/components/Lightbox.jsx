import { useEffect, useState } from 'react';
import { api, fmtDate, fmtTime, photoUrl } from '../api.js';
import { useToast } from './toast.jsx';
import { useDialogFocus } from '../hooks.js';

// Full photo with its date, people and linked tags. Arrow keys move, Escape closes.
export function Lightbox({ photos, index, onIndex, onClose, onChanged }) {
  const photo = photos[index];
  const toast = useToast();
  const [detail, setDetail] = useState(null);
  const [name, setName] = useState('');
  const dialog = useDialogFocus(onClose);

  const load = () => api.get(`/photos/${photo._id}`).then(setDetail).catch((e) => toast(e.message, 'error'));
  useEffect(() => { setDetail(null); load(); }, [photo._id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.tagName === 'INPUT') return;
      if (e.key === 'ArrowRight' && index < photos.length - 1) onIndex(index + 1);
      if (e.key === 'ArrowLeft' && index > 0) onIndex(index - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, photos.length, onClose, onIndex]);

  const act = async (fn) => { try { await fn(); await load(); onChanged?.(); } catch (e) { toast(e.message, 'error'); } };
  const addTag = () => name.trim() && act(async () => { await api.post(`/photos/${photo._id}/tags`, { name }); setName(''); });

  return (
    <div className="backdrop lightbox" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="lb-body" role="dialog" aria-modal="true" aria-label="Photo" ref={dialog} tabIndex={-1}>
        <img src={photoUrl(photo._id, 'file')} alt={`Photo from ${fmtDate(photo.takenAt)}`} />
        <aside>
          <button className="ghost close" onClick={onClose} aria-label="Close photo">Close</button>
          <h2>{fmtDate(photo.takenAt)}</h2>
          <p className="muted">{fmtTime(photo.takenAt)} · {photo.takenAtSource === 'exif' ? 'from the photo' : 'guessed from the file date'}</p>
          <h3>People</h3>
          {detail?.tags.length === 0 && <p className="muted small">No one tagged yet.</p>}
          {detail?.tags.map((t) => (
            <div className="row tag-row" key={t._id}>
              <span className={`tag ${t.confirmed ? '' : 'dashed'}`}>{t.person?.name}{t.confirmed ? '' : ' (unconfirmed)'}</span>
              {!t.confirmed && <button className="ghost sm" onClick={() => act(() => api.patch(`/photos/tags/${t._id}`, { confirmed: true }))}>Confirm</button>}
              <button className="ghost sm" aria-label={`Remove ${t.person?.name}`} onClick={() => act(() => api.del(`/photos/tags/${t._id}`))}>Remove</button>
            </div>
          ))}
          <div className="row"><input className="grow" aria-label="Name to tag" placeholder="Add a name" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addTag()} /><button onClick={addTag} disabled={!name.trim()}>Tag</button></div>
          <div className="row nav-row"><button className="ghost" disabled={index === 0} onClick={() => onIndex(index - 1)}>Previous</button><button className="ghost" disabled={index >= photos.length - 1} onClick={() => onIndex(index + 1)}>Next</button></div>
        </aside>
      </div>
    </div>
  );
}
