import { h, icon, iconBtn, pyEl, shortDef, shuffle, toast, dayKey } from '../ui.js';
import { D, entry, primaryPinyin, similar, allowed, charDataLoader, cssVar, prefetchStrokes, defText, loadWords } from '../data.js';
import { sfx, speak } from '../sound.js';
import { wordIntro, wordTest } from './words.js';
import confetti from '../confetti.js';
import { S, save, getCollection } from '../store.js';
import { parseSyllable, withTone } from '../pinyin.js';
import { linkTo, bar } from '../components.js';
import { FACETS, FACET_NAMES, isWord, facetsFor, Rating, ensureCards, getCard, grade, record, bump, dueCards, introducedToday, charLevel, hasCards, retr } from '../srs.js';

const THRESH = { p: [2200, 7000], m: [3500, 10000] }; // [fácil <, difícil >]
const SESSION_NEW_MAX = 30;

// ---------- pantalla de inicio ----------
export async function render(root, id) {
  await loadWords((id && getCollection(id) ? [getCollection(id)] : S.state.collections).flatMap((c) => c.words || []));
  const scopeId = id && getCollection(id) ? id : null;
  const cols = S.state.collections;
  const facets = S.state.settings.facets.slice();
  const scopeChars = () => (scopeId ? [...getCollection(scopeId).chars, ...(getCollection(scopeId).words || [])] : [...new Set(cols.flatMap((c) => [...c.chars, ...(c.words || [])]))]);

  const info = h('div', { class: 'practice-info' });
  const chips = h('div', { class: 'chips' });
  const start = iconBtn('play', 'Empezar', () => begin(), 'primary big');
  const facetRow = h('div', { class: 'seg multi' });
  root.append(h('h2', { class: 'title' }, icon('pen')), chips, facetRow, info, h('div', { class: 'row center' }, start));

  function draw() {
    chips.replaceChildren(
      h('button', { class: 'chip' + (!scopeId ? ' on' : ''), type: 'button', onclick: () => (location.hash = '#/p') }, icon('layers', 15), 'Todo'),
      ...cols.map((c) => h('button', { class: 'chip' + (c.id === scopeId ? ' on' : ''), type: 'button', onclick: () => (location.hash = '#/p/' + c.id) }, c.name)));
    facetRow.replaceChildren(...FACETS.map((f) => h('button', { class: facets.includes(f) ? 'on' : '', type: 'button', title: f, onclick: () => {
      const i = facets.indexOf(f);
      if (i >= 0 && facets.length > 1) facets.splice(i, 1); else if (i < 0) facets.push(f);
      S.state.settings.facets = FACETS.filter((x) => facets.includes(x)); save(); draw();
    } }, FACET_NAMES[f])));
    const chars = scopeChars();
    const due = dueCards(chars, facets).length;
    const fresh = chars.filter((c) => !hasCards(c));
    const newAvail = Math.max(0, Math.min(fresh.length, S.state.settings.newPerDay - introducedToday()));
    info.replaceChildren(
      h('div', { class: 'stat' }, h('b', {}, due), h('small', {}, 'Repasos')),
      h('div', { class: 'stat' }, h('b', {}, newAvail), h('small', {}, 'Nuevos')),
      h('div', { class: 'stat' }, h('b', {}, chars.length), h('small', {}, 'Total')));
    start.disabled = due + newAvail === 0;
    start.classList.toggle('dim', start.disabled);
  }
  draw();
  if (!cols.length) { root.append(h('p', { class: 'empty' }, h('a', { href: '#/' }, icon('search', 28)))); }

  let session = null;
  function begin() {
    const chars = scopeChars();
    const queue = shuffle(dueCards(chars, facets).map((d) => ({ type: 'test', ch: d.ch, fc: d.fc })));
    const fresh = shuffle(chars.filter((c) => !hasCards(c))).slice(0, Math.min(SESSION_NEW_MAX, Math.max(0, S.state.settings.newPerDay - introducedToday())));
    // nuevos: intro → primera prueba enseguida, el resto de facetas más tarde
    fresh.forEach((ch, i) => {
      const pos = Math.min(queue.length, i * 3);
      queue.splice(pos, 0, { type: 'intro', ch });
      const fcs = facetsFor(ch, facets);
      queue.splice(pos + 1, 0, { type: 'test', ch, fc: fcs[0], fresh: true });
      fcs.slice(1).forEach((f, k) => queue.splice(Math.min(queue.length, pos + 2 + (k + 1) * 5), 0, { type: 'test', ch, fc: f, fresh: true }));
    });
    if (!queue.length) return;
    root.replaceChildren();
    session = runSession(root, queue, facets, () => { session = null; root.replaceChildren(); render(root, id); });
  }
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
function runSession(root, queue, facets, onExit) {
  const total = queue.filter((i) => i.type === 'test' && !i.retry).length;
  let done = 0, correct = 0, ms = 0, idx = 0, destroyed = false, current = null, newlyLearned = new Set();
  const prog = bar(0, 'prog');
  const stage = h('div', { class: 'stage' });
  root.append(h('div', { class: 'row between' }, iconBtn('x', 'Salir', () => finish(true)), h('span', { class: 'mute count' }), h('span')), prog, stage);
  const counter = root.querySelector('.count');
  const keyHandler = (ev) => current?.key?.(ev);
  document.addEventListener('keydown', keyHandler);

  const upd = () => { prog.firstChild.style.setProperty('--w', (total ? (done / total) * 100 : 100) + '%'); counter.textContent = `${Math.min(done + 1, total)}/${total}`; };

  function next() {
    if (destroyed) return;
    current?.cleanup?.();
    stage.replaceChildren();
    if (idx >= queue.length) return finish(false);
    upd();
    const item = queue[idx++];
    if (item.type === 'intro') current = isWord(item.ch) ? wordIntro(stage, item, next) : introCard(stage, item, next);
    else current = testCard(stage, item, (res) => answered(item, res), next);
  }

  function answered(item, res) {
    const { ok, rating, tms, extra, errs } = res;
    if (!item.retry) {
      ensureCards(item.ch, facets);
      grade(item.ch, item.fc, rating);
      record({ ch: item.ch, facet: item.fc, rating, ms: tms, ok, extra });
      done++; if (ok) correct++; ms += tms;
      if (item.fresh) {
        if (!S.state.introduced[item.ch]) { S.state.introduced[item.ch] = Date.now(); (S.state.daily[dayKey()] ||= { n: 0, ok: 0, ms: 0, new: 0 }).new++; }
        newlyLearned.add(item.ch);
      }
      errs?.();
      save();
    }
    if (!ok) queue.splice(Math.min(queue.length, idx + 3), 0, { ...item, retry: true, delay: 0 });
  }

  function finish(early) {
    destroyed = true;
    current?.cleanup?.();
    document.removeEventListener('keydown', keyHandler);
    stage.replaceChildren();
    const acc = done ? Math.round((correct / done) * 100) : 0;
    const dueAfter = dueCards([...new Set(queue.map((q) => q.ch))], facets, Date.now() + 86400000, 0).length;
    if (done && acc >= 60) { sfx.done(); confetti(root, Math.min(160, 40 + done * 4)); } else if (done) sfx.flip();
    stage.append(h('div', { class: 'summary' },
      h('div', { class: 'big-num' }, acc + '%'),
      h('div', { class: 'row center gap' }, h('span', { class: 'stat' }, h('b', {}, done), h('small', {}, 'Hechos')), h('span', { class: 'stat' }, h('b', {}, newlyLearned.size), h('small', {}, 'Nuevos')),
        h('span', { class: 'stat' }, h('b', {}, Math.round(ms / 1000) + 's'), h('small', {}, 'Tiempo'))),
      h('div', { class: 'grid small' }, ...[...newlyLearned].slice(0, 24).map((c) => h('a', { class: 'tile lv-learning', href: linkTo(c) }, h('span', { class: 'tile-main' }, h('span', { class: 'hz' }, c))))),
      h('div', { class: 'row center' }, iconBtn('check', 'OK', onExit, 'primary big'))));
    counter.textContent = '';
    prog.firstChild.style.setProperty('--w', '100%');
  }
  next();
  return { destroy() { destroyed = true; current?.cleanup?.(); document.removeEventListener('keydown', keyHandler); } };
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

function testCard(stage, item, report, advance) {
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
  return writeCard(stage, item, e, t0, report, advance);
}

function writeCard(stage, item, e, t0, report, advance0) {
  const SZ2 = Math.max(180, Math.min(260, innerWidth - 56, innerHeight - 380));
  const box = h('div', { class: 'writer', style: { '--sz': SZ2 + 'px' } });
  const fb = h('div', { class: 'feedback' });
  const hintBtn = iconBtn('eye', 'Pista', () => { hinted = true; writer.showOutline(); setTimeout(() => writer.hideOutline(), 1100); }, '');
  const giveBtn = iconBtn('x', 'Rendirse', () => finish(false, true), '');
  const nextBtn = iconBtn('next', 'Siguiente', () => advance(), 'primary');
  let hinted = false, finished = false, timer;
  const advance = () => { clearTimeout(timer); advance0(); };
  const writer = window.HanziWriter.create(box, e.c, {
    width: Math.max(180, Math.min(260, innerWidth - 56, innerHeight - 380)), height: Math.max(180, Math.min(260, innerWidth - 56, innerHeight - 380)), padding: 14, showOutline: false, showCharacter: false, strokeColor: cssVar('--ink'),
    outlineColor: cssVar('--outline'), drawingColor: cssVar('--ink'), highlightColor: cssVar('--accent'), drawingWidth: 14, strokeAnimationSpeed: 1.3, delayBetweenStrokes: 200, charDataLoader,
  });
  stage.append(h('div', { class: 'test write' }, h('span', { class: 'facet-tag' }, FACET_NAMES.w),
    h('div', { class: 'prompt' }, h('div', { class: 'readings' }, ...e.p.map((p) => pyEl(p, S.state.settings.tones))), h('p', { class: 'def' }, shortDef(defText(e), 60))),
    box, h('div', { class: 'row center gap' }, hintBtn, giveBtn), fb));
  const mistakesByStroke = {};
  const strokeCount = e.n;
  writer.quiz({
    showHintAfterMisses: 3, leniency: 1.15,
    onMistake: (d) => { mistakesByStroke[d.strokeNum] = (mistakesByStroke[d.strokeNum] || 0) + 1; sfx.bad(); },
    onCorrectStroke: () => sfx.stroke(),
    onComplete: (d) => finish(true, false, d.totalMistakes),
  });
  function finish(complete, gave, totalMistakes = 0) {
    if (finished) return; finished = true;
    const tms = performance.now() - t0;
    writer.cancelQuiz();
    let rating, ok;
    if (gave) { rating = Rating.Again; ok = false; writer.animateCharacter(); }
    else if (totalMistakes >= 3) { rating = Rating.Again; ok = false; }
    else if (totalMistakes > 0 || hinted) { rating = Rating.Hard; ok = true; }
    else { rating = tms / strokeCount < 1700 ? Rating.Easy : Rating.Good; ok = true; }
    if (!gave) writer.showCharacter();
    const errs = () => {
      for (const [k, n] of Object.entries(mistakesByStroke)) {
        const arr = (S.state.errs.strokes[e.c] ||= []);
        arr[+k] = (arr[+k] || 0) + n;
      }
      for (let i = 0; i < (S.state.errs.strokes[e.c]?.length || 0); i++) if (S.state.errs.strokes[e.c][i] == null) S.state.errs.strokes[e.c][i] = 0;
    };
    (ok ? sfx.ok : sfx.bad)();
    report({ ok, rating, tms, extra: totalMistakes + (hinted ? 100 : 0), errs });
    fb.append(h('div', { class: 'fb-main ' + (ok ? 'good' : 'bad') }, icon(ok ? 'check' : 'x', 26)),
      h('div', { class: 'fb-detail' }, h('a', { class: 'hz-mid', href: linkTo(e.c) }, e.c)));
    if (ok && rating !== Rating.Again) timer = setTimeout(() => advance(), 1100);
    else fb.append(nextBtn);
    hintBtn.disabled = giveBtn.disabled = true;
  }
  return {
    cleanup() { clearTimeout(timer); try { writer.cancelQuiz(); } catch {} },
    key(ev) { if ((ev.key === 'Enter' || ev.key === ' ') && finished) { ev.preventDefault(); advance(); } },
  };
}
