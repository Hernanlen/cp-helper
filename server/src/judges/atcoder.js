// AtCoder: perfil e historial de rating desde atcoder.jp, envíos y dificultades
// estimadas desde AtCoder Problems (kenkoooo.com, API comunitaria).
// AtCoder no clasifica problemas por tema: se agrupan por tipo de concurso y letra (ABC-D, ARC-B...).
import * as cheerio from 'cheerio';
import { request, getJson, JudgeError, userNotFound } from '../lib/http.js';
import { cached, DAY } from '../lib/cache.js';
import { analyzeSubmissions, weakTopicsFromSubmissions, difficultyBands, slimProblem } from '../lib/analysis.js';
import { buildResult } from './base.js';
import { parseAtcoder } from '../lib/contests.js';

const KENKOOOO = 'https://kenkoooo.com/atcoder';

const VERDICTS = { AC: 'AC', WA: 'WA', TLE: 'TLE', MLE: 'MLE', RE: 'RE', CE: 'CE' };
const PENDING = new Set(['WJ', 'WR', 'Judging']);

export const COLOR_BANDS = [
  { label: 'Gris', min: -Infinity, max: 400 },
  { label: 'Marrón', min: 400, max: 800 },
  { label: 'Verde', min: 800, max: 1200 },
  { label: 'Cian', min: 1200, max: 1600 },
  { label: 'Azul', min: 1600, max: 2000 },
  { label: 'Amarillo', min: 2000, max: 2400 },
  { label: 'Naranja', min: 2400, max: 2800 },
  { label: 'Rojo', min: 2800, max: Infinity },
];

export const colorName = (rating) => (rating == null ? null : COLOR_BANDS.find((b) => rating >= b.min && rating < b.max).label);

// AtCoder Problems "aplana" las dificultades bajas para que no sean negativas.
export const clipDifficulty = (d) => (d >= 400 ? Math.round(d) : Math.round(400 / Math.exp((400 - d) / 400)));

export function contestGroup(problemId) {
  const m = /^(abc|arc|agc|ahc)\d+/i.exec(problemId);
  return m ? m[1].toUpperCase() : 'Otros';
}

export function groupTag(problemId, index) {
  const group = contestGroup(problemId);
  if (group === 'Otros' || group === 'AHC') return group;
  // Entre ABC233 y ABC318 el problema H se llamó "Ex".
  return `${group}-${index === 'Ex' ? 'H' : index}`;
}

async function problemIndex() {
  return cached(
    'atcoder:problems',
    DAY,
    async () => {
      const [problems, models] = await Promise.all([
        getJson(`${KENKOOOO}/resources/problems.json`, { timeout: 60000 }),
        getJson(`${KENKOOOO}/resources/problem-models.json`, { timeout: 60000 }),
      ]);
      const index = {};
      for (const p of problems) {
        const model = models[p.id];
        index[p.id] = {
          name: p.name ?? p.title,
          contest: p.contest_id,
          index: p.problem_index,
          difficulty: model && model.difficulty != null && !model.is_experimental ? clipDifficulty(model.difficulty) : null,
        };
      }
      return index;
    },
    { disk: true },
  );
}

async function allSubmissions(user) {
  const out = [];
  let from = 0;
  for (let page = 0; page < 80; page++) {
    const batch = await getJson(
      `${KENKOOOO}/atcoder-api/v3/user/submissions?user=${encodeURIComponent(user)}&from_second=${from}`,
    );
    out.push(...batch);
    if (batch.length < 500) break;
    from = Math.max(...batch.map((s) => s.epoch_second)) + 1;
  }
  return out;
}

async function scrapeProfile(user) {
  const res = await request(`https://atcoder.jp/users/${encodeURIComponent(user)}?lang=en`);
  if (res.status === 404) throw userNotFound('AtCoder', user);
  if (!res.ok) throw new JudgeError(`AtCoder respondió HTTP ${res.status}.`);
  const $ = cheerio.load(res.text);
  const fields = {};
  $('table.dl-table tr').each((_, tr) => {
    const key = $(tr).find('th').text().trim();
    const value = $(tr).find('td').text().replace(/\s+/g, ' ').trim();
    if (key) fields[key] = value;
  });
  const avatar = $('img.avatar').attr('src') ?? null;
  return { fields, avatar, handle: $('a.username span').first().text().trim() || user };
}

async function recommend(analysis, rating, weakTopics, index) {
  const done = new Set([...analysis.solved, ...analysis.unsolved].map((p) => p.id));
  const diffs = analysis.solved.map((p) => p.difficulty).filter((d) => d != null).sort((a, b) => a - b);
  const base = rating ?? (diffs.length ? diffs[Math.floor(diffs.length * 0.75)] : 400);
  const target = base + 100;
  const pool = Object.entries(index)
    .filter(([id, p]) => p.difficulty != null && !done.has(id) && p.difficulty >= base - 150 && p.difficulty <= base + 350)
    .map(([id, p]) => ({ id, ...p, tag: groupTag(id, p.index) }))
    .filter((p) => p.tag !== 'Otros' && p.tag !== 'AHC')
    .sort((a, b) => Math.abs(a.difficulty - target) - Math.abs(b.difficulty - target));

  const picks = [];
  const used = new Set();
  const take = (p, reason) => {
    used.add(p.id);
    picks.push({
      id: p.id,
      name: p.name,
      url: `https://atcoder.jp/contests/${p.contest}/tasks/${p.id}`,
      difficulty: p.difficulty,
      tags: [p.tag],
      reason,
    });
  };
  for (const weak of weakTopics.slice(0, 2)) {
    pool.filter((p) => !used.has(p.id) && p.tag === weak.tag).slice(0, 4).forEach((p) => take(p, `Refuerza ${weak.tag}`));
  }
  pool
    .filter((p) => !used.has(p.id))
    .slice(0, Math.max(0, 14 - picks.length))
    .forEach((p) => take(p, 'Dificultad estimada cerca de tu nivel'));
  return picks;
}

/** Todos los problemas conocidos por AtCoder Problems, con dificultad estimada. */
async function fetchCatalog() {
  const index = await problemIndex();
  return {
    problems: Object.entries(index).map(([id, p]) => ({
      id,
      name: p.name,
      url: `https://atcoder.jp/contests/${p.contest}/tasks/${id}`,
      tags: [groupTag(id, p.index)],
      difficulty: p.difficulty,
    })),
  };
}

async function fetchProfile(user) {
  const profile = await scrapeProfile(user);
  const history = await getJson(`https://atcoder.jp/users/${encodeURIComponent(profile.handle)}/history/json`);
  const [raw, index] = await Promise.all([allSubmissions(profile.handle), problemIndex()]);

  const submissions = raw
    .filter((s) => !PENDING.has(s.result))
    .map((s) => {
      const meta = index[s.problem_id] ?? {};
      const problemLetter = meta.index ?? s.problem_id.split('_').pop().toUpperCase();
      return {
        key: s.problem_id,
        verdict: VERDICTS[s.result] ?? 'OTHER',
        time: s.epoch_second,
        language: s.language,
        problem: {
          id: s.problem_id,
          name: meta.name ?? s.problem_id,
          url: `https://atcoder.jp/contests/${s.contest_id}/tasks/${s.problem_id}`,
          tags: [groupTag(s.problem_id, problemLetter)],
          difficulty: meta.difficulty ?? null,
          contest: s.contest_id,
        },
      };
    });

  const analysis = analyzeSubmissions(submissions);
  const weakTopics = weakTopicsFromSubmissions(analysis.tags.filter((t) => t.tag !== 'Otros' && t.tag !== 'AHC'));
  const rated = history.filter((h) => h.IsRated);
  const rating = rated.length ? rated[rated.length - 1].NewRating : null;
  const maxRating = rated.length ? Math.max(...rated.map((h) => h.NewRating)) : null;
  const f = profile.fields;

  return buildResult('atcoder', profile.handle, {
    profile: {
      handle: profile.handle,
      name: null,
      avatar: profile.avatar,
      url: `https://atcoder.jp/users/${profile.handle}`,
      rating,
      maxRating,
      rank: colorName(rating) ?? 'sin rating',
      maxRank: colorName(maxRating),
      country: f['Country/Region'] ?? null,
      organization: f.Affiliation ?? null,
      extra: [
        { label: 'Puesto global', value: f.Rank ?? '—' },
        { label: 'Concursos con rating', value: rated.length },
        { label: 'Último concurso', value: f['Last Competed'] ?? '—' },
      ],
    },
    capabilities: { solved: 'full', unsolved: 'full', tags: 'full', verdicts: 'full', ratingHistory: true, activity: true },
    notes: [
      'AtCoder no etiqueta problemas por tema: se agrupan por tipo de concurso y letra (p. ej. ABC-D). La dificultad es la estimada por AtCoder Problems.',
    ],
    stats: analysis.stats,
    solved: analysis.solved.map(slimProblem),
    unsolved: analysis.unsolved.map(slimProblem),
    verdicts: analysis.verdicts,
    tags: analysis.tags,
    difficulty: difficultyBands(analysis.solved, COLOR_BANDS),
    ratingHistory: rated.map((h) => ({
      time: Math.floor(Date.parse(h.EndTime) / 1000),
      rating: h.NewRating,
      delta: h.NewRating - h.OldRating,
      contest: h.ContestName,
      rank: h.Place,
      performance: h.Performance,
      url: `https://atcoder.jp/contests/${h.ContestScreenName.split('.')[0]}`,
    })),
    activity: analysis.activity,
    languages: analysis.languages,
    weakTopics,
    recommendations: await recommend(analysis, rating, weakTopics, index),
  });
}

async function fetchContests() {
  const res = await request('https://atcoder.jp/contests/?lang=en');
  if (!res.ok) throw new JudgeError(`AtCoder respondió HTTP ${res.status}.`);
  return parseAtcoder(res.text);
}

export default {
  id: 'atcoder',
  name: 'AtCoder',
  site: 'https://atcoder.jp',
  handleLabel: 'Usuario',
  handlePlaceholder: 'tourist',
  fetchProfile,
  fetchCatalog,
  fetchContests,
};
