import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api.js';
import { useAsync, useJob, useRangeFilter } from '../hooks.js';
import { Async, Banner, Card, Delta, EmptyState, FilterChip, PageHeader, ProgressBar, StatCard } from '../components/ui.jsx';
import { YearSelect } from '../components/YearSelect.jsx';
import { CHART, ChartFrame, MONTHS, axisProps, tooltipProps } from '../components/Chart.jsx';
import { Md } from '../components/Md.jsx';

function Narrative({ year }) {
  const job = useJob();
  const [result, setResult] = useState(null);
  const [err, setErr] = useState('');
  const run = async () => {
    setErr(''); setResult(null);
    try { setResult(await job.start(() => api.post('/searches/narrative', { year }))); } catch (e) { setErr(e.message); }
  };
  return (
    <Card title="Trends narrative" action={<button onClick={run} disabled={job.running}>Write narrative</button>}>
      <p className="muted small">Sends topic counts only, never your raw searches, after redaction. Exact queries are included only if you enable it in Settings.</p>
      <ProgressBar job={job.job} />
      <Banner>{err}</Banner>
      {result && (<>
        <Banner kind="info">Redaction on: {result.redaction.emails} emails, {result.redaction.phones} phones, {result.redaction.urls} URLs, {result.redaction.names} names scrubbed. Exact searches {result.redaction.exactSearchesIncluded ? 'were' : 'were not'} included.</Banner>
        {result.stripped > 0 && <Banner kind="warn">{result.stripped} sentence(s) removed because they could not be tied to the stats.</Banner>}
        <Md text={result.contentMd} />
      </>)}
    </Card>
  );
}

export default function Searches() {
  const [year, setYear] = useState(new Date().getFullYear());
  const filter = useRangeFilter();
  const period = filter.range?.label ?? year;
  const state = useAsync(() => api.get(`/searches/stats?${filter.query || `year=${year}`}`), [year, filter.query]);
  return (
    <>
      <PageHeader title="Searches" sub="What you searched for, from your Google Takeout export. Stored locally; never sent unless you ask for a narrative.">{filter.range ? <FilterChip label={filter.range.label} onClear={filter.clear} /> : <YearSelect year={year} onChange={setYear} />}</PageHeader>
      <Async state={state} isEmpty={({ stats }) => !stats.total}
        empty={<EmptyState title={`No searches for ${period}`} action={<Link className="btn primary" to="/import">Import Takeout</Link>}>In Google Takeout choose “My Activity”, format JSON, and select only Search.</EmptyState>}>
        {({ stats: s }) => (<>
          <div className="grid">
            <StatCard label="Searches" value={s.total.toLocaleString()} delta={s.deltaPct} sub={`${s.uniqueQueries.toLocaleString()} different queries`} />
            <StatCard label="After midnight" value={`${s.lateNightShare}%`} sub="00:00–05:00" />
            <StatCard label="Kept asking" value={s.repeated.length} sub="questions asked 3+ times" />
          </div>
          <div className="cols">
            <Card title="Topics"><ChartFrame label="Topics" empty={!s.topics.length} emptyText="No topics detected"><BarChart layout="vertical" data={s.topics}>
              <XAxis type="number" {...axisProps} /><YAxis type="category" dataKey="topic" width={80} {...axisProps} /><Tooltip {...tooltipProps} /><Bar dataKey="count" fill={CHART.primary} radius={[0, 4, 4, 0]} />
            </BarChart></ChartFrame></Card>
            <Card title="Searches per month"><ChartFrame label="Searches per month"><BarChart data={MONTHS.map((m, i) => ({ month: m, count: s.byMonth[i] }))}>
              <CartesianGrid stroke={CHART.grid} vertical={false} /><XAxis dataKey="month" {...axisProps} /><YAxis {...axisProps} /><Tooltip {...tooltipProps} /><Bar dataKey="count" fill={CHART.secondary} radius={[4, 4, 0, 0]} />
            </BarChart></ChartFrame></Card>
          </div>
          <div className="cols">
            <Card title="Top searches"><table><caption className="sr-only">Top searches in {period}</caption><thead><tr><th scope="col">Query</th><th scope="col">Count</th></tr></thead><tbody>{s.topQueries.map((q) => <tr key={q.q}><td>{q.q}</td><td>{q.count}×</td></tr>)}</tbody></table></Card>
            <Card title="Questions you kept asking">{s.repeated.length ? <table><caption className="sr-only">Repeated searches in {period}</caption><thead><tr><th scope="col">Query</th><th scope="col">Count</th></tr></thead><tbody>{s.repeated.map((q) => <tr key={q.q}><td>{q.q}</td><td>{q.count}×</td></tr>)}</tbody></table> : <p className="muted">Nothing searched 3+ times.</p>}</Card>
          </div>
          <Card title="Time of day"><ChartFrame label="Time of day" height={160}><BarChart data={s.byHour.map((count, h) => ({ hour: String(h).padStart(2, '0'), count }))}>
            <XAxis dataKey="hour" {...axisProps} interval={2} /><Tooltip {...tooltipProps} /><Bar dataKey="count" fill={CHART.good} radius={[3, 3, 0, 0]} />
          </BarChart></ChartFrame></Card>
          <Narrative year={year} />
        </>)}
      </Async>
    </>
  );
}
