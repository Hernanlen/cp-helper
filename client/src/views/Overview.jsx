import { useMemo, useState } from 'react';
import { Card, StatTile, Notice } from '../components/ui.jsx';
import { BarList } from '../components/charts/Bars.jsx';
import { Heatmap } from '../components/charts/Heatmap.jsx';
import { ProblemTable } from '../components/ProblemTable.jsx';
import { WeakTopics, Recommendations, failureBreakdown } from '../components/Insights.jsx';
import { TipContent } from '../components/Tooltip.jsx';
import { NextContests } from './Contests.jsx';
import { num } from '../format.js';

/** Combina los datos de todos los jueces cargados. */
function combine(judges, results) {
  const loaded = judges
    .map((j) => ({ judge: j, data: results[j.id]?.data }))
    .filter((x) => x.data);

  const totals = { solved: 0, unsolved: 0, submissions: 0 };
  for (const { data } of loaded) {
    totals.solved += data.stats.solved ?? 0;
    totals.unsolved += data.stats.unsolved ?? 0;
    totals.submissions += data.stats.submissions ?? 0;
  }

  // Temas comunes (taxonomía canónica del servidor).
  const topics = new Map();
  for (const { judge, data } of loaded) {
    for (const t of data.tags ?? []) {
      if (!t.canonical || t.solved == null) continue;
      const entry = topics.get(t.canonical) ?? { id: t.canonical, label: t.canonicalLabel, solved: 0, byJudge: {} };
      entry.solved += t.solved;
      entry.byJudge[judge.name] = (entry.byJudge[judge.name] ?? 0) + t.solved;
      topics.set(t.canonical, entry);
    }
  }

  // Temas débiles: se toman los 3 primeros de cada juez y se agrupan por tema canónico.
  // Orden: temas algorítmicos reconocidos primero, luego los que fallan en más jueces,
  // luego la posición que ocupaban en cada juez (los puntajes de jueces distintos no son comparables).
  const weakMap = new Map();
  for (const { judge, data } of loaded) {
    data.weakTopics.slice(0, 3).forEach((w, i) => {
      const key = w.canonical ?? `${judge.id}:${w.tag}`;
      const entry = weakMap.get(key) ?? { key, label: w.canonicalLabel ?? w.tag, canonical: Boolean(w.canonical), items: [], score: 0 };
      entry.items.push({ ...w, judgeName: judge.name });
      entry.score += 1 / (i + 1);
      weakMap.set(key, entry);
    });
  }
  const weak = [...weakMap.values()]
    .map((e) => ({ ...e, judges: [...new Set(e.items.map((i) => i.judgeName))] }))
    .sort((a, b) => b.canonical - a.canonical || b.judges.length - a.judges.length || b.score - a.score)
    .slice(0, 6)
    .map((e) => ({
      tag: e.label,
      canonicalLabel: null,
      judgeName: e.judges.join(' · '),
      reasons: e.items.map((i) => `${i.judgeName}${i.tag.toLowerCase() !== e.label.toLowerCase() ? ` («${i.tag}»)` : ''}: ${i.reasons[0]}`),
      hint: e.items.find((i) => i.hint)?.hint ?? null,
    }));

  // Veredictos sumados (solo jueces con veredictos detallados).
  const verdicts = {};
  for (const { data } of loaded) {
    if (!data.verdicts || data.capabilities.verdicts === 'binary') continue;
    for (const [v, n] of Object.entries(data.verdicts)) verdicts[v] = (verdicts[v] ?? 0) + n;
  }

  // Actividad sumada.
  const activity = {};
  for (const { data } of loaded) {
    for (const [day, n] of Object.entries(data.activity ?? {})) activity[day] = (activity[day] ?? 0) + Number(n);
  }

  const solved = loaded.flatMap(({ judge, data }) => data.solved.map((p) => ({ ...p, judgeName: judge.name })));
  const unsolved = loaded.flatMap(({ judge, data }) => data.unsolved.map((p) => ({ ...p, judgeName: judge.name })));
  const recommendations = loaded.flatMap(({ judge, data }) => data.recommendations.slice(0, 3).map((r) => ({ ...r, judgeName: judge.name })));

  return {
    loaded,
    totals,
    topics: [...topics.values()].sort((a, b) => b.solved - a.solved),
    weak,
    verdicts,
    activity,
    solved,
    unsolved,
    recommendations,
  };
}

export function Overview({ meta, results, handles, onNavigate, onRefreshAll, contests }) {
  const configured = meta.judges.filter((j) => handles[j.id]);
  const c = useMemo(() => combine(meta.judges, results), [meta.judges, results]);
  const [tab, setTab] = useState('solved');
  const loadingCount = configured.filter((j) => results[j.id]?.status === 'loading').length;
  const errors = configured.filter((j) => results[j.id]?.status === 'error');

  if (!configured.length) {
    return (
      <div className="stack">
        <div className="page-head">
          <div>
            <h1 className="page-title">Tu progreso en todos los jueces</h1>
            <div className="page-sub">{meta.judges.map((j) => j.name).join(', ').replace(/, ([^,]*)$/, ' y $1')} en un solo lugar.</div>
          </div>
        </div>
        <Card>
          <p style={{ marginTop: 0 }}>
            Todavía no conectaste ningún juez. Elige uno en el menú lateral y escribe tu nickname: el resumen se arma
            solo con todos los jueces que conectes.
          </p>
          <div className="row">
            <button type="button" className="btn primary" onClick={() => onNavigate('home')}>
              Ver jueces disponibles
            </button>
          </div>
        </Card>
        <NextContests state={contests} onNavigate={onNavigate} />
      </div>
    );
  }

  const failures = Object.keys(c.verdicts).length ? failureBreakdown(c.verdicts, meta.verdicts) : null;

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1 className="page-title">Resumen</h1>
          <div className="page-sub">
            {num(c.loaded.length)} de {num(configured.length)} jueces cargados
            {loadingCount > 0 && ` · cargando ${loadingCount}…`}
          </div>
        </div>
        <button type="button" className="btn" onClick={onRefreshAll} disabled={loadingCount > 0}>
          {loadingCount > 0 ? 'Actualizando…' : 'Actualizar todo'}
        </button>
      </div>

      {errors.length > 0 && (
        <Notice kind="error" items={errors.map((j) => `${j.name}: ${results[j.id].error}`)} />
      )}

      <div className="tiles">
        <div className="tile">
          <div className="tile-label">Problemas resueltos en total</div>
          <div className="hero">{num(c.totals.solved)}</div>
          <div className="tile-sub">Suma de todos los jueces</div>
        </div>
        <StatTile label="Intentados sin resolver" value={num(c.totals.unsolved)} sub="Pendientes para volver a intentar" />
        <StatTile label="Envíos registrados" value={num(c.totals.submissions)} />
        <StatTile label="Jueces conectados" value={`${num(c.loaded.length)}/${num(meta.judges.length)}`} />
      </div>

      <NextContests state={contests} onNavigate={onNavigate} />

      <Card title="Tus cuentas" subtitle="Haz clic en un juez para ver el detalle">
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Juez</th>
                <th>Usuario</th>
                <th className="num">Rating</th>
                <th className="num">Máximo</th>
                <th>Rango</th>
                <th className="num">Resueltos</th>
                <th className="num">Sin resolver</th>
              </tr>
            </thead>
            <tbody>
              {configured.map((j) => {
                const r = results[j.id];
                const d = r?.data;
                return (
                  <tr key={j.id} className="clickable" onClick={() => onNavigate(j.id)}>
                    <td><a href={`#${j.id}`} onClick={(e) => e.preventDefault()}>{j.name}</a></td>
                    <td className="muted">{handles[j.id]}</td>
                    {d ? (
                      <>
                        <td className="num">{num(d.profile.rating)}</td>
                        <td className="num">{num(d.profile.maxRating)}</td>
                        <td className="muted">{d.profile.rank}</td>
                        <td className="num">{num(d.stats.solved)}</td>
                        <td className="num">{num(d.stats.unsolved)}</td>
                      </>
                    ) : (
                      <td colSpan={5} className="muted">{r?.status === 'error' ? 'Error al cargar' : 'Cargando…'}</td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid-2">
        <Card title="Qué repasar" subtitle="Temas débiles combinados: primero los que fallan en más de un juez">
          <div className="scroll-y" style={{ maxHeight: 560 }}>
            <WeakTopics items={c.weak} emptyText="Aún no hay temas débiles detectados (necesitas jueces con temas, como Codeforces, AtCoder, LeetCode o CSES)." />
          </div>
        </Card>
        <div className="stack fill">
          <Card title="Resueltos por juez">
            <BarList
              items={c.loaded
                .filter((x) => x.data.stats.solved != null)
                .map((x) => ({ key: x.judge.id, label: x.judge.name, value: x.data.stats.solved, onClick: () => onNavigate(x.judge.id) }))
                .sort((a, b) => b.value - a.value)}
            />
          </Card>
          {failures && failures.items.length > 0 && (
            <Card title="En qué fallas más" subtitle={`${num(failures.failTotal)} envíos no aceptados · jueces con veredicto detallado`}>
              <BarList items={failures.items} fill />
              {meta.verdictHints[failures.items[0].key] && <p className="small muted" style={{ marginBottom: 0 }}>{meta.verdictHints[failures.items[0].key]}</p>}
            </Card>
          )}
        </div>
      </div>

      {c.topics.length > 0 && (
        <Card
          title="Temas combinados"
          subtitle="Resueltos por tema sumando los jueces que publican temas. Un problema con varios temas cuenta en cada uno."
          table={() => (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Tema</th>
                    <th className="num">Total</th>
                    <th>Por juez</th>
                  </tr>
                </thead>
                <tbody>
                  {c.topics.map((t) => (
                    <tr key={t.id}>
                      <td>{t.label}</td>
                      <td className="num">{num(t.solved)}</td>
                      <td className="muted small">{Object.entries(t.byJudge).map(([j, n]) => `${j}: ${num(n)}`).join(' · ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        >
          <BarList
            items={c.topics.map((t) => ({
              key: t.id,
              label: t.label,
              value: t.solved,
              tip: <TipContent value={`${num(t.solved)} resueltos`} label={t.label} lines={Object.entries(t.byJudge).map(([j, n]) => `${j}: ${num(n)}`)} />,
            }))}
          />
        </Card>
      )}

      {Object.keys(c.activity).length > 0 && (
        <Card title="Actividad en todos los jueces" subtitle="Envíos por día (los jueces sin calendario público no suman)">
          <Heatmap activity={c.activity} />
        </Card>
      )}

      {c.recommendations.length > 0 && (
        <Card title="Para practicar" subtitle="Las mejores sugerencias de cada juez">
          <Recommendations items={c.recommendations} />
        </Card>
      )}

      {(c.solved.length > 0 || c.unsolved.length > 0) && (
        <Card title="Todos tus problemas" subtitle="Busca y filtra entre los problemas de todos los jueces">
          <div className="tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === 'solved'} className={`tab ${tab === 'solved' ? 'on' : ''}`} onClick={() => setTab('solved')}>
              Resueltos ({num(c.solved.length)})
            </button>
            <button type="button" role="tab" aria-selected={tab === 'unsolved'} className={`tab ${tab === 'unsolved' ? 'on' : ''}`} onClick={() => setTab('unsolved')}>
              Intentados sin resolver ({num(c.unsolved.length)})
            </button>
          </div>
          <ProblemTable
            key={tab}
            problems={tab === 'solved' ? c.solved : c.unsolved}
            kind={tab}
            verdictLabels={meta.verdicts}
            showJudge
            emptyText="Nada por aquí."
          />
          <p className="small muted" style={{ marginBottom: 0 }}>
            Algunos jueces solo publican parte de la lista (LeetCode, CodeChef) o ninguna (Kattis); los totales de arriba sí son completos.
          </p>
        </Card>
      )}
    </div>
  );
}
