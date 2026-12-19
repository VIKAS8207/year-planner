import { useCallback, useEffect, useRef, useState } from 'react';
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
