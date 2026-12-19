import { useEffect, useState } from 'react';
import { api } from '../../api.js';
import { useAsync, useRangeFilter } from '../../hooks.js';
import { Banner, EmptyState, FilterChip, Select, Skeleton } from '../../components/ui.jsx';
import { Lightbox } from '../../components/Lightbox.jsx';
import { PhotoGrid } from '../../components/PhotoGrid.jsx';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default function Gallery({ version }) {
  const [filter, setFilter] = useState({ year: '', month: '', person: '' });
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [open, setOpen] = useState(null);
  const people = useAsync(() => api.get('/people'), [version]);
  const range = useRangeFilter();

  const query = (p) => new URLSearchParams({ ...Object.fromEntries(Object.entries(filter).filter(([, v]) => v)), ...(range.range && { from: range.range.from, to: range.range.to }), page: p });
  const load = async (p, replace) => {
    setLoading(true); setErr('');
    try {
      const r = await api.get(`/photos?${query(p)}`);
      setItems((cur) => (replace ? r.items : [...cur, ...r.items])); setTotal(r.total); setPage(p);
    } catch (e) { setErr(e.message); } finally { setLoading(false); }
  };
  useEffect(() => { load(1, true); }, [filter, version, range.query]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (e) => setFilter({ ...filter, [k]: e.target.value, ...(k === 'year' && !e.target.value ? { month: '' } : {}) });
  const now = new Date().getFullYear();

  return (
    <>
      <div className="row" style={{ marginBottom: 12 }}>
        <Select value={filter.year} onChange={set('year')} aria-label="Year"><option value="">All years</option>{Array.from({ length: 12 }, (_, i) => now - i).map((y) => <option key={y}>{y}</option>)}</Select>
        <Select value={filter.month} onChange={set('month')} disabled={!filter.year} aria-label="Month"><option value="">All months</option>{MONTH_NAMES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</Select>
        <Select value={filter.person} onChange={set('person')} aria-label="Person"><option value="">Everyone</option>{(people.data || []).filter((p) => !p.provisional).map((p) => <option key={p._id} value={p._id}>{p.name} ({p.photos})</option>)}</Select>
        {range.range && <FilterChip label={range.range.label} onClear={range.clear} />}
        <span className="muted small">{total.toLocaleString()} photos</span>
      </div>
      <Banner>{err}</Banner>
      {loading && !items.length && <Skeleton height={150} count={2} />}
      {!loading && !items.length && !err && <EmptyState title="No photos match">Connect a folder under “Folders”, or loosen the filters.</EmptyState>}
      <PhotoGrid photos={items} onOpen={setOpen} />
      {items.length < total && <p><button className="ghost" disabled={loading} onClick={() => load(page + 1, false)}>Load more</button></p>}
      {open !== null && <Lightbox photos={items} index={open} onIndex={setOpen} onClose={() => setOpen(null)} onChanged={people.reload} />}
    </>
  );
}
