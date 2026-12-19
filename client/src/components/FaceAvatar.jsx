import { useState } from 'react';

// A person's face, cropped on the server from their tagged photo. Falls back to their initial when there is no picture.
export function FaceAvatar({ person, size = 'md' }) {
  const [failed, setFailed] = useState(false);
  const initial = person.provisional ? '?' : (person.name || '?').trim()[0]?.toUpperCase();
  return (
    <span className={`face face-${size}`}>
      {failed || !person.photos ? <span aria-hidden="true">{initial}</span> : <img src={`/api/people/${person._id}/face`} alt={person.provisional ? 'Unnamed face' : `Face of ${person.name}`} loading="lazy" onError={() => setFailed(true)} />}
    </span>
  );
}
