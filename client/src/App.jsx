import { Suspense, lazy, useEffect, useState } from 'react';
import { NavLink, Route, Routes, useNavigate } from 'react-router-dom';
import { NAV } from './nav.js';
import { ToastProvider } from './components/toast.jsx';
import { Skeleton } from './components/ui.jsx';
import CommandPalette from './components/CommandPalette.jsx';
import { useReminderNotifier } from './useReminderNotifier.js';
import Home from './pages/Home.jsx';
import Memories from './pages/Memories.jsx';
import Timeline from './pages/Timeline.jsx';
import Reflections from './pages/Reflections.jsx';
import Chat from './pages/Chat.jsx';
import Reminders from './pages/Reminders.jsx';
import ImportCenter from './pages/ImportCenter.jsx';
import Settings from './pages/Settings.jsx';
import Welcome from './pages/Welcome.jsx';

// The chart pages pull in recharts; load them on demand to keep the first paint small.
const Music = lazy(() => import('./pages/Music.jsx'));
const Focus = lazy(() => import('./pages/Focus.jsx'));
const Searches = lazy(() => import('./pages/Searches.jsx'));

function Shell() {
  const [palette, setPalette] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('yr.nav') === 'collapsed');
  const overdue = useReminderNotifier();
  const navigate = useNavigate();

  useEffect(() => {
    const onKey = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette((p) => !p); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const toggleNav = () => setCollapsed((c) => { localStorage.setItem('yr.nav', c ? 'open' : 'collapsed'); return !c; });

  return (
    <div className={`shell ${collapsed ? 'collapsed' : ''}`}>
      <nav className="nav" aria-label="Main">
        <div className="brand">{collapsed ? 'Y' : <>Year<b>Reflector</b></>}</div>
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === '/'} title={n.label}>
            <span className="ico" aria-hidden>{n.icon}</span><span className="lbl">{n.label}</span>
            {n.to === '/reminders' && overdue > 0 && <em className="badge" aria-label={`${overdue} overdue`}>{overdue}</em>}
          </NavLink>
        ))}
        <button className="ghost collapse" onClick={toggleNav} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>{collapsed ? '»' : '«'}</button>
        <div className="foot">Local-first. Nothing leaves this machine until you say so.</div>
      </nav>
      <div className="stage">
        <header className="topbar">
          <button className="ghost palette-btn" onClick={() => setPalette(true)}>Search or jump to… <kbd>⌘K</kbd></button>
          <button className="ghost bell" onClick={() => navigate('/reminders')} aria-label={`Reminders, ${overdue} overdue`}>🔔{overdue > 0 && <em className="badge">{overdue}</em>}</button>
        </header>
        <main>
          <Suspense fallback={<Skeleton height={120} count={3} />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/welcome" element={<Welcome />} />
            <Route path="/memories" element={<Memories />} />
            <Route path="/music" element={<Music />} />
            <Route path="/focus" element={<Focus />} />
            <Route path="/searches" element={<Searches />} />
            <Route path="/timeline" element={<Timeline />} />
            <Route path="/reflections" element={<Reflections />} />
            <Route path="/reflections/:id" element={<Reflections />} />
            <Route path="/chat" element={<Chat />} />
            <Route path="/reminders" element={<Reminders />} />
            <Route path="/import" element={<ImportCenter />} />
            <Route path="/settings" element={<Settings />} />
          </Routes>
          </Suspense>
        </main>
      </div>
      {palette && <CommandPalette onClose={() => setPalette(false)} />}
    </div>
  );
}

export default function App() {
  return <ToastProvider><Shell /></ToastProvider>;
}
