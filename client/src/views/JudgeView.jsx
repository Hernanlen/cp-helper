import { useState } from 'react';
import { Card, StatTile, Notice, Empty, ExternalLink } from '../components/ui.jsx';
import { RatingChart, RatingTable } from '../components/charts/RatingChart.jsx';
import { Heatmap } from '../components/charts/Heatmap.jsx';
import { BarList, MeterList, Columns, SimpleTable } from '../components/charts/Bars.jsx';
import { TopicTable } from '../components/TopicTable.jsx';
import { ProblemExplorer } from '../components/ProblemExplorer.jsx';
import { WeakTopics, Recommendations, FailureBars, failureBreakdown } from '../components/Insights.jsx';
import { TipContent } from '../components/Tooltip.jsx';
import { num, pct, relative } from '../format.js';
import { FEATURE_LABELS, infoFor } from '../judgeInfo.js';

const SHORT_VERDICTS = new Set(['WA', 'TLE', 'MLE', 'RE', 'CE', 'PE']);

export function JudgeView({ judge, result, handle, meta, onRefresh, onSetHandle }) {
  // Sin nickname: se pide aquí, al entrar al juez.
  if (!handle) {
    return (
      <div className="stack">
        <PageHead judge={judge} />
        <div className="grid-2">
          <ConnectCard judge={judge} onSubmit={onSetHandle} />
          <ConnectPreview judge={judge} />
        </div>
      </div>
    );
  }

  const data = result?.data;
  const loading = result?.status === 'loading';
  if (!data) {
    return (
      <div className="stack">
        <PageHead judge={judge} />
        {loading && (
          <Card>
            <div className="muted">Cargando datos de {judge.name} para «{handle}»… (los jueces grandes pueden tardar unos segundos)</div>
          </Card>
        )}
        {result?.status === 'error' && (
          <>
            <Notice kind="error" items={result.error} />
            <ConnectCard judge={judge} initial={handle} onSubmit={onSetHandle} retry={onRefresh} />
          </>
        )}
      </div>
    );
  }

  return (
    <JudgeDashboard judge={judge} data={data} result={result} meta={meta} loading={loading} onRefresh={onRefresh} handle={handle} onSetHandle={onSetHandle} />
  );
}

/** Tarjeta para escribir (o corregir) el nickname de un juez. */
function ConnectCard({ judge, initial = '', onSubmit, retry }) {
  const info = infoFor(judge.id);
  const [value, setValue] = useState(initial);
  const submit = (e) => {
    e.preventDefault();
    const clean = value.trim();
    if (!clean) return;
    if (clean === initial && retry) retry();
    else onSubmit(clean);
  };
  return (
    <section className="connect" style={{ maxWidth: 'none' }}>
      <h2>
        {initial ? 'Revisa tu nickname de ' : 'Conecta tu cuenta de '}
        <span className="gradient-text">{judge.name}</span>
      </h2>
      <p className="muted" style={{ margin: '6px 0 0' }}>{info.tagline}</p>
      <form onSubmit={submit}>
        <input
          className="input lg"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={`${judge.handleLabel}, p. ej. ${judge.handlePlaceholder}`}
          aria-label={`${judge.handleLabel} de ${judge.name}`}
          autoComplete="off"
          spellCheck={false}
          autoFocus
        />
        <button type="submit" className="btn primary lg" disabled={!value.trim()}>
          {initial && value.trim() === initial ? 'Reintentar' : 'Ver mi progreso'}
        </button>
      </form>
      <p className="small muted" style={{ marginBottom: 0 }}>{info.hint} Se guarda solo en este navegador.</p>
    </section>
  );
}

const LEVEL_TEXT = { full: 'Completo', partial: 'Parcial', none: 'No lo publica' };
const LEVEL_ICON = { full: '✓', partial: '~', none: '✕' };
const FEATURE_TEXT = {
  solved: 'Tus problemas aceptados, con buscador y filtro por tema.',
  unsolved: 'Los problemas que intentaste y todavía no resolviste.',
  tags: 'Resueltos y fallos por tema, y tus temas débiles.',
  verdicts: 'En qué fallas más: WA, TLE, RE, MLE…',
  rating: 'Tu rating actual, el máximo y su evolución.',
};

/** Qué se va a ver de este juez una vez conectado. */
function ConnectPreview({ judge }) {
  const info = infoFor(judge.id);
  return (
    <Card title={`Qué vas a ver de ${judge.name}`} subtitle="Depende de lo que el juez publica">
      <ul className="weak-list">
        {Object.entries(FEATURE_LABELS).map(([key, label]) => {
          const level = info.features[key] ?? 'none';
          return (
            <li key={key} className="weak-item" style={{ display: 'flex', gap: 12, alignItems: 'flex-start', opacity: level === 'none' ? 0.6 : 1 }}>
              <span className={`fchip ${level}`} style={{ minWidth: 26, textAlign: 'center', textDecoration: 'none' }} aria-hidden="true">{LEVEL_ICON[level]}</span>
              <span>
                <span className="weak-name">{label}</span> <span className="small muted">· {LEVEL_TEXT[level]}</span>
                <span className="small muted" style={{ display: 'block' }}>{FEATURE_TEXT[key]}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** Nickname en el encabezado: se puede cambiar o desconectar sin salir del juez. */
function HandleControls({ handle, onSetHandle, onRefresh, loading, fetchedAt }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(handle);
  if (editing) {
    return (
      <form
        className="handle-edit"
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim()) onSetHandle(value.trim());
          setEditing(false);
        }}
      >
        <input className="input" value={value} onChange={(e) => setValue(e.target.value)} autoFocus aria-label="Nuevo nickname" spellCheck={false} />
        <button type="submit" className="btn primary small">Guardar</button>
        <button type="button" className="btn ghost small" onClick={() => setEditing(false)}>Cancelar</button>
      </form>
    );
  }
  return (
    <div className="row">
      <span className="small muted">Actualizado {relative(fetchedAt)}</span>
      <button type="button" className="btn small" onClick={onRefresh} disabled={loading}>
        {loading ? 'Actualizando…' : 'Actualizar'}
      </button>
      <button type="button" className="btn small" onClick={() => { setValue(handle); setEditing(true); }}>
        Cambiar nickname
      </button>
      <button type="button" className="btn ghost small" onClick={() => onSetHandle(null)}>
        Desconectar
      </button>
    </div>
  );
}

function PageHead({ judge, children }) {
  return (
    <div className="page-head">
      <div>
        <h1 className="page-title">{judge.name}</h1>
        <div className="page-sub">
          <ExternalLink href={judge.site}>{judge.site.replace(/^https?:\/\//, '').replace(/\/$/, '')}</ExternalLink>
        </div>
      </div>
      {children}
    </div>
  );
}

function JudgeDashboard({ judge, data, result, meta, loading, onRefresh, handle, onSetHandle }) {
  const { profile, stats, capabilities: caps } = data;
  const verdictLabels = meta.verdicts;
  const listRecs = data.recommendations.filter((r) => r.kind === 'list');
  const showExplorer =
    judge.catalog ||
    caps.solved !== 'none' ||
    caps.unsolved === 'full' ||
    caps.unsolved === 'partial' ||
    data.recommendations.length > listRecs.length;
  // Con veredicto binario (LeetCode) no hay desglose útil de fallos.
  const failures = data.verdicts && caps.verdicts !== 'binary' ? failureBreakdown(data.verdicts, verdictLabels) : null;
  const [avatarFailed, setAvatarFailed] = useState(false);
  const topFailure = failures?.items[0];
  const ratingLabel = profile.ratingLabel ?? 'Rating';

  return (
    <div className="stack">
      <PageHead judge={judge}>
        <HandleControls handle={handle} onSetHandle={onSetHandle} onRefresh={onRefresh} loading={loading} fetchedAt={data.fetchedAt} />
      </PageHead>

      {result.status === 'error' && <Notice kind="error" items={`No se pudo actualizar: ${result.error}`} />}

      {/* Perfil */}
      <Card refreshing={loading}>
        <div className="profile-head">
          {profile.avatar && !avatarFailed ? (
            <img className="avatar" src={profile.avatar} alt="" referrerPolicy="no-referrer" onError={() => setAvatarFailed(true)} />
          ) : (
            <div className="avatar placeholder" aria-hidden="true">{profile.handle.slice(0, 1).toUpperCase()}</div>
          )}
          <div className="profile-main">
            <div className="profile-handle">
              <ExternalLink href={profile.url}>{profile.handle}</ExternalLink>
            </div>
            <div className="profile-meta">
              {profile.name && <span>{profile.name}</span>}
              {profile.rank && <span>{profile.rank}</span>}
              {profile.country && <span>{profile.country}</span>}
              {profile.organization && <span>{profile.organization}</span>}
            </div>
          </div>
          {profile.rating != null && (
            <div className="profile-rating">
              <div className="muted small">{ratingLabel}</div>
              <div className="big">{num(profile.rating)}</div>
              {profile.maxRating != null && (
                <div className="muted small">
                  máximo {num(profile.maxRating)}
                  {profile.maxRank ? ` · ${profile.maxRank}` : ''}
                </div>
              )}
            </div>
          )}
        </div>
        {profile.extra?.length > 0 && (
          <div className="extra-list">
            {profile.extra.map((e) => (
              <div key={e.label}>
                <span>{e.label}</span>
                <span>{typeof e.value === 'number' ? num(e.value) : e.value}</span>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Notice items={data.notes} />

      {/* Números principales */}
      <div className="tiles">
        {stats.solved != null && <StatTile label="Problemas resueltos" value={num(stats.solved)} sub={stats.total ? `de ${num(stats.total)} del problemset` : null} />}
        {stats.unsolved != null && <StatTile label="Intentados sin resolver" value={num(stats.unsolved)} sub={caps.unsolved === 'partial' ? 'en tus envíos recientes' : null} />}
        {stats.submissions != null && <StatTile label="Envíos" value={num(stats.submissions)} />}
        {stats.acRate != null && <StatTile label="Envíos aceptados" value={pct(stats.acRate)} sub={caps.verdicts === 'partial' ? 'en la muestra reciente' : null} />}
        {stats.firstTryRate != null && <StatTile label="Resueltos al primer intento" value={pct(stats.firstTryRate)} />}
        {topFailure && <StatTile label="Fallo más común" value={SHORT_VERDICTS.has(topFailure.key) ? topFailure.key : topFailure.label} sub={`${SHORT_VERDICTS.has(topFailure.key) ? `${topFailure.label} · ` : ''}${pct(topFailure.value / failures.failTotal)} de los fallos`} />}
      </div>

      {/* Rating + qué repasar */}
      <div className="grid-2">
        {caps.ratingHistory && data.ratingHistory.length > 0 ? (
          <Card
            title="Evolución del rating"
            subtitle={`${num(data.ratingHistory.length)} concursos`}
            refreshing={loading}
            table={() => <RatingTable points={data.ratingHistory} />}
          >
            <RatingChart points={data.ratingHistory} valueLabel={ratingLabel} />
          </Card>
        ) : (
          <Card title="Evolución del rating" refreshing={loading}>
            <Empty>{caps.ratingHistory === false ? `${judge.name} no publica historial de rating.` : 'Todavía no participaste en concursos con rating.'}</Empty>
          </Card>
        )}
        <Card
          title="Qué repasar"
          subtitle={data.weakTopics.length ? 'Temas donde más fallas o que menos practicaste' : null}
          refreshing={loading}
        >
          <div className="scroll-y" style={{ maxHeight: 400 }}>
          <WeakTopics
            items={data.weakTopics}
            emptyText={
              caps.tags === 'none'
                ? data.tags?.length
                  ? 'Hace falta tu avance por tema para detectarlos (ver aviso arriba).'
                  : `${judge.name} no publica temas por problema, así que no se pueden detectar temas débiles.`
                : 'No hay suficientes datos para detectar temas débiles todavía.'
            }
          />
          </div>
        </Card>
      </div>

      {/* Actividad */}
      {caps.activity && data.activity && Object.keys(data.activity).length > 0 && (
        <Card title="Actividad" subtitle={caps.verdicts === 'partial' ? 'Según tus envíos recientes' : 'Envíos por día'} refreshing={loading}>
          <Heatmap activity={data.activity} />
        </Card>
      )}

      {/* Fallos + dificultad */}
      {(failures || data.difficulty) && (
        <div className="grid-2">
          {failures && (
            <Card
              title="En qué fallas más"
              subtitle={`${num(failures.failTotal)} envíos no aceptados de ${num(failures.total)}${caps.verdicts === 'partial' ? ' (muestra reciente)' : ''}`}
              refreshing={loading}
              table={() => (
                <SimpleTable
                  columns={[
                    { key: 'label', label: 'Veredicto' },
                    { key: 'value', label: 'Envíos', num: true, render: (r) => num(r.value) },
                    { key: 'share', label: '% de fallos', num: true, render: (r) => pct(r.value / failures.failTotal) },
                  ]}
                  rows={failures.items}
                />
              )}
            >
              <FailureBars verdicts={data.verdicts} verdictLabels={verdictLabels} />
              {topFailure && meta.verdictHints[topFailure.key] && <p className="small muted" style={{ marginBottom: 0 }}>{meta.verdictHints[topFailure.key]}</p>}
            </Card>
          )}
          {data.difficulty && (
            <Card
              title="Resueltos por dificultad"
              subtitle={judge.id === 'atcoder' ? 'Por color de dificultad estimada' : judge.id === 'codeforces' ? 'Por rating del problema' : null}
              refreshing={loading}
              table={() => (
                <SimpleTable
                  columns={[
                    { key: 'label', label: 'Dificultad' },
                    { key: 'solved', label: 'Resueltos', num: true, render: (r) => num(r.solved) },
                    ...(data.difficulty.some((d) => d.total) ? [{ key: 'total', label: 'Total', num: true, render: (r) => num(r.total) }] : []),
                  ]}
                  rows={data.difficulty}
                />
              )}
            >
              {data.difficulty.some((d) => d.total) ? (
                <MeterList items={data.difficulty.map((d) => ({ label: d.label, value: d.solved, total: d.total }))} />
              ) : (
                <Columns items={data.difficulty.map((d) => ({ label: d.label, value: d.solved }))} xLabel={judge.id === 'codeforces' ? 'Rating' : 'Dificultad'} />
              )}
            </Card>
          )}
        </div>
      )}

      {/* Temas */}
      {data.tags?.length > 0 && (
        <Card
          title={judge.id === 'atcoder' ? 'Por tipo de problema' : judge.id === 'hackerrank' ? 'Por dominio' : 'Por tema'}
          subtitle={caps.tags === 'full' ? 'Un problema con varios temas cuenta en cada uno' : caps.tags === 'none' ? 'Inicia sesión en CSES para ver tu avance (ver aviso arriba)' : null}
          refreshing={loading}
        >
          <TopicTable tags={data.tags} mode={caps.tags} verdictLabels={verdictLabels} weakTags={data.weakTopics.map((w) => w.tag)} />
        </Card>
      )}

      {/* Problemas: catálogo o tu perfil, con tu estado en cada uno */}
      {showExplorer && (
        <Card
          title="Problemas"
          subtitle={
            judge.catalog
              ? caps.solved === 'none'
                ? `Todo el catálogo de ${judge.name}`
                : `Todo el catálogo de ${judge.name} con tu estado en cada problema`
              : `Los problemas que ${judge.name} publica de tu perfil`
          }
          refreshing={loading}
        >
          <ProblemExplorer judge={judge} data={data} verdictLabels={verdictLabels} />
        </Card>
      )}

      {/* Sugerencias que no son problemas sueltos (listas por tema) */}
      {listRecs.length > 0 && (
        <Card title="Para practicar" subtitle="Listas de problemas de los temas que menos practicaste" refreshing={loading}>
          <Recommendations items={listRecs} />
        </Card>
      )}

      {/* Agrupaciones propias del juez y lenguajes */}
      {(data.groups?.items?.length > 0 || data.languages.length > 0) && (
        <div className="grid-2">
          {data.groups?.items?.length > 0 && (
            <Card title={data.groups.title} subtitle={`${num(data.groups.items.length)} grupos`} refreshing={loading}>
              <div className="scroll-y" style={{ maxHeight: 360 }}>
                <BarList
                  items={data.groups.items.map((g) => ({
                    key: g.label,
                    label: g.label,
                    value: g.solved,
                    tip: (
                      <TipContent
                        value={`${num(g.solved)} resueltos`}
                        label={g.label}
                        lines={[
                          g.unsolved ? `${num(g.unsolved)} sin resolver` : null,
                          g.problems?.length ? g.problems.slice(0, 8).join(', ') + (g.problems.length > 8 ? '…' : '') : null,
                        ]}
                      />
                    ),
                  }))}
                />
              </div>
            </Card>
          )}
          {data.languages.length > 0 && (
            <Card title="Lenguajes" subtitle={judge.id === 'leetcode' ? 'Problemas resueltos por lenguaje' : 'Envíos por lenguaje'} refreshing={loading}>
              <div className="scroll-y" style={{ maxHeight: 360 }}>
                <BarList items={data.languages.map((l) => ({ label: l.name, value: l.count }))} />
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
