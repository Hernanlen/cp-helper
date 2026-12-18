// Caché en memoria con TTL, deduplicación de peticiones simultáneas y,
// opcionalmente, persistencia en disco (para recursos grandes como el
// problemset de Codeforces o la lista de problemas de AtCoder).
import fs from 'node:fs/promises';
import path from 'node:path';

// En Vercel solo /tmp se puede escribir; ahí dura mientras la instancia siga viva.
const CACHE_DIR = process.env.VERCEL ? '/tmp/cp-helper-cache' : path.resolve(import.meta.dirname, '../../.cache');
const memory = new Map(); // key -> { expires, value }
const inflight = new Map(); // key -> Promise

export const MINUTE = 60 * 1000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

const fileFor = (key) => path.join(CACHE_DIR, `${key.replace(/[^a-z0-9_.-]/gi, '_')}.json`);

async function readDisk(key, ttlMs) {
  try {
    const raw = JSON.parse(await fs.readFile(fileFor(key), 'utf8'));
    if (Date.now() - raw.savedAt < ttlMs) return raw;
  } catch {
    // sin caché en disco o archivo corrupto: se vuelve a pedir
  }
  return undefined;
}

async function writeDisk(key, value) {
  await fs.mkdir(CACHE_DIR, { recursive: true });
  await fs.writeFile(fileFor(key), JSON.stringify({ savedAt: Date.now(), value }));
}

function prune() {
  if (memory.size < 300) return;
  const now = Date.now();
  for (const [key, entry] of memory) if (entry.expires <= now) memory.delete(key);
}

/**
 * Devuelve el valor cacheado bajo `key` o lo calcula con `producer()`.
 * Si varias peticiones piden la misma clave a la vez, comparten la misma promesa.
 */
export async function cached(key, ttlMs, producer, { disk = false } = {}) {
  const hit = memory.get(key);
  if (hit && hit.expires > Date.now()) return hit.value;
  if (inflight.has(key)) return inflight.get(key);

  const pending = (async () => {
    if (disk) {
      const stored = await readDisk(key, ttlMs);
      if (stored) {
        memory.set(key, { expires: stored.savedAt + ttlMs, value: stored.value });
        return stored.value;
      }
    }
    const value = await producer();
    prune();
    memory.set(key, { expires: Date.now() + ttlMs, value });
    if (disk) await writeDisk(key, value).catch(() => {});
    return value;
  })();

  inflight.set(key, pending);
  try {
    return await pending;
  } finally {
    inflight.delete(key);
  }
}

export function invalidate(key) {
  memory.delete(key);
}
