// Shared UI helpers: screen layout, toasts, dialogs, charts.
import { S } from './i18n/sk.js';
import { esc } from './util.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export const go = hash => { location.hash = hash; };

/** Standard tab screen: large title + content. */
export function screen(root, { title, body, right = '' }) {
  root.innerHTML = `
    <header class="large-header">
      <h1>${esc(title)}</h1>
      <div class="header-right">${right}</div>
    </header>
    <div class="content">${body}</div>`;
}

/** Form / detail screen: nav bar with left & right actions. */
export function sheet(root, { title, body, left = '', right = '' }) {
  root.innerHTML = `
    <header class="nav-bar">
      <div class="nav-left">${left}</div>
      <div class="nav-title">${esc(title)}</div>
      <div class="nav-right">${right}</div>
    </header>
    <div class="content sheet-content">${body}</div>`;
}

export const backBtn = (href = '#/') => `<a class="nav-btn" href="${href}" data-back>‹ ${esc(S.back)}</a>`;
export const cancelBtn = () => `<button class="nav-btn" type="button" data-cancel>${esc(S.cancel)}</button>`;
export const saveBtn = () => `<button class="nav-btn strong" type="button" data-save>${esc(S.save)}</button>`;

/** Go back in history when possible, otherwise to fallback. */
export function goBack(fallback = '#/') {
  if (history.length > 1 && sessionStorage.getItem('dl-nav') === '1') history.back();
  else location.replace(fallback);
}

let toastTimer;
export function toast(msg) {
  let el = $('#toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

function overlay(inner) {
  const wrap = document.createElement('div');
  wrap.className = 'dialog-backdrop';
  wrap.innerHTML = `<div class="dialog" role="dialog" aria-modal="true">${inner}</div>`;
  document.body.appendChild(wrap);
  requestAnimationFrame(() => wrap.classList.add('show'));
  const close = () => { wrap.classList.remove('show'); setTimeout(() => wrap.remove(), 180); };
  return { wrap, close };
}

/** Custom confirm (no browser dialogs). Resolves true/false. */
export function confirmDialog({ title = '', message = '', okText = S.ok, cancelText = S.cancel, danger = false }) {
  return new Promise(resolve => {
    const { wrap, close } = overlay(`
      ${title ? `<h3>${esc(title)}</h3>` : ''}
      <p>${esc(message)}</p>
      <div class="dialog-actions">
        <button type="button" data-no>${esc(cancelText)}</button>
        <button type="button" data-yes class="${danger ? 'danger' : 'strong'}">${esc(okText)}</button>
      </div>`);
    $('[data-no]', wrap).onclick = () => { close(); resolve(false); };
    $('[data-yes]', wrap).onclick = () => { close(); resolve(true); };
  });
}

export function alertDialog({ title = '', message = '' }) {
  return new Promise(resolve => {
    const { wrap, close } = overlay(`
      ${title ? `<h3>${esc(title)}</h3>` : ''}
      <p>${esc(message)}</p>
      <div class="dialog-actions single"><button type="button" class="strong" data-yes>${esc(S.ok)}</button></div>`);
    $('[data-yes]', wrap).onclick = () => { close(); resolve(); };
  });
}

/**
 * Small form dialog. fields: [{name, label, value, inputmode, placeholder}]
 * Resolves to {name: value} or null when cancelled.
 */
export function formDialog({ title, fields, okText = S.save, extra = '' }) {
  return new Promise(resolve => {
    const { wrap, close } = overlay(`
      <h3>${esc(title)}</h3>
      <form class="dialog-form">
        ${fields.map(f => `
          <label class="dlg-field">
            <span>${esc(f.label)}</span>
            <input name="${f.name}" value="${esc(f.value ?? '')}" ${f.inputmode ? `inputmode="${f.inputmode}"` : ''} placeholder="${esc(f.placeholder || '')}" autocomplete="off">
          </label>`).join('')}
        ${extra}
        <div class="dialog-actions">
          <button type="button" data-no>${esc(S.cancel)}</button>
          <button type="submit" class="strong">${esc(okText)}</button>
        </div>
      </form>`);
    const form = $('form', wrap);
    const first = $('input', form);
    if (first) setTimeout(() => first.focus(), 50);
    $('[data-no]', wrap).onclick = () => { close(); resolve(null); };
    form.onsubmit = e => {
      e.preventDefault();
      const out = {};
      fields.forEach(f => { out[f.name] = form.elements[f.name].value; });
      close();
      resolve(out);
    };
    wrap.addEventListener('click', e => { if (e.target.dataset.action) { close(); resolve({ action: e.target.dataset.action }); } });
  });
}

/** Read a CSS custom property (for chart colours). */
export const cssVar = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/** Create a Chart.js chart. Returns the chart (call .destroy() on cleanup). */
export function makeChart(canvas, { type, labels, data, color, label = '', yFmt }) {
  if (!window.Chart) return null;
  const text = cssVar('--text-2');
  const grid = cssVar('--separator');
  return new window.Chart(canvas, {
    type,
    data: {
      labels,
      datasets: [{
        label, data,
        backgroundColor: color,
        borderColor: color,
        borderWidth: type === 'line' ? 2 : 0,
        borderRadius: type === 'bar' ? 4 : 0,
        pointRadius: type === 'line' ? 2.5 : 0,
        tension: 0.25,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: yFmt ? { label: c => yFmt(c.parsed.y) } : {} },
      },
      scales: {
        x: { ticks: { color: text, maxRotation: 0, autoSkip: true, maxTicksLimit: 8, font: { size: 11 } }, grid: { display: false } },
        y: { ticks: { color: text, font: { size: 11 } }, grid: { color: grid }, beginAtZero: type === 'bar' },
      },
    },
  });
}
