// Carga y consulta del diccionario (todo local, autoalojado).
import { parseSyllable, parseQuery } from './pinyin.js';

export const D = { list: [], by: new Map(), bySyl: new Map(), parents: new Map(), words: null, es: { d: {}, h: {}, w: {} }, ready: false };

/** Quita tildes y pasa a minúsculas (búsqueda sin acentos). */
export const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export async function loadData() {
  const [res, es, ugr] = await Promise.all([
    fetch('data/dict.json'),
    fetch('data/es.json').then((r) => r.json()).catch(() => null),
    fetch('data/ugr.json').then((r) => r.json()).catch(() => null),
  ]);
  D.list = await res.json();
  if (es) D.es = es;
  D.ugr = ugr;
  if (ugr) {
    Object.assign(D.es.w, ugr.g); // glosas del libro del curso (prioridad)
    const byC = new Map(D.list.map((e) => [e.c, e]));
    for (const [c, o] of Object.entries(ugr.c || {})) { const e = byC.get(c); if (!e) continue; if (o.p) e.p = o.p; if (o.g) D.es.d[c] = o.g; }
  }
  for (const e of D.list) {
    D.by.set(e.c, e);
    for (const p of e.p) {
      const { base } = parseSyllable(p);
      if (!D.bySyl.has(base)) D.bySyl.set(base, []);
      D.bySyl.get(base).push(e);
    }
    for (const c of e.cp) {
      if (!D.parents.has(c)) D.parents.set(c, []);
      D.parents.get(c).push(e);
    }
  }
  const byRank = (a, b) => (a.f || 1e9) - (b.f || 1e9) || a.c.codePointAt(0) - b.c.codePointAt(0);
  for (const arr of D.bySyl.values()) arr.sort(byRank);
  for (const arr of D.parents.values()) arr.sort(byRank);
  D.byRank = byRank;
  D.ranked = D.list.filter((e) => e.f && e.p.length).sort(byRank);
  D.esFold = new Map(Object.entries(D.es.d).map(([c, t]) => [c, fold(t)]));
  D.ready = true;
}
let wordsP = null, lexP = null, lex2P = null, wIdx = null;
D.lexLoaded = false; D.lex2Loaded = false;
const baseWords = () => {
  if (!wordsP) {
    wordsP = fetch('data/words.json').then((r) => r.json()).then((w) => {
      D.words = w;
      D.wIndex = new Map();
      for (const list of Object.values(w)) for (const [s, t, py, g] of list) if (!D.wIndex.has(s)) D.wIndex.set(s, { w: s, t, py, g });
      for (const [s, py] of Object.entries(D.ugr?.p || {})) if (!D.wIndex.has(s)) D.wIndex.set(s, { w: s, t: s, py, g: '', lv: 0 });
      return w;
    });
  }
  return wordsP;
};
function addLex(rows, base) {
  for (let i = 0; i < rows.length; i++) {
    const [s, t, py, g, lv] = rows[i];
    const k = D.wIndex.get(s);
    if (k) { k.lv = lv; k.rank = base + i; }
    else D.wIndex.set(s, { w: s, t: t || s, py, g, lv, rank: base + i });
  }
  wIdx = null;
}
/** Diccionario principal: HSK 1-9 + palabras frecuentes (~40 000, ~1,4 MB comprimido). */
export function loadLex() {
  if (!lexP) lexP = baseWords().then(() => fetch('data/lex.json')).then((r) => r.json()).then((rows) => { addLex(rows, 0); D.lexLoaded = true; });
  return lexP;
}
/** Cola larga de CC-CEDICT (~64 000 palabras raras); solo se descarga si hace falta. */
export function loadLex2() {
  if (!lex2P) lex2P = loadLex().then(() => fetch('data/lex2.json')).then((r) => r.json()).then((rows) => { addLex(rows, 1e6); D.lex2Loaded = true; });
  return lex2P;
}
/** Carga datos de palabras. need: palabras concretas que se van a mostrar (descarga el diccionario si no están en el básico). */
export async function loadWords(need) {
  const w = await baseWords();
  if (need?.length && need.some((x) => !D.wIndex.has(x))) {
    await loadLex();
    if (need.some((x) => !D.wIndex.has(x))) await loadLex2();
  }
  return w;
}
/** Datos de una palabra (requiere loadWords). Si no está en el diccionario, se compone el pinyin carácter a carácter. */
export function wordInfo(w) {
  const k = D.wIndex?.get(w);
  const es = D.es.w[w];
  if (k) return { w, t: k.t, py: k.py, g: es || k.g, en: !es, known: true, lv: k.lv || 0 };
  const py = [...w].map((c) => primaryPinyin(D.by.get(c)) || c).join(' ');
  return { w, t: w, py, g: es || '', en: false, known: false, lv: 0 };
}
function buildWIdx() {
  wIdx = [];
  for (const k of D.wIndex.values()) {
    const sy = k.py.split(/\s+/).map(parseSyllable);
    const rank = k.rank ?? 5e5 + [...k.w].reduce((a, c) => a + (D.by.get(c)?.f || 9999), 0) / k.w.length;
    wIdx.push({ w: k.w, t: k.t, k0: sy.map((x) => x.base).join(''), k1: sy.map((x) => x.base + x.tone).join(''),
      gf: fold((D.es.w[k.w] || '') + ' ' + (k.g || '')), es: !!D.es.w[k.w], rank, lv: k.lv || 0 });
  }
  wIdx.sort((a, b) => a.rank - b.rank);
}
const strip = (s) => s.replace(/[^a-z0-9ü]/g, '');
/** Busca palabras por hanzi, pinyin (con o sin tonos), significado (español/inglés) o nivel ("hsk3"). Requiere loadLex. */
export function searchWords(q, limit = 60) {
  q = q.trim();
  if (!q || !D.wIndex) return [];
  if (!wIdx) buildWIdx();
  const hk = q.match(/^hsk\s*([1-9])$/i);
  if (hk) return wIdx.filter((x) => x.lv === +hk[1]).slice(0, Math.max(limit, 150)).map((x) => x.w);
  const sc = [];
  if (hasHan(q)) {
    const han = [...q].filter((c) => /\p{Script=Han}/u.test(c)).join('');
    for (const x of wIdx) {
      const i = x.w.indexOf(han), j = x.t.indexOf(han);
      const p = i === 0 || j === 0 ? (x.w === han || x.t === han ? 0 : 1) : (i > 0 || j > 0 ? 2 : -1);
      if (p >= 0) sc.push([p, x.rank, x.w.length, x.w]);
    }
  } else {
    const pq = parseQuery(q);
    if (pq) {
      const toks = q.trim().toLowerCase().split(/\s+/).map(parseSyllable);
      const hasTone = /[1-5āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/i.test(q);
      const key = hasTone ? toks.map((x) => x.base + x.tone).join('') : strip(pq.base);
      for (const x of wIdx) {
        const hh = hasTone ? x.k1 : x.k0;
        const p = hh === key ? 0 : hh.startsWith(key) ? 1 : hh.includes(key) ? 3 : -1;
        if (p >= 0) sc.push([p, x.rank, x.w.length, x.w]);
      }
    }
    const ql = fold(q);
    if (ql.length > 1 && /^[\p{L}][\p{L}\s'-]*$/u.test(q)) {
      const re = new RegExp('(^|[\\s;,(/])' + ql.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
      const have = new Set(sc.map((x) => x[3]));
      for (const x of wIdx) if (!have.has(x.w) && re.test(x.gf)) sc.push([x.es ? 2 : 4, x.rank, x.w.length, x.w]);
    }
  }
  // dentro de cada grupo: más frecuentes primero (el diccionario ya viene ordenado por HSK/frecuencia)
  sc.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  return sc.slice(0, limit).map((x) => x[3]);
}
export function topWords(limit = 60) {
  if (!D.wIndex) return [];
  if (!wIdx) buildWIdx();
  return wIdx.slice(0, limit).map((x) => x.w);
}
export const hasWordRun = (s) => /\p{Script=Han}{2,}/u.test(s);
export const wordRuns = (s) => (s.match(/\p{Script=Han}{2,}/gu) || []).slice(0, 4);

export const entry = (ch) => D.by.get(ch);
/** Significado en español; si falta, el inglés original (marcado con en=true). */
export function defOf(e) {
  if (!e) return { t: '', en: false };
  const t = D.es.d[e.c];
  return t ? { t, en: false } : { t: e.d || '', en: !!e.d };
}
export const defText = (e) => defOf(e).t;
export const hintOf = (e) => (e && e.e && (D.es.h[e.c] || (D.es.d[e.c] ? '' : e.e[1]))) || '';
/** Glosa en español de una palabra (clave: simplificado). Sin traducción → null (no se muestra). */
export const wordGloss = (simp) => D.es.w[simp] || null;
export const primaryPinyin = (e) => (e && e.p[0]) || '';
export const hasHan = (s) => /\p{Script=Han}/u.test(s);
export const hanOf = (s) => [...new Set([...s].filter((c) => /\p{Script=Han}/u.test(c)))];

/** ¿Se muestra este carácter con el ajuste de escritura? k: T=solo tradicional, S=simplificado con variante, B=común */
export function allowed(e, script) {
  if (script === 's') return e.k !== 'T';
  if (script === 't') return e.k !== 'S';
  return true;
}
/** Clave (simplificado) para buscar palabras de un carácter. */
export const wordKey = (e) => (e.k === 'T' && e.v ? e.v : e.c);

export function search(q, script = 'both', limit = 150) {
  q = q.trim();
  if (!q) return [];
  if (hasHan(q)) return hanOf(q).map(entry).filter(Boolean);
  const out = [];
  const seen = new Set();
  const push = (e) => { if (!seen.has(e.c) && allowed(e, script)) { seen.add(e.c); out.push(e); } };
  const pq = parseQuery(q);
  if (pq) {
    const exact = (D.bySyl.get(pq.base) || []).filter((e) => pq.tone == null || e.p.some((p) => { const s = parseSyllable(p); return s.base === pq.base && s.tone === pq.tone; }));
    exact.forEach(push);
    if (pq.tone == null && out.length < limit) {
      const pre = [];
      for (const [b, arr] of D.bySyl) if (b !== pq.base && b.startsWith(pq.base)) pre.push(...arr);
      pre.sort(D.byRank).forEach(push);
    }
  }
  if (out.length < 12 && /^[\p{L}][\p{L}\s'-]*$/u.test(q) && q.length > 1) {
    const ql = fold(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp('(^|[\\s;,(/])' + ql);
    const hit = [];
    for (const e of D.list) {
      if (!e.p.length) continue;
      const t = D.esFold.get(e.c);
      if (t && re.test(t)) hit.push(e);
    }
    hit.sort(D.byRank).forEach(push);
  }
  return out.slice(0, limit);
}

export const rankTier = (f) => (!f ? 0 : f <= 500 ? 1 : f <= 1000 ? 2 : f <= 2000 ? 3 : f <= 3500 ? 4 : 5);

export function similar(e, script = 'both') {
  return (e.sm || []).map(entry).filter((x) => x && x.p.length && allowed(x, script));
}

// ---- trazos (fragmentos perezosos) ----
const shards = new Map();
function shard(i) {
  if (!shards.has(i)) shards.set(i, fetch(`data/strokes/${String(i).padStart(3, '0')}.json`).then((r) => r.json()));
  return shards.get(i);
}
export function charDataLoader(ch, ok, fail) {
  const e = D.by.get(ch);
  if (!e) return fail();
  shard(e.h).then((s) => (s[ch] ? ok(s[ch]) : fail())).catch(fail);
}
export const prefetchStrokes = (ch) => { const e = D.by.get(ch); if (e) shard(e.h).catch(() => {}); };

export function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}
