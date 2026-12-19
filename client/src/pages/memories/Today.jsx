import { useState } from 'react';
import { api, fmtDay, isoDate } from '../../api.js';
import { useAsync } from '../../hooks.js';
import { Async, Card, EmptyState } from '../../components/ui.jsx';
import { Lightbox } from '../../components/Lightbox.jsx';
import { PhotoStrip } from '../../components/PhotoGrid.jsx';
import { EntryIcon, EventIcon } from '../../components/icons.js';

// "On this day" for any date (defaults to today), plus birthdays coming up around it.
export default function Today() {
  const [date, setDate] = useState(isoDate());
  const [open, setOpen] = useState(null);
  const feed = useAsync(() => api.get(`/memories/feed?date=${date}`), [date]);

  return (
    <>
      <div className="row"><label htmlFor="otd-date" style={{ margin: 0 }}>Date</label><input id="otd-date" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></div>
      <Async state={feed} isEmpty={(f) => !f.years.length && !f.birthdays.length}
        empty={<EmptyState title="Nothing on this day in earlier years">Connect a photo folder or import a calendar, or try another date.</EmptyState>}>
        {(f) => {
          const photos = f.years.flatMap((y) => y.photos);
          return (<>
            {f.birthdays.map((b) => (
              <Card key={b._id} title={`${b.personName}'s birthday ${b.inDays === 0 ? 'is today' : `is in ${b.inDays} day${b.inDays === 1 ? '' : 's'}`}`}>
                {b.album.length ? <><p className="muted small">Last year's photos</p><PhotoStrip photos={b.album} onOpen={(i) => setOpen({ list: b.album, i })} /></> : <p className="muted">No photos from last year's birthday.</p>}
              </Card>
            ))}
            {f.years.map((y) => (
              <Card key={y.year} title={`${y.year} · ${fmtDay(`${y.year}-${date.slice(5)}T12:00:00`)}`}>
                {y.photos.length > 0 && <PhotoStrip photos={y.photos} onOpen={(i) => setOpen({ list: photos, i: photos.indexOf(y.photos[i]) })} />}
                {y.events.map((e) => <p key={e._id}><EventIcon aria-hidden="true" size={14} /> {e.summary}</p>)}
                {y.entries.map((e) => <p key={e._id}><EntryIcon aria-hidden="true" size={14} /> <b>{e.title}</b> {e.body.slice(0, 200)}{e.body.length > 200 ? '…' : ''}</p>)}
              </Card>
            ))}
            {open && <Lightbox photos={open.list} index={open.i} onIndex={(i) => setOpen({ ...open, i })} onClose={() => setOpen(null)} onChanged={feed.reload} />}
          </>);
        }}
      </Async>
    </>
  );
}
