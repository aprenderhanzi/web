import { h, icon } from './ui.js';
import { loadData, D } from './data.js';
import { init as initStore, unlock, S, addCourseCollection } from './store.js';
import { dueCount, streak } from './srs.js';
import { sfx } from './sound.js';

if (window.top !== window.self) { document.documentElement.innerHTML = ''; throw new Error('frame'); }

const app = document.getElementById('app');
const view = h('main', { id: 'view', tabindex: '-1' });
const badge = h('span', { class: 'tab-badge', hidden: true });
const tabs = [
  ['#/', 'search', 'Buscar', /^#\/(h\/.*)?$/],
  ['#/c', 'layers', 'Colecciones', /^#\/c(\/.*)?$/],
  ['#/p', 'pen', 'Practicar', /^#\/p(\/.*)?$/],
  ['#/a', 'chart', 'Progreso', /^#\/a$/],
];
const nav = h('nav', { class: 'tabs' }, ...tabs.map(([href, ic, title], i) =>
  h('a', { href, title, 'aria-label': title, class: 'tab' }, icon(ic, 24), h('span', { class: 'lbl' }, title), i === 2 ? badge : null)));
import { initPwa, canInstall, install, onChange } from './pwa.js';

const installBtn = h('button', { type: 'button', class: 'ibtn lab install', title: 'Instalar la app', hidden: true, onclick: () => install() }, icon('download', 20), h('span', { class: 'lbl' }, 'Instalar'));
onChange(() => { installBtn.hidden = !canInstall(); });
const settingsLink = h('a', { href: '#/s', class: 'ibtn lab', title: 'Ajustes', 'aria-label': 'Ajustes' }, icon('sliders', 22), h('span', { class: 'lbl' }, 'Ajustes'));
const streakEl = h('a', { href: '#/a', class: 'streak', title: 'Racha de días', hidden: true }, icon('flame', 18), h('b'));
const head = h('header', { class: 'top' }, h('a', { href: '#/', class: 'logo', 'aria-label': 'inicio' }, '字'), h('div', { class: 'row gap nomargin' }, installBtn, streakEl, settingsLink));

export function applyTheme() {
  const t = S.state?.settings.theme || 'auto';
  if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', t);
}

let cleanup = null, token = 0;
async function route() {
  const my = ++token;
  try { cleanup?.(); } catch {}
  cleanup = null;
  view.replaceChildren();
  const hash = location.hash || '#/';
  let m;
  tabs.forEach(([, , , re], i) => nav.children[i].classList.toggle('on', re.test(hash)));
  settingsLink.classList.toggle('on', hash === '#/s');
  const sk = S.state ? streak() : 0;
  streakEl.hidden = !sk; streakEl.lastChild.textContent = sk;
  const due = dueCount();
  badge.hidden = !due; badge.textContent = due > 99 ? '99+' : due;
  let c;
  const dec = (x) => decodeURIComponent(x);
  if ((m = hash.match(/^#\/h\/(.+)$/))) c = (await import('./views/char.js')).render(view, dec(m[1]));
  else if (/^#\/c$/.test(hash)) c = (await import('./views/collections.js')).list(view);
  else if ((m = hash.match(/^#\/c\/(.+)$/))) c = (await import('./views/collections.js')).detail(view, dec(m[1]));
  else if ((m = hash.match(/^#\/p(?:\/(.+))?$/))) c = (await import('./views/practice.js')).render(view, m[1] && dec(m[1]));
  else if (hash === '#/a') c = (await import('./views/stats.js')).render(view);
  else if (hash === '#/s') c = (await import('./views/settings.js')).render(view, { applyTheme });
  else c = (await import('./views/search.js')).render(view);
  const fn = await c;
  if (my !== token) { try { fn?.(); } catch {} return; }
  cleanup = typeof fn === 'function' ? fn : null;
  view.scrollTop = 0;
}

async function lockScreen() {
  return new Promise((res) => {
    const inp = h('input', { type: 'password', class: 'inp big', autocomplete: 'current-password', 'aria-label': '••••' });
    const err = h('p', { class: 'err' });
    const go = async () => {
      err.textContent = '…';
      if (await unlock(inp.value)) { lock.remove(); res(); } else { err.textContent = '✗'; inp.select(); }
    };
    inp.addEventListener('keydown', (e) => e.key === 'Enter' && go());
    const lock = h('div', { class: 'lock' }, h('div', { class: 'logo big' }, '字'), inp, err, h('button', { class: 'ibtn primary big', type: 'button', title: 'Desbloquear', 'aria-label': 'Desbloquear', onclick: go }, icon('lock', 28)));
    document.body.append(lock);
    setTimeout(() => inp.focus(), 50);
  });
}

async function boot() {
  const [, st] = await Promise.all([loadData(), initStore()]);
  if (st.locked) await lockScreen();
  applyTheme();
  if (D.ugr && !S.state.seeded?.ugr1) { // colección por defecto, una sola vez
    S.state.seeded = { ...(S.state.seeded || {}), ugr1: 1 };
    addCourseCollection(D.ugr);
  }
  app.replaceChildren(head, view, nav);
  addEventListener('hashchange', route);
  document.addEventListener('pointerdown', (e) => { if (e.target.closest?.('button:not(:disabled), a.tab, .chip, .ibtn')) sfx.tap(); }, { passive: true });
  await route();
  initPwa();
}
boot().catch((e) => { app.replaceChildren(h('p', { class: 'empty' }, '✗ ' + (e && e.message))); console.error(e); });
