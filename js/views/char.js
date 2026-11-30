import { h, icon, iconBtn, pyEl, toast, askText, fmtDate } from '../ui.js';
import { D, entry, loadWords, wordKey, similar, rankTier, charDataLoader, cssVar, allowed, defOf, defText, hintOf, wordGloss } from '../data.js';
import { S, save, createCollection, toggleInCollection, toggleWordInCollection, activeCollection, getCollection } from '../store.js';
import { tile, linkTo, bar } from '../components.js';
import { overlay, steps, loadChar } from '../strokes.js';
import { sfx, speak } from '../sound.js';
import { FACETS, FACET_NAMES, getCard, retr, mastery } from '../srs.js';

const TYPES = { pictophonetic: 'Pictofonético', ideographic: 'Ideográfico', pictographic: 'Pictográfico' };
const LAYOUT = { '⿰': '⿰', '⿱': '⿱', '⿲': '⿲', '⿳': '⿳', '⿴': '⿴', '⿵': '⿵', '⿶': '⿶', '⿷': '⿷', '⿸': '⿸', '⿹': '⿹', '⿺': '⿺', '⿻': '⿻' };

export async function render(root, ch) {
  const e = entry(ch);
  if (!e) { root.append(h('p', { class: 'empty' }, ch)); return; }
  const script = S.state.settings.script;
  let dead = false, timer = null, quizzing = false;

  const back = iconBtn('back', 'Atrás', () => (history.length > 1 ? history.back() : (location.hash = '#/')), 'back');
  root.append(h('div', { class: 'row between' }, back, h('span', { class: 'mute' }, e.f ? '#' + e.f : '')));

  // --- escritura animada ---
  const SZ = Math.max(180, Math.min(240, innerWidth - 56));
  const box = h('div', { class: 'writer', title: 'Repetir', style: { '--sz': SZ + 'px' } });
  const msg = h('div', { class: 'writer-msg' });
  const writer = window.HanziWriter.create(box, ch, {
    width: SZ, height: SZ, padding: 14, showOutline: true, showCharacter: false,
    strokeColor: cssVar('--ink'), outlineColor: cssVar('--outline'), radicalColor: cssVar('--accent'),
    highlightColor: cssVar('--accent'), drawingColor: cssVar('--ink'), drawingWidth: 14,
    strokeAnimationSpeed: 1.2, delayBetweenStrokes: 260, charDataLoader,
    onLoadCharDataError: () => { msg.textContent = '·'; },
    onCorrectStroke: () => sfx.stroke(),
  });
  let ovl = null;
  const stepsSec = h('section', { class: 'sec' });
  const loop = () => {
    if (dead || quizzing) return;
    writer.animateCharacter({ onComplete: () => { timer = setTimeout(loop, 1600); } });
  };
  box.addEventListener('click', () => { if (!quizzing) { clearTimeout(timer); writer.cancelQuiz?.(); loop(); } });
  loop();

  const quizBtn = iconBtn('pen', 'Practicar el trazo', () => {
    if (quizzing) { stopQuiz(); return; }
    quizzing = true; clearTimeout(timer); quizBtn.classList.add('on'); msg.textContent = ''; ovl?.classList.add('gone');
    writer.hideCharacter(); writer.showOutline();
    writer.quiz({
      showHintAfterMisses: 2,
      onMistake: (d) => { msg.textContent = '✗ ' + d.totalMistakes; sfx.bad(); },
      onComplete: (d) => { sfx.ok(); msg.textContent = d.totalMistakes ? '✓ ' + d.totalMistakes + ' ✗' : '✓'; setTimeout(() => { if (quizzing) { stopQuiz(); } }, 1500); },
    });
  });
  function stopQuiz() {
    quizzing = false; quizBtn.classList.remove('on'); msg.textContent = ''; ovl?.classList.remove('gone');
    writer.cancelQuiz(); writer.hideCharacter(); loop();
  }
  const numBtn = iconBtn('hash', 'Números y flechas de los trazos', () => {
    S.state.settings.strokeNums = !S.state.settings.strokeNums; save();
    numBtn.classList.toggle('on', S.state.settings.strokeNums);
    ovl?.classList.toggle('hide', !S.state.settings.strokeNums);
    sfx.tap();
  }, S.state.settings.strokeNums ? 'on' : '');
  const spkBtn = iconBtn('volume', 'Escuchar', () => { if (!speak(ch)) toast('Sin voz china en este dispositivo'); });
  root.append(h('div', { class: 'center-col' }, box, msg, h('div', { class: 'row center gap' }, iconBtn('replay', 'Repetir animación', () => { if (!quizzing) { clearTimeout(timer); loop(); } }), numBtn, spkBtn, quizBtn)));
  root.append(stepsSec);
  loadChar(ch).then((d) => {
    if (dead) return;
    ovl = overlay(d, { pad: 14 });
    if (!S.state.settings.strokeNums) ovl.classList.add('hide');
    if (quizzing) ovl.classList.add('gone');
    box.append(ovl);
    stepsSec.append(h('h3', {}, 'Orden de los trazos'), steps(d));
  }).catch(() => {});

  // --- lectura / significado ---
  root.append(h('div', { class: 'readings' }, ...e.p.map((p) => pyEl(p, S.state.settings.tones))));
  const df = defOf(e);
  root.append(h('p', { class: 'def' }, df.t || '—', df.en ? h('span', { class: 'en-tag', title: 'Sin traducir todavía' }, 'EN') : null));

  // --- metadatos ---
  const meta = h('div', { class: 'chips' });
  meta.append(h('span', { class: 'pill' }, `${e.n}`, h('small', {}, 'trazos')));
  if (e.f) meta.append(h('span', { class: 'pill tier' + rankTier(e.f) }, '#' + e.f));
  if (e.r && e.r !== ch) { const re = entry(e.r); meta.append(h('a', { class: 'pill', href: linkTo(e.r), title: defText(re) }, h('small', {}, 'radical'), e.r)); }
  if (e.v) meta.append(h('a', { class: 'pill', href: linkTo(e.v) }, h('small', {}, e.k === 'T' ? 'simpl.' : 'trad.'), e.v));
  root.append(meta);

  // --- colecciones ---
  const colRow = h('div', { class: 'chips' });
  const drawCols = () => {
    colRow.replaceChildren(...S.state.collections.map((c) =>
      h('button', { class: 'chip' + (c.chars.includes(ch) ? ' on' : ''), type: 'button', onclick: () => { toggleInCollection(c, ch); S.state.active = c.id; save(); drawCols(); } },
        icon(c.chars.includes(ch) ? 'check' : 'plus', 15), c.name)),
      h('button', { class: 'chip ghost', type: 'button', title: 'Nueva', onclick: async () => { const n = await askText('Nombre'); if (n) { const c = createCollection(n); toggleInCollection(c, ch); drawCols(); } } }, icon('layers', 15), icon('plus', 15)));
  };
  drawCols();
  root.append(colRow);

  // --- dominio ---
  const cards = FACETS.map((f) => [f, getCard(ch, f)]).filter(([, c]) => c);
  if (cards.length) {
    const m = mastery(ch);
    const sec = h('section', { class: 'sec' }, h('h3', {}, 'Dominio'));
    for (const [f, c] of cards) {
      const r = c.state === 0 ? 0 : retr(c);
      sec.append(h('div', { class: 'mrow' }, h('span', { class: 'fl' }, FACET_NAMES[f]), bar(r, 'r' + Math.round(r * 4)),
        h('span', { class: 'mute' }, c.state === 0 ? '·' : Math.round(r * 100) + '% · ' + fmtDate(c.due))));
    }
    if (m != null) sec.append(h('div', { class: 'mrow' }, h('span', { class: 'fl' }, 'Total'), bar(m, 'r' + Math.round(m * 4)), h('span', { class: 'mute' }, Math.round(m * 100) + '%')));
    root.append(sec);
  }

  // --- componentes y etimología ---
  if (e.cp.length || e.e) {
    const sec = h('section', { class: 'sec' }, h('h3', {}, 'Componentes'));
    if (e.i) {
      const parts = [...e.i].filter((c) => !LAYOUT[c] && c !== '？');
      sec.append(h('div', { class: 'ids' }, ...parts.flatMap((c, i) => [i ? h('span', { class: 'idc' }, '+') : null, entry(c) ? h('a', { href: linkTo(c) }, c) : h('span', {}, c)])));
    }
    const row = h('div', { class: 'grid small' });
    for (const c of e.cp) { const ce = entry(c); if (ce) row.append(tile(ce, { level: true })); else row.append(h('div', { class: 'tile' }, h('span', { class: 'tile-main' }, h('span', { class: 'hz' }, c)))); }
    sec.append(row);
    if (e.e) {
      const [type, hint, ph, sem] = e.e;
      const et = h('div', { class: 'etym' }, h('span', { class: 'pill' }, TYPES[type] || type));
      if (type === 'pictophonetic') {
        if (sem) et.append(h('span', { class: 'pill' }, h('small', {}, 'significado'), sem));
        if (ph) et.append(h('span', { class: 'pill' }, h('small', {}, 'sonido'), ph));
      }
      const hint2 = hintOf(e);
      if (hint2) et.append(h('p', { class: 'hint' }, hint2));
      sec.append(et);
    }
    root.append(sec);
  }

  // --- palabras ---
  const wordsSec = h('section', { class: 'sec' });
  root.append(wordsSec);
  loadWords().then((W) => {
    if (dead) return;
    const ws = (W[wordKey(e)] || []).filter(([s]) => wordGloss(s));
    if (!ws.length) return;
    wordsSec.append(h('h3', {}, 'Palabras'));
    for (const [s, t, py] of ws) {
      const wd = script === 't' ? t : s;
      const inCol = () => !!activeCollection()?.words?.includes(s);
      const add = h('button', { class: 'tile-btn inl' + (inCol() ? ' on' : ''), type: 'button', title: 'Añadir palabra a la colección', 'aria-label': 'Añadir palabra', onclick: () => {
        const c = activeCollection({ create: true });
        const added = toggleWordInCollection(c, s);
        add.replaceChildren(icon(added ? 'check' : 'plus', 15)); add.classList.toggle('on', added);
        (added ? sfx.pop : sfx.remove)(); toast((added ? '+ ' : '− ') + c.name);
      } }, icon(inCol() ? 'check' : 'plus', 15));
      const spk = h('button', { class: 'tile-btn inl', type: 'button', title: 'Escuchar', 'aria-label': 'Escuchar', onclick: () => { if (!speak(s)) toast('Sin voz china en este dispositivo'); } }, icon('volume', 15));
      wordsSec.append(h('div', { class: 'word' }, h('span', { class: 'hzw' }, wd), h('span', { class: 'mute' }, py), h('span', { class: 'gloss' }, wordGloss(s)), spk, add));
    }
  });

  // --- parecidos y donde aparece ---
  const sims = similar(e, script);
  if (sims.length) root.append(h('section', { class: 'sec' }, h('h3', {}, 'Parecidos'), h('div', { class: 'grid small' }, ...sims.map((x) => tile(x, { add: true })))));
  const par = (D.parents.get(ch) || []).filter((x) => x.p.length && allowed(x, script)).slice(0, 18);
  if (par.length) root.append(h('section', { class: 'sec' }, h('h3', {}, 'Aparece en'), h('div', { class: 'grid small' }, ...par.map((x) => tile(x, { add: true })))));

  return () => { dead = true; clearTimeout(timer); try { writer.cancelQuiz(); } catch {} };
}
