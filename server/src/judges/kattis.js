// Kattis (open.kattis.com): el perfil público solo muestra puesto, puntaje,
// país y universidad. La lista de problemas resueltos solo la ve el propio usuario.
import * as cheerio from 'cheerio';
import { request, JudgeError, userNotFound } from '../lib/http.js';
import { buildResult } from './base.js';
import { parseKattis } from '../lib/contests.js';

const SITE = 'https://open.kattis.com';

async function fetchProfile(handle) {
  const res = await request(`${SITE}/users/${encodeURIComponent(handle)}`);
  if (res.status === 404) throw userNotFound('Kattis', handle);
  if (!res.ok) throw new JudgeError(`Kattis respondió HTTP ${res.status}.`);
  const $ = cheerio.load(res.text);

  const fields = {};
  $('.divider_list-item').each((_, el) => {
    const label = $(el).find('.info_label').text().trim();
    const value = $(el).find('.important_text').text().trim();
    if (label) fields[label] = value;
  });
  const country = $('a[href^="/countries/"]').filter((_, a) => $(a).text().trim()).first().text().trim() || null;
  const university = $('a[href^="/affiliations/"]').filter((_, a) => $(a).text().trim()).first().text().trim() || null;
  const score = Number.parseFloat(fields.Score);
  const rank = Number.parseInt(fields.Rank, 10);

  return buildResult('kattis', handle, {
    profile: {
      handle,
      name: $('.image_info-text-main-header').first().text().replace(/\s+/g, ' ').trim() || null,
      avatar: null,
      url: `${SITE}/users/${handle}`,
      rating: Number.isFinite(score) ? Math.round(score * 10) / 10 : null,
      ratingLabel: 'Puntaje',
      maxRating: null,
      rank: Number.isFinite(rank) ? `Puesto #${rank}` : 'sin puesto',
      country,
      organization: university,
      extra: [
        { label: 'Puntaje', value: Number.isFinite(score) ? score.toFixed(1) : '—' },
        { label: 'Puesto mundial', value: Number.isFinite(rank) ? `#${rank}` : '—' },
      ],
    },
    capabilities: { solved: 'none', unsolved: 'none', tags: 'none', verdicts: 'none', ratingHistory: false, activity: false },
    notes: [
      'Kattis solo publica puesto, puntaje, país y universidad. La lista de problemas resueltos y los envíos son privados (solo los ve el dueño de la cuenta).',
    ],
    stats: { solved: null, unsolved: null, attempted: null, submissions: null, acRate: null, firstTryRate: null },
  });
}

async function fetchContests() {
  const res = await request(`${SITE}/contests`);
  if (!res.ok) throw new JudgeError(`Kattis respondió HTTP ${res.status}.`);
  return parseKattis(res.text);
}

export default {
  id: 'kattis',
  name: 'Kattis',
  site: 'https://open.kattis.com',
  handleLabel: 'Usuario',
  handlePlaceholder: 'atli-fannar-franklin',
  fetchProfile,
  fetchContests,
};
