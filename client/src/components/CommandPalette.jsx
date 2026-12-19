import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useToast } from './toast.jsx';
import { NAV } from '../nav.js';

const REMIND = /^remind(?: me)?(?: to)?\s+(.+)/i;
const tomorrowNineAm = () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); return d; };

// ⌘K: jump to a page, search the timeline, create a reminder, or start a reflection.
export default function CommandPalette({ onClose }) {
  const [text, setText] = useState('');
  const [cursor, setCursor] = useState(0);
  const input = useRef();
  const navigate = useNavigate();
  const toast = useToast();
  useEffect(() => input.current?.focus(), []);

  const commands = useMemo(() => {
    const q = text.trim();
    const list = [];
    const remind = REMIND.exec(q);
    if (remind) {
      list.push({ label: `Remind me: ${remind[1]}`, hint: 'tomorrow 9:00', run: async () => {
        await api.post('/reminders', { text: remind[1], dueAt: tomorrowNineAm() });
        toast('Reminder created for tomorrow at 9:00', 'ok');
      } });
    }
    if (q && !remind) list.push({ label: `Ask: ${q}`, hint: 'Ask box', run: () => navigate('/', { state: { ask: q } }) });
    if (q && !remind) list.push({ label: `Search timeline for "${q}"`, hint: 'entries, events', run: () => navigate(`/timeline?q=${encodeURIComponent(q)}`) });
    if (/^(reflect|generate|reflection)/i.test(q)) list.push({ label: 'Generate a reflection', hint: 'opens Reflections', run: () => navigate('/reflections') });
    const pages = NAV.filter((n) => n.label.toLowerCase().includes(q.toLowerCase()) || !q);
    return [...list, ...pages.map((n) => ({ label: `Go to ${n.label}`, hint: 'Page', run: () => navigate(n.to) }))];
  }, [text, navigate, toast]);

  useEffect(() => setCursor(0), [text]);
  const run = async (cmd) => { try { await cmd.run(); onClose(); } catch (e) { toast(e.message, 'error'); } };
  const onKey = (e) => {
    if (e.key === 'Escape') onClose();
    if (e.key === 'ArrowDown') { e.preventDefault(); setCursor((c) => Math.min(c + 1, commands.length - 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setCursor((c) => Math.max(c - 1, 0)); }
    if (e.key === 'Enter' && commands[cursor]) run(commands[cursor]);
  };

  return (
    <div className="backdrop top" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="palette" role="dialog" aria-label="Command palette">
        <input ref={input} role="combobox" aria-expanded="true" aria-controls="palette-list" aria-activedescendant={`cmd-${cursor}`} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKey} placeholder='Jump to a page, search, or type "remind me to…"' aria-label="Command" />
        <ul id="palette-list" role="listbox" aria-label="Commands">{commands.map((c, i) => (
          <li key={c.label} id={`cmd-${i}`} role="option" aria-selected={i === cursor} className={i === cursor ? 'on' : ''} onMouseEnter={() => setCursor(i)} onClick={() => run(c)}><span>{c.label}</span><small>{c.hint}</small></li>
        ))}</ul>
      </div>
    </div>
  );
}
