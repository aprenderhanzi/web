import { h, icon, iconBtn, pyEl, shortDef, shuffle, toast, dayKey } from '../ui.js';
import { D, entry, primaryPinyin, similar, allowed, charDataLoader, cssVar, prefetchStrokes, defText, loadWords } from '../data.js';
import { sfx, speak } from '../sound.js';
import { wordIntro, wordTest } from './words.js';
import { writeExercise, writerSize } from './write.js';
import { dictItem, dictSentence } from './dictation.js';
import confetti from '../confetti.js';
import { S, save, getCollection } from '../store.js';
import { parseSyllable, withTone } from '../pinyin.js';
import { linkTo, bar } from '../components.js';
import { FACETS, FACET_NAMES, isWord, facetsFor, Rating, ensureCards, grade, record, bump, dueCards, introducedToday, retr, mastery } from '../srs.js';
import { plan, overview, itemsOf, SIZES } from '../plan.js';
import { loadSentences, vocabSet, eligible, pickSentences, sentenceStats } from '../sentences.js';

const THRESH = { p: [2200, 7000], m: [3500, 10000] }; // [fácil <, difícil >]

const MODES = [
  { id: 'smart', icon: 'star', name: 'Inteligente', desc: 'Repasos por urgencia + nuevos' },
  { id: 'write', icon: 'pen', name: 'Escritura', desc: 'Trazos de caracteres y palabras' },
  { id: 'dict', icon: 'volume', name: 'Dictado', desc: 'Escucha y escribe' },
  { id: 'free', icon: 'layers', name: 'Repaso libre', desc: 'Lo más débil, aunque no toque' },
];

// ---------- pantalla de inicio ----------
export async function render(root, id) {
  const st = S.state.settings;
  if (id && getCollection(id)) { st.practiceSel = [id]; save(); try { history.replaceState(null, '', '#/p'); } catch {} }
  const cols = S.state.collections;
  const sel = () => (st.practiceSel || []).filter((i) => getCollection(i));
  let items = itemsOf(sel());
  await loadWords(cols.flatMap((c) => c.words || []));
  const sentAll = await loadSentences();
  let mode = sessionStorage.getItem('pmode') || 'smart';
  if (!MODES.some((m) => m.id === mode)) mode = 'smart';

  const colBox = h('div', { class: 'pick' });
  const modeBox = h('div', { class: 'modes' });
  const optBox = h('div', { class: 'popts' });
  const info = h('div', { class: 'practice-info' });
  const note = h('p', { class: 'mute center small pnote' });
  const startBtn = iconBtn('play', 'Empezar', () => begin(), 'primary big');
  const bar0 = h('div', { class: 'startbar' }, note, startBtn);
  root.append(h('h2', { class: 'title' }, icon('pen')), colBox, info, modeBox, optBox, bar0);

  const toggleCol = (cid) => {
    const cur = sel();
    st.practiceSel = cur.includes(cid) ? cur.filter((x) => x !== cid) : [...cur, cid];
    save(); draw();
  };
  const facetsOf = () => (mode === 'write' ? ['w'] : mode === 'dict' ? ['l'] : mode === 'free' ? [...st.facets, 'l'] : st.facets);
  const sentPool = () => eligible(sentAll, vocabSet(items));
  const seg = (opts, cur, set) => h('div', { class: 'seg' }, ...opts.map(([v, t]) => h('button', { class: (cur === v ? 'on ' : '') + 'lab', type: 'button', onclick: () => { set(v); draw(); } }, h('span', { class: 'lbl' }, t))));

  function draw() {
    items = itemsOf(sel());
    const s = sel();
    colBox.replaceChildren(
      h('div', { class: 'pick-h' }, h('strong', {}, 'Qué practicar'), h('span', { class: 'mute' }, s.length ? s.length + ' elegida' + (s.length > 1 ? 's' : '') : 'Todas')),
      h('div', { class: 'pick-list' },
        h('button', { class: 'prow' + (!s.length ? ' on' : ''), type: 'button', onclick: () => { st.practiceSel = []; save(); draw(); } }, h('span', { class: 'ck' }, icon('check', 16)), h('span', { class: 'nm' }, 'Todas las colecciones'), h('span', { class: 'mute' }, itemsOf([]).length)),
        ...cols.map((c) => {
          const n = c.chars.length + (c.words?.length || 0);
          const due = dueCards([...c.chars, ...(c.words || [])], FACETS, Date.now(), 0).length;
          return h('button', { class: 'prow' + (s.includes(c.id) ? ' on' : ''), type: 'button', onclick: () => toggleCol(c.id) }, h('span', { class: 'ck' }, icon('check', 16)), h('span', { class: 'nm' }, c.name), due ? h('span', { class: 'badge' }, due) : null, h('span', { class: 'mute' }, n));
        })));
    modeBox.replaceChildren(...MODES.map((m) => h('button', { class: 'mode' + (m.id === mode ? ' on' : ''), type: 'button', onclick: () => { mode = m.id; sessionStorage.setItem('pmode', mode); draw(); } },
      icon(m.icon, 24), h('span', { class: 'mt' }, m.name), h('small', {}, m.desc))));

    const ov = overview(items, facetsOf());
    const sp = mode === 'dict' ? sentPool().length : 0;
    info.replaceChildren(
      ...(mode === 'free'
        ? [['Estudiados', ov.known], ['Débiles', ov.weak], ['Total', ov.total]]
        : mode === 'dict'
          ? [['Palabras', ov.known + ov.fresh], ['Oraciones', sp], ['Total', ov.total]]
          : [['Repasos', ov.due], ['Nuevos', ov.newToday], ['Débiles', ov.weak]]).map(([t, n]) => h('div', { class: 'stat' }, h('b', {}, n), h('small', {}, t))));

    const size = st.sessionSize || 20;
    const opts = [h('div', { class: 'orow' }, h('span', { class: 'mute' }, 'Preguntas'), seg(SIZES.map((n) => [n, String(n)]), size, (v) => { st.sessionSize = v; save(); }))];
    if (mode === 'smart') opts.push(h('div', { class: 'orow' }, h('span', { class: 'mute' }, 'Tipos'), h('div', { class: 'seg multi' }, ...FACETS.map((f) => h('button', { class: st.facets.includes(f) ? 'on' : '', type: 'button', onclick: () => {
      const i = st.facets.indexOf(f);
      if (i >= 0 && st.facets.length > 1) st.facets.splice(i, 1); else if (i < 0) st.facets.push(f);
      st.facets = FACETS.filter((x) => st.facets.includes(x)); save(); draw();
    } }, FACET_NAMES[f])))));
    if (mode === 'dict') {
      opts.push(h('div', { class: 'orow' }, h('span', { class: 'mute' }, 'Contenido'), seg([['words', 'Palabras'], ['mix', 'Mixto'], ['sent', 'Oraciones']], st.dictKind || 'mix', (v) => { st.dictKind = v; save(); })));
      opts.push(h('div', { class: 'orow' }, h('span', { class: 'mute' }, 'Nivel'), seg([['auto', 'Auto'], ['choose', 'Elegir'], ['pinyin', 'Pinyin'], ['hanzi', 'Trazos']], st.dictLevel || 'auto', (v) => { st.dictLevel = v; save(); })));
    }
    if ((mode === 'smart' || mode === 'write') && ov.newToday === 0 && ov.fresh > 0) opts.push(h('div', { class: 'row center' }, iconBtn('plus', 'Aprender 5 nuevos más', () => begin({ extraNew: 5 }), '', 'Aprender 5 nuevos más')));
    optBox.replaceChildren(...opts);

    let can = true, msg = '';
    if (!items.length) { can = false; msg = cols.length ? 'La selección está vacía.' : 'Crea una colección para practicar.'; }
    else if (mode === 'smart' || mode === 'write') {
      if (ov.due + ov.newToday + Math.min(ov.newFacet, 1) === 0) { can = false; msg = 'Todo al día. Prueba el repaso libre o aprende nuevos.'; }
      else msg = `${ov.due} repasos · ${ov.newToday} nuevos${ov.newFacet ? ' · ' + ov.newFacet + ' tipos por estrenar' : ''}`;
    } else if (mode === 'free') { if (!ov.free) { can = false; msg = 'Aún no has estudiado nada de esta selección.'; } else msg = `${ov.free} tarjetas por orden de debilidad`; }
    else { const k = st.dictKind || 'mix'; if (k === 'sent' && !sp) { can = false; msg = 'No hay oraciones con este vocabulario. Elige más colecciones.'; } else msg = k === 'words' ? 'Palabras y caracteres' : sp ? `${sp} oraciones posibles` : 'Sin oraciones posibles: solo palabras'; }
    note.textContent = msg;
    startBtn.disabled = !can;
    startBtn.classList.toggle('dim', !can);
  }
  draw();
  if (!cols.length) root.append(h('p', { class: 'empty' }, h('a', { href: '#/' }, icon('search', 28))));

  let session = null;
  function begin(o = {}) {
    const size = st.sessionSize || 20;
    let queue = [];
    if (mode === 'dict') {
      const k = st.dictKind || 'mix';
      const sp = sentPool();
      const vocab = items.slice();
      const weakOf = (t) => { const m = mastery(t); return m == null ? 0.3 : 1 - m; };
      if (k !== 'sent') {
        const nW = k === 'words' || !sp.length ? size : Math.ceil(size * 0.6);
        queue = plan({ items, facets: ['l'], size: nW, mode: 'smart', preview: true, nf: 0.8 }).queue.filter((q) => q.type === 'test');
        if (queue.length < 4 && ov0().known) queue = plan({ items, facets: ['l'], size: nW, mode: 'free' }).queue.filter((q) => q.type === 'test');
      }
      if (k !== 'words' && sp.length) {
        const sents = pickSentences(sp, k === 'sent' ? size : size - queue.length, weakOf).map((s) => ({ type: 'sent', s }));
        if (k === 'sent') queue = sents;
        else { const out = []; let si = 0; queue.forEach((q, i) => { out.push(q); if (i % 3 === 2 && si < sents.length) out.push(sents[si++]); }); while (si < sents.length) out.push(sents[si++]); queue = out; }
      }
      if (!queue.length && sp.length) queue = pickSentences(sp, size, weakOf).map((s) => ({ type: 'sent', s }));
      queue.ctx = { vocab };
    } else {
      queue = plan({ items, facets: facetsOf(), size, mode: mode === 'free' ? 'free' : 'smart', extraNew: o.extraNew || 0 }).queue;
    }
    if (!queue.length) { toast('Nada que practicar ahora'); return; }
    const ctx = queue.ctx || {};
    root.replaceChildren();
    session = runSession(root, queue, ctx, mode, () => { session = null; root.replaceChildren(); render(root); }, () => { root.replaceChildren(); session = null; begin(o); });
  }
  const ov0 = () => overview(items, ['l']);
  return () => session?.destroy();
}

// ---------- distractores ----------
function pinOptions(e) {
  const correct = new Set(e.p);
  const main = e.p[0];
  const tone = parseSyllable(main).tone;
  const pool = [];
  const tv = shuffle([1, 2, 3, 4, 5].filter((t) => t !== tone).map((t) => withTone(main, t)));
  const sims = shuffle(similar(e, S.state.settings.script).flatMap((x) => x.p.slice(0, 1)));
  const rnd = shuffle(D.ranked.slice(0, 1500).map((x) => x.p[0]));
  const pick = [];
  const add = (p) => { if (p && !correct.has(p) && !pick.includes(p) && pick.length < 3) pick.push(p); };
  add(tv[0]); add(sims[0]); add(sims[1]);
  tv.slice(1).forEach((p) => pick.length < 2 && add(p));
  rnd.forEach(add);
  return shuffle([main, ...pick]);
}
function charOptions(e) {
  const script = S.state.settings.script;
  const pickSet = [];
  const add = (x) => { if (x && x.c !== e.c && !pickSet.includes(x) && x.p[0] !== e.p[0] && allowed(x, script) && pickSet.length < 3) pickSet.push(x); };
  shuffle(similar(e, script).filter((x) => x.f)).forEach(add);
  shuffle(similar(e, script)).forEach(add);
  shuffle(D.ranked.filter((x) => Math.abs(x.n - e.n) <= 1 && x.f <= 2500)).forEach(add);
  return shuffle([e, ...pickSet]);
}

// ---------- sesión ----------
function runSession(root, queue, ctx, mode, onExit, onAgain) {
  const total = queue.filter((i) => i.type === 'test' || i.type === 'sent').length;
  let done = 0, correct = 0, ms = 0, idx = 0, destroyed = false, current = null;
  const newlyLearned = new Set(), missed = new Map();
  document.body.classList.add('in-session');
  const prog = bar(0, 'prog');
  const stage = h('div', { class: 'stage' });
  root.append(h('div', { class: 'sess-top' }, h('div', { class: 'row between' }, iconBtn('x', 'Salir', () => finish(true)), h('span', { class: 'mute count' }), h('span')), prog), stage);
  const counter = root.querySelector('.count');
  const keyHandler = (ev) => { if (ev.target?.tagName === 'INPUT') return; current?.key?.(ev); };
  document.addEventListener('keydown', keyHandler);
  const upd = () => { prog.firstChild.style.setProperty('--w', (total ? (done / total) * 100 : 100) + '%'); counter.textContent = `${Math.min(done + 1, total)}/${total}`; };
  const toTop = () => { try { root.scrollTo?.({ top: 0 }); document.getElementById('view')?.scrollTo({ top: 0 }); } catch {} };

  function next() {
    if (destroyed) return;
    current?.cleanup?.();
    stage.replaceChildren();
    if (idx >= queue.length) return finish(false);
    upd(); toTop();
    const item = queue[idx++];
    try {
      if (item.type === 'intro') current = isWord(item.ch) ? wordIntro(stage, item, next) : introCard(stage, item, next);
      else if (item.type === 'sent') current = dictSentence(stage, item, (res) => answered(item, res), next, ctx);
      else current = testCard(stage, item, (res) => answered(item, res), next, ctx);
    } catch (e) { console.warn('ejercicio:', e); toast('Se omitió un ejercicio'); next(); }
  }

  function answered(item, res) {
    const { ok, rating, tms, extra, errs } = res;
    const key = item.type === 'sent' ? item.s.z : item.ch;
    if (!item.retry) {
      if (item.type !== 'sent') {
        ensureCards(item.ch, [item.fc]);
        if (item.kind === 'extra' && rating !== Rating.Again) { /* repaso libre: no mueve el calendario si aciertas */ }
        else grade(item.ch, item.fc, rating);
        record({ ch: item.ch, facet: item.fc, rating, ms: tms, ok, extra });
        if (item.fresh) {
          if (!S.state.introduced[item.ch]) { S.state.introduced[item.ch] = Date.now(); (S.state.daily[dayKey()] ||= { n: 0, ok: 0, ms: 0, new: 0 }).new++; }
          newlyLearned.add(item.ch);
        }
        errs?.();
      }
      done++; if (ok) correct++; ms += tms;
      save();
    }
    if (!ok) {
      missed.set(key, item.type === 'sent' ? item.s.z : item.ch);
      const r = (item.retry || 0) + 1;
      if (r <= 2) queue.splice(Math.min(queue.length, idx + (r === 1 ? 3 : 7)), 0, { ...item, retry: r });
    }
  }

  function finish(early) {
    destroyed = true;
    current?.cleanup?.();
    document.removeEventListener('keydown', keyHandler);
    document.body.classList.remove('in-session');
    stage.replaceChildren();
    const acc = done ? Math.round((correct / done) * 100) : 0;
    if (done && acc >= 60) { sfx.done(); confetti(root, Math.min(160, 40 + done * 4)); } else if (done) sfx.flip();
    const weak = [...missed.values()].filter((x) => !x.includes(' ') && !/[，。？！]/.test(x));
    stage.append(h('div', { class: 'summary' },
      h('div', { class: 'big-num' }, acc + '%'),
      h('div', { class: 'row center gap' }, h('span', { class: 'stat' }, h('b', {}, done), h('small', {}, 'Hechos')), h('span', { class: 'stat' }, h('b', {}, newlyLearned.size), h('small', {}, 'Nuevos')),
        h('span', { class: 'stat' }, h('b', {}, Math.round(ms / 1000) + 's'), h('small', {}, 'Tiempo'))),
      newlyLearned.size ? h('div', { class: 'grid small' }, ...[...newlyLearned].slice(0, 24).map((c) => h('a', { class: 'tile lv-learning', href: linkTo(c) }, h('span', { class: 'tile-main' }, h('span', { class: 'hz' }, c))))) : null,
      weak.length ? h('div', { class: 'sum-weak' }, h('small', { class: 'mute' }, 'Para repasar'), h('div', { class: 'row center gap wrap' }, ...[...new Set(weak)].slice(0, 12).map((c) => h('a', { class: 'chip', href: linkTo(c) }, c)))) : null,
      h('div', { class: 'row center gap' }, early && !done ? null : iconBtn('replay', 'Otra sesión', onAgain, ''), iconBtn('check', 'OK', onExit, 'primary big'))));
    counter.textContent = '';
    prog.firstChild.style.setProperty('--w', '100%');
  }
  next();
  return { destroy() { destroyed = true; document.body.classList.remove('in-session'); current?.cleanup?.(); document.removeEventListener('keydown', keyHandler); } };
}

function introCard(stage, item, next) {
  const e = entry(item.ch);
  prefetchStrokes(item.ch);
  const SZ1 = Math.min(200, innerWidth - 56);
  const box = h('div', { class: 'writer small', style: { '--sz': SZ1 + 'px' } });
  const w = window.HanziWriter.create(box, item.ch, {
    width: Math.min(200, innerWidth - 56), height: Math.min(200, innerWidth - 56), padding: 12, showOutline: true, showCharacter: false, strokeColor: cssVar('--ink'),
    outlineColor: cssVar('--outline'), radicalColor: cssVar('--accent'), strokeAnimationSpeed: 1.2, delayBetweenStrokes: 250, charDataLoader,
  });
  let tm;
  const loop = () => w.animateCharacter({ onComplete: () => { tm = setTimeout(loop, 1400); } });
  loop();
  box.addEventListener('click', () => { clearTimeout(tm); loop(); });
  stage.append(h('div', { class: 'intro' }, box,
    h('div', { class: 'readings' }, ...e.p.map((p) => pyEl(p, S.state.settings.tones))),
    h('p', { class: 'def' }, shortDef(defText(e), 90)),
    e.cp.length ? h('div', { class: 'ids' }, ...e.cp.map((c) => h('span', { class: 'comp' }, c, h('small', {}, shortDef(defText(entry(c)), 14))))) : null,
    h('div', { class: 'row center' }, iconBtn('next', 'Siguiente', next, 'primary big'))));
  return {
    cleanup() { clearTimeout(tm); },
    key(ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); next(); } },
  };
}

function testCard(stage, item, report, advance, ctx) {
  if (item.fc === 'l' || item.fc === 'wl') return dictItem(stage, item, report, advance, ctx);
  if (item.fc === 'ww') return writeExercise(stage, item, report, advance);
  if (isWord(item.ch)) return wordTest(stage, item, report, advance);
  const e = entry(item.ch);
  const t0 = performance.now();
  const rate = (fc, ok, tms) => {
    if (!ok) return Rating.Again;
    const [easy, hard] = THRESH[fc];
    return tms > hard ? Rating.Hard : tms < easy ? Rating.Easy : Rating.Good;
  };
  if (item.fc === 'p' || item.fc === 'm') {
    const isP = item.fc === 'p';
    const opts = isP ? pinOptions(e) : charOptions(e);
    const prompt = isP
      ? h('div', { class: 'prompt hz-big' }, e.c)
      : h('div', { class: 'prompt' }, h('div', { class: 'readings' }, pyEl(e.p[0], S.state.settings.tones)), h('p', { class: 'def' }, shortDef(defText(e), 60)));
    const grid = h('div', { class: 'options' + (isP ? '' : ' hz') });
    const fb = h('div', { class: 'feedback' });
    let answered = false;
    const btns = opts.map((o, i) => {
      const val = isP ? o : o.c;
      const isOk = isP ? e.p.includes(o) : o.c === e.c;
      const b = h('button', { class: 'opt', type: 'button', 'data-ok': isOk ? '1' : '0', onclick: () => choose(b, val, isOk) },
        h('kbd', {}, i + 1), isP ? pyEl(o, S.state.settings.tones) : h('span', { class: 'hz' }, o.c));
      return b;
    });
    grid.append(...btns);
    function choose(b, val, isOk) {
      if (answered) return;
      answered = true;
      const tms = performance.now() - t0;
      const rating = rate(item.fc, isOk, tms);
      btns.forEach((x) => { if (x.dataset.ok === '1') x.classList.add('ok'); });
      if (!isOk) b.classList.add('bad'); else b.classList.add('pulse');
      (isOk ? sfx.ok : sfx.bad)();
      let errs = null;
      if (!isOk) {
        errs = () => {
          if (isP) {
            const ex = parseSyllable(e.p[0]), ch = parseSyllable(val);
            bump(S.state.errs.tone, ex.tone + '>' + ch.tone);
            const kind = ex.base === ch.base ? 'tono' : (ex.base[0] !== ch.base[0] ? 'inicial' : 'final');
            bump(S.state.errs.kind, kind);
          } else bump(S.state.errs.chars, e.c + '>' + val);
        };
      }
      const res = { ok: isOk, rating, tms, errs };
      report(res);
      fb.append(h('div', { class: 'fb-main ' + (isOk ? 'good' : 'bad') }, icon(isOk ? 'check' : 'x', 26)),
        h('div', { class: 'fb-detail' }, h('a', { class: 'hz-mid', href: linkTo(e.c) }, e.c), ...e.p.map((p) => pyEl(p, S.state.settings.tones)), h('span', { class: 'mute' }, shortDef(defText(e), 50))));
      if (isOk) timer = setTimeout(() => advance(), 900);
      else fb.append(nextBtn);
    }
    let timer;
    const nextBtn = iconBtn('next', 'Siguiente', () => { clearTimeout(timer); advance(); }, 'primary');
    stage.append(h('div', { class: 'test' }, h('span', { class: 'facet-tag' }, FACET_NAMES[item.fc]), prompt, grid, fb));
    return {
      cleanup() { clearTimeout(timer); },
      key(ev) {
        if (/^[1-4]$/.test(ev.key) && !answered) btns[+ev.key - 1]?.click();
        else if ((ev.key === 'Enter' || ev.key === ' ') && answered) { ev.preventDefault(); nextBtn.click(); }
      },
    };
  }
  return writeExercise(stage, item, report, advance);
}

