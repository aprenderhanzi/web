// Selección de qué practicar: prioriza lo que más se olvida, intercala elementos y regula los nuevos.
import { S } from './store.js';
import { entry } from './data.js';
import { getCard, retr, facetsFor, isWord, isKnown, introducedToday, mastery, ALLF } from './srs.js';
import { shuffle } from './ui.js';

const DAY = 864e5;
export const SIZES = [10, 20, 40];

/** Elementos practicables: un carácter necesita ficha en el diccionario; una palabra siempre vale. */
export const valid = (ch) => (isWord(ch) ? true : !!entry(ch));
/** Se puede escribir a mano si todos sus caracteres tienen datos de trazos. */
export const writable = (ch) => [...ch].every((c) => entry(c));

/** Elementos (caracteres y palabras) de las colecciones elegidas, sin repetir y en el orden del curso. */
export function itemsOf(ids) {
  const cols = S.state.collections.filter((c) => !ids?.length || ids.includes(c.id));
  const seen = new Set(), out = [];
  for (const c of cols) for (const x of [...c.chars, ...(c.words || [])]) if (!seen.has(x)) { seen.add(x); out.push(x); }
  return out.filter(valid);
}

/** Historial reciente por tarjeta (aciertos de las últimas 6 respuestas) y precisión global reciente. */
function history(now) {
  const m = new Map();
  const log = S.state.log;
  let n = 0, ok = 0;
  for (let i = log.length - 1, seen = 0; i >= 0 && seen < 6000; i--, seen++) {
    const [ts, ch, fc, , , good] = log[i];
    if (now - ts > 60 * DAY) break;
    const k = ch + '|' + fc;
    const a = m.get(k) || [];
    if (a.length < 6) { a.push(!!good); m.set(k, a); }
    if (n < 60) { n++; ok += good ? 1 : 0; }
  }
  return { m, acc: n >= 12 ? ok / n : 0.85 };
}

/** Cuánto urge repasar una tarjeta: probabilidad de olvido, retraso, dificultad, recaídas y fallos recientes. */
function urgency(card, key, now, hist) {
  const R = retr(card, now);
  let s = 1 - R;
  const late = Math.max(0, (now - card.due) / DAY);
  s += Math.min(0.5, (late / Math.max(1, card.stability || 1)) * 0.25);
  s += ((card.difficulty || 5) / 10) * 0.25;
  s += Math.min(0.5, (card.lapses || 0) * 0.1);
  const r = hist.m.get(key);
  if (r) s += (r.filter((x) => !x).length / r.length) * 0.4;
  if (card.state === 1 || card.state === 3) s += 0.35; // en aprendizaje / reaprendizaje: primero
  return s;
}

/** Reúne los candidatos de un conjunto de elementos. */
function gather(items, facets, now, hist) {
  const g = { due: [], extra: [], newFacet: [], fresh: [] };
  const horizon = now + 10 * 60000;
  items.forEach((ch, order) => {
    const fcs = facetsFor(ch, facets).filter((f) => f !== 'ww' || writable(ch));
    if (!fcs.length) return;
    if (!isKnown(ch)) { g.fresh.push({ ch, fcs, order }); return; }
    for (const fc of fcs) {
      const card = getCard(ch, fc);
      const key = ch + '|' + fc;
      if (card && card.state !== 0) {
        const u = urgency(card, key, now, hist);
        (card.due <= horizon ? g.due : g.extra).push({ ch, fc, kind: card.due <= horizon ? 'due' : 'extra', pri: u, order });
      } else g.newFacet.push({ ch, fc, kind: 'newfacet', pri: 0.9 + (mastery(ch) || 0) * 0.2, order });
    }
  });
  g.due.sort((a, b) => b.pri - a.pri);
  g.extra.sort((a, b) => b.pri - a.pri);
  g.newFacet.sort((a, b) => b.pri - a.pri || a.order - b.order);
  g.fresh.sort((a, b) => a.order - b.order);
  return g;
}

/** Resumen para la pantalla de inicio. */
export function overview(items, facets, now = Date.now()) {
  const hist = history(now);
  const g = gather(items, facets, now, hist);
  const cap = Math.max(0, S.state.settings.newPerDay - introducedToday());
  const weak = g.extra.concat(g.due).filter((c) => c.pri > 1.0).length;
  return { due: g.due.length, fresh: g.fresh.length, newToday: Math.min(cap, g.fresh.length), newFacet: g.newFacet.length, known: items.filter(isKnown).length, weak, total: items.length, acc: hist.acc, free: g.due.length + g.extra.length };
}

/** Coloca los tests evitando repetir el mismo elemento o faceta seguidos. */
function interleave(tests) {
  const out = [], rest = tests.slice();
  while (rest.length) {
    let best = -1e9, bi = 0;
    rest.forEach((t, i) => {
      let s = t.pri;
      for (let k = 1; k <= 3 && out.length - k >= 0; k++) if (out[out.length - k].ch === t.ch) s -= 4 / k;
      const last = out.slice(-2);
      if (last.length === 2 && last.every((x) => x.fc === t.fc)) s -= 0.6;
      if ((t.minPos || 0) > out.length) s -= 10;
      s += Math.random() * 0.15;
      if (s > best) { best = s; bi = i; }
    });
    out.push(rest.splice(bi, 1)[0]);
  }
  return out;
}

const withIntros = (tests) => {
  const out = [], done = new Set();
  for (const t of tests) {
    if (t.first && !done.has(t.ch)) { done.add(t.ch); out.push({ type: 'intro', ch: t.ch }); }
    out.push({ type: 'test', ...t });
  }
  return out;
};

/**
 * Construye la cola de una sesión.
 *  mode 'smart': repasos pendientes (por urgencia) + nuevos regulados + facetas que faltan.
 *  mode 'free' : repaso libre, lo más débil primero aunque no toque; no altera el calendario salvo al fallar.
 *  opts.extraNew: aprender N elementos nuevos aunque se haya agotado el cupo diario.
 *  opts.preview : también incluye elementos sin estudiar (dictado) sin presentación previa.
 */
export function plan({ items, facets, size = 20, mode = 'smart', extraNew = 0, preview = false, nf = 0.25, now = Date.now() }) {
  const dictOnly = facets.length === 1 && facets[0] === 'l';
  const hist = history(now);
  const g = gather(items, facets, now, hist);
  let tests = [];

  if (mode === 'free') {
    const pool = g.due.concat(g.extra).sort((a, b) => b.pri - a.pri);
    tests = pool.slice(0, size).map((t) => ({ ...t, kind: 'extra' }));
    if (tests.length < size && preview) tests.push(...g.fresh.slice(0, size - tests.length).map((f) => ({ ch: f.ch, fc: f.fcs[0], kind: 'newfacet', pri: 0.5 })));
    return { queue: withIntros(interleave(tests)), stats: { due: g.due.length, fresh: 0, nf: 0 } };
  }

  const cap = Math.max(0, S.state.settings.newPerDay - introducedToday());
  const backlog = g.due.length;
  let factor = backlog > size * 2 ? 0 : backlog > size ? 0.5 : 1;
  if (hist.acc < 0.7) factor *= 0.5;
  let nNew;
  if (dictOnly) nNew = 0;
  else if (extraNew) nNew = Math.min(g.fresh.length, extraNew);
  else nNew = factor && cap ? Math.min(cap, g.fresh.length, Math.max(1, Math.round((size / 4) * factor))) : 0;
  const newItems = g.fresh.slice(0, nNew);
  if (preview && !extraNew && g.due.length + g.newFacet.length < size / 2) newItems.push(...g.fresh.slice(nNew, nNew + Math.ceil(size / 2)));
  if (dictOnly) newItems.forEach((f) => (f.fcs = f.fcs.slice(0, 1)));

  const freshTests = [];
  for (const f of newItems) {
    const first = f.fcs.includes('p') || f.fcs.includes('wp') ? f.fcs.find((x) => x === 'p' || x === 'wp') : f.fcs[0];
    const rest = f.fcs.filter((x) => x !== first).slice(0, 1); // el resto de facetas llega en próximas sesiones
    freshTests.push({ ch: f.ch, fc: first, kind: dictOnly ? 'newfacet' : 'fresh', fresh: !dictOnly, first: !dictOnly, pri: dictOnly ? 0.6 : 1.3 });
    rest.forEach((fc, k) => freshTests.push({ ch: f.ch, fc, kind: dictOnly ? 'newfacet' : 'fresh', fresh: !dictOnly, pri: 1.1, minPos: 4 + k * 3 }));
  }
  const nfMax = extraNew ? 0 : Math.ceil(size * nf);
  const nfTests = g.newFacet.slice(0, nfMax);
  const room = Math.max(0, size - freshTests.length - nfTests.length);
  const dueTests = g.due.slice(0, extraNew ? Math.min(room, 5) : Math.max(room, Math.ceil(size / 2)));
  tests = [...dueTests, ...nfTests, ...freshTests];
  return { queue: withIntros(interleave(tests)), stats: { due: dueTests.length, fresh: newItems.length, nf: nfTests.length, backlog, acc: hist.acc } };
}

export { ALLF };
