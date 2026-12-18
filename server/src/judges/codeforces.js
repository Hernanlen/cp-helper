// Codeforces: API pública oficial (https://codeforces.com/apiHelp).
// Es el juez más completo: todos los envíos con veredicto, temas (tags) y dificultad.
import { request, JudgeError, userNotFound, sleep } from '../lib/http.js';
import { cached, DAY } from '../lib/cache.js';
import { analyzeSubmissions, weakTopicsFromSubmissions, difficultyBands, slimProblem } from '../lib/analysis.js';
import { buildResult, formatDate } from './base.js';

const API = 'https://codeforces.com/api';

const VERDICTS = {
  OK: 'AC',
  WRONG_ANSWER: 'WA',
  TIME_LIMIT_EXCEEDED: 'TLE',
  IDLENESS_LIMIT_EXCEEDED: 'TLE',
  MEMORY_LIMIT_EXCEEDED: 'MLE',
  RUNTIME_ERROR: 'RE',
  COMPILATION_ERROR: 'CE',
  PRESENTATION_ERROR: 'PE',
  CHALLENGED: 'HACKED',
  PARTIAL: 'PARTIAL',
};

async function call(method, params, handle) {
  // lang=en: sin él, la API responde en ruso según desde dónde se la consulte (pasa desde Vercel).
  const url = `${API}/${method}?${new URLSearchParams({ ...params, lang: 'en' })}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await request(url);
    let body;
    try {
      body = JSON.parse(res.text);
    } catch {
      throw new JudgeError(`Codeforces respondió algo inesperado (HTTP ${res.status}).`);
    }
    if (body.status === 'OK') return body.result;
    const comment = body.comment ?? '';
    if (/not found/i.test(comment)) throw userNotFound('Codeforces', handle);
    if (/limit exceeded/i.test(comment)) {
      await sleep(2500);
      continue;
    }
    throw new JudgeError(`Codeforces: ${comment || 'error desconocido'}`);
  }
  throw new JudgeError('Codeforces: límite de llamadas excedido, intenta en unos segundos.', { status: 503, code: 'RATE_LIMITED' });
}

export const problemKey = (p) => (p.contestId ? `${p.contestId}${p.index}` : `${p.problemsetName ?? 'x'}-${p.index}`);

export function problemUrl(p) {
  if (!p.contestId) return `https://codeforces.com/problemsets/${p.problemsetName}/problem/99999/${p.index}`;
  const section = p.contestId >= 100000 ? 'gym' : 'contest';
  return `https://codeforces.com/${section}/${p.contestId}/problem/${p.index}`;
}

const cleanTags = (tags = []) => tags.filter((t) => !t.startsWith('*'));

/** Todo el problemset (≈10k problemas), cacheado 1 día en disco. Lo usan las recomendaciones y VJudge. */
export async function problemset() {
  return cached(
    'codeforces:problemset',
    DAY,
    async () => {
      const result = await call('problemset.problems', {}, '');
      const solvedCount = new Map(result.problemStatistics.map((s) => [problemKey(s), s.solvedCount]));
      return result.problems.map((p) => ({
        key: problemKey(p),
        name: p.name,
        contestId: p.contestId,
        index: p.index,
        rating: p.rating ?? null,
        tags: p.tags,
        solvedCount: solvedCount.get(problemKey(p)) ?? 0,
      }));
    },
    { disk: true },
  );
}

const RATING_BANDS = [];
for (let r = 800; r <= 3500; r += 100) RATING_BANDS.push({ label: String(r), min: r, max: r + 100 });

const round100 = (x) => Math.round(x / 100) * 100;

async function recommend(analysis, info, weakTopics) {
  let all;
  try {
    all = await problemset();
  } catch {
    return [];
  }
  const done = new Set([...analysis.solved, ...analysis.unsolved].map((p) => p.id));
  const ratings = analysis.solved.map((p) => p.difficulty).filter(Boolean).sort((a, b) => a - b);
  const base = round100(info.rating ?? (ratings.length ? ratings[Math.floor(ratings.length * 0.75)] : 800));
  const lo = Math.max(800, base - 100);
  const hi = base + 300;
  const pool = all
    .filter((p) => p.rating && p.rating >= lo && p.rating <= hi && p.contestId < 100000 && !done.has(p.key) && !p.tags.includes('*special'))
    .sort((a, b) => b.solvedCount - a.solvedCount);

  const picks = [];
  const used = new Set();
  const take = (p, reason) => {
    used.add(p.key);
    picks.push({
      id: p.key,
      name: p.name,
      url: problemUrl(p),
      difficulty: p.rating,
      tags: cleanTags(p.tags),
      reason,
    });
  };

  for (const weak of weakTopics.slice(0, 3)) {
    pool.filter((p) => !used.has(p.key) && p.tags.includes(weak.tag)).slice(0, 4).forEach((p) => take(p, `Refuerza «${weak.tag}»`));
  }
  pool
    .filter((p) => !used.has(p.key) && p.rating >= base && p.rating <= base + 200)
    .slice(0, Math.max(0, 15 - picks.length))
    .forEach((p) => take(p, 'Práctica a tu nivel'));
  return picks;
}

/** Catálogo completo del problemset (sin concursos especiales) para el explorador de problemas. */
async function fetchCatalog() {
  const all = await problemset();
  return {
    problems: all
      .filter((p) => !p.tags.includes('*special'))
      .map((p) => ({
        id: p.key,
        name: p.name,
        url: problemUrl(p),
        tags: cleanTags(p.tags),
        difficulty: p.rating,
        solvedCount: p.solvedCount,
        order: p.contestId,
      })),
  };
}

async function fetchProfile(handle) {
  const [info] = await call('user.info', { handles: handle }, handle);
  const ratingChanges = await call('user.rating', { handle: info.handle }, handle);
  const status = await call('user.status', { handle: info.handle }, handle);

  const submissions = status
    .filter((s) => s.verdict && s.verdict !== 'TESTING')
    .map((s) => {
      const key = problemKey(s.problem);
      return {
        key,
        verdict: VERDICTS[s.verdict] ?? 'OTHER',
        time: s.creationTimeSeconds,
        language: s.programmingLanguage,
        problem: {
          id: key,
          name: s.problem.name,
          url: problemUrl(s.problem),
          tags: cleanTags(s.problem.tags),
          difficulty: s.problem.rating ?? null,
          contest: s.problem.contestId ?? null,
        },
      };
    });

  const analysis = analyzeSubmissions(submissions);
  const weakTopics = weakTopicsFromSubmissions(analysis.tags);
  const unrated = analysis.solved.filter((p) => p.difficulty == null).length;

  return buildResult('codeforces', info.handle, {
    profile: {
      handle: info.handle,
      name: [info.firstName, info.lastName].filter(Boolean).join(' ') || null,
      avatar: info.titlePhoto ?? info.avatar ?? null,
      url: `https://codeforces.com/profile/${info.handle}`,
      rating: info.rating ?? null,
      maxRating: info.maxRating ?? null,
      rank: info.rank ?? 'sin rating',
      maxRank: info.maxRank ?? null,
      country: info.country ?? null,
      organization: info.organization ?? null,
      extra: [
        { label: 'Contribución', value: info.contribution },
        { label: 'Seguidores', value: info.friendOfCount },
        { label: 'Registrado', value: formatDate(info.registrationTimeSeconds) },
        { label: 'Concursos con rating', value: ratingChanges.length },
      ],
    },
    capabilities: { solved: 'full', unsolved: 'full', tags: 'full', verdicts: 'full', ratingHistory: true, activity: true },
    notes: unrated ? [`${unrated} problemas resueltos no tienen dificultad asignada (gym, concursos especiales o muy recientes).`] : [],
    stats: analysis.stats,
    solved: analysis.solved.map(slimProblem),
    unsolved: analysis.unsolved.map(slimProblem),
    verdicts: analysis.verdicts,
    tags: analysis.tags,
    difficulty: difficultyBands(analysis.solved, RATING_BANDS).filter((b, i, arr) => b.solved > 0 || arr.slice(i).some((x) => x.solved > 0)),
    ratingHistory: ratingChanges.map((r) => ({
      time: r.ratingUpdateTimeSeconds,
      rating: r.newRating,
      delta: r.newRating - r.oldRating,
      contest: r.contestName,
      rank: r.rank,
      url: `https://codeforces.com/contest/${r.contestId}`,
    })),
    activity: analysis.activity,
    languages: analysis.languages,
    weakTopics,
    recommendations: await recommend(analysis, info, weakTopics),
  });
}

async function fetchContests() {
  const list = await call('contest.list', { gym: 'false' });
  return list
    .filter((c) => c.phase !== 'FINISHED' && c.startTimeSeconds)
    .map((c) => ({ id: c.id, name: c.name, url: `https://codeforces.com/contests/${c.id}`, start: c.startTimeSeconds, end: c.startTimeSeconds + c.durationSeconds }));
}

export default {
  id: 'codeforces',
  name: 'Codeforces',
  site: 'https://codeforces.com',
  handleLabel: 'Handle',
  handlePlaceholder: 'tourist',
  fetchProfile,
  fetchCatalog,
  fetchContests,
};
