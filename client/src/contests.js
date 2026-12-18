// Estado de la sección Contests: qué jueces se tienen en cuenta y los contests de cada uno.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getContests } from './api.js';
import { useLocalStorage } from './hooks.js';

// short: sigla que acompaña siempre al color, para no depender solo de él.
// optIn: vienen apagados porque sus contests los crean los usuarios y taparían a los demás.
const CONTEST_STYLE = {
  codeforces: { color: '#3b82f6', short: 'CF' },
  atcoder: { color: '#e84fb0', short: 'AC' },
  leetcode: { color: '#ff9a4d', short: 'LC' },
  codechef: { color: '#b4532f', short: 'CC' },
  hackerrank: { color: '#16a34a', short: 'HR' },
  vjudge: { color: '#2dd4bf', short: 'VJ', optIn: true },
  umsa: { color: '#fde047', short: 'JV' },
  kattis: { color: '#d5c9ff', short: 'KT', optIn: true },
};

export const contestStyle = (id) => CONTEST_STYLE[id] ?? { color: '#a99cc9', short: id.slice(0, 2).toUpperCase() };

/**
 * `judges` es la lista del servidor; `active` evita pedir contests mientras nadie los mira.
 * Solo se consultan los jueces encendidos. La elección se guarda en este navegador.
 */
export function useContests(judges, active) {
  const [prefs, setPrefs] = useLocalStorage('cp-helper:contest-judges', {});
  // judgeId -> { status: 'loading' | 'ok' | 'error', contests, error }
  const [results, setResults] = useState({});
  const requested = useRef(new Set());

  const available = useMemo(() => judges.filter((j) => j.contests), [judges]);
  const isOn = useCallback((id) => prefs[id] ?? !contestStyle(id).optIn, [prefs]);

  const load = useCallback(async (id, refresh = false) => {
    requested.current.add(id);
    setResults((r) => ({ ...r, [id]: { status: 'loading', contests: r[id]?.contests ?? [], error: null } }));
    try {
      const { contests } = await getContests(id, refresh);
      setResults((r) => ({ ...r, [id]: { status: 'ok', contests, error: null } }));
    } catch (e) {
      requested.current.delete(id); // se reintenta al volver a encenderlo o al actualizar
      setResults((r) => ({ ...r, [id]: { ...r[id], status: 'error', error: e.message } }));
    }
  }, []);

  useEffect(() => {
    if (!active) return;
    for (const j of available) if (isOn(j.id) && !requested.current.has(j.id)) load(j.id);
  }, [active, available, isOn, load]);

  const contests = useMemo(
    () =>
      available
        .filter((j) => isOn(j.id))
        .flatMap((j) => (results[j.id]?.contests ?? []).map((c) => ({ ...c, key: `${j.id}:${c.id}`, judgeId: j.id, judgeName: j.name })))
        .sort((a, b) => a.start - b.start || a.judgeName.localeCompare(b.judgeName) || a.name.localeCompare(b.name)),
    [available, isOn, results],
  );

  return {
    available,
    unavailable: judges.filter((j) => !j.contests),
    results,
    contests,
    isOn,
    loading: available.some((j) => isOn(j.id) && results[j.id]?.status === 'loading'),
    errors: available.filter((j) => isOn(j.id) && results[j.id]?.status === 'error').map((j) => `${j.name}: ${results[j.id].error}`),
    toggle: (id) => setPrefs((p) => ({ ...p, [id]: !(p[id] ?? !contestStyle(id).optIn) })),
    setAll: (on) => setPrefs(Object.fromEntries(available.map((j) => [j.id, on]))),
    refresh: () => available.filter((j) => isOn(j.id)).forEach((j) => load(j.id, true)),
  };
}

/** Hora actual en ms, que se actualiza sola para las cuentas regresivas. */
export function useNow(everyMs = 30000) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
}

// Todo lo que sigue usa la zona horaria del navegador.
export const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone.replaceAll('_', ' ');

export const dayKey = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export const startDay = (contest) => dayKey(new Date(contest.start * 1000));

export const clock = (unixSeconds) =>
  new Date(unixSeconds * 1000).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function dayTitle(key, now) {
  const [y, m, d] = key.split('-').map(Number);
  const text = new Date(y, m - 1, d).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' });
  const today = new Date(now);
  if (key === dayKey(today)) return `Hoy · ${text}`;
  if (key === dayKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1))) return `Mañana · ${text}`;
  return capital(text);
}

export const monthTitle = (date) => capital(date.toLocaleDateString('es', { month: 'long', year: 'numeric' }));

/** 5400 → "1 h 30 min"; 190800 → "2 d 5 h". */
export function span(seconds) {
  const minutes = Math.max(1, Math.round(seconds / 60));
  const d = Math.floor(minutes / 1440);
  const h = Math.floor((minutes % 1440) / 60);
  const m = minutes % 60;
  if (d) return h ? `${d} d ${h} h` : `${d} d`;
  if (h) return m ? `${h} h ${m} min` : `${h} h`;
  return `${m} min`;
}
