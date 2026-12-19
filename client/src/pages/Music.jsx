import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, Line, LineChart, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api.js';
import { useAsync } from '../hooks.js';
import { Async, Card, Delta, EmptyState, PageHeader, StatCard } from '../components/ui.jsx';
import { YearSelect } from '../components/YearSelect.jsx';
import { CHART, ChartFrame, HourHeatmap, MONTHS, axisProps, tooltipProps } from '../components/Chart.jsx';

export default function Music() {
  const [year, setYear] = useState(new Date().getFullYear());
  const state = useAsync(async () => {
    const [cur, prev] = await Promise.all([api.get(`/music/stats?year=${year}`), api.get(`/music/stats?year=${year - 1}`)]);
    return { s: cur.stats, prev: prev.stats };
  }, [year]);

  return (
    <>
      <PageHeader title="Music" sub="Your Spotify listening history. Imported files only; nothing is sent anywhere."><YearSelect year={year} onChange={setYear} /></PageHeader>
      <Async state={state} isEmpty={({ s }) => !s.plays}
        empty={<EmptyState title={`No listening data for ${year}`} action={<Link to="/import"><button>Import a Spotify export</button></Link>}>Request “Extended streaming history” in Spotify’s privacy settings, then drop the files into Import.</EmptyState>}>
        {({ s, prev }) => (<>
          <Card><div className="hero"><span className="big">{s.hours.toLocaleString()} h</span> <Delta value={s.deltaPct} /><div className="muted">listened in {year} across {s.plays.toLocaleString()} plays</div></div></Card>
          <div className="grid">
            <StatCard label="Unique artists" value={s.uniqueArtists} sub={`${s.uniqueTracks} tracks`} />
            <StatCard label="Skipped" value={`${s.skipRatio}%`} sub="plays under 30 s" />
            <StatCard label="After midnight" value={`${s.lateNightShare}%`} sub="of plays, 00:00–05:00" />
            <StatCard label="Longest binge" value={`${s.longestBingeHours} h`} sub={`best streak ${s.longestStreakDays} days`} />
          </div>
          <div className="cols">
            <Card title="Hours per month">
              <ChartFrame empty={!s.hours}><AreaChart data={MONTHS.map((m, i) => ({ month: m, hours: s.byMonth[i] }))}>
                <CartesianGrid stroke={CHART.grid} vertical={false} /><XAxis dataKey="month" {...axisProps} /><YAxis {...axisProps} /><Tooltip {...tooltipProps} />
                <Area type="monotone" dataKey="hours" stroke={CHART.primary} fill={CHART.primary} fillOpacity={0.25} />
              </AreaChart></ChartFrame>
            </Card>
            <Card title={`${year} vs ${year - 1}`}>
              <ChartFrame empty={!prev.hours} emptyText={`No ${year - 1} data to compare`}><LineChart data={MONTHS.map((m, i) => ({ month: m, [year]: s.byMonth[i], [year - 1]: prev.byMonth[i] }))}>
                <CartesianGrid stroke={CHART.grid} vertical={false} /><XAxis dataKey="month" {...axisProps} /><YAxis {...axisProps} /><Tooltip {...tooltipProps} /><Legend />
                <Line type="monotone" dataKey={year} stroke={CHART.primary} dot={false} /><Line type="monotone" dataKey={year - 1} stroke={CHART.secondary} dot={false} strokeDasharray="4 3" />
              </LineChart></ChartFrame>
            </Card>
          </div>
          <div className="cols">
            <Card title="Top artists (hours)">
              <ChartFrame height={300}><BarChart layout="vertical" data={s.topArtists}>
                <XAxis type="number" {...axisProps} /><YAxis type="category" dataKey="artist" width={110} {...axisProps} /><Tooltip {...tooltipProps} /><Bar dataKey="hours" fill={CHART.primary} radius={[0, 4, 4, 0]} />
              </BarChart></ChartFrame>
            </Card>
            <Card title="When you listen"><HourHeatmap matrix={s.byHour} /></Card>
          </div>
          <div className="cols">
            <Card title="Top tracks"><table><thead><tr><th>Track</th><th>Artist</th><th>Plays</th></tr></thead><tbody>{s.topTracks.map((t) => <tr key={`${t.artist}${t.track}`}><td>{t.track}</td><td>{t.artist}</td><td>{t.plays}</td></tr>)}</tbody></table></Card>
            <Card title="Most skipped"><table><thead><tr><th>Track</th><th>Artist</th><th>Skips</th></tr></thead><tbody>{s.mostSkipped.map((t) => <tr key={`${t.artist}${t.track}`}><td>{t.track}</td><td>{t.artist}</td><td>{t.skips}</td></tr>)}</tbody></table></Card>
          </div>
        </>)}
      </Async>
    </>
  );
}
