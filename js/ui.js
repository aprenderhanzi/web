// Helpers de DOM seguros (sin innerHTML) + componentes comunes.
import { parseSyllable } from './pinyin.js';

const SVGNS = 'http://www.w3.org/2000/svg';
function append(el, kids) {
  for (const k of kids.flat(Infinity)) {
    if (k == null || k === false) continue;
    el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}
function applyProps(el, props, isSvg) {
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') isSvg ? el.setAttribute('class', v) : (el.className = v);
    else if (k === 'style' && typeof v === 'object') for (const [a, b] of Object.entries(v)) el.style.setProperty(a, b);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (!isSvg && (k === 'value' || k === 'checked' || k === 'disabled' || k === 'hidden')) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
}
export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  applyProps(el, props, false);
  append(el, kids);
  return el;
}
export function svg(tag, props, ...kids) {
  const el = document.createElementNS(SVGNS, tag);
  applyProps(el, props, true);
  append(el, kids);
  return el;
}

const ICONS = {
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 12.5l9 5 9-5"/><path d="M3 17l9 5 9-5"/>',
  pen: '<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/>',
  brush: '<path d="M4 20c3 0 5-1 5-3.5 0-1.5-1-2.5-2.5-2.5S4 15 4 17"/><path d="M9 14L20 3l1 1-11 11"/>',
  chart: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
  sliders: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.2"/><circle cx="8" cy="17" r="2.2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M5 12.5l5 5 9-11"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h9a7 7 0 010 14h-3"/>',
  trash: '<path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13"/>',
  play: '<path d="M8 4.5l12 7.5-12 7.5z"/>',
  keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  upload: '<path d="M12 16V5M7 9l5-5 5 5M5 20h14"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
  replay: '<path d="M4 12a8 8 0 108-8"/><path d="M4 4v5h5"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  folder: '<path d="M3 7h6l2 2h10v10H3z"/>',
  flame: '<path d="M12 3c1 4 5 5 5 10a5 5 0 01-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-6 1-9z"/>',
  grid: '<rect x="4" y="4" width="7" height="7"/><rect x="13" y="4" width="7" height="7"/><rect x="4" y="13" width="7" height="7"/><rect x="13" y="13" width="7" height="7"/>',
  volume: '<path d="M4 9.5v5h4l5 4v-13l-5 4z"/><path d="M16.5 9a4 4 0 010 6M19 6.5a8 8 0 010 11"/>',
  hash: '<path d="M9 4L7 20M17 4l-2 16M4 9h16M3.5 15h16"/>',
  words: '<path d="M4 6h7M4 11h5M4 16h7"/><path d="M14 5l3.5 14M20 5l-3.5 14M14.5 13h5.5" stroke-width="1.8"/>',
  book: '<path d="M4 5.5C6 4.5 9 4.5 12 6c3-1.5 6-1.5 8-.5V19c-2-1-5-1-8 .5-3-1.5-6-1.5-8-.5z"/><path d="M12 6v13.5"/>',
  star: '<path d="M12 3.5l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.8l6-.8z"/>',
  share: '<circle cx="6" cy="12" r="2"/><circle cx="18" cy="6" r="2"/><circle cx="18" cy="18" r="2"/><path d="M8 11l8-4M8 13l8 4"/>',
};
export function icon(name, size = 22) {
  const s = svg('svg', { viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': '2.2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: 'ic' });
  const doc = new DOMParser().parseFromString(`<svg xmlns="${SVGNS}">${ICONS[name] || ''}</svg>`, 'image/svg+xml');
  for (const n of [...doc.documentElement.children]) s.append(document.importNode(n, true));
  return s;
}

const LABELS = {
  '+ todos': 'Añadir todos', 'Practicar el trazo': 'Practicar', 'Números y flechas de los trazos': 'Números', 'Repetir animación': 'Repetir',
  'Guardar todo para uso sin conexión (~30 MB)': 'Descargar', 'Cambiar/quitar contraseña': 'Contraseña', 'Cifrado con contraseña': 'Con contraseña', 'Atrás': '',
  'OK': 'Listo',
};
/** Botón con icono + texto visible (el texto sale del título; '' = solo icono). */
export function iconBtn(name, title, onclick, cls = '', label) {
  const t = label ?? (title in LABELS ? LABELS[title] : (title.length <= 16 ? title : ''));
  return h('button', { class: 'ibtn ' + cls + (t ? ' lab' : ''), type: 'button', title, 'aria-label': title, onclick }, icon(name, 22), t ? h('span', { class: 'lbl' }, t) : null);
}

export function toast(msg) {
  const t = h('div', { class: 'toast', role: 'status' }, msg);
  document.body.append(t);
  setTimeout(() => t.classList.add('out'), 1500);
  setTimeout(() => t.remove(), 1900);
}

export function sheet(build, onClosed) {
  const bg = h('div', { class: 'sheet-bg' });
  const box = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true' });
  bg.append(box);
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    bg.remove();
    document.removeEventListener('keydown', onKey);
    onClosed?.();
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  bg.addEventListener('click', (e) => { if (e.target === bg) close(); });
  document.addEventListener('keydown', onKey);
  build(box, close);
  document.body.append(bg);
  return close;
}

export function confirmDialog(text) {
  return new Promise((res) => {
    let v = false;
    sheet((box, close) => {
      box.append(h('p', { class: 'sheet-text' }, text),
        h('div', { class: 'row end' },
          iconBtn('x', 'Cancelar', close),
          iconBtn('check', 'Aceptar', () => { v = true; close(); }, 'primary')));
    }, () => res(v));
  });
}

export function askPassword(text, { confirmField = false } = {}) {
  return new Promise((res) => {
    let v = null;
    sheet((box, close) => {
      const a = h('input', { type: 'password', autocomplete: 'off', class: 'inp', 'aria-label': text });
      const b = confirmField ? h('input', { type: 'password', autocomplete: 'off', class: 'inp', 'aria-label': '=' }) : null;
      const err = h('p', { class: 'err' });
      const ok = () => {
        if (!a.value) return;
        if (b && b.value !== a.value) { err.textContent = '≠'; return; }
        v = a.value; close();
      };
      a.addEventListener('keydown', (e) => e.key === 'Enter' && (b ? b.focus() : ok()));
      b?.addEventListener('keydown', (e) => e.key === 'Enter' && ok());
      box.append(h('p', { class: 'sheet-text' }, text), a, b, err,
        h('div', { class: 'row end' }, iconBtn('x', 'Cancelar', close), iconBtn('check', 'Aceptar', ok, 'primary')));
      setTimeout(() => a.focus(), 30);
    }, () => res(v));
  });
}

export function askText(text, initial = '') {
  return new Promise((res) => {
    let v = null;
    sheet((box, close) => {
      const a = h('input', { type: 'text', class: 'inp', value: initial, maxlength: '40', autocomplete: 'off', 'aria-label': text, placeholder: text });
      const ok = () => { if (a.value.trim()) { v = a.value.trim(); close(); } };
      a.addEventListener('keydown', (e) => e.key === 'Enter' && ok());
      box.append(a, h('div', { class: 'row end' }, iconBtn('x', 'Cancelar', close), iconBtn('check', 'Aceptar', ok, 'primary')));
      setTimeout(() => { a.focus(); a.select(); }, 30);
    }, () => res(v));
  });
}

export function pyEl(py, colors = true) {
  if (!py) return h('span');
  const t = parseSyllable(py).tone;
  return h('span', { class: 'py' + (colors ? ' t' + t : '') }, py);
}

export function shortDef(d, n = 42) {
  if (!d) return '';
  const first = d.split(/[;,(]/)[0].trim() || d;
  return first.length > n ? first.slice(0, n - 1) + '…' : first;
}

export function shuffle(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export function fmtDate(ms) {
  const d = new Date(ms);
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}
export const dayKey = (ms = Date.now()) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
