import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { NAV } from './nav.js';
import { ToastProvider } from './components/toast.jsx';
import { Skeleton, Wordmark } from './components/ui.jsx';
import CommandPalette from './components/CommandPalette.jsx';
import { useReminderNotifier } from './useReminderNotifier.js';
import Home from './pages/Home.jsx';
import Login from './pages/Login.jsx';
import { AuthProvider, useAuth } from './auth.jsx';
import { BellIcon } from './components/icons.js';

// Load secondary routes (and chart pages pulling in recharts) on demand to keep first paint small.
const Memories = lazy(() => import('./pages/Memories.jsx'));
const Timeline = lazy(() => import('./pages/Timeline.jsx'));
const Reflections = lazy(() => import('./pages/Reflections.jsx'));
const Chat = lazy(() => import('./pages/Chat.jsx'));
const Reminders = lazy(() => import('./pages/Reminders.jsx'));
const ImportCenter = lazy(() => import('./pages/ImportCenter.jsx'));
const Settings = lazy(() => import('./pages/Settings.jsx'));
const Welcome = lazy(() => import('./pages/Welcome.jsx'));
const Music = lazy(() => import('./pages/Music.jsx'));
const Focus = lazy(() => import('./pages/Focus.jsx'));
const Searches = lazy(() => import('./pages/Searches.jsx'));

function Shell() {
  const [palette, setPalette] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('yr.nav') === 'collapsed');
  const overdue = useReminderNotifier();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const main = useRef();

  // On every page change: update the tab title and move focus to the content so screen readers announce the new page.
  useEffect(() => {
    const page = NAV.find((n) => (n.to === '/' ? pathname === '/' : pathname.startsWith(n.to)));
    document.title = `${page?.label ?? 'Welcome'} · YearReflector`;
    main.current?.focus({ preventScroll: true });
  }, [pathname]);

  useEffect(() => {
    const onKey = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette((p) => !p); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const toggleNav = () => setCollapsed((c) => { localStorage.setItem('yr.nav', c ? 'open' : 'collapsed'); return !c; });

  return (
    <div className={`shell ${collapsed ? 'collapsed' : ''}`}>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); main.current?.focus(); }}>Skip to content</a>
      <nav className="nav" aria-label="Main">
        <div className="brand">{collapsed ? 'Y' : <>Year<b>Reflector</b></>}</div>
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === '/'} title={n.label} aria-label={n.label}>
            <span className="ico" aria-hidden="true"><n.icon size={20} /></span><span className="lbl">{n.label}</span>
            {n.to === '/reminders' && overdue > 0 && <em className="badge" aria-label={`${overdue} overdue`}>{overdue}</em>}
          </NavLink>
        ))}
        <button className="ghost collapse" onClick={toggleNav} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed}>{collapsed ? '»' : '«'}</button>
        <div className="foot">Local-first. Nothing leaves this machine until you say so.</div>
      </nav>
      <div className="stage">
        <header className="topbar">
          <button className="ghost palette-btn" aria-keyshortcuts="Control+K Meta+K" onClick={() => setPalette(true)}>Search or jump to… <kbd>⌘K</kbd></button>
          <div className="row"><span className="muted small" title="Signed in (demo)">{user.email}</span><button className="ghost sm" onClick={logout}>Sign out</button>
          <button className="ghost bell" onClick={() => navigate('/reminders')} aria-label={overdue > 0 ? `Reminders, ${overdue} overdue` : 'Reminders'}><BellIcon aria-hidden="true" size={18} />{overdue > 0 && <em className="badge">{overdue}</em>}</button></div>
        </header>
        <main id="main" ref={main} tabIndex={-1}>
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
        <Wordmark />
      </div>
      {palette && <CommandPalette onClose={() => setPalette(false)} />}
    </div>
  );
}

// The app (and its background polling) only mounts once someone has signed in.
function Gate() {
  const { user } = useAuth();
  return user ? <Shell /> : <Login />;
}

export default function App() {
  return <AuthProvider><ToastProvider><Gate /></ToastProvider></AuthProvider>;
}
