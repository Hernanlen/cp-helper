import { useEffect, useMemo, useState } from 'react';
import { getCatalog } from '../api.js';
import { Chips, Empty, Notice } from './ui.jsx';
import { compact, date, num, pct } from '../format.js';

const PAGE = 50;

/** Copia `p` sobre `base` sin pisar datos con valores vacíos (null o listas vacías). */
function merge(base, p) {
  const out = { ...base };
  for (const [k, v] of Object.entries(p)) {
    if (v == null || (Array.isArray(v) && !v.length)) continue;
    out[k] = v;
  }
  return out;
}

const when = (p) => p.solvedAt ?? p.lastTime ?? 0;

/**
 * Explorador de problemas de un juez.
 * Si el juez publica su catálogo completo (Codeforces, AtCoder, CSES, JV UMSA) muestra todos sus problemas
 * marcados con tu estado; si no, trabaja con tus resueltos, intentados y las sugerencias.
 */
export function ProblemExplorer({ judge, data, verdictLabels }) {
  const caps = data.capabilities;
  const statusKnown = caps.solved !== 'none';
  const [catalog, setCatalog] = useState(null);
  const [catalogError, setCatalogError] = useState(null);

  useEffect(() => {
    if (!judge.catalog) return undefined;
    let alive = true;
    getCatalog(judge.id)
      .then((c) => alive && setCatalog(c))
      .catch((e) => alive && setCatalogError(e.message));
    return () => {
      alive = false;
    };
  }, [judge.id, judge.catalog]);

  const recs = useMemo(() => data.recommendations.filter((r) => r.kind !== 'list'), [data]);

  // Catálogo + tu perfil, combinados por id de problema.
  const items = useMemo(() => {
    const map = new Map();
    let seq = 0;
    const base = statusKnown ? 'pending' : 'unknown';
    const put = (p, extra) => {
      const prev = map.get(p.id) ?? { seq: seq++, status: base };
      map.set(p.id, merge(prev, { ...p, ...extra }));
    };
    for (const p of catalog?.problems ?? []) map.set(p.id, { ...p, seq: seq++, status: base });
    recs.forEach((r, i) => put(r, { rec: r.reason, recRank: i }));
    for (const p of data.unsolved) put(p, { status: 'attempted' });
    for (const p of data.solved) put(p, { status: 'solved' });
    const list = [...map.values()];
    for (const p of list) p.q = `${p.name} ${p.id}`.toLowerCase();
    return list;
  }, [catalog, data, recs, statusKnown]);

  const counts = useMemo(() => {
    const c = { solved: 0, attempted: 0, pending: 0, unknown: 0, rec: 0 };
    for (const p of items) {
      c[p.status]++;
      if (p.rec && p.status !== 'solved') c.rec++;
    }
    return c;
  }, [items]);

  const catalogOk = judge.catalog && !catalogError;
  const filters = useMemo(() => {
    const list = [
      recs.length > 0 && { id: 'recommended', label: 'Recomendados', count: counts.rec, test: (p) => p.rec && p.status !== 'solved' },
      statusKnown && (catalogOk || counts.rec > 0) && { id: 'unsolved', label: 'No resueltos', count: counts.attempted + counts.pending, test: (p) => p.status !== 'solved' },
      (caps.unsolved === 'full' || caps.unsolved === 'partial') && { id: 'attempted', label: 'Intentados sin resolver', count: counts.attempted, test: (p) => p.status === 'attempted' },
      statusKnown && { id: 'solved', label: 'Resueltos', count: counts.solved, test: (p) => p.status === 'solved' },
    ].filter(Boolean);
    const both = { id: 'all', label: statusKnown ? 'Ambos' : 'Todos', title: 'Resueltos y no resueltos', count: items.length, test: () => true };
    // "Ambos" solo si muestra algo distinto a los demás filtros.
    if (!list.some((f) => f.count === items.length)) list.push(both);
    return list;
  }, [recs, counts, items, statusKnown, catalogOk, caps]);

  const [filterId, setFilterId] = useState(() => (recs.length ? 'recommended' : judge.catalog ? 'unsolved' : 'solved'));
  const filter = filters.find((f) => f.id === filterId) ?? filters[0];

  const [query, setQuery] = useState('');
  const [tag, setTag] = useState('');
  const [minD, setMinD] = useState('');
  const [maxD, setMaxD] = useState('');
  const [sortBy, setSortBy] = useState({});
  const [limit, setLimit] = useState(PAGE);

  const has = useMemo(
    () => ({
      difficulty: items.some((p) => typeof p.difficulty === 'number'),
      popular: items.some((p) => p.solvedCount != null),
      order: items.some((p) => p.order != null),
      attempts: items.some((p) => p.attempts != null),
      dates: items.some((p) => p.solvedAt || p.lastTime),
      tags: items.some((p) => p.tags?.length),
    }),
    [items],
  );

  // Nivel de referencia: tu rating, o el percentil 75 de la dificultad de lo que resolviste.
  const target = useMemo(() => {
    if (!has.difficulty) return null;
    if (data.profile.rating != null && (judge.id === 'codeforces' || judge.id === 'atcoder')) return data.profile.rating + 100;
    const ds = data.solved.map((p) => p.difficulty).filter((d) => typeof d === 'number').sort((a, b) => a - b);
    return ds.length ? ds[Math.floor(ds.length * 0.75)] : null;
  }, [data, has.difficulty, judge.id]);

  const sorts = useMemo(() => {
    const dist = (p) => (typeof p.difficulty === 'number' ? Math.abs(p.difficulty - target) : Infinity);
    const s = {};
    if (filter?.id === 'recommended') s.rec = { label: 'Orden sugerido', fn: (a, b) => (a.recRank ?? 1e9) - (b.recRank ?? 1e9) };
    if (target != null) s.level = { label: `Cerca de tu nivel (~${target})`, fn: (a, b) => dist(a) - dist(b) || (b.solvedCount ?? 0) - (a.solvedCount ?? 0) };
    if (has.dates) s.recent = { label: 'Tu actividad más reciente', fn: (a, b) => when(b) - when(a) };
    if (has.difficulty) {
      s.diffAsc = { label: 'Dificultad ↑', fn: (a, b) => (a.difficulty ?? Infinity) - (b.difficulty ?? Infinity) };
      s.diffDesc = { label: 'Dificultad ↓', fn: (a, b) => (b.difficulty ?? -Infinity) - (a.difficulty ?? -Infinity) };
    }
    if (has.popular) s.popular = { label: catalog?.popularityLabel ? `Más ${catalog.popularityLabel.toLowerCase()}` : 'Más resueltos por la comunidad', fn: (a, b) => (b.solvedCount ?? -1) - (a.solvedCount ?? -1) };
    if (has.order) s.newest = { label: 'Concursos más nuevos', fn: (a, b) => (b.order ?? -1) - (a.order ?? -1) || a.seq - b.seq };
    if (has.attempts) s.attempts = { label: 'Más envíos', fn: (a, b) => (b.attempts ?? 0) - (a.attempts ?? 0) };
    if (catalog || !Object.keys(s).length) s.source = { label: 'Orden del juez', fn: (a, b) => a.seq - b.seq };
    return s;
  }, [filter?.id, target, has, catalog]);

  const defaultSort = (id) => {
    const pick = (...keys) => keys.find((k) => sorts[k]) ?? Object.keys(sorts)[0];
    if (id === 'recommended') return pick('rec');
    if (id === 'unsolved') return pick('level', 'source', 'recent');
    if (id === 'attempted' || id === 'solved') return pick('recent', 'source', 'diffDesc');
    return pick('level', 'source', 'recent');
  };
  const sortKey = sorts[sortBy[filter?.id]] ? sortBy[filter.id] : defaultSort(filter?.id);

  const allTags = useMemo(() => {
    const c = new Map();
    for (const p of items) for (const t of p.tags ?? []) c.set(t, (c.get(t) ?? 0) + 1);
    return [...c.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t);
  }, [items]);

  const shown = useMemo(() => {
    if (!filter) return [];
    const q = query.trim().toLowerCase();
    const lo = minD === '' ? -Infinity : Number(minD);
    const hi = maxD === '' ? Infinity : Number(maxD);
    const ranged = minD !== '' || maxD !== '';
    const out = items.filter(
      (p) =>
        filter.test(p) &&
        (!q || p.q.includes(q)) &&
        (!tag || p.tags?.includes(tag)) &&
        (!ranged || (typeof p.difficulty === 'number' && p.difficulty >= lo && p.difficulty <= hi)),
    );
    return out.sort(sorts[sortKey].fn);
  }, [items, filter, query, tag, minD, maxD, sorts, sortKey]);

  // Columnas propias de tu actividad: solo si el filtro actual tiene datos para ellas.
  const cols = {
    ...has,
    attempts: has.attempts && shown.some((p) => p.attempts != null),
    dates: has.dates && shown.some((p) => p.solvedAt || p.lastTime),
  };

  if (!items.length && !(judge.catalog && !catalog && !catalogError)) {
    return <Empty>{`${judge.name} no publica tus problemas.`}</Empty>;
  }

  const reset = () => setLimit(PAGE);
  const catalogLoading = judge.catalog && !catalog && !catalogError;
  const solvedOfCatalog = catalog && statusKnown ? counts.solved : null;

  return (
    <div className="explorer">
      {catalogError && <Notice kind="warn" items={[`No se pudo cargar el catálogo de ${judge.name} (${catalogError}). Se muestran solo tus problemas.`]} />}
      {!statusKnown && catalog && (
        <Notice items={[`${judge.name} no muestra públicamente qué resolviste, así que la lista completa aparece sin marcar. Revisa los avisos de arriba para activarlo.`]} />
      )}

      {solvedOfCatalog != null && (
        <div className="cat-progress">
          <div className="small">
            Resolviste <strong>{num(counts.solved)}</strong> de {num(items.length)} problemas ({pct(counts.solved / items.length)})
            {counts.attempted > 0 && <> · <strong>{num(counts.attempted)}</strong> intentados sin resolver</>}
          </div>
          <div className="cat-meter" role="img" aria-label={`${num(counts.solved)} resueltos, ${num(counts.attempted)} intentados, ${num(counts.pending)} sin intentar`}>
            <span className="solved" style={{ width: `${(counts.solved / items.length) * 100}%` }} />
            <span className="attempted" style={{ width: `${(counts.attempted / items.length) * 100}%` }} />
          </div>
        </div>
      )}

      <div className="seg-group" role="radiogroup" aria-label="Qué problemas mostrar">
        {filters.map((f) => (
          <button
            key={f.id}
            type="button"
            role="radio"
            aria-checked={filter?.id === f.id}
            className={`seg-btn st-${f.id} ${filter?.id === f.id ? 'on' : ''}`}
            title={f.title}
            onClick={() => {
              setFilterId(f.id);
              reset();
            }}
          >
            {f.label}
            <span className="seg-count">{f.id === 'unsolved' && catalogLoading ? '…' : compact(f.count)}</span>
          </button>
        ))}
      </div>

      <div className="toolbar">
        <input className="input" type="search" placeholder="Buscar por nombre o código…" value={query} onChange={(e) => { setQuery(e.target.value); reset(); }} aria-label="Buscar problema" />
        {allTags.length > 0 && (
          <select className="select" value={tag} onChange={(e) => { setTag(e.target.value); reset(); }} aria-label="Filtrar por tema">
            <option value="">Todos los temas</option>
            {allTags.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        )}
        {has.difficulty && (
          <span className="row range" style={{ gap: 4 }}>
            <input className="input num-input" type="number" inputMode="numeric" step="100" placeholder="Dif. mín" value={minD} onChange={(e) => { setMinD(e.target.value); reset(); }} aria-label="Dificultad mínima" />
            <span className="muted">–</span>
            <input className="input num-input" type="number" inputMode="numeric" step="100" placeholder="máx" value={maxD} onChange={(e) => { setMaxD(e.target.value); reset(); }} aria-label="Dificultad máxima" />
          </span>
        )}
        <select className="select" value={sortKey} onChange={(e) => setSortBy((s) => ({ ...s, [filter.id]: e.target.value }))} aria-label="Ordenar">
          {Object.entries(sorts).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
        </select>
      </div>

      <div className="row small muted" style={{ justifyContent: 'space-between', marginBottom: 6, flexWrap: 'wrap', gap: 8 }}>
        <span>
          {num(shown.length)} problemas
          {catalogLoading && <span className="loading-text"> · cargando el catálogo de {judge.name}…</span>}
        </span>
        {statusKnown && (
          <span className="legend-inline">
            <span className="pbadge st-solved">✓ Resuelto</span>
            {caps.unsolved !== 'none' && caps.unsolved !== 'count' && <span className="pbadge st-attempted">! Intentado</span>}
            {recs.length > 0 && <span className="pbadge st-rec">★ Recomendado</span>}
            {catalog && <span className="pbadge st-pending">Sin intentar</span>}
          </span>
        )}
      </div>

      {shown.length === 0 ? (
        <Empty>
          {filter?.id === 'solved' && !counts.solved
            ? 'Todavía no hay problemas resueltos.'
            : filter?.id === 'attempted' && !counts.attempted
              ? '¡No tienes problemas intentados sin resolver!'
              : 'Ningún problema coincide con los filtros.'}
        </Empty>
      ) : (
        <div className="table-wrap">
          <table className="data problems">
            <thead>
              <tr>
                {statusKnown && <th>Estado</th>}
                <th>Problema</th>
                {cols.tags && <th>Temas</th>}
                {cols.difficulty && <th className="num">Dificultad</th>}
                {cols.popular && (
                  <th className="num" title={catalog?.popularityTitle ?? 'Cuántas personas lo resolvieron en el juez'}>
                    {catalog?.popularityLabel ?? 'Lo resolvieron'}
                  </th>
                )}
                {cols.attempts && <th className="num">Tus envíos</th>}
                {cols.dates && <th>Fecha</th>}
              </tr>
            </thead>
            <tbody>
              {shown.slice(0, limit).map((p) => {
                const rec = p.rec && p.status !== 'solved';
                return (
                  <tr key={p.id} className={`prow st-${p.status} ${rec ? 'st-rec' : ''}`}>
                    {statusKnown && (
                      <td className="nowrap">
                        <StatusBadge p={p} rec={rec} verdictLabels={verdictLabels} />
                      </td>
                    )}
                    <td>
                      <a href={p.url} target="_blank" rel="noopener noreferrer">{p.name}</a>
                      {p.name !== p.id && <span className="small muted"> · {p.id}</span>}
                      {rec && <div className="small muted">{p.rec}</div>}
                    </td>
                    {cols.tags && <td><Chips items={tag ? [tag, ...p.tags.filter((t) => t !== tag)] : p.tags} max={3} strong={tag ? [tag] : []} /></td>}
                    {cols.difficulty && <td className="num">{p.difficulty ?? '—'}</td>}
                    {cols.popular && <td className="num muted">{p.solvedCount != null ? compact(p.solvedCount) : '—'}</td>}
                    {cols.attempts && <td className="num">{p.attempts ?? '—'}</td>}
                    {cols.dates && (
                      <td className="nowrap muted" title={p.solvedAt ? 'Resuelto' : p.lastTime ? 'Último intento' : undefined}>
                        {p.solvedAt || p.lastTime ? date(p.solvedAt ?? p.lastTime) : '—'}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {shown.length > limit && (
        <button type="button" className="btn small" style={{ marginTop: 10 }} onClick={() => setLimit((l) => l + PAGE * 2)}>
          Mostrar más ({num(shown.length - limit)} restantes)
        </button>
      )}
      {caps.solved === 'partial' && (
        <p className="small muted" style={{ marginBottom: 0 }}>{judge.name} publica solo una parte de tus resueltos: ver avisos arriba.</p>
      )}
      {caps.unsolved === 'count' && data.stats.unsolved > 0 && (
        <p className="small muted" style={{ marginBottom: 0 }}>
          {judge.name} solo publica cuántos problemas intentaste sin resolver ({num(data.stats.unsolved)}), no cuáles.
        </p>
      )}
    </div>
  );
}

function StatusBadge({ p, rec, verdictLabels }) {
  if (p.status === 'solved') return <span className="pbadge st-solved">✓ Resuelto</span>;
  if (p.status === 'attempted') {
    const v = p.lastVerdict;
    return (
      <span className="pbadge st-attempted" title={v ? `Último veredicto: ${verdictLabels[v] ?? v}` : undefined}>
        ! Intentado{v && v !== 'NOT_AC' ? ` · ${v}` : ''}
      </span>
    );
  }
  if (rec) return <span className="pbadge st-rec">★ Recomendado</span>;
  return <span className="pbadge st-pending">Sin intentar</span>;
}
