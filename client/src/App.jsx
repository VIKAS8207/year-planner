import { NavLink, Route, Routes } from 'react-router-dom';
import Dashboard from './pages/Dashboard.jsx';
import ImportPage from './pages/Import.jsx';
import Timeline from './pages/Timeline.jsx';
import Reflections from './pages/Reflections.jsx';
import Chat from './pages/Chat.jsx';
import Settings from './pages/Settings.jsx';

const nav = [['/', 'Dashboard'], ['/import', 'Import'], ['/timeline', 'Timeline'], ['/reflections', 'Reflections'], ['/chat', 'Chat'], ['/settings', 'Settings']];

export default function App() {
  return (
    <div className="shell">
      <nav className="nav">
        <div className="brand">Year<b>Reflector</b></div>
        {nav.map(([to, label]) => <NavLink key={to} to={to} end={to === '/'}>{label}</NavLink>)}
        <div className="foot">Local-first. Nothing leaves this machine until you press generate.</div>
      </nav>
      <main>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/import" element={<ImportPage />} />
          <Route path="/timeline" element={<Timeline />} />
          <Route path="/reflections" element={<Reflections />} />
          <Route path="/reflections/:id" element={<Reflections />} />
          <Route path="/chat" element={<Chat />} />
          <Route path="/settings" element={<Settings />} />
        </Routes>
      </main>
    </div>
  );
}
