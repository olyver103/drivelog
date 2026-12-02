// Trips (FR-8..FR-14). Routes: #/trip/start, #/trip/end, #/trip/new, #/trip/:id/edit, #/trip/:id
import { S } from '../i18n/sk.js';
import {
  esc, parseNum, numToInput, toInputDT, fromInputDT, toLocalISO, fmtKm, fmtDateTime, fmtDuration,
  fmtNum, ts, mapsLink,
} from '../util.js';
import {
  loadAll, getTrip, getActiveTrip, startTrip, endTrip, saveTrip, deleteTrip, matchPlace, tripLabel, savePlace,
} from '../services/data.js';
import { getPosition } from '../services/device.js';
import { currentOdometer } from '../services/stats.js';
import { $, sheet, cancelBtn, saveBtn, backBtn, toast, goBack, confirmDialog, alertDialog, formDialog } from '../ui.js';

const placeText = (pos, places) => {
  if (!pos) return `<span class="muted">${esc(S.locationUnavailable)}</span>`;
  const p = matchPlace(pos, places);
  return p ? `📍 <strong>${esc(p.name)}</strong>` : `📍 ${esc(S.unknownPlace)}`;
};

// ---------- Live: start ----------
export async function tripStartView(root) {
  if (await getActiveTrip()) { location.replace('#/trip/end'); return; }
  const data = await loadAll();
  const odo = currentOdometer(data.car, data.fuelups, data.trips);

  sheet(root, {
    title: S.tripStartTitle,
    left: cancelBtn(),
    body: `
      <div class="group">
        <label class="row-field"><span>${esc(S.startOdometer)}</span>
          <input name="odo" id="odo" inputmode="numeric" value="${numToInput(odo)}"></label>
        <div class="row-field"><span>${esc(S.start)}</span><span id="place" class="muted">${esc(S.locating)}</span></div>
      </div>
      <button class="btn primary block big" data-go>▶︎ ${esc(S.startTrip)}</button>`,
  });

  let pos;
  const posPromise = getPosition().then(p => {
    pos = p;
    if (root.isConnected) $('#place', root).innerHTML = placeText(p, data.places);
    return p;
  });

  $('[data-cancel]', root).onclick = () => goBack('#/');
  $('[data-go]', root).onclick = async e => {
    const v = parseNum($('#odo', root).value);
    if (v === null) return alertDialog({ message: S.errStartOdo });
    e.target.disabled = true;
    const point = pos !== undefined ? pos : await posPromise;
    try {
      await startTrip({ startOdometerKm: Math.round(v), point });
      location.replace('#/');
    } catch (err) {
      if (err.message === 'trip-running') { toast(S.tripAlreadyRunning); location.replace('#/'); }
      else { e.target.disabled = false; alertDialog({ title: S.genericError, message: String(err.message || err) }); }
    }
  };
}

// ---------- Live: end ----------
export async function tripEndView(root) {
  const trip = await getActiveTrip();
  if (!trip) { location.replace('#/'); return; }
  const data = await loadAll();
  const startName = tripLabel(trip, data.placesById, 'start') || S.unknownPlace;

  sheet(root, {
    title: S.tripEndTitle,
    left: cancelBtn(),
    body: `
      <div class="group">
        <div class="row-field"><span>${esc(S.start)}</span><span class="value">${esc(startName)}</span></div>
        <div class="row-field"><span>${esc(S.startTime)}</span><span class="value">${fmtDateTime(trip.startTime)}</span></div>
        <div class="row-field"><span>${esc(S.startOdometer)}</span><span class="value">${fmtKm(trip.startOdometerKm)}</span></div>
      </div>
      <div class="group">
        <label class="row-field"><span>${esc(S.endOdometer)}</span>
          <input id="odo" inputmode="numeric" placeholder="${fmtNum(trip.startOdometerKm, 0)}" autofocus></label>
        <div class="row-field"><span>${esc(S.distance)}</span><span class="value strong" id="dist">–</span></div>
        <div class="row-field"><span>${esc(S.end)}</span><span id="place" class="muted">${esc(S.locating)}</span></div>
        <label class="row-field col"><span>${esc(S.note)}</span><textarea id="note" rows="2" placeholder="${esc(S.optional)}"></textarea></label>
      </div>
      <button class="btn primary block big" data-go>⏹ ${esc(S.endTrip)}</button>
      <button class="btn danger-text block" data-abort>${esc(S.cancelTrip)}</button>`,
  });

  const odoEl = $('#odo', root);
  odoEl.addEventListener('input', () => {
    const v = parseNum(odoEl.value);
    $('#dist', root).textContent = v !== null && v > trip.startOdometerKm ? fmtKm(v - trip.startOdometerKm) : '–';
  });

  let pos;
  const posPromise = getPosition().then(p => {
    pos = p;
    if (root.isConnected) $('#place', root).innerHTML = placeText(p, data.places);
    return p;
  });

  $('[data-cancel]', root).onclick = () => goBack('#/');
  $('[data-abort]', root).onclick = async () => {
    if (!(await confirmDialog({ message: S.confirmCancelTrip, okText: S.cancelTrip, cancelText: S.back, danger: true }))) return;
    await deleteTrip(trip.id);
    location.replace('#/');
  };
  $('[data-go]', root).onclick = async e => {
    const v = parseNum(odoEl.value);
    if (v === null || v <= trip.startOdometerKm) return alertDialog({ message: S.errEndOdo });
    if (v - trip.startOdometerKm > 1500 &&
      !(await confirmDialog({ title: S.warning, message: `${S.warnLongTrip}.`, okText: S.saveAnyway }))) return;
    e.target.disabled = true;
    const point = pos !== undefined ? pos : await posPromise;
    const saved = await endTrip(trip.id, { endOdometerKm: Math.round(v), point, note: $('#note', root).value.trim() });
    toast(S.saved);
    location.replace(`#/trip/${saved.id}`);
  };
}

// ---------- Manual form / edit ----------
export async function tripFormView(root, params) {
  const data = await loadAll();
  const editing = params.id ? await getTrip(params.id) : null;
  const now = toLocalISO();
  const t = editing || { startTime: now, endTime: null, startOdometerKm: currentOdometer(data.car, data.fuelups, data.trips), source: 'manual', status: 'done' };
  const startText = editing ? tripLabel(t, data.placesById, 'start') : '';
  const endText = editing ? tripLabel(t, data.placesById, 'end') : '';

  sheet(root, {
    title: editing ? S.tripEdit : S.tripNew,
    left: cancelBtn(),
    right: saveBtn(),
    body: `
      <form id="trip-form" novalidate>
        <div class="group">
          <label class="row-field"><span>${esc(S.startTime)}</span><input type="datetime-local" name="start" value="${toInputDT(t.startTime)}"></label>
          <label class="row-field"><span>${esc(S.endTime)}</span><input type="datetime-local" name="end" value="${t.endTime ? toInputDT(t.endTime) : ''}"></label>
        </div>
        <div class="group">
          <label class="row-field"><span>${esc(S.startOdometer)}</span><input name="so" inputmode="numeric" value="${numToInput(t.startOdometerKm)}"></label>
          <label class="row-field"><span>${esc(S.endOdometer)}</span><input name="eo" inputmode="numeric" value="${numToInput(t.endOdometerKm)}"></label>
          <div class="row-field"><span>${esc(S.distance)}</span><span class="value strong" id="dist">–</span></div>
        </div>
        <div class="group">
          <label class="row-field"><span>${esc(S.startPlace)}</span><input name="sp" list="places" value="${esc(startText)}" placeholder="${esc(S.unknownPlace)}" autocomplete="off"></label>
          <label class="row-field"><span>${esc(S.endPlace)}</span><input name="ep" list="places" value="${esc(endText)}" placeholder="${esc(S.unknownPlace)}" autocomplete="off"></label>
          <datalist id="places">${data.places.map(p => `<option value="${esc(p.name)}">`).join('')}</datalist>
        </div>
        <div class="group">
          <label class="row-field col"><span>${esc(S.note)}</span><textarea name="note" rows="2" placeholder="${esc(S.optional)}">${esc(t.note || '')}</textarea></label>
        </div>
      </form>`,
  });

  const el = $('#trip-form', root).elements;
  const upd = () => {
    const a = parseNum(el.so.value), b = parseNum(el.eo.value);
    $('#dist', root).textContent = a !== null && b !== null && b > a ? fmtKm(b - a) : '–';
  };
  el.so.addEventListener('input', upd);
  el.eo.addEventListener('input', upd);
  upd();

  $('[data-cancel]', root).onclick = () => goBack('#/history');
  $('[data-save]', root).onclick = async () => {
    const so = parseNum(el.so.value), eo = parseNum(el.eo.value);
    if (so === null) return alertDialog({ message: S.errStartOdo });
    if (eo === null || eo <= so) return alertDialog({ message: S.errEndOdo });
    if (eo - so > 1500 && !(await confirmDialog({ title: S.warning, message: `${S.warnLongTrip}.`, okText: S.saveAnyway }))) return;

    const byName = name => data.places.find(p => p.name.toLowerCase() === name.trim().toLowerCase());
    const sp = el.sp.value.trim(), ep = el.ep.value.trim();
    const labelsChanged = !editing || sp !== startText || ep !== endText;
    const sPlace = byName(sp), ePlace = byName(ep);

    const rec = {
      ...t,
      status: 'done',
      startTime: fromInputDT(el.start.value) || now,
      endTime: fromInputDT(el.end.value),
      startOdometerKm: Math.round(so),
      endOdometerKm: Math.round(eo),
      note: el.note.value.trim(),
    };
    if (labelsChanged) {
      Object.assign(rec, {
        startPlaceId: sPlace?.id || null, startLabel: sPlace ? '' : sp,
        endPlaceId: ePlace?.id || null, endLabel: ePlace ? '' : ep,
        labelsManual: true,
      });
    }
    if (!editing) Object.assign(rec, { source: 'manual', startPoint: null, endPoint: null });
    const saved = await saveTrip(rec);
    toast(S.saved);
    location.replace(`#/trip/${saved.id}`);
  };
}

// ---------- Detail ----------
export async function tripDetailView(root, params) {
  const t = await getTrip(params.id);
  if (!t) { location.replace('#/history'); return; }
  if (t.status === 'in_progress') { location.replace('#/trip/end'); return; }
  const data = await loadAll();
  const a = tripLabel(t, data.placesById, 'start') || S.unknownPlace;
  const b = tripLabel(t, data.placesById, 'end') || S.unknownPlace;
  const row = (label, value) => `<div class="row-field"><span>${esc(label)}</span><span class="value">${value}</span></div>`;
  const pointRow = (label, p, which) => p ? `
    <div class="row-field"><span>${esc(label)}</span>
      <span class="value"><a href="${mapsLink(p)}" target="_blank" rel="noopener">${esc(S.openInMaps)}</a>
      ${!(which === 'start' ? t.startPlaceId : t.endPlaceId) ? ` · <button class="link" data-saveplace="${which}">${esc(S.saveAsPlace)}</button>` : ''}</span>
    </div>` : '';

  sheet(root, {
    title: S.tripDetail,
    left: backBtn('#/history'),
    right: `<a class="nav-btn" href="#/trip/${t.id}/edit">${esc(S.edit)}</a>`,
    body: `
      <div class="hero trip">
        <div class="hero-value">${fmtKm(t.distanceKm || 0)}</div>
        <div class="hero-sub">${esc(a)} → ${esc(b)}</div>
      </div>
      <div class="group">
        ${row(S.startTime, fmtDateTime(t.startTime))}
        ${t.endTime ? row(S.endTime, fmtDateTime(t.endTime)) : ''}
        ${t.endTime ? row(S.duration, fmtDuration(ts(t.endTime) - ts(t.startTime))) : ''}
        ${row(S.startOdometer, fmtKm(t.startOdometerKm))}
        ${row(S.endOdometer, fmtKm(t.endOdometerKm))}
      </div>
      ${t.startPoint || t.endPoint ? `<div class="group">${pointRow(S.start, t.startPoint, 'start')}${pointRow(S.end, t.endPoint, 'end')}</div>` : ''}
      ${t.note ? `<div class="group"><div class="row-field col"><span>${esc(S.note)}</span><p class="note">${esc(t.note)}</p></div></div>` : ''}
      <button class="btn danger block" data-delete>${esc(S.delete)}</button>`,
  });

  root.querySelectorAll('[data-saveplace]').forEach(btn => {
    btn.onclick = async () => {
      const which = btn.dataset.saveplace;
      const p = which === 'start' ? t.startPoint : t.endPoint;
      const res = await formDialog({
        title: S.saveAsPlace,
        fields: [
          { name: 'name', label: S.placeName, value: (which === 'start' ? t.startLabel : t.endLabel) || '' },
          { name: 'radius', label: S.radius, value: '150', inputmode: 'numeric' },
        ],
      });
      if (!res || !res.name?.trim()) return;
      await savePlace({ name: res.name.trim(), lat: p.lat, lon: p.lon, radiusM: Math.max(20, parseNum(res.radius) || 150) });
      toast(S.saved);
      tripDetailView(root, params);
    };
  });

  $('[data-delete]', root).onclick = async () => {
    if (!(await confirmDialog({ message: S.confirmDelete, okText: S.delete, danger: true }))) return;
    await deleteTrip(t.id);
    toast(S.deleted);
    location.replace('#/history');
  };
}
