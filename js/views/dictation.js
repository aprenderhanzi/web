// Dictado: escuchar y elegir, escribir el pinyin o escribir a mano; y oraciones completas (ordenar / pinyin).
import { h, icon, iconBtn, pyEl, shortDef, shuffle } from '../ui.js';
import { D, entry, wordInfo, defText, allowed } from '../data.js';
import { S } from '../store.js';
import { sfx, speak } from '../sound.js';
import { Rating, getCard, bump } from '../srs.js';
import { numToMarks, parseSyllable } from '../pinyin.js';
import { linkTo, ear } from '../components.js';
import { writeExercise } from './write.js';
import { isPun, logSentence } from '../sentences.js';
import { writable } from '../plan.js';

const pyRow = (py) => h('span', { class: 'wpy' }, py.split(' ').map((p, k) => [k ? ' ' : '', pyEl(p, S.state.settings.tones)]));
const isW = (ch) => [...ch].length > 1;

/** Nivel de un elemento: elegir → escribir pinyin → escribir a mano (según lo estable que sea la tarjeta de escucha). */
export function levelFor(item) {
  const pref = S.state.settings.dictLevel || 'auto';
  const wr = writable(item.ch);
  if (pref !== 'auto') return pref === 'hanzi' && !wr ? 'pinyin' : pref;
  const c = getCard(item.ch, item.fc);
  const st = c && c.state !== 0 ? c.stability || 0 : 0;
  return st < 3 ? 'choose' : st < 12 || !wr ? 'pinyin' : 'hanzi';
}
const rate = (ok, tms, replays, [easy, hard]) => (!ok ? Rating.Again : replays >= 3 || tms > hard ? Rating.Hard : replays <= 1 && tms < easy ? Rating.Easy : Rating.Good);

export function dictItem(stage, item, report, advance, ctx = {}) {
  const lv = item.level || levelFor(item);
  if (lv === 'hanzi') return writeExercise(stage, item, report, advance, { dict: true });
  return lv === 'pinyin' ? dictPinyin(stage, item, report, advance) : dictChoose(stage, item, report, advance, ctx);
}

// ---------- elegir el hanzi correcto ----------
const bases = (py) => py.split(' ').map((s) => parseSyllable(s));
let wpool = null;
function distractors(item, ctx) {
  const ch = item.ch;
  if (!isW(ch)) {
    const e = entry(ch);
    const base = parseSyllable(e.p[0]).base;
    const homo = (D.bySyl.get(base) || []).filter((x) => x.c !== ch && allowed(x, S.state.settings.script));
    const pick = [];
    homo.slice(0, 14).sort(() => Math.random() - 0.5).forEach((x) => pick.length < 3 && pick.push(x.c));
    if (pick.length < 3) for (const x of shuffle(D.ranked.slice(0, 800))) { if (x.c !== ch && !pick.includes(x.c) && allowed(x, S.state.settings.script)) pick.push(x.c); if (pick.length >= 3) break; }
    return pick.slice(0, 3);
  }
  const info = wordInfo(ch);
  const mine = bases(info.py);
  wpool ||= [...D.wIndex.keys()].filter((w) => D.es.w[w]);
  const cands = new Set([...(ctx.vocab || []).filter(isW), ...shuffle(wpool).slice(0, 1500)]);
  const score = (w) => {
    const b = bases(wordInfo(w).py);
    if (b.length !== mine.length) return -1;
    return b.reduce((a, x, i) => a + (x.base === mine[i].base ? 1 : 0) + (x.tone === mine[i].tone ? 0.5 : 0), 0) + Math.random() * 0.8 + ((ctx.vocab || []).includes(w) ? 0.6 : 0);
  };
  return [...cands].filter((w) => w !== ch).map((w) => [w, score(w)]).filter((x) => x[1] >= 0).sort((a, b) => b[1] - a[1]).slice(0, 3).map((x) => x[0]);
}

function dictChoose(stage, item, report, advance, ctx) {
  const ch = item.ch, word = isW(ch);
  const info = word ? wordInfo(ch) : null, e = word ? null : entry(ch);
  const opts = shuffle([ch, ...distractors(item, ctx)]);
  const t0 = performance.now();
  let replays = 0, answered = false, timer;
  const play = (slow) => { replays++; speak(ch, { slow }); };
  const fb = h('div', { class: 'feedback' });
  const nextBtn = iconBtn('next', 'Siguiente', () => { clearTimeout(timer); advance(); }, 'primary big');
  const btns = opts.map((o, i) => h('button', { class: 'opt', type: 'button', 'data-ok': o === ch ? '1' : '0', onclick: () => choose(btns[i], o === ch) },
    h('kbd', {}, i + 1), h('span', { class: word ? 'hzw' : 'hz' }, o)));
  function choose(b, ok) {
    if (answered) return; answered = true;
    const tms = performance.now() - t0;
    const rating = rate(ok, tms, replays - 1, [4500, 11000]);
    btns.forEach((x) => x.dataset.ok === '1' && x.classList.add('ok'));
    b.classList.add(ok ? 'pulse' : 'bad');
    (ok ? sfx.ok : sfx.bad)();
    const py = word ? info.py : e.p.join(' · ');
    report({ ok, rating, tms, errs: ok ? null : () => bump(S.state.errs.chars, ch + '>' + b.textContent) });
    fb.append(h('div', { class: 'fb-main ' + (ok ? 'good' : 'bad') }, icon(ok ? 'check' : 'x', 26)),
      h('div', { class: 'fb-detail' }, h('a', { class: 'hz-mid', href: linkTo(ch) }, ch), word ? pyRow(py) : h('span', {}, ...e.p.map((p) => pyEl(p, S.state.settings.tones))), h('span', { class: 'mute' }, shortDef(word ? info.g : defText(e), 50))));
    if (ok) timer = setTimeout(advance, 1100); else fb.append(nextBtn);
  }
  stage.append(h('div', { class: 'test dict' }, h('div', { class: 'row center gap tags' }, h('span', { class: 'facet-tag' }, 'Dictado'), h('span', { class: 'facet-tag lv1' }, 'Elegir')),
    ear(play), h('div', { class: 'options hz' }, ...btns), fb));
  const auto = setTimeout(() => !answered && speak(ch), 300);
  return {
    cleanup() { clearTimeout(timer); clearTimeout(auto); },
    key(ev) {
      if (/^[1-4]$/.test(ev.key) && !answered) btns[+ev.key - 1]?.click();
      else if ((ev.key === 'Enter' || ev.key === ' ') && answered) { ev.preventDefault(); nextBtn.click(); }
    },
  };
}

// ---------- escribir el pinyin ----------
/** Trocea lo que escribe la persona en sílabas: con espacios, con números de tono o por sílabas conocidas. */
export function splitTyped(s) {
  s = s.trim().toLowerCase().replace(/u:/g, 'v').replace(/ü/g, 'v').replace(/['’]/g, ' ');
  if (!s) return [];
  if (/\s/.test(s)) return s.split(/\s+/).filter(Boolean);
  if (/[1-5]/.test(s)) return s.match(/[a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜv]+[1-5]?/g) || [];
  const out = [];
  const seg = (str) => {
    if (!str) return true;
    for (let l = Math.min(6, str.length); l >= 1; l--) {
      const part = str.slice(0, l);
      if (D.bySyl.has(parseSyllable(part).base)) { out.push(part); if (seg(str.slice(l))) return true; out.pop(); }
    }
    return false;
  };
  return seg(s) ? out : [s];
}
const marks = (tok) => (/[1-5]/.test(tok) ? numToMarks(tok) : tok.replace(/v/g, 'ü'));

/** Compara sílaba a sílaba. Devuelve [{exp, got, st:'ok'|'tone'|'base'|'miss'}]. */
export function compareSyl(expected, typed) {
  return expected.map((ex, i) => {
    const got = typed[i];
    if (got == null) return { exp: ex, got: '', st: 'miss' };
    const a = parseSyllable(ex), b = parseSyllable(got);
    if (a.base !== b.base) return { exp: ex, got, st: 'base' };
    return { exp: ex, got, st: a.tone === b.tone ? 'ok' : 'tone' };
  });
}

/** Campo de pinyin con teclas de tono, vista previa y comprobación. Reutilizado por palabras y oraciones. */
export function pinyinBox({ onSubmit, placeholder = 'nǐ hǎo  →  ni3 hao3' }) {
  const inp = h('input', { class: 'pyinput', type: 'text', inputmode: 'text', autocapitalize: 'off', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'done', placeholder, 'aria-label': 'Pinyin' });
  const prev = h('div', { class: 'pyprev' }, ' ');
  const upd = () => { const t = splitTyped(inp.value); prev.replaceChildren(...(t.length ? t.map((x) => pyEl(marks(x), S.state.settings.tones)) : [' '])); };
  inp.addEventListener('input', upd);
  inp.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); onSubmit(); } });
  const key = (t, label) => h('button', { class: 'tonekey', type: 'button', 'aria-label': 'Tono ' + t, onpointerdown: (ev) => ev.preventDefault(), onclick: () => { inp.value += t; upd(); inp.focus(); } }, label ?? t);
  const keys = h('div', { class: 'tonekeys' }, ...[1, 2, 3, 4, 5].map((n) => key(String(n), ['¯', '´', 'ˇ', '`', '·'][n - 1] + ' ' + n)), key('v', 'ü'), h('button', { class: 'tonekey', type: 'button', 'aria-label': 'Espacio', onpointerdown: (ev) => ev.preventDefault(), onclick: () => { inp.value += ' '; upd(); inp.focus(); } }, '␣'));
  return { el: h('div', { class: 'pybox' }, inp, prev, keys), input: inp, typed: () => splitTyped(inp.value), lock() { inp.disabled = true; keys.querySelectorAll('button').forEach((b) => (b.disabled = true)); } };
}

function dictPinyin(stage, item, report, advance) {
  const ch = item.ch, word = isW(ch);
  const info = word ? wordInfo(ch) : null, e = word ? null : entry(ch);
  const readings = word ? [info.py] : e.p.slice();
  const gloss = word ? info.g : defText(e);
  const t0 = performance.now();
  let replays = 0, done = false, timer;
  const fb = h('div', { class: 'feedback' });
  const nextBtn = iconBtn('next', 'Siguiente', () => { clearTimeout(timer); advance(); }, 'primary big');
  const box = pinyinBox({ onSubmit: () => check() });
  const check = () => {
    if (done) return;
    const typed = box.typed();
    if (!typed.length) { box.input.focus(); return; }
    done = true; box.lock(); checkBtn.style.display = 'none';
    const tms = performance.now() - t0;
    let best = null;
    for (const r of readings) {
      const cmp = compareSyl(r.split(' '), typed);
      const score = cmp.filter((c) => c.st === 'ok').length - (typed.length !== cmp.length ? 0.5 : 0);
      if (!best || score > best.score) best = { cmp, score, r };
    }
    const ok = best.cmp.every((c) => c.st === 'ok') && typed.length === best.cmp.length;
    const rating = rate(ok, tms, replays - 1, [9000, 25000]);
    (ok ? sfx.ok : sfx.bad)();
    report({
      ok, rating, tms,
      errs: ok ? null : () => best.cmp.forEach((c) => {
        if (c.st === 'ok') return;
        const a = parseSyllable(c.exp), b = parseSyllable(c.got || 'x');
        if (c.st === 'tone') { bump(S.state.errs.tone, a.tone + '>' + b.tone); bump(S.state.errs.kind, 'tono'); } else bump(S.state.errs.kind, a.base[0] !== b.base[0] ? 'inicial' : 'final');
      }),
    });
    const lbl = { ok: '', tone: 'tono', base: 'sílaba', miss: 'falta' };
    fb.append(h('div', { class: 'fb-main ' + (ok ? 'good' : 'bad') }, icon(ok ? 'check' : 'x', 26)),
      h('div', { class: 'fb-detail' }, h('a', { class: 'hz-mid', href: linkTo(ch) }, ch), pyRow(best.r)),
      ok ? null : h('div', { class: 'diff' }, ...best.cmp.map((c) => h('span', { class: 'dsyl ' + c.st }, c.got ? marks(c.got) : '·', c.st !== 'ok' ? h('small', {}, lbl[c.st]) : null))),
      h('span', { class: 'mute' }, shortDef(gloss, 50)));
    if (ok) timer = setTimeout(advance, 1300); else fb.append(nextBtn);
  };
  const checkBtn = iconBtn('check', 'Comprobar', check, 'primary big');
  const play = (slow) => { replays++; speak(ch, { slow }); };
  stage.append(h('div', { class: 'test dict' }, h('div', { class: 'row center gap tags' }, h('span', { class: 'facet-tag' }, 'Dictado'), h('span', { class: 'facet-tag lv2' }, 'Pinyin')),
    ear(play), h('p', { class: 'def' }, shortDef(gloss, 50)), box.el, h('div', { class: 'row center' }, checkBtn), fb));
  const auto = setTimeout(() => !done && speak(ch), 300);
  return {
    cleanup() { clearTimeout(timer); clearTimeout(auto); },
    key(ev) { if ((ev.key === 'Enter' || ev.key === ' ') && done && document.activeElement !== box.input) { ev.preventDefault(); nextBtn.click(); } },
  };
}

// ---------- oraciones ----------
const tokensPy = (s) => { let k = 0; return s.t.map((t) => (isPun(t) ? { t, py: '' } : { t, py: s.p[k++] })); };
export const sentenceLevel = () => {
  const pref = S.state.settings.dictLevel || 'auto';
  if (pref === 'choose') return 'order';
  if (pref === 'pinyin' || pref === 'hanzi') return 'pinyin';
  const l = (S.state.sentLog || []).slice(-10);
  const acc = l.length >= 5 ? l.filter((x) => x[2]).length / l.length : 0;
  return acc >= 0.85 && Math.random() < 0.5 ? 'pinyin' : 'order';
};

export function dictSentence(stage, item, report, advance, ctx = {}) {
  const s = item.s;
  const lv = item.level || sentenceLevel();
  const tp = tokensPy(s);
  const play = (slow) => { replays++; speak(s.z, { py: tp.filter((x) => x.py).map((x) => ({ py: x.py, ch: x.t })), slow }); };
  const t0 = performance.now();
  let replays = 0, done = false, timer, showTr = lv === 'order';
  const fb = h('div', { class: 'feedback' });
  const nextBtn = iconBtn('next', 'Siguiente', () => { clearTimeout(timer); advance(); }, 'primary big');
  const tr = h('p', { class: 'def sent-es' }, s.es);
  const trBox = h('div', { class: 'row center' }, tr);
  const trBtn = iconBtn('eye', 'Traducción', () => { showTr = !showTr; trBox.style.setProperty('display', showTr ? '' : 'none'); }, '');
  if (!showTr) trBox.style.setProperty('display', 'none');

  const finish = (ok, score, extra) => {
    done = true; checkBtn.style.display = 'none';
    const tms = performance.now() - t0;
    const rating = !ok ? Rating.Again : score < 1 || replays >= 4 ? Rating.Hard : replays <= 2 ? Rating.Good : Rating.Good;
    (ok ? sfx.ok : sfx.bad)();
    logSentence(s.z, ok, tms);
    report({ ok, rating, tms });
    fb.append(h('div', { class: 'fb-main ' + (ok ? 'good' : 'bad') }, icon(ok ? 'check' : 'x', 26)),
      h('div', { class: 'sent-full' }, h('div', { class: 'hz-sent' }, s.z), h('div', { class: 'ex-py' }, tp.map((x) => x.py).filter(Boolean).join(' ')), h('div', { class: 'ex-es' }, s.es)),
      extra || null,
      h('div', { class: 'row center gap' }, iconBtn('volume', 'Escuchar', () => play(false), ''), nextBtn));
    trBox.style.removeProperty('display');
    if (ok) timer = setTimeout(advance, 3200);
  };

  let body, check, key = () => {};
  if (lv === 'order') {
    const words = tp.filter((x) => x.py);
    const vocab = (ctx.vocab || []).filter((w) => !words.some((x) => x.t === w));
    const nDis = words.length >= 6 ? 3 : 2;
    const dis = shuffle(vocab).slice(0, nDis);
    const bank = shuffle([...words.map((x, i) => ({ t: x.t, py: x.py, id: 'a' + i })), ...dis.map((w, i) => ({ t: w, py: wordInfo(w).py, id: 'd' + i }))]);
    const answer = [];
    const line = h('div', { class: 'ans-line' });
    const bankEl = h('div', { class: 'bank' });
    const chip = (b, inAns) => h('button', { class: 'tchip' + (inAns ? ' in' : ''), type: 'button', disabled: done, onclick: () => { if (done) return; sfx.tap(); if (inAns) answer.splice(answer.indexOf(b), 1); else answer.push(b); draw(); } },
      h('span', { class: 'tz' }, b.t), S.state.settings.tones ? h('small', {}, b.py) : null);
    const draw = () => {
      line.replaceChildren(...(answer.length ? answer.map((b) => chip(b, true)) : [h('span', { class: 'ans-ph' }, 'Toca las palabras en orden')]));
      bankEl.replaceChildren(...bank.filter((b) => !answer.includes(b)).map((b) => chip(b, false)));
    };
    draw();
    check = () => {
      if (done || !answer.length) return;
      const ok = answer.length === words.length && answer.every((b, i) => b.t === words[i].t);
      line.classList.add(ok ? 'good' : 'bad');
      const wrong = answer.filter((b, i) => b.t !== words[i]?.t).length;
      finish(ok, ok ? 1 : 0, ok ? null : h('div', { class: 'mute small' }, `${wrong} palabra${wrong === 1 ? '' : 's'} fuera de su sitio o sobran.`));
      bankEl.replaceChildren(); line.querySelectorAll('button').forEach((b) => (b.disabled = true));
    };
    body = [line, bankEl];
  } else {
    const box = pinyinBox({ onSubmit: () => check() });
    const exp = tp.filter((x) => x.py).flatMap((x) => x.py.split(' '));
    check = () => {
      if (done) return;
      const typed = box.typed();
      if (!typed.length) { box.input.focus(); return; }
      box.lock();
      const cmp = compareSyl(exp, typed);
      const good = cmp.filter((c) => c.st === 'ok').length;
      const ok = good === exp.length && typed.length === exp.length;
      const score = good / exp.length;
      finish(ok || score >= 0.9, ok ? 1 : score, ok ? null : h('div', { class: 'diff' }, ...cmp.map((c) => h('span', { class: 'dsyl ' + c.st }, c.got ? marks(c.got) : '·', c.st !== 'ok' ? h('small', {}, c.exp) : null))));
    };
    body = [box.el];
  }
  const checkBtn = iconBtn('check', 'Comprobar', () => check(), 'primary big');
  stage.append(h('div', { class: 'test dict' }, h('div', { class: 'row center gap tags' }, h('span', { class: 'facet-tag' }, 'Dictado'), h('span', { class: 'facet-tag ' + (lv === 'order' ? 'lv1' : 'lv2') }, lv === 'order' ? 'Oración · ordenar' : 'Oración · pinyin')),
    ear(play),
    h('div', { class: 'row center' }, trBtn), trBox, ...body, h('div', { class: 'row center' }, checkBtn), fb));
  const auto = setTimeout(() => !done && speak(s.z, { py: tp.filter((x) => x.py).map((x) => ({ py: x.py, ch: x.t })) }), 350);
  return { cleanup() { clearTimeout(timer); clearTimeout(auto); }, key(ev) { if ((ev.key === 'Enter') && done) { ev.preventDefault(); nextBtn.click(); } } };
}
