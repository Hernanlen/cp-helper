import { useState } from 'react';

export function Card({ title, subtitle, actions, children, table, refreshing, className = '' }) {
  const [showTable, setShowTable] = useState(false);
  return (
    <section className={`card ${refreshing ? 'refreshing' : ''} ${className}`}>
      {(title || actions || table) && (
        <div className="card-head">
          <div>
            {title && <h2 className="card-title">{title}</h2>}
            {subtitle && <div className="card-sub">{subtitle}</div>}
          </div>
          <div className="row">
            {actions}
            {table && (
              <button type="button" className="btn small ghost" onClick={() => setShowTable((v) => !v)} aria-pressed={showTable}>
                {showTable ? 'Ver gráfico' : 'Ver tabla'}
              </button>
            )}
          </div>
        </div>
      )}
      <div className="card-body">{showTable && table ? table() : children}</div>
    </section>
  );
}

export function StatTile({ label, value, sub }) {
  return (
    <div className="tile">
      <div className="tile-label">{label}</div>
      <div className="tile-value">{value}</div>
      {sub && <div className="tile-sub">{sub}</div>}
    </div>
  );
}

export function Notice({ items, kind = 'info' }) {
  const list = (Array.isArray(items) ? items : [items]).filter(Boolean);
  if (!list.length) return null;
  return (
    <div className={`notice ${kind}`} role={kind === 'error' ? 'alert' : 'note'}>
      <span className="notice-icon" aria-hidden="true">{kind === 'error' ? '!' : 'i'}</span>
      {list.length === 1 ? <div>{list[0]}</div> : (
        <ul>
          {list.map((t, i) => (
            <li key={i}>{t}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Empty({ children }) {
  return <div className="empty">{children}</div>;
}

export function Chips({ items, max = 3, strong = [] }) {
  if (!items?.length) return null;
  const shown = items.slice(0, max);
  return (
    <>
      {shown.map((t) => (
        <span key={t} className={`chip ${strong.includes(t) ? 'strong' : ''}`}>
          {t}
        </span>
      ))}
      {items.length > max && <span className="chip" title={items.slice(max).join(', ')}>+{items.length - max}</span>}
    </>
  );
}

export function ExternalLink({ href, children, className }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
    </a>
  );
}
