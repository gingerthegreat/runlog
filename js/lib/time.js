// Pure date, duration and pace helpers. No DOM, so they run in tests too.
// Dates are plain 'YYYY-MM-DD' strings in the athlete's time zone (Asia/Manila);
// arithmetic happens on UTC midnights so the device's own zone never leaks in.

export const DEFAULT_TZ = 'Asia/Manila';
const DAY_MS = 86400000;
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Today's date as YYYY-MM-DD in the given IANA time zone. */
export function todayISO(tz = DEFAULT_TZ, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const get = (type) => parts.find((p) => p.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function isoToUTC(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function utcToISO(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

export function isValidISO(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && utcToISO(isoToUTC(s)) === s;
}

export function addDays(iso, n) {
  return utcToISO(isoToUTC(iso) + n * DAY_MS);
}

/** Whole days from a to b (positive when b is later). */
export function daysBetween(a, b) {
  return Math.round((isoToUTC(b) - isoToUTC(a)) / DAY_MS);
}

/** 0 = Monday … 6 = Sunday. */
export function weekday(iso) {
  return (new Date(isoToUTC(iso)).getUTCDay() + 6) % 7;
}

export function mondayOf(iso) {
  return addDays(iso, -weekday(iso));
}

export function weekdayName(iso) {
  return WEEKDAYS[weekday(iso)];
}

/** 'Sat 5 Dec' */
export function fmtDay(iso) {
  const d = new Date(isoToUTC(iso));
  return `${WEEKDAYS[weekday(iso)]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** '5 Dec' */
export function fmtShort(iso) {
  const d = new Date(isoToUTC(iso));
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** '5 Dec 2026' */
export function fmtDate(iso) {
  const d = new Date(isoToUTC(iso));
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/**
 * Parse a duration typed by a runner into seconds.
 * Accepts '40:32', '1:05:10', digits typed on a number pad ('4032' → 40:32,
 * '10510' → 1:05:10), '.' or ',' as separators, and a bare 1–2 digit number as
 * minutes ('45' → 45:00). Returns null for empty or impossible input.
 */
export function parseDuration(input) {
  if (input == null) return null;
  let s = String(input).trim();
  if (!s) return null;
  s = s.replace(/[.,]/g, ':');
  let parts;
  if (/^\d+$/.test(s)) {
    if (s.length <= 2) {
      const min = Number(s);
      return min > 0 ? min * 60 : null;
    }
    if (s.length > 6) return null;
    const hr = s.slice(0, -4);
    parts = hr ? [hr, s.slice(-4, -2), s.slice(-2)] : [s.slice(0, -2), s.slice(-2)];
  } else if (/^\d+(:\d{1,2}){1,2}$/.test(s)) {
    parts = s.split(':');
  } else {
    return null;
  }
  const n = parts.map(Number);
  let total;
  if (n.length === 2) {
    const [m, sec] = n;
    if (sec >= 60) return null;
    total = m * 60 + sec;
  } else {
    const [h, m, sec] = n;
    if (m >= 60 || sec >= 60) return null;
    total = h * 3600 + m * 60 + sec;
  }
  return total > 0 ? total : null;
}

/** 2432 → '40:32', 6438 → '1:47:18'. */
export function formatDuration(sec) {
  if (sec == null || !isFinite(sec) || sec <= 0) return '';
  const t = Math.round(sec);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/**
 * Live formatting for the duration field on a number pad: keeps digits only and
 * inserts colons from the right, so typing 4-0-3-2 shows '40:32'.
 */
export function formatDurationTyping(raw) {
  const d = String(raw || '').replace(/\D/g, '').replace(/^0+(?=\d{3})/, '').slice(0, 6);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, -2)}:${d.slice(-2)}`;
  return `${d.slice(0, -4)}:${d.slice(-4, -2)}:${d.slice(-2)}`;
}

/** Parse a distance typed with '.' or ',' as the decimal mark. */
export function parseKm(input) {
  if (input == null || input === '') return null;
  const s = String(input).trim().replace(',', '.');
  if (!/^\d*\.?\d+$|^\d+\.$/.test(s)) return null;
  const n = Number(s);
  return isFinite(n) && n >= 0 ? n : null;
}

/** Seconds per km, or null when it can't be worked out. */
export function paceSecPerKm(distanceKm, durationSec) {
  if (!distanceKm || !durationSec || distanceKm <= 0 || durationSec <= 0) return null;
  return durationSec / distanceKm;
}

/** 468.2 → '7:48' (min/km). */
export function formatPace(secPerKm) {
  if (secPerKm == null || !isFinite(secPerKm)) return '';
  const t = Math.round(secPerKm);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

/** Pace string for a log, e.g. '7:48'. */
export function logPace(log) {
  return formatPace(paceSecPerKm(log.distanceKm, parseDuration(log.duration)));
}

/** Round to 2 dp and drop trailing zeros: 5 → '5', 6.5 → '6.5', 3.35 → '3.35'. */
export function fmtKm(x) {
  if (x == null || !isFinite(x)) return '';
  return String(Math.round(x * 100) / 100);
}

/** One decimal, always shown: 12.4, 0.0. */
export function fmtKm1(x) {
  return (Math.round((x || 0) * 10) / 10).toFixed(1);
}
