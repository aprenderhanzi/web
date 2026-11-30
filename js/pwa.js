// PWA: instalación, actualizaciones y almacenamiento persistente. Todo local, sin terceros.
import { h, icon } from './ui.js';

let deferred = null, reg = null;
const listeners = new Set();
const notify = () => listeners.forEach((f) => { try { f(); } catch {} });

export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: minimal-ui)').matches || navigator.standalone === true;
export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const canInstall = () => !!deferred && !isStandalone();
export const onChange = (f) => { listeners.add(f); return () => listeners.delete(f); };

export async function install() {
  if (!deferred) return false;
  deferred.prompt();
  const r = await deferred.userChoice.catch(() => ({ outcome: 'dismissed' }));
  if (r.outcome === 'accepted') deferred = null;
  notify();
  return r.outcome === 'accepted';
}

export async function storageState() {
  if (!navigator.storage?.persisted) return null;
  return { persisted: await navigator.storage.persisted(), persist: () => navigator.storage.persist().then(notify) };
}

function updateBar(worker) {
  if (document.querySelector('.update-bar')) return;
  const bar = h('div', { class: 'update-bar', role: 'status' },
    h('span', {}, 'Hay una versión nueva'),
    h('button', { type: 'button', class: 'ibtn primary lab', onclick: () => { bar.querySelector('button').disabled = true; worker.postMessage({ type: 'SKIP_WAITING' }); } }, icon('replay', 20), h('span', { class: 'lbl' }, 'Actualizar')),
    h('button', { type: 'button', class: 'ibtn', 'aria-label': 'Más tarde', title: 'Más tarde', onclick: () => bar.remove() }, icon('x', 20)));
  document.body.append(bar);
}

export function initPwa() {
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; notify(); });
  addEventListener('appinstalled', () => { deferred = null; notify(); navigator.storage?.persist?.(); });
  matchMedia('(display-mode: standalone)').addEventListener?.('change', notify);
  if (!('serviceWorker' in navigator)) return;
  const had = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !reloaded) { reloaded = true; location.reload(); } });
  navigator.serviceWorker.register('sw.js').then((r) => {
    reg = r;
    if (r.waiting && had) updateBar(r.waiting);
    r.addEventListener('updatefound', () => {
      const w = r.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) updateBar(w); });
    });
    setInterval(() => r.update().catch(() => {}), 3600 * 1000);
    addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); });
  }).catch(() => {});
}
