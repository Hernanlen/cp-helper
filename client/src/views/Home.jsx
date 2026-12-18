import { FEATURE_LABELS, infoFor } from '../judgeInfo.js';
import { num } from '../format.js';

const STEPS = [
  { title: 'Elige un juez', text: 'Haz clic en cualquiera de los jueces de abajo o del menú lateral.' },
  { title: 'Escribe tu nickname', text: 'Solo se pide la primera vez que entras a ese juez. Se guarda en tu navegador.' },
  { title: 'Mira tu progreso', text: 'Resueltos, pendientes, en qué fallas y qué repasar. Pasa de un juez a otro sin salir de la página.' },
];

const FEATURES = [
  { title: 'Resueltos y pendientes', text: 'Todos tus problemas aceptados y los que intentaste sin resolver, con buscador y filtro por tema.' },
  { title: 'En qué fallas más', text: 'Reparto de tus envíos fallidos por veredicto (WA, TLE, RE, MLE…) y una sugerencia según el más común.' },
  { title: 'Qué repasar', text: 'Temas débiles detectados con tu tasa de fallos, los problemas sin resolver y lo poco que practicaste cada tema.' },
  { title: 'Para practicar', text: 'Problemas que no intentaste, elegidos según tus temas débiles y cerca de tu nivel.' },
  { title: 'Rating y actividad', text: 'Evolución del rating concurso a concurso y un calendario con tus envíos por día.' },
  { title: 'Calendario de contests', text: 'Los próximos concursos de los jueces en tu hora local. Tú eliges qué jueces aparecen y cuáles no.' },
  { title: 'Resumen unificado', text: 'Junta todos tus jueces: los temas se unifican (dp de Codeforces = Dynamic Programming de LeetCode).' },
];

function FeatureChips({ features }) {
  return (
    <span className="feature-chips">
      {Object.entries(FEATURE_LABELS).map(([key, label]) => {
        const level = features[key] ?? 'none';
        return (
          <span key={key} className={`fchip ${level}`} title={level === 'full' ? 'Completo' : level === 'partial' ? 'Parcial' : 'El juez no lo publica'}>
            {label}
          </span>
        );
      })}
    </span>
  );
}

export function Home({ meta, handles, results, onNavigate }) {
  const connected = meta.judges.filter((j) => handles[j.id]);
  const totalSolved = connected.reduce((s, j) => s + (results[j.id]?.data?.stats.solved ?? 0), 0);

  return (
    <div className="stack">
      <section className="home-hero">
        <div className="hero-orb" aria-hidden="true" />
        <h1>
          Toda tu programación competitiva,
          <br />
          <span className="gradient-text">en un solo lugar.</span>
        </h1>
        <p>
          CP Helper reúne tu progreso de {meta.judges.map((j) => j.name).join(', ').replace(/, ([^,]*)$/, ' y $1')}.
          Ves qué resolviste, qué te falta, en qué temas fallas más y qué te conviene repasar, sin abrir cada sitio.
        </p>
        <div className="row">
          <button type="button" className="btn primary lg" onClick={() => document.getElementById('jueces')?.scrollIntoView({ behavior: 'smooth' })}>
            Elegir un juez
          </button>
          {connected.length > 0 && (
            <button type="button" className="btn lg" onClick={() => onNavigate('overview')}>
              Ver mi resumen{totalSolved ? ` · ${num(totalSolved)} resueltos` : ''}
            </button>
          )}
        </div>
      </section>

      <section>
        <h2 className="section-title">Cómo funciona</h2>
        <div className="section-sub">Tres pasos, sin registrarte.</div>
        <div className="grid-3">
          {STEPS.map((s, i) => (
            <div key={s.title} className="step">
              <div className="step-num">{i + 1}</div>
              <h3 style={{ fontSize: 15 }}>{s.title}</h3>
              <div className="muted">{s.text}</div>
            </div>
          ))}
        </div>
      </section>

      <section id="jueces">
        <h2 className="section-title">Jueces</h2>
        <div className="section-sub">Haz clic en uno para conectarlo. Cada juez publica datos distintos; las etiquetas muestran qué se puede ver.</div>
        <div className="judge-grid">
          {meta.judges.map((j) => {
            const info = infoFor(j.id);
            const handle = handles[j.id];
            const status = results[j.id]?.status;
            return (
              <button key={j.id} type="button" className="judge-card" onClick={() => onNavigate(j.id)}>
                <span className="judge-card-top">
                  <span className="judge-card-name">{j.name}</span>
                  {handle && <span className={`status-dot ${status ?? 'loading'}`} aria-hidden="true" />}
                </span>
                <span className="judge-card-desc">{info.tagline}</span>
                <FeatureChips features={info.features} />
                <span className="judge-card-cta">{handle ? `Conectado como ${handle} →` : 'Conectar →'}</span>
              </button>
            );
          })}
        </div>
        <div className="legend-line">
          <span><span className="fchip full">Completo</span></span>
          <span><span className="fchip partial">Parcial</span></span>
          <span><span className="fchip none">No disponible</span></span>
        </div>
      </section>

      <section>
        <h2 className="section-title">Qué analiza</h2>
        <div className="section-sub">Lo que obtienes por cada juez conectado.</div>
        <div className="grid-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="feature">
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="grid-2">
        <div className="feature">
          <h3>Cómo detecta tus temas débiles</h3>
          <p>
            En jueces con envíos por tema (Codeforces, AtCoder, JV UMSA) combina tu porcentaje de envíos fallidos (45 %), la
            proporción de problemas sin resolver (35 %) y lo poco que practicaste ese tema frente a los demás (20 %).
            En jueces que solo dan conteos (LeetCode, CSES, HackerRank) usa el % completado o tu mediana por tema.
            Cada tema muestra el motivo, para que sepas por qué aparece.
          </p>
        </div>
        <div className="feature">
          <h3>Tus datos</h3>
          <p>
            Los nicknames se guardan solo en este navegador. El servidor consulta los datos públicos de cada juez,
            los guarda unos minutos en caché para no saturarlos y nunca te pide contraseñas.
          </p>
        </div>
      </section>
    </div>
  );
}
