// Shared helpers: ids, numbers, dates, formatting, geo math, HTML escaping.

export function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/** Parse a user-typed number; accepts "1,659", "1.659", "1 234,5". Returns null if empty/invalid. */
export function parseNum(value) {
  if (value === null || value === undefined) return null;
  const s = String(value).trim().replace(/[\s ]/g, '').replace(',', '.');
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export const round = (n, d = 0) => {
  const f = 10 ** d;
  return Math.round((n + Number.EPSILON) * f) / f;
};

export function fmtNum(n, d = 0) {
  if (n === null || n === undefined || !Number.isFinite(n)) return '–';
  return n.toLocaleString('sk-SK', { minimumFractionDigits: d, maximumFractionDigits: d });
}
export const fmtMoney = n => `${fmtNum(n, 2)} €`;
export const fmtPpl = n => `${fmtNum(n, 3)} €`;
export const fmtKm = n => `${fmtNum(n, 0)} km`;
export const fmtL = n => `${fmtNum(n, 2)} l`;
export const fmtCons = n => `${fmtNum(n, 1)} l/100 km`;

/** Value for a text input (comma decimal, no thousands separator). */
export function numToInput(n, d) {
  if (n === null || n === undefined || !Number.isFinite(n)) return '';
  const s = d === undefined ? String(n) : String(round(n, d));
  return s.replace('.', ',');
}

const pad = n => String(n).padStart(2, '0');

/** Local ISO 8601 string with UTC offset, e.g. 2026-11-30T17:42:00+01:00 */
export function toLocalISO(date = new Date()) {
  const off = -date.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  const a = Math.abs(off);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}${sign}${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
}

export const ts = iso => (iso ? new Date(iso).getTime() : 0);

/** ISO → value for <input type="datetime-local"> */
export function toInputDT(iso) {
  const d = iso ? new Date(iso) : new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
/** <input type="datetime-local"> value → local ISO */
export function fromInputDT(value) {
  if (!value) return null;
  const d = new Date(value); // parsed as local time
  return Number.isNaN(d.getTime()) ? null : toLocalISO(d);
}

export function fmtDate(iso) {
  if (!iso) return '–';
  const d = new Date(iso);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}
export function fmtTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export const fmtDateTime = iso => (iso ? `${fmtDate(iso)} ${fmtTime(iso)}` : '–');

export function fmtDuration(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '–';
  const min = Math.round(ms / 60000);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return `${h} h ${pad(min % 60)} min`;
}

export const monthKey = iso => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};

/** Distance in meters between two {lat, lon} points. */
export function haversine(a, b) {
  const R = 6371000;
  const toRad = x => (x * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export const mapsLink = p => `https://maps.apple.com/?ll=${p.lat},${p.lon}&q=${p.lat},${p.lon}`;
