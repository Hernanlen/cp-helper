// Próximos contests: forma común y lectores de las páginas de cada juez.
// Cada contest es { id, name, url, start, end, note } con start/end en segundos unix.
// Los "parse*" reciben el HTML o JSON ya descargado, para poder probarlos sin red.
import * as cheerio from 'cheerio';

const DAY_S = 86400;
// Más allá de esto solo aparecen fechas de relleno (Kattis tiene contests en el año 2101).
const HORIZON_S = 120 * DAY_S;

const clean = (text) => (text ?? '').replace(/\s+/g, ' ').trim();

/** "1:40", "142:30:00" → segundos. */
export function parseDuration(text) {
  const parts = clean(text).split(':').map(Number);
  if (parts.length < 2 || parts.some(Number.isNaN)) return null;
  const [h, m, s = 0] = parts;
  return h * 3600 + m * 60 + s;
}

/** Deja los contests en curso o por venir, sin repetidos y en orden de inicio. */
export function upcomingOnly(contests, now = Date.now() / 1000) {
  const byId = new Map();
  for (const c of contests) {
    if (!c.name || !Number.isFinite(c.start) || !Number.isFinite(c.end)) continue;
    if (c.end <= now || c.start > now + HORIZON_S) continue;
    byId.set(c.id, { note: null, ...c, id: String(c.id), name: clean(c.name) });
  }
  return [...byId.values()].sort((a, b) => a.start - b.start || a.name.localeCompare(b.name));
}

export function parseAtcoder(html) {
  const $ = cheerio.load(html);
  const out = [];
  $('#contest-table-action, #contest-table-upcoming, #contest-table-daily').find('tbody tr').each((_, tr) => {
    const cells = $(tr).find('td');
    const link = cells.eq(1).find('a[href^="/contests/"]').last();
    // "2026-12-20 21:00:00+0900"
    const t = /(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})([+-]\d{2})(\d{2})/.exec(cells.eq(0).text());
    const length = parseDuration(cells.eq(2).text());
    if (!link.length || !t || length == null) return;
    const start = Date.parse(`${t[1]}T${t[2]}${t[3]}:${t[4]}`) / 1000;
    const range = clean(cells.eq(3).text());
    let note = null;
    if (/^all$/i.test(range)) note = 'Rated para todos';
    else if (/\d/.test(range)) note = `Rated ${range.replace(/^-\s*/, 'hasta ').replace(/\s*-$/, ' o más')}`;
    const path = link.attr('href');
    out.push({ id: path.split('/').pop(), name: link.text(), url: `https://atcoder.jp${path}`, start, end: start + length, note });
  });
  return out;
}

const ZONE_HOURS = { CET: 1, CEST: 2, UTC: 0, GMT: 0 };

/** "2026-12-19 17:00:00 CET"; si el contest es hoy, Kattis omite la fecha ("15:00:00 CET"). */
export function parseKattisTime(text, nowMs = Date.now()) {
  const m = /(?:(\d{4})-(\d{2})-(\d{2})\s+)?(\d{2}):(\d{2}):(\d{2})\s+([A-Z]+)/.exec(clean(text));
  if (!m || !(m[7] in ZONE_HOURS)) return null;
  const shift = ZONE_HOURS[m[7]] * 3600;
  const today = new Date(nowMs + shift * 1000);
  const [y, mo, d] = m[1] ? [+m[1], +m[2] - 1, +m[3]] : [today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()];
  return Date.UTC(y, mo, d, +m[4], +m[5], +m[6]) / 1000 - shift;
}

export function parseKattis(html, nowMs = Date.now()) {
  const $ = cheerio.load(html);
  const out = [];
  $('#table-contests-ongoing, #table-contests-upcoming').find('tbody tr').each((_, tr) => {
    const cell = (name) => $(tr).find(`td[data-col="${name}"]`);
    const link = cell('name').find('a[href^="/contests/"]').first();
    const start = parseKattisTime(cell('start').text(), nowMs);
    const length = parseDuration(cell('length').text());
    if (!link.length || start == null || length == null) return;
    const path = link.attr('href');
    out.push({ id: path.split('/').pop(), name: link.text(), url: `https://open.kattis.com${path}`, start, end: start + length });
  });
  return out;
}

export function parseUmsa(html) {
  const $ = cheerio.load(html);
  const out = [];
  $('#contest-table tbody tr').each((_, tr) => {
    const link = $(tr).find('a[href*="contest.php?cid="]').first();
    // Solo los contests en curso o futuros llevan este contador; trae inicio y fin (en curso, invertidos).
    const timer = $(tr).find('.nowdate').first();
    const times = [Number(timer.attr('data-start_time')), Number(timer.attr('data-end_time'))];
    if (!link.length || !timer.length) return;
    const id = /cid=(\d+)/.exec(link.attr('href'))[1];
    out.push({
      id,
      name: link.text(),
      url: `https://jv.umsa.bo/oj/contest.php?cid=${id}`,
      start: Math.min(...times),
      end: Math.max(...times),
      note: /privado/i.test($(tr).find('td').last().text()) ? 'Privado' : null,
    });
  });
  return out;
}

export function parseVjudge(rows) {
  return rows
    // [5] es el acceso: 0 = abierto, 1 = pide contraseña. Se omiten los de más de una semana (listas de tareas).
    .filter((r) => r[5] === 0 && r[4] - r[3] <= 7 * DAY_S * 1000)
    .map((r) => ({ id: r[0], name: r[1], url: `https://vjudge.net/contest/${r[0]}`, start: r[3] / 1000, end: r[4] / 1000 }));
}
