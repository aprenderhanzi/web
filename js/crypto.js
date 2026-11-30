// Cifrado local opcional: PBKDF2-SHA256 (600k iteraciones) + AES-256-GCM (WebCrypto).
const enc = new TextEncoder();
const dec = new TextDecoder();
export const ITER = 600000;
const AAD = enc.encode('hanzi-local-v1');

export function b64e(buf) {
  const b = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
export function b64d(str) {
  const s = atob(str);
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return b;
}
export const randomBytes = (n) => crypto.getRandomValues(new Uint8Array(n));

export async function deriveKey(pass, salt, iter = ITER) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function encryptJSON(obj, key, salt, iter = ITER) {
  const iv = randomBytes(12);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: AAD }, key, enc.encode(JSON.stringify(obj)));
  return { enc: 1, iter, salt: b64e(salt), iv: b64e(iv), data: b64e(ct) };
}
export async function decryptJSON(rec, key) {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(rec.iv), additionalData: AAD }, key, b64d(rec.data));
  return JSON.parse(dec.decode(pt));
}
