// Statistics (FR-21, FR-22). Route: #/stats
import { S } from '../i18n/sk.js';
import { esc, fmtCons, fmtMoney, fmtL, fmtKm, fmtNum, fmtDuration, fmtDate, fmtPpl } from '../util.js';
import { loadAll, tripLabel } from '../services/data.js';
import { fuelStats, tripStats, habitStats } from '../services/stats.js';
import { screen, makeChart, cssVar } from '../ui.js';

const PERIODS = [['30', S.period30], ['90', S.period90], ['365', S.period365], ['all', S.periodAll]];
const SHORT_MONTHS = ['jan', 'feb', 'mar', 'apr', 'máj', 'jún', 'júl', 'aug', 'sep', 'okt', 'nov', 'dec'];
const monthLabel = key => { const [y, m] = key.split('-'); return `${SHORT_MONTHS[Number(m) - 1]} ${y.slice(2)}`; };

export default async function statsView(root) {
  const period = sessionStorage.getItem('dl-stats-period') || '90';
  const data = await loadAll();
  const labelOf = (t, w) => tripLabel(t, data.placesById, w);
  const fs = fuelStats(data.fuelups, period);
  const ts_ = tripStats(data.trips, period, labelOf);
  const hs = habitStats(data.trips, period);

  const na = `<span class="muted">–</span>`;
  const tile = (label, value) => `<div class="kpi"><div class="kpi-value">${value ?? na}</div><div class="kpi-label">${esc(label)}</div></div>`;
  const chartBox = (id, title) => `<div class="chart-card"><div class="chart-title">${esc(title)}</div><div class="chart-wrap"><canvas id="${id}"></canvas></div></div>`;
  const empty = msg => `<p class="empty small">${esc(msg || S.notEnoughData)}</p>`;

  const fuelSection = fs.count === 0 ? empty() : `
    <div class="kpis">
      ${tile(S.avgCons, fs.avgCons != null ? fmtCons(fs.avgCons) : null)}
      ${tile(S.costPerKm, fs.costPerKm != null ? `${fmtNum(fs.costPerKm, 3)} €` : null)}
      ${tile(S.totalFuelCost, fmtMoney(fs.totalCost))}
      ${tile(S.totalLiters, fmtL(fs.totalLiters))}
      ${tile(S.avgPpl, fs.avgPpl != null ? fmtPpl(fs.avgPpl) : null)}
      ${tile(S.kmBetween, fs.avgKmBetween != null ? fmtKm(fs.avgKmBetween) : null)}
      ${tile(S.daysBetween, fs.avgDaysBetween != null ? fmtNum(fs.avgDaysBetween, 1) : null)}
    </div>
    ${fs.consTrend.length >= 2 ? chartBox('c-cons', S.consTrend) : fs.consTrend.length === 0 ? `<p class="empty small">${esc(S.consNeedsTwo)}</p>` : ''}
    ${fs.pplTrend.length >= 2 ? chartBox('c-ppl', S.pplTrend) : ''}
    ${fs.monthlySpend.length ? chartBox('c-spend', S.monthlySpend) : ''}
    ${fs.topStations.length ? `<div class="group list compact"><div class="list-head">${esc(S.topStations)}</div>
      ${fs.topStations.map(s => `<div class="row"><div class="row-main">${esc(s.name)}</div><div class="row-right">${s.count}${S.times}</div></div>`).join('')}</div>` : ''}`;

  const tripSection = ts_.count === 0 ? empty() : `
    <div class="kpis">
      ${tile(S.tripCount, fmtNum(ts_.count, 0))}
      ${tile(S.totalKm, fmtKm(ts_.totalKm))}
      ${tile(S.avgTrip, ts_.avgKm != null ? `${fmtNum(ts_.avgKm, 1)} km` : null)}
      ${tile(S.longestTrip, ts_.longest ? `${fmtKm(ts_.longest.distanceKm)}<div class="kpi-note">${fmtDate(ts_.longest.startTime)}</div>` : null)}
    </div>
    ${ts_.kmPerMonth.length ? chartBox('c-km', S.kmPerMonth) : ''}
    ${ts_.topRoutes.length ? `<div class="group list compact"><div class="list-head">${esc(S.topRoutes)}</div>
      ${ts_.topRoutes.map(r => `<div class="row"><div class="row-main"><div class="row-title">${esc(r.from)} → ${esc(r.to)}</div>
        <div class="row-sub">⌀ ${fmtNum(r.avgKm, 1)} km${r.avgDurMs != null ? ` · ⌀ ${fmtDuration(r.avgDurMs)}` : ''}</div></div>
        <div class="row-right">${r.count}${S.times}</div></div>`).join('')}</div>` : ''}
    ${ts_.topDestinations.length ? `<div class="group list compact"><div class="list-head">${esc(S.topDestinations)}</div>
      ${ts_.topDestinations.map(([name, n]) => `<div class="row"><div class="row-main">${esc(name)}</div><div class="row-right">${n}${S.times}</div></div>`).join('')}</div>` : ''}`;

  const habitSection = hs.count === 0 ? empty() : `
    <div class="kpis">
      ${tile(S.shortTrips, hs.shortShare != null ? `${fmtNum(hs.shortShare * 100, 0)} %` : null)}
      ${tile(S.avgDuration, hs.avgDurMs != null ? fmtDuration(hs.avgDurMs) : null)}
      ${tile(S.weekdayKm, fmtKm(hs.weekdayKm))}
      ${tile(S.weekendKm, fmtKm(hs.weekendKm))}
    </div>
    ${chartBox('c-wd', S.byWeekday)}
    ${chartBox('c-hr', S.byHour)}`;

  screen(root, {
    title: S.tabStats,
    body: `
      <div class="segmented" id="period">
        ${PERIODS.map(([v, l]) => `<button data-p="${v}" class="${v === period ? 'on' : ''}">${esc(l)}</button>`).join('')}
      </div>
      <h2 class="section-title">⛽ ${esc(S.secCar)}</h2>${fuelSection}
      <h2 class="section-title">🚗 ${esc(S.secTrips)}</h2>${tripSection}
      <h2 class="section-title">🕑 ${esc(S.secHabits)}</h2>${habitSection}`,
  });

  root.querySelectorAll('#period button').forEach(b => {
    b.onclick = () => { sessionStorage.setItem('dl-stats-period', b.dataset.p); cleanup(); statsView(root).then(c => { cleanupRef.fn = c; }); };
  });

  const fuelC = cssVar('--fuel'), tripC = cssVar('--trip'), accent = cssVar('--accent');
  const charts = [];
  const add = (id, cfg) => { const c = root.querySelector(`#${id}`); if (c) charts.push(makeChart(c, cfg)); };
  add('c-cons', { type: 'line', labels: fs.consTrend.map(p => fmtDate(p.x).slice(0, 6)), data: fs.consTrend.map(p => +p.y.toFixed(2)), color: fuelC, yFmt: v => fmtCons(v) });
  add('c-ppl', { type: 'line', labels: fs.pplTrend.map(p => fmtDate(p.x).slice(0, 6)), data: fs.pplTrend.map(p => p.y), color: accent, yFmt: v => fmtPpl(v) });
  add('c-spend', { type: 'bar', labels: fs.monthlySpend.map(([k]) => monthLabel(k)), data: fs.monthlySpend.map(([, v]) => +v.toFixed(2)), color: fuelC, yFmt: v => fmtMoney(v) });
  add('c-km', { type: 'bar', labels: ts_.kmPerMonth.map(([k]) => monthLabel(k)), data: ts_.kmPerMonth.map(([, v]) => Math.round(v)), color: tripC, yFmt: v => fmtKm(v) });
  add('c-wd', { type: 'bar', labels: S.weekdays, data: hs.byWeekday, color: tripC });
  add('c-hr', { type: 'bar', labels: hs.byHour.map((_, i) => String(i)), data: hs.byHour, color: accent });

  const cleanupRef = { fn: null };
  const cleanup = () => { charts.forEach(c => c?.destroy()); charts.length = 0; };
  return () => { cleanup(); cleanupRef.fn?.(); };
}
