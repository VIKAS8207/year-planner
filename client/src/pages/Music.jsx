import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, Line, LineChart, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api.js';
import { useAsync, useRangeFilter } from '../hooks.js';
import { Async, Card, Delta, EmptyState, FilterChip, PageHeader, StatCard } from '../components/ui.jsx';
import { YearSelect } from '../components/YearSelect.jsx';
import { CHART, ChartFrame, HourHeatmap, MONTHS, axisProps, tooltipProps } from '../components/Chart.jsx';

export default function Music() {
  const [year, setYear] = useState(new Date().getFullYear());
  const filter = useRangeFilter();
  const period = filter.range?.label ?? year; // what the headline numbers are about
  const state = useAsync(async () => {
    const res = await api.get(`/music/stats?${filter.query || `year=${year}`}`);
    return { s: res.stats, prev: res.prev || { hours: 0, byMonth: Array(12).fill(0) } };
  }, [year, filter.query]);

  return (
    <>
      <PageHeader title="Music" sub="Your Spotify listening history. Imported files only; nothing is sent anywhere.">{filter.range ? <FilterChip label={filter.range.label} onClear={filter.clear} /> : <YearSelect year={year} onChange={setYear} />}</PageHeader>
      <Async state={state} isEmpty={({ s }) => !s.plays}
        empty={<EmptyState title={`No listening data for ${period}`} action={<Link className="btn primary" to="/import">Import a Spotify export</Link>}>Request “Extended streaming history” in Spotify’s privacy settings, then drop the files into Import.</EmptyState>}>
        {({ s, prev }) => (<>
          <Card><div className="hero"><span className="big">{s.hours.toLocaleString()} h</span> <Delta value={s.deltaPct} /><div className="muted">listened in {period} across {s.plays.toLocaleString()} plays</div></div></Card>
          <div className="grid">
            <StatCard label="Unique artists" value={s.uniqueArtists} sub={`${s.uniqueTracks} tracks`} />
            <StatCard label="Skipped" value={`${s.skipRatio}%`} sub="plays under 30 s" />
            <StatCard label="After midnight" value={`${s.lateNightShare}%`} sub="of plays, 00:00–05:00" />
            <StatCard label="Longest binge" value={`${s.longestBingeHours} h`} sub={`best streak ${s.longestStreakDays} days`} />
          </div>
          <div className="cols">
            <Card title="Hours per month">
              <ChartFrame label="Hours per month" empty={!s.hours}><AreaChart data={MONTHS.map((m, i) => ({ month: m, hours: s.byMonth[i] }))}>
                <CartesianGrid stroke={CHART.grid} vertical={false} /><XAxis dataKey="month" {...axisProps} /><YAxis {...axisProps} /><Tooltip {...tooltipProps} />
                <Area type="monotone" dataKey="hours" stroke={CHART.primary} fill={CHART.primary} fillOpacity={0.25} />
              </AreaChart></ChartFrame>
            </Card>
            {!filter.range && <Card title={`${year} vs ${year - 1}`}>
              <ChartFrame label={`${year} vs ${year - 1}`} empty={!prev.hours} emptyText={`No ${year - 1} data to compare`}><LineChart data={MONTHS.map((m, i) => ({ month: m, [year]: s.byMonth[i], [year - 1]: prev.byMonth[i] }))}>
                <CartesianGrid stroke={CHART.grid} vertical={false} /><XAxis dataKey="month" {...axisProps} /><YAxis {...axisProps} /><Tooltip {...tooltipProps} /><Legend />
                <Line type="monotone" dataKey={year} stroke={CHART.primary} dot={false} /><Line type="monotone" dataKey={year - 1} stroke={CHART.secondary} dot={false} strokeDasharray="4 3" />
              </LineChart></ChartFrame>
            </Card>}
          </div>
          <div className="cols">
            <Card title="Top artists (hours)">
              <ChartFrame label="Top artists (hours)" height={300}><BarChart layout="vertical" data={s.topArtists}>
                <XAxis type="number" {...axisProps} /><YAxis type="category" dataKey="artist" width={110} {...axisProps} /><Tooltip {...tooltipProps} /><Bar dataKey="hours" fill={CHART.primary} radius={[0, 4, 4, 0]} />
              </BarChart></ChartFrame>
            </Card>
            <Card title="When you listen"><HourHeatmap matrix={s.byHour} /></Card>
          </div>
          <div className="cols">
            <Card title="Top tracks"><table><caption className="sr-only">Top tracks in {period}</caption><thead><tr><th scope="col">Track</th><th scope="col">Artist</th><th scope="col">Plays</th></tr></thead><tbody>{s.topTracks.map((t) => <tr key={`${t.artist}${t.track}`}><td>{t.track}</td><td>{t.artist}</td><td>{t.plays}</td></tr>)}</tbody></table></Card>
            <Card title="Most skipped"><table><caption className="sr-only">Most skipped tracks in {period}</caption><thead><tr><th scope="col">Track</th><th scope="col">Artist</th><th scope="col">Skips</th></tr></thead><tbody>{s.mostSkipped.map((t) => <tr key={`${t.artist}${t.track}`}><td>{t.track}</td><td>{t.artist}</td><td>{t.skips}</td></tr>)}</tbody></table></Card>
          </div>
        </>)}
      </Async>
    </>
  );
}
