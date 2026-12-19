import { api, fmtDate } from '../api.js';
import { useAsync } from '../hooks.js';
import { Async, Button, Card, Chip, EmptyState } from '../components/ui.jsx';
import { useToast } from '../components/toast.jsx';

const TONE = { active: 'chip-ok', done: 'chip-off', draft: 'chip-bad' };

// Saved plans: tick steps off, push the remaining ones to reminders, delete.
export default function PlanList() {
  const state = useAsync(() => api.get('/plans'), []);
  const toast = useToast();
  const act = (fn, note) => async () => { try { const r = await fn(); if (note) toast(note(r), 'ok'); state.reload(); } catch (e) { toast(e.message, 'error'); } };

  const toggle = (plan, step) => act(() => api.patch(`/plans/${plan._id}`, { steps: plan.steps.map((s) => ({ ...s, done: s._id === step._id ? !s.done : s.done })) }));

  return (
    <Async state={state} isEmpty={(p) => !p.length} empty={<EmptyState title="No plans yet">Ask “plan a better week” on Home, edit the draft, then save it.</EmptyState>}>
      {(plans) => plans.map((p) => {
        const done = p.steps.filter((s) => s.done).length;
        return (
          <Card key={p._id} title={p.title} action={<Chip tone={TONE[p.status]}>{p.status}</Chip>}>
            <p className="muted small">{done} of {p.steps.length} steps done{p.goal ? ` · “${p.goal}”` : ''}</p>
            <ul className="plan-steps">
              {p.steps.map((s) => (
                <li key={s._id} className="row">
                  <input type="checkbox" checked={s.done} onChange={toggle(p, s)} aria-label={`Mark "${s.text}" ${s.done ? 'not done' : 'done'}`} />
                  <span className="grow" style={{ textDecoration: s.done ? 'line-through' : 'none' }}>{s.text}</span>
                  <span className="muted small">{fmtDate(s.dueAt)}</span>
                </li>
              ))}
            </ul>
            <div className="row">
              <Button variant="ghost" size="sm" disabled={done === p.steps.length} onClick={act(() => api.post(`/plans/${p._id}/reminders`), (r) => `${r.created} reminders added`)}>Add open steps to reminders</Button>
              <Button variant="ghost" size="sm" onClick={act(() => api.del(`/plans/${p._id}`), () => 'Plan deleted')} aria-label={`Delete plan ${p.title}`}>Delete</Button>
            </div>
          </Card>
        );
      })}
    </Async>
  );
}
