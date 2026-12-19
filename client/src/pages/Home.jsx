import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, fmtDay, photoUrl, isoDate } from '../api.js';
import { useAsync } from '../hooks.js';
import { Async, Card, Chip, DarkBanner, EmptyState, PageHeader, Skeleton, StatCard } from '../components/ui.jsx';
import { Lightbox } from '../components/Lightbox.jsx';
import { PhotoStrip } from '../components/PhotoGrid.jsx';
import YearOverview from './YearOverview.jsx';
import AskBox from '../ask/AskBox.jsx';
import { EntryIcon, EventIcon } from '../components/icons.js';

const mondayOfThisWeek = () => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); d.setHours(0, 0, 0, 0); return d; };
const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };
const ONBOARDED = 'yr.onboarded';

function TodayStats({ year }) {
  const week = useAsync(() => api.get(`/entries?from=${isoDate(mondayOfThisWeek())}&limit=500`), []);
  const music = useAsync(() => api.get(`/music/stats?year=${year}`), [year]);
  const usage = useAsync(() => api.get(`/usage/stats?year=${year}`), [year]);
  return (
    <div className="grid">
      <StatCard label="Entries this week" value={week.data?.length ?? '–'} />
      <StatCard label={`Hours tracked in ${year}`} value={usage.data?.stats.hours ?? '–'} delta={usage.data?.stats.deltaPct} />
      <StatCard label={`Hours listened in ${year}`} value={music.data?.stats.hours ?? '–'} delta={music.data?.stats.deltaPct} />
      <StatCard label="Top app" value={usage.data?.stats.topApps[0]?.app ?? '–'} sub={usage.data?.stats.topApps[0] && `${usage.data.stats.topApps[0].hours} h this year`} />
    </div>
  );
}

function HealthChips() {
  const health = useAsync(() => api.get('/usage/health'), []);
  const folders = useAsync(() => api.get('/photos/folders'), []);
  const settings = useAsync(() => api.get('/settings'), []);
  const sampler = health.data;
  const sent = (folders.data || []).reduce((n, f) => n + f.sentCount, 0);
  return (
    <div className="chips" aria-label="Data health">
      {sampler && <Chip tone={sampler.status === 'ok' ? 'chip-ok' : sampler.status === 'needs-permission' ? 'chip-bad' : 'chip-off'}>Screen time: {sampler.status}</Chip>}
      {folders.data && <Chip tone={sent ? 'chip-bad' : 'chip-ok'}>{sent} thumbnails sent to Gemini</Chip>}
      {settings.data && <Chip tone={settings.data.redact ? 'chip-ok' : 'chip-bad'}>Redaction {settings.data.redact ? 'on' : 'off'}</Chip>}
    </div>
  );
}

function OnThisDay({ feed }) {
  const [open, setOpen] = useState(null);
  const photos = feed.years.flatMap((y) => y.photos);
  return (
    <Card title="On this day" action={<Link to="/memories">All memories</Link>}>
      {feed.years.length === 0 ? <p className="muted">Nothing recorded on {fmtDay(feed.date)} in earlier years.</p> : feed.years.map((y) => (
        <div className="year-block" key={y.year}>
          <h3>{new Date().getFullYear() - y.year === 1 ? 'One year ago' : `${new Date().getFullYear() - y.year} years ago`} · {y.year}</h3>
          {y.photos.length > 0 && <PhotoStrip photos={y.photos} onOpen={(i) => setOpen(photos.indexOf(y.photos[i]))} />}
          {y.events.map((e) => <p key={e._id} className="muted small"><EventIcon aria-hidden="true" size={14} /> {e.summary}</p>)}
          {y.entries.map((e) => <p key={e._id}><EntryIcon aria-hidden="true" size={14} /> {e.body.slice(0, 160)}{e.body.length > 160 ? '…' : ''}</p>)}
        </div>
      ))}
      {open !== null && <Lightbox photos={photos} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />}
    </Card>
  );
}

function Birthdays({ birthdays }) {
  if (!birthdays.length) return null;
  return (
    <Card title="Upcoming birthdays">
      <div className="rail">
        {birthdays.map((b) => (
          <div className="card" key={b._id}>
            <b>{b.personName}</b>
            <div className="muted small">{b.inDays === 0 ? 'Today' : b.inDays === 1 ? 'Tomorrow' : `In ${b.inDays} days`}</div>
            {b.album.length > 0 && <div className="strip">{b.album.slice(0, 3).map((p) => <img key={p._id} src={photoUrl(p._id)} alt={`Photo from ${b.personName}'s birthday`} height="56" />)}</div>}
            {b.album.length > 0 && <div className="muted small">last year's photos</div>}
          </div>
        ))}
      </div>
    </Card>
  );
}

function OpenReminders() {
  const open = useAsync(() => api.get('/reminders?status=open'), []);
  return (
    <Card title="Reminders" action={<Link to="/reminders">Manage</Link>}>
      <Async state={open} skeleton={<Skeleton height={40} />} isEmpty={(r) => !r.length} empty={<p className="muted">Nothing pending. Press ⌘K and type “remind me to…”.</p>}>
        {(list) => list.slice(0, 5).map((r) => (
          <p key={r._id}>{new Date(r.dueAt) < new Date() && <Chip tone="chip-bad">overdue</Chip>}{r.text} <span className="muted small">{new Date(r.dueAt).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' })}</span></p>
        ))}
      </Async>
    </Card>
  );
}

export default function Home() {
  const year = new Date().getFullYear();
  const navigate = useNavigate();
  const feed = useAsync(() => api.get('/memories/feed'), []);
  const imports = useAsync(() => api.get('/imports'), []);

  // First run: nothing imported yet and the wizard not dismissed -> send them to onboarding.
  useEffect(() => {
    if (imports.data && !imports.data.length && !localStorage.getItem(ONBOARDED)) navigate('/welcome');
  }, [imports.data, navigate]);

  return (
    <>
      <PageHeader title={`${greeting()}`} sub={fmtDay(new Date())}><HealthChips /></PageHeader>
      <AskBox />
      <TodayStats year={year} />
      <div className="cols">
        <div>
          <Async state={feed} skeleton={<Skeleton height={160} />} empty={<EmptyState title="No memories yet" />}>
            {(f) => <><Birthdays birthdays={f.birthdays} /><OnThisDay feed={f} /></>}
          </Async>
        </div>
        <OpenReminders />
      </div>
      <h2>Your {year}</h2>
      <YearOverview year={year} />
      <DarkBanner title="Turn your year into" accent="an honest reflection" sub="Every sentence is footnoted to a real entry, event or stat, or it is removed.">
        <Link className="btn" to="/reflections">Generate a reflection</Link>
      </DarkBanner>
    </>
  );
}
