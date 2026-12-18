// HackerRank: endpoints REST que usa su propio sitio (/rest/hackers/...).
// Da los desafíos resueltos, el avance por dominio (insignias) y el calendario.
import { request, JudgeError, userNotFound } from '../lib/http.js';
import { weakTopicsFromCoverage, withCanonical } from '../lib/analysis.js';
import { buildResult } from './base.js';

const SITE = 'https://www.hackerrank.com';
const MAX_PAGES = 25;

async function getJson(path) {
  const res = await request(`${SITE}${path}`, { headers: { Accept: 'application/json' } });
  if (res.status === 404) return null;
  if (!res.ok) throw new JudgeError(`HackerRank respondió HTTP ${res.status}.`);
  return res.json();
}

async function solvedChallenges(handle) {
  const out = [];
  let cursor = '';
  for (let page = 0; page < MAX_PAGES; page++) {
    const body = await getJson(
      `/rest/hackers/${encodeURIComponent(handle)}/recent_challenges?limit=20&response_version=v2${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
    );
    if (!body) break;
    out.push(...(body.models ?? []));
    if (body.last_page || !body.cursor) return { items: out, complete: true };
    cursor = body.cursor;
  }
  return { items: out, complete: false };
}

async function fetchProfile(handle) {
  const profileBody = await getJson(`/rest/contests/master/hackers/${encodeURIComponent(handle)}/profile`);
  const model = profileBody?.model;
  if (!model) throw userNotFound('HackerRank', handle);
  const user = model.username;

  const badgesBody = await getJson(`/rest/hackers/${encodeURIComponent(user)}/badges`);
  const historyBody = await getJson(`/rest/hackers/${encodeURIComponent(user)}/submission_histories`);
  const { items, complete } = await solvedChallenges(user);

  const seen = new Set();
  const solved = items
    .filter((c) => !seen.has(c.ch_slug) && seen.add(c.ch_slug))
    .map((c) => ({
      id: c.ch_slug,
      name: c.name,
      url: `${SITE}${c.url}`,
      tags: c.con_slug && c.con_slug !== 'master' ? [c.con_slug] : [],
      difficulty: null,
      solvedAt: Math.floor(Date.parse(c.created_at) / 1000),
      attempts: null,
    }));

  const badges = (badgesBody?.models ?? []).filter((b) => b.total_challenges > 0);
  const tags = badges
    .map((b) => withCanonical({ tag: b.badge_name, solved: b.solved, total: b.total_challenges, stars: b.stars, link: `${SITE}${b.url ?? '/domains'}` }))
    .sort((a, b) => b.solved - a.solved);
  const weakTopics = weakTopicsFromCoverage(
    tags.filter((t) => t.solved > 0),
    { minTotal: 10 },
  ).map((w) => ({ ...w, hint: 'Dominio con poco avance: completa los desafíos fáciles para subir de estrella.' }));

  const activity = historyBody && typeof historyBody === 'object' && !Array.isArray(historyBody) ? historyBody : null;
  const solvedCount = badges.length ? Math.max(solved.length, badges.reduce((s, b) => s + b.solved, 0)) : solved.length;

  return buildResult('hackerrank', user, {
    profile: {
      handle: user,
      name: model.name || null,
      avatar: model.avatar ?? null,
      url: `${SITE}/profile/${user}`,
      rating: null,
      maxRating: null,
      rank: model.level ? `Nivel ${model.level}` : '—',
      country: model.country || null,
      organization: model.school || model.company || null,
      extra: badges.slice(0, 4).map((b) => ({ label: b.badge_name, value: `${b.stars}★ · ${b.solved}/${b.total_challenges}` })),
    },
    capabilities: { solved: complete ? 'full' : 'partial', unsolved: 'none', tags: 'counts', verdicts: 'none', ratingHistory: false, activity: Boolean(activity) },
    notes: [
      'HackerRank no publica intentos fallidos ni veredictos; los "temas" son los dominios de tus insignias (con total de desafíos de cada uno).',
      ...(complete ? [] : [`Se muestran los últimos ${solved.length} desafíos resueltos.`]),
      'El total de resueltos suma los dominios de tus insignias, que pueden compartir desafíos entre sí.',
    ],
    stats: { solved: solvedCount, unsolved: null, attempted: null, submissions: activity ? Object.values(activity).reduce((s, n) => s + Number(n || 0), 0) : null, acRate: null, firstTryRate: null },
    solved,
    unsolved: [],
    verdicts: null,
    tags,
    difficulty: null,
    ratingHistory: [],
    activity,
    languages: [],
    weakTopics,
    recommendations: weakTopics.map((w) => ({ id: w.tag, name: `Dominio: ${w.tag}`, url: w.link, difficulty: null, tags: [w.tag], reason: w.reasons[0], kind: 'list' })),
  });
}

async function fetchContests() {
  // Pese al nombre, la lista también trae contests ya terminados: los descarta upcomingOnly().
  const res = await request(`${SITE}/rest/contests/upcoming?limit=20`, { headers: { Accept: 'application/json' } });
  const list = res.ok ? res.json().models : null;
  if (!list) throw new JudgeError(`HackerRank no devolvió sus contests (HTTP ${res.status}).`);
  return list.map((c) => ({ id: c.slug, name: c.name, url: `${SITE}/contests/${c.slug}`, start: c.epoch_starttime, end: c.epoch_endtime }));
}

export default {
  id: 'hackerrank',
  name: 'HackerRank',
  site: 'https://www.hackerrank.com',
  handleLabel: 'Usuario',
  handlePlaceholder: 'shashank21j',
  fetchProfile,
  fetchContests,
};
