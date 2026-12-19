import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAsync } from '../hooks.js';
import { Banner, Button, Chip, EmptyState, Skeleton } from '../components/ui.jsx';
import { clearRecent, loadRecent, rememberAsk } from '../lib/askHistory.js';
import { examplesFor } from './examples.js';
import { AnswerCard, ResultCard } from './ResultCards.jsx';
import PlanDraft from './PlanDraft.jsx';

const MAX_LENGTH = 500;
const isTyping = (el) => el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable);
const AI_MODES = { answer: 'Asking your AI engine…', plan: 'Drafting a plan…' };

// Spoken to screen readers when results arrive.
export function announcement(result) {
  const { query, cards, answer, plan } = result;
  if (plan) return `Draft plan with ${plan.steps.length} steps for ${query.range?.label}. Nothing is saved yet.`;
  if (answer) return `Answer ready for ${answer.rangeLabel}.`;
  if (!cards.length) return `No results${query.range ? ` for ${query.range.label}` : ''}.`;
  const total = cards.reduce((n, c) => n + (c.type === 'compare' ? 0 : c.count), 0);
  return `${cards.length} ${cards.length === 1 ? 'section' : 'sections'}${query.range ? ` for ${query.range.label}` : ''}${total ? `, ${total.toLocaleString()} results` : ''}.`;
}

export default function AskBox({ initial = '' }) {
  const [text, setText] = useState(initial);
  const [result, setResult] = useState(null);
  const [busyMode, setBusyMode] = useState('');
  const [error, setError] = useState('');
  const [live, setLive] = useState('');
  const [recent, setRecent] = useState(loadRecent);
  const input = useRef(null);
  const imports = useAsync(() => api.get('/imports'), []);
  const location = useLocation();
  const navigate = useNavigate();

  // "/" jumps to the box from anywhere on the page, like most search UIs.
  useEffect(() => {
    const onKey = (e) => { if (e.key === '/' && !e.metaKey && !e.ctrlKey && !isTyping(document.activeElement)) { e.preventDefault(); input.current?.focus(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  async function submit(question = text) {
    const q = question.trim();
    if (!q || busyMode) return;
    setText(q); setError(''); setBusyMode('retrieve');
    // Only a hint for the loading message; the server decides the real mode.
    if (/\bplan\b|schedule|help me/i.test(q)) setBusyMode('plan'); else if (/^(when|why|did i)\b|feel|felt|stress/i.test(q)) setBusyMode('answer');
    try {
      const r = await api.post('/ask', { text: q });
      setResult(r); setRecent(rememberAsk(q)); setLive(announcement(r));
    } catch (e) { setError(e.message); setLive(`Error: ${e.message}`); } finally { setBusyMode(''); }
  }

  // ⌘K "Ask: …" arrives as router state; run it once, then clear the state so Back does not repeat it.
  useEffect(() => {
    const q = location.state?.ask;
    if (!q) return;
    navigate(location.pathname, { replace: true, state: null });
    submit(q);
  }, [location.state]); // eslint-disable-line react-hooks/exhaustive-deps

  const reflectOn = result?.query.range && result.query.mode === 'retrieve' ? result.query.range.label : null;
  const examples = examplesFor(imports.data?.map((i) => i.kind));

  return (
    <section className="ask" aria-label="Ask your year">
      <form className="composer ask-composer" role="search" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <input ref={input} value={text} onChange={(e) => setText(e.target.value)} maxLength={MAX_LENGTH} aria-label="Ask your year" placeholder='Try "photos from last March" or "plan a better week" (press / to focus)' />
        <Button type="submit" disabled={!text.trim() || Boolean(busyMode)}>{busyMode ? 'Working…' : 'Ask'}</Button>
      </form>
      <div className="chips ask-chips" role="group" aria-label="Example questions">
        {examples.map((x) => <button key={x} type="button" className="ghost sm" onClick={() => submit(x)}>{x}</button>)}
      </div>
      {recent.length > 0 && (
        <div className="chips ask-chips" role="group" aria-label="Recent questions">
          <span className="muted small">Recent:</span>
          {recent.slice(0, 4).map((x) => <button key={x} type="button" className="ghost sm" onClick={() => submit(x)}>{x}</button>)}
          <button type="button" className="ghost sm" onClick={() => { clearRecent(); setRecent([]); }}>Clear</button>
        </div>
      )}
      <p className="sr-only" role="status" aria-live="polite">{live}</p>
      <Banner>{error}</Banner>
      {busyMode && <div role="status" aria-busy="true"><p className="muted">{AI_MODES[busyMode] || 'Searching your data…'}</p><Skeleton height={90} /></div>}
      {!busyMode && result && <Results result={result} onAsk={submit} reflectOn={reflectOn} />}
    </section>
  );
}

function Results({ result, onAsk, reflectOn }) {
  const { query, cards, answer, plan, dropped } = result;
  return (
    <div className="ask-results" tabIndex={-1}>
      {query.range && <p className="muted small">Showing <b>{query.range.label}</b>{query.query && <> · matching “{query.query}”</>}</p>}
      {answer && <AnswerCard answer={answer} onPlan={() => onAsk(`Plan next week to address: ${query.text}`)} />}
      {plan && <PlanDraft plan={plan} dropped={dropped} />}
      {cards.map((c) => <ResultCard key={c.id} card={c} rangeLabel={query.range?.label} />)}
      {!answer && !plan && !cards.length && (
        <EmptyState title="Nothing found">Nothing in your imported data matches{query.range ? ` ${query.range.label}` : ''}. Try another period, or import more data.</EmptyState>
      )}
      {reflectOn && cards.length > 0 && <p><Chip tone="chip-ok">Next</Chip> <button type="button" className="ghost sm" onClick={() => onAsk(`Why was ${reflectOn} like that?`)}>Reflect on {reflectOn}</button></p>}
    </div>
  );
}
