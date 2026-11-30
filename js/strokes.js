// Orden de trazos: números, flechas y tira de pasos. SVG seguro (sin innerHTML ni estilos en línea).
import { svg, h } from './ui.js';
import { charDataLoader } from './data.js';

const fy = (y) => 900 - y; // los datos de Make Me a Hanzi tienen el eje Y invertido
const norm = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };

export const loadChar = (ch) => new Promise((ok, fail) => charDataLoader(ch, ok, fail));

/** Dirección inicial y final de un trazo (en coordenadas de pantalla). */
function geom(med) {
  const pts = med.map(([x, y]) => [x, fy(y)]);
  const a = pts[0];
  const b = pts[Math.min(pts.length - 1, 2)];
  const e = pts[pts.length - 1];
  let p = pts[pts.length - 1];
  for (let i = pts.length - 2; i >= 0; i--) { p = pts[i]; if (Math.hypot(e[0] - p[0], e[1] - p[1]) > 40) break; }
  return { pts, start: a, startDir: norm(b[0] - a[0], b[1] - a[1]), end: e, endDir: norm(e[0] - p[0], e[1] - p[1]) };
}

function arrow(g, cls) {
  const [dx, dy] = g.endDir, [ex, ey] = g.end, L = 46, W = 24;
  const bx = ex - dx * L, by = ey - dy * L;
  return svg('g', { class: cls },
    svg('polyline', { points: g.pts.map((p) => p.join(',')).join(' '), class: 'sk-line' }),
    svg('polygon', { points: `${ex + dx * 14},${ey + dy * 14} ${bx - dy * W},${by + dx * W} ${bx + dy * W},${by - dx * W}`, class: 'sk-head' }));
}

function badge(g, n, cls = '') {
  // el número se coloca justo detrás del punto de inicio del trazo
  const off = 54;
  const x = Math.max(34, Math.min(990, g.start[0] - g.startDir[0] * off));
  const y = Math.max(34, Math.min(990, g.start[1] - g.startDir[1] * off));
  return svg('g', { class: 'sk-num ' + cls },
    svg('circle', { cx: x, cy: y, r: 34 }),
    svg('text', { x, y: y + 1, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, n));
}

/** Capa transparente con números + flechas de todos los trazos, para superponer a Hanzi Writer. */
export function overlay(data, { arrows = true, pad = 14 } = {}) {
  const s = svg('svg', { viewBox: '0 0 1024 1024', class: 'sk-overlay', 'aria-hidden': 'true' });
  s.style.setProperty('inset', pad + 'px');
  data.medians.forEach((m, i) => {
    const g = geom(m);
    if (arrows) s.append(arrow(g, 'sk-arrow'));
    s.append(badge(g, i + 1));
  });
  return s;
}

/** Tira con un paso por trazo: lo ya escrito en gris, el trazo actual en color con su flecha y número. */
export function steps(data) {
  const wrap = h('div', { class: 'sk-steps' });
  const n = data.strokes.length;
  for (let k = 0; k < n; k++) {
    const cell = svg('svg', { viewBox: '0 0 1024 1024', class: 'sk-cell', role: 'img', 'aria-label': 'trazo ' + (k + 1) });
    cell.append(svg('rect', { x: 8, y: 8, width: 1008, height: 1008, rx: 70, class: 'sk-bg' }));
    const gr = svg('g', { transform: 'scale(1,-1) translate(0,-900)' });
    for (let i = 0; i <= k; i++) gr.append(svg('path', { d: data.strokes[i], class: i === k ? 'sk-cur' : 'sk-done' }));
    cell.append(gr);
    const g = geom(data.medians[k]);
    cell.append(arrow(g, 'sk-arrow'), badge(g, k + 1, 'cur'));
    wrap.append(h('div', { class: 'sk-step', style: { '--i': Math.min(k, 20) } }, cell));
  }
  return wrap;
}
