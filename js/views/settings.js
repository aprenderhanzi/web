import { h, icon, iconBtn, toast, confirmDialog, askPassword, sheet } from '../ui.js';
import { D } from '../data.js';
import { sfx, speak } from '../sound.js';
import { isStandalone, isIOS, canInstall, install, onChange, storageState } from '../pwa.js';
import { S, save, persist, setPassphrase, isEncrypted, exportBlob, parseImport, replaceState, dbWipe, defaults } from '../store.js';

export async function render(root, { applyTheme }) {
  const st = S.state.settings;
  root.append(h('h2', { class: 'title' }, icon('sliders')));

  const seg = (opts, cur, set) => {
    const el = h('div', { class: 'seg' });
    const draw = () => el.replaceChildren(...opts.map(([v, label, title]) => h('button', { class: cur() === v ? 'on' : '', type: 'button', title, 'aria-label': title, onclick: () => { set(v); draw(); } }, label)));
    draw();
    return el;
  };
  const row = (label, el) => h('div', { class: 'srow2' }, h('span', { class: 'lab' }, label), el);

  root.append(
    row('Escritura', seg([['s', 'Simpl.', 'Simplificado'], ['t', 'Trad.', 'Tradicional'], ['both', 'Ambos', 'Simplificado y tradicional']], () => st.script, (v) => { st.script = v; save(); })),
    row('Tonos', seg([[true, '●', 'Colores de tono'], [false, '○', 'Sin color']], () => st.tones, (v) => { st.tones = v; save(); })),
    row('Voz', seg([['f', 'Mujer', 'Voz de mujer'], ['m', 'Hombre', 'Voz de hombre'], ['t', 'Sistema', 'Voz del dispositivo']], () => st.voice || 'f', (v) => { st.voice = v; save(); speak('你好'); })),
    row('Sonido', seg([[true, '🔊', 'Sonido activado'], [false, '🔇', 'Silencio']], () => st.sound, (v) => { st.sound = v; save(); if (v) sfx.ok(); })),
    row('Tema', seg([['auto', 'Auto', 'Automático'], ['light', '☀', 'Claro'], ['dark', '☾', 'Oscuro']], () => st.theme, (v) => { st.theme = v; save(); applyTheme(); })));

  const rng = (label, min, max, step, get, set, fmt) => {
    const out = h('span', { class: 'mute' }, fmt(get()));
    const inp = h('input', { type: 'range', min, max, step, value: get(), 'aria-label': label, class: 'range' });
    inp.addEventListener('input', () => { set(+inp.value); out.textContent = fmt(+inp.value); save(); });
    return row(label, h('div', { class: 'row gap grow' }, inp, out));
  };
  root.append(
    rng('Nuevos/día', 0, 30, 1, () => st.newPerDay, (v) => (st.newPerDay = v), (v) => v),
    rng('Retención', 0.8, 0.97, 0.01, () => st.retention, (v) => (st.retention = v), (v) => Math.round(v * 100) + '%'));

  // --- app instalable (PWA) ---
  const appInfo = h('span', { class: 'mute app-info' });
  const appBtns = h('div', { class: 'row gap' });
  const drawApp = () => {
    appBtns.replaceChildren();
    if (isStandalone()) appInfo.textContent = 'Instalada ✓';
    else if (canInstall()) { appInfo.textContent = ''; appBtns.append(iconBtn('download', 'Instalar', () => install())); }
    else if (isIOS()) appInfo.textContent = 'Toca Compartir y «Añadir a pantalla de inicio»';
    else appInfo.textContent = 'Usa el menú del navegador → «Instalar app»';
  };
  drawApp();
  const off = onChange(drawApp);
  const store = h('span', { class: 'mute' });
  const storeBtns = h('div', { class: 'row gap' });
  const drawStore = async () => {
    const ss = await storageState();
    storeBtns.replaceChildren();
    if (!ss) { store.textContent = '—'; return; }
    store.textContent = ss.persisted ? 'Protegidos ✓' : 'Pueden borrarse si falta espacio';
    if (!ss.persisted) storeBtns.append(iconBtn('lock', 'Proteger', async () => { await ss.persist(); drawStore(); }));
  };
  drawStore();
  root.append(row('App', h('div', { class: 'row gap wrap' }, appInfo, appBtns)), row('Datos', h('div', { class: 'row gap wrap' }, store, storeBtns)));

  // --- offline completo ---
  const prog = h('span', { class: 'mute' });
  const offBtn = iconBtn('download', 'Guardar todo para uso sin conexión (~45 MB)', async () => {
    offBtn.disabled = true;
    const n = Math.max(...D.list.map((e) => e.h)) + 1;
    try {
      await fetch('vendor/mmah.json');
      for (let i = 0; i < n; i++) { await fetch(`data/strokes/${String(i).padStart(3, '0')}.json`); prog.textContent = `${i + 1}/${n}`; }
      for (const f of ['data/lex.json', 'data/hsk.json']) await fetch(f);
      if ((st.voice || 'f') !== 't') {
        const clips = await (await fetch('audio/index.json')).json();
        for (let i = 0; i < clips.length; i++) { await fetch(`audio/${st.voice || 'f'}/${clips[i]}.mp3`); if (i % 25 === 0) prog.textContent = `voz ${i}/${clips.length}`; }
      }
      prog.textContent = '✓';
    } catch { prog.textContent = '✗'; }
    offBtn.disabled = false;
  });
  root.append(row('Sin conexión', h('div', { class: 'row gap' }, prog, offBtn)));

  // --- privacidad ---
  const enc = h('span', { class: 'mute' });
  const lockBtns = h('div', { class: 'row gap' });
  const drawLock = () => {
    enc.textContent = isEncrypted() ? '🔒' : '○';
    lockBtns.replaceChildren(
      iconBtn('lock', isEncrypted() ? 'Cambiar/quitar contraseña' : 'Activar cifrado', async () => {
        if (isEncrypted()) {
          if (await confirmDialog('¿Quitar el cifrado?')) { await setPassphrase(null); toast('○'); drawLock(); }
        } else {
          const p = await askPassword('••••••••', { confirmField: true });
          if (p) { await setPassphrase(p); toast('🔒'); drawLock(); }
        }
      }, isEncrypted() ? 'on' : ''));
  };
  drawLock();
  root.append(h('h3', { class: 'sub' }, icon('lock', 18)), row('AES-256', h('div', { class: 'row gap' }, enc, lockBtns)));

  const file = h('input', { type: 'file', accept: 'application/json,.json', class: 'hidden' });
  file.addEventListener('change', async () => {
    const f = file.files[0]; file.value = '';
    if (!f) return;
    try {
      const s = await parseImport(await f.text(), () => askPassword('••••••••'));
      if (!s) return;
      if (await confirmDialog('Importar ' + f.name + ': reemplaza los datos actuales. ¿Continuar?')) { await replaceState(s); toast('✓'); location.reload(); }
    } catch { toast('✗'); }
  });
  root.append(row('Copia', h('div', { class: 'row gap' },
    iconBtn('download', 'Exportar', () => {
      const save = async (pass) => {
        const blob = await exportBlob(pass);
        const a = h('a', { href: URL.createObjectURL(blob), download: 'hanzi-' + new Date().toISOString().slice(0, 10) + '.json' });
        document.body.append(a); a.click(); a.remove();
      };
      sheet((box, close) => box.append(
        h('p', { class: 'sheet-text' }, 'Exportar copia de seguridad (JSON)'),
        h('div', { class: 'row center gap' },
          iconBtn('lock', 'Cifrado con contraseña', async () => { close(); const p = await askPassword('••••••••', { confirmField: true }); if (p) save(p); }, 'primary'),
          iconBtn('download', 'Sin cifrar', () => { close(); save(null); }))));
    }),
    iconBtn('upload', 'Importar', () => file.click()), file)));

  root.append(row('Borrar', iconBtn('trash', 'Borrar todo', async () => {
    if (await confirmDialog('¿Borrar todos los datos de este dispositivo?') && await confirmDialog('Esta acción no se puede deshacer. ¿Seguro?')) { await dbWipe(); location.reload(); }
  }, 'danger')));

  root.append(h('div', { class: 'about' },
    h('p', {}, '0 peticiones externas · datos solo en este dispositivo.'),
    h('p', {}, 'Hanzi Writer (MIT) · HanziLookupJS (LGPL) · Make Me a Hanzi (Arphic/LGPL) · CC-CEDICT (CC BY-SA 4.0) · SUBTLEX-CH · ts-fsrs (MIT). Significados al español: traducción propia a partir de CC-CEDICT y Make Me a Hanzi (3000 caracteres y sus palabras más frecuentes; el resto, en inglés con la marca EN).')));
  return () => off();
}
