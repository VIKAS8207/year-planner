import { useState } from 'react';
import { api, downloadIcs } from '../api.js';
import { useAsync } from '../hooks.js';
import { Async, Button, Card, Chip, EmptyState, PageHeader, Tabs } from '../components/ui.jsx';
import { ExportIcon } from '../components/icons.js';
import PlanList from '../ask/PlanList.jsx';
import { useToast } from '../components/toast.jsx';

const toLocalInput = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
const tomorrowNineAm = () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); return d; };
const when = (d) => new Date(d).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' });

function NewReminder({ onCreated }) {
  const [text, setText] = useState('');
  const [due, setDue] = useState(toLocalInput(tomorrowNineAm()));
  const toast = useToast();
  const add = async () => {
    try { await api.post('/reminders', { text, dueAt: new Date(due).toISOString() }); setText(''); onCreated(); } catch (e) { toast(e.message, 'error'); }
  };
  return (
    <Card title="New reminder">
      <div className="row">
        <input className="grow" placeholder="What should I remind you about?" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && text.trim() && add()} aria-label="Reminder text" />
        <input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Due" />
        <button onClick={add} disabled={!text.trim()}>Add</button>
      </div>
    </Card>
  );
}

function Suggestions({ onAccepted }) {
  const state = useAsync(() => api.get('/reminders/suggestions'), []);
  const toast = useToast();
  const accept = async (s) => {
    try { await api.post('/reminders', { text: s.text, dueAt: s.dueAt, source: 'suggestion', link: s.link }); state.reload(); onAccepted(); } catch (e) { toast(e.message, 'error'); }
  };
  return (
    <Async state={state} isEmpty={(s) => !s.length} empty={null}>
      {(list) => (
        <Card title="Suggestions">
          <p className="muted small">Made locally from your birthdays, searches and photos. Nothing is created until you add it.</p>
          {list.map((s) => <div className="row" key={s.link.id} style={{ margin: '6px 0' }}><span className="grow">{s.text}</span><button className="ghost sm" onClick={() => accept(s)}>Add reminder</button></div>)}
        </Card>
      )}
    </Async>
  );
}

function NotificationButton() {
  const [perm, setPerm] = useState('Notification' in window ? Notification.permission : 'unsupported');
  if (perm === 'unsupported') return null;
  if (perm === 'granted') return <Chip tone="chip-ok">Browser notifications on</Chip>;
  return <button className="ghost" disabled={perm === 'denied'} onClick={async () => setPerm(await Notification.requestPermission())}>{perm === 'denied' ? 'Notifications blocked in browser' : 'Enable notifications'}</button>;
}

export default function Reminders() {
  const [tab, setTab] = useState('open');
  const list = useAsync(() => api.get(`/reminders?status=${tab}`), [tab]);
  const toast = useToast();
  const act = (fn, message) => async () => { try { await fn(); if (message) toast(message, 'ok'); list.reload(); } catch (e) { toast(e.message, 'error'); } };

  return (
    <>
      <PageHeader title="Reminders" sub="Press ⌘K anywhere and type “remind me to…”. They notify while this app is open."><NotificationButton /><Button variant="ghost" onClick={() => downloadIcs('/reminders/export.ics', null, 'reminders.ics').catch((e) => toast(e.message, 'error'))}><ExportIcon aria-hidden="true" size={16} /> Export .ics</Button></PageHeader>
      <NewReminder onCreated={list.reload} />
      <Suggestions onAccepted={list.reload} />
      <Tabs label="Reminder status" items={[{ value: 'open', label: 'Open' }, { value: 'done', label: 'Done' }, { value: 'plans', label: 'Plans' }]} value={tab} onChange={setTab} />
      {tab === 'plans' ? <PlanList /> : <Async state={list} isEmpty={(r) => !r.length} empty={<EmptyState title={tab === 'open' ? 'All clear' : 'Nothing completed yet'} />}>
        {(items) => items.map((r) => (
          <div className="card row" key={r._id}>
            <input type="checkbox" checked={r.done} onChange={act(() => api.patch(`/reminders/${r._id}`, { done: !r.done }))} aria-label={`Mark "${r.text}" ${r.done ? 'not done' : 'done'}`} />
            <div className="grow"><div style={{ textDecoration: r.done ? 'line-through' : 'none' }}>{r.text}</div><div className="muted small">{when(r.dueAt)}{r.source === 'suggestion' ? ' · suggested' : ''}</div></div>
            {!r.done && new Date(r.dueAt) < new Date() && <Chip tone="chip-bad">overdue</Chip>}
            {r.mirroredToApple ? <Chip>in Apple Reminders</Chip> : !r.done && <button className="ghost sm" onClick={act(() => api.post(`/reminders/${r._id}/mirror-apple`), 'Added to Apple Reminders')}>Send to Apple Reminders</button>}
            <button className="ghost sm" onClick={act(() => api.del(`/reminders/${r._id}`))} aria-label={`Delete "${r.text}"`}>Delete</button>
          </div>
        ))}
      </Async>}
    </>
  );
}
