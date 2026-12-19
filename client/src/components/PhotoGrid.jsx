import { photoUrl, fmtDate } from '../api.js';

// A dotted outline marks photos whose date is a guess (no EXIF).
function Thumb({ photo, onOpen }) {
  const guessed = photo.takenAtSource === 'mtime';
  return (
    <button className={`photo ${guessed ? 'guessed' : ''}`} onClick={onOpen} title={`${fmtDate(photo.takenAt)}${guessed ? ' (date guessed from the file)' : ''}`}>
      <img loading="lazy" src={photoUrl(photo._id)} alt={`Photo from ${fmtDate(photo.takenAt)}`} />
    </button>
  );
}

export const PhotoGrid = ({ photos, onOpen }) => (
  <div className="photo-grid">{photos.map((p, i) => <Thumb key={p._id} photo={p} onOpen={() => onOpen(i)} />)}</div>
);

export const PhotoStrip = ({ photos, onOpen }) => (
  <div className="strip">{photos.map((p, i) => <Thumb key={p._id} photo={p} onOpen={() => onOpen(i)} />)}</div>
);
