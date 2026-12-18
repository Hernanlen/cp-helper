import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

export function useLocalStorage(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw != null ? JSON.parse(raw) : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // almacenamiento lleno o bloqueado: se ignora
    }
  }, [key, value]);
  return [value, setValue];
}

/** Ancho y alto de un elemento (para gráficos que llenan su tarjeta). */
export function useElementSize() {
  const ref = useRef(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    setSize({ width: el.clientWidth, height: el.clientHeight });
    const observer = new ResizeObserver(([entry]) =>
      setSize({ width: Math.floor(entry.contentRect.width), height: Math.floor(entry.contentRect.height) }),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, size];
}

/** Ruta simple basada en el hash (#overview, #codeforces, #accounts). */
export function useHashRoute(fallback) {
  const read = () => decodeURIComponent(window.location.hash.slice(1)) || fallback;
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const onChange = () => setRoute(read());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  });
  const navigate = useCallback((next) => {
    window.location.hash = next;
    window.scrollTo({ top: 0 });
  }, []);
  return [route, navigate];
}
