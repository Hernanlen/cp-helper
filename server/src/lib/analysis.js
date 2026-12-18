// Motor de análisis común: a partir de envíos normalizados (o de conteos por tema)
// calcula resueltos, intentados sin resolver, veredictos, temas, actividad y
// temas débiles. Lo usan todos los conectores para que las métricas signifiquen
// lo mismo en cada juez.
import { canonicalTopic, topicLabel } from './topics.js';

export const VERDICT_LABELS = {
  AC: 'Aceptado',
  WA: 'Respuesta incorrecta',
  TLE: 'Tiempo límite excedido',
  MLE: 'Memoria excedida',
  RE: 'Error en ejecución',
  CE: 'Error de compilación',
  PE: 'Error de presentación',
  HACKED: 'Hackeado',
  PARTIAL: 'Parcial',
  NOT_AC: 'No aceptado (sin detalle)',
  OTHER: 'Otro',
};

// Qué sugerir según el veredicto que más se repite en un tema.
export const VERDICT_HINTS = {
  WA: 'Predominan las respuestas incorrectas: revisa casos borde y prueba la idea con casos pequeños antes de enviar.',
  TLE: 'Predominan los TLE: revisa la complejidad y busca un enfoque más eficiente (precálculo, mejor estructura de datos).',
  MLE: 'Predominan los MLE: reduce memoria (arreglos más compactos, DP con menos estados o por capas).',
  RE: 'Predominan los errores de ejecución: cuida índices fuera de rango, overflow, divisiones por cero y recursión profunda.',
  PE: 'Errores de presentación: revisa el formato exacto de salida.',
  HACKED: 'Te hackean soluciones: piensa en casos extremos y en tests anti-hash / anti-quicksort.',
  PARTIAL: 'Soluciones parciales: te falta la idea para las subtareas grandes.',
};

// Veredictos que no dicen nada del tema (un error de compilación no es culpa de la DP).
const IGNORED_FOR_TOPICS = new Set(['CE', 'OTHER']);

export const pct = (x) => `${Math.round(x * 100)}%`;

export function dayKey(unixSeconds) {
  return new Date(unixSeconds * 1000).toISOString().slice(0, 10);
}

function bump(obj, key, by = 1) {
  obj[key] = (obj[key] ?? 0) + by;
}

function topKey(obj) {
  let best = null;
  for (const [key, n] of Object.entries(obj)) if (best === null || n > obj[best]) best = key;
  return best;
}

export function toSortedList(counts) {
  return Object.entries(counts)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);
}

/**
 * Analiza una lista de envíos normalizados:
 *   { key, verdict, time, language, problem: { id, name, url, tags, difficulty, contest } }
 * `verdict` usa las claves de VERDICT_LABELS; `time` es unix en segundos.
 */
export function analyzeSubmissions(submissions) {
  const sorted = [...submissions].sort((a, b) => a.time - b.time);
  const problems = new Map();
  const verdicts = {};
  const languages = {};
  const activity = {};

  for (const sub of sorted) {
    bump(verdicts, sub.verdict);
    if (sub.language) bump(languages, sub.language);
    bump(activity, dayKey(sub.time));

    let p = problems.get(sub.key);
    if (!p) {
      p = { ...sub.problem, tags: sub.problem.tags ?? [], attempts: 0, verdicts: {}, solvedAt: null, attemptsToAC: null, lastVerdict: null, lastTime: null };
      problems.set(sub.key, p);
    }
    p.attempts++;
    bump(p.verdicts, sub.verdict);
    p.lastVerdict = sub.verdict;
    p.lastTime = sub.time;
    if (sub.verdict === 'AC' && !p.solvedAt) {
      p.solvedAt = sub.time;
      p.attemptsToAC = p.attempts;
    }
  }

  const all = [...problems.values()];
  const solved = all.filter((p) => p.solvedAt).sort((a, b) => b.solvedAt - a.solvedAt);
  const unsolved = all.filter((p) => !p.solvedAt).sort((a, b) => b.lastTime - a.lastTime);
  const acSubmissions = verdicts.AC ?? 0;
  const firstTry = solved.filter((p) => p.attemptsToAC === 1).length;

  return {
    solved,
    unsolved,
    verdicts,
    languages: toSortedList(languages),
    activity,
    tags: tagStats(all),
    stats: {
      solved: solved.length,
      unsolved: unsolved.length,
      attempted: all.length,
      submissions: sorted.length,
      acRate: sorted.length ? acSubmissions / sorted.length : null,
      firstTryRate: solved.length ? firstTry / solved.length : null,
    },
  };
}

function tagStats(problems) {
  const byTag = new Map();
  for (const p of problems) {
    for (const tag of p.tags) {
      const t = byTag.get(tag) ?? { tag, solved: 0, unsolved: 0, submissions: 0, failed: 0, verdicts: {} };
      if (p.solvedAt) t.solved++;
      else t.unsolved++;
      for (const [verdict, n] of Object.entries(p.verdicts)) {
        if (IGNORED_FOR_TOPICS.has(verdict)) continue;
        t.submissions += n;
        if (verdict !== 'AC') {
          t.failed += n;
          bump(t.verdicts, verdict, n);
        }
      }
      byTag.set(tag, t);
    }
  }
  return [...byTag.values()]
    .map((t) => withCanonical({ ...t, failRate: t.submissions ? t.failed / t.submissions : 0, topVerdict: topKey(t.verdicts) }))
    .sort((a, b) => b.solved - a.solved || b.unsolved - a.unsolved);
}

export function withCanonical(entry) {
  const canonical = canonicalTopic(entry.tag);
  return { ...entry, canonical, canonicalLabel: canonical ? topicLabel(canonical) : null };
}

/**
 * Temas débiles cuando hay envíos por tema (Codeforces, AtCoder, VJudge enriquecido).
 * Puntaje = 45% tasa de fallos + 35% proporción sin resolver + 20% poca práctica relativa.
 */
export function weakTopicsFromSubmissions(tags, { limit = 6 } = {}) {
  const eligible = tags.filter((t) => t.solved + t.unsolved >= 2 && t.submissions >= 3);
  if (!eligible.length) return [];
  const maxSolved = Math.max(1, ...eligible.map((t) => t.solved));
  const totalSubs = eligible.reduce((s, t) => s + t.submissions, 0);
  const avgFail = totalSubs ? eligible.reduce((s, t) => s + t.failed, 0) / totalSubs : 0;

  return eligible
    .map((t) => {
      const tried = t.solved + t.unsolved;
      const unsolvedRatio = t.unsolved / tried;
      const lowPractice = 1 - Math.sqrt(t.solved / maxSolved);
      const score = 0.45 * t.failRate + 0.35 * unsolvedRatio + 0.2 * lowPractice;
      const reasons = [];
      if (t.failRate >= Math.max(0.35, avgFail * 1.15)) {
        reasons.push(`${pct(t.failRate)} de envíos fallidos (tu promedio es ${pct(avgFail)})`);
      }
      if (t.unsolved >= 1 && unsolvedRatio >= 0.2) {
        reasons.push(`${t.unsolved} intentado${t.unsolved === 1 ? '' : 's'} sin resolver`);
      }
      if (lowPractice >= 0.7) {
        reasons.push(`Solo ${t.solved} resuelto${t.solved === 1 ? '' : 's'}: de tus temas menos practicados`);
      }
      return {
        tag: t.tag,
        canonical: t.canonical,
        canonicalLabel: t.canonicalLabel,
        score: Math.round(score * 100) / 100,
        reasons,
        hint: VERDICT_HINTS[t.topVerdict] ?? null,
        solved: t.solved,
        unsolved: t.unsolved,
        failRate: t.failRate,
      };
    })
    .filter((w) => w.reasons.length > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/**
 * Temas débiles cuando solo hay conteos (LeetCode, CSES, HackerRank).
 * Con `total` conocido se usa el % completado; sin él, se compara contra tu mediana.
 */
export function weakTopicsFromCoverage(items, { limit = 6, minTotal = 3 } = {}) {
  const withTotal = items.filter((i) => Number.isFinite(i.total) && i.total >= minTotal);
  if (withTotal.length) {
    return withTotal
      .filter((i) => i.solved < i.total)
      .map((i) => {
        const completion = i.solved / i.total;
        return {
          tag: i.tag,
          canonical: i.canonical ?? null,
          canonicalLabel: i.canonicalLabel ?? null,
          score: Math.round((1 - completion) * 100) / 100,
          reasons: [`${i.solved} de ${i.total} completados (${pct(completion)})`],
          hint: null,
          solved: i.solved,
          link: i.link ?? null,
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }

  const counts = items.map((i) => i.solved).sort((a, b) => a - b);
  if (!counts.length) return [];
  const median = counts[Math.floor(counts.length / 2)];
  return items
    .filter((i) => i.solved <= median * 0.5)
    .sort((a, b) => a.solved - b.solved)
    .slice(0, limit)
    .map((i) => ({
      tag: i.tag,
      canonical: i.canonical ?? null,
      canonicalLabel: i.canonicalLabel ?? null,
      score: median ? Math.round((1 - i.solved / median) * 100) / 100 : 1,
      reasons: [
        i.solved === 0
          ? 'Tu perfil no registra problemas resueltos de este tema'
          : `Solo ${i.solved} resuelto${i.solved === 1 ? '' : 's'}; tu mediana en temas clave es ${median}`,
      ],
      hint: null,
      solved: i.solved,
      link: i.link ?? null,
    }));
}

/** Cuenta resueltos por banda de dificultad. `bands` = [{ label, min, max }]. */
export function difficultyBands(solved, bands) {
  return bands.map((b) => ({
    label: b.label,
    solved: solved.filter((p) => p.difficulty != null && p.difficulty >= b.min && p.difficulty < b.max).length,
  }));
}

/** Quita campos internos para que la respuesta sea más liviana. */
export function slimProblem(p) {
  return {
    id: p.id,
    name: p.name,
    url: p.url,
    tags: p.tags ?? [],
    difficulty: p.difficulty ?? null,
    contest: p.contest ?? null,
    attempts: p.attempts ?? null,
    solvedAt: p.solvedAt ?? null,
    lastVerdict: p.lastVerdict ?? null,
    lastTime: p.lastTime ?? null,
    verdicts: p.verdicts ?? null,
  };
}
