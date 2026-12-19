import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { Banner, Stat } from '../components.jsx';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n) => String(n).padStart(2, '0');

function Heatmap({ year, daily }) {
  const start = new Date(year, 0, 1);
  const lead = start.getDay();
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push(null);
  for (let d = new Date(start); d.getFullYear() === year; d.setDate(d.getDate() + 1)) {
    const key = `${year}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    cells.push({ key, ...(daily[key] || { hours: 0, events: 0, entries: 0 }) });
  }
  const cols = [];
  for (let i = 0; i < cells.length; i += 7) cols.push(cells.slice(i, i + 7));
  const lvl = (h) => (h === 0 ? '' : h < 1.5 ? 'l1' : h < 3 ? 'l2' : h < 5 ? 'l3' : 'l4');
  return (
    <>
      <div className="heat">
        {cols.map((c, i) => (
          <div className="col" key={i}>
            {c.map((x, j) => x
              ? <i key={j} className={`${lvl(x.hours)} ${x.entries ? 'o' : ''}`} title={`${x.key}: ${x.hours} h in ${x.events} events, ${x.entries} journal entries`} />
              : <i key={j} style={{ visibility: 'hidden' }} />)}
          </div>
        ))}
      </div>
      <div className="legend">Meeting hours: <i style={{ background: 'var(--panel2)' }} />0 <i style={{ background: '#17345f' }} /><i style={{ background: '#245aa8' }} /><i style={{ background: '#3b82f6' }} /><i style={{ background: '#9cc3ff' }} />5h+ · <i style={{ boxShadow: 'inset 0 0 0 2px var(--good)' }} /> journal entry written</div>
    </>
  );
}

export default function Dashboard() {
  const [year, setYear] = useState(new Date().getFullYear());
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { setErr(''); api.get(`/stats?year=${year}`).then(setData).catch((e) => setErr(e.message)); }, [year]);
  const s = data?.stats;
  const empty = s && !s.journal.entries && !s.calendar.events;
  const maxE = s ? Math.max(1, ...Object.values(s.journal.byMonth)) : 1;

  return (
    <>
      <div className="row"><h1 className="grow">Your {year}</h1>
        <select value={year} onChange={(e) => setYear(+e.target.value)}>
          {[...new Set([new Date().getFullYear(), year, ...(data?.availableYears || [])])].sort((a, b) => b - a).map((y) => <option key={y}>{y}</option>)}
        </select>
      </div>
      <p className="sub">Numbers computed locally from your data, with no AI involved.</p>
      <Banner>{err}</Banner>
      {empty && <div className="empty"><h3>No data for {year} yet</h3><p>Import a calendar (.ics) or journal files, or load the demo year.</p><Link to="/import"><button>Go to Import</button></Link></div>}
      {s && !empty && (<>
        {s.blindSpots.length > 0 && <Banner kind="warn"><b>Data coverage:</b> {s.blindSpots.join(' ')}</Banner>}
        <div className="grid">
          <Stat label="Meeting hours" value={s.calendar.hours} sub={`${s.calendar.hoursPerWeek} h/week`} />
          <Stat label="Late-evening meetings" value={`${s.calendar.lateEveningShare}%`} sub={`${s.calendar.lateEveningEvents} started after 18:00`} />
          <Stat label="Journal entries" value={s.journal.entries} sub={`${s.journal.words.toLocaleString()} words`} />
          <Stat label="Longest streak" value={`${s.journal.longestStreak} d`} sub={`longest gap ${s.journal.longestGapDays} d`} />
          <Stat label="Mood words" value={`${s.mood.positive} / ${s.mood.negative}`} sub="positive / negative" />
        </div>
        <h2>Year at a glance</h2>
        <div className="card"><Heatmap year={year} daily={s.daily} /></div>
        <div className="cols">
          <div className="card"><h3>Journal entries by month</h3>
            <div className="mini">{MONTHS.map((m, i) => { const v = s.journal.byMonth[`${year}-${pad(i + 1)}`] || 0; return <div key={m}><span style={{ height: `${(v / maxE) * 100}%` }} title={`${v} entries`} />{m}</div>; })}</div></div>
          <div className="card"><h3>Mood words by month</h3>
            <div className="mini">{MONTHS.map((m, i) => { const x = s.mood.byMonth[`${year}-${pad(i + 1)}`] || { positive: 0, negative: 0 }; const net = x.positive - x.negative; return <div key={m}><span className={net < 0 ? 'neg' : ''} style={{ height: `${Math.min(100, Math.abs(net) * 8)}%` }} title={`+${x.positive} / −${x.negative}`} />{m}</div>; })}</div>
            <p className="muted small">Green-blue = more positive words than negative that month, red = the reverse.</p></div>
        </div>
        <div className="cols">
          <div className="card"><h3>Top themes</h3>{s.themes.words.map((t) => <span className="tag" key={t.word}>{t.word} · {t.count}</span>)}</div>
          <div className="card"><h3>Busiest weeks</h3><table><tbody>{s.calendar.busiestWeeks.map((w) => <tr key={w.week}><td>{w.week}</td><td>{w.hours} h</td></tr>)}</tbody></table>
            {s.halves.H1 && <p className="muted small">H1 → H2: {s.halves.H1.hours} h → {s.halves.H2.hours} h; late-evening share {s.halves.H1.lateShare}% → {s.halves.H2.lateShare}%</p>}</div>
        </div>
        {s.intents.length > 0 && <div className="card"><h3>What you said you wanted</h3><p className="muted small">Intent statements found in your journal, which reflections compare against what your calendar shows.</p>
          {s.intents.slice(0, 5).map((i) => <p key={i.ref}><span className="tag">{i.date}</span>{i.text}</p>)}</div>}
        <Link to="/reflections"><button>Generate a reflection</button></Link>
      </>)}
    </>
  );
}
