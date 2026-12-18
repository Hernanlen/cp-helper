import { useState } from 'react';
import { Card, Empty, Notice } from '../components/ui.jsx';
import { ContestAgenda } from '../components/ContestAgenda.jsx';
import { ContestCalendar } from '../components/ContestCalendar.jsx';
import { contestStyle, dayTitle, monthTitle, startDay, timeZone, useNow } from '../contests.js';
import { plural } from '../format.js';

const monthOf = (ms) => {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), 1);
};
const addMonths = (date, n) => new Date(date.getFullYear(), date.getMonth() + n, 1);

function JudgeToggles({ state, now }) {
  const { available, unavailable, results, isOn, toggle, setAll } = state;
  const optIn = available.filter((j) => contestStyle(j.id).optIn).map((j) => j.name);
  return (
    <Card
      title="Jueces en el calendario"
      subtitle="Haz clic para quitar o agregar un juez. Tu elección se guarda en este navegador."
      actions={
        <>
          <button type="button" className="btn small" onClick={() => setAll(true)}>Todos</button>
          <button type="button" className="btn small" onClick={() => setAll(false)}>Ninguno</button>
        </>
      }
    >
      <div className="seg-group">
        {available.map((j) => {
          const on = isOn(j.id);
          const r = results[j.id];
          const count = r?.contests.filter((c) => c.end * 1000 > now).length;
          return (
            <button key={j.id} type="button" className={`seg-btn jtoggle ${on ? 'on' : ''}`} style={{ '--c': contestStyle(j.id).color }} aria-pressed={on} onClick={() => toggle(j.id)}>
              <i className="jdot" aria-hidden="true" />
              {j.name}
              <span className="seg-count">{!on ? 'agregar' : r?.status === 'error' ? 'error' : !r || (r.status === 'loading' && !count) ? '…' : count}</span>
            </button>
          );
        })}
        {unavailable.map((j) => (
          <button key={j.id} type="button" className="seg-btn jtoggle" disabled title={`${j.name} no publica las fechas de sus contests`}>
            {j.name}
            <span className="seg-count">sin fechas</span>
          </button>
        ))}
      </div>
      {optIn.length > 0 && (
        <p className="small muted" style={{ margin: '10px 0 0' }}>
          {optIn.join(' y ')} vienen apagados al principio: sus contests los crean los usuarios y suelen ser prácticas o tareas de cursos.
        </p>
      )}
    </Card>
  );
}

export function Contests({ state }) {
  const now = useNow();
  const [month, setMonth] = useState(() => monthOf(Date.now()));
  const [day, setDay] = useState(null);

  const contests = state.contests.filter((c) => c.end * 1000 > now);
  const live = contests.filter((c) => c.start * 1000 <= now).length;
  const first = monthOf(now);
  const last = contests.length ? monthOf(Math.max(now, contests.at(-1).start * 1000)) : first;
  const anyOn = state.available.some((j) => state.isOn(j.id));
  const listed = day ? contests.filter((c) => startDay(c) === day) : contests;

  const goTo = (date) => {
    setMonth(date);
    setDay(null);
  };

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1 className="page-title">Contests</h1>
          <div className="page-sub">
            {plural(contests.length - live, 'próximo', 'próximos')}
            {live > 0 && ` · ${live} en curso`} · horas de tu zona ({timeZone()})
          </div>
        </div>
        <button type="button" className="btn" onClick={state.refresh} disabled={state.loading || !anyOn}>
          {state.loading ? 'Actualizando…' : 'Actualizar'}
        </button>
      </div>

      <Notice kind="error" items={state.errors} />
      <JudgeToggles state={state} now={now} />

      <div className="contest-grid">
        <Card
          title={monthTitle(month)}
          subtitle="Cada contest aparece el día en que empieza"
          actions={
            <div className="btn-row">
              <button type="button" className="btn small" aria-label="Mes anterior" disabled={month <= first} onClick={() => goTo(addMonths(month, -1))}>‹</button>
              <button type="button" className="btn small" disabled={+month === +first} onClick={() => goTo(first)}>Hoy</button>
              <button type="button" className="btn small" aria-label="Mes siguiente" disabled={month >= last} onClick={() => goTo(addMonths(month, 1))}>›</button>
            </div>
          }
        >
          <ContestCalendar month={month} contests={contests} now={now} selected={day} onSelect={setDay} />
        </Card>
        <Card
          title={day ? dayTitle(day, now) : 'Próximos contests'}
          subtitle={day ? plural(listed.length, 'contest', 'contests') : 'En orden de inicio'}
          actions={day && <button type="button" className="btn small" onClick={() => setDay(null)}>Ver todos</button>}
        >
          {listed.length ? (
            <div className="scroll-y agenda-scroll">
              <ContestAgenda contests={listed} now={now} headings={!day} />
            </div>
          ) : (
            <Empty>
              {!anyOn ? 'Agrega al menos un juez para ver sus contests.' : state.loading ? 'Cargando contests…' : 'No hay contests anunciados en los jueces elegidos.'}
            </Empty>
          )}
        </Card>
      </div>
    </div>
  );
}

/** Resumen para el dashboard: los próximos contests y un acceso al calendario. */
export function NextContests({ state, onNavigate, limit = 5 }) {
  const now = useNow();
  const next = state.contests.filter((c) => c.start * 1000 > now).slice(0, limit);
  return (
    <Card
      title="Próximos contests"
      subtitle={`De los jueces que elegiste · horas de tu zona (${timeZone()})`}
      actions={<button type="button" className="btn small" onClick={() => onNavigate('contests')}>Ver calendario</button>}
    >
      {next.length ? (
        <ContestAgenda contests={next} now={now} />
      ) : (
        <Empty>{state.loading ? 'Cargando contests…' : 'No hay contests próximos en los jueces elegidos.'}</Empty>
      )}
    </Card>
  );
}
