import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeSubmissions, weakTopicsFromSubmissions, weakTopicsFromCoverage, dayKey } from '../src/lib/analysis.js';
import { canonicalTopic } from '../src/lib/topics.js';
import { clipDifficulty, groupTag, colorName } from '../src/judges/atcoder.js';
import { parseCodechefTime } from '../src/judges/codechef.js';
import { problemKey, problemUrl } from '../src/judges/codeforces.js';

const sub = (key, verdict, time, tags = ['dp']) => ({
  key,
  verdict,
  time,
  language: 'C++',
  problem: { id: key, name: key, url: `https://x/${key}`, tags, difficulty: 1200 },
});

test('analyzeSubmissions separa resueltos e intentados y cuenta intentos', () => {
  const a = analyzeSubmissions([
    sub('A', 'WA', 100),
    sub('A', 'AC', 200),
    sub('A', 'AC', 300), // un segundo AC no cambia la fecha de resolución
    sub('B', 'TLE', 150),
    sub('C', 'AC', 400),
  ]);
  assert.equal(a.stats.solved, 2);
  assert.equal(a.stats.unsolved, 1);
  assert.equal(a.stats.submissions, 5);
  assert.equal(a.stats.firstTryRate, 0.5); // C al primer intento, A al segundo
  const A = a.solved.find((p) => p.id === 'A');
  assert.equal(A.solvedAt, 200);
  assert.equal(A.attemptsToAC, 2);
  assert.equal(a.unsolved[0].id, 'B');
  assert.equal(a.unsolved[0].lastVerdict, 'TLE');
  assert.deepEqual(a.verdicts, { WA: 1, AC: 3, TLE: 1 });
});

test('las estadísticas por tema ignoran errores de compilación', () => {
  const a = analyzeSubmissions([sub('A', 'CE', 1), sub('A', 'WA', 2), sub('A', 'AC', 3)]);
  const dp = a.tags.find((t) => t.tag === 'dp');
  assert.equal(dp.submissions, 2);
  assert.equal(dp.failed, 1);
  assert.equal(dp.failRate, 0.5);
  assert.equal(dp.canonical, 'dp');
});

test('weakTopicsFromSubmissions prioriza temas con muchos fallos y sin resolver', () => {
  const subs = [];
  let t = 0;
  // "greedy": 10 resueltos a la primera
  for (let i = 0; i < 10; i++) subs.push(sub(`G${i}`, 'AC', t++, ['greedy']));
  // "graphs": 2 resueltos tras varios WA y 2 sin resolver con TLE
  for (let i = 0; i < 2; i++) {
    subs.push(sub(`H${i}`, 'WA', t++, ['graphs']), sub(`H${i}`, 'WA', t++, ['graphs']), sub(`H${i}`, 'AC', t++, ['graphs']));
  }
  for (let i = 0; i < 2; i++) subs.push(sub(`U${i}`, 'TLE', t++, ['graphs']), sub(`U${i}`, 'TLE', t++, ['graphs']));
  const weak = weakTopicsFromSubmissions(analyzeSubmissions(subs).tags);
  assert.equal(weak[0].tag, 'graphs');
  assert.ok(weak[0].reasons.length >= 2);
  assert.ok(!weak.some((w) => w.tag === 'greedy'));
});

test('weakTopicsFromCoverage usa el % completado cuando hay total', () => {
  const weak = weakTopicsFromCoverage([
    { tag: 'DP', solved: 20, total: 23 },
    { tag: 'Geometry', solved: 1, total: 16 },
    { tag: 'Graphs', solved: 30, total: 36 },
  ]);
  assert.equal(weak[0].tag, 'Geometry');
  assert.match(weak[0].reasons[0], /1 de 16/);
});

test('weakTopicsFromCoverage sin total compara contra la mediana', () => {
  const weak = weakTopicsFromCoverage([
    { tag: 'Array', solved: 100 },
    { tag: 'Tree', solved: 40 },
    { tag: 'Graph', solved: 30 },
    { tag: 'Trie', solved: 2 },
    { tag: 'Union-Find', solved: 0 },
  ]);
  assert.deepEqual(weak.map((w) => w.tag), ['Union-Find', 'Trie']);
});

test('taxonomía común de temas', () => {
  assert.equal(canonicalTopic('dp'), 'dp');
  assert.equal(canonicalTopic('Dynamic Programming'), 'dp');
  assert.equal(canonicalTopic('Dynamic Programming'), canonicalTopic('dp'));
  assert.equal(canonicalTopic('Range Queries'), 'range_queries');
  assert.equal(canonicalTopic('algo inventado'), null);
});

test('utilidades de AtCoder', () => {
  assert.equal(clipDifficulty(1500), 1500);
  assert.ok(clipDifficulty(-1000) > 0 && clipDifficulty(-1000) < 400);
  assert.equal(groupTag('abc300_h', 'Ex'), 'ABC-H');
  assert.equal(groupTag('arc150_b', 'B'), 'ARC-B');
  assert.equal(groupTag('typical90_a', 'A'), 'Otros');
  assert.equal(colorName(1250), 'Cian');
  assert.equal(colorName(null), null);
});

test('fechas de CodeChef (DD/MM/YY en hora de India)', () => {
  const t = parseCodechefTime('11:18 PM 17/07/22');
  assert.equal(new Date(t * 1000).toISOString(), '2022-07-17T17:48:00.000Z');
  assert.equal(parseCodechefTime('hace 2 horas'), null);
});

test('claves y URLs de Codeforces', () => {
  assert.equal(problemKey({ contestId: 1883, index: 'A' }), '1883A');
  assert.equal(problemUrl({ contestId: 1883, index: 'A' }), 'https://codeforces.com/contest/1883/problem/A');
  assert.equal(problemUrl({ contestId: 100001, index: 'B' }), 'https://codeforces.com/gym/100001/problem/B');
  assert.equal(dayKey(0), '1970-01-01');
});
