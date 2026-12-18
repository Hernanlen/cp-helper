const numberFormat = new Intl.NumberFormat('es');
const compactFormat = new Intl.NumberFormat('es', { notation: 'compact', maximumFractionDigits: 1 });

export const num = (n) => (n == null || Number.isNaN(n) ? '—' : numberFormat.format(n));
export const compact = (n) => (n == null ? '—' : n >= 10000 ? compactFormat.format(n) : numberFormat.format(n));
export const pct = (x, digits = 0) => (x == null || Number.isNaN(x) ? '—' : `${(x * 100).toFixed(digits)}%`);

export function date(unixSeconds, opts = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!unixSeconds) return '—';
  return new Date(unixSeconds * 1000).toLocaleDateString('es', opts);
}

export function dayLabel(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function relative(ms) {
  const s = (Date.now() - ms) / 1000;
  if (s < 60) return 'hace un momento';
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`;
  if (s < 86400) return `hace ${Math.floor(s / 3600)} h`;
  return `hace ${Math.floor(s / 86400)} d`;
}

export const plural = (n, one, many) => `${num(n)} ${n === 1 ? one : many}`;
