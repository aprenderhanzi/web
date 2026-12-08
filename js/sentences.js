// Banco de oraciones para el dictado: solo se usan las que se pueden formar con el vocabulario elegido.
import { S } from './store.js';
import { shuffle } from './ui.js';

let P = null;
export const loadSentences = () => (P ||= fetch('data/sentences.json').then((r) => r.json()).catch(() => []));
const PUN = /^[，。？！、；：]$/;
export const isPun = (t) => PUN.test(t);

/** Vocabulario: caracteres sueltos y palabras. Una palabra del banco vale si está en el vocabulario o si se conocen todos sus caracteres. */
export function vocabSet(items) {
  const v = new Set(items);
  for (const w of items) for (const c of w) v.add(c);
  return { words: new Set(items), chars: new Set([...items].flatMap((w) => [...w])) };
}
const tokenOk = (t, v) => isPun(t) || v.words.has(t) || [...t].every((c) => v.chars.has(c));
export const eligible = (all, v) => all.filter((s) => s.t.every((t) => tokenOk(t, v)));

/** Elige n oraciones: prefiere las menos vistas, las que fallaste y las que contienen palabras débiles. */
export function pickSentences(list, n, weakOf = () => 0) {
  const seen = new Map();
  for (const [, zh, ok] of S.state.sentLog || []) { const a = seen.get(zh) || { n: 0, bad: 0 }; a.n++; a.bad += ok ? 0 : 1; seen.set(zh, a); }
  const scored = list.map((s) => {
    const a = seen.get(s.z);
    const words = s.t.filter((t) => !isPun(t));
    const weak = words.reduce((x, t) => x + weakOf(t), 0) / Math.max(1, words.length);
    return { s, v: (a ? 1 / (1 + a.n) + a.bad * 0.4 : 1.2) + weak * 0.6 + Math.random() * 0.6 };
  });
  return scored.sort((a, b) => b.v - a.v).slice(0, n).map((x) => x.s);
}

export function logSentence(zh, ok, ms) {
  const l = (S.state.sentLog ||= []);
  l.push([Date.now(), zh, ok ? 1 : 0, Math.round(ms)]);
  if (l.length > 600) l.splice(0, l.length - 600);
}
export function sentenceStats() {
  const l = S.state.sentLog || [];
  const r = l.slice(-30);
  return { n: l.length, acc: r.length ? r.filter((x) => x[2]).length / r.length : null };
}
export { shuffle };
