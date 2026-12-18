// Rutas de la API. Las usa el servidor local (index.js) y la función de Vercel (api/index.js).
import express from 'express';
import compression from 'compression';
import { judges, judgeById } from './judges/index.js';
import { cached, invalidate, MINUTE, HOUR } from './lib/cache.js';
import { JudgeError } from './lib/http.js';
import { TOPIC_LABELS } from './lib/topics.js';
import { VERDICT_LABELS, VERDICT_HINTS } from './lib/analysis.js';
import { upcomingOnly } from './lib/contests.js';

const PROFILE_TTL = 10 * MINUTE;
const CONTESTS_TTL = 20 * MINUTE;
const HANDLE_RE = /^[A-Za-z0-9_.\-]{1,64}$/;

const app = express();
// El catálogo de Codeforces pesa ~1,5 MB en JSON: comprimido baja a una fracción.
app.use(compression());

app.get('/api/judges', (_req, res) => {
  res.json({
    judges: judges.map(({ id, name, site, handleLabel, handlePlaceholder, fetchCatalog, fetchContests }) => ({
      id,
      name,
      site,
      handleLabel,
      handlePlaceholder,
      catalog: Boolean(fetchCatalog),
      contests: Boolean(fetchContests),
    })),
    topics: TOPIC_LABELS,
    verdicts: VERDICT_LABELS,
    verdictHints: VERDICT_HINTS,
  });
});

app.get('/api/profile/:judge/:handle', async (req, res) => {
  const judge = judgeById[req.params.judge];
  const handle = req.params.handle.trim();
  if (!judge) return res.status(404).json({ error: 'Juez desconocido.', code: 'UNKNOWN_JUDGE' });
  if (!HANDLE_RE.test(handle)) return res.status(400).json({ error: 'El usuario tiene caracteres no válidos.', code: 'BAD_HANDLE' });

  const key = `profile:${judge.id}:${handle.toLowerCase()}`;
  if (req.query.refresh) invalidate(key);
  const started = Date.now();
  try {
    const data = await cached(key, PROFILE_TTL, () => judge.fetchProfile(handle));
    console.log(`[${judge.id}] ${handle} ok (${Date.now() - started} ms)`);
    res.json(data);
  } catch (err) {
    const status = err instanceof JudgeError ? err.status : 500;
    // Un usuario inexistente o mal escrito (4xx) no es una falla del servidor.
    (status >= 500 ? console.error : console.warn)(`[${judge.id}] ${handle} -> ${status}: ${err.message}`);
    if (!(err instanceof JudgeError)) console.error(err.stack);
    res.status(status).json({
      error: err instanceof JudgeError ? err.message : `Error interno al procesar ${judge.name}.`,
      code: err.code ?? 'INTERNAL',
    });
  }
});

// Catálogo completo de problemas del juez (solo los que lo publican), para marcar tu estado en cada uno.
app.get('/api/catalog/:judge', async (req, res) => {
  const judge = judgeById[req.params.judge];
  if (!judge) return res.status(404).json({ error: 'Juez desconocido.', code: 'UNKNOWN_JUDGE' });
  if (!judge.fetchCatalog) return res.status(404).json({ error: `El catálogo completo no está disponible para ${judge.name}.`, code: 'NO_CATALOG' });
  try {
    const data = await cached(`catalog:${judge.id}`, HOUR, () => judge.fetchCatalog());
    res.set('Cache-Control', 'private, max-age=3600');
    res.json(data);
  } catch (err) {
    const status = err instanceof JudgeError ? err.status : 500;
    console.error(`[${judge.id}] catálogo -> ${status}: ${err.message}`);
    res.status(status).json({ error: err instanceof JudgeError ? err.message : `No se pudo leer el catálogo de ${judge.name}.`, code: err.code ?? 'INTERNAL' });
  }
});

// Contests en curso y próximos de un juez. No dependen del usuario.
app.get('/api/contests/:judge', async (req, res) => {
  const judge = judgeById[req.params.judge];
  if (!judge) return res.status(404).json({ error: 'Juez desconocido.', code: 'UNKNOWN_JUDGE' });
  if (!judge.fetchContests) return res.status(404).json({ error: `${judge.name} no publica las fechas de sus contests.`, code: 'NO_CONTESTS' });
  const key = `contests:${judge.id}`;
  if (req.query.refresh) invalidate(key);
  try {
    const contests = await cached(key, CONTESTS_TTL, () => judge.fetchContests());
    res.json({ judge: judge.id, contests: upcomingOnly(contests) });
  } catch (err) {
    const status = err instanceof JudgeError ? err.status : 500;
    console.error(`[${judge.id}] contests -> ${status}: ${err.message}`);
    res.status(status).json({ error: err instanceof JudgeError ? err.message : `No se pudieron leer los contests de ${judge.name}.`, code: err.code ?? 'INTERNAL' });
  }
});

export default app;
