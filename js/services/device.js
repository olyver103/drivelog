// Device features: GPS (design §6.4) and photo compression (design §6.5).
import { getSettings } from './data.js';

/** Always resolves: {lat, lon, accuracyM} or null. Never throws, never blocks longer than ~10 s. */
export async function getPosition({ timeout = 10000, maximumAge = 0 } = {}) {
  const settings = await getSettings();
  if (!settings.gpsEnabled || !('geolocation' in navigator)) return null;
  return new Promise(resolve => {
    let done = false;
    const finish = v => { if (!done) { done = true; resolve(v); } };
    const timer = setTimeout(() => finish(null), timeout + 500);
    try {
      navigator.geolocation.getCurrentPosition(
        pos => {
          clearTimeout(timer);
          finish({
            lat: Math.round(pos.coords.latitude * 1e6) / 1e6,
            lon: Math.round(pos.coords.longitude * 1e6) / 1e6,
            accuracyM: Math.round(pos.coords.accuracy),
          });
        },
        () => { clearTimeout(timer); finish(null); },
        { enableHighAccuracy: true, timeout, maximumAge }
      );
    } catch {
      clearTimeout(timer);
      finish(null);
    }
  });
}

const MAX_SIDE = 1280;
const MAX_BYTES = 300 * 1024;

async function decode(file) {
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* fall through */ }
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

const toBlob = (canvas, q) => new Promise(res => canvas.toBlob(res, 'image/jpeg', q));

/** Compress a photo to JPEG, longest side ≤ 1280 px, ≤ 300 KB when possible. */
export async function compressImage(file) {
  const img = await decode(file);
  const w0 = img.width, h0 = img.height;
  const scale = Math.min(1, MAX_SIDE / Math.max(w0, h0));
  const width = Math.round(w0 * scale), height = Math.round(h0 * scale);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d').drawImage(img, 0, 0, width, height);
  if (img.close) img.close();
  let blob = await toBlob(canvas, 0.7);
  if (blob.size > MAX_BYTES) blob = await toBlob(canvas, 0.55);
  if (blob.size > MAX_BYTES) blob = await toBlob(canvas, 0.4);
  return { blob, width, height };
}
