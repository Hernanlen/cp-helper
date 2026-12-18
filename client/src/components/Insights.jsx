import { Chips, Empty } from './ui.jsx';
import { BarList } from './charts/Bars.jsx';
import { TipContent } from './Tooltip.jsx';
import { num, pct } from '../format.js';

/** Lista de temas a repasar con sus motivos y una sugerencia concreta. */
export function WeakTopics({ items, emptyText = 'No hay suficientes datos para detectar temas débiles.' }) {
  if (!items?.length) return <Empty>{emptyText}</Empty>;
  return (
    <ol className="weak-list" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
      {items.map((w, i) => (
        <li key={`${w.judgeName ?? ''}${w.tag}`} className="weak-item">
          <div className="weak-top">
            <span className="weak-name">
              {i + 1}. {w.link ? <a href={w.link} target="_blank" rel="noopener noreferrer">{w.tag}</a> : w.tag}
              {w.canonicalLabel && w.canonicalLabel.toLowerCase() !== w.tag.toLowerCase() && (
                <span className="muted small"> · {w.canonicalLabel}</span>
              )}
            </span>
            {w.judgeName && <span className="rank-badge">{w.judgeName}</span>}
          </div>
          <ul>
            {w.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          {w.hint && <div className="weak-hint">{w.hint}</div>}
        </li>
      ))}
    </ol>
  );
}

export function Recommendations({ items, emptyText = 'Sin sugerencias por ahora.' }) {
  if (!items?.length) return <Empty>{emptyText}</Empty>;
  return (
    <div className="rec-list">
      {items.map((r) => (
        <div key={`${r.judgeName ?? ''}${r.id}`} className="rec">
          <a className="rec-name" href={r.url} target="_blank" rel="noopener noreferrer">
            {r.name}
          </a>
          <div className="rec-meta">
            {r.judgeName && <span>{r.judgeName}</span>}
            {r.difficulty != null && <span className="chip strong">{r.difficulty}</span>}
            <Chips items={r.tags} max={2} />
          </div>
          <div className="small muted">{r.reason}</div>
        </div>
      ))}
    </div>
  );
}

/**
 * "En qué fallas": distribución de envíos no aceptados por veredicto.
 * Devuelve el contenido de la tarjeta y el subtítulo.
 */
export function failureBreakdown(verdicts, verdictLabels) {
  const total = Object.values(verdicts).reduce((s, n) => s + n, 0);
  const failures = Object.entries(verdicts).filter(([v]) => v !== 'AC');
  const failTotal = failures.reduce((s, [, n]) => s + n, 0);
  const items = failures
    .sort((a, b) => b[1] - a[1])
    .map(([v, n]) => ({
      key: v,
      label: verdictLabels[v] ?? v,
      value: n,
      tip: <TipContent value={num(n)} label={verdictLabels[v] ?? v} lines={[`${pct(n / failTotal)} de tus envíos fallidos`, `${pct(n / total)} de todos tus envíos`]} />,
    }));
  return { items, total, failTotal };
}

export function FailureBars({ verdicts, verdictLabels }) {
  const { items } = failureBreakdown(verdicts, verdictLabels);
  if (!items.length) return <Empty>No hay envíos fallidos registrados.</Empty>;
  return <BarList items={items} fill />;
}
