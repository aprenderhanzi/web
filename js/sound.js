// Sonidos sintetizados con WebAudio (sin archivos) + voz del dispositivo (speechSynthesis). Todo local.
import { S } from './store.js';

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

/** Lee texto en chino con la voz del dispositivo. Devuelve false si no hay voz china. */
export function speak(text) {
  const ss = window.speechSynthesis;
  if (!ss) return false;
  const voices = ss.getVoices();
  const v = voices.find((x) => /^zh[-_]CN/i.test(x.lang)) || voices.find((x) => /^zh/i.test(x.lang));
  if (voices.length && !v) return false;
  ss.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = v ? v.lang : 'zh-CN'; if (v) u.voice = v;
  u.rate = 0.8;
  ss.speak(u);
  return true;
}
if (window.speechSynthesis) window.speechSynthesis.getVoices();
