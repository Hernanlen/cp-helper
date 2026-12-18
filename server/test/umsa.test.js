import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTags, parseUmsaTime, verdictFrom } from '../src/judges/umsa.js';

test('JV UMSA: etiquetas separadas por coma', () => {
  assert.deepEqual(parseTags('Aritmética básica, Búsqueda binaria, Implementación'), ['Aritmética básica', 'Búsqueda binaria', 'Implementación']);
  assert.deepEqual(parseTags(null), []);
});

test('JV UMSA: la hora del juez es la de Bolivia (UTC-4)', () => {
  assert.equal(parseUmsaTime('2026-03-14 18:08:25'), Date.UTC(2026, 2, 14, 22, 8, 25) / 1000);
  assert.equal(parseUmsaTime(''), null);
});

test('JV UMSA: veredictos y pruebas sin calificar', () => {
  assert.equal(verdictFrom('Accepted'), 'AC');
  assert.equal(verdictFrom('  Wrong Answer  '), 'WA');
  assert.equal(verdictFrom('Time Limit Exceed'), 'TLE');
  assert.equal(verdictFrom('Compile Error'), 'CE');
  assert.equal(verdictFrom('Test Running Done'), null);
  assert.equal(verdictFrom('Pending Rejudging'), null);
  assert.equal(verdictFrom('Algo raro'), 'OTHER');
});
