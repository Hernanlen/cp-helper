// LeetCode: API GraphQL pública (la misma que usa su sitio web).
// Da conteos de resueltos por tema y dificultad, calendario y concursos, pero
// la lista pública de resueltos se limita a los últimos aceptados.
import { request, JudgeError, userNotFound } from '../lib/http.js';
import { dayKey, weakTopicsFromCoverage, withCanonical } from '../lib/analysis.js';
import { buildResult } from './base.js';

const QUERY = `query cpHelper($u: String!) {
  allQuestionsCount { difficulty count }
  matchedUser(username: $u) {
    username
    profile { realName userAvatar countryName ranking reputation }
    submitStats {
      acSubmissionNum { difficulty count submissions }
      totalSubmissionNum { difficulty count submissions }
    }
    tagProblemCounts {
      fundamental { tagName tagSlug problemsSolved }
      intermediate { tagName tagSlug problemsSolved }
      advanced { tagName tagSlug problemsSolved }
    }
    languageProblemCount { languageName problemsSolved }
    userCalendar { streak totalActiveDays submissionCalendar }
  }
  userContestRanking(username: $u) { rating attendedContestsCount globalRanking topPercentage }
  userContestRankingHistory(username: $u) { attended rating ranking contest { title startTime } }
  recentAcSubmissionList(username: $u, limit: 20) { id title titleSlug timestamp lang }
}`;

// Temas que todo el mundo debería dominar; si no aparecen en tu perfil cuentan como 0 resueltos.
// (No incluye 'prefix-sum' ni 'heap-priority-queue': la API de LeetCode nunca los reporta en tagProblemCounts.)
const KEY_TAGS = {
  'array': 'Array',
  'string': 'String',
  'hash-table': 'Hash Table',
  'sorting': 'Sorting',
  'two-pointers': 'Two Pointers',
  'binary-search': 'Binary Search',
  'stack': 'Stack',
  'linked-list': 'Linked List',
  'math': 'Math',
  'greedy': 'Greedy',
  'sliding-window': 'Sliding Window',
  'dynamic-programming': 'Dynamic Programming',
  'tree': 'Tree',
  'depth-first-search': 'Depth-First Search',
  'breadth-first-search': 'Breadth-First Search',
  'graph': 'Graph',
  'backtracking': 'Backtracking',
  'union-find': 'Union-Find',
  'bit-manipulation': 'Bit Manipulation',
  'trie': 'Trie',
};

const LEVEL_LABEL = { fundamental: 'Fundamental', intermediate: 'Intermedio', advanced: 'Avanzado' };
const byDifficulty = (list, d) => list.find((x) => x.difficulty === d) ?? { count: 0, submissions: 0 };

async function fetchProfile(username) {
  const res = await request('https://leetcode.com/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Referer: 'https://leetcode.com' },
    body: JSON.stringify({ query: QUERY, variables: { u: username } }),
  });
  if (!res.ok && res.status !== 400) throw new JudgeError(`LeetCode respondió HTTP ${res.status}.`);
  const { data, errors } = res.json();
  const user = data?.matchedUser;
  if (!user) {
    if (errors?.length && !/exist/i.test(errors[0].message)) throw new JudgeError(`LeetCode: ${errors[0].message}`);
    throw userNotFound('LeetCode', username);
  }

  const ac = user.submitStats.acSubmissionNum;
  const total = user.submitStats.totalSubmissionNum;
  const solved = byDifficulty(ac, 'All').count;
  const attempted = byDifficulty(total, 'All').count;
  const acSubs = byDifficulty(ac, 'All').submissions;
  const allSubs = byDifficulty(total, 'All').submissions;

  const tags = [];
  for (const [level, list] of Object.entries(user.tagProblemCounts ?? {})) {
    for (const t of list ?? []) {
      tags.push(withCanonical({ tag: t.tagName, slug: t.tagSlug, level: LEVEL_LABEL[level], solved: t.problemsSolved }));
    }
  }
  tags.sort((a, b) => b.solved - a.solved);

  const keyTagItems = Object.entries(KEY_TAGS).map(([slug, name]) => {
    const found = tags.find((t) => t.slug === slug);
    return withCanonical({ tag: found?.tag ?? name, solved: found?.solved ?? 0, link: `https://leetcode.com/problem-list/${slug}/` });
  });
  const weakTopics = weakTopicsFromCoverage(keyTagItems).map((w) => ({
    ...w,
    hint: 'Resuelve primero los problemas Easy y Medium más votados de este tema.',
  }));

  const activity = {};
  try {
    for (const [ts, n] of Object.entries(JSON.parse(user.userCalendar?.submissionCalendar ?? '{}'))) {
      const day = dayKey(Number(ts));
      activity[day] = (activity[day] ?? 0) + n;
    }
  } catch {
    // calendario vacío o con formato distinto
  }

  const contest = data.userContestRanking;
  const recent = data.recentAcSubmissionList ?? [];
  const seen = new Set();
  const recentSolved = recent
    .filter((s) => !seen.has(s.titleSlug) && seen.add(s.titleSlug))
    .map((s) => ({
      id: s.titleSlug,
      name: s.title,
      url: `https://leetcode.com/problems/${s.titleSlug}/`,
      tags: [],
      difficulty: null,
      solvedAt: Number(s.timestamp),
      attempts: null,
    }));

  const history = (data.userContestRankingHistory ?? [])
    .filter((h) => h.attended)
    .map((h) => ({ time: h.contest.startTime, rating: Math.round(h.rating), contest: h.contest.title, rank: h.ranking }));

  return buildResult('leetcode', user.username, {
    profile: {
      handle: user.username,
      name: user.profile?.realName || null,
      avatar: user.profile?.userAvatar ?? null,
      url: `https://leetcode.com/u/${user.username}/`,
      rating: contest?.rating ? Math.round(contest.rating) : null,
      maxRating: history.length ? Math.max(...history.map((h) => h.rating)) : null,
      rank: contest?.topPercentage != null ? `Top ${contest.topPercentage}% en concursos` : 'sin concursos',
      country: user.profile?.countryName || null,
      organization: null,
      extra: [
        { label: 'Ranking global', value: user.profile?.ranking?.toLocaleString('es') ?? '—' },
        { label: 'Concursos jugados', value: contest?.attendedContestsCount ?? 0 },
        { label: 'Racha actual', value: `${user.userCalendar?.streak ?? 0} días` },
        { label: 'Días activos (año)', value: user.userCalendar?.totalActiveDays ?? 0 },
      ],
    },
    capabilities: { solved: 'partial', unsolved: 'count', tags: 'counts', verdicts: 'binary', ratingHistory: true, activity: true },
    notes: [
      'LeetCode solo muestra públicamente tus últimos 20 aceptados: la lista de resueltos es parcial, pero los totales y temas son completos.',
      'LeetCode no publica los veredictos detallados ni los problemas intentados sin resolver; solo su cantidad.',
    ],
    stats: {
      solved,
      unsolved: Math.max(0, attempted - solved),
      attempted,
      submissions: allSubs,
      acRate: allSubs ? acSubs / allSubs : null,
      firstTryRate: null,
    },
    solved: recentSolved,
    unsolved: [],
    verdicts: allSubs ? { AC: acSubs, NOT_AC: allSubs - acSubs } : null,
    tags,
    difficulty: ['Easy', 'Medium', 'Hard'].map((d) => ({
      label: d,
      solved: byDifficulty(ac, d).count,
      total: data.allQuestionsCount.find((q) => q.difficulty === d)?.count ?? null,
    })),
    ratingHistory: history,
    activity,
    languages: (user.languageProblemCount ?? []).map((l) => ({ name: l.languageName, count: l.problemsSolved })).sort((a, b) => b.count - a.count),
    weakTopics,
    recommendations: weakTopics
      .filter((w) => w.link)
      .map((w) => ({ id: w.link, name: `Lista de problemas: ${w.tag}`, url: w.link, difficulty: null, tags: [w.tag], reason: 'Tema poco practicado', kind: 'list' })),
  });
}

async function fetchContests() {
  const res = await request('https://leetcode.com/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Referer: 'https://leetcode.com/contest/' },
    body: JSON.stringify({ query: '{ upcomingContests { title titleSlug startTime duration } }' }),
  });
  const list = res.ok ? res.json().data?.upcomingContests : null;
  if (!list) throw new JudgeError(`LeetCode no devolvió sus contests (HTTP ${res.status}).`);
  return list.map((c) => ({ id: c.titleSlug, name: c.title, url: `https://leetcode.com/contest/${c.titleSlug}/`, start: c.startTime, end: c.startTime + c.duration }));
}

export default {
  id: 'leetcode',
  name: 'LeetCode',
  site: 'https://leetcode.com',
  handleLabel: 'Usuario',
  handlePlaceholder: 'lee215',
  fetchProfile,
  fetchContests,
};
