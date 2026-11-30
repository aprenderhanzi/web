// Utilidades de pinyin: marcas de tono <-> números, claves de búsqueda.
const MARKS = {
  a: ['ā', 'á', 'ǎ', 'à'], e: ['ē', 'é', 'ě', 'è'], i: ['ī', 'í', 'ǐ', 'ì'],
  o: ['ō', 'ó', 'ǒ', 'ò'], u: ['ū', 'ú', 'ǔ', 'ù'], 'ü': ['ǖ', 'ǘ', 'ǚ', 'ǜ'],
};
const UNMARK = {};
for (const [base, arr] of Object.entries(MARKS)) arr.forEach((m, i) => (UNMARK[m] = [base, i + 1]));

/** "qing1" -> "qīng" ; "nu:3"/"nv3" -> "nǚ" ; "ma5"/"ma" -> "ma" */
export function numToMarks(syl) {
  let s = syl.toLowerCase().replace(/u:/g, 'ü').replace(/v/g, 'ü');
  const m = s.match(/^([a-zü]+?)([1-5])?$/);
  if (!m) return syl;
  const [, body, t] = m;
  const tone = t ? +t : 5;
  if (tone === 5) return body;
  let idx = body.search(/[aeo]/);
  if (idx < 0) {
    if (/iu/.test(body)) idx = body.indexOf('iu') + 1;
    else if (/ui/.test(body)) idx = body.indexOf('ui') + 1;
    else idx = body.search(/[iuü]/);
  }
  if (/ou/.test(body) && !/[ae]/.test(body)) idx = body.indexOf('o');
  if (idx < 0) return body;
  const ch = body[idx];
  return body.slice(0, idx) + MARKS[ch][tone - 1] + body.slice(idx + 1);
}

/** "qīng" -> {base:"qing", tone:1}. ü se guarda como "v" en base. */
export function parseSyllable(syl) {
  let base = '';
  let tone = 5;
  for (const ch of syl.toLowerCase()) {
    if (UNMARK[ch]) { base += UNMARK[ch][0]; tone = UNMARK[ch][1]; }
    else if (/[1-5]/.test(ch)) tone = +ch;
    else base += ch;
  }
  base = base.replace(/ü/g, 'v').replace(/u:/g, 'v');
  return { base, tone };
}

export function toneOf(syl) { return parseSyllable(syl).tone; }
export function baseOf(syl) { return parseSyllable(syl).base; }

/** Cambia el tono de una sílaba con marcas: ("qīng", 3) -> "qǐng" */
export function withTone(syl, tone) {
  const { base } = parseSyllable(syl);
  return numToMarks(base.replace(/v/g, 'ü') + (tone === 5 ? '' : tone));
}

/** Interpreta lo que escribe el usuario: devuelve {base, tone|null} o null si no parece pinyin. */
export function parseQuery(q) {
  const s = q.trim().toLowerCase().replace(/\s+/g, '');
  if (!s || !/^[a-zü:1-5āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]+$/.test(s)) return null;
  const hasDigit = /[1-5]/.test(s);
  const hasMark = [...s].some((c) => UNMARK[c]);
  const p = parseSyllable(s);
  return { base: p.base, tone: hasDigit || hasMark ? p.tone : null };
}

export const TONE_NAMES = ['', '¯', '´', 'ˇ', '`', '·'];
