// Dashboard (FR-19). Route: #/
import { S } from '../i18n/sk.js';
import { esc, fmtKm, fmtCons, fmtMoney, fmtNum, fmtTime, fmtDate, ts } from '../util.js';
import { loadAll, getActiveTrip } from '../services/data.js';
import { dashboardKpis } from '../services/stats.js';
import { getMeta, setMeta } from '../db.js';
import { screen } from '../ui.js';
import { entryRow } from './history.js';
import { exportBackup } from '../services/backup.js';
import { toast } from '../ui.js';

const isStandalone = () => window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;

export default async function dashboardView(root) {
  const data = await loadAll();
  const active = await getActiveTrip();
  const k = dashboardKpis(data);
  const { car, placesById } = data;

  const recent = [
    ...data.fuelups.map(f => ({ kind: 'fuel', t: ts(f.dateTime), rec: f })),
    ...data.trips.filter(t => t.status === 'done').map(t => ({ kind: 'trip', t: ts(t.startTime), rec: t })),
  ].sort((a, b) => b.t - a.t).slice(0, 5);

  // Hints
  let hints = '';
  if (!isStandalone() && !(await getMeta('installHintDismissed', false))) {
    hints += `<div class="hint" data-hint="install"><p>📲 ${esc(S.installHint)}</p><button class="link" data-dismiss="install">${esc(S.dismiss)}</button></div>`;
  }
  const lastBackup = await getMeta('lastBackupAt', null);
  const hasData = data.fuelups.length + data.trips.length > 0;
  const oldestEntry = Math.min(...data.fuelups.map(f => ts(f.dateTime)), ...data.trips.map(t => ts(t.startTime)), Date.now());
  const thirty = 30 * 86400000;
  const backupDue = hasData && (lastBackup ? Date.now() - ts(lastBackup) > thirty : Date.now() - oldestEntry > thirty);
  if (backupDue) {
    hints += `<div class="hint"><p>💾 ${esc(S.backupHint)}</p><button class="link" data-backup>${esc(S.backupNow)}</button></div>`;
  }

  const startLabel = active ? (placesById[active.startPlaceId]?.name || active.startLabel || '') : '';
  const tile = (label, value) => `<div class="kpi"><div class="kpi-value">${value}</div><div class="kpi-label">${esc(label)}</div></div>`;

  screen(root, {
    title: S.tabHome,
    body: `
      ${hints}
      <div class="car-card">
        <div>
          <div class="car-name">${esc(car.name)}</div>
          <div class="car-sub">${esc([car.make, car.model, car.plate].filter(Boolean).join(' · '))}</div>
        </div>
        <div class="odo"><div class="odo-value">${fmtNum(k.odometer, 0)}</div><div class="odo-unit">km</div></div>
      </div>

      ${active ? `
        <a class="trip-banner" href="#/trip/end">
          <span class="pulse"></span>
          <div><strong>${esc(S.tripInProgress)}</strong>
          <div class="sub">${esc(S.since)} ${fmtTime(active.startTime)}${startLabel ? ` · ${esc(S.from)} ${esc(startLabel)}` : ''} · ${fmtDate(active.startTime)}</div></div>
          <span class="chev">›</span>
        </a>` : ''}

      <div class="kpis">
        ${tile(S.kpiAvgCons, k.avgCons != null ? fmtCons(k.avgCons) : '–')}
        ${tile(S.kpiLastCons, k.lastCons != null ? fmtCons(k.lastCons) : '–')}
        ${tile(S.kpiCostKm, k.costPerKm90 != null ? `${fmtNum(k.costPerKm90, 3)} €` : '–')}
        ${tile(S.kpiKmMonth, fmtKm(k.kmThisMonth))}
        ${tile(S.kpiFuelMonth, fmtMoney(k.fuelThisMonth))}
      </div>

      <h2 class="section-title">${esc(S.recent)}</h2>
      ${recent.length
        ? `<div class="group list">${recent.map(e => entryRow(e, placesById)).join('')}</div>`
        : `<p class="empty">${esc(S.noEntries)}</p>`}

      <div class="action-spacer"></div>
      <div class="actions-bar">
        ${active
          ? `<a class="btn primary trip-btn" href="#/trip/end">⏹ ${esc(S.endTrip)}</a>`
          : `<a class="btn primary trip-btn" href="#/trip/start">▶︎ ${esc(S.startTrip)}</a>`}
        <a class="btn fuel-btn" href="#/fuel/new">⛽ ${esc(S.addFuel)}</a>
      </div>`,
  });

  root.querySelector('[data-dismiss="install"]')?.addEventListener('click', async () => {
    await setMeta('installHintDismissed', true);
    root.querySelector('[data-hint="install"]')?.remove();
  });
  root.querySelector('[data-backup]')?.addEventListener('click', async () => {
    if (await exportBackup()) { toast(S.backupDone); dashboardView(root); }
  });
}
