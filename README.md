# 字 · Aprendizaje de caracteres chinos

App web estática (sin servidor, sin cuentas, sin analíticas) para aprender caracteres mandarín.

## Funciones
- **Buscar** por pinyin (`qing`, `qing2`, `qīng`), por hanzi pegado, por significado en inglés, o **dibujando** el carácter con dedo/ratón.
- **Ficha** del carácter: trazos animados y práctica, lecturas, componentes, etimología, palabras, parecidos, dónde aparece.
- **Colecciones** personalizadas (añadir con un toque desde cualquier búsqueda o ficha).
- **Práctica** con FSRS: 拼 carácter→pinyin · 义 pinyin+significado→carácter (entre parecidos) · 写 escribir trazo a trazo.
- **Análisis**: calendario, previsión 14 días, precisión/tiempo por faceta, matriz de tonos, confusiones de caracteres, trazos problemáticos, lapsos, **grafo de componentes** coloreado por dominio y recomendaciones de qué aprender después.
- **Privacidad**: todo en IndexedDB del navegador; CSP estricta (`connect-src 'self'`); cifrado opcional AES-256-GCM (PBKDF2 600k); export/import JSON (cifrable); PWA offline.

## Desplegar en GitHub Pages
1. Crea un repositorio y sube **todo el contenido de este zip** a la raíz (donde está `index.html`).
2. Settings → Pages → *Deploy from a branch* → `main` / `(root)`.
3. Abre `https://<usuario>.github.io/<repo>/`.

Todas las rutas son relativas, así que funciona en subcarpetas. Recomendado: activar 2FA y protección de rama en el repo (el riesgo real de un sitio estático es la cadena de suministro).

## Desarrollo
```
python3 -m http.server 8000   # y abre http://localhost:8000
```
Sin build. Para regenerar `data/`: `node scripts/build-data.mjs <dir con dictionary.txt y graphics.txt> <node_modules/hanzi/lib/data> data` (ver cabecera del script).
Si cambias archivos, sube `VERSION` en `sw.js` para invalidar la caché.

## Notas
- Los significados están en inglés (Make Me a Hanzi / CC-CEDICT). La interfaz usa casi solo iconos y glifos.
- El nivel por frecuencia usa rangos de frecuencia de caracteres, no HSK.
- Los datos no se sincronizan entre dispositivos: usa Ajustes → exportar/importar.
