// Bootstrap, router, tab bar, service worker (design §2, §7, §9).
import { S } from './i18n/sk.js';
import { openDB } from './db.js';
import { getCar } from './services/data.js';
import { alertDialog } from './ui.js';
import setupView from './views/setup.js';
import dashboardView from './views/dashboard.js';
import historyView from './views/history.js';
import statsView from './views/stats.js';
import { fuelFormView, fuelDetailView } from './views/fuel.js';
import { tripStartView, tripEndView, tripFormView, tripDetailView } from './views/trip.js';
import { settingsView, placesView } from './views/settings.js';

const ROUTES = [
  ['/', dashboardView],
  ['/setup', setupView],
  ['/car', setupView],
  ['/history', historyView],
  ['/stats', statsView],
  ['/settings', settingsView],
  ['/places', placesView],
  ['/fuel/new', fuelFormView],
  ['/fuel/:id/edit', fuelFormView],
  ['/fuel/:id', fuelDetailView],
  ['/trip/start', tripStartView],
  ['/trip/end', tripEndView],
  ['/trip/new', tripFormView],
  ['/trip/:id/edit', tripFormView],
  ['/trip/:id', tripDetailView],
];
const TAB_ROUTES = { '/': 'home', '/history': 'history', '/stats': 'stats', '/settings': 'settings' };

function match(path) {
  const parts = path.split('/').filter(Boolean);
  for (const [pattern, view] of ROUTES) {
    const pp = pattern.split('/').filter(Boolean);
    if (pp.length !== parts.length) continue;
    const params = {};
    if (pp.every((p, i) => (p.startsWith(':') ? ((params[p.slice(1)] = decodeURIComponent(parts[i])), true) : p === parts[i]))) {
      return { pattern, view, params };
    }
  }
  return null;
}

const app = document.getElementById('app');
const tabbar = document.getElementById('tabbar');
let cleanup = null;
let renderSeq = 0;

async function render() {
  const seq = ++renderSeq;
  const path = (location.hash.replace(/^#/, '') || '/').split('?')[0];
  const car = await getCar();
  if (!car && path !== '/setup') { location.replace('#/setup'); return; }

  const m = match(path) || match('/');
  if (typeof cleanup === 'function') { try { cleanup(); } catch { /* ignore */ } }
  cleanup = null;

  const tab = TAB_ROUTES[m.pattern];
  tabbar.hidden = !tab;
  document.body.classList.toggle('has-tabbar', !!tab);
  tabbar.querySelectorAll('a').forEach(a => a.classList.toggle('on', a.dataset.tab === tab));

  try {
    const c = await m.view(app, m.params, m.pattern);
    if (seq !== renderSeq) { if (typeof c === 'function') c(); return; }
    cleanup = c;
    if (!tab) window.scrollTo(0, 0);
  } catch (e) {
    console.error(e);
    alertDialog({ title: S.genericError, message: String(e?.message || e) });
  }
}

let navigated = false;
window.addEventListener('hashchange', () => {
  if (navigated) sessionStorage.setItem('dl-nav', '1');
  navigated = true;
  render();
});

function buildTabbar() {
  const tabs = [['#/', 'home', '🏠', S.tabHome], ['#/history', 'history', '📋', S.tabHistory], ['#/stats', 'stats', '📊', S.tabStats], ['#/settings', 'settings', '⚙️', S.tabSettings]];
  tabbar.innerHTML = tabs.map(([href, id, icon, label]) => `<a href="${href}" data-tab="${id}"><span class="tab-icon">${icon}</span><span>${label}</span></a>`).join('');
  tabbar.addEventListener('click', e => {
    const a = e.target.closest('a');
    if (a && location.hash === a.getAttribute('href')) render(); // re-tap refreshes
  });
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('./sw.js').then(reg => {
    const showUpdate = worker => {
      const bar = document.createElement('div');
      bar.className = 'update-bar';
      bar.innerHTML = `<span>${S.updateAvailable}</span><button>${S.reload}</button>`;
      bar.querySelector('button').onclick = () => worker.postMessage('skipWaiting');
      document.body.appendChild(bar);
    };
    if (reg.waiting && navigator.serviceWorker.controller) showUpdate(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) showUpdate(w);
      });
    });
    // Check for updates when the app comes back to the foreground
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(() => {});
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return;
    reloading = true;
    location.reload();
  });
}

async function init() {
  buildTabbar();
  try {
    await openDB();
    if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  } catch (e) {
    app.innerHTML = `<p class="empty">${S.genericError}: ${String(e?.message || e)}</p>`;
    return;
  }
  registerServiceWorker();
  render();
}

init();
