// Cliente HTTP compartido por todos los conectores.
// - Respeta un intervalo mínimo entre peticiones por host (Codeforces pide 1 cada 2 s,
//   AtCoder Problems pide 1 por segundo).
// - Reintenta ante errores de red, 429 y 5xx.
// - Convierte fallos en JudgeError, que el servidor traduce a una respuesta HTTP.

const USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) CP-Helper/0.1';

const MIN_INTERVAL_MS = {
  'codeforces.com': 2000,
  'kenkoooo.com': 1000,
};
const DEFAULT_INTERVAL_MS = 250;

export class JudgeError extends Error {
  constructor(message, { status = 502, code = 'UPSTREAM_ERROR' } = {}) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function userNotFound(judgeName, handle) {
  return new JudgeError(`No se encontró el usuario "${handle}" en ${judgeName}.`, {
    status: 404,
    code: 'USER_NOT_FOUND',
  });
}

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Una "fila" por host: cada petición espera a que pase el intervalo desde la anterior.
const lanes = new Map();
function takeTurn(host) {
  const gap = MIN_INTERVAL_MS[host] ?? DEFAULT_INTERVAL_MS;
  const previous = lanes.get(host) ?? Promise.resolve(0);
  const turn = previous.then(async (lastStart) => {
    const wait = lastStart + gap - Date.now();
    if (wait > 0) await sleep(wait);
    return Date.now();
  });
  lanes.set(host, turn);
  return turn;
}

/**
 * Hace una petición y devuelve { status, ok, url, text, json() }.
 * No lanza por códigos 4xx: cada conector decide qué significa un 404.
 */
export async function request(url, { method = 'GET', headers = {}, body, timeout = 25000, retries = 2 } = {}) {
  const host = new URL(url).hostname.replace(/^www\./, '');
  for (let attempt = 0; ; attempt++) {
    await takeTurn(host);
    let res;
    try {
      res = await fetch(url, {
        method,
        body,
        redirect: 'follow',
        headers: { 'User-Agent': USER_AGENT, 'Accept-Language': 'en-US,en;q=0.8', ...headers },
        signal: AbortSignal.timeout(timeout),
      });
    } catch (err) {
      if (attempt < retries) {
        await sleep(800 * (attempt + 1));
        continue;
      }
      throw new JudgeError(`No se pudo conectar con ${host}: ${err.cause?.code ?? err.message}`);
    }
    if ((res.status === 429 || res.status >= 500) && attempt < retries) {
      await sleep(1500 * (attempt + 1));
      continue;
    }
    const text = await res.text();
    return {
      status: res.status,
      ok: res.ok,
      url: res.url,
      text,
      json() {
        try {
          return JSON.parse(text);
        } catch {
          throw new JudgeError(`${host} devolvió una respuesta que no es JSON (HTTP ${res.status}).`);
        }
      },
    };
  }
}

/** Atajo: GET que exige 2xx y devuelve JSON. */
export async function getJson(url, options) {
  const res = await request(url, options);
  if (!res.ok) throw new JudgeError(`${new URL(url).hostname} respondió HTTP ${res.status}.`);
  return res.json();
}
