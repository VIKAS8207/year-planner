import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api.js';
import { useAsync, useRangeFilter } from '../hooks.js';
import { Async, Banner, Card, Chip, Delta, EmptyState, FilterChip, PageHeader, Select, StatCard } from '../components/ui.jsx';
import { YearSelect } from '../components/YearSelect.jsx';
import { CHART, ChartFrame, HourHeatmap, MONTHS, axisProps, tooltipProps } from '../components/Chart.jsx';
import { useToast } from '../components/toast.jsx';

const CATEGORIES = ['Dev', 'Writing', 'Comms', 'Social', 'Browsing', 'Video', 'Other'];

function SamplerCard({ health, onChange }) {
  const toast = useToast();
  const toggle = async (enabled) => {
    try { await api.put('/settings', { samplerEnabled: enabled }); onChange(); } catch (e) { toast(e.message, 'error'); }
  };
  const tone = { ok: 'chip-ok', 'needs-permission': 'chip-bad', error: 'chip-bad' }[health.status] || 'chip-off';
  return (
    <Card title="Screen-time sampler" action={<Chip tone={tone}>{health.status}</Chip>}>
      <p className="muted small">Every 15 seconds the app notes which application is in front, while this app is running. Nothing leaves your machine. Time while the laptop sleeps or this app is closed is not counted.</p>
      {!health.supported && <Banner kind="warn">Screen-time tracking needs macOS.</Banner>}
      {health.status === 'needs-permission' && (
        <Banner>macOS blocked access. Allow your terminal (or this app) under System Settings → Privacy &amp; Security → Automation → System Events. <a href={health.fixUrl}>Open System Settings</a></Banner>
      )}
      {health.status === 'error' && <Banner>{health.error}</Banner>}
      {health.supported && (health.enabled
        ? <button className="ghost" onClick={() => toggle(false)}>Stop tracking</button>
        : <button onClick={() => toggle(true)}>Start tracking</button>)}
    </Card>
  );
}

function CategoryEditor({ apps, overrides, onSaved }) {
  const toast = useToast();
  const set = async (app, category) => {
    try { await api.post('/usage/categories', { map: { ...overrides, [app.toLowerCase()]: category } }); onSaved(); } catch (e) { toast(e.message, 'error'); }
  };
  return (
    <Card title="App categories">
      <p className="muted small">Deep work is Dev + Writing; Comms and Social count against it.</p>
      <table><caption className="sr-only">App categories</caption><thead><tr><th scope="col">App</th><th scope="col">Hours</th><th scope="col">Category</th></tr></thead><tbody>{apps.map((a) => (
        <tr key={a.app}><td>{a.app}</td><td>{a.hours} h</td><td><Select value={a.category} onChange={(e) => set(a.app, e.target.value)} aria-label={`Category for ${a.app}`}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</Select></td></tr>
      ))}</tbody></table>
    </Card>
  );
}

export default function Focus() {
  const [year, setYear] = useState(new Date().getFullYear());
  const health = useAsync(() => api.get('/usage/health'), []);
  const filter = useRangeFilter();
  const period = filter.range?.label ?? year;
  const stats = useAsync(() => api.get(`/usage/stats?${filter.query || `year=${year}`}`), [year, filter.query]);
  const settings = useAsync(() => api.get('/settings'), []);
  const refresh = () => { health.reload(); stats.reload(); settings.reload(); };

  return (
    <>
      <PageHeader title="Focus" sub="Where your screen time went, tracked locally.">{filter.range ? <FilterChip label={filter.range.label} onClear={filter.clear} /> : <YearSelect year={year} onChange={setYear} />}</PageHeader>
      {health.data && <SamplerCard health={health.data} onChange={refresh} />}
      <Async state={stats} isEmpty={({ stats: s }) => !s.hours}
        empty={<EmptyState title={`No screen-time data for ${period}`}>Start tracking above. Data builds up while this app runs.</EmptyState>}>
        {({ stats: s }) => (<>
          {s.coveragePct < 80 && <Banner kind="warn">Sampler coverage is {s.coveragePct}% of days ({s.trackedDays} tracked). Hours are a lower bound.</Banner>}
          <div className="grid">
            <StatCard label="Hours tracked" value={s.hours} delta={s.deltaPct} />
            <StatCard label="Days covered" value={`${s.coveragePct}%`} sub={`${s.trackedDays} days`} />
            <StatCard label="Deep-work share" value={s.deepWorkRatio === null ? '–' : `${s.deepWorkRatio}%`} sub="Dev + Writing vs Comms + Social" />
          </div>
          <div className="cols">
            <Card title="Hours per app"><ChartFrame label="Hours per app" height={300}><BarChart layout="vertical" data={s.topApps}>
              <XAxis type="number" {...axisProps} /><YAxis type="category" dataKey="app" width={110} {...axisProps} /><Tooltip {...tooltipProps} /><Bar dataKey="hours" fill={CHART.primary} radius={[0, 4, 4, 0]} />
            </BarChart></ChartFrame></Card>
            <Card title="Hours by category"><ChartFrame label="Hours by category" height={300}><BarChart data={s.byCategory}>
              <CartesianGrid stroke={CHART.grid} vertical={false} /><XAxis dataKey="category" {...axisProps} /><YAxis {...axisProps} /><Tooltip {...tooltipProps} /><Bar dataKey="hours" fill={CHART.secondary} radius={[4, 4, 0, 0]} />
            </BarChart></ChartFrame></Card>
          </div>
          <div className="cols">
            <Card title="Time of day"><HourHeatmap matrix={s.heat} /></Card>
            <Card title="Deep-work share by month"><ChartFrame label="Deep-work share by month" empty={s.deepWorkByMonth.every((v) => v === null)}><LineChart data={MONTHS.map((m, i) => ({ month: m, share: s.deepWorkByMonth[i] }))}>
              <CartesianGrid stroke={CHART.grid} vertical={false} /><XAxis dataKey="month" {...axisProps} /><YAxis domain={[0, 100]} {...axisProps} /><Tooltip {...tooltipProps} /><Line type="monotone" dataKey="share" stroke={CHART.good} connectNulls />
            </LineChart></ChartFrame></Card>
          </div>
          {settings.data && <CategoryEditor apps={s.topApps} overrides={settings.data.usageCategories} onSaved={refresh} />}
          {s.deltaPct !== null && <p className="muted"><Delta value={s.deltaPct} /> vs {year - 1}</p>}
        </>)}
      </Async>
    </>
  );
}
