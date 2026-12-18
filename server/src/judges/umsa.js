// JV UMSA: "Juez Virtual Patito" de la Carrera de Informática de la UMSA (https://jv.umsa.bo/oj/).
// Usa los mismos datos que su propia web:
//   - ranklist.php?api=true          → usuario, resueltos y envíos totales (incluye concursos)
//   - problemset.php?api=true&user_id → los ~1600 problemas públicos con tus aceptados (ac) y fallos (wa)
//   - status.php?user_id             → tus últimos 200 envíos con veredicto (el juez no pagina más)
import * as cheerio from 'cheerio';
import { request, getJson, JudgeError, userNotFound } from '../lib/http.js';
import { cached, MINUTE } from '../lib/cache.js';
import { analyzeSubmissions, weakTopicsFromSubmissions, withCanonical, slimProblem } from '../lib/analysis.js';
import { buildResult } from './base.js';
import { parseUmsa } from '../lib/contests.js';

const SITE = 'https://jv.umsa.bo/oj';
const problemUrl = (id) => `${SITE}/problem.php?id=${id}`;

const VERDICTS = {
  'accepted': 'AC',
  'wrong answer': 'WA',
  'presentation error': 'PE',
  'time limit exceed': 'TLE',
  'time limit exceeded': 'TLE',
  'memory limit exceed': 'MLE',
  'memory limit exceeded': 'MLE',
  'runtime error': 'RE',
  'compile error': 'CE',
  'compilation error': 'CE',
  'output limit exceed': 'OTHER',
  'output limit exceeded': 'OTHER',
};
// "Test Running Done" es una prueba con los ejemplos, no un envío calificado; lo demás está en cola.
const NOT_GRADED = /test running|pending|compiling|running|judging|waiting|rejudg/i;

// Etiquetas que indican nivel, no tema: no sirven como "tema débil".
const LEVEL_TAGS = new Set(['muy fácil', 'principiante', 'trivial', 'imprimir', 'suma', 'fácil', 'intermedio', 'difícil']);

export const parseTags = (tags) => (tags ? tags.split(',').map((t) => t.trim()).filter(Boolean) : []);

/** "2026-03-14 18:08:25" en hora de Bolivia (UTC-4) → unix en segundos. */
export function parseUmsaTime(text) {
  const m = /(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2})/.exec(text ?? '');
  return m ? Math.floor(Date.parse(`${m[1]}T${m[2]}-04:00`) / 1000) : null;
}

export function verdictFrom(text) {
  const t = (text ?? '').replace(/\s+/g, ' ').trim();
  if (!t || NOT_GRADED.test(t)) return null;
  return VERDICTS[t.toLowerCase()] ?? 'OTHER';
}

async function ranklist() {
  return cached('umsa:ranklist', 30 * MINUTE, async () => (await getJson(`${SITE}/ranklist.php?api=true&scope=all`, { timeout: 60000 })).data ?? []);
}

async function problemset(userId = '') {
  const body = await getJson(`${SITE}/problemset.php?api=true&user_id=${encodeURIComponent(userId)}`, { timeout: 60000 });
  return body.data ?? [];
}

/** Últimos 200 envíos del usuario, leídos de la tabla de status.php. */
async function recentSubmissions(userId) {
  const res = await request(`${SITE}/status.php?user_id=${encodeURIComponent(userId)}`, { timeout: 60000 });
  if (!res.ok) throw new JudgeError(`JV UMSA respondió HTTP ${res.status}.`);
  const $ = cheerio.load(res.text);
  const out = [];
  $('table tbody tr').each((_, tr) => {
    const td = $(tr).children('td');
    if (td.length < 9) return;
    const cell = (i) => $(td[i]).text().replace(/\s+/g, ' ').trim();
    const problemId = /id=(\d+)/.exec($(td[2]).find('a').attr('href') ?? '')?.[1] ?? cell(2);
    out.push({
      runId: Number(cell(0)),
      user: cell(1),
      problemId: Number(problemId),
      language: cell(3) || null,
      verdict: verdictFrom(cell(4)),
      time: parseUmsaTime(cell(8)),
    });
  });
  return out;
}

async function fetchCatalog() {
  const rows = await problemset('');
  return {
    popularityLabel: 'Envíos aceptados',
    popularityTitle: 'Cuántos envíos aceptados tiene el problema en el juez',
    problems: rows.map((r) => ({
      id: String(r.problem_id),
      name: r.title,
      url: problemUrl(r.problem_id),
      tags: parseTags(r.tags),
      difficulty: null,
      solvedCount: r.accepted ?? 0,
      order: r.problem_id,
    })),
  };
}

function recommend(rows, weakTopics) {
  // Sin dificultad publicada: se usa la cantidad de aceptados como indicador de "accesible".
  const fresh = rows.filter((r) => !r.ac && !r.wa).sort((a, b) => (b.accepted ?? 0) - (a.accepted ?? 0));
  const picks = [];
  const used = new Set();
  const take = (r, reason) => {
    used.add(r.problem_id);
    picks.push({ id: String(r.problem_id), name: r.title, url: problemUrl(r.problem_id), difficulty: null, tags: parseTags(r.tags), reason });
  };
  for (const weak of weakTopics.slice(0, 3)) {
    fresh.filter((r) => !used.has(r.problem_id) && parseTags(r.tags).includes(weak.tag)).slice(0, 4).forEach((r) => take(r, `Refuerza «${weak.tag}»`));
  }
  fresh
    .filter((r) => !used.has(r.problem_id))
    .slice(0, Math.max(0, 15 - picks.length))
    .forEach((r) => take(r, `Muy resuelto por otros (${r.accepted} aceptados) y aún no lo intentaste`));
  return picks;
}

async function fetchProfile(rawUser) {
  const wanted = String(rawUser).trim();
  const [rank, recent] = await Promise.all([ranklist(), recentSubmissions(wanted)]);
  const position = rank.findIndex((r) => r.user_id.toLowerCase() === wanted.toLowerCase());
  const entry = position >= 0 ? rank[position] : null;
  // El ranking omite a quien no resolvió nada; si además no tiene envíos, no existe (o nunca envió).
  if (!entry && !recent.length) throw userNotFound('JV UMSA', wanted);
  const userId = entry?.user_id ?? recent[0].user;
  const rows = await problemset(userId);

  // Muestra reciente: veredictos, actividad, lenguajes y fechas.
  const byId = new Map(rows.map((r) => [r.problem_id, r]));
  const graded = recent.filter((s) => s.verdict && s.time);
  const sample = analyzeSubmissions(
    graded.map((s) => {
      const r = byId.get(s.problemId);
      return {
        key: String(s.problemId),
        verdict: s.verdict,
        time: s.time,
        language: s.language,
        problem: { id: String(s.problemId), name: r?.title ?? `Problema ${s.problemId}`, url: problemUrl(s.problemId), tags: parseTags(r?.tags), difficulty: null },
      };
    }),
  );
  const fromSample = new Map([...sample.solved, ...sample.unsolved].map((p) => [p.id, p]));

  // Estado completo por problema, desde el problemario.
  const solved = [];
  const unsolved = [];
  for (const r of rows) {
    if (!r.ac && !r.wa) continue;
    const s = fromSample.get(String(r.problem_id));
    const problem = {
      id: String(r.problem_id),
      name: r.title,
      url: problemUrl(r.problem_id),
      tags: parseTags(r.tags),
      difficulty: null,
      attempts: r.ac + r.wa,
      solvedAt: r.ac > 0 ? s?.solvedAt ?? null : null,
      lastTime: s?.lastTime ?? null,
      lastVerdict: r.ac > 0 ? 'AC' : s?.lastVerdict ?? 'NOT_AC',
    };
    (r.ac > 0 ? solved : unsolved).push(problem);
  }
  const recency = (p) => p.solvedAt ?? p.lastTime ?? 0;
  solved.sort((a, b) => recency(b) - recency(a));
  unsolved.sort((a, b) => recency(b) - recency(a));

  // Temas: solo una parte de los problemas tiene etiquetas, pero con aceptados y fallos por tema.
  const tagMap = new Map();
  for (const r of rows) {
    if (!r.ac && !r.wa) continue;
    for (const tag of parseTags(r.tags)) {
      const t = tagMap.get(tag) ?? { tag, solved: 0, unsolved: 0, submissions: 0, failed: 0, verdicts: {} };
      if (r.ac > 0) t.solved++;
      else t.unsolved++;
      t.submissions += r.ac + r.wa;
      t.failed += r.wa;
      tagMap.set(tag, t);
    }
  }
  const tags = [...tagMap.values()]
    .map((t) => withCanonical({ ...t, failRate: t.submissions ? t.failed / t.submissions : 0, topVerdict: null }))
    .sort((a, b) => b.solved - a.solved || b.unsolved - a.unsolved);
  const weakTopics = weakTopicsFromSubmissions(tags.filter((t) => !LEVEL_TAGS.has(t.tag.toLowerCase())));

  const totalAc = rows.reduce((s, r) => s + (r.ac ?? 0), 0);
  const totalWa = rows.reduce((s, r) => s + (r.wa ?? 0), 0);
  const cleanSolves = rows.filter((r) => r.ac > 0 && !r.wa).length;
  const taggedShare = rows.length ? rows.filter((r) => r.tags).length / rows.length : 0;

  return buildResult('umsa', userId, {
    profile: {
      handle: userId,
      name: entry?.nick && entry.nick !== userId ? entry.nick : null,
      avatar: null,
      url: `${SITE}/status.php?user_id=${encodeURIComponent(userId)}`,
      rating: null,
      maxRating: null,
      rank: entry ? `Puesto ${position + 1} de ${rank.length}` : 'Sin problemas resueltos aún',
      country: null,
      organization: null,
      extra: [
        { label: 'Resueltos según el ranking', value: entry?.solved ?? 0 },
        { label: 'Envíos según el ranking', value: entry?.submit ?? recent.length },
        { label: 'Problemas públicos', value: rows.length },
      ],
    },
    capabilities: { solved: 'full', unsolved: 'full', tags: 'full', verdicts: 'partial', ratingHistory: false, activity: true },
    notes: [
      'Resueltos e intentados vienen del problemario público. El ranking del juez también cuenta problemas de concursos, por eso su total puede ser mayor.',
      `Veredictos, actividad y lenguajes: según tus últimos ${recent.length} envíos (el juez no publica más).`,
      `Solo ${Math.round(taggedShare * 100)}% de los problemas tiene temas asignados; los temas débiles se calculan con esos.`,
    ],
    stats: {
      solved: solved.length,
      unsolved: unsolved.length,
      attempted: solved.length + unsolved.length,
      submissions: entry?.submit ?? totalAc + totalWa,
      acRate: totalAc + totalWa ? totalAc / (totalAc + totalWa) : null,
      firstTryRate: solved.length ? cleanSolves / solved.length : null,
    },
    solved: solved.map(slimProblem),
    unsolved: unsolved.map(slimProblem),
    verdicts: sample.verdicts,
    tags,
    activity: sample.activity,
    languages: sample.languages,
    weakTopics,
    recommendations: recommend(rows, weakTopics),
  });
}

async function fetchContests() {
  const res = await request(`${SITE}/contest.php`);
  if (!res.ok) throw new JudgeError(`JV UMSA respondió HTTP ${res.status}.`);
  return parseUmsa(res.text);
}

export default {
  id: 'umsa',
  name: 'JV UMSA',
  site: 'https://jv.umsa.bo/oj/',
  handleLabel: 'Usuario',
  handlePlaceholder: 'tu_usuario',
  fetchProfile,
  fetchCatalog,
  fetchContests,
};
