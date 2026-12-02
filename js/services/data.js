// Data services: car, fuel-ups, trips, places, photos, settings.
import * as db from '../db.js';
import { uuid, toLocalISO, ts, round, haversine } from '../util.js';

// ---------- Car ----------
export const getCar = () => db.get('car', 'car');

export async function saveCar(data) {
  const existing = await getCar();
  const now = toLocalISO();
  return db.put('car', { ...existing, ...data, id: 'car', createdAt: existing?.createdAt || now, updatedAt: now });
}

// ---------- Settings ----------
export async function getSettings() {
  return { gpsEnabled: true, ...(await db.getMeta('settings', {})) };
}
export async function saveSettings(patch) {
  const s = await getSettings();
  return db.setMeta('settings', { ...s, ...patch });
}

// ---------- Fuel-ups ----------
export async function listFuelups() {
  const all = await db.getAll('fuelups');
  return all.sort((a, b) => ts(b.dateTime) - ts(a.dateTime));
}
export const getFuelup = id => db.get('fuelups', id);

export async function saveFuelup(f) {
  const now = toLocalISO();
  const rec = { ...f, id: f.id || uuid(), createdAt: f.createdAt || now, updatedAt: now };
  await db.put('fuelups', rec);
  return rec;
}

export async function deleteFuelup(id) {
  const f = await getFuelup(id);
  if (f?.photoId) await db.del('photos', f.photoId);
  await db.del('fuelups', id);
}

/**
 * FR-4: from the two most recently edited of {liters, ppl, total}, compute the third.
 * @param vals  {liters, ppl, total} numbers or null
 * @param order keys in edit order, most recent last
 */
export function computeThird(vals, order) {
  const recent = order.slice(-2);
  if (recent.length < 2) return null;
  const target = ['liters', 'ppl', 'total'].find(k => !recent.includes(k));
  const { liters, ppl, total } = vals;
  if (target === 'total' && liters > 0 && ppl > 0) return { key: 'total', value: round(liters * ppl, 2) };
  if (target === 'ppl' && liters > 0 && total > 0) return { key: 'ppl', value: round(total / liters, 3) };
  if (target === 'liters' && ppl > 0 && total > 0) return { key: 'liters', value: round(total / ppl, 2) };
  return null;
}

// ---------- Trips ----------
export async function listTrips() {
  const all = await db.getAll('trips');
  return all.sort((a, b) => ts(b.startTime) - ts(a.startTime));
}
export const getTrip = id => db.get('trips', id);

export async function getActiveTrip() {
  const all = await db.getAll('trips');
  return all.find(t => t.status === 'in_progress') || null;
}

export async function saveTrip(t) {
  const now = toLocalISO();
  const rec = { ...t, id: t.id || uuid(), createdAt: t.createdAt || now, updatedAt: now };
  if (rec.endOdometerKm != null && rec.startOdometerKm != null) {
    rec.distanceKm = round(rec.endOdometerKm - rec.startOdometerKm, 1);
  }
  await db.put('trips', rec);
  return rec;
}

export async function startTrip({ startOdometerKm, point }) {
  if (await getActiveTrip()) throw new Error('trip-running');
  const places = await listPlaces();
  const place = matchPlace(point, places);
  return saveTrip({
    status: 'in_progress',
    source: 'live',
    startTime: toLocalISO(),
    endTime: null,
    startOdometerKm,
    endOdometerKm: null,
    distanceKm: null,
    startPoint: point,
    endPoint: null,
    startPlaceId: place?.id || null,
    endPlaceId: null,
    startLabel: '',
    endLabel: '',
    labelsManual: false,
    note: '',
  });
}

export async function endTrip(id, { endOdometerKm, point, note }) {
  const trip = await getTrip(id);
  const places = await listPlaces();
  const place = matchPlace(point, places);
  return saveTrip({
    ...trip,
    status: 'done',
    endTime: toLocalISO(),
    endOdometerKm,
    endPoint: point,
    endPlaceId: place?.id || null,
    note: note ?? trip.note,
  });
}

export const deleteTrip = id => db.del('trips', id);

// ---------- Places ----------
export async function listPlaces() {
  const all = await db.getAll('places');
  return all.sort((a, b) => a.name.localeCompare(b.name, 'sk'));
}

export async function savePlace(p) {
  const now = toLocalISO();
  const rec = { radiusM: 150, ...p, id: p.id || uuid(), createdAt: p.createdAt || now, updatedAt: now };
  await db.put('places', rec);
  await relabelTrips();
  return rec;
}

export async function deletePlace(id) {
  await db.del('places', id);
  await relabelTrips();
}

/** FR-17: nearest place whose radius (plus GPS accuracy, max 100 m) contains the point. */
export function matchPlace(point, places) {
  if (!point) return null;
  let best = null;
  let bestD = Infinity;
  for (const p of places) {
    const d = haversine(point, p);
    const limit = (p.radiusM || 150) + Math.min(point.accuracyM || 0, 100);
    if (d <= limit && d < bestD) { best = p; bestD = d; }
  }
  return best;
}

/** FR-18: re-label trips whose labels were not set manually. */
export async function relabelTrips() {
  const [trips, places] = await Promise.all([db.getAll('trips'), db.getAll('places')]);
  const changed = [];
  for (const t of trips) {
    if (t.labelsManual) continue;
    const s = matchPlace(t.startPoint, places)?.id || null;
    const e = matchPlace(t.endPoint, places)?.id || null;
    if (s !== t.startPlaceId || e !== t.endPlaceId) changed.push({ ...t, startPlaceId: s, endPlaceId: e });
  }
  if (changed.length) await db.putMany('trips', changed);
}

/** Display label for a trip end ('start' | 'end'). Returns '' if unknown. */
export function tripLabel(trip, placesById, which) {
  const pid = which === 'start' ? trip.startPlaceId : trip.endPlaceId;
  if (pid && placesById[pid]) return placesById[pid].name;
  return (which === 'start' ? trip.startLabel : trip.endLabel) || '';
}

// ---------- Photos ----------
export async function savePhoto({ blob, width, height }) {
  const rec = { id: uuid(), blob, width, height, createdAt: toLocalISO() };
  await db.put('photos', rec);
  return rec.id;
}
export const getPhoto = id => db.get('photos', id);
export const deletePhoto = id => db.del('photos', id);

// ---------- Aggregates ----------
export async function loadAll() {
  const [car, fuelups, trips, places, settings] = await Promise.all([
    getCar(), listFuelups(), listTrips(), listPlaces(), getSettings(),
  ]);
  const placesById = Object.fromEntries(places.map(p => [p.id, p]));
  return { car, fuelups, trips, places, placesById, settings };
}
