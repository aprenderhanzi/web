import { h, icon, iconBtn, askText, confirmDialog, toast } from '../ui.js';
import { search, hanOf, hasHan, entry, D, loadWords, loadLex, hasWordRun, wordRuns, searchWords } from '../data.js';
import { S, save, createCollection, getCollection } from '../store.js';
import { tile, wordTile, bar } from '../components.js';
import { mastery, charLevel, dueCards, FACETS, hasCards } from '../srs.js';

function stats(c) {
  const all = [...c.chars, ...(c.words || [])];
  const ms = all.map((x) => mastery(x)).filter((x) => x != null);
  const due = dueCards(all, FACETS, Date.now(), 0).length;
  return { avg: ms.length ? ms.reduce((a, b) => a + b, 0) / ms.length : 0, studied: ms.length, due };
}

export async function list(root) {
  await loadWords(S.state.collections.flatMap((c) => c.words || []));
  const head = h('div', { class: 'row between' }, h('h2', { class: 'title' }, icon('layers')),
    iconBtn('plus', 'Nueva', async () => { const n = await askText('Nombre'); if (n) { const c = createCollection(n); location.hash = '#/c/' + c.id; } }, 'primary'));
  root.append(head);
  if (!S.state.collections.length) { root.append(h('p', { class: 'empty' }, '∅')); return; }
  const grid = h('div', { class: 'cards' });
  for (const c of S.state.collections) {
    const st = stats(c);
    grid.append(h('a', { class: 'card' + (c.id === S.state.active ? ' active' : ''), href: '#/c/' + c.id },
      h('div', { class: 'card-top' }, h('strong', {}, c.name), h('span', { class: 'mute' }, c.chars.length + (c.words?.length || 0))),
      h('div', { class: 'preview' }, [...c.chars, ...(c.words || [])].slice(0, 8).join(' ').slice(0, 24)),
      bar(st.avg, 'r' + Math.round(st.avg * 4)),
      st.due ? h('span', { class: 'badge' }, st.due) : null));
  }
  root.append(grid);
}

export async function detail(root, id) {
  await loadWords(getCollection(id)?.words);
  const c = getCollection(id);
  if (!c) { location.hash = '#/c'; return; }
  S.state.active = c.id; save();
  let editing = false;

  const title = h('h2', { class: 'title' }, c.name);
  const editBtn = iconBtn('edit', 'Editar', () => {
    editing = !editing; drawMembers();
    editBtn.replaceChildren(icon(editing ? 'check' : 'edit', 22), h('span', { class: 'lbl' }, editing ? 'Hecho' : 'Editar'));
  });
  root.append(h('div', { class: 'row gap head-row' }, iconBtn('back', 'Atrás', () => (location.hash = '#/c'), 'back'), title),
    h('div', { class: 'row gap actions' }, iconBtn('play', 'Practicar', () => (location.hash = '#/p/' + c.id), 'primary'), editBtn));

  // renombrar / borrar
  title.addEventListener('click', async () => { const n = await askText('Nombre', c.name); if (n) { c.name = n; title.textContent = n; save(); } });

  const q = h('input', { class: 'inp', type: 'search', placeholder: 'Buscar para añadir: pinyin, 汉字, español…', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', 'aria-label': 'añadir' });
  const results = h('div', { class: 'grid' });
  const counts = h('div', { class: 'levels' });
  const members = h('div', { class: 'grid' });
  const wmembers = h('div', { class: 'grid wide' });
  const danger = h('div', { class: 'row end' });
  root.append(q, results, counts, members, wmembers, danger);

  let t;
  q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(doSearch, 80); });
  function doSearch() {
    const v = q.value.trim();
    if (!v) { results.replaceChildren(); return; }
    const res = search(v, S.state.settings.script, 60);
    results.replaceChildren(...res.map((e) => tile(e, { add: true, onToggle: () => drawMembers() })));
    loadLex().then(() => {
      if (q.value.trim() !== v) return;
      let ws = searchWords(v, 10);
      if (hasWordRun(v)) ws = [...new Set([...wordRuns(v), ...ws])];
      results.prepend(...ws.map((w) => wordTile(w, { add: true, onToggle: () => drawMembers() })));
    });
    if (hasHan(v) && res.length) {
      results.prepend(h('div', { class: 'span-all' }, iconBtn('plus', '+ todos', () => {
        let n = 0; for (const e of res) if (!c.chars.includes(e.c)) { c.chars.push(e.c); n++; }
        save(); toast('+' + n); doSearch(); drawMembers();
      }, 'addall')));
    }
  }
  function drawMembers() {
    const lv = { new: 0, learning: 0, young: 0, mature: 0 };
    for (const ch of [...c.chars, ...(c.words || [])]) lv[hasCards(ch) ? charLevel(ch) : 'new']++;
    counts.replaceChildren(...Object.entries(lv).map(([k, n]) => h('span', { class: 'lvdot lv-' + k }, h('i'), n)));
    members.replaceChildren(...c.chars.map((ch) => {
      const e = entry(ch);
      return e ? tile(e, { remove: editing ? (x) => { c.chars.splice(c.chars.indexOf(x), 1); save(); drawMembers(); } : null }) : null;
    }).filter(Boolean));
    wmembers.replaceChildren(...(c.words || []).map((w) => wordTile(w, { remove: editing ? (x) => { c.words.splice(c.words.indexOf(x), 1); save(); drawMembers(); } : null })));
    danger.replaceChildren(...(editing ? [iconBtn('trash', 'Eliminar', async () => {
      if (await confirmDialog('✗ ' + c.name + '?')) {
        S.state.collections = S.state.collections.filter((x) => x.id !== c.id);
        if (S.state.active === c.id) S.state.active = null;
        save(); location.hash = '#/c';
      }
    }, 'danger', 'Eliminar colección')] : []));
  }
  drawMembers();
}
