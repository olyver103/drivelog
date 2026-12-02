// Fuel-up form (FR-3..FR-7) and detail. Routes: #/fuel/new, #/fuel/:id/edit, #/fuel/:id
import { S } from '../i18n/sk.js';
import {
  esc, parseNum, numToInput, toInputDT, fromInputDT, toLocalISO, fmtL, fmtPpl, fmtMoney, fmtKm,
  fmtDateTime, fmtCons, fmtNum, haversine, mapsLink,
} from '../util.js';
import {
  loadAll, getFuelup, saveFuelup, deleteFuelup, computeThird, savePhoto, getPhoto, deletePhoto,
} from '../services/data.js';
import { getPosition, compressImage } from '../services/device.js';
import { currentOdometer, previousOdometer, buildSegments } from '../services/stats.js';
import { $, sheet, cancelBtn, saveBtn, backBtn, toast, goBack, confirmDialog, alertDialog } from '../ui.js';

export async function fuelFormView(root, params) {
  const data = await loadAll();
  const editing = params.id ? await getFuelup(params.id) : null;
  const f = editing || { dateTime: toLocalISO(), fullTank: true, missedPrevious: false };
  const lastOdo = currentOdometer(data.car, data.fuelups, data.trips);
  const stations = [...new Set(data.fuelups.map(x => x.station).filter(Boolean))];

  let photoId = f.photoId || null;
  let newPhoto = null; // {blob, width, height} not yet saved
  let photoRemoved = false;
  let location = f.location || null;
  const urls = [];

  sheet(root, {
    title: editing ? S.fuelEdit : S.fuelNew,
    left: cancelBtn(),
    right: saveBtn(),
    body: `
      <form id="fuel-form" novalidate>
        <div class="group">
          <label class="row-field"><span>${esc(S.dateTime)}</span>
            <input type="datetime-local" name="dt" value="${toInputDT(f.dateTime)}"></label>
          <label class="row-field"><span>${esc(S.odometerKm)}</span>
            <input name="odo" inputmode="numeric" value="${numToInput(f.odometerKm)}" placeholder="${esc(S.lastKnown)}: ${fmtNum(lastOdo, 0)}"></label>
        </div>
        <div class="group">
          <label class="row-field"><span>${esc(S.liters)}</span>
            <input name="liters" data-k="liters" inputmode="decimal" value="${numToInput(f.liters)}" placeholder="0,00"></label>
          <label class="row-field"><span>${esc(S.pricePerLiter)}</span>
            <input name="ppl" data-k="ppl" inputmode="decimal" value="${numToInput(f.pricePerLiter)}" placeholder="0,000"></label>
          <label class="row-field"><span>${esc(S.totalPrice)}</span>
            <input name="total" data-k="total" inputmode="decimal" value="${numToInput(f.totalPrice)}" placeholder="0,00"></label>
        </div>
        <p class="footnote">${esc(S.triadHint)}</p>
        <div class="group">
          <label class="row-field switch-row"><span>${esc(S.fullTank)}</span>
            <input type="checkbox" class="switch" name="full" ${f.fullTank ? 'checked' : ''}></label>
          <label class="row-field switch-row"><span>${esc(S.missedPrevious)}</span>
            <input type="checkbox" class="switch" name="missed" ${f.missedPrevious ? 'checked' : ''}></label>
        </div>
        <div class="group">
          <label class="row-field"><span>${esc(S.station)}</span>
            <input name="station" list="stations" value="${esc(f.station || '')}" placeholder="${esc(S.stationPh)}" autocomplete="off"></label>
          <datalist id="stations">${stations.map(s => `<option value="${esc(s)}">`).join('')}</datalist>
          <div class="row-field"><span>${esc(S.location)}</span><span class="muted" id="loc">${location ? '📍 OK' : esc(S.locating)}</span></div>
        </div>
        <div class="group">
          <div class="row-field photo-row"><span>${esc(S.receipt)}</span>
            <div class="photo-box" id="photo-box"></div>
          </div>
          <input type="file" accept="image/*" id="photo-input" hidden>
        </div>
        <div class="group">
          <label class="row-field col"><span>${esc(S.note)}</span>
            <textarea name="note" rows="2" placeholder="${esc(S.optional)}">${esc(f.note || '')}</textarea></label>
        </div>
      </form>`,
  });

  const form = $('#fuel-form', root);
  const el = form.elements;

  // Price triad (FR-4)
  const order = [];
  if (editing) order.push('liters', 'total');
  form.querySelectorAll('[data-k]').forEach(inp => {
    inp.addEventListener('input', () => {
      const k = inp.dataset.k;
      const i = order.indexOf(k);
      if (i >= 0) order.splice(i, 1);
      if (parseNum(inp.value) !== null) order.push(k);
      const res = computeThird({ liters: parseNum(el.liters.value), ppl: parseNum(el.ppl.value), total: parseNum(el.total.value) }, order);
      if (res) el[res.key].value = numToInput(res.value, res.key === 'ppl' ? 3 : 2);
    });
  });

  // Photo (FR-7)
  const box = $('#photo-box', root);
  const input = $('#photo-input', root);
  const renderPhoto = async () => {
    let url = null;
    if (newPhoto) url = URL.createObjectURL(newPhoto.blob);
    else if (photoId && !photoRemoved) {
      const p = await getPhoto(photoId);
      if (p) url = URL.createObjectURL(p.blob);
    }
    if (url) urls.push(url);
    box.innerHTML = url
      ? `<img src="${url}" class="thumb" alt=""><div class="photo-actions"><button type="button" class="link" data-replace>${esc(S.replacePhoto)}</button><button type="button" class="link danger" data-remove>${esc(S.removePhoto)}</button></div>`
      : `<button type="button" class="btn small" data-add>📷 ${esc(S.addPhoto)}</button>`;
    box.querySelector('[data-add]')?.addEventListener('click', () => input.click());
    box.querySelector('[data-replace]')?.addEventListener('click', () => input.click());
    box.querySelector('[data-remove]')?.addEventListener('click', () => { newPhoto = null; photoRemoved = true; renderPhoto(); });
  };
  input.addEventListener('change', async () => {
    const file = input.files[0];
    if (!file) return;
    box.innerHTML = `<span class="muted">${esc(S.processingPhoto)}</span>`;
    try {
      newPhoto = await compressImage(file);
      photoRemoved = true; // replaces the old one
    } catch {
      toast(S.genericError);
    }
    input.value = '';
    renderPhoto();
  });
  renderPhoto();

  // GPS + station pre-fill (FR-3)
  const locEl = $('#loc', root);
  const posPromise = editing ? Promise.resolve(location) : getPosition();
  posPromise.then(pos => {
    if (!root.isConnected) return;
    if (!editing) location = pos;
    locEl.textContent = location ? '📍 OK' : S.locationUnavailable;
    if (!editing && pos && !el.station.value) {
      const last = data.fuelups.find(x => x.location && x.station);
      if (last && haversine(pos, last.location) <= 200) el.station.value = last.station;
    }
  });

  $('[data-cancel]', root).onclick = () => goBack('#/');

  $('[data-save]', root).onclick = async () => {
    const odo = parseNum(el.odo.value);
    let liters = parseNum(el.liters.value);
    let ppl = parseNum(el.ppl.value);
    let total = parseNum(el.total.value);
    if (liters && ppl && !total) total = Math.round(liters * ppl * 100) / 100;
    if (liters && total && !ppl) ppl = Math.round((total / liters) * 1000) / 1000;
    if (ppl && total && !liters) liters = Math.round((total / ppl) * 100) / 100;

    if (odo === null) return alertDialog({ message: S.errOdo });
    if (!(liters > 0)) return alertDialog({ message: S.errLiters });
    if (!(ppl > 0) || !(total > 0)) return alertDialog({ message: S.errPrice });

    const dateTime = fromInputDT(el.dt.value) || toLocalISO();
    const warnings = [];
    const prev = previousOdometer(data.car, data.fuelups, data.trips, dateTime, editing?.id);
    if (prev !== null && odo <= prev) warnings.push(`${S.warnOdoLower} (${fmtKm(prev)}).`);
    if (data.car.tankCapacityL && liters > data.car.tankCapacityL) warnings.push(`${S.warnTank} (${fmtNum(data.car.tankCapacityL, 0)} l).`);
    if (warnings.length && !(await confirmDialog({ title: S.warning, message: warnings.join('\n'), okText: S.saveAnyway }))) return;

    try {
      if (photoRemoved && photoId) { await deletePhoto(photoId); photoId = null; }
      if (newPhoto) photoId = await savePhoto(newPhoto);
      await saveFuelup({
        ...f,
        dateTime,
        odometerKm: Math.round(odo),
        liters, pricePerLiter: ppl, totalPrice: total,
        fullTank: el.full.checked,
        missedPrevious: el.missed.checked,
        station: el.station.value.trim(),
        location,
        photoId,
        note: el.note.value.trim(),
      });
      toast(S.saved);
      goBack('#/');
    } catch (e) {
      alertDialog({ title: S.genericError, message: e?.name === 'QuotaExceededError' ? S.quotaError : String(e?.message || e) });
    }
  };

  return () => urls.forEach(u => URL.revokeObjectURL(u));
}

export async function fuelDetailView(root, params) {
  const f = await getFuelup(params.id);
  if (!f) { location.replace('#/history'); return; }
  const data = await loadAll();
  const seg = buildSegments(data.fuelups).find(s => s.endId === f.id);
  let url = null;
  if (f.photoId) {
    const p = await getPhoto(f.photoId);
    if (p) url = URL.createObjectURL(p.blob);
  }

  const row = (label, value) => `<div class="row-field"><span>${esc(label)}</span><span class="value">${value}</span></div>`;
  sheet(root, {
    title: S.fuelDetail,
    left: backBtn('#/history'),
    right: `<a class="nav-btn" href="#/fuel/${f.id}/edit">${esc(S.edit)}</a>`,
    body: `
      <div class="hero fuel">
        <div class="hero-value">${fmtMoney(f.totalPrice)}</div>
        <div class="hero-sub">${fmtL(f.liters)} × ${fmtPpl(f.pricePerLiter)}</div>
      </div>
      <div class="group">
        ${row(S.dateTime, fmtDateTime(f.dateTime))}
        ${row(S.odometer, fmtKm(f.odometerKm))}
        ${row(S.fullTank, f.fullTank ? S.yes : '—')}
        ${f.missedPrevious ? row(S.missedPrevious, S.yes) : ''}
        ${f.station ? row(S.station, esc(f.station)) : ''}
        ${seg ? row(S.segmentCons, `<strong>${fmtCons(seg.lPer100)}</strong>`) : ''}
        ${f.location ? row(S.location, `<a href="${mapsLink(f.location)}" target="_blank" rel="noopener">${esc(S.openInMaps)}</a>`) : ''}
      </div>
      ${f.note ? `<div class="group"><div class="row-field col"><span>${esc(S.note)}</span><p class="note">${esc(f.note)}</p></div></div>` : ''}
      ${url ? `<div class="group"><div class="row-field col"><span>${esc(S.receipt)}</span><img src="${url}" class="receipt" id="receipt" alt=""></div></div>` : ''}
      <button class="btn danger block" data-delete>${esc(S.delete)}</button>`,
  });

  $('#receipt', root)?.addEventListener('click', () => {
    const v = document.createElement('div');
    v.className = 'photo-viewer';
    v.innerHTML = `<img src="${url}" alt=""><button class="nav-btn">${esc(S.close)}</button>`;
    v.onclick = () => v.remove();
    document.body.appendChild(v);
  });

  $('[data-delete]', root).onclick = async () => {
    if (!(await confirmDialog({ message: S.confirmDelete, okText: S.delete, danger: true }))) return;
    await deleteFuelup(f.id);
    toast(S.deleted);
    location.replace('#/history');
  };

  return () => { if (url) URL.revokeObjectURL(url); document.querySelector('.photo-viewer')?.remove(); };
}
