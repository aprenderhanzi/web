// Ejercicio de escritura (caracteres y palabras) con ayuda graduada según lo bien aprendido que esté.
import { h, icon, iconBtn, pyEl, shortDef } from '../ui.js';
import { entry, wordInfo, charDataLoader, cssVar, defText, prefetchStrokes } from '../data.js';
import { S } from '../store.js';
import { sfx, speak } from '../sound.js';
import { Rating, getCard, FACET_NAMES } from '../srs.js';
import { linkTo, ear } from '../components.js';

const LEVELS = { 1: 'Con guía', 2: 'De memoria', 3: 'Sin ayudas' };
export const writerSize = () => {
  const vh = window.visualViewport?.height || innerHeight;
  return Math.round(Math.max(170, Math.min(300, innerWidth - 36, vh - 340)));
};
const pyRow = (py) => h('span', { class: 'wpy' }, py.split(' ').map((p, k) => [k ? ' ' : '', pyEl(p, S.state.settings.tones)]));

/**
 * item: { ch, fc }. opts.dict: modo dictado (el aviso es el audio y el pinyin se muestra al final). opts.level: fuerza el nivel.
 * Niveles: 1 con contorno · 2 de memoria · 3 sin ayudas (el significado se oculta).
 */
export function writeExercise(stage, item, report, advance0, opts = {}) {
  const chars = [...item.ch];
  const isW = chars.length > 1;
  const info = isW ? wordInfo(item.ch) : null;
  const e0 = isW ? null : entry(item.ch);
  const py = isW ? info.py : (e0.p || []).join(' · ');
  const gloss = isW ? info.g : defText(e0);
  chars.forEach(prefetchStrokes);
  const card = getCard(item.ch, item.fc);
  const st = card && card.state !== 0 ? card.stability || 0 : 0;
  const level = opts.level || (st < 3 ? 1 : st < 14 ? 2 : 3);
  const t0 = performance.now();
  const sz = writerSize();

  let idx = 0, mistakes = 0, hints = 0, skipped = 0, gave = false, finished = false, timer = null, writer = null, nextStroke = 0, hs = 0, totalStrokes = 0, replays = 0;
  const perChar = chars.map(() => ({ miss: {} }));
  const strokeOf = (c) => entry(c)?.n || 0;
  chars.forEach((c) => (totalStrokes += strokeOf(c)));

  const box = h('div', { class: 'writer', style: { '--sz': sz + 'px' } });
  const slots = chars.map((c) => h('button', { class: 'slot', type: 'button', disabled: true, title: 'Ver trazos', onclick: () => replay(c) }, '·'));
  const msg = h('div', { class: 'writer-msg' });
  const hintTxt = h('div', { class: 'hint-txt mute' });
  const fb = h('div', { class: 'feedback' });
  const hintBtn = iconBtn('eye', 'Pista', () => hint(), '');
  const giveBtn = iconBtn('x', 'No sé', () => end(true), '');
  const nextBtn = iconBtn('next', 'Siguiente', () => advance(), 'primary big');
  const advance = () => { clearTimeout(timer); advance0(); };

  const meaning = level === 3
    ? h('button', { class: 'reveal', type: 'button', onclick: (ev) => { ev.currentTarget.replaceWith(h('p', { class: 'def' }, shortDef(gloss, 60))); hints++; } }, icon('eye', 18), ' Ver significado')
    : h('p', { class: 'def' }, shortDef(gloss, 60));
  const prompt = opts.dict
    ? h('div', { class: 'prompt' }, ear((slow) => speak(item.ch, { slow })), meaning)
    : h('div', { class: 'prompt' }, h('div', { class: 'row center gap' }, isW ? pyRow(py) : h('div', { class: 'readings' }, ...(e0.p || []).map((p) => pyEl(p, S.state.settings.tones))), iconBtn('volume', 'Escuchar', () => speak(item.ch), 'sq', '')), meaning);

  stage.append(h('div', { class: 'test write' },
    h('div', { class: 'row center gap tags' }, h('span', { class: 'facet-tag' }, opts.dict ? 'Dictado' : FACET_NAMES.w), h('span', { class: 'facet-tag lv' + level }, LEVELS[level])),
    prompt,
    isW ? h('div', { class: 'slots' }, ...slots) : null,
    box, msg, hintTxt,
    h('div', { class: 'row center gap' }, hintBtn, giveBtn), fb));
  if (opts.dict) setTimeout(() => !finished && speak(item.ch), 350);

  function mount(i, forReplay) {
    box.replaceChildren();
    const c = chars[i];
    writer = window.HanziWriter.create(box, c, {
      width: sz, height: sz, padding: 14, showOutline: forReplay ? true : level === 1, showCharacter: false, strokeColor: cssVar('--ink'),
      outlineColor: cssVar('--outline'), drawingColor: cssVar('--ink'), highlightColor: cssVar('--accent'), drawingWidth: 14,
      strokeAnimationSpeed: 1.3, delayBetweenStrokes: 200, charDataLoader,
      onLoadCharDataError: () => { if (!forReplay) charDone(i, true); },
    });
    return writer;
  }
  function startChar(i) {
    idx = i; nextStroke = 0; hs = 0; hintTxt.textContent = '';
    slots.forEach((s, k) => s.classList.toggle('cur', k === i));
    const c = chars[i];
    const n = strokeOf(c);
    msg.textContent = `Trazo 1/${n}`;
    mount(i).quiz({
      showHintAfterMisses: level === 1 ? 2 : 3, leniency: level === 3 ? 1.05 : 1.15, markStrokeCorrectAfterMisses: level === 1 ? 5 : false,
      onMistake: (d) => { mistakes++; perChar[i].miss[d.strokeNum] = (perChar[i].miss[d.strokeNum] || 0) + 1; sfx.bad(); box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake'); },
      onCorrectStroke: (d) => { sfx.stroke(); nextStroke = d.strokeNum + 1; msg.textContent = d.strokesRemaining ? `Trazo ${nextStroke + 1}/${n}` : ''; },
      onComplete: () => charDone(i, false),
    });
  }
  function charDone(i, noData) {
    if (finished) return;
    slots[i].textContent = chars[i];
    slots[i].classList.add('done');
    msg.textContent = '';
    if (noData) { if (i + 1 < chars.length) return startChar(i + 1); return end(false); }
    sfx.ok();
    timer = setTimeout(() => (i + 1 < chars.length ? startChar(i + 1) : end(false)), i + 1 < chars.length ? 450 : 350);
  }
  function hint() {
    if (finished) return;
    hs++; hints++;
    const c = chars[idx];
    const e = entry(c);
    if (hs === 1) {
      const cp = e?.cp || [];
      hintTxt.textContent = cp.length ? 'Componentes: ' + cp.map((x) => x + ' ' + shortDef(defText(entry(x)), 14)).join(' + ') : 'Sin componentes: fíjate en la forma general.';
      if (cp.length) return;
      hs++;
    }
    if (hs === 2) { writer.showOutline(); if (level > 1) setTimeout(() => { try { writer.hideOutline(); } catch {} }, 1300); return; }
    skipped++; mistakes++;
    try { writer.skipQuizStroke?.(); } catch {}
  }
  function replay(c) {
    if (!finished) return;
    replays++; clearTimeout(timer);
    mount(chars.indexOf(c), true).animateCharacter();
  }
  function end(giveUp) {
    if (finished) return;
    finished = true; gave = giveUp;
    clearTimeout(timer);
    try { writer.cancelQuiz(); } catch {}
    const tms = performance.now() - t0;
    const limit = Math.max(2, Math.ceil(totalStrokes * 0.35));
    let rating, ok;
    if (gave || mistakes > limit) { rating = Rating.Again; ok = false; }
    else if (mistakes > 0 || hints > 0) { rating = Rating.Hard; ok = true; }
    else { rating = tms / Math.max(1, totalStrokes) < 1700 && level > 1 ? Rating.Easy : Rating.Good; ok = true; }
    if (gave) { slots.forEach((s, k) => { s.textContent = chars[k]; s.classList.add('done'); }); mount(chars.length - 1, true).animateCharacter(); }
    else { try { writer.showCharacter(); } catch {} }
    slots.forEach((s) => (s.disabled = false));
    hintBtn.disabled = giveBtn.disabled = true;
    const errs = () => {
      perChar.forEach((pc, k) => {
        for (const [sn, n] of Object.entries(pc.miss)) {
          const arr = (S.state.errs.strokes[chars[k]] ||= []);
          arr[+sn] = (arr[+sn] || 0) + n;
        }
        const arr = S.state.errs.strokes[chars[k]];
        if (arr) for (let i = 0; i < arr.length; i++) if (arr[i] == null) arr[i] = 0;
      });
    };
    (ok ? sfx.ok : sfx.bad)();
    report({ ok, rating, tms, extra: mistakes + (hints ? 100 : 0), errs });
    const bad = perChar.flatMap((pc, k) => Object.keys(pc.miss).map((s) => (isW ? chars[k] : '') + (+s + 1)));
    fb.append(h('div', { class: 'fb-main ' + (ok ? 'good' : 'bad') }, icon(ok ? 'check' : 'x', 26)),
      h('div', { class: 'fb-detail' },
        ...chars.map((c) => h('a', { class: 'hz-mid', href: linkTo(c) }, c)),
        isW ? pyRow(py) : h('span', {}, ...(e0.p || []).map((p) => pyEl(p, S.state.settings.tones))),
        h('span', { class: 'mute' }, shortDef(gloss, 50)),
        bad.length ? h('span', { class: 'mute small' }, 'Trazos difíciles: ' + [...new Set(bad)].join(', ')) : null),
      h('div', { class: 'mute small' }, 'Toca un carácter para ver el orden de trazos.'));
    if (ok && rating !== Rating.Again) timer = setTimeout(advance, 1500);
    else fb.append(nextBtn);
  }
  startChar(0);
  return {
    cleanup() { clearTimeout(timer); try { writer.cancelQuiz(); } catch {} },
    key(ev) { if ((ev.key === 'Enter' || ev.key === ' ') && finished) { ev.preventDefault(); advance(); } },
  };
}
