export async function getMeta() {
  const res = await fetch('/api/judges');
  if (!res.ok) throw new Error(`No se pudo contactar al servidor (HTTP ${res.status}).`);
  return res.json();
}

export async function getProfile(judge, handle, refresh = false) {
  const res = await fetch(`/api/profile/${judge}/${encodeURIComponent(handle)}${refresh ? '?refresh=1' : ''}`);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(body.error ?? `Error HTTP ${res.status}`);
    err.code = body.code;
    throw err;
  }
  return body;
}

export async function getContests(judge, refresh = false) {
  const res = await fetch(`/api/contests/${judge}${refresh ? '?refresh=1' : ''}`);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `Error HTTP ${res.status}`);
  return body;
}

// El catálogo de un juez no depende del usuario: se pide una sola vez por sesión.
const catalogs = new Map();

export function getCatalog(judge) {
  if (!catalogs.has(judge)) {
    const promise = fetch(`/api/catalog/${judge}`).then(async (res) => {
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? `Error HTTP ${res.status}`);
      return body;
    });
    promise.catch(() => catalogs.delete(judge));
    catalogs.set(judge, promise);
  }
  return catalogs.get(judge);
}
