// VJudge (Virtual Judge): agrega problemas de muchos jueces (UVa, SPOJ, POJ,
// Codeforces...). Su endpoint público da los problemas aceptados y fallidos por juez
// de origen. Los problemas de Codeforces se enriquecen con temas y dificultad reales.
import { request, JudgeError, userNotFound } from '../lib/http.js';
import { withCanonical } from '../lib/analysis.js';
import { problemset } from './codeforces.js';
import { buildResult } from './base.js';
import { parseVjudge } from '../lib/contests.js';

const SITE = 'https://vjudge.net';
const CF_OJS = new Set(['CodeForces', 'Gym']);

async function fetchProfile(handle) {
  const res = await request(`${SITE}/user/solveDetail/${encodeURIComponent(handle)}`, { headers: { Accept: 'application/json' } });
  if (res.status === 404) throw userNotFound('VJudge', handle);
  if (!res.ok) throw new JudgeError(`VJudge respondió HTTP ${res.status}.`);
  const body = res.json();
  const ac = body.acRecords ?? {};
  const fail = body.failRecords ?? {};

  let cfIndex = null;
  if ([...Object.keys(ac), ...Object.keys(fail)].some((oj) => CF_OJS.has(oj))) {
    try {
      cfIndex = new Map((await problemset()).map((p) => [p.key, p]));
    } catch {
      cfIndex = null;
    }
  }

  const toProblem = (oj, id, extra) => {
    const cf = CF_OJS.has(oj) ? cfIndex?.get(id) : null;
    return {
      id: `${oj}-${id}`,
      name: cf ? `${id} · ${cf.name}` : `${oj} ${id}`,
      url: `${SITE}/problem/${encodeURIComponent(`${oj}-${id}`)}`,
      tags: cf ? cf.tags.filter((t) => !t.startsWith('*')) : [],
      difficulty: cf?.rating ?? null,
      contest: oj,
      ...extra,
    };
  };

  const solved = Object.entries(ac).flatMap(([oj, ids]) => ids.map((id) => toProblem(oj, id, { solvedAt: null, attempts: null })));
  const solvedIds = new Set(solved.map((p) => p.id));
  const unsolved = Object.entries(fail)
    .flatMap(([oj, ids]) => ids.map((id) => toProblem(oj, id, { lastVerdict: 'NOT_AC' })))
    .filter((p) => !solvedIds.has(p.id));

  const ojs = [...new Set([...Object.keys(ac), ...Object.keys(fail)])];
  const groups = ojs
    .map((oj) => ({
      label: oj,
      solved: (ac[oj] ?? []).length,
      unsolved: unsolved.filter((p) => p.contest === oj).length,
    }))
    .sort((a, b) => b.solved - a.solved);

  // Temas: solo para los problemas de Codeforces, que son los únicos con etiquetas conocidas.
  const tagMap = new Map();
  for (const p of [...solved, ...unsolved]) {
    for (const tag of p.tags) {
      const t = tagMap.get(tag) ?? { tag, solved: 0, unsolved: 0 };
      if (solvedIds.has(p.id)) t.solved++;
      else t.unsolved++;
      tagMap.set(tag, t);
    }
  }
  const tags = [...tagMap.values()].map(withCanonical).sort((a, b) => b.solved - a.solved);
  const weakTopics = tags
    .filter((t) => t.unsolved > 0 && t.unsolved / (t.solved + t.unsolved) >= 0.3 && t.solved + t.unsolved >= 3)
    .sort((a, b) => b.unsolved / (b.solved + b.unsolved) - a.unsolved / (a.solved + a.unsolved))
    .slice(0, 6)
    .map((t) => ({
      ...t,
      score: Math.round((t.unsolved / (t.solved + t.unsolved)) * 100) / 100,
      reasons: [`${t.unsolved} de ${t.solved + t.unsolved} problemas de Codeforces sin resolver`],
      hint: null,
    }));

  return buildResult('vjudge', handle, {
    profile: {
      handle,
      name: null,
      avatar: null,
      url: `${SITE}/user/${handle}`,
      rating: null,
      maxRating: null,
      rank: `${ojs.length} jueces de origen`,
      country: null,
      organization: null,
      extra: groups.slice(0, 4).map((g) => ({ label: g.label, value: `${g.solved} resueltos` })),
    },
    capabilities: { solved: 'full', unsolved: 'full', tags: tags.length ? 'counts' : 'none', verdicts: 'none', ratingHistory: false, activity: false },
    notes: [
      'VJudge publica qué problemas aceptaste y cuáles fallaste por juez de origen, pero no las fechas ni los veredictos.',
      ...(tags.length ? ['Los temas y la dificultad solo están disponibles para los problemas de Codeforces.'] : []),
    ],
    stats: { solved: solved.length, unsolved: unsolved.length, attempted: solved.length + unsolved.length, submissions: null, acRate: null, firstTryRate: null },
    solved,
    unsolved,
    tags: tags.length ? tags : null,
    weakTopics,
    groups: { title: 'Por juez de origen', items: groups },
  });
}

async function fetchContests() {
  // running=1: programados. Los que están en curso son casi todos listas de práctica de meses.
  const query = new URLSearchParams({ draw: 1, start: 0, length: 100, sortDir: 'asc', sortCol: 3, category: 'public', running: 1, title: '', owner: '' });
  const res = await request(`${SITE}/contest/data?${query}`, { headers: { Accept: 'application/json' } });
  const rows = res.ok ? res.json().data : null;
  if (!rows) throw new JudgeError(`VJudge no devolvió sus contests (HTTP ${res.status}).`);
  return parseVjudge(rows);
}

export default {
  id: 'vjudge',
  name: 'VJudge',
  site: 'https://vjudge.net',
  handleLabel: 'Usuario',
  handlePlaceholder: 'usuario',
  fetchProfile,
  fetchContests,
};
