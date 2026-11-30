// Práctica de palabras (2+ caracteres): palabra → pinyin y palabra → significado.
import { h, icon, iconBtn, pyEl, shuffle, shortDef, toast } from '../ui.js';
import { D, entry, wordInfo, defText } from '../data.js';
import { S } from '../store.js';
import { parseSyllable, withTone } from '../pinyin.js';
import { linkTo } from '../components.js';
import { Rating, FACET_NAMES } from '../srs.js';
import { sfx, speak } from '../sound.js';

const THRESH = { wp: [3000, 9000], wm: [4000, 11000] };

function pool() {
  if (!D.wPool) D.wPool = [...D.wIndex.keys()].filter((w) => D.es.w[w]);
  return D.wPool;
}
function pinDistractors(info) {
  const syl = info.py.split(' ');
  const out = new Set();
  const correct = info.py;
  for (const i of shuffle(syl.map((_, k) => k))) {
    const { tone } = parseSyllable(syl[i]);
    for (const t of shuffle([1, 2, 3, 4, 5].filter((x) => x !== tone))) {
      const v = syl.slice(); v[i] = withTone(syl[i], t);
      if (v.join(' ') !== correct) out.add(v.join(' '));
      if (out.size >= 3) break;
    }
    if (out.size >= 3) break;
  }
  const n = syl.length;
  for (const w of shuffle(pool().filter((x) => [...x].length === n)).slice(0, 40)) {
    const p = D.wIndex.get(w).py;
    if (p !== correct) out.add(p);
    if (out.size >= 6) break;
  }
  return shuffle([...out]).slice(0, 3);
}
function glossDistractors(info) {
  const n = [...info.w].length;
  const ok = shortDef(info.g, 40).toLowerCase();
  const out = [];
  for (const w of shuffle(pool().filter((x) => Math.abs([...x].length - n) <= 1 && x !== info.w))) {
    const g = shortDef(D.es.w[w], 40);
    if (g.toLowerCase() === ok || out.includes(g)) continue;
    out.push(g);
    if (out.length >= 3) break;
  }
  return out;
}
const pinRow = (py) => h('span', { class: 'wpy' }, py.split(' ').map((p, k) => [k ? ' ' : '', pyEl(p, S.state.settings.tones)]));

export function wordIntro(stage, item, next) {
  const i = wordInfo(item.ch);
  const compChars = [...new Set([...i.w])].map(entry).filter(Boolean);
  stage.append(h('div', { class: 'intro' },
    h('div', { class: 'prompt hz-word' }, i.w),
    pinRow(i.py),
    h('p', { class: 'def' }, shortDef(i.g, 90) || '—', i.en ? h('span', { class: 'en-tag' }, 'EN') : null),
    ...(D.es.x?.[i.w] || []).map(([zh, py, es]) => h('div', { class: 'example' }, h('div', { class: 'ex-zh' }, zh), py ? h('div', { class: 'ex-py' }, py) : null, h('div', { class: 'ex-es' }, es))),
    h('div', { class: 'ids' }, ...compChars.map((e) => h('a', { class: 'comp', href: linkTo(e.c) }, e.c, h('small', {}, shortDef(defText(e), 14))))),
    h('div', { class: 'row center gap' },
      iconBtn('volume', 'Escuchar', () => { if (!speak(i.w)) toast('Sin voz china en este dispositivo'); }),
      iconBtn('next', 'Siguiente', next, 'primary big'))));
  return { cleanup() {}, key(ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); next(); } } };
}

export function wordTest(stage, item, report, advance) {
  const i = wordInfo(item.ch);
  const fc = item.fc;
  const t0 = performance.now();
  const isP = fc === 'wp';
  const opts = shuffle([isP ? i.py : shortDef(i.g, 40), ...(isP ? pinDistractors(i) : glossDistractors(i))]);
  const right = isP ? i.py : shortDef(i.g, 40);
  const prompt = h('div', { class: 'prompt' }, h('div', { class: 'hz-word' }, i.w), isP ? null : pinRow(i.py));
  const grid = h('div', { class: 'options ' + (isP ? 'wp' : 'col') });
  const fb = h('div', { class: 'feedback' });
  let answered = false, timer;
  const btns = opts.map((o, k) => h('button', { class: 'opt', type: 'button', 'data-ok': o === right ? '1' : '0', onclick: () => choose(btns[k], o === right) },
    h('kbd', {}, k + 1), isP ? pinRow(o) : h('span', { class: 'otext' }, o)));
  grid.append(...btns);
  function choose(b, isOk) {
    if (answered) return;
    answered = true;
    const tms = performance.now() - t0;
    const [easy, hard] = THRESH[fc];
    const rating = !isOk ? Rating.Again : tms > hard ? Rating.Hard : tms < easy ? Rating.Easy : Rating.Good;
    btns.forEach((x) => { if (x.dataset.ok === '1') x.classList.add('ok'); });
    if (!isOk) b.classList.add('bad'); else b.classList.add('pulse');
    (isOk ? sfx.ok : sfx.bad)();
    report({ ok: isOk, rating, tms });
    fb.append(h('div', { class: 'fb-main ' + (isOk ? 'good' : 'bad') }, icon(isOk ? 'check' : 'x', 26)),
      h('div', { class: 'fb-detail' }, h('span', { class: 'hz-mid' }, i.w), pinRow(i.py), h('span', { class: 'mute' }, shortDef(i.g, 50)),
        iconBtn('volume', 'Escuchar', () => speak(i.w))));
    if (isOk) timer = setTimeout(advance, 1000); else fb.append(nextBtn);
  }
  const nextBtn = iconBtn('next', 'Siguiente', () => { clearTimeout(timer); advance(); }, 'primary');
  stage.append(h('div', { class: 'test' }, h('span', { class: 'facet-tag' }, FACET_NAMES[fc]), prompt, grid, fb));
  return {
    cleanup() { clearTimeout(timer); },
    key(ev) {
      if (/^[1-4]$/.test(ev.key) && !answered) btns[+ev.key - 1]?.click();
      else if ((ev.key === 'Enter' || ev.key === ' ') && answered) { ev.preventDefault(); nextBtn.click(); }
    },
  };
}
