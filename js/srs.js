// Repetición espaciada FSRS (ts-fsrs) + dominio por carácter.
import { createEmptyCard, fsrs, generatorParameters, Rating, State } from '../vendor/ts-fsrs.mjs';
import { S, save } from './store.js';
import { dayKey } from './ui.js';

export { Rating, State };
export const FACETS = ['p', 'm', 'w']; // p: carácter→pinyin · m: pinyin+significado→carácter · w: escribir
export const ALLF = ['p', 'm', 'w', 'l']; // l: escucha (dictado)
export const WFACETS = ['wp', 'wm', 'ww', 'wl'];
export const FACET_NAMES = { p: 'Pinyin', m: 'Significado', w: 'Escritura', l: 'Escucha', wp: 'Pinyin', wm: 'Significado', ww: 'Escritura', wl: 'Escucha' };
export const isWord = (ch) => [...ch].length > 1;
/** Faceta concreta de un elemento: las palabras usan wp/wm/ww/wl, los caracteres p/m/w/l. */
export const toFacet = (ch, f) => (isWord(ch) ? (f.length === 2 ? f : 'w' + f) : f.length === 2 ? f[1] : f);
export const facetsFor = (ch, facets = FACETS) => [...new Set(facets.map((f) => toFacet(ch, f)))];

let engine = null, engineR = null;
const fs = () => {
  const r = S.state.settings.retention;
  if (!engine || engineR !== r) {
    engine = fsrs(generatorParameters({ request_retention: r, enable_fuzz: true, enable_short_term: true }));
    engineR = r;
  }
  return engine;
};
const ser = (c) => ({ ...c, due: +new Date(c.due), last_review: c.last_review ? +new Date(c.last_review) : null });
export const key = (ch, fc) => ch + '|' + fc;
export const getCard = (ch, fc) => S.state.cards[key(ch, fc)];

export function ensureCards(ch, facets = FACETS) {
  for (const fc of facetsFor(ch, facets)) if (!getCard(ch, fc)) S.state.cards[key(ch, fc)] = ser(createEmptyCard(new Date()));
}
export const hasCards = (ch) => facetsFor(ch, ALLF).some((fc) => getCard(ch, fc));
/** El elemento ya se ha estudiado en alguna faceta (no cuenta la escucha). */
export const isKnown = (ch) => !!S.state.introduced[ch] || facetsFor(ch).some((fc) => { const c = getCard(ch, fc); return c && c.state !== 0; });

export function grade(ch, fc, rating, now = new Date()) {
  ensureCards(ch, [fc]);
  const rec = fs().next(getCard(ch, fc), now, rating);
  S.state.cards[key(ch, fc)] = ser(rec.card);
  return S.state.cards[key(ch, fc)];
}
export function retr(card, now = Date.now()) {
  if (!card || card.state === 0 || !card.last_review) return 0;
  try { return fs().get_retrievability(card, now, false); } catch { return 0; }
}
export function level(card) {
  if (!card || card.state === 0) return 'new';
  const st = card.stability || 0;
  return st >= 21 ? 'mature' : st >= 7 ? 'young' : 'learning';
}
/** Dominio 0..1 del carácter (media de retrievability de sus facetas activas), o null si no se ha estudiado. */
export function mastery(ch, now = Date.now()) {
  const cs = facetsFor(ch, ALLF).map((f) => getCard(ch, f)).filter((c) => c && c.state !== 0);
  if (!cs.length) return null;
  return cs.reduce((a, c) => a + retr(c, now), 0) / cs.length;
}
export function charLevel(ch) {
  const cs = facetsFor(ch, ALLF).map((f) => getCard(ch, f)).filter((c) => c && c.state !== 0);
  if (!cs.length) return 'new';
  const m = Math.min(...cs.map((c) => c.stability || 0));
  return m >= 21 ? 'mature' : m >= 7 ? 'young' : 'learning';
}

export function record({ ch, facet, rating, ms, ok, extra }) {
  S.state.log.push([Date.now(), ch, facet, rating, Math.round(ms), ok ? 1 : 0, extra || 0]);
  const dk = dayKey();
  const d = (S.state.daily[dk] ||= { n: 0, ok: 0, ms: 0, new: 0 });
  d.n++; d.ok += ok ? 1 : 0; d.ms += Math.round(ms);
  save();
}
export function bump(map, k, n = 1) { map[k] = (map[k] || 0) + n; }

export function dueCards(chars, facets, now = Date.now(), horizonMin = 10) {
  const out = [];
  const lim = now + horizonMin * 60000;
  for (const ch of chars) for (const fc of facetsFor(ch, facets)) {
    const c = getCard(ch, fc);
    if (c && c.state !== 0 && c.due <= lim) out.push({ ch, fc, due: c.due });
  }
  return out.sort((a, b) => a.due - b.due);
}
export function dueCount(now = Date.now()) {
  let n = 0;
  for (const c of Object.values(S.state.cards)) if (c.state !== 0 && c.due <= now) n++;
  return n;
}
export const introducedToday = () => Object.values(S.state.introduced).filter((t) => dayKey(t) === dayKey()).length;

export function streak() {
  let n = 0;
  const d = new Date();
  if (!S.state.daily[dayKey(+d)]) d.setDate(d.getDate() - 1);
  while (S.state.daily[dayKey(+d)]?.n) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
