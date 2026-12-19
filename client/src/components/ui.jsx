import { Children, useEffect, useId, useRef, useState } from 'react';
import { useDialogFocus } from '../hooks.js';
import { CloseIcon } from './icons.js';

export function Banner({ kind = 'error', children }) {
  return children ? <div className={`banner ${kind}`} role={kind === 'error' ? 'alert' : undefined}>{children}</div> : null;
}

export const Card = ({ title, action, children, className = '' }) => (
  <section className={`card ${className}`}>
    {(title || action) && <div className="card-head"><h2>{title}</h2>{action}</div>}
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
  <div className="empty"><h2>{title}</h2>{children && <p>{children}</p>}{action}</div>
);

export const ProgressBar = ({ job }) => (job ? (
  <div><div className="bar" role="progressbar" aria-label="Progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((job.done / Math.max(1, job.total)) * 100)}><i style={{ width: `${Math.max(4, (job.done / Math.max(1, job.total)) * 100)}%` }} /></div><p className="muted small">{job.message}</p></div>
) : null);

// Escape closes, Tab stays inside, focus returns to the opener; the backdrop closes on click.
export function Modal({ title, onClose, children, actions }) {
  const ref = useDialogFocus(onClose);
  const titleId = useId();
  return (
    <div className="backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby={titleId} ref={ref} tabIndex={-1}>
        <h2 id={titleId}>{title}</h2>
        {children}
        {actions && <div className="row modal-actions">{actions}</div>}
      </div>
    </div>
  );
}

// Renders the four states every page needs: loading, error, empty, populated.
export function Async({ state, isEmpty = () => false, empty, skeleton = <Skeleton count={3} />, children }) {
  if (state.loading && !state.data) return <div role="status" aria-label="Loading" aria-busy="true">{skeleton}</div>;
  if (state.error) return <Banner>{state.error}</Banner>;
  if (state.data === null) return null;
  if (isEmpty(state.data)) return empty ?? <EmptyState title="Nothing here yet" />;
  return children(state.data);
}

// ---- Payway-style building blocks (see design/DESIGN.md). Pages compose these; they never style anything themselves. ----

// variant: primary (dark pill with orange corner flag, the default) | accent | ghost | danger. size: md | sm
export function Button({ variant = 'primary', size = 'md', className = '', ...props }) {
  const classes = [variant !== 'primary' && variant, size === 'sm' && 'sm', className].filter(Boolean).join(' ');
  return <button type="button" {...props} className={classes || undefined} />;
}

export const Highlight = ({ children }) => <span className="highlight">{children}</span>;
export const AccentWord = ({ children }) => <span className="accent-word">{children}</span>;
export const YesNo = ({ yes, children }) => <span className={yes ? 'pill-yes' : 'pill-no'}>{children ?? (yes ? 'Yes' : 'No')}</span>;

// Icon square + title + one line. `hot` is the emphasised, slightly tilted tile with the orange icon.
export const Tile = ({ icon, title, children, hot }) => (
  <div className={`tile ${hot ? 'hot' : ''}`}><span className="ico-sq" aria-hidden="true">{icon}</span><div><b>{title}</b>{children && <span className="d">{children}</span>}</div></div>
);

// Centred display title with muted sub-copy.
export const Section = ({ title, sub, children }) => (
  <section className="section"><h2>{title}</h2>{sub && <p className="sub">{sub}</p>}{children}</section>
);

// The dark circuit banner: headline, an orange second line, one call to action.
export const DarkBanner = ({ title, accent, sub, children }) => (
  <section className="banner-dark"><h2>{title}{accent && <><br /><AccentWord>{accent}</AccentWord></>}</h2>{sub && <p className="sub">{sub}</p>}{children}</section>
);

// Dark pill segmented control. `items` are strings or { value, label }.
export function Tabs({ label, items, value, onChange }) {
  return (
    <nav className="tabs" aria-label={label}>
      {items.map((it) => { const { value: v, label: l } = typeof it === 'string' ? { value: it, label: it } : it; return <button key={v} aria-pressed={v === value} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>; })}
    </nav>
  );
}

// Shows a filter that came from a link (e.g. "March 2025") and lets the user remove it.
export const FilterChip = ({ label, onClear }) => (
  <span className="filter-chip">
    Filter: {label}
    <button type="button" className="ghost sm" onClick={onClear} aria-label={`Remove filter ${label}`}><CloseIcon aria-hidden="true" size={14} /></button>
  </span>
);

export const Wordmark = () => <div className="wordmark" aria-hidden="true">YearReflector</div>;

// Custom dropdown that replaces the native <select> everywhere (the native menu cannot be styled).
// Drop-in: pass <option> children and an onChange that reads e.target.value. Full keyboard support (listbox pattern).
const optionsOf = (children) => Children.toArray(children).filter((c) => c?.props !== undefined).map((c) => {
  const label = Children.toArray(c.props.children).join('');
  return { value: String(c.props.value ?? label), label };
});

export function Select({ value, onChange, children, disabled, className = '', ...aria }) {
  const options = optionsOf(children);
  const current = Math.max(0, options.findIndex((o) => o.value === String(value)));
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(current);
  const root = useRef(null);
  const list = useRef(null);
  const id = useId();

  const show = () => { if (!disabled) { setActive(current); setOpen(true); } };
  const pick = (i) => { setOpen(false); if (options[i] && options[i].value !== String(value)) onChange({ target: { value: options[i].value } }); root.current?.querySelector('button').focus(); };

  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (!root.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [open]);
  useEffect(() => { if (open) list.current?.children[active]?.scrollIntoView({ block: 'nearest' }); }, [open, active]);

  const onKey = (e) => {
    const last = options.length - 1;
    const move = { ArrowDown: Math.min(active + 1, last), ArrowUp: Math.max(active - 1, 0), Home: 0, End: last }[e.key];
    if (!open && ['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); show(); return; }
    if (!open) return;
    if (move !== undefined) { e.preventDefault(); setActive(move); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(active); }
    else if (e.key === 'Escape') { e.preventDefault(); setOpen(false); }
    else if (e.key === 'Tab') setOpen(false);
  };

  return (
    <div className={`select ${className}`} ref={root}>
      <button type="button" className="select-btn" role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={`${id}-list`} aria-activedescendant={open ? `${id}-${active}` : undefined}
        disabled={disabled} onClick={() => (open ? setOpen(false) : show())} onKeyDown={onKey} {...aria}>
        <span>{options[current]?.label}</span>
      </button>
      {open && (
        <ul className="select-menu" role="listbox" id={`${id}-list`} ref={list} aria-label={aria['aria-label']}>
          {options.map((o, i) => (
            <li key={o.value} id={`${id}-${i}`} role="option" aria-selected={i === current} className={i === active ? 'active' : ''}
              onMouseEnter={() => setActive(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(i)}>{o.label}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
