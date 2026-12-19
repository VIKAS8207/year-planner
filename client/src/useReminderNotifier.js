import { useEffect, useState } from 'react';
import { api } from './api.js';
import { useToast } from './components/toast.jsx';

const POLL_MS = 30_000;

// Polls for reminders that just became due; shows an in-app toast and, if allowed, a browser notification.
// Returns the overdue count for the bell badge.
export function useReminderNotifier() {
  const toast = useToast();
  const [overdue, setOverdue] = useState(0);
  useEffect(() => {
    let live = true;
    const check = async () => {
      if (document.hidden) return;
      try {
        const { due, overdueCount } = await api.get('/reminders/due');
        if (!live) return;
        setOverdue(overdueCount);
        if (!due.length) return;
        for (const r of due) {
          toast(`Reminder: ${r.text}`, 'info');
          if ('Notification' in window && Notification.permission === 'granted') new Notification('YearReflector', { body: r.text });
        }
        await Promise.all(due.map((r) => api.patch(`/reminders/${r._id}`, { notified: true })));
      } catch { /* the server may be restarting; try again next tick */ }
    };
    const onVisibility = () => { if (!document.hidden) check(); };
    check();
    const timer = setInterval(check, POLL_MS);
    document.addEventListener('visibilitychange', onVisibility);
    return () => { live = false; clearInterval(timer); document.removeEventListener('visibilitychange', onVisibility); };
  }, [toast]);
  return overdue;
}
