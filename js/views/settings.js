// Settings (FR-23) and Places (FR-15..FR-18). Routes: #/settings, #/places
import { S } from '../i18n/sk.js';
import { esc, parseNum, fmtDateTime } from '../util.js';
import { getCar, getSettings, saveSettings, listPlaces, savePlace, deletePlace } from '../services/data.js';
import { getPosition } from '../services/device.js';
import { exportBackup, readBackupFile, restoreBackup, generateDemoData } from '../services/backup.js';
import { getMeta, clearAll } from '../db.js';
import { $, screen, sheet, backBtn, toast, confirmDialog, alertDialog, formDialog } from '../ui.js';
import { APP_VERSION } from '../version.js';

export async function settingsView(root) {
  const [car, settings, places, lastBackup] = await Promise.all([getCar(), getSettings(), listPlaces(), getMeta('lastBackupAt', null)]);

  screen(root, {
    title: S.tabSettings,
    body: `
      <div class="group list">
        <a class="row" href="#/car"><span class="row-icon">🚗</span><div class="row-main"><div class="row-title">${esc(S.settingsCar)}</div><div class="row-sub">${esc(car?.name || '')}</div></div><span class="chev">›</span></a>
        <a class="row" href="#/places"><span class="row-icon">📍</span><div class="row-main"><div class="row-title">${esc(S.settingsPlaces)}</div><div class="row-sub">${places.length}</div></div><span class="chev">›</span></a>
      </div>

      <div class="group">
        <label class="row-field switch-row"><span>${esc(S.settingsGps)}</span><input type="checkbox" class="switch" id="gps" ${settings.gpsEnabled ? 'checked' : ''}></label>
      </div>
      <p class="footnote">${esc(S.settingsGpsHint)}</p>

      <h2 class="section-title">${esc(S.settingsData)}</h2>
      <div class="group list">
        <button class="row" data-backup><span class="row-icon">💾</span><div class="row-main"><div class="row-title">${esc(S.backup)}</div><div class="row-sub">${esc(S.lastBackup)}: ${lastBackup ? fmtDateTime(lastBackup) : esc(S.never)}</div></div></button>
        <button class="row" data-restore><span class="row-icon">♻️</span><div class="row-main"><div class="row-title">${esc(S.restore)}</div></div></button>
        <button class="row danger" data-wipe><span class="row-icon">🗑</span><div class="row-main"><div class="row-title">${esc(S.deleteAll)}</div></div></button>
      </div>
      <input type="file" id="restore-input" accept="application/json,.json" hidden>

      <h2 class="section-title">${esc(S.developer)}</h2>
      <div class="group list">
        <button class="row" data-demo><span class="row-icon">🧪</span><div class="row-main"><div class="row-title">${esc(S.demoData)}</div></div></button>
      </div>

      <h2 class="section-title">${esc(S.about)}</h2>
      <div class="group"><div class="row-field col"><span>${esc(S.appName)} · ${esc(S.version)} ${esc(APP_VERSION)}</span><p class="note">${esc(S.aboutText)}</p></div></div>`,
  });

  $('#gps', root).onchange = e => saveSettings({ gpsEnabled: e.target.checked });

  $('[data-backup]', root).onclick = async () => {
    try {
      if (await exportBackup()) { toast(S.backupDone); settingsView(root); }
    } catch (e) { alertDialog({ title: S.genericError, message: String(e.message || e) }); }
  };

  const input = $('#restore-input', root);
  $('[data-restore]', root).onclick = () => input.click();
  input.onchange = async () => {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    let data;
    try { data = await readBackupFile(file); } catch { return alertDialog({ message: S.invalidBackup }); }
    if (!(await confirmDialog({ title: S.restore, message: S.confirmRestore, okText: S.restore, danger: true }))) return;
    try {
      await restoreBackup(data);
      await alertDialog({ message: S.restoreDone });
      location.replace('#/');
      location.reload();
    } catch (e) { alertDialog({ title: S.genericError, message: String(e.message || e) }); }
  };

  $('[data-wipe]', root).onclick = async () => {
    if (!(await confirmDialog({ message: S.confirmDeleteAll, okText: S.delete, danger: true }))) return;
    if (!(await confirmDialog({ message: S.confirmDeleteAll2, okText: S.deleteAll, danger: true }))) return;
    await clearAll();
    location.replace('#/setup');
    location.reload();
  };

  $('[data-demo]', root).onclick = async () => {
    if (!(await confirmDialog({ message: S.confirmDemo, okText: S.ok, danger: true }))) return;
    await generateDemoData();
    toast(S.saved);
    location.hash = '#/';
  };
}

export async function placesView(root) {
  const places = await listPlaces();
  sheet(root, {
    title: S.placesTitle,
    left: backBtn('#/settings'),
    body: `
      <p class="footnote top">${esc(S.placesIntro)}</p>
      ${places.length ? `<div class="group list">${places.map(p => `
        <button class="row" data-id="${p.id}"><span class="row-icon">📍</span>
          <div class="row-main"><div class="row-title">${esc(p.name)}</div><div class="row-sub">${p.lat.toFixed(5)}, ${p.lon.toFixed(5)} · ${p.radiusM} m</div></div>
          <span class="chev">›</span></button>`).join('')}</div>` : `<p class="empty">${esc(S.noPlaces)}</p>`}
      <button class="btn primary block" data-add>＋ ${esc(S.addCurrentPlace)}</button>`,
  });

  $('[data-add]', root).onclick = async e => {
    e.target.disabled = true;
    e.target.textContent = S.locating;
    const pos = await getPosition();
    e.target.disabled = false;
    e.target.textContent = `＋ ${S.addCurrentPlace}`;
    if (!pos) return alertDialog({ message: S.locationUnavailable });
    const res = await formDialog({
      title: S.addCurrentPlace,
      fields: [
        { name: 'name', label: S.placeName, value: '' },
        { name: 'radius', label: S.radius, value: '150', inputmode: 'numeric' },
      ],
    });
    if (!res) return;
    if (!res.name.trim()) return alertDialog({ message: S.errPlaceName });
    await savePlace({ name: res.name.trim(), lat: pos.lat, lon: pos.lon, radiusM: Math.max(20, parseNum(res.radius) || 150) });
    toast(S.saved);
    placesView(root);
  };

  root.querySelectorAll('[data-id]').forEach(btn => {
    btn.onclick = async () => {
      const p = places.find(x => x.id === btn.dataset.id);
      const res = await formDialog({
        title: p.name,
        fields: [
          { name: 'name', label: S.placeName, value: p.name },
          { name: 'radius', label: S.radius, value: String(p.radiusM), inputmode: 'numeric' },
        ],
        extra: `<button type="button" class="btn danger-text block" data-action="delete">${esc(S.delete)}</button>`,
      });
      if (!res) return;
      if (res.action === 'delete') {
        if (!(await confirmDialog({ message: S.confirmDelete, okText: S.delete, danger: true }))) return;
        await deletePlace(p.id);
        toast(S.deleted);
        return placesView(root);
      }
      if (!res.name.trim()) return alertDialog({ message: S.errPlaceName });
      await savePlace({ ...p, name: res.name.trim(), radiusM: Math.max(20, parseNum(res.radius) || p.radiusM) });
      toast(S.saved);
      placesView(root);
    };
  });
}
