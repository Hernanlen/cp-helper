import { useId, useState } from 'react';
import { useElementSize } from '../../hooks.js';
import { useTooltip, TipContent } from '../Tooltip.jsx';
import { date, num } from '../../format.js';

export function niceStep(raw) {
  const pow = 10 ** Math.floor(Math.log10(Math.max(raw, 1e-9)));
  const n = raw / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
}

function timeTicks(t0, t1) {
  const ticks = [];
  const start = new Date(t0 * 1000);
  const end = new Date(t1 * 1000);
  const years = end.getUTCFullYear() - start.getUTCFullYear();
  if (years >= 2) {
    const every = years > 10 ? 2 : 1;
    for (let y = start.getUTCFullYear() + 1; y <= end.getUTCFullYear(); y += every) {
      ticks.push({ t: Date.UTC(y, 0, 1) / 1000, label: String(y) });
    }
  } else {
    const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
    const months = (end - start) / (30 * 864e5);
    const every = months > 8 ? 3 : 1;
    while (d <= end) {
      if (d.getUTCMonth() % every === 0) {
        ticks.push({ t: d / 1000, label: d.toLocaleDateString('es', { month: 'short', year: '2-digit', timeZone: 'UTC' }) });
      }
      d.setUTCMonth(d.getUTCMonth() + 1);
    }
  }
  return ticks;
}

/** Línea de rating en el tiempo, con crosshair que se engancha al concurso más cercano. */
export function RatingChart({ points, valueLabel = 'Rating' }) {
  const [ref, size] = useElementSize();
  const gradientId = `neon-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const tip = useTooltip();
  const [hover, setHover] = useState(null);
  const width = size.width;
  // El gráfico ocupa todo el alto que le da su tarjeta (mínimo 220 px): así no quedan huecos.
  const height = Math.max(220, size.height);
  const m = { l: 44, r: 50, t: 12, b: 26 };
  const w = Math.max(width, 280);
  const iw = w - m.l - m.r;
  const ih = height - m.t - m.b;

  const t0 = points[0].time;
  const t1 = points.length > 1 ? points[points.length - 1].time : t0 + 1;
  const values = points.map((p) => p.rating);
  const rawLo = Math.min(...values);
  const rawHi = Math.max(...values);
  const step = niceStep(Math.max(rawHi - rawLo, 100) / 4);
  const lo = Math.floor(rawLo / step) * step;
  const hi = Math.max(Math.ceil(rawHi / step) * step, lo + step);

  const x = (t) => m.l + (points.length > 1 ? ((t - t0) / (t1 - t0)) * iw : iw / 2);
  const y = (v) => m.t + ih - ((v - lo) / (hi - lo)) * ih;
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.time).toFixed(1)},${y(p.rating).toFixed(1)}`).join('');
  const area = `${line}L${x(points[points.length - 1].time).toFixed(1)},${m.t + ih}L${x(t0).toFixed(1)},${m.t + ih}Z`;
  const yTicks = [];
  for (let v = lo; v <= hi + 1e-9; v += step) yTicks.push(v);
  const last = points[points.length - 1];

  const content = (p) => (
    <TipContent
      value={num(p.rating)}
      label={p.contest}
      lines={[
        date(p.time),
        p.delta != null ? `Cambio: ${p.delta > 0 ? '+' : ''}${p.delta}` : null,
        p.rank ? `Puesto: ${num(p.rank)}` : null,
        p.performance ? `Performance: ${num(p.performance)}` : null,
      ]}
    />
  );

  function onMove(e) {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    let best = 0;
    for (let i = 1; i < points.length; i++) {
      if (Math.abs(x(points[i].time) - px) < Math.abs(x(points[best].time) - px)) best = i;
    }
    setHover(best);
    tip.show(e, content(points[best]));
  }

  function onKey(e) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const next = Math.min(points.length - 1, Math.max(0, (hover ?? points.length - 1) + (e.key === 'ArrowRight' ? 1 : -1)));
    setHover(next);
    const svg = e.currentTarget.getBoundingClientRect();
    tip.show({ clientX: svg.left + x(points[next].time), clientY: svg.top + y(points[next].rating), type: 'key' }, content(points[next]));
  }

  const hp = hover != null ? points[hover] : null;
  return (
    <div className="chart chart-fill" ref={ref}>
      {width > 0 && (
        <svg
          width={w}
          height={height}
          role="img"
          aria-label={`${valueLabel} en ${points.length} concursos; actual ${last.rating}, máximo ${rawHi}. Usa las flechas para recorrer.`}
          tabIndex={0}
          onPointerMove={onMove}
          onPointerLeave={() => {
            setHover(null);
            tip.hide();
          }}
          onKeyDown={onKey}
          onBlur={() => {
            setHover(null);
            tip.hide();
          }}
        >
          {yTicks.map((v) => (
            <g key={v}>
              <line className="gridline" x1={m.l} x2={m.l + iw} y1={y(v)} y2={y(v)} />
              <text className="tick-label" x={m.l - 8} y={y(v) + 4} textAnchor="end">
                {num(v)}
              </text>
            </g>
          ))}
          {timeTicks(t0, t1).map((tk) => (
            <text key={tk.t} className="tick-label" x={x(tk.t)} y={height - 6} textAnchor="middle">
              {tk.label}
            </text>
          ))}
          <defs>
            <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#a855f7" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#a855f7" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path className="series-area" d={area} fill={`url(#${gradientId})`} />
          <path className="series-line" d={line} pathLength={1} />
          {hp && (
            <>
              <line className="crosshair" x1={x(hp.time)} x2={x(hp.time)} y1={m.t} y2={m.t + ih} />
              <circle className="series-dot" cx={x(hp.time)} cy={y(hp.rating)} r={5} />
            </>
          )}
          <circle className="series-dot" cx={x(last.time)} cy={y(last.rating)} r={4} />
          <text className="end-label" x={x(last.time) + 8} y={y(last.rating) + 4}>
            {num(last.rating)}
          </text>
          <rect x={m.l} y={m.t} width={iw} height={ih} fill="transparent" />
        </svg>
      )}
    </div>
  );
}

export function RatingTable({ points }) {
  return (
    <div className="table-wrap" style={{ maxHeight: 280, overflowY: 'auto' }}>
      <table className="data">
        <thead>
          <tr>
            <th>Fecha</th>
            <th>Concurso</th>
            <th className="num">Puesto</th>
            <th className="num">Cambio</th>
            <th className="num">Rating</th>
          </tr>
        </thead>
        <tbody>
          {[...points].reverse().map((p, i) => (
            <tr key={`${p.time}-${i}`}>
              <td className="nowrap">{date(p.time)}</td>
              <td>{p.url ? <a href={p.url} target="_blank" rel="noopener noreferrer">{p.contest}</a> : p.contest}</td>
              <td className="num">{p.rank ? num(p.rank) : '—'}</td>
              <td className="num">{p.delta != null ? `${p.delta > 0 ? '+' : ''}${p.delta}` : '—'}</td>
              <td className="num">{num(p.rating)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
