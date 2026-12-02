// Backup / restore (design §6.7) and demo data generator (design §12).
import * as db from '../db.js';
import { toLocalISO, uuid, round } from '../util.js';

const SCHEMA_VERSION = 1;

const blobToBase64 = blob => new Promise((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(String(r.result).split(',')[1] || '');
  r.onerror = () => rej(r.error);
  r.readAsDataURL(blob);
});

function base64ToBlob(b64, mime) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

export async function buildBackup() {
  const [car, fuelups, trips, places, photos, meta] = await Promise.all(
    ['car', 'fuelups', 'trips', 'places', 'photos', 'meta'].map(s => db.getAll(s))
  );
  const photosOut = [];
  for (const p of photos) {
    photosOut.push({ id: p.id, mime: p.blob.type || 'image/jpeg', width: p.width, height: p.height, createdAt: p.createdAt, dataBase64: await blobToBase64(p.blob) });
  }
  return {
    app: 'DriveLog',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: toLocalISO(),
    car: car[0] || null,
    fuelups,
    trips,
    places,
    meta: meta.filter(m => m.key !== 'lastBackupAt'),
    photos: photosOut,
  };
}

/** Creates the backup file and opens the iOS share sheet. Returns true if done, false if cancelled. */
export async function exportBackup() {
  const data = await buildBackup();
  const date = toLocalISO().slice(0, 10);
  const name = `drivelog-backup-${date}.json`;
  const file = new File([JSON.stringify(data)], name, { type: 'application/json' });

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
    } catch (e) {
      if (e && e.name === 'AbortError') return false;
      downloadFile(file);
    }
  } else {
    downloadFile(file);
  }
  await db.setMeta('lastBackupAt', toLocalISO());
  return true;
}

function downloadFile(file) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** Parses and validates a backup file. Throws Error('invalid') when not a DriveLog backup. */
export async function readBackupFile(file) {
  let data;
  try { data = JSON.parse(await file.text()); } catch { throw new Error('invalid'); }
  if (!data || data.app !== 'DriveLog' || typeof data.schemaVersion !== 'number' || data.schemaVersion > SCHEMA_VERSION) {
    throw new Error('invalid');
  }
  return data;
}

/** Replaces all data in one transaction – a failed import leaves old data intact. */
export async function restoreBackup(data) {
  const photos = (data.photos || []).map(p => ({
    id: p.id, width: p.width, height: p.height, createdAt: p.createdAt, blob: base64ToBlob(p.dataBase64, p.mime),
  }));
  await db.replaceAll({
    car: data.car ? [data.car] : [],
    fuelups: data.fuelups || [],
    trips: data.trips || [],
    places: data.places || [],
    photos,
    meta: [...(data.meta || []), { key: 'lastBackupAt', value: data.exportedAt }],
  });
}

// ---------- Demo data (developer setting) ----------
export async function generateDemoData(now = new Date()) {
  const rnd = (a, b) => a + Math.random() * (b - a);
  const home = { id: uuid(), name: 'Domov', lat: 48.1486, lon: 17.1077, radiusM: 150 };
  const work = { id: uuid(), name: 'Práca', lat: 48.1702, lon: 17.1340, radiusM: 150 };
  const shop = { id: uuid(), name: 'Obchod', lat: 48.1350, lon: 17.1200, radiusM: 150 };
  const parents = { id: uuid(), name: 'Rodičia', lat: 48.3774, lon: 17.5872, radiusM: 200 };
  const places = [home, work, shop, parents];
  const nowIso = toLocalISO(now);
  places.forEach(p => { p.createdAt = nowIso; p.updatedAt = nowIso; });

  const startDate = new Date(now.getTime() - 365 * 86400000);
  let odo = 85000;
  const car = { id: 'car', name: 'Octavia', make: 'Škoda', model: 'Octavia III', plate: 'BA123XY', fuelType: 'petrol', tankCapacityL: 50, initialOdometerKm: odo, createdAt: toLocalISO(startDate), updatedAt: nowIso };

  const trips = [];
  const fuelups = [];
  let fuelInTank = 45;
  const tank = 50;
  const cons = 6.6;
  let price = 1.62;
  const stations = ['Slovnaft Einsteinova', 'OMV Bajkalská', 'Shell Vajnorská'];

  const point = (p, jitter = 0.0004) => ({ lat: round(p.lat + rnd(-jitter, jitter), 6), lon: round(p.lon + rnd(-jitter, jitter), 6), accuracyM: Math.round(rnd(5, 30)) });

  const addTrip = (from, to, km, startAt, durMin) => {
    const endAt = new Date(startAt.getTime() + durMin * 60000);
    const t = {
      id: uuid(), status: 'done', source: 'live',
      startTime: toLocalISO(startAt), endTime: toLocalISO(endAt),
      startOdometerKm: odo, endOdometerKm: odo + km, distanceKm: km,
      startPoint: point(from), endPoint: point(to),
      startPlaceId: from.id, endPlaceId: to.id, startLabel: '', endLabel: '', labelsManual: false,
      note: '', createdAt: toLocalISO(startAt), updatedAt: toLocalISO(endAt),
    };
    trips.push(t);
    odo += km;
    fuelInTank -= (km * cons * rnd(0.9, 1.15)) / 100;
    if (fuelInTank < 12) refuel(new Date(endAt.getTime() + 5 * 60000));
  };

  const refuel = at => {
    price = round(Math.min(1.79, Math.max(1.49, price + rnd(-0.03, 0.03))), 3);
    const full = Math.random() > 0.12;
    const liters = round(full ? tank - fuelInTank : rnd(15, 25), 2);
    fuelInTank = full ? tank : fuelInTank + liters;
    fuelups.push({
      id: uuid(), dateTime: toLocalISO(at), odometerKm: odo, liters, pricePerLiter: price,
      totalPrice: round(liters * price, 2), fullTank: full, missedPrevious: false,
      station: stations[Math.floor(Math.random() * stations.length)], location: null,
      photoId: null, note: '', createdAt: toLocalISO(at), updatedAt: toLocalISO(at),
    });
  };

  refuel(new Date(startDate.getTime() + 3600000));

  for (let d = new Date(startDate); d < now; d = new Date(d.getTime() + 86400000)) {
    const wd = (d.getDay() + 6) % 7;
    const at = (h, m) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m);
    if (wd < 5 && Math.random() > 0.15) {
      addTrip(home, work, Math.round(rnd(11, 13)), at(7, Math.floor(rnd(15, 55))), Math.round(rnd(18, 35)));
      if (Math.random() > 0.6) addTrip(work, shop, Math.round(rnd(3, 6)), at(16, Math.floor(rnd(30, 59))), Math.round(rnd(10, 20)));
      addTrip(Math.random() > 0.6 ? shop : work, home, Math.round(rnd(4, 13)), at(17, Math.floor(rnd(20, 59))), Math.round(rnd(15, 40)));
    } else if (wd >= 5) {
      if (Math.random() > 0.5) {
        addTrip(home, shop, Math.round(rnd(3, 5)), at(10, Math.floor(rnd(0, 59))), Math.round(rnd(8, 15)));
        addTrip(shop, home, Math.round(rnd(3, 5)), at(11, Math.floor(rnd(0, 59))), Math.round(rnd(8, 15)));
      }
      if (wd === 6 && Math.random() > 0.65) {
        addTrip(home, parents, Math.round(rnd(58, 63)), at(13, Math.floor(rnd(0, 30))), Math.round(rnd(45, 60)));
        addTrip(parents, home, Math.round(rnd(58, 63)), at(19, Math.floor(rnd(0, 30))), Math.round(rnd(45, 60)));
      }
    }
  }

  await db.replaceAll({ car: [car], fuelups, trips, places, photos: [], meta: [{ key: 'lastBackupAt', value: nowIso }] });
}
