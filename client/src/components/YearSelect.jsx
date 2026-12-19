import { Select } from './ui.jsx';
const YEARS_BACK = 6;

export function YearSelect({ year, onChange }) {
  const now = new Date().getFullYear();
  return (
    <Select value={year} onChange={(e) => onChange(+e.target.value)} aria-label="Year">
      {Array.from({ length: YEARS_BACK }, (_, i) => now - i).map((y) => <option key={y}>{y}</option>)}
    </Select>
  );
}
