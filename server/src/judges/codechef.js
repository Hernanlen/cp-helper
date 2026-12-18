// CodeChef: no tiene API pública abierta, así que se lee la página de perfil
// (rating, estrellas, historial, problemas resueltos por concurso) y las primeras
// páginas de "envíos recientes" para estimar veredictos e intentos sin resolver.
import * as cheerio from 'cheerio';
import { request, JudgeError, userNotFound } from '../lib/http.js';
import { analyzeSubmissions, slimProblem } from '../lib/analysis.js';
import { buildResult } from './base.js';

const SITE = 'https://www.codechef.com';
const RECENT_PAGES = Number(process.env.CODECHEF_RECENT_PAGES ?? 8);

function verdictFrom(text) {
  const t = (text ?? '').toLowerCase();
  if (t === 'accepted' || t.startsWith('accepted')) return 'AC';
  if (t.includes('partially')) return 'PARTIAL';
  if (t.includes('wrong')) return 'WA';
  if (t.includes('time limit')) return 'TLE';
  if (t.includes('memory')) return 'MLE';
  if (t.includes('runtime')) return 'RE';
  if (t.includes('compil')) return 'CE';
  return 'OTHER';
}

// "11:18 PM 17/07/22" (hora de India, UTC+5:30) -> unix
export function parseCodechefTime(text) {
  const m = /(\d{1,2}):(\d{2})\s*(AM|PM)\s*(\d{2})\/(\d{2})\/(\d{2})/i.exec(text ?? '');
  if (!m) return null;
  let hour = Number(m[1]) % 12;
  if (m[3].toUpperCase() === 'PM') hour += 12;
  const utc = Date.UTC(2000 + Number(m[6]), Number(m[5]) - 1, Number(m[4]), hour, Number(m[2]));
  return Math.floor(utc / 1000) - (5 * 3600 + 1800);
}

async function recentSubmissions(handle) {
  const subs = [];
  let maxPage = 1;
  for (let page = 0; page < Math.min(RECENT_PAGES, maxPage); page++) {
    const res = await request(`${SITE}/recent/user?page=${page}&user_handle=${encodeURIComponent(handle)}`);
    if (!res.ok) break;
    const body = res.json();
    maxPage = body.max_page ?? 0;
    const $ = cheerio.load(body.content ?? '');
    $('table.dataTable tbody tr').each((_, tr) => {
      const cells = $(tr).find('td');
      if (cells.length < 4) return;
      const link = $(cells[1]).find('a');
      const code = link.text().trim() || $(cells[1]).attr('title');
      const time = parseCodechefTime($(cells[0]).attr('title') ?? $(cells[0]).text());
      if (!code || !time) return;
      subs.push({
        key: code,
        verdict: verdictFrom($(cells[2]).find('span[title]').first().attr('title')),
        time,
        language: $(cells[3]).text().trim() || null,
        problem: { id: code, name: code, url: `${SITE}${link.attr('href') ?? `/problems/${code}`}`, tags: [], difficulty: null },
      });
    });
  }
  return { subs, totalPages: maxPage };
}

async function fetchProfile(handle) {
  const res = await request(`${SITE}/users/${encodeURIComponent(handle)}`);
  if (res.status === 404 || !/\/users\//.test(res.url)) throw userNotFound('CodeChef', handle);
  if (!res.ok) throw new JudgeError(`CodeChef respondió HTTP ${res.status}.`);
  const html = res.text;
  const $ = cheerio.load(html);
  if (!$('.rating-number').length) throw userNotFound('CodeChef', handle);

  const header = $('.rating-header').first();
  const rating = Number.parseInt(header.find('.rating-number').first().text().trim(), 10);
  const stars = header.find('.rating-star span').length;
  const highest = /Highest Rating\s*(\d+)/.exec(html);
  const ranks = $('.rating-ranks').first().find('li strong').map((_, el) => $(el).text().trim()).get();
  const totalSolved = /Total Problems Solved:\s*(\d+)/.exec(html);

  let history = [];
  const allRating = /var all_rating\s*=\s*(\[.*?\]);/s.exec(html);
  if (allRating) {
    try {
      history = JSON.parse(allRating[1]).map((r) => ({
        time: Math.floor(Date.parse(`${r.end_date.replace(' ', 'T')}+05:30`) / 1000),
        rating: Number(r.rating),
        contest: r.name,
        rank: Number(r.rank) || null,
        url: `${SITE}/${r.code}`,
      }));
      history.sort((a, b) => a.time - b.time);
      history.forEach((h, i) => (h.delta = i ? h.rating - history[i - 1].rating : null));
    } catch {
      history = [];
    }
  }

  // "Problemas resueltos" agrupados por concurso (solo nombres, sin códigos).
  const groups = [];
  $('section.problems-solved .content').each((_, el) => {
    const contest = $(el).find('h5').text().trim();
    const problems = $(el).find('p span span').map((__, s) => $(s).text().trim()).get().filter(Boolean);
    if (contest) groups.push({ label: contest, solved: problems.length, problems });
  });

  const { subs, totalPages } = await recentSubmissions(handle);
  const sample = analyzeSubmissions(subs);
  const solvedTotal = totalSolved ? Number(totalSolved[1]) : null;

  return buildResult('codechef', handle, {
    profile: {
      handle,
      name: $('h1.h2-style').first().text().trim() || null,
      avatar: $('.user-details-container img').first().attr('src') ?? null,
      url: `${SITE}/users/${handle}`,
      rating: Number.isFinite(rating) ? rating : null,
      maxRating: highest ? Number(highest[1]) : null,
      rank: stars ? `${stars}★` : 'sin estrellas',
      country: $('.user-country-name').first().text().trim() || null,
      organization: null,
      extra: [
        { label: 'Puesto global', value: ranks[0] ?? '—' },
        { label: 'Puesto en tu país', value: ranks[1] ?? '—' },
        { label: 'Concursos con rating', value: history.length },
      ],
    },
    capabilities: { solved: 'partial', unsolved: 'partial', tags: 'none', verdicts: 'partial', ratingHistory: history.length > 0, activity: true },
    notes: [
      'CodeChef no tiene API pública: los datos se leen de tu perfil. El total de resueltos es exacto; la lista por concurso solo trae nombres.',
      `Veredictos, intentos sin resolver y actividad salen de tus ${subs.length} envíos más recientes${totalPages > RECENT_PAGES ? ` (de unas ${totalPages} páginas en total)` : ''}.`,
      'CodeChef no publica los temas de cada problema en el perfil, así que no se pueden calcular temas débiles.',
    ],
    stats: {
      solved: solvedTotal ?? sample.stats.solved,
      unsolved: sample.stats.unsolved,
      attempted: null,
      submissions: null,
      acRate: sample.stats.acRate,
      firstTryRate: sample.stats.firstTryRate,
    },
    solved: sample.solved.map(slimProblem),
    unsolved: sample.unsolved.map(slimProblem),
    verdicts: sample.stats.submissions ? sample.verdicts : null,
    tags: null,
    difficulty: null,
    ratingHistory: history,
    activity: sample.activity,
    languages: sample.languages,
    weakTopics: [],
    recommendations: [],
    groups: groups.length ? { title: 'Resueltos por concurso', items: groups } : null,
  });
}

async function fetchContests() {
  const res = await request(`${SITE}/api/list/contests/all?sort_by=START&sorting_order=asc&offset=0&mode=all`);
  const data = res.ok ? res.json() : null;
  if (data?.status !== 'success') throw new JudgeError(`CodeChef no devolvió sus contests (HTTP ${res.status}).`);
  return [...data.present_contests, ...data.future_contests].map((c) => ({
    id: c.contest_code,
    name: c.contest_name,
    url: `${SITE}/${c.contest_code}`,
    start: Date.parse(c.contest_start_date_iso) / 1000,
    end: Date.parse(c.contest_end_date_iso) / 1000,
  }));
}

export default {
  id: 'codechef',
  name: 'CodeChef',
  site: 'https://www.codechef.com',
  handleLabel: 'Usuario',
  handlePlaceholder: 'gennady.korotkevich',
  fetchProfile,
  fetchContests,
};
