// Statistics – pure functions only (design §6.2, §6.6; spec §7).
import { ts, monthKey } from '../util.js';

const DAY = 86400000;

/** Start Date of a period ('30' | '90' | '365' | 'all'), or null for all time. */
export function periodStart(period, now = new Date()) {
  if (period === 'all') return null;
  return new Date(now.getTime() - Number(period) * DAY);
}
const inPeriod = (iso, start) => !start || ts(iso) >= start.getTime();

/** Highest known odometer (spec §7.3). */
export function currentOdometer(car, fuelups, trips) {
  let max = car?.initialOdometerKm ?? 0;
  for (const f of fuelups) if (f.odometerKm > max) max = f.odometerKm;
  for (const t of trips) {
    if (t.startOdometerKm > max) max = t.startOdometerKm;
    if (t.endOdometerKm != null && t.endOdometerKm > max) max = t.endOdometerKm;
  }
  return max;
}

/** All odometer readings with their time. */
export function odometerReadings(car, fuelups, trips) {
  const r = [];
  if (car) r.push({ t: ts(car.createdAt), odo: car.initialOdometerKm });
  for (const f of fuelups) r.push({ t: ts(f.dateTime), odo: f.odometerKm });
  for (const t of trips) {
    r.push({ t: ts(t.startTime), odo: t.startOdometerKm });
    if (t.endOdometerKm != null) r.push({ t: ts(t.endTime || t.startTime), odo: t.endOdometerKm });
  }
  return r;
}

/** Highest odometer recorded strictly before a time, excluding a record id (FR-6). */
export function previousOdometer(car, fuelups, trips, beforeIso, excludeId) {
  const limit = ts(beforeIso);
  let max = null;
  const consider = (t, odo) => { if (t < limit && (max === null || odo > max)) max = odo; };
  if (car) max = car.initialOdometerKm;
  for (const f of fuelups) if (f.id !== excludeId) consider(ts(f.dateTime), f.odometerKm);
  for (const t of trips) {
    if (t.id === excludeId) continue;
    consider(ts(t.startTime), t.startOdometerKm);
    if (t.endOdometerKm != null) consider(ts(t.endTime || t.startTime), t.endOdometerKm);
  }
  return max;
}

/**
 * Full-to-full consumption segments (spec §7.1).
 * Returns [{fromOdo, toOdo, km, liters, cost, endDate, endId, lPer100}]
 */
export function buildSegments(fuelups) {
  const sorted = [...fuelups].sort((a, b) => a.odometerKm - b.odometerKm || ts(a.dateTime) - ts(b.dateTime));
  const segs = [];
  let open = null;
  for (const f of sorted) {
    if (f.missedPrevious) open = null;
    if (open) {
      open.liters += f.liters;
      open.cost += f.totalPrice;
    }
    if (f.fullTank) {
      if (open) {
        const km = f.odometerKm - open.fromOdo;
        if (km > 0) {
          segs.push({
            fromOdo: open.fromOdo, toOdo: f.odometerKm, km,
            liters: open.liters, cost: open.cost,
            endDate: f.dateTime, endId: f.id,
            lPer100: (open.liters / km) * 100,
          });
        }
      }
      open = { fromOdo: f.odometerKm, liters: 0, cost: 0 };
    }
  }
  return segs;
}

/** Average over segments: Σliters / Σkm (not an average of averages). */
export function avgConsumption(segs) {
  const km = segs.reduce((s, x) => s + x.km, 0);
  const l = segs.reduce((s, x) => s + x.liters, 0);
  return km > 0 ? (l / km) * 100 : null;
}

export function costPerKm(segs) {
  const km = segs.reduce((s, x) => s + x.km, 0);
  const c = segs.reduce((s, x) => s + x.cost, 0);
  return km > 0 ? c / km : null;
}

/** Dashboard figures (FR-19). */
export function dashboardKpis({ car, fuelups, trips }, now = new Date()) {
  const segs = buildSegments(fuelups);
  const last = [...segs].sort((a, b) => ts(b.endDate) - ts(a.endDate))[0];
  const p90 = periodStart('90', now);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

  const readings = odometerReadings(car, fuelups, trips);
  const before = readings.filter(r => r.t < monthStart).map(r => r.odo);
  const baseline = before.length ? Math.max(...before) : car?.initialOdometerKm ?? 0;
  const current = currentOdometer(car, fuelups, trips);

  return {
    odometer: current,
    avgCons: avgConsumption(segs),
    lastCons: last ? last.lPer100 : null,
    costPerKm90: costPerKm(segs.filter(s => inPeriod(s.endDate, p90))),
    kmThisMonth: Math.max(0, current - baseline),
    fuelThisMonth: fuelups.filter(f => ts(f.dateTime) >= monthStart).reduce((s, f) => s + f.totalPrice, 0),
  };
}

function topN(map, n) {
  return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
}

/** Car & fuel section (FR-21). */
export function fuelStats(fuelups, period, now = new Date()) {
  const start = periodStart(period, now);
  const segs = buildSegments(fuelups).filter(s => inPeriod(s.endDate, start));
  const list = fuelups.filter(f => inPeriod(f.dateTime, start));
  const totalCost = list.reduce((s, f) => s + f.totalPrice, 0);
  const totalLiters = list.reduce((s, f) => s + f.liters, 0);

  const byOdo = [...list].sort((a, b) => a.odometerKm - b.odometerKm);
  const kmGaps = [];
  const dayGaps = [];
  for (let i = 1; i < byOdo.length; i++) {
    kmGaps.push(byOdo[i].odometerKm - byOdo[i - 1].odometerKm);
    dayGaps.push(Math.abs(ts(byOdo[i].dateTime) - ts(byOdo[i - 1].dateTime)) / DAY);
  }
  const avg = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);

  const stations = new Map();
  for (const f of list) {
    const name = (f.station || '').trim();
    if (!name) continue;
    const key = name.toLowerCase();
    const cur = stations.get(key) || { name, count: 0 };
    cur.count++;
    stations.set(key, cur);
  }
  const topStations = [...stations.values()].sort((a, b) => b.count - a.count).slice(0, 3);

  const monthly = new Map();
  for (const f of list) monthly.set(monthKey(f.dateTime), (monthly.get(monthKey(f.dateTime)) || 0) + f.totalPrice);

  const chrono = [...list].sort((a, b) => ts(a.dateTime) - ts(b.dateTime));
  return {
    count: list.length,
    avgCons: avgConsumption(segs),
    consTrend: [...segs].sort((a, b) => ts(a.endDate) - ts(b.endDate)).map(s => ({ x: s.endDate, y: s.lPer100 })),
    totalCost,
    totalLiters,
    costPerKm: costPerKm(segs),
    avgPpl: totalLiters > 0 ? totalCost / totalLiters : null,
    pplTrend: chrono.map(f => ({ x: f.dateTime, y: f.pricePerLiter })),
    avgKmBetween: avg(kmGaps),
    avgDaysBetween: avg(dayGaps),
    topStations,
    monthlySpend: [...monthly.entries()].sort((a, b) => a[0].localeCompare(b[0])),
  };
}

/** Trips section (FR-21). labelOf(trip, 'start'|'end') returns a display label or ''. */
export function tripStats(trips, period, labelOf, now = new Date()) {
  const start = periodStart(period, now);
  const list = trips.filter(t => t.status === 'done' && inPeriod(t.startTime, start));
  const totalKm = list.reduce((s, t) => s + (t.distanceKm || 0), 0);
  const longest = list.reduce((m, t) => (!m || t.distanceKm > m.distanceKm ? t : m), null);

  const kmMonth = new Map();
  for (const t of list) kmMonth.set(monthKey(t.startTime), (kmMonth.get(monthKey(t.startTime)) || 0) + (t.distanceKm || 0));

  const routes = new Map();
  const dest = new Map();
  for (const t of list) {
    const a = labelOf(t, 'start');
    const b = labelOf(t, 'end');
    if (b) dest.set(b, (dest.get(b) || 0) + 1);
    if (!a || !b) continue;
    const key = `${a}\u0000${b}`;
    const r = routes.get(key) || { from: a, to: b, count: 0, km: 0, durMs: 0, durN: 0 };
    r.count++;
    r.km += t.distanceKm || 0;
    if (t.endTime) { r.durMs += ts(t.endTime) - ts(t.startTime); r.durN++; }
    routes.set(key, r);
  }
  const topRoutes = [...routes.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)
    .map(r => ({ from: r.from, to: r.to, count: r.count, avgKm: r.km / r.count, avgDurMs: r.durN ? r.durMs / r.durN : null }));

  return {
    count: list.length,
    totalKm,
    avgKm: list.length ? totalKm / list.length : null,
    longest,
    kmPerMonth: [...kmMonth.entries()].sort((a, b) => a[0].localeCompare(b[0])),
    topRoutes,
    topDestinations: topN(dest, 5),
  };
}

/** Habits section (FR-21). */
export function habitStats(trips, period, now = new Date()) {
  const start = periodStart(period, now);
  const list = trips.filter(t => t.status === 'done' && inPeriod(t.startTime, start));
  const byWeekday = Array(7).fill(0); // Mon..Sun
  const byHour = Array(24).fill(0);
  let shortN = 0, weekdayKm = 0, weekendKm = 0, durMs = 0, durN = 0;
  for (const t of list) {
    const d = new Date(t.startTime);
    const wd = (d.getDay() + 6) % 7;
    byWeekday[wd]++;
    byHour[d.getHours()]++;
    if ((t.distanceKm || 0) < 5) shortN++;
    if (wd >= 5) weekendKm += t.distanceKm || 0; else weekdayKm += t.distanceKm || 0;
    if (t.endTime) { durMs += ts(t.endTime) - ts(t.startTime); durN++; }
  }
  return {
    count: list.length,
    byWeekday,
    byHour,
    shortShare: list.length ? shortN / list.length : null,
    avgDurMs: durN ? durMs / durN : null,
    weekdayKm,
    weekendKm,
  };
}
