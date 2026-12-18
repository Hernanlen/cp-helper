import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAtcoder, parseDuration, parseKattis, parseKattisTime, parseUmsa, parseVjudge, upcomingOnly } from '../src/lib/contests.js';

const iso = (s) => new Date(s * 1000).toISOString();

test('parseDuration acepta h:mm y h:mm:ss', () => {
  assert.equal(parseDuration('01:40'), 6000);
  assert.equal(parseDuration('142:30:00'), 513000);
  assert.equal(parseDuration('-'), null);
});

test('AtCoder: hora de Japón, duración y rango con rating', () => {
  const row = (id, range) => `<tr><td><time>2026-12-20 21:00:00+0900</time></td><td><span>Ⓐ</span> <a href="/contests/${id}">Contest ${id}</a></td><td>01:40</td><td>${range}</td></tr>`;
  const list = parseAtcoder(`
    <div id="contest-table-upcoming"><table><tbody>${row('abc489', ' - 1999')}${row('ahc076', 'All')}${row('agc081', '1200 - ')}</tbody></table></div>
    <div id="contest-table-daily"><table><tbody>${row('awc0226', '-')}</tbody></table></div>
    <div id="contest-table-recent"><table><tbody>${row('abc488', 'All')}</tbody></table></div>`);
  assert.deepEqual(list.map((c) => c.id), ['abc489', 'ahc076', 'agc081', 'awc0226']);
  assert.equal(iso(list[0].start), '2026-12-20T12:00:00.000Z');
  assert.equal(iso(list[0].end), '2026-12-20T13:40:00.000Z');
  assert.deepEqual(list.map((c) => c.note), ['Rated hasta 1999', 'Rated para todos', 'Rated 1200 o más', null]);
});

test('Kattis: con fecha, horario de verano y solo hora cuando es hoy', () => {
  assert.equal(iso(parseKattisTime('2026-12-19 17:00:00 CET')), '2026-12-19T16:00:00.000Z');
  assert.equal(iso(parseKattisTime('2026-07-01 17:00:00 CEST')), '2026-07-01T15:00:00.000Z');
  // 23:30 UTC del 18 ya es 19 en Suecia.
  assert.equal(iso(parseKattisTime('15:00:00 CET', Date.parse('2026-12-18T23:30:00Z'))), '2026-12-19T14:00:00.000Z');
  assert.equal(parseKattisTime('2026-12-19 17:00:00 XYZ'), null);
  const list = parseKattis('<table id="table-contests-upcoming"><tbody><tr><td data-col="name"><a href="/contests/i59dq2">Práctica</a></td><td data-col="start"> 2026-12-19 17:00:00 CET </td><td data-col="length">5:00:00</td></tr></tbody></table>');
  assert.equal(list[0].url, 'https://open.kattis.com/contests/i59dq2');
  assert.equal(list[0].end - list[0].start, 18000);
});

test('JV UMSA: omite los terminados y ordena inicio/fin de los que están en curso', () => {
  const row = (id, name, status, access) => `<tr><td>#${id}</td><td><a href="contest.php?cid=${id}">${name}</a></td><td>${status}</td><td><span>● ${access}</span></td></tr>`;
  const timer = (a, b) => `<div class='nowdate' data-start_time='${a}' data-end_time='${b}'>1 dias</div>`;
  const list = parseUmsa(`<table id="contest-table"><tbody>
    ${row(1, 'Viejo', '<span class=result-green>Termino el 2026-12-11 14:15:00</span>', 'Público')}
    ${row(2, 'Mes de <span><b>DICIEMBRE</b></span>', `<span class=result-blue>Iniciara el 2026-12-20 08:00:00</span>${timer(1000, 2000)}`, 'Público')}
    ${row(3, 'Parcial', `<span> Corriendo </span>${timer(900, 100)}`, 'Privado')}
  </tbody></table>`);
  assert.deepEqual(list.map((c) => [c.id, c.start, c.end, c.note]), [['2', 1000, 2000, null], ['3', 100, 900, 'Privado']]);
  assert.equal(list[0].name, 'Mes de DICIEMBRE');
});

test('VJudge: solo contests abiertos y de hasta una semana', () => {
  const day = 86400000;
  const list = parseVjudge([[1, 'Abierto', 0, 0, day, 0], [2, 'Con clave', 0, 0, day, 1], [3, 'Lista anual', 0, 0, 300 * day, 0]]);
  assert.deepEqual(list.map((c) => c.id), [1]);
});

test('upcomingOnly descarta terminados, lejanos, repetidos y sin fecha', () => {
  const now = 1_000_000;
  const c = (id, start, end) => ({ id, name: `C${id}`, url: '#', start, end });
  const list = upcomingOnly([c(1, now + 50, now + 99), c(2, now - 50, now + 10), c(3, now - 50, now), c(4, now + 1e9, now + 2e9), c(1, now + 50, now + 99), c(5, NaN, now + 5)], now);
  assert.deepEqual(list.map((x) => x.id), ['2', '1']);
});
