import { useState } from 'react';
import { api } from '../../api.js';
import { useAsync } from '../../hooks.js';
import { Async, Card, EmptyState } from '../../components/ui.jsx';
import { useToast } from '../../components/toast.jsx';

function PersonRow({ person, onChanged }) {
  const [name, setName] = useState(person.provisional ? '' : person.name);
  const toast = useToast();
  const save = async () => {
    try { await api.patch(`/people/${person._id}`, { name }); onChanged(); } catch (e) { toast(e.message, 'error'); }
  };
  const remove = async () => {
    if (confirm(`Delete ${person.name} and remove all of their tags? The photos stay.`)) { await api.del(`/people/${person._id}`); onChanged(); }
  };
  return (
    <div className="row" style={{ margin: '8px 0' }}>
      <input className="grow" placeholder={person.provisional ? `Unnamed group (${person.photos} photos): who is this?` : ''} value={name} onChange={(e) => setName(e.target.value)} aria-label="Person name" />
      <button onClick={save} disabled={!name.trim() || (!person.provisional && name === person.name)}>{person.provisional ? 'Name group' : 'Rename'}</button>
      <button className="ghost" onClick={remove}>Delete</button>
      <span className="muted small">{person.photos} photos</span>
    </div>
  );
}

// Naming a group applies to every photo in it; using an existing name merges the groups.
export default function People({ onChanged }) {
  const people = useAsync(() => api.get('/people'), []);
  const changed = () => { people.reload(); onChanged?.(); };
  return (
    <Async state={people} isEmpty={(p) => !p.length} empty={<EmptyState title="No people yet">Tag a face in a photo, or run “Recognize people” on a folder.</EmptyState>}>
      {(list) => (<>
        {list.some((p) => p.provisional) && <Card title="Unnamed groups">{list.filter((p) => p.provisional).map((p) => <PersonRow key={p._id} person={p} onChanged={changed} />)}</Card>}
        <Card title="People">{list.filter((p) => !p.provisional).map((p) => <PersonRow key={p._id} person={p} onChanged={changed} />)}</Card>
      </>)}
    </Async>
  );
}
