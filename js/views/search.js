import { h, icon, iconBtn, toast } from '../ui.js';
import { D, search, hanOf, hasHan, entry, loadWords, hasWordRun, wordRuns } from '../data.js';
import { S, save, activeCollection, toggleInCollection } from '../store.js';
import { tile, wordTile, activeChip, drawPad, initLookup, recognize } from '../components.js';

export async function render(root) {
  let mode = sessionStorage.getItem('mode') || 'k';
  const seg = h('div', { class: 'seg' });
  const resultsEl = h('div', { class: 'grid' });
  const body = h('div', { class: 'search-body' });
  const topbar = h('div', { class: 'row between' }, seg, activeChip(() => draw()));
  root.append(topbar, body, resultsEl);
  let pad = null, input = null, token = 0;

  const setMode = (m) => { mode = m; sessionStorage.setItem('mode', m); drawMode(); };
  function drawSeg() {
    seg.replaceChildren(
      h('button', { class: mode === 'k' ? 'on' : '', type: 'button', title: 'Teclado (pinyin / español)', 'aria-label': 'teclado', onclick: () => setMode('k') }, icon('keyboard')),
      h('button', { class: mode === 'd' ? 'on' : '', type: 'button', title: 'Dibujar a mano', 'aria-label': 'dibujar', onclick: () => setMode('d') }, icon('pen')));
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
      input = h('input', { class: 'inp big', type: 'search', placeholder: 'pinyin · 汉字 · español', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'search', 'aria-label': 'buscar' });
      let t;
      input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(doSearch, 80); });
      body.append(input);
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
  function doSearch() {
    const q = input.value.trim();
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
