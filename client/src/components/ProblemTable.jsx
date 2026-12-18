import { useMemo, useState } from 'react';
import { Chips, Empty } from './ui.jsx';
import { date, num } from '../format.js';

const PAGE = 50;

/**
 * Lista filtrable de problemas (resueltos o intentados sin resolver).
 * Con `showJudge` agrega una columna con el juez (vista de resumen).
 */
export function ProblemTable({ problems, kind, verdictLabels, showJudge = false, emptyText }) {
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState('');
  const [judge, setJudge] = useState('');
  const [sort, setSort] = useState('recent');
  const [limit, setLimit] = useState(PAGE);

  const allTags = useMemo(() => {
    const counts = new Map();
    for (const p of problems) for (const t of p.tags ?? []) counts.set(t, (counts.get(t) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t);
  }, [problems]);
  const judges = useMemo(() => [...new Set(problems.map((p) => p.judgeName).filter(Boolean))], [problems]);
  const hasDifficulty = problems.some((p) => p.difficulty != null);
  const hasAttempts = problems.some((p) => p.attempts != null);
  const hasDates = problems.some((p) => (kind === 'solved' ? p.solvedAt : p.lastTime));

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out = problems.filter(
      (p) =>
        (!q || `${p.name} ${p.id}`.toLowerCase().includes(q)) &&
        (!tag || p.tags?.includes(tag)) &&
        (!judge || p.judgeName === judge),
    );
    const time = (p) => (kind === 'solved' ? p.solvedAt : p.lastTime) ?? 0;
    const sorters = {
      recent: (a, b) => time(b) - time(a),
      diffAsc: (a, b) => (a.difficulty ?? Infinity) - (b.difficulty ?? Infinity),
      diffDesc: (a, b) => (b.difficulty ?? -Infinity) - (a.difficulty ?? -Infinity),
      attempts: (a, b) => (b.attempts ?? 0) - (a.attempts ?? 0),
    };
    return out.sort(sorters[sort]);
  }, [problems, query, tag, judge, sort, kind]);

  if (!problems.length) return <Empty>{emptyText}</Empty>;

  return (
    <div>
      <div className="toolbar">
        <input className="input" type="search" placeholder="Buscar por nombre o código…" value={query} onChange={(e) => { setQuery(e.target.value); setLimit(PAGE); }} aria-label="Buscar problema" />
        {judges.length > 1 && (
          <select className="select" value={judge} onChange={(e) => setJudge(e.target.value)} aria-label="Filtrar por juez">
            <option value="">Todos los jueces</option>
            {judges.map((j) => <option key={j} value={j}>{j}</option>)}
          </select>
        )}
        {allTags.length > 0 && (
          <select className="select" value={tag} onChange={(e) => { setTag(e.target.value); setLimit(PAGE); }} aria-label="Filtrar por tema">
            <option value="">Todos los temas</option>
            {allTags.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        )}
        <select className="select" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Ordenar">
          {hasDates && <option value="recent">Más recientes</option>}
          {hasDifficulty && <option value="diffAsc">Dificultad ↑</option>}
          {hasDifficulty && <option value="diffDesc">Dificultad ↓</option>}
          {hasAttempts && <option value="attempts">Más intentos</option>}
          {!hasDates && !hasDifficulty && !hasAttempts && <option value="recent">Orden original</option>}
        </select>
      </div>
      <div className="small muted" style={{ marginBottom: 6 }}>
        {num(filtered.length)} de {num(problems.length)} problemas
      </div>
      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              {showJudge && <th>Juez</th>}
              <th>Problema</th>
              {allTags.length > 0 && <th>Temas</th>}
              {hasDifficulty && <th className="num">Dificultad</th>}
              {hasAttempts && <th className="num">Envíos</th>}
              {kind === 'unsolved' && <th>Último veredicto</th>}
              {hasDates && <th>{kind === 'solved' ? 'Resuelto' : 'Último intento'}</th>}
            </tr>
          </thead>
          <tbody>
            {filtered.slice(0, limit).map((p) => (
              <tr key={`${p.judgeName ?? ''}${p.id}`}>
                {showJudge && <td className="muted nowrap">{p.judgeName}</td>}
                <td>
                  <a href={p.url} target="_blank" rel="noopener noreferrer">{p.name}</a>
                  {p.name !== p.id && <span className="small muted"> · {p.id}</span>}
                </td>
                {allTags.length > 0 && <td><Chips items={p.tags} strong={tag ? [tag] : []} /></td>}
                {hasDifficulty && <td className="num">{p.difficulty ?? '—'}</td>}
                {hasAttempts && <td className="num">{p.attempts ?? '—'}</td>}
                {kind === 'unsolved' && <td className="verdict">{p.lastVerdict ? verdictLabels[p.lastVerdict] ?? p.lastVerdict : '—'}</td>}
                {hasDates && <td className="nowrap muted">{date(kind === 'solved' ? p.solvedAt : p.lastTime)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {filtered.length > limit && (
        <button type="button" className="btn small" style={{ marginTop: 10 }} onClick={() => setLimit((l) => l + PAGE * 2)}>
          Mostrar más ({num(filtered.length - limit)} restantes)
        </button>
      )}
    </div>
  );
}
