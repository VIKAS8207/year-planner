import { useState } from 'react';
import { Banner, Button, Card, Chip } from '../components/ui.jsx';
import { api, downloadIcs, isoDate } from '../api.js';
import { nextId } from '../lib/ids.js';
import { useToast } from '../components/toast.jsx';

const toStep = (s) => ({ key: s._id || nextId('step'), text: s.text, why: s.why || '', date: isoDate(new Date(s.dueAt)), source: s.source || 'ai', done: Boolean(s.done) });
const payload = (title, goal, plan, steps) => ({
  title, goal, rangeStart: plan.rangeStart, rangeEnd: plan.rangeEnd, provider: plan.provider, model: plan.model,
  steps: steps.filter((s) => s.text.trim()).map(({ text, why, date, source, done }) => ({ text, why, dueAt: date, source, done })),
});

// An unsaved plan the user can edit. Nothing is written until one of the three buttons is pressed.
export default function PlanDraft({ plan, dropped = [], onSaved }) {
  const [title, setTitle] = useState(plan.title);
  const [steps, setSteps] = useState(() => plan.steps.map(toStep));
  const [busy, setBusy] = useState(false);
  const [savedId, setSavedId] = useState(null);
  const saved = Boolean(savedId);
  const toast = useToast();

  const edit = (key, patch) => setSteps((all) => all.map((s) => (s.key === key ? { ...s, ...patch, ...(patch.text !== undefined && { source: 'manual' }) } : s)));
  const addStep = () => setSteps((all) => [...all, toStep({ text: '', dueAt: plan.rangeStart, source: 'manual' })]);
  const body = () => payload(title, plan.goal, plan, steps);

  const run = (fn, done) => async () => {
    setBusy(true);
    try { await fn(); if (done) toast(done, 'ok'); } catch (e) { toast(e.message, 'error'); } finally { setBusy(false); }
  };
  const save = async () => { const p = await api.post('/plans', body()); setSavedId(p._id); onSaved?.(p); return p._id; };
  const addReminders = async () => { const r = await api.post(`/plans/${savedId || await save()}/reminders`); toast(`${r.created} reminders added`, 'ok'); };

  return (
    <Card title="Draft plan" className="ask-card" action={<Chip tone="chip-off">{saved ? 'Saved' : 'Draft'}</Chip>}>
      {!saved && <Banner kind="info">Draft — nothing is saved until you say so.</Banner>}
      <label className="field">Title<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} /></label>
      <ol className="plan-steps">
        {steps.map((s, i) => (
          <li key={s.key}>
            <div className="row">
              <input className="grow" value={s.text} onChange={(e) => edit(s.key, { text: e.target.value })} aria-label={`Step ${i + 1} text`} maxLength={200} />
              <input type="date" value={s.date} min={isoDate(new Date(plan.rangeStart))} onChange={(e) => edit(s.key, { date: e.target.value })} aria-label={`Step ${i + 1} date`} />
              <Button variant="ghost" size="sm" onClick={() => setSteps((all) => all.filter((x) => x.key !== s.key))} aria-label={`Remove step ${i + 1}`}>Remove</Button>
            </div>
            {s.why && <p className="muted small">Why: {s.why}</p>}
          </li>
        ))}
      </ol>
      {dropped.length > 0 && <p className="muted small">{dropped.length} suggested step(s) were left out: {[...new Set(dropped.map((d) => d.reason))].join(', ')}.</p>}
      <div className="row">
        <Button variant="ghost" size="sm" onClick={addStep} disabled={steps.length >= 12}>+ Add step</Button>
        <span className="grow" />
        <Button variant="ghost" disabled={busy || !steps.length} onClick={run(() => downloadIcs('/plans/ics', body(), 'plan.ics'), 'Calendar file downloaded')}>Export .ics</Button>
        <Button variant="ghost" disabled={busy || saved || !steps.length} onClick={run(save, 'Plan saved')}>Save plan</Button>
        <Button disabled={busy || !steps.length} onClick={run(addReminders)}>Add all to reminders</Button>
      </div>
    </Card>
  );
}
