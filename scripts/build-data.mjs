// Genera site/data/* a partir de:
//   - Make Me a Hanzi (dictionary.txt, graphics.txt)       https://github.com/skishore/makemeahanzi
//   - paquete npm "hanzi" (frecuencias, CC-CEDICT, SUBTLEX-CH)
// Uso: node scripts/build-data.mjs <dir-con-dictionary-y-graphics> <dir-hanzi-lib-data> <dir-salida>
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { numToMarks, parseSyllable } from '../js/pinyin.js';

const [SRC, HZ, OUT] = process.argv.slice(2).map((p) => path.resolve(p));
const require = createRequire(import.meta.url);
fs.mkdirSync(path.join(OUT, 'strokes'), { recursive: true });

const readJsonl = (f) => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const dictRows = readJsonl(path.join(SRC, 'dictionary.txt'));
const gfx = new Map(readJsonl(path.join(SRC, 'graphics.txt')).map((g) => [g.character, g]));

// ---------- frecuencia de caracteres ----------
const rank = new Map();
for (const line of require(path.join(HZ, 'charfreq.txt.js')).split('\n')) {
  const p = line.split('\t');
  if (p.length > 2 && !rank.has(p[1])) rank.set(p[1], +p[0]);
}

// ---------- CC-CEDICT ----------
const cedict = require(path.join(HZ, 'cedict_ts.u8.js')).split('\n').filter((l) => l && !l.startsWith('#'));
const trad2simp = new Map(); // carácter tradicional -> simplificado (solo si difieren)
const simp2trad = new Map();
const wordInfo = new Map(); // simplificado -> {t, p, g}
const cedRe = /^(\S+) (\S+) \[([^\]]*)\] \/(.*)\/$/;
function cleanGloss(defs) {
  for (const d of defs) {
    if (/^(CL:|surname|see |variant of|old variant|abbr\. for|erhua|Taiwan pr\.)/i.test(d)) continue;
    if (/^\(/.test(d) && d.length < 6) continue;
    if (/[\u3400-\u9fff|]/.test(d)) continue;
    return d.length > 48 ? d.slice(0, 46) + '…' : d;
  }
  return '';
}
for (const l of cedict) {
  const m = l.match(cedRe);
  if (!m) continue;
  const [, t, s, pin, defs] = m;
  if ([...s].length === 1 && t !== s) {
    if (!trad2simp.has(t)) trad2simp.set(t, s);
    if (!simp2trad.has(s)) simp2trad.set(s, t);
  }
  if ([...s].length >= 2 && [...s].length <= 3 && !wordInfo.has(s) && !/^[A-Za-z]/.test(s) && cleanGloss(defs.split('/'))) {
    const py = pin.split(' ').map((x) => numToMarks(x.replace(/u:/g, 'v'))).join(' ');
    wordInfo.set(s, { t, p: py, g: cleanGloss(defs.split('/')) });
  }
}

// ---------- frecuencia de palabras (SUBTLEX-CH, GBK) ----------
const wfBuf = fs.readFileSync(path.join(HZ, 'SUBTLEX-CH-WF'));
const wf = new TextDecoder('gbk').decode(wfBuf).split(/\r?\n/);
const wordCount = new Map();
for (const l of wf.slice(3)) {
  const p = l.split('\t');
  if (p.length > 1) wordCount.set(p[0], +p[1]);
}
const charWords = new Map(); // carácter simplificado -> [{w,c}]
for (const [w, c] of wordCount) {
  if (!wordInfo.has(w)) continue;
  for (const ch of new Set([...w])) {
    if (!charWords.has(ch)) charWords.set(ch, []);
    charWords.get(ch).push({ w, c });
  }
}
const words = {};
for (const [ch, arr] of charWords) {
  arr.sort((a, b) => b.c - a.c);
  const two = arr.filter((x) => [...x.w].length === 2).slice(0, 4);
  const rest = arr.filter((x) => [...x.w].length === 3).slice(0, 2);
  const pick = [...two, ...rest].slice(0, 5);
  words[ch] = pick.map((x) => {
    const wi = wordInfo.get(x.w);
    return [x.w, wi.t, wi.p, wi.g];
  });
}

// ---------- descomposición ----------
const IDC = /[⿰⿱⿲⿳⿴⿵⿶⿷⿸⿹⿺⿻]/;
const D = new Map(dictRows.map((r) => [r.character, r]));
const leaves = (ids) => [...ids].filter((c) => !IDC.test(c) && c !== '？');
const direct = (ch) => {
  const r = D.get(ch);
  if (!r || !r.decomposition || r.decomposition === '？') return [];
  return [...new Set(leaves(r.decomposition))].filter((c) => c !== ch);
};
const leafMemo = new Map();
function allLeaves(ch, depth = 0) {
  if (leafMemo.has(ch)) return leafMemo.get(ch);
  const d = direct(ch);
  let out = new Set();
  if (!d.length || depth > 3) out.add(ch);
  else for (const c of d) for (const l of allLeaves(c, depth + 1)) out.add(l);
  if (depth === 0) leafMemo.set(ch, out);
  return out;
}

// ---------- entradas ----------
const chars = [];
for (const r of dictRows) {
  if (!gfx.has(r.character)) continue;
  if ([...r.character].length !== 1) continue;
  const cp = direct(r.character);
  const e = r.etymology
    ? [r.etymology.type || '', (r.etymology.hint || '').slice(0, 140), r.etymology.phonetic || '', r.etymology.semantic || '']
    : null;
  chars.push({
    c: r.character,
    p: [...new Set((r.pinyin || []))],
    d: (r.definition || '').slice(0, 120),
    r: r.radical || '',
    i: r.decomposition && r.decomposition !== '？' ? r.decomposition : '',
    cp,
    ...(e ? { e } : {}),
    n: gfx.get(r.character).medians.length,
    f: rank.get(r.character) || 0,
  });
}
// scripts: T = solo tradicional, S = simplificado con variante tradicional, B = común
const have = new Set(chars.map((x) => x.c));
for (const x of chars) {
  if (trad2simp.has(x.c)) { x.k = 'T'; x.v = trad2simp.get(x.c); }
  else if (simp2trad.has(x.c) && have.has(simp2trad.get(x.c))) { x.k = 'S'; x.v = simp2trad.get(x.c); }
  else x.k = 'B';
  if (x.v && !have.has(x.v)) { delete x.v; }
  // traducción si el tradicional no tiene definición: heredar
}
for (const x of chars) {
  if (!x.d && x.v) { const o = chars.find((y) => y.c === x.v); if (o) x.d = o.d; }
}

// ---------- fragmentos de trazos ----------
const order = [...chars].sort((a, b) => (a.f || 1e9) - (b.f || 1e9) || a.c.codePointAt(0) - b.c.codePointAt(0));
const SHARD = 120;
const shards = [];
order.forEach((x, i) => {
  const s = Math.floor(i / SHARD);
  x.h = s;
  (shards[s] ||= {})[x.c] = { strokes: gfx.get(x.c).strokes, medians: gfx.get(x.c).medians };
});
shards.forEach((s, i) => fs.writeFileSync(path.join(OUT, 'strokes', String(i).padStart(3, '0') + '.json'), JSON.stringify(s)));

// ---------- similitud visual + estructural ----------
const N = 20, W = Math.ceil((N * N) / 32);
function raster(ch) {
  const grid = new Uint8Array(N * N);
  for (const m of gfx.get(ch).medians) {
    for (let i = 0; i + 1 < m.length; i++) {
      const [x0, y0] = m[i], [x1, y1] = m[i + 1];
      const steps = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 25));
      for (let t = 0; t <= steps; t++) {
        const x = x0 + ((x1 - x0) * t) / steps, y = y0 + ((y1 - y0) * t) / steps;
        const gx = Math.min(N - 1, Math.max(0, Math.floor((x / 1024) * N)));
        const gy = Math.min(N - 1, Math.max(0, Math.floor(((y + 124) / 1024) * N)));
        grid[gy * N + gx] = 1;
      }
    }
  }
  const dil = new Uint8Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (grid[y * N + x]) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < N && ny < N) dil[ny * N + nx] = 1;
    }
  }
  const bits = new Uint32Array(W);
  let cnt = 0;
  for (let i = 0; i < N * N; i++) if (grid[i]) { bits[i >> 5] |= 1 << (i & 31); cnt++; }
  const bitsD = new Uint32Array(W);
  for (let i = 0; i < N * N; i++) if (dil[i]) bitsD[i >> 5] |= 1 << (i & 31);
  return { bits, bitsD, cnt };
}
const pop = (v) => { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };
const cand = chars.filter((x) => x.p.length && x.n > 0);
const R = new Map(cand.map((x) => [x.c, raster(x.c)]));
const leafSets = new Map(cand.map((x) => [x.c, allLeaves(x.c)]));
const byCount = new Map();
for (const x of cand) { (byCount.get(x.n) || byCount.set(x.n, []).get(x.n)).push(x); }
for (const x of cand) {
  const a = R.get(x.c);
  const scores = [];
  for (let n = x.n - 2; n <= x.n + 2; n++) for (const y of byCount.get(n) || []) {
    if (y.c === x.c) continue;
    const b = R.get(y.c);
    let inter1 = 0, inter2 = 0;
    for (let w = 0; w < W; w++) { inter1 += pop(a.bits[w] & b.bitsD[w]); inter2 += pop(b.bits[w] & a.bitsD[w]); }
    const vis = (inter1 + inter2) / (a.cnt + b.cnt || 1);
    const A = leafSets.get(x.c), B = leafSets.get(y.c);
    let inter = 0; for (const l of A) if (B.has(l)) inter++;
    const uni = A.size + B.size - inter;
    const str = uni ? inter / uni : 0;
    const sc = 0.65 * vis + 0.35 * str + (y.f && y.f < 3500 ? 0.06 : 0);
    if (sc >= 0.62) scores.push([sc, y]);
  }
  scores.sort((p, q) => q[0] - p[0] || (p[1].f || 1e9) - (q[1].f || 1e9));
  const sm = scores.slice(0, 6).map((s) => s[1].c);
  if (sm.length) x.sm = sm;
}

// ---------- salida ----------
const finalChars = chars.map((x) => x);
fs.writeFileSync(path.join(OUT, 'dict.json'), JSON.stringify(finalChars));
fs.writeFileSync(path.join(OUT, 'words.json'), JSON.stringify(words));
console.log('chars', finalChars.length, 'ranked', finalChars.filter((x) => x.f).length, 'shards', shards.length,
  'words for', Object.keys(words).length, 'with sim', finalChars.filter((x) => x.sm).length);
