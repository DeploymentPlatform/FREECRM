const locale = (currency) => (currency === 'INR' ? 'en-IN' : undefined);

export function money(n, currency = 'INR', { compact = false } = {}) {
  if (n === null || n === undefined || n === '') return '';
  try {
    return new Intl.NumberFormat(locale(currency), {
      style: 'currency',
      currency,
      maximumFractionDigits: compact ? 1 : 0,
      notation: compact ? 'compact' : 'standard',
    }).format(Number(n));
  } catch {
    return `${currency} ${Number(n).toLocaleString()}`;
  }
}

export function number(n, { compact = false } = {}) {
  if (n === null || n === undefined || n === '') return '';
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 2, notation: compact ? 'compact' : 'standard' }).format(Number(n));
}

/** 'YYYY-MM-DD' strings are local dates; parse them without timezone shifts. */
export function parseDate(value) {
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatDate(value) {
  const d = parseDate(value);
  if (!d) return '';
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatDateTime(value) {
  const d = parseDate(value);
  if (!d) return '';
  return d.toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function timeAgo(value) {
  const d = parseDate(value);
  if (!d) return '';
  const s = Math.round((Date.now() - d.getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`;
  return formatDate(value);
}

export function todayStr(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Due label for tasks: Overdue / Today / Tomorrow / date */
export function dueInfo(dueAt) {
  if (!dueAt) return { label: 'No date', tone: 'muted', group: 'none' };
  const d = new Date(dueAt);
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startTomorrow = new Date(startToday.getTime() + 86400_000);
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  if (d < now) return { label: d < startToday ? `Overdue · ${formatDate(dueAt)}` : `Overdue · ${time}`, tone: 'danger', group: 'overdue' };
  if (d < startTomorrow) return { label: `Today · ${time}`, tone: 'warn', group: 'today' };
  if (d < new Date(startTomorrow.getTime() + 86400_000)) return { label: `Tomorrow · ${time}`, tone: 'muted', group: 'upcoming' };
  return { label: formatDateTime(dueAt), tone: 'muted', group: 'upcoming' };
}

export function initials(name = '') {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('') || '?';
}

export function phoneDigits(phone = '') {
  return String(phone).replace(/[^\d]/g, '');
}

export function slugify(text, fallback = 'field') {
  const s = String(text || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 50);
  if (!s) return fallback;
  return /^[a-z]/.test(s) ? s : `${fallback}_${s}`.slice(0, 50);
}
