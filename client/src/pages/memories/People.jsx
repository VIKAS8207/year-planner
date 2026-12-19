import { useEffect, useState } from 'react';
import { api } from '../../api.js';
import { useAsync } from '../../hooks.js';
import { Async, Button, Card, EmptyState, Skeleton } from '../../components/ui.jsx';
import { ArrowLeftIcon } from '../../components/icons.js';
import { FaceAvatar } from '../../components/FaceAvatar.jsx';
import { Lightbox } from '../../components/Lightbox.jsx';
import { PhotoGrid } from '../../components/PhotoGrid.jsx';
import { useToast } from '../../components/toast.jsx';

const plural = (n) => `${n} ${n === 1 ? 'photo' : 'photos'}`;

// Naming a group applies to every photo in it; using an existing name merges the groups.
function UnnamedCard({ person, onChanged }) {
  const [name, setName] = useState('');
  const toast = useToast();
  const save = async () => { try { await api.patch(`/people/${person._id}`, { name }); onChanged(); } catch (e) { toast(e.message, 'error'); } };
  const remove = async () => { if (confirm('Delete this group and its tags? The photos stay.')) { await api.del(`/people/${person._id}`); onChanged(); } };
  return (
    <div className="person-card unnamed">
      <FaceAvatar person={person} size="lg" />
      <div className="person-body">
        <input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && name.trim() && save()} placeholder="Who is this?" aria-label={`Name for this face (${plural(person.photos)})`} />
        <div className="row">
          <Button size="sm" onClick={save} disabled={!name.trim()}>Name group</Button>
          <Button size="sm" variant="ghost" onClick={remove}>Delete</Button>
          <span className="muted small">{plural(person.photos)}</span>
        </div>
      </div>
    </div>
  );
}

// Clicking a person opens everything they are in.
function PersonCard({ person, onOpen }) {
  return (
    <button type="button" className="person-card named" onClick={() => onOpen(person)} disabled={!person.photos} aria-label={`${person.name}, ${plural(person.photos)}. Open their photos`}>
      <FaceAvatar person={person} size="lg" />
      <span className="person-name">{person.name}</span>
      <span className="muted small">{plural(person.photos)}</span>
    </button>
  );
}

function PersonGallery({ person, onBack, onChanged }) {
  const [name, setName] = useState(person.name);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(null);
  const toast = useToast();

  const load = async (p) => {
    setLoading(true);
    try { const r = await api.get(`/photos?person=${person._id}&page=${p}`); setItems((cur) => (p === 1 ? r.items : [...cur, ...r.items])); setTotal(r.total); setPage(p); } catch (e) { toast(e.message, 'error'); } finally { setLoading(false); }
  };
  useEffect(() => { load(1); }, [person._id]); // eslint-disable-line react-hooks/exhaustive-deps

  const rename = async () => { try { await api.patch(`/people/${person._id}`, { name }); toast('Renamed', 'ok'); onChanged(); } catch (e) { toast(e.message, 'error'); } };
  const remove = async () => { if (confirm(`Delete ${person.name} and remove all of their tags? The photos stay.`)) { await api.del(`/people/${person._id}`); onChanged(); onBack(); } };

  return (
    <>
      <div className="row"><Button variant="ghost" size="sm" onClick={onBack}><ArrowLeftIcon aria-hidden="true" size={16} /> All people</Button></div>
      <Card className="person-head">
        <FaceAvatar person={person} size="xl" />
        <div className="person-body">
          <h2>{person.name}</h2>
          <p className="muted">{plural(total || person.photos)}</p>
          <div className="row">
            <input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && rename()} aria-label="Person name" />
            <Button size="sm" onClick={rename} disabled={!name.trim() || name === person.name}>Rename</Button>
            <Button size="sm" variant="ghost" onClick={remove}>Delete</Button>
          </div>
        </div>
      </Card>
      {loading && !items.length && <Skeleton height={150} />}
      <PhotoGrid photos={items} onOpen={setOpen} />
      {items.length < total && <p><Button variant="ghost" disabled={loading} onClick={() => load(page + 1)}>Load more</Button></p>}
      {open !== null && <Lightbox photos={items} index={open} onIndex={setOpen} onClose={() => setOpen(null)} onChanged={() => { load(1); onChanged(); }} />}
    </>
  );
}

export default function People({ onChanged }) {
  const people = useAsync(() => api.get('/people'), []);
  const [selected, setSelected] = useState(null);
  const changed = () => { people.reload(); onChanged?.(); };

  return (
    <Async state={people} isEmpty={(p) => !p.length} empty={<EmptyState title="No people yet">Tag a face in a photo, or run “Recognize people” on a folder.</EmptyState>}>
      {(list) => {
        const current = selected && list.find((p) => p._id === selected);
        if (current) return <PersonGallery person={current} onBack={() => setSelected(null)} onChanged={changed} />;
        const unnamed = list.filter((p) => p.provisional), named = list.filter((p) => !p.provisional);
        return (<>
          {unnamed.length > 0 && (
            <Card title="Who is this?">
              <p className="muted small">The computer grouped similar faces. Name a group once and every photo in it is tagged.</p>
              <div className="people-grid">{unnamed.map((p) => <UnnamedCard key={p._id} person={p} onChanged={changed} />)}</div>
            </Card>
          )}
          <Card title="People">
            <div className="people-grid">{named.map((p) => <PersonCard key={p._id} person={p} onOpen={(x) => setSelected(x._id)} />)}</div>
          </Card>
        </>);
      }}
    </Async>
  );
}
