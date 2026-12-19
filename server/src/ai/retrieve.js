import { Entry, CalEvent } from '../models.js';
import { dayKey, words, snippet, findIntents } from '../stats/compute.js';

const MOOD = /\b(tired|exhausted|stressed|anxious|overwhelmed|happy|proud|excited|grateful|energi[sz]ed|burnout|frustrated|calm)\b/i;
const INTENT = /\b(goal|resolution|this year|year of|i want to|i will|plan to|i need to|i should)\b/i;
const pad = (n) => String(n).padStart(2, '0');
const hm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

export async function fetchRange(from, to) {
  const [entries, events] = await Promise.all([
    Entry.find({ timestamp: { $gte: from, $lt: to } }).sort({ timestamp: 1 }).lean(),
    CalEvent.find({ start: { $gte: from, $lt: to } }).sort({ start: 1 }).lean(),
  ]);
  return { entries, events };
}

// Cap what goes to the model: most informative entries, recurring events grouped.
export function selectEvidence({ entries, events }, { maxEntries = 40, maxEvents = 25 } = {}) {
  const scored = entries.map((e) => ({
    e, s: Math.min(words(e.body).length, 300) / 300 + (INTENT.test(e.body) ? 1 : 0) + (MOOD.test(e.body) ? 0.4 : 0),
  }));
  const chosen = scored.sort((a, b) => b.s - a.s).slice(0, maxEntries).map((x) => x.e).sort((a, b) => a.timestamp - b.timestamp);

  const groups = new Map();
  for (const ev of events) {
    const k = ev.summary.trim().toLowerCase();
    const g = groups.get(k) || { first: ev, count: 0, hours: 0 };
    g.count++;
    if (!ev.allDay) g.hours += (ev.end - ev.start) / 36e5;
    groups.set(k, g);
  }
  const chosenEvents = [...groups.values()].sort((a, b) => b.hours - a.hours || b.count - a.count).slice(0, maxEvents)
    .sort((a, b) => a.first.start - b.first.start);
  return { entries: chosen, eventGroups: chosenEvents };
}

// Render evidence as prompt text. `redact` is applied to everything free-text.
export function evidenceText({ entries, eventGroups }, redact) {
  const shown = new Set();
  const lines = [];
  for (const e of entries) {
    shown.add(e.ref);
    lines.push(`[${e.ref}] ${dayKey(e.timestamp)} ${e.title ? `"${redact(e.title)}": ` : ''}${redact(snippet(e.body, 700))}`);
  }
  for (const g of eventGroups) {
    const ev = g.first;
    shown.add(ev.ref);
    const when = ev.allDay ? 'all-day' : `${hm(ev.start)}-${hm(ev.end)}`;
    const rec = g.count > 1 ? ` (appears ×${g.count} in period, ${Math.round(g.hours * 10) / 10} h total)` : '';
    lines.push(`[${ev.ref}] ${dayKey(ev.start)} ${when} "${redact(ev.summary)}"${ev.location ? ` @${redact(ev.location)}` : ''}${ev.attendees?.length ? ` with ${ev.attendees.length} attendees` : ''}${rec}`);
  }
  return { text: lines.join('\n'), shown };
}

export function intentText(entries, redact) {
  const intents = findIntents(entries);
  return { intents, text: intents.map((i) => `[${i.ref}] ${i.date} ${redact(i.text)}`).join('\n'), shown: new Set(intents.map((i) => i.ref)) };
}

// Chat / theme retrieval: Mongo text index over entries + keyword match on events.
export async function searchEvidence(query, { from, to, maxEntries = 12, maxEvents = 8 } = {}) {
  const range = from && to ? { timestamp: { $gte: from, $lt: to } } : {};
  let entries = await Entry.find({ $text: { $search: query }, ...range }, { score: { $meta: 'textScore' } }).sort({ score: { $meta: 'textScore' } }).limit(maxEntries).lean();
  const terms = words(query).filter((w) => w.length > 3).slice(0, 6);
  if (!entries.length && terms.length) {
    entries = await Entry.find({ $or: terms.map((t) => ({ body: new RegExp(t, 'i') })), ...range }).limit(maxEntries).lean();
  }
  const evRange = from && to ? { start: { $gte: from, $lt: to } } : {};
  const events = terms.length
    ? await CalEvent.find({ $or: terms.flatMap((t) => [{ summary: new RegExp(t, 'i') }, { description: new RegExp(t, 'i') }]), ...evRange }).sort({ start: 1 }).limit(200).lean()
    : [];
  return selectEvidence({ entries: entries.sort((a, b) => a.timestamp - b.timestamp), events }, { maxEntries, maxEvents });
}
