import { useElementSize } from '../../hooks.js';
import { useTipHandlers, useTooltip, TipContent } from '../Tooltip.jsx';
import { num, pct } from '../../format.js';
import { niceStep } from './RatingChart.jsx';

/**
 * Barras horizontales de una sola serie: etiqueta, barra y valor en la punta.
 * items: [{ key?, label, value, tip?, onClick? }]
 */
export function BarList({ items, format = num, limit, fill = false }) {
  const tipProps = useTipHandlers();
  const shown = limit ? items.slice(0, limit) : items;
  const max = Math.max(1, ...shown.map((i) => i.value));
  return (
    <div className={`barlist ${fill ? 'fill' : ''}`}>
      {shown.map((it) => (
        <div
          key={it.key ?? it.label}
          className="bar-row"
          tabIndex={0}
          role={it.onClick ? 'button' : undefined}
          onClick={it.onClick}
          style={it.onClick ? { cursor: 'pointer' } : undefined}
          {...tipProps(it.tip ?? <TipContent value={format(it.value)} label={it.label} />)}
        >
          <div className="bar-label">{it.label}</div>
          <div className="bar-track">
            <div className="bar-fill" style={{ width: `calc((100% - 64px) * ${it.value / max})`, minWidth: it.value > 0 ? 2 : 0 }} />
            <span className="bar-value">{format(it.value)}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Avance resuelto / total por fila (insignias de HackerRank, secciones de CSES, dificultad en LeetCode). */
export function MeterList({ items }) {
  const tipProps = useTipHandlers();
  return (
    <div className="barlist">
      {items.map((it) => {
        const ratio = it.total ? it.value / it.total : 0;
        return (
          <div
            key={it.label}
            className="bar-row"
            tabIndex={0}
            {...tipProps(<TipContent value={`${num(it.value)} de ${num(it.total)}`} label={it.label} lines={[`${pct(ratio)} completado`]} />)}
          >
            <div className="bar-label">{it.label}</div>
            <div className="bar-track">
              <div className="meter" style={{ flex: 1 }}>
                <div style={{ width: `${Math.min(100, ratio * 100)}%` }} />
              </div>
              <span className="bar-value" style={{ minWidth: 96, textAlign: 'right' }}>
                {num(it.value)}/{num(it.total)} <span className="muted">{pct(ratio)}</span>
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function roundedTop(x, y, w, h, r) {
  const rr = Math.min(r, h, w / 2);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

/** Columnas verticales (p. ej. resueltos por dificultad). items: [{ label, value }] */
export function Columns({ items, unit = 'resueltos', xLabel }) {
  const [ref, size] = useElementSize();
  const tip = useTooltip();
  const width = size.width;
  const height = Math.max(210, size.height);
  const m = { l: 38, r: 8, t: 18, b: 28 };
  const w = Math.max(width, 260);
  const iw = w - m.l - m.r;
  const ih = height - m.t - m.b;
  const maxValue = Math.max(1, ...items.map((i) => i.value));
  const step = niceStep(maxValue / 3);
  const top = Math.ceil(maxValue / step) * step;
  const band = iw / items.length;
  const barW = Math.min(24, Math.max(3, band - 2));
  const y = (v) => m.t + ih - (v / top) * ih;
  const labelEvery = Math.ceil(items.length / Math.max(1, Math.floor(iw / 38)));
  const maxIndex = items.findIndex((i) => i.value === maxValue);
  const ticks = [];
  for (let v = 0; v <= top + 1e-9; v += step) ticks.push(v);

  return (
    <div className="chart chart-fill" ref={ref}>
      {width > 0 && (
        <svg width={w} height={height} role="img" aria-label={`${unit} por ${xLabel ?? 'categoría'}`}>
          {ticks.map((v) => (
            <g key={v}>
              <line className={v === 0 ? 'baseline' : 'gridline'} x1={m.l} x2={m.l + iw} y1={y(v)} y2={y(v)} />
              <text className="tick-label" x={m.l - 6} y={y(v) + 4} textAnchor="end">
                {num(v)}
              </text>
            </g>
          ))}
          {items.map((it, i) => {
            const cx = m.l + band * i + band / 2;
            const h = ih - (y(it.value) - m.t);
            return (
              <g
                key={it.label}
                className="col-group"
                tabIndex={0}
                onPointerMove={(e) => tip.show(e, <TipContent value={`${num(it.value)} ${unit}`} label={`${xLabel ? `${xLabel} ` : ''}${it.label}`} />)}
                onPointerLeave={tip.hide}
                onFocus={(e) => tip.show(e, <TipContent value={`${num(it.value)} ${unit}`} label={`${xLabel ? `${xLabel} ` : ''}${it.label}`} />)}
                onBlur={tip.hide}
              >
                <rect className="col-hit" x={m.l + band * i} y={m.t} width={band} height={ih} />
                {it.value > 0 && <path className="col" d={roundedTop(cx - barW / 2, y(it.value), barW, h, 4)} />}
                {i === maxIndex && (
                  <text className="cap-label" x={cx} y={y(it.value) - 5} textAnchor="middle">
                    {num(it.value)}
                  </text>
                )}
                {i % labelEvery === 0 && (
                  <text className="tick-label" x={cx} y={height - 10} textAnchor="middle">
                    {it.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}

export function SimpleTable({ columns, rows }) {
  return (
    <div className="table-wrap" style={{ maxHeight: 320, overflowY: 'auto' }}>
      <table className="data">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} className={c.num ? 'num' : undefined}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {columns.map((c) => (
                <td key={c.key} className={c.num ? 'num' : undefined}>
                  {c.render ? c.render(r) : r[c.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
