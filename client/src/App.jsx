import { useCallback, useEffect, useRef, useState } from 'react';
import { getMeta, getProfile } from './api.js';
import { useHashRoute, useLocalStorage } from './hooks.js';
import { TooltipProvider } from './components/Tooltip.jsx';
import { Notice } from './components/ui.jsx';
import { Home } from './views/Home.jsx';
import { Overview } from './views/Overview.jsx';
import { Contests } from './views/Contests.jsx';
import { JudgeView } from './views/JudgeView.jsx';
import { useContests } from './contests.js';

const NO_JUDGES = [];

export default function App() {
  const [meta, setMeta] = useState(null);
  const [metaError, setMetaError] = useState(null);
  // judgeId -> nickname. Solo se completa cuando el usuario entra a un juez y lo escribe.
  const [handles, setHandles] = useLocalStorage('cp-helper:handles', {});
  const [route, navigate] = useHashRoute('home');
  // judgeId -> { handle, status: 'loading' | 'ok' | 'error', data, error }
  const [results, setResults] = useState({});
  const requested = useRef({});
  const contests = useContests(meta?.judges ?? NO_JUDGES, route === 'contests' || route === 'overview');

  useEffect(() => {
    getMeta().then(setMeta).catch((e) => setMetaError(e.message));
  }, []);

  const load = useCallback(async (judgeId, handle, refresh = false) => {
    requested.current[judgeId] = handle;
    setResults((r) => ({
      ...r,
      // Mientras recarga se conserva lo anterior (si es el mismo usuario) para no "parpadear".
      [judgeId]: { handle, status: 'loading', data: r[judgeId]?.handle === handle ? r[judgeId].data : null, error: null },
    }));
    try {
      const data = await getProfile(judgeId, handle, refresh);
      if (requested.current[judgeId] !== handle) return;
      setResults((r) => ({ ...r, [judgeId]: { handle, status: 'ok', data, error: null } }));
    } catch (e) {
      if (requested.current[judgeId] !== handle) return;
      setResults((r) => ({ ...r, [judgeId]: { ...r[judgeId], handle, status: 'error', error: e.message } }));
    }
  }, []);

  // Carga (o descarta) cada juez cuando cambia su nickname.
  useEffect(() => {
    if (!meta) return;
    for (const j of meta.judges) {
      const handle = handles[j.id];
      if (handle && requested.current[j.id] !== handle) load(j.id, handle);
      if (!handle && requested.current[j.id]) {
        delete requested.current[j.id];
        setResults((r) => {
          const next = { ...r };
          delete next[j.id];
          return next;
        });
      }
    }
  }, [meta, handles, load]);

  const setHandle = (judgeId, handle) => {
    setHandles((h) => {
      const next = { ...h };
      if (handle) next[judgeId] = handle;
      else delete next[judgeId];
      return next;
    });
  };

  const refreshAll = () => {
    for (const j of meta.judges) if (handles[j.id]) load(j.id, handles[j.id], true);
  };

  if (metaError) {
    return (
      <div className="main">
        <Notice kind="error" items={[`${metaError}`, '¿Está corriendo el servidor? Ejecuta "npm run dev" en la carpeta del proyecto.']} />
      </div>
    );
  }
  if (!meta) return <div className="main muted">Cargando…</div>;

  const judge = meta.judges.find((j) => j.id === route);
  const view = route === 'overview' || route === 'contests' ? route : judge ? 'judge' : 'home';
  const connected = meta.judges.filter((j) => handles[j.id]).length;

  return (
    <TooltipProvider>
      <div className="app">
        <nav className="sidebar" aria-label="Navegación">
          <button type="button" className="brand" onClick={() => navigate('home')}>
            <span className="brand-logo" aria-hidden="true">CP</span>
            <span>
              <span className="brand-name gradient-text" style={{ display: 'block' }}>CP Helper</span>
              <span className="brand-sub">Tu progreso en un solo lugar</span>
            </span>
          </button>
          <button type="button" className={`nav-item ${view === 'home' ? 'active' : ''}`} onClick={() => navigate('home')} aria-current={view === 'home' ? 'page' : undefined}>
            <span className="nav-icon" aria-hidden="true">⌂</span>
            <span className="nav-text"><span className="nav-name">Inicio</span></span>
          </button>
          <button type="button" className={`nav-item ${view === 'overview' ? 'active' : ''}`} onClick={() => navigate('overview')} aria-current={view === 'overview' ? 'page' : undefined}>
            <span className="nav-icon" aria-hidden="true">◈</span>
            <span className="nav-text">
              <span className="nav-name">Resumen</span>
              <span className="nav-handle">{connected ? `${connected} ${connected === 1 ? 'juez conectado' : 'jueces conectados'}` : 'sin jueces aún'}</span>
            </span>
          </button>
          <button type="button" className={`nav-item ${view === 'contests' ? 'active' : ''}`} onClick={() => navigate('contests')} aria-current={view === 'contests' ? 'page' : undefined}>
            <span className="nav-icon" aria-hidden="true">◷</span>
            <span className="nav-text">
              <span className="nav-name">Contests</span>
              <span className="nav-handle">calendario de próximos</span>
            </span>
          </button>
          <div className="nav-section">Jueces</div>
          {meta.judges.map((j) => {
            const r = results[j.id];
            const handle = handles[j.id];
            const status = handle ? r?.status ?? 'loading' : 'idle';
            return (
              <button
                key={j.id}
                type="button"
                className={`nav-item ${handle ? 'connected' : ''} ${route === j.id ? 'active' : ''}`}
                onClick={() => navigate(j.id)}
                aria-current={route === j.id ? 'page' : undefined}
                title={r?.error ?? undefined}
              >
                <span className={`status-dot ${status}`} aria-label={{ ok: 'cargado', loading: 'cargando', error: 'error', idle: 'sin conectar' }[status]} />
                <span className="nav-text">
                  <span className="nav-name">{j.name}</span>
                  <span className="nav-handle">{handle ?? 'Conectar →'}</span>
                </span>
              </button>
            );
          })}
          <div className="sidebar-foot">Datos públicos de cada juez · nicknames guardados solo en este navegador</div>
        </nav>

        <main className="main">
          {view === 'home' && <Home meta={meta} handles={handles} results={results} onNavigate={navigate} />}
          {view === 'overview' && <Overview meta={meta} results={results} handles={handles} onNavigate={navigate} onRefreshAll={refreshAll} contests={contests} />}
          {view === 'contests' && <Contests state={contests} />}
          {view === 'judge' && (
            <JudgeView
              key={judge.id}
              judge={judge}
              meta={meta}
              handle={handles[judge.id]}
              result={results[judge.id]}
              onRefresh={() => load(judge.id, handles[judge.id], true)}
              onSetHandle={(h) => setHandle(judge.id, h)}
            />
          )}
        </main>
      </div>
    </TooltipProvider>
  );
}
