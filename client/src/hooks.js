import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { runJob } from './api.js';

// Runs `load` on mount and whenever `deps` change. Stale responses are ignored.
export function useAsync(load, deps = []) {
  const [state, setState] = useState({ data: null, error: '', loading: true });
  const latest = useRef(0);
  const run = useCallback(() => {
    const id = ++latest.current;
    setState((s) => ({ ...s, loading: true, error: '' }));
    return load()
      .then((data) => { if (id === latest.current) setState({ data, error: '', loading: false }); })
      .catch((e) => { if (id === latest.current) setState((s) => ({ ...s, error: e.message, loading: false })); });
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { run(); }, [run]);
  return { ...state, reload: run };
}

// Starts a background job and follows its progress. `begin` returns the { jobId } response.
export function useJob() {
  const [job, setJob] = useState(null);
  const start = useCallback(async (begin) => {
    setJob({ done: 0, total: 1, message: 'Starting…' });
    try { return await runJob((await begin()).jobId, setJob); } finally { setJob(null); }
  }, []);
  return { job, running: !!job, start };
}

export function useDebounced(value, ms = 250) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => { const t = setTimeout(() => setDebounced(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return debounced;
}

// Dialog behaviour: focus moves in, Tab stays inside, Escape closes, focus returns to what opened it.
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
export function useDialogFocus(onClose, { trap = true } = {}) {
  const ref = useRef(null);
  useEffect(() => {
    const opener = document.activeElement;
    const node = ref.current;
    const items = () => [...node.querySelectorAll(FOCUSABLE)];
    (node.querySelector('[autofocus], input') || items()[0] || node).focus?.();
    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); return; }
      if (!trap || e.key !== 'Tab') return;
      const list = items();
      if (!list.length) return;
      const first = list[0], last = list.at(-1);
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    node.addEventListener('keydown', onKey);
    return () => { node.removeEventListener('keydown', onKey); opener?.focus?.(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return ref;
}

// A date window carried in the URL (?from=&to=&label=) by Ask-box deep links.
// `query` is ready to append to an API call; `clear` removes only the window and keeps other params.
export function useRangeFilter() {
  const [params, setParams] = useSearchParams();
  const from = params.get('from'), to = params.get('to');
  const valid = Boolean(from && to && !Number.isNaN(Date.parse(from)) && !Number.isNaN(Date.parse(to)));
  const range = valid ? { from, to, label: params.get('label') || 'Custom range' } : null;
  const clear = useCallback(() => {
    const next = new URLSearchParams(params);
    ['from', 'to', 'label'].forEach((k) => next.delete(k));
    setParams(next, { replace: true });
  }, [params, setParams]);
  return { range, query: range ? `from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}` : '', clear };
}
