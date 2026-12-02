// Small IndexedDB wrapper (design §5).

const DB_NAME = 'drivelog';
const DB_VERSION = 1;
export const STORES = ['car', 'fuelups', 'trips', 'places', 'photos', 'meta'];

let dbPromise = null;

export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = e => {
      const db = req.result;
      const old = e.oldVersion;
      if (old < 1) {
        db.createObjectStore('car', { keyPath: 'id' });
        const f = db.createObjectStore('fuelups', { keyPath: 'id' });
        f.createIndex('byDate', 'dateTime');
        f.createIndex('byOdometer', 'odometerKm');
        const t = db.createObjectStore('trips', { keyPath: 'id' });
        t.createIndex('byStart', 'startTime');
        t.createIndex('status', 'status');
        db.createObjectStore('places', { keyPath: 'id' });
        db.createObjectStore('photos', { keyPath: 'id' });
        db.createObjectStore('meta', { keyPath: 'key' });
      }
      // Future migrations: if (old < 2) { ... }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

const reqP = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const txDone = tx => new Promise((res, rej) => {
  tx.oncomplete = () => res();
  tx.onerror = () => rej(tx.error);
  tx.onabort = () => rej(tx.error || new Error('Transaction aborted'));
});

export async function get(store, key) {
  const db = await openDB();
  return reqP(db.transaction(store).objectStore(store).get(key));
}

export async function getAll(store) {
  const db = await openDB();
  return reqP(db.transaction(store).objectStore(store).getAll());
}

export async function put(store, value) {
  const db = await openDB();
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).put(value);
  await txDone(tx);
  return value;
}

export async function putMany(store, values) {
  const db = await openDB();
  const tx = db.transaction(store, 'readwrite');
  const os = tx.objectStore(store);
  values.forEach(v => os.put(v));
  await txDone(tx);
}

export async function del(store, key) {
  const db = await openDB();
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).delete(key);
  await txDone(tx);
}

export async function getMeta(key, fallback = null) {
  const rec = await get('meta', key);
  return rec ? rec.value : fallback;
}

export async function setMeta(key, value) {
  return put('meta', { key, value });
}

/** Replace the whole database content in ONE transaction (used by restore and demo data). */
export async function replaceAll(data) {
  const db = await openDB();
  const tx = db.transaction(STORES, 'readwrite');
  for (const s of STORES) {
    const os = tx.objectStore(s);
    os.clear();
    for (const v of data[s] || []) os.put(v);
  }
  await txDone(tx);
}

export async function clearAll() {
  return replaceAll({});
}
