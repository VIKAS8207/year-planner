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
      try {
        const { due, overdueCount } = await api.get('/reminders/due');
        if (!live) return;
        setOverdue(overdueCount);
        for (const r of due) {
          toast(`Reminder: ${r.text}`, 'info');
          if ('Notification' in window && Notification.permission === 'granted') new Notification('YearReflector', { body: r.text });
          await api.patch(`/reminders/${r._id}`, { notified: true });
        }
      } catch { /* the server may be restarting; try again next tick */ }
    };
    check();
    const timer = setInterval(check, POLL_MS);
    return () => { live = false; clearInterval(timer); };
  }, [toast]);
  return overdue;
}
