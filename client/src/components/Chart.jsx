import { ResponsiveContainer } from 'recharts';
import { EmptyState } from './ui.jsx';

// One palette and one set of axis/tooltip props, so every chart looks the same.
export const CHART = {
  // Mirrors design/tokens.css (recharts needs literal colours): --blue, --orange, --green, --line, --muted.
  primary: '#2f6bff', secondary: '#ff6a13', good: '#1fae1f', warn: '#c2410c', grid: '#e3e3e3', text: '#5f5f63',
};
export const axisProps = { stroke: CHART.text, tickLine: false, axisLine: false, fontSize: 12 };
export const tooltipProps = {
  contentStyle: { background: '#ffffff', border: '1px solid #e3e3e3', borderRadius: 12, color: '#1c1c1e', boxShadow: '0 10px 30px rgba(0,0,0,.12)' },
  cursor: { fill: 'rgba(255,106,19,0.08)' },
};
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const byMonthSeries = (values, key = 'hours') => values.map((v, i) => ({ month: MONTHS[i], [key]: v }));

export function ChartFrame({ height = 220, label = 'Chart', empty = false, emptyText = 'No data for this period', children }) {
  if (empty) return <EmptyState title={emptyText} />;
  return <div style={{ height }} role="img" aria-label={`${label}. Values are listed in the tables on this page where available.`}><ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer></div>;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const level = (v, max) => (v <= 0 ? 0 : Math.min(4, Math.ceil((v / max) * 4)));

// 7 x 24 grid (weekday x hour). Cell shade scales to the busiest cell.
export function HourHeatmap({ matrix, unit = 'h' }) {
  const max = Math.max(0.001, ...matrix.flat());
  return (
    <div className="hh" role="img" aria-label="Activity by weekday and hour">
      {matrix.map((row, d) => (
        <div className="hh-row" key={d}>
          <span className="hh-label">{WEEKDAYS[d]}</span>
          {row.map((v, h) => <i key={h} className={`l${level(v, max)}`} title={`${WEEKDAYS[d]} ${String(h).padStart(2, '0')}:00, ${v} ${unit}`} />)}
        </div>
      ))}
      <div className="hh-row"><span className="hh-label" />{Array.from({ length: 24 }, (_, h) => <b key={h}>{h % 6 === 0 ? h : ''}</b>)}</div>
    </div>
  );
}
