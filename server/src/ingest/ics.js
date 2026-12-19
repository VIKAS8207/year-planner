import ical from 'node-ical';

const MAX_OCCURRENCES = 800;
const DATE_ONLY_SKIP_MS = 18 * 36e5; // past any UTC/local midnight offset, before the next daily occurrence

// .ics text -> plain event objects. Recurring events are expanded (bounded window).
export function parseIcs(text, { calendarName = 'calendar', now = new Date() } = {}) {
  const data = ical.sync.parseICS(text);
  const out = [];
  const windowEnd = new Date(now.getFullYear() + 1, 11, 31);
  const windowStart = new Date(now.getFullYear() - 3, 0, 1);

  const push = (ev, start, end, uidSuffix) => {
    const allDay = ev.datetype === 'date' || !!ev.start?.dateOnly;
    out.push({
      uid: ev.uid,
      key: `${ev.uid}#${start.toISOString()}${uidSuffix || ''}`,
      calendarName,
      summary: String(ev.summary?.val ?? ev.summary ?? '(no title)'),
      description: String(ev.description?.val ?? ev.description ?? ''),
      location: String(ev.location?.val ?? ev.location ?? ''),
      start, end, allDay,
      attendees: [].concat(ev.attendee || []).map((a) => String(a?.val ?? a)).filter(Boolean),
    });
  };

  for (const ev of Object.values(data)) {
    if (ev.type !== 'VEVENT' || !ev.start) continue;
    const start = new Date(ev.start);
    const end = ev.end ? new Date(ev.end) : new Date(start.getTime() + (ev.datetype === 'date' ? 864e5 : 36e5));
    if (Number.isNaN(start.getTime())) continue;
    if (ev.rrule) {
      const dur = end - start;
      const overrides = ev.recurrences || {};
      const ex = ev.exdate || {};
      // The rule's first date-only occurrence sits at UTC midnight, up to 14 h off local midnight, so
      // use DTSTART itself for it and let the rule supply only the later ones.
      const dateOnly = ev.datetype === 'date';
      const ruleFrom = new Date(Math.max(+windowStart, dateOnly ? +start + DATE_ONLY_SKIP_MS : +start - 1));
      const first = dateOnly && start >= windowStart ? [start] : [];
      const occ = [...first, ...ev.rrule.between(ruleFrom, windowEnd, true)].slice(0, MAX_OCCURRENCES);
      for (const o of occ) {
        const dk = o.toISOString().slice(0, 10);
        if (ex[dk] || overrides[dk]) continue;
        push(ev, o, new Date(o.getTime() + dur));
      }
      for (const ov of Object.values(overrides)) {
        const s = new Date(ov.start);
        push({ ...ev, ...ov }, s, ov.end ? new Date(ov.end) : new Date(s.getTime() + dur), '~');
      }
    } else {
      push(ev, start, end);
    }
  }
  return out;
}
