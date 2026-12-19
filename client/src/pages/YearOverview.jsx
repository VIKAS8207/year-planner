import { useMemo } from 'react';
import { api } from '../api.js';
import { pad2 } from '../lib/dates.js';
import { useAsync } from '../hooks.js';
import { Async, Banner, Card, EmptyState, StatCard } from '../components/ui.jsx';
import { MONTHS } from '../components/Chart.jsx';

const heatLevel = (h) => (h === 0 ? '' : h < 1.5 ? 'l1' : h < 3 ? 'l2' : h < 5 ? 'l3' : 'l4');

function Heatmap({ year, daily }) {
  const weeks = useMemo(() => {
    const cells = Array(new Date(year, 0, 1).getDay()).fill(null);
    for (let d = new Date(year, 0, 1); d.getFullYear() === year; d.setDate(d.getDate() + 1)) {
      const key = `${year}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
      cells.push({ key, ...(daily[key] || { hours: 0, events: 0, entries: 0 }) });
    }
    return Array.from({ length: Math.ceil(cells.length / 7) }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  }, [year, daily]);
  return (
    <>
      <div className="heat" role="img" aria-label={`Calendar heatmap of ${year}: meeting hours per day, with journal days outlined. Totals are in the cards above.`}>
        {weeks.map((week, i) => (
          <div className="col" key={i}>
            {week.map((x, j) => (x
              ? <i key={j} className={`${heatLevel(x.hours)} ${x.entries ? 'o' : ''}`} title={`${x.key}: ${x.hours} h in ${x.events} events, ${x.entries} journal entries`} />
              : <i key={j} style={{ visibility: 'hidden' }} />))}
          </div>
        ))}
      </div>
      <div className="legend">Meeting hours: <i />0 <i className="l1" /><i className="l2" /><i className="l3" /><i className="l4" />5h+ · <i className="ring" /> journal entry written</div>
    </>
  );
}

// The v1 dashboard: journal and calendar numbers for one year, computed locally.
export default function YearOverview({ year }) {
  const state = useAsync(() => api.get(`/stats?year=${year}`), [year]);
  return (
    <Async state={state} isEmpty={({ stats }) => !stats.journal.entries && !stats.calendar.events}
      empty={<EmptyState title={`No journal or calendar data for ${year}`}>Import a calendar or journal files to see your year.</EmptyState>}>
      {({ stats: s }) => {
        const maxEntries = Math.max(1, ...Object.values(s.journal.byMonth));
        return (<>
          {s.blindSpots.length > 0 && <Banner kind="warn"><b>Data coverage:</b> {s.blindSpots.join(' ')}</Banner>}
          <div className="grid">
            <StatCard label="Meeting hours" value={s.calendar.hours} sub={`${s.calendar.hoursPerWeek} h/week`} />
            <StatCard label="Late-evening meetings" value={`${s.calendar.lateEveningShare}%`} sub={`${s.calendar.lateEveningEvents} started after 18:00`} />
            <StatCard label="Journal entries" value={s.journal.entries} sub={`${s.journal.words.toLocaleString()} words`} />
            <StatCard label="Longest streak" value={`${s.journal.longestStreak} d`} sub={`longest gap ${s.journal.longestGapDays} d`} />
            <StatCard label="Mood words" value={`${s.mood.positive} / ${s.mood.negative}`} sub="positive / negative" />
          </div>
          <Card title="Year at a glance"><Heatmap year={year} daily={s.daily} /></Card>
          <div className="cols">
            <Card title="Journal entries by month">
              <div className="mini" role="img" aria-label="Journal entries per month">{MONTHS.map((m, i) => { const v = s.journal.byMonth[`${year}-${pad2(i + 1)}`] || 0; return <div key={m}><span style={{ height: `${(v / maxEntries) * 100}%` }} title={`${v} entries`} />{m}</div>; })}</div>
            </Card>
            <Card title="Mood words by month">
              <div className="mini" role="img" aria-label="Positive minus negative mood words per month">{MONTHS.map((m, i) => { const x = s.mood.byMonth[`${year}-${pad2(i + 1)}`] || { positive: 0, negative: 0 }; const net = x.positive - x.negative; return <div key={m}><span className={net < 0 ? 'neg' : ''} style={{ height: `${Math.min(100, Math.abs(net) * 8)}%` }} title={`+${x.positive} / −${x.negative}`} />{m}</div>; })}</div>
              <p className="muted small">Blue: more positive words than negative that month. Red: the reverse.</p>
            </Card>
          </div>
          <div className="cols">
            <Card title="Top themes">{s.themes.words.map((t) => <span className="tag" key={t.word}>{t.word} · {t.count}</span>)}</Card>
            <Card title="Busiest weeks">
              <table><caption className="sr-only">Busiest weeks in {year}</caption><thead><tr><th scope="col">Week</th><th scope="col">Hours</th></tr></thead><tbody>{s.calendar.busiestWeeks.map((w) => <tr key={w.week}><td>{w.week}</td><td>{w.hours} h</td></tr>)}</tbody></table>
              {s.halves.H1 && <p className="muted small">H1 → H2: {s.halves.H1.hours} h → {s.halves.H2.hours} h; late-evening share {s.halves.H1.lateShare}% → {s.halves.H2.lateShare}%</p>}
            </Card>
          </div>
          {s.intents.length > 0 && (
            <Card title="What you said you wanted">
              <p className="muted small">Intent statements from your journal. Reflections compare them with what your calendar shows.</p>
              {s.intents.slice(0, 5).map((i) => <p key={i.ref}><span className="tag">{i.date}</span>{i.text}</p>)}
            </Card>
          )}
        </>);
      }}
    </Async>
  );
}
