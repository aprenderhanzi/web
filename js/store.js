// Estado de la app en IndexedDB (local). Opcionalmente cifrado con contraseña.
import { deriveKey, encryptJSON, decryptJSON, randomBytes, b64d, ITER } from './crypto.js';

const DB = 'hanzi-local', KV = 'kv', KEY = 'state';
const LOG_MAX = 30000;

export const defaults = () => ({
  v: 1,
  settings: { script: 'both', tones: true, theme: 'auto', newPerDay: 8, retention: 0.9, facets: ['p', 'm', 'w'], sound: true, strokeNums: true, voice: 'f', sessionSize: 20, practiceSel: [], dictLevel: 'auto', dictKind: 'mix' },
  collections: [],
  cards: {},
  log: [],
  errs: { tone: {}, kind: {}, chars: {}, strokes: {} },
  daily: {},
  introduced: {},
  sentLog: [],
  active: null,
});

export const S = { state: null, key: null, salt: null, iter: ITER, raw: null };

function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(KV);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function dbGet() {
  const db = await idb();
  return new Promise((res, rej) => {
    const q = db.transaction(KV).objectStore(KV).get(KEY);
    q.onsuccess = () => res(q.result);
    q.onerror = () => rej(q.error);
  });
}
async function dbPut(v) {
  const db = await idb();
  return new Promise((res, rej) => {
    const tx = db.transaction(KV, 'readwrite');
    tx.objectStore(KV).put(v, KEY);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}
export async function dbWipe() {
  const db = await idb();
  return new Promise((res) => {
    const tx = db.transaction(KV, 'readwrite');
    tx.objectStore(KV).clear();
    tx.oncomplete = res;
  });
}

function migrate(s) {
  const d = defaults();
  const o = { ...d, ...s, settings: { ...d.settings, ...(s.settings || {}) }, errs: { ...d.errs, ...(s.errs || {}) } };
  o.collections = o.collections.map((c) => ({ words: [], ...c }));
  return o;
}

export const isEncrypted = () => !!S.key;

export async function init() {
  try { navigator.storage?.persist?.(); } catch {}
  const raw = await dbGet();
  if (!raw) { S.state = defaults(); return { locked: false }; }
  if (raw.enc) { S.raw = raw; return { locked: true }; }
  S.state = migrate(raw);
  return { locked: false };
}
export async function unlock(pass) {
  try {
    const salt = b64d(S.raw.salt);
    const key = await deriveKey(pass, salt, S.raw.iter);
    S.state = migrate(await decryptJSON(S.raw, key));
    S.key = key; S.salt = salt; S.iter = S.raw.iter; S.raw = null;
    return true;
  } catch { return false; }
}

let timer = null;
export function save() {
  clearTimeout(timer);
  timer = setTimeout(persist, 400);
}
export async function persist() {
  clearTimeout(timer);
  if (!S.state) return;
  trim();
  const rec = S.key ? await encryptJSON(S.state, S.key, S.salt, S.iter) : S.state;
  await dbPut(rec);
}
function trim() { if (S.state.log.length > LOG_MAX) S.state.log.splice(0, S.state.log.length - LOG_MAX); }
addEventListener('pagehide', () => persist());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') persist(); });

export async function setPassphrase(pass) {
  if (!pass) { S.key = null; S.salt = null; }
  else { S.salt = randomBytes(16); S.iter = ITER; S.key = await deriveKey(pass, S.salt, ITER); }
  await persist();
}

// --- exportar / importar ---
export async function exportBlob(pass) {
  let rec = S.state;
  if (pass) {
    const salt = randomBytes(16);
    rec = await encryptJSON(S.state, await deriveKey(pass, salt, ITER), salt, ITER);
  }
  return new Blob([JSON.stringify({ app: 'hanzi-local', ...rec })], { type: 'application/json' });
}
export async function parseImport(text, passFn) {
  const o = JSON.parse(text);
  if (o.app !== 'hanzi-local') throw new Error('formato');
  delete o.app;
  if (o.enc) {
    const pass = await passFn();
    if (!pass) return null;
    const key = await deriveKey(pass, b64d(o.salt), o.iter);
    return migrate(await decryptJSON(o, key));
  }
  return migrate(o);
}
export async function replaceState(s) { S.state = s; await persist(); }

// --- ayudantes de colecciones ---
export const uid = () => Math.random().toString(36).slice(2, 9);
export function getCollection(id) { return S.state.collections.find((c) => c.id === id); }
export function createCollection(name) {
  const c = { id: uid(), name: name || '…', chars: [], words: [], created: Date.now() };
  S.state.collections.push(c);
  S.state.active = c.id;
  save();
  return c;
}
export function activeCollection({ create = false } = {}) {
  let c = getCollection(S.state.active);
  if (!c && S.state.collections.length) { c = S.state.collections[0]; S.state.active = c.id; }
  if (!c && create) c = createCollection('Mi colección');
  return c;
}
/** Colección del curso (data/ugr.json). Crea o devuelve la existente por nombre. */
export function addCourseCollection(u) {
  let c = S.state.collections.find((x) => x.name === u.name);
  if (c) return c;
  const prev = S.state.active;
  c = createCollection(u.name);
  if (prev && getCollection(prev)) S.state.active = prev;
  c.chars = u.chars.slice(); c.words = u.words.slice();
  save();
  return c;
}
export function toggleWordInCollection(c, w) {
  c.words ||= [];
  const i = c.words.indexOf(w);
  if (i >= 0) c.words.splice(i, 1); else c.words.push(w);
  save();
  return i < 0;
}
export function toggleInCollection(c, ch) {
  const i = c.chars.indexOf(ch);
  if (i >= 0) c.chars.splice(i, 1); else c.chars.push(ch);
  save();
  return i < 0;
}
