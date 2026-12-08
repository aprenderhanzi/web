import { h, svg, icon, shortDef, dayKey } from '../ui.js';
import { D, entry, allowed } from '../data.js';
import { S } from '../store.js';
import { tile, bar, linkTo } from '../components.js';
import { FACETS, ALLF, FACET_NAMES, getCard, retr, mastery, charLevel, streak, hasCards } from '../srs.js';

const DAY = 86400000;
const median = (a) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const sec = (title, ...kids) => h('section', { class: 'sec' }, h('h3', {}, title), ...kids);

export async function render(root) {
  const st = S.state, now = Date.now();
  const cardEntries = Object.entries(st.cards).filter(([, c]) => c.state !== 0);
  const studied = [...new Set(cardEntries.map(([k]) => k.split('|')[0]))].filter((c) => [...c].length === 1);
  const wordsStudied = new Set(cardEntries.map(([k]) => k.split('|')[0]).filter((c) => [...c].length > 1)).size;

  if (!studied.length) {
    root.append(h('h2', { class: 'title' }, icon('chart')), h('p', { class: 'empty' }, h('a', { href: '#/p' }, icon('pen', 30))));
    renderGraphSection(root, studied);   // sin datos: muestra recomendaciones iniciales
    return;
  }

  // ---------- KPI ----------
  const log = st.log;
  const since30 = now - 30 * DAY;
  const l30 = log.filter((r) => r[0] >= since30);
  const ret30 = l30.length ? l30.filter((r) => r[5]).length / l30.length : 0;
  const today = st.daily[dayKey()] || { n: 0, ms: 0 };
  const matureN = studied.filter((c) => charLevel(c) === 'mature').length;
  const kpi = (v, l, cls = '') => h('div', { class: 'kpi ' + cls }, h('b', {}, v), h('small', {}, l));
  root.append(h('div', { class: 'kpis' },
    kpi(studied.length, 'Caracteres'), kpi(wordsStudied, 'Palabras'), kpi(matureN, 'Dominados'), kpi(Math.round(ret30 * 100) + '%', 'Retención 30d'),
    kpi(streak(), 'Racha'), kpi(today.n, 'Hoy')));

  // ---------- actividad (calendario) ----------
  const weeks = 18;
  const end = new Date(); end.setHours(0, 0, 0, 0);
  const dow = (end.getDay() + 6) % 7; // lunes=0
  const start = new Date(end.getTime() - ((weeks - 1) * 7 + dow) * DAY);
  const cell = 14, gap = 3;
  const counts = [];
  for (let i = 0; i < weeks * 7; i++) {
    const d = new Date(start.getTime() + i * DAY);
    if (d > end) break;
    counts.push({ d, n: st.daily[dayKey(+d)]?.n || 0 });
  }
  const mx = Math.max(1, ...counts.map((c) => c.n));
  const lvl = (n) => (n === 0 ? 0 : n <= mx * 0.25 ? 1 : n <= mx * 0.5 ? 2 : n <= mx * 0.75 ? 3 : 4);
  const heat = svg('svg', { viewBox: `0 0 ${weeks * (cell + gap)} ${7 * (cell + gap)}`, class: 'heat', role: 'img', 'aria-label': 'actividad' },
    ...counts.map((c, i) => svg('rect', { x: Math.floor(i / 7) * (cell + gap), y: (i % 7) * (cell + gap), width: cell, height: cell, rx: 3, class: 'hm hm' + lvl(c.n) }, svg('title', {}, `${dayKey(+c.d)} · ${c.n}`))));
  root.append(sec('Actividad', heat));

  // ---------- previsión 14 días ----------
  const buckets = new Array(14).fill(0);
  for (const [, c] of cardEntries) {
    const di = Math.max(0, Math.floor((c.due - new Date().setHours(0, 0, 0, 0)) / DAY));
    if (di < 14) buckets[di]++;
  }
  const bm = Math.max(1, ...buckets);
  const bw = 22, bh = 80;
  const fc = svg('svg', { viewBox: `0 0 ${14 * (bw + 4)} ${bh + 16}`, class: 'forecast', role: 'img', 'aria-label': 'previsión' },
    ...buckets.map((n, i) => {
      const hh = Math.round((n / bm) * bh);
      const d = new Date(now + i * DAY);
      return svg('g', {}, svg('rect', { x: i * (bw + 4), y: bh - hh, width: bw, height: Math.max(hh, n ? 2 : 0), rx: 3, class: i === 0 ? 'fc0' : 'fc' }, svg('title', {}, n)),
        svg('text', { x: i * (bw + 4) + bw / 2, y: bh + 12, 'text-anchor': 'middle', class: 'ax' }, d.getDate()));
    }));
  root.append(sec('Próximos 14 días', fc));

  // ---------- facetas ----------
  const since120 = now - 120 * DAY;
  const fsec = sec('Facetas');
  for (const f of ALLF) {
    const rows = log.filter((r) => (r[2] === f || r[2] === 'w' + f) && r[0] >= since120);
    const cs = cardEntries.filter(([k]) => k.endsWith('|' + f) || k.endsWith('|w' + f)).map(([, c]) => c);
    const acc = rows.length ? rows.filter((r) => r[5]).length / rows.length : 0;
    const rr = cs.length ? cs.reduce((a, c) => a + retr(c, now), 0) / cs.length : 0;
    fsec.append(h('div', { class: 'mrow' }, h('span', { class: 'fl' }, FACET_NAMES[f]), bar(rr, 'r' + Math.round(rr * 4)),
      h('span', { class: 'mute' }, rows.length ? `${Math.round(acc * 100)}% · ${(median(rows.map((r) => r[4])) / 1000).toFixed(1)}s · ${rows.length}` : '·')));
  }
  root.append(fsec);

  // ---------- madurez ----------
  const lv = { new: 0, learning: 0, young: 0, mature: 0 };
  for (const c of studied) lv[charLevel(c)]++;
  const tot = studied.length || 1;
  root.append(sec('Madurez', h('div', { class: 'stack' }, ...['learning', 'young', 'mature'].map((k) => h('i', { class: 'lv-' + k, style: { '--w': (lv[k] / tot * 100).toFixed(1) + '%' }, title: lv[k] }))),
    h('div', { class: 'levels' }, ...['learning', 'young', 'mature'].map((k) => h('span', { class: 'lvdot lv-' + k }, h('i'), lv[k])))));

  // ---------- confusiones ----------
  const conf = h('div', { class: 'sec' }, h('h3', {}, 'Confusiones'));
  // tonos
  const tn = st.errs.tone, tmax = Math.max(1, ...Object.values(tn));
  if (Object.keys(tn).length) {
    const tb = h('table', { class: 'heat-t' }, h('tr', {}, h('th', {}), ...[1, 2, 3, 4, 5].map((t) => h('th', { class: 'tn t' + t }, t))));
    for (let a = 1; a <= 5; a++) tb.append(h('tr', {}, h('th', { class: 'tn t' + a }, a), ...[1, 2, 3, 4, 5].map((b) => {
      const n = tn[a + '>' + b] || 0;
      return h('td', { style: { '--a': (n / tmax).toFixed(2) }, title: n }, n || '');
    })));
    conf.append(h('div', { class: 'conf-block' }, h('small', { class: 'mute' }, 'Tonos: esperado ↓ → elegido'), tb));
  }
  const kinds = st.errs.kind, ktot = Object.values(kinds).reduce((a, b) => a + b, 0);
  if (ktot) conf.append(h('div', { class: 'conf-block' }, ...Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([k, n]) =>
    h('div', { class: 'mrow' }, h('span', { class: 'fl wide' }, k), bar(n / ktot, 'r2'), h('span', { class: 'mute' }, n)))));
  // pares de caracteres
  const pairs = Object.entries(st.errs.chars).sort((a, b) => b[1] - a[1]).slice(0, 8);
  if (pairs.length) conf.append(h('div', { class: 'conf-block' }, h('small', { class: 'mute' }, 'Significado: correcto → elegido'), h('div', { class: 'pairs' }, ...pairs.map(([k, n]) => {
    const [a, b] = [...k.split('>')];
    return h('div', { class: 'pair' }, h('a', { href: linkTo(a), class: 'hz' }, a), h('span', { class: 'arrow' }, '→'), h('a', { href: linkTo(b), class: 'hz bad' }, b), h('small', {}, '×' + n));
  }))));
  // trazos
  const strokeRows = Object.entries(st.errs.strokes).map(([c, arr]) => [c, arr, arr.reduce((a, b) => a + (b || 0), 0)]).filter((r) => r[2]).sort((a, b) => b[2] - a[2]).slice(0, 8);
  if (strokeRows.length) {
    const rowsEl = strokeRows.map(([c, arr]) => {
      const e = entry(c); const m = Math.max(1, ...arr.map((x) => x || 0));
      const w = 10, hgt = 28;
      const g = svg('svg', { viewBox: `0 0 ${Math.max(e?.n || arr.length, arr.length) * (w + 2)} ${hgt}`, class: 'strokebars' },
        ...Array.from({ length: Math.max(e?.n || 0, arr.length) }, (_, i) => { const v = arr[i] || 0; const hh = Math.round((v / m) * hgt); return svg('rect', { x: i * (w + 2), y: hgt - Math.max(hh, 1), width: w, height: Math.max(hh, 1), rx: 2, class: v ? 'sb on' : 'sb' }, svg('title', {}, `#${i + 1}: ${v}`)); }));
      return h('div', { class: 'srow' }, h('a', { class: 'hz', href: linkTo(c) }, c), g);
    });
    conf.append(h('div', { class: 'conf-block' }, h('small', { class: 'mute' }, 'Escritura: trazos con más fallos (nº de trazo)'), ...rowsEl));
  }
  // sanguijuelas
  const leeches = cardEntries.filter(([, c]) => c.lapses >= 3).sort((a, b) => b[1].lapses - a[1].lapses).slice(0, 10);
  if (leeches.length) conf.append(h('div', { class: 'conf-block' }, h('small', { class: 'mute' }, '⚠ lapsos ≥ 3'), h('div', { class: 'grid small' },
    ...leeches.map(([k, c]) => { const [ch, f] = k.split('|'); const e = entry(ch); return e ? h('div', { class: 'tile lv-learning' }, h('a', { class: 'tile-main', href: linkTo(ch) }, h('span', { class: 'hz' }, ch), h('span', { class: 'py' }, FACET_NAMES[f] + ' ×' + c.lapses))) : null; }))));
  if (conf.children.length > 1) root.append(conf);

  renderGraphSection(root, studied);
}

// ---------- grafo de componentes + recomendaciones ----------
function renderGraphSection(root, studied) {
  const memoK = new Map();
  const K = (c) => {
    if (memoK.has(c)) return memoK.get(c);
    let v = mastery(c);
    if (v == null) {
      const ps = (D.parents.get(c) || []).map((p) => mastery(p.c)).filter((x) => x != null);
      v = ps.length ? (ps.reduce((a, b) => a + b, 0) / ps.length) * 0.6 : null;
    }
    memoK.set(c, v);
    return v;
  };
  const gsec = h('section', { class: 'sec' }, h('h3', {}, 'Componentes · grafo'));
  const scopeRow = h('div', { class: 'chips' });
  const holder = h('div', { class: 'graph' });
  gsec.append(scopeRow, holder);
  root.append(gsec);
  let scope = 'all';

  function drawScope() {
    scopeRow.replaceChildren(
      h('button', { class: 'chip' + (scope === 'all' ? ' on' : ''), type: 'button', onclick: () => { scope = 'all'; drawScope(); drawGraph(); } }, '∗'),
      ...S.state.collections.map((c) => h('button', { class: 'chip' + (scope === c.id ? ' on' : ''), type: 'button', onclick: () => { scope = c.id; drawScope(); drawGraph(); } }, c.name)));
  }
  function drawGraph() {
    let chars = scope === 'all'
      ? studied.slice().sort((a, b) => (S.state.introduced[b] || 0) - (S.state.introduced[a] || 0)).slice(0, 45)
      : (S.state.collections.find((c) => c.id === scope)?.chars || []).slice(0, 60);
    holder.replaceChildren();
    if (!chars.length) { holder.append(h('p', { class: 'empty' }, '∅')); return; }
    const g = buildGraph(chars, K);
    holder.append(g);
  }
  drawScope(); drawGraph();

  // siguientes caracteres recomendados
  const script = S.state.settings.script;
  const active = S.state.collections.find((c) => c.id === S.state.active);
  const cand = [];
  for (const e of D.ranked) {
    if (e.f > 3500) break;
    if (hasCards(e.c) || !allowed(e, script) || (active && active.chars.includes(e.c))) continue;
    let fam = 0.3;
    if (e.cp.length) fam = e.cp.reduce((a, c) => a + (K(c) ?? 0), 0) / e.cp.length;
    cand.push([0.55 * fam + 0.45 * (1 - e.f / 3500), e]);
  }
  cand.sort((a, b) => b[0] - a[0]);
  if (cand.length) root.append(sec('Siguientes', h('div', { class: 'grid' }, ...cand.slice(0, 12).map(([, e]) => tile(e, { add: true })))));

  // componentes clave sin dominar
  const comps = [];
  for (const [c, parents] of D.parents) {
    const ce = entry(c);
    if (!ce || !ce.p.length || !allowed(ce, script)) continue;
    const k = K(c);
    if (k != null && k >= 0.5) continue;
    const n = parents.filter((p) => p.f && p.f <= 2000).length;
    if (n >= 4) comps.push([n, ce]);
  }
  comps.sort((a, b) => b[0] - a[0]);
  if (comps.length) root.append(sec('Componentes clave', h('div', { class: 'grid small' }, ...comps.slice(0, 12).map(([n, e]) => {
    const t = tile(e, { add: true });
    t.append(h('span', { class: 'cnt' }, n));
    return t;
  }))));
}

function buildGraph(chars, K) {
  const nodes = new Map(), edges = [], seen = new Set();
  const add = (id, depth) => { if (!nodes.has(id)) nodes.set(id, { id, depth, x: 0, y: 0, vx: 0, vy: 0 }); };
  const expand = (c, d) => {
    if (d >= 2) return;
    for (const k of entry(c)?.cp || []) {
      if (nodes.size >= 150 && !nodes.has(k)) continue;
      const fresh = !nodes.has(k);
      add(k, d + 1);
      const ek = c + k;
      if (!seen.has(ek)) { seen.add(ek); edges.push([c, k]); }
      if (fresh) expand(k, d + 1);
    }
  };
  for (const c of chars) add(c, 0);
  for (const c of chars) expand(c, 0);
  const list = [...nodes.values()];
  const n = list.length;
  // posiciones iniciales deterministas
  list.forEach((p, i) => { const a = (i / n) * Math.PI * 2, r = 120 + (i % 7) * 12; p.x = Math.cos(a) * r; p.y = Math.sin(a) * r; });
  const idx = new Map(list.map((p, i) => [p.id, p]));
  const area = 360 * 360, kk = Math.sqrt(area / n) * 0.3;
  let t = 40;
  for (let it = 0; it < 260; it++) {
    for (const p of list) { p.vx = 0; p.vy = 0; }
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = list[i], b = list[j];
      let dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy || 0.01;
      const d = Math.sqrt(d2), f = (kk * kk) / d;
      dx /= d; dy /= d;
      a.vx += dx * f; a.vy += dy * f; b.vx -= dx * f; b.vy -= dy * f;
    }
    for (const [u, v] of edges) {
      const a = idx.get(u), b = idx.get(v);
      let dx = a.x - b.x, dy = a.y - b.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 0.01, f = (d * d) / kk;
      dx /= d; dy /= d;
      a.vx -= dx * f; a.vy -= dy * f; b.vx += dx * f; b.vy += dy * f;
    }
    for (const p of list) {
      p.vx -= p.x * 0.06; p.vy -= p.y * 0.06;
      const d = Math.hypot(p.vx, p.vy) || 1, m = Math.min(d, t);
      p.x += (p.vx / d) * m; p.y += (p.vy / d) * m;
    }
    t *= 0.985;
  }
  const xs = list.map((p) => p.x), ys = list.map((p) => p.y);
  const minX = Math.min(...xs) - 22, maxX = Math.max(...xs) + 22, minY = Math.min(...ys) - 22, maxY = Math.max(...ys) + 22;
  const W = Math.max(maxX - minX, 60), H = Math.max(maxY - minY, 60);
  const s = svg('svg', { viewBox: `${minX} ${minY} ${W} ${H}`, class: 'gsvg', role: 'img', 'aria-label': 'grafo' });
  for (const [u, v] of edges) { const a = idx.get(u), b = idx.get(v); s.append(svg('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: 'edge' })); }
  for (const p of list) {
    const m = K(p.id);
    const r = p.depth === 0 ? 17 : 13;
    const fill = m == null ? 'none' : `hsl(${Math.round(8 + 125 * Math.min(1, m))} 52% ${p.depth === 0 ? 42 : 48}%)`;
    const a = svg('a', { href: linkTo(p.id), class: 'gnode' },
      svg('circle', { cx: p.x, cy: p.y, r, fill, class: m == null ? 'gc empty' : 'gc' }),
      svg('text', { x: p.x, y: p.y + (p.depth === 0 ? 5.5 : 4.5), 'text-anchor': 'middle', class: 'gt' + (m == null ? ' off' : ''), 'font-size': p.depth === 0 ? 15 : 12 }, p.id),
      svg('title', {}, p.id + (m == null ? '' : ' · ' + Math.round(m * 100) + '%')));
    s.append(a);
  }
  return s;
}
