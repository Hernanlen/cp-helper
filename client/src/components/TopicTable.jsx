import { useMemo, useState } from 'react';
import { num, pct } from '../format.js';

function useSort(rows, initialKey, initialDir = 'desc') {
  const [sort, setSort] = useState({ key: initialKey, dir: initialDir });
  const sorted = useMemo(() => {
    const out = [...rows];
    out.sort((a, b) => {
      const av = a[sort.key] ?? -Infinity;
      const bv = b[sort.key] ?? -Infinity;
      const cmp = typeof av === 'string' ? av.localeCompare(bv) : av - bv;
      return sort.dir === 'asc' ? cmp : -cmp;
    });
    return out;
  }, [rows, sort]);
  const header = (key, label, className = '') => (
    <th
      className={`sortable ${className}`}
      onClick={() => setSort((s) => ({ key, dir: s.key === key && s.dir === 'desc' ? 'asc' : 'desc' }))}
      aria-sort={sort.key === key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
    >
      {label}
      {sort.key === key ? (sort.dir === 'asc' ? ' ↑' : ' ↓') : ''}
    </th>
  );
  return [sorted, header];
}

function InlineBar({ value, max }) {
  return (
    <div className="cell-bar">
      <div className="bar-fill" style={{ width: `${max ? (value / max) * 90 : 0}px`, minWidth: value > 0 ? 2 : 0 }} />
      <span className="num">{num(value)}</span>
    </div>
  );
}

/**
 * Tabla de temas. Se adapta a lo que da cada juez:
 *  - 'full': resueltos, sin resolver, envíos fallidos, % de fallos y veredicto más común.
 *  - 'counts' con total: avance resuelto/total.
 *  - 'counts' sin total: solo resueltos (y nivel en LeetCode).
 */
export function TopicTable({ tags, mode, verdictLabels, weakTags = [] }) {
  // Sin datos del usuario (p. ej. CSES sin sesión): solo la lista de secciones.
  if (tags.every((t) => t.solved == null)) return <SectionList tags={tags} />;
  return <TopicTableInner tags={tags} mode={mode} verdictLabels={verdictLabels} weakTags={weakTags} />;
}

function SectionList({ tags }) {
  return (
    <div className="table-wrap">
      <table className="data">
        <thead>
          <tr>
            <th>Sección</th>
            <th className="num">Problemas</th>
          </tr>
        </thead>
        <tbody>
          {tags.map((t) => (
            <tr key={t.tag}>
              <td>
                {t.link ? <a href={t.link} target="_blank" rel="noopener noreferrer">{t.tag}</a> : t.tag}
                {t.canonicalLabel && <div className="small muted">{t.canonicalLabel}</div>}
              </td>
              <td className="num">{t.total != null ? num(t.total) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TopicTableInner({ tags, mode, verdictLabels, weakTags }) {
  const hasTotal = tags.some((t) => t.total != null);
  const hasLevel = tags.some((t) => t.level);
  const rows = useMemo(
    () => tags.map((t) => ({ ...t, completion: t.total ? (t.solved ?? 0) / t.total : null })),
    [tags],
  );
  const [sorted, header] = useSort(rows, 'solved');
  const [expanded, setExpanded] = useState(false);
  const maxSolved = Math.max(1, ...rows.map((t) => t.solved ?? 0));
  const shown = expanded ? sorted : sorted.slice(0, 15);
  const weak = new Set(weakTags);

  return (
    <>
      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              {header('tag', 'Tema')}
              {hasLevel && header('level', 'Nivel')}
              {header('solved', 'Resueltos')}
              {mode === 'full' && header('unsolved', 'Sin resolver', 'num')}
              {mode === 'full' && header('failed', 'Envíos fallidos', 'num')}
              {mode === 'full' && header('failRate', '% fallos', 'num')}
              {mode === 'full' && <th>Falla más por</th>}
              {mode !== 'full' && rows.some((t) => t.unsolved) && header('unsolved', 'Intentados', 'num')}
              {hasTotal && header('completion', 'Avance')}
            </tr>
          </thead>
          <tbody>
            {shown.map((t) => (
              <tr key={t.tag}>
                <td>
                  {t.link ? <a href={t.link} target="_blank" rel="noopener noreferrer">{t.tag}</a> : t.tag}
                  {weak.has(t.tag) && <span className="chip strong" style={{ marginLeft: 6 }}>repasar</span>}
                  {t.canonicalLabel && t.canonicalLabel.toLowerCase() !== t.tag.toLowerCase() && (
                    <div className="small muted">{t.canonicalLabel}</div>
                  )}
                </td>
                {hasLevel && <td className="muted">{t.level}</td>}
                <td>{t.solved == null ? <span className="muted">—</span> : <InlineBar value={t.solved} max={maxSolved} />}</td>
                {mode === 'full' && <td className="num">{num(t.unsolved)}</td>}
                {mode === 'full' && <td className="num">{num(t.failed)}</td>}
                {mode === 'full' && <td className="num">{pct(t.failRate)}</td>}
                {mode === 'full' && <td className="muted small">{t.topVerdict ? verdictLabels[t.topVerdict] ?? t.topVerdict : '—'}</td>}
                {mode !== 'full' && rows.some((r) => r.unsolved) && <td className="num">{num(t.unsolved)}</td>}
                {hasTotal && (
                  <td>
                    <div className="cell-bar">
                      <div className="meter" style={{ width: 90 }}>
                        <div style={{ width: `${(t.completion ?? 0) * 100}%` }} />
                      </div>
                      <span className="num small">
                        {t.solved == null ? '—' : `${num(t.solved)}/${num(t.total)}`}
                      </span>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {sorted.length > 15 && (
        <button type="button" className="btn small ghost" style={{ marginTop: 8 }} onClick={() => setExpanded((v) => !v)}>
          {expanded ? 'Mostrar menos' : `Mostrar los ${sorted.length} temas`}
        </button>
      )}
    </>
  );
}
