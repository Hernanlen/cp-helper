// CSES Problem Set (cses.fi). Los usuarios se identifican por su ID numérico
// (aparece en la URL de tu perfil: https://cses.fi/user/12345).
//
// Públicamente solo se ve: cantidad de envíos, fechas y lenguajes.
// La grilla de problemas resueltos (cses.fi/problemset/user/ID/) exige haber iniciado
// sesión con cualquier cuenta. Si defines CSES_PHPSESSID en server/.env con la cookie
// de tu sesión, se usa para leerla.
import * as cheerio from 'cheerio';
import { request, JudgeError, userNotFound } from '../lib/http.js';
import { cached, DAY } from '../lib/cache.js';
import { weakTopicsFromCoverage, withCanonical } from '../lib/analysis.js';
import { buildResult } from './base.js';

const SITE = 'https://cses.fi';

/** Lista pública de tareas con su sección: { sections: [{ name, tasks: [{ id, name }] }] } */
async function taskList() {
  return cached(
    'cses:tasks',
    DAY,
    async () => {
      const res = await request(`${SITE}/problemset/list/`);
      if (!res.ok) throw new JudgeError(`CSES respondió HTTP ${res.status}.`);
      const $ = cheerio.load(res.text);
      const sections = [];
      $('h2').each((_, h2) => {
        const name = $(h2).text().trim();
        const tasks = $(h2)
          .next('ul.task-list')
          .find('a[href^="/problemset/task/"]')
          .map((__, a) => ({ id: /task\/(\d+)/.exec($(a).attr('href'))[1], name: $(a).text().trim() }))
          .get();
        if (tasks.length) sections.push({ name, tasks });
      });
      return { sections };
    },
    { disk: true },
  );
}

async function publicInfo(userId) {
  const res = await request(`${SITE}/user/${userId}`);
  if (res.status === 404) throw userNotFound('CSES', userId);
  if (!res.ok) throw new JudgeError(`CSES respondió HTTP ${res.status}.`);
  const $ = cheerio.load(res.text);
  const summary = {};
  $('table.summary-table tr').each((_, tr) => {
    const cells = $(tr).find('td');
    summary[$(cells[0]).text().replace(':', '').trim()] = $(cells[1]).text().trim();
  });
  const languages = [];
  $('h2:contains("Languages")').next('table').find('tr').each((_, tr) => {
    const cells = $(tr).find('td');
    if (cells.length >= 2) languages.push({ name: $(cells[0]).text().trim(), count: Number($(cells[1]).text().trim()) || 0 });
  });
  const name = /User\s+(.+)$/i.exec($('.title-block h1').text().trim())?.[1] ?? null;
  return { summary, languages: languages.sort((a, b) => b.count - a.count), name };
}

/**
 * Lee la grilla de estadísticas del usuario (requiere sesión).
 * Cada tarea es un enlace con clase "task-score icon full" (resuelta) o "... zero" (intentada).
 * Devuelve null si no hay sesión válida.
 */
async function userTaskStatus(userId) {
  const session = process.env.CSES_PHPSESSID;
  if (!session) return null;
  const res = await request(`${SITE}/problemset/user/${userId}/`, { headers: { Cookie: `PHPSESSID=${session}` } });
  if (!res.ok || /Please login/i.test(res.text)) return null;
  const $ = cheerio.load(res.text);
  const status = {};
  $('a.task-score, a[class*="task-score"]').each((_, a) => {
    const id = /(\d+)\/?$/.exec($(a).attr('href') ?? '')?.[1];
    if (!id) return;
    const cls = $(a).attr('class') ?? '';
    status[id] = cls.includes('full') ? 'AC' : cls.includes('zero') ? 'ATTEMPTED' : 'NONE';
  });
  return Object.keys(status).length ? status : null;
}

/** Las ~400 tareas del CSES Problem Set en el orden de la lista (de fácil a difícil en cada sección). */
async function fetchCatalog() {
  const tasks = await taskList();
  return {
    problems: tasks.sections.flatMap((section) =>
      section.tasks.map((t) => ({ id: t.id, name: t.name, url: `${SITE}/problemset/task/${t.id}`, tags: [section.name], difficulty: null })),
    ),
  };
}

async function fetchProfile(rawId) {
  const userId = String(rawId).trim();
  if (!/^\d+$/.test(userId)) {
    throw new JudgeError('En CSES se usa el ID numérico de usuario (lo ves en la URL de tu perfil, p. ej. cses.fi/user/12345).', {
      status: 400,
      code: 'BAD_HANDLE',
    });
  }
  const [info, tasks, status] = await Promise.all([publicInfo(userId), taskList(), userTaskStatus(userId)]);

  const solved = [];
  const unsolved = [];
  const tags = tasks.sections.map((section) => {
    let done = 0;
    let tried = 0;
    for (const task of section.tasks) {
      const s = status?.[task.id];
      const problem = { id: task.id, name: task.name, url: `${SITE}/problemset/task/${task.id}`, tags: [section.name], difficulty: null };
      if (s === 'AC') {
        done++;
        solved.push(problem);
      } else if (s === 'ATTEMPTED') {
        tried++;
        unsolved.push({ ...problem, lastVerdict: 'NOT_AC' });
      }
    }
    return withCanonical({ tag: section.name, solved: done, unsolved: tried, total: section.tasks.length, link: `${SITE}/problemset/list/` });
  });

  const totalTasks = tasks.sections.reduce((s, sec) => s + sec.tasks.length, 0);
  const weakTopics = status
    ? weakTopicsFromCoverage(tags.filter((t) => t.solved > 0 || t.unsolved > 0)).map((w) => ({
        ...w,
        hint: 'CSES ordena cada sección de más fácil a más difícil: sigue el orden de la lista.',
      }))
    : [];
  const recommendations = [];
  if (status) {
    for (const weak of weakTopics.slice(0, 3)) {
      const section = tasks.sections.find((s) => s.name === weak.tag);
      section?.tasks
        .filter((t) => status[t.id] !== 'AC')
        .slice(0, 4)
        .forEach((t) => recommendations.push({ id: t.id, name: t.name, url: `${SITE}/problemset/task/${t.id}`, difficulty: null, tags: [section.name], reason: `Siguiente en «${section.name}»` }));
    }
  }

  const submissions = Number(info.summary['Submission count']) || null;
  return buildResult('cses', userId, {
    profile: {
      handle: info.name ?? `#${userId}`,
      name: null,
      avatar: null,
      url: `${SITE}/user/${userId}`,
      rating: null,
      maxRating: null,
      rank: status ? `${solved.length}/${totalTasks} tareas` : null,
      country: null,
      organization: null,
      extra: [
        { label: 'Envíos', value: submissions ?? '—' },
        { label: 'Primer envío', value: info.summary['First submission'] ?? '—' },
        { label: 'Último envío', value: info.summary['Last submission'] ?? '—' },
      ],
    },
    capabilities: {
      solved: status ? 'full' : 'none',
      unsolved: status ? 'full' : 'none',
      tags: status ? 'counts' : 'none',
      verdicts: 'none',
      ratingHistory: false,
      activity: false,
    },
    notes: status
      ? ['Las secciones del problemset de CSES se usan como temas.']
      : [
          'CSES solo muestra los problemas resueltos a usuarios con sesión iniciada. Para verlos, pon la cookie PHPSESSID de tu sesión de cses.fi en server/.env como CSES_PHPSESSID (ver README).',
        ],
    stats: {
      solved: status ? solved.length : null,
      unsolved: status ? unsolved.length : null,
      attempted: status ? solved.length + unsolved.length : null,
      submissions,
      acRate: null,
      firstTryRate: null,
      total: totalTasks,
    },
    solved,
    unsolved,
    verdicts: null,
    tags: status ? tags : tags.map((t) => ({ ...t, solved: null, unsolved: null })),
    languages: info.languages,
    weakTopics,
    recommendations,
  });
}

export default {
  id: 'cses',
  name: 'CSES',
  site: 'https://cses.fi/problemset/',
  handleLabel: 'ID de usuario',
  handlePlaceholder: '12345',
  fetchProfile,
  fetchCatalog,
};
