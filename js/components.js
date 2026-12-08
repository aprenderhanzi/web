import { h, icon, pyEl, toast, sheet, iconBtn, askText } from './ui.js';
import { S, save, activeCollection, toggleInCollection, toggleWordInCollection, createCollection, getCollection } from './store.js';
import { primaryPinyin, cssVar, wordInfo } from './data.js';
import { sfx, speak } from './sound.js';
import { charLevel } from './srs.js';

export const linkTo = (ch) => '#/h/' + encodeURIComponent(ch);

/** Botón de acción de casilla: icono + texto, ancho completo. */
function actBtn(name, text, cls, onclick) {
  return h('button', { class: 'tile-act ' + cls, type: 'button', title: text, 'aria-label': text, onclick },
    icon(name, 16), h('span', { class: 'lbl' }, text));
}
export function toggleBtn(isIn, toggle) {
  const set = (b, on) => { b.replaceChildren(icon(on ? 'check' : 'plus', 16), h('span', { class: 'lbl' }, on ? 'Añadido' : 'Añadir')); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); };
  const b = actBtn('plus', 'Añadir', 'add', () => {
    const c = activeCollection({ create: true });
    const added = toggle(c);
    set(b, added);
    (added ? sfx.pop : sfx.remove)();
    toast(added ? `Añadido a «${c.name}»` : `Quitado de «${c.name}»`);
    b.dispatchEvent(new CustomEvent('toggled', { detail: added }));
    window.dispatchEvent(new Event('colchange'));
  });
  set(b, isIn());
  return b;
}

/** Casilla de carácter: glifo + pinyin + botón Añadir. opts.add: botón para la colección activa. opts.remove: callback Quitar. */
export function tile(e, opts = {}) {
  const lvl = opts.level === false ? 'new' : charLevel(e.c);
  const t = h('div', { class: `tile lv-${lvl}` + (opts.big ? ' big' : '') },
    h('a', { class: 'tile-main', href: linkTo(e.c) }, h('span', { class: 'hz' }, e.c), pyEl(primaryPinyin(e), S.state.settings.tones)));
  if (opts.add) {
    const b = toggleBtn(() => { const c = getCollection(S.state.active); return !!c && c.chars.includes(e.c); }, (c) => toggleInCollection(c, e.c));
    b.addEventListener('toggled', (ev) => opts.onToggle?.(ev.detail));
    t.append(b);
  }
  if (opts.remove) t.append(actBtn('x', 'Quitar', 'rm', () => opts.remove(e.c)));
  return t;
}

/** Botón grande de escucha (dictado) + versión lenta. */
export function ear(play) {
  return h('div', { class: 'ear' },
    h('button', { class: 'dict-ear', type: 'button', 'aria-label': 'Escuchar', onclick: () => play(false) }, icon('volume', 44)),
    iconBtn('volume', 'Más despacio', () => play(true), '', 'Más despacio'));
}

export function speakBtn(text, cls = '') {
  return h('button', { class: 'tile-act spk ' + cls, type: 'button', title: 'Escuchar', 'aria-label': 'Escuchar', onclick: () => { if (!speak(text)) toast('Sin voz china en este dispositivo'); } }, icon('volume', 18));
}

/** Casilla de palabra (2+ caracteres): hanzi, pinyin, significado y acciones. opts.add / opts.remove. */
export function wordTile(w, opts = {}) {
  const i = wordInfo(w);
  const t = h('div', { class: 'tile wtile' },
    h('div', { class: 'tile-main' },
      h('span', { class: 'hz wz' }, w),
      h('span', { class: 'wpy' }, i.py.split(' ').map((p, k) => [k ? ' ' : '', pyEl(p, S.state.settings.tones)])),
      i.lv ? h('span', { class: 'hsk' }, i.lv >= 7 ? 'HSK 7-9' : 'HSK ' + i.lv) : null,
      i.g ? h('span', { class: 'wgl' }, i.g.split(/[;(]/)[0].trim(), i.en ? h('span', { class: 'en-tag' }, 'EN') : null) : null));
  const acts = h('div', { class: 'tile-acts' }, speakBtn(w));
  if (opts.add) {
    const b = toggleBtn(() => { const c = getCollection(S.state.active); return !!c && !!c.words?.includes(w); }, (c) => toggleWordInCollection(c, w));
    b.addEventListener('toggled', (ev) => opts.onToggle?.(ev.detail));
    acts.append(b);
  }
  if (opts.remove) acts.append(actBtn('x', 'Quitar', 'rm', () => opts.remove(w)));
  t.append(acts);
  return t;
}

/** Chip de la colección activa (toca para cambiar / crear). */
export function activeChip(onChange) {
  const label = h('span');
  const chip = h('button', { class: 'chip', type: 'button', title: 'Colección activa', onclick: () => pickCollection(() => { refresh(); onChange?.(); }) }, icon('layers', 16), label);
  const refresh = () => { const c = activeCollection(); label.textContent = c ? c.name : 'Colección'; };
  refresh();
  const on = () => (chip.isConnected ? refresh() : window.removeEventListener('colchange', on));
  window.addEventListener('colchange', on);
  return chip;
}

export function pickCollection(done) {
  sheet((box, close) => {
    const list = h('div', { class: 'pick' });
    const draw = () => {
      list.replaceChildren(...S.state.collections.map((c) =>
        h('button', { class: 'pick-item' + (c.id === S.state.active ? ' on' : ''), type: 'button', onclick: () => { S.state.active = c.id; save(); close(); done?.(); } },
          h('span', {}, c.name), h('small', {}, c.chars.length + (c.words?.length || 0)))));
    };
    draw();
    box.append(list, h('div', { class: 'row end' },
      iconBtn('plus', 'Nueva', async () => {
        const n = await askText('Nombre');
        if (n) { createCollection(n); close(); done?.(); }
      }, 'primary')));
  });
}

// ---------- reconocimiento de dibujo ----------
let lookupReady = null;
export function initLookup() {
  if (!lookupReady) lookupReady = new Promise((res) => window.HanziLookup.init('mmah', 'vendor/mmah.json', (ok) => res(ok)));
  return lookupReady;
}
export function recognize(strokes, n = 14) {
  return new Promise((res) => {
    const ac = new window.HanziLookup.AnalyzedCharacter(strokes);
    new window.HanziLookup.Matcher('mmah').match(ac, n, res);
  });
}

/** Lienzo táctil/ratón. onChange(strokes) tras cada trazo. */
export function drawPad(onChange) {
  const wrap = h('div', { class: 'pad' });
  const cv = h('canvas', { class: 'pad-cv', 'aria-label': 'Dibujar a mano' });
  wrap.append(cv);
  const ctx = cv.getContext('2d');
  let strokes = [], cur = null, size = 0;

  function redraw() {
    const line = cssVar('--line'), ink = cssVar('--ink');
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.strokeStyle = line; ctx.lineWidth = 1; ctx.setLineDash([4, 5]);
    ctx.beginPath(); ctx.moveTo(size / 2, 6); ctx.lineTo(size / 2, size - 6); ctx.moveTo(6, size / 2); ctx.lineTo(size - 6, size / 2); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineWidth = Math.max(4, size / 42); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const s of strokes) {
      ctx.beginPath();
      s.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      if (s.length === 1) ctx.lineTo(s[0][0] + 0.1, s[0][1] + 0.1);
      ctx.stroke();
    }
  }
  function resize() {
    const r = wrap.getBoundingClientRect();
    if (!r.width) return;
    size = r.width;
    const dpr = window.devicePixelRatio || 1;
    cv.width = cv.height = Math.round(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    redraw();
  }
  const pos = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.addEventListener('pointerdown', (e) => {
    cv.setPointerCapture(e.pointerId);
    cur = [pos(e)]; strokes.push(cur); redraw();
  });
  cv.addEventListener('pointermove', (e) => {
    if (!cur) return;
    const p = pos(e), l = cur[cur.length - 1];
    if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 2) { cur.push(p); redraw(); }
  });
  const end = () => {
    if (!cur) return;
    if (cur.length === 1) cur.push([cur[0][0] + 1, cur[0][1] + 1]);
    cur = null; redraw(); onChange(strokes);
  };
  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', end);
  const ro = new ResizeObserver(resize);
  ro.observe(wrap);
  const mq = matchMedia('(prefers-color-scheme: dark)');
  mq.addEventListener?.('change', redraw);
  return {
    el: wrap,
    clear() { strokes = []; redraw(); onChange(strokes); },
    undo() { strokes.pop(); redraw(); onChange(strokes); },
    redraw,
    destroy() { ro.disconnect(); },
  };
}

export function bar(frac, cls = '') {
  const f = Math.max(0, Math.min(1, frac || 0));
  return h('div', { class: 'bar ' + cls }, h('i', { style: { '--w': (f * 100).toFixed(1) + '%' } }));
}
