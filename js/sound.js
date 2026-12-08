// Sonidos sintetizados con WebAudio (sin archivos) + voz del dispositivo (speechSynthesis). Todo local.
import { S } from './store.js';
import { entry, wordInfo } from './data.js';
import { parseSyllable } from './pinyin.js';
import { toast } from './ui.js';

let ctx = null;
const enabled = () => S.state?.settings.sound !== false;
function ac() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    try { ctx = new C(); } catch { return null; }
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}
function note(freq, t0, dur, { type = 'sine', vol = 0.16, to = null, attack = 0.008 } = {}) {
  const c = ac(); if (!c) return;
  const t = c.currentTime + t0;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t); o.stop(t + dur + 0.03);
}
const buzz = (ms) => { if (enabled()) try { navigator.vibrate?.(ms); } catch {} };

const N = { C5: 523.25, E5: 659.25, G5: 783.99, C6: 1046.5, A4: 440, D5: 587.33, F5: 698.46 };
const play = (fn) => { if (enabled()) fn(); };

export const sfx = {
  tap: () => play(() => note(880, 0, 0.05, { type: 'triangle', vol: 0.05 })),
  pop: () => play(() => { note(520, 0, 0.09, { type: 'sine', vol: 0.12, to: 880 }); buzz(8); }),
  remove: () => play(() => note(520, 0, 0.1, { type: 'sine', vol: 0.1, to: 280 })),
  stroke: () => play(() => note(660, 0, 0.07, { type: 'triangle', vol: 0.09, to: 990 })),
  ok: () => play(() => { note(N.C5, 0, 0.14, { vol: 0.14 }); note(N.E5, 0.08, 0.14, { vol: 0.14 }); note(N.G5, 0.16, 0.26, { vol: 0.15 }); buzz(15); }),
  bad: () => play(() => { note(200, 0, 0.22, { type: 'sawtooth', vol: 0.08, to: 130 }); buzz([40, 40, 40]); }),
  done: () => play(() => { [N.C5, N.E5, N.G5, N.C6].forEach((f, i) => note(f, i * 0.11, 0.3, { vol: 0.14 })); note(N.G5, 0.5, 0.5, { vol: 0.1 }); note(N.C6, 0.5, 0.5, { vol: 0.1 }); buzz([30, 30, 60]); }),
  flip: () => play(() => note(420, 0, 0.06, { type: 'triangle', vol: 0.06, to: 600 })),
};

// ---------- voz: grabaciones humanas locales (sílabas) + síntesis del sistema como reserva ----------
let clipIdx = null, clipsP = null, active = [];
const buffers = new Map();
const loadIdx = () => (clipsP ||= fetch('audio/index.json').then((r) => r.json()).then((a) => { clipIdx = new Set(a); }));
const clipName = (b, t) => (t === 1 ? b : b + t);
const toneOfPy = (py) => (py ? parseSyllable(py).tone : 0);

/** Sílabas de un texto: [{b, t, ch}] con pinyin del diccionario. null si no se puede. */
function syllablesOf(text) {
  const chars = [...text];
  let py;
  if (chars.length === 1) { const e = entry(text); py = e && e.p[0] ? [e.p[0]] : null; }
  else py = wordInfo(text).py.split(/\s+/);
  if (!py || !py.length || py.some((x) => !/^[a-zA-ZüÜāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]+$/.test(x))) return null;
  const aligned = chars.length === py.length;
  return py.map((x, i) => { const { base, tone } = parseSyllable(x); return { b: base, t: tone, ch: aligned ? chars[i] : '' }; });
}

/** Cambios de tono habituales: 3+3 → 2+3, 不 + 4º → bu2, 一 según el tono siguiente. */
function sandhi(sy) {
  const orig = sy.map((x) => x.t);
  for (let i = 0; i < sy.length - 1; i++) {
    const nx = orig[i + 1];
    if (sy[i].ch === '不' && sy[i].b === 'bu' && nx === 4) sy[i].t = 2;
    else if (sy[i].ch === '一' && sy[i].b === 'yi' && orig[i] === 1) sy[i].t = nx === 4 ? 2 : (nx >= 1 && nx <= 3 ? 4 : 1);
  }
  for (let i = sy.length - 2; i >= 0; i--) if (orig[i] === 3 && orig[i + 1] === 3 && sy[i].t === 3) sy[i].t = 2;
  return sy;
}

/** Elige el clip de cada sílaba. Neutros sin grabación: usa el tono del carácter, más suave. Devuelve null si falta alguno que no sea neutro. */
function pickClips(sy) {
  const out = [];
  for (const x of sy) {
    const n = clipName(x.b, x.t);
    if (clipIdx.has(n)) { out.push({ n, gain: 1 }); continue; }
    if (x.t !== 5) return null;
    const cit = x.ch ? toneOfPy((entry(x.ch)?.p || [])[0]) : 0;
    const alt = [cit, 4, 1, 2, 3].filter((t) => t && t !== 5).map((t) => clipName(x.b, t)).find((m) => clipIdx.has(m));
    if (!alt) return null;
    out.push({ n: alt, gain: 0.75, short: true });
  }
  return out;
}

let actx = null;
/** Se crea/reanuda dentro del gesto del usuario (antes de cualquier await), requisito de iOS y Chrome. */
function unlockAudio() {
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return;
  actx ||= new C();
  if (actx.state === 'suspended') actx.resume().catch(() => {});
}
async function bufferOf(voice, name) {
  const k = voice + '/' + name;
  if (!buffers.has(k)) {
    buffers.set(k, fetch(`audio/${voice}/${name}.mp3`).then((r) => { if (!r.ok) throw new Error('clip'); return r.arrayBuffer(); })
      .then((ab) => new Promise((ok, no) => actx.decodeAudioData(ab, ok, no))));
  }
  return buffers.get(k);
}
function stopAll() {
  for (const n of active) { try { n.stop(); } catch {} }
  active = [];
  window.speechSynthesis?.cancel();
}
async function playClips(voice, clips, rate = 1) {
  const bufs = await Promise.all(clips.map((c) => bufferOf(voice, c.n)));
  stopAll();
  let t = actx.currentTime + 0.03;
  const multi = bufs.length > 1;
  bufs.forEach((b, i) => {
    const src = actx.createBufferSource();
    src.buffer = b;
    const g = actx.createGain();
    g.gain.value = clips[i].gain;
    src.connect(g); g.connect(actx.destination);
    const pr = (clips[i].short ? 1.12 : 1) * rate;
    if (pr !== 1) src.playbackRate.value = pr;
    src.start(t);
    active.push(src);
    t += Math.max(0.12, b.duration / pr - (multi ? 0.1 : 0)) + (clips[i].gap || 0);
  });
}

// ---------- síntesis del sistema (reserva) ----------
const GOOD = /natural|neural|online|premium|enhanced|siri|xiaoxiao|yunxi|yunjian|tingting|ting-ting|meijia|mei-jia|google|huihui|lili|sinji/i;
function bestVoice() {
  const vs = (window.speechSynthesis?.getVoices() || []).filter((v) => /^zh/i.test(v.lang));
  if (!vs.length) return null;
  const score = (v) => (GOOD.test(v.name) ? 4 : 0) + (/^zh[-_]CN/i.test(v.lang) ? 2 : 0) + (v.localService ? 0 : 1);
  return vs.slice().sort((a, b) => score(b) - score(a))[0];
}
function tts(text, rate = 0.85) {
  const ss = window.speechSynthesis;
  if (!ss) return false;
  const v = bestVoice();
  if (ss.getVoices().length && !v) return false;
  ss.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = v ? v.lang : 'zh-CN'; if (v) u.voice = v;
  u.rate = rate;
  ss.speak(u);
  return true;
}

/** Sílabas a partir de pinyin explícito: [{py, ch}] (ch = carácter si el token es de 1 sílaba). Los espacios dentro de py separan sílabas. */
function syllablesFromPy(items) {
  const out = [];
  items.forEach((it, k) => {
    const parts = it.py.split(/[\s']+/).filter(Boolean);
    parts.forEach((p, i) => {
      if (!/^[a-zA-ZüÜāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]+$/.test(p)) return;
      const { base, tone } = parseSyllable(p);
      const ch = parts.length === 1 && [...it.ch || ''].length === 1 ? it.ch : '';
      out.push({ b: base, t: tone, ch, gap: i === parts.length - 1 && k < items.length - 1 ? 0.06 : 0 });
    });
  });
  return out.length ? out : null;
}

/** Pronuncia un carácter, una palabra o una oración. Voz humana grabada si hay clips para todas las sílabas; si no, la voz del dispositivo.
 *  opts: { py: [{py, ch}] pinyin explícito (oraciones), slow: más despacio }. */
export function speak(text, opts = {}) {
  const voice = S.state?.settings?.voice || 'f';
  const rate = opts.slow ? 0.72 : 1;
  const fallback = () => { if (!tts(text, opts.slow ? 0.6 : 0.85)) toast('Sin voz china en este dispositivo'); };
  if (voice === 't') { fallback(); return true; }
  unlockAudio();
  (async () => {
    try {
      await loadIdx();
      const sy = opts.py ? syllablesFromPy(opts.py) : syllablesOf(text);
      const clips = sy && pickClips(opts.py ? sy : sandhi(sy));
      if (!clips) { return fallback(); }
      sy.forEach((x, i) => { if (clips[i] && x.gap) clips[i].gap = x.gap; });
      await playClips(voice, clips, rate);
    } catch (e) { console.warn('voz:', e?.message || e); fallback(); }
  })();
  return true;
}
if (window.speechSynthesis) window.speechSynthesis.getVoices();
