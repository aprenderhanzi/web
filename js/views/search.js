import { h, icon, iconBtn, toast } from '../ui.js';
import { D, search, searchWords, topWords, hanOf, hasHan, entry, loadWords, loadLex, loadLex2, hasWordRun, wordRuns } from '../data.js';
import { S, save, activeCollection, toggleInCollection } from '../store.js';
import { tile, wordTile, activeChip, drawPad, initLookup, recognize } from '../components.js';

export async function render(root) {
  let mode = sessionStorage.getItem('mode') || 'k';
  let scope = sessionStorage.getItem('scope') || 'c';
  const scopeEl = h('div', { class: 'seg scope' });
  const seg = h('div', { class: 'seg' });
  const resultsEl = h('div', { class: 'grid' });
  const body = h('div', { class: 'search-body' });
  const topbar = h('div', { class: 'row between' }, seg, activeChip(() => draw()));
  root.append(topbar, body, resultsEl);
  let pad = null, input = null, token = 0;

  const setMode = (m) => { mode = m; sessionStorage.setItem('mode', m); drawMode(); };
  function drawSeg() {
    seg.replaceChildren(
      h('button', { class: 'lab ' + (mode === 'k' ? 'on' : ''), type: 'button', title: 'Escribir pinyin, hanzi o español', onclick: () => setMode('k') }, icon('keyboard', 20), h('span', { class: 'lbl' }, 'Escribir')),
      h('button', { class: 'lab ' + (mode === 'd' ? 'on' : ''), type: 'button', title: 'Dibujar a mano', onclick: () => setMode('d') }, icon('pen', 20), h('span', { class: 'lbl' }, 'Dibujar')));
  }
  function drawScope() {
    scopeEl.replaceChildren(
      h('button', { class: 'lab ' + (scope === 'c' ? 'on' : ''), type: 'button', onclick: () => { scope = 'c'; sessionStorage.setItem('scope', 'c'); drawScope(); doSearch(); } }, icon('grid', 18), h('span', { class: 'lbl' }, 'Caracteres')),
      h('button', { class: 'lab ' + (scope === 'w' ? 'on' : ''), type: 'button', onclick: () => { scope = 'w'; sessionStorage.setItem('scope', 'w'); drawScope(); doSearch(); } }, icon('book', 18), h('span', { class: 'lbl' }, 'Palabras')));
  }
  const showTiles = (list, extra) => {
    resultsEl.replaceChildren(...list.map((e) => tile(e, { add: true })));
    if (extra) resultsEl.prepend(extra);
  };
  const tiles = (list) => list.map((e) => tile(e, { add: true }));

  function drawMode() {
    drawSeg();
    pad?.destroy(); pad = null;
    body.replaceChildren();
    if (mode === 'k') {
      input = h('input', { class: 'inp big', type: 'search', placeholder: 'Escribe pinyin, 汉字 o español…', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'search', 'aria-label': 'buscar' });
      let t;
      input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(doSearch, 80); });
      drawScope();
      body.append(input, scopeEl);
      if (matchMedia('(pointer:fine)').matches) setTimeout(() => input.focus(), 30);
      doSearch();
    } else {
      pad = drawPad(onStrokes);
      body.append(pad.el, h('div', { class: 'row center gap' },
        iconBtn('undo', 'Deshacer', () => pad.undo()), iconBtn('trash', 'Borrar', () => pad.clear())));
      resultsEl.replaceChildren();
      initLookup();
    }
  }
  function doWords() {
    const q = input.value.trim(), my = ++wtoken;
    const paint = (ws, note) => {
      resultsEl.classList.add('wide');
      const kids = [];
      if (!q) kids.push(h('div', { class: 'hskrow' }, h('span', { class: 'mute' }, 'Nivel:'), ...[1, 2, 3, 4, 5, 6, 7].map((n) =>
        h('button', { class: 'chip', type: 'button', onclick: () => { input.value = 'hsk' + n; doSearch(); } }, n === 7 ? 'HSK 7-9' : 'HSK ' + n))));
      kids.push(...(ws.length ? ws.map((w) => wordTile(w, { add: true })) : [h('p', { class: 'mute empty span-all' }, note || 'Sin resultados')]));
      resultsEl.replaceChildren(...kids);
    };
    if (!D.lexLoaded) resultsEl.replaceChildren(h('p', { class: 'mute empty span-all' }, 'Cargando diccionario…'));
    loadLex().then(async () => {
      if (my !== wtoken || !input) return;
      let ws = q ? searchWords(q) : topWords(60);
      if (q && ws.length < 6 && !D.lex2Loaded) {
        resultsEl.replaceChildren(h('p', { class: 'mute empty span-all' }, 'Buscando en el diccionario completo…'));
        await loadLex2();
        if (my !== wtoken || !input) return;
        ws = searchWords(q);
      }
      if (q && hasWordRun(q)) { const r = q.match(/\p{Script=Han}{2,}/u)?.[0]; if (r && !ws.includes(r)) ws = [r, ...ws]; }
      paint(ws);
    }).catch(() => paint([], 'No se pudo cargar el diccionario'));
  }
  let wtoken = 0;
  function doSearch() {
    const q = input.value.trim();
    resultsEl.classList.toggle('wide', scope === 'w');
    if (scope === 'w') { doWords(); return; }
    wtoken++;
    if (!q) { showTiles(D.ranked.filter((e) => e.k !== 'T' || S.state.settings.script !== 's').slice(0, 72)); return; }
    const res = search(q, S.state.settings.script);
    showTiles(res);
    if (hasHan(q) && res.length > 1) {
      const all = iconBtn('plus', '+ todos', () => {
        const c = activeCollection({ create: true });
        let n = 0;
        for (const e of res) if (!c.chars.includes(e.c)) { c.chars.push(e.c); n++; }
        save(); toast(`+${n} → ${c.name}`); draw();
      }, 'addall');
      resultsEl.prepend(h('div', { class: 'span-all' }, all));
    }
    if (hasWordRun(q)) loadWords().then(() => { if (input && input.value.trim() === q) resultsEl.prepend(...wordRuns(q).map((w) => wordTile(w, { add: true }))); });
  }
  async function onStrokes(strokes) {
    const my = ++token;
    if (!strokes.length) { resultsEl.replaceChildren(); return; }
    if (!(await initLookup())) { toast('!'); return; }
    const matches = await recognize(strokes.map((s) => s.map(([x, y]) => [x, y])));
    if (my !== token) return;
    const list = matches.map((m) => entry(m.character)).filter((e) => e && (S.state.settings.script === 'both' || (S.state.settings.script === 's' ? e.k !== 'T' : e.k !== 'S')));
    showTiles(list);
  }
  const draw = () => (mode === 'k' && input ? doSearch() : null);
  drawMode();
  return () => { pad?.destroy(); token++; };
}
