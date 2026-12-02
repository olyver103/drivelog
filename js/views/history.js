// History timeline (FR-20). Route: #/history
import { S } from '../i18n/sk.js';
import { esc, fmtL, fmtMoney, fmtKm, fmtDate, fmtTime, ts, monthKey } from '../util.js';
import { loadAll, tripLabel } from '../services/data.js';
import { screen } from '../ui.js';

const MONTHS = ['január', 'február', 'marec', 'apríl', 'máj', 'jún', 'júl', 'august', 'september', 'október', 'november', 'december'];

export function entryRow(e, placesById) {
  if (e.kind === 'fuel') {
    const f = e.rec;
    return `
      <a class="row" href="#/fuel/${f.id}">
        <span class="row-icon fuel">⛽</span>
        <div class="row-main">
          <div class="row-title">${fmtL(f.liters)} · ${fmtMoney(f.totalPrice)}${f.fullTank ? '' : ` <span class="tag">${esc(S.partial)}</span>`}${f.photoId ? ' 🧾' : ''}</div>
          <div class="row-sub">${fmtDate(f.dateTime)} ${fmtTime(f.dateTime)}${f.station ? ` · ${esc(f.station)}` : ''}</div>
        </div>
        <div class="row-right">${fmtKm(f.odometerKm)}</div>
      </a>`;
  }
  const t = e.rec;
  const a = tripLabel(t, placesById, 'start') || S.unknownPlace;
  const b = tripLabel(t, placesById, 'end') || S.unknownPlace;
  return `
    <a class="row" href="#/trip/${t.id}">
      <span class="row-icon trip">🚗</span>
      <div class="row-main">
        <div class="row-title">${esc(a)} → ${esc(b)}</div>
        <div class="row-sub">${fmtDate(t.startTime)} ${fmtTime(t.startTime)}${t.endTime ? `–${fmtTime(t.endTime)}` : ''}</div>
      </div>
      <div class="row-right strong">${fmtKm(t.distanceKm || 0)}</div>
    </a>`;
}

export default async function historyView(root) {
  const data = await loadAll();
  const filter = sessionStorage.getItem('dl-history-filter') || 'all';

  const entries = [
    ...data.fuelups.map(f => ({ kind: 'fuel', t: ts(f.dateTime), iso: f.dateTime, rec: f })),
    ...data.trips.filter(t => t.status === 'done').map(t => ({ kind: 'trip', t: ts(t.startTime), iso: t.startTime, rec: t })),
  ]
    .filter(e => filter === 'all' || (filter === 'fuel' ? e.kind === 'fuel' : e.kind === 'trip'))
    .sort((a, b) => b.t - a.t);

  const groups = [];
  for (const e of entries) {
    const key = monthKey(e.iso);
    if (!groups.length || groups[groups.length - 1].key !== key) groups.push({ key, items: [] });
    groups[groups.length - 1].items.push(e);
  }
  const monthTitle = key => { const [y, m] = key.split('-'); return `${MONTHS[Number(m) - 1]} ${y}`; };

  screen(root, {
    title: S.tabHistory,
    right: `<a class="header-btn" href="#/trip/new" aria-label="${esc(S.addTripManual)}">＋</a>`,
    body: `
      <div class="segmented" id="filter">
        <button data-f="all" class="${filter === 'all' ? 'on' : ''}">${esc(S.all)}</button>
        <button data-f="fuel" class="${filter === 'fuel' ? 'on' : ''}">${esc(S.fuelups)}</button>
        <button data-f="trip" class="${filter === 'trip' ? 'on' : ''}">${esc(S.trips)}</button>
      </div>
      ${groups.length ? groups.map(g => `
        <h2 class="section-title">${esc(monthTitle(g.key))}</h2>
        <div class="group list">${g.items.map(e => entryRow(e, data.placesById)).join('')}</div>`).join('')
        : `<p class="empty">${esc(S.noEntries)}</p>`}
      <p class="footnote"><a href="#/trip/new">＋ ${esc(S.addTripManual)}</a></p>`,
  });

  root.querySelectorAll('#filter button').forEach(b => {
    b.onclick = () => { sessionStorage.setItem('dl-history-filter', b.dataset.f); historyView(root); };
  });
}
