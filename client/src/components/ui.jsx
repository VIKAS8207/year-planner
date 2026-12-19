import { useEffect } from 'react';

export function Banner({ kind = 'error', children }) {
  return children ? <div className={`banner ${kind}`} role={kind === 'error' ? 'alert' : undefined}>{children}</div> : null;
}

export const Card = ({ title, action, children, className = '' }) => (
  <section className={`card ${className}`}>
    {(title || action) && <div className="card-head"><h3>{title}</h3>{action}</div>}
    {children}
  </section>
);

export function PageHeader({ title, sub, children }) {
  return (
    <header className="page-head">
      <div><h1>{title}</h1>{sub && <p className="sub">{sub}</p>}</div>
      <div className="row">{children}</div>
    </header>
  );
}

export function Delta({ value }) {
  if (value === null || value === undefined) return null;
  return <span className={`delta ${value >= 0 ? 'up' : 'down'}`}>{value >= 0 ? '+' : ''}{value}%</span>;
}

export const StatCard = ({ label, value, sub, delta }) => (
  <div className="stat"><div className="v">{value} <Delta value={delta} /></div><div className="l">{label}</div>{sub && <div className="s">{sub}</div>}</div>
);

export const Chip = ({ children, tone }) => <span className={`tag ${tone || ''}`}>{children}</span>;

export const Skeleton = ({ height = 80, count = 1 }) => (
  <>{Array.from({ length: count }, (_, i) => <div key={i} className="skeleton" style={{ height }} aria-hidden />)}</>
);

export const EmptyState = ({ title, children, action }) => (
  <div className="empty"><h3>{title}</h3>{children && <p>{children}</p>}{action}</div>
);

export const ProgressBar = ({ job }) => (job ? (
  <div><div className="bar"><i style={{ width: `${Math.max(4, (job.done / Math.max(1, job.total)) * 100)}%` }} /></div><p className="muted small">{job.message}</p></div>
) : null);

// Escape closes; the backdrop closes on click. Focus stays inside the browser's dialog handling.
export function Modal({ title, onClose, children, actions }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <h3>{title}</h3>
        {children}
        {actions && <div className="row modal-actions">{actions}</div>}
      </div>
    </div>
  );
}

// Renders the four states every page needs: loading, error, empty, populated.
export function Async({ state, isEmpty = () => false, empty, skeleton = <Skeleton count={3} />, children }) {
  if (state.loading && !state.data) return skeleton;
  if (state.error) return <Banner>{state.error}</Banner>;
  if (state.data === null) return null;
  if (isEmpty(state.data)) return empty ?? <EmptyState title="Nothing here yet" />;
  return children(state.data);
}
