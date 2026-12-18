import { useMemo } from 'react';
import { TipContent, useTipHandlers } from './Tooltip.jsx';
import { clock, contestStyle, dayKey, dayTitle, span, startDay } from '../contests.js';

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const MAX_PER_DAY = 3;

/** Semanas completas (de lunes a domingo) que cubren el mes. */
function monthDays(month) {
  const y = month.getFullYear();
  const m = month.getMonth();
  const lead = (new Date(y, m, 1).getDay() + 6) % 7;
  const cells = Math.ceil((lead + new Date(y, m + 1, 0).getDate()) / 7) * 7;
  return Array.from({ length: cells }, (_, i) => new Date(y, m, 1 - lead + i));
}

/** Mes con los contests en el día en que empiezan. Al elegir un día, onSelect recibe su clave. */
export function ContestCalendar({ month, contests, now, selected, onSelect }) {
  const tip = useTipHandlers();
  const byDay = useMemo(() => {
    const map = new Map();
    for (const c of contests) {
      const key = startDay(c);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(c);
    }
    return map;
  }, [contests]);
  const today = dayKey(new Date(now));
  const days = monthDays(month);
  // Las semanas ya terminadas se muestran compactas: lo que importa es lo que viene.
  const rows = days.filter((_, i) => i % 7 === 6).map((sunday) => (dayKey(sunday) < today ? 'auto' : 'minmax(var(--cal-row), 1fr)'));

  return (
    <div className="cal" style={{ gridTemplateRows: `auto ${rows.join(' ')}` }}>
      {WEEKDAYS.map((d) => (
        <div key={d} className="cal-head">{d}</div>
      ))}
      {days.map((date) => {
        const key = dayKey(date);
        const items = byDay.get(key) ?? [];
        // Con una sola fila de más conviene mostrarla en vez de "+1 más".
        const shown = items.length > MAX_PER_DAY + 1 ? items.slice(0, MAX_PER_DAY) : items;
        const classes = ['cal-day'];
        if (date.getMonth() !== month.getMonth()) classes.push('out');
        if (key < today) classes.push('past');
        if (key === today) classes.push('today');
        if (key === selected) classes.push('on');
        if (items.length) classes.push('has');
        return (
          <div key={key} className={classes.join(' ')}>
            <button
              type="button"
              className="cal-num"
              disabled={!items.length}
              aria-pressed={key === selected}
              aria-label={`${dayTitle(key, now)}: ${items.length} contests`}
              onClick={() => onSelect(key === selected ? null : key)}
            >
              {date.getDate()}
            </button>
            {shown.map((c) => {
              const { color, short } = contestStyle(c.judgeId);
              return (
                <a
                  key={c.key}
                  href={c.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="cal-event"
                  style={{ '--c': color }}
                  {...tip(<TipContent value={c.name} label={`${c.judgeName} · ${clock(c.start)} · dura ${span(c.end - c.start)}`} lines={[c.note]} />)}
                >
                  <b>{short}</b> <span className="cal-time">{clock(c.start)}</span> <span className="cal-name">{c.name}</span>
                </a>
              );
            })}
            {items.length > shown.length && <span className="cal-more">+{items.length - shown.length} más</span>}
          </div>
        );
      })}
    </div>
  );
}
