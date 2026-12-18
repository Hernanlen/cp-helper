import { useMemo, useState } from 'react';
import { useElementSize } from '../../hooks.js';
import { useTooltip, TipContent } from '../Tooltip.jsx';
import { dayLabel, num, plural } from '../../format.js';

const GAP = 3;
const LEFT = 26;
const TOP = 18;
const DAY_MS = 864e5;

const keyOf = (d) => d.toISOString().slice(0, 10);

function buildRange(range) {
  const today = new Date();
  const end = range === 'last'
    ? new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()))
    : new Date(Date.UTC(Number(range), 11, 31));
  const start = range === 'last' ? new Date(end - 364 * DAY_MS) : new Date(Date.UTC(Number(range), 0, 1));
  // Las columnas empiezan en lunes.
  const offset = (start.getUTCDay() + 6) % 7;
  const gridStart = new Date(start - offset * DAY_MS);
  return { start, end, gridStart };
}

function streaks(activity, start, end) {
  let best = 0;
  let run = 0;
  for (let d = new Date(start); d <= end; d = new Date(+d + DAY_MS)) {
    run = activity[keyOf(d)] ? run + 1 : 0;
    best = Math.max(best, run);
  }
  let current = 0;
  for (let d = new Date(end); d >= start && activity[keyOf(d)]; d = new Date(d - DAY_MS)) current++;
  return { best, current };
}

/** Calendario de actividad (estilo "contribuciones"): una celda por día, color por cantidad. */
export function Heatmap({ activity, unit = ['envío', 'envíos'] }) {
  const tip = useTooltip();
  const [ref, size] = useElementSize();
  const years = useMemo(
    () => [...new Set(Object.keys(activity).map((k) => k.slice(0, 4)))].sort().reverse(),
    [activity],
  );
  const [range, setRange] = useState('last');
  const { start, end, gridStart } = buildRange(range);

  const days = [];
  for (let d = new Date(gridStart); d <= end; d = new Date(+d + DAY_MS)) days.push(d);
  const inRange = days.filter((d) => d >= start);
  const counts = inRange.map((d) => activity[keyOf(d)] ?? 0);
  const nonZero = counts.filter(Boolean).sort((a, b) => a - b);
  const q = (p) => nonZero[Math.min(nonZero.length - 1, Math.floor(p * nonZero.length))] ?? 1;
  const thresholds = [q(0.25), q(0.5), q(0.75)];
  const level = (n) => (n === 0 ? 0 : n <= thresholds[0] ? 1 : n <= thresholds[1] ? 2 : n <= thresholds[2] ? 3 : 4);

  const weeks = Math.ceil(days.length / 7);
  // Las columnas se estiran hasta llenar todo el ancho de la tarjeta; el alto de cada celda
  // se limita (9–18 px) para que el calendario no se vuelva gigante. El texto no se escala.
  const STEP_X = Math.max(12, (size.width - LEFT) / weeks);
  const CELL_W = STEP_X - GAP;
  const CELL = Math.max(9, Math.min(18, CELL_W));
  const STEP = CELL + GAP;
  const width = LEFT + weeks * STEP_X;
  const height = TOP + 7 * STEP;
  const months = [];
  days.forEach((d, i) => {
    if (d.getUTCDate() === 1 && d >= start) {
      months.push({ x: LEFT + Math.floor(i / 7) * STEP_X, label: d.toLocaleDateString('es', { month: 'short', timeZone: 'UTC' }) });
    }
  });

  const total = counts.reduce((s, n) => s + n, 0);
  const activeDays = nonZero.length;
  const { best, current } = streaks(activity, start, end);

  return (
    <div>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
        <select className="select small" value={range} onChange={(e) => setRange(e.target.value)} aria-label="Periodo">
          <option value="last">Últimos 12 meses</option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
        <div className="heat-legend" aria-hidden="true">
          Menos
          {[0, 1, 2, 3, 4].map((l) => (
            <i key={l} style={{ background: `var(--heat-${l})` }} />
          ))}
          Más
        </div>
      </div>
      <div className="chart heatmap" ref={ref} style={{ overflowX: 'auto' }}>
        {size.width > 0 && (
        <svg width={width} height={height} role="img"
          aria-label={`${plural(total, unit[0], unit[1])} en ${activeDays} días activos`}>
          {months.map((mo) => (
            <text key={mo.x} x={mo.x} y={10}>
              {mo.label}
            </text>
          ))}
          {['L', '', 'X', '', 'V', '', ''].map((l, i) => (
            <text key={i} x={0} y={TOP + i * STEP + CELL / 2 + 4}>
              {l}
            </text>
          ))}
          {days.map((d, i) => {
            if (d < start) return null;
            const n = activity[keyOf(d)] ?? 0;
            return (
              <rect
                key={i}
                className="cell"
                x={LEFT + Math.floor(i / 7) * STEP_X}
                y={TOP + (i % 7) * STEP}
                width={CELL_W}
                height={CELL}
                rx={Math.min(4, CELL / 4)}
                fill={`var(--heat-${level(n)})`}
                onPointerMove={(e) => tip.show(e, <TipContent value={plural(n, unit[0], unit[1])} label={dayLabel(keyOf(d))} />)}
                onPointerLeave={tip.hide}
              />
            );
          })}
        </svg>
        )}
      </div>
      <div className="heat-summary">
        <span><b>{num(total)}</b> <span className="muted">{unit[1]}</span></span>
        <span><b>{num(activeDays)}</b> <span className="muted">días activos</span></span>
        <span><b>{num(best)}</b> <span className="muted">días de racha máxima</span></span>
        {range === 'last' && <span><b>{num(current)}</b> <span className="muted">días de racha actual</span></span>}
      </div>
    </div>
  );
}
