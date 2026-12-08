# 字 · Aprendizaje de caracteres chinos

App web estática (sin servidor, sin cuentas, sin analíticas) para aprender caracteres mandarín.

## Funciones
- **Buscar** por pinyin (`qing`, `qing2`, `qīng`), por hanzi pegado, por significado en español (sin tildes), o **dibujando** el carácter con dedo/ratón.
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
- Los significados están en español (traducción propia a partir de Make Me a Hanzi y CC-CEDICT) para los 3000 caracteres más frecuentes y sus palabras de ejemplo; el resto de caracteres muestra el inglés con la marca EN.
- El nivel por frecuencia usa rangos de frecuencia de caracteres, no HSK.
- Los datos no se sincronizan entre dispositivos: usa Ajustes → exportar/importar.

## Novedades (v4)

- **Trazos**: números y flechas de dirección sobre el carácter (botón `#` para ocultarlos) y tira "Orden de los trazos" paso a paso.
- **Sonido**: efectos sintetizados localmente (WebAudio, sin archivos) y pronunciación con la voz china del dispositivo (`speechSynthesis`). Se desactiva en Ajustes → Sonido. La voz depende de que el dispositivo tenga una voz zh-CN instalada.
- **Palabras en colecciones**: además de caracteres, puedes añadir palabras (busca p. ej. `你好`). Se practican con tarjetas propias (palabra→pinyin y palabra→significado) y cuentan en estadísticas.
- **Animaciones y diseño**: transiciones, confeti al terminar una sesión, racha en la cabecera; respeta `prefers-reduced-motion`.
- **Móvil**: áreas táctiles ≥44px, safe-area, sin desbordes horizontales (probado 320–768px y apaisado), entradas a 16px para evitar zoom en iOS.

## Novedades (v5)

- **Botones con texto**: todas las acciones llevan icono + etiqueta ("Añadir", "Escuchar", "Practicar"…); cada casilla tiene su botón Añadir/Añadido a ancho completo (sin botones diminutos). Pestañas con nombre.
- **Buscador de palabras**: en Buscar, el selector Caracteres/Palabras permite buscar palabras por pinyin (con o sin tonos), hanzi o significado en español. También en el buscador de cada colección.
- La ficha del carácter muestra todas sus palabras (con "EN" si falta la traducción).
- Corregido: la cabecera de colecciones se cortaba en móvil y aparecía un "null" suelto.

## Novedades (v6) — diccionario de palabras completo

- Nuevo diccionario JSON de ~105 000 palabras (HSK nuevo 1–9 + CC-CEDICT) en `data/lex.json` (40 000 palabras frecuentes, ~1,4 MB comprimido) y `data/lex2.json` (cola larga, solo se descarga si una búsqueda da pocos resultados). Se cachea para uso sin conexión.
- Buscador de palabras (Buscar → Palabras): por pinyin, hanzi, significado o nivel (`hsk3`); atajos HSK 1–7+.
- Las palabras muestran su nivel HSK. Las que no tienen traducción al español muestran el significado en inglés con la etiqueta EN.
- Regenerar: `lexsrc/build_lex.py` (fuera del zip; usa el paquete npm `hanzi` y `complete.json` de complete-hsk-vocabulary).

## Novedades (v7) — más traducciones al español

- Integradas las glosas en español del proyecto abierto [pwa-jiayou](https://github.com/danibram/pwa-jiayou): +2 304 palabras HSK y +163 caracteres traducidos (ahora 7 037 palabras y 3 163 caracteres en español).
- 610 palabras HSK 1–3 traen frases de ejemplo con pinyin y traducción al español; se muestran al aprender la palabra en práctica.

## Novedades (v8)

- Integradas ~960 palabras y 60 caracteres con significado en español del Wikcionario en español (vocabulario técnico, animales, elementos químicos, etc.). Total: 8 000 palabras y 3 223 caracteres en español.

## Novedades (v9)

- Colecciones HSK 1–6 ya hechas (Colecciones → "Colecciones HSK listas"), en versión 2.0 (clásica) y 3.0 (nueva): caracteres y palabras de cada nivel, con botón "Crear" o "Crear las 6". Datos en `data/hsk.json` (complete-hsk-vocabulary, MIT).

## Novedades (v10) — voz natural

- El botón **Escuchar** reproduce grabaciones humanas (mujer u hombre, elegible en Ajustes → Voz), guardadas en `audio/` (≈7 MB por voz, sin peticiones externas). Las palabras se componen sílaba a sílaba aplicando los cambios de tono habituales (3+3→2+3, 不, 一). Los tonos neutros que no están grabados usan el tono de cita del carácter, más suave.
- Si falta algún clip no neutro, o eliges «Sistema», se usa la mejor voz china del dispositivo (prefiere voces «Natural/Neural/Premium»).

## Novedades (v11) — PWA completa

- **Instalable** en Android/Chrome/Edge/escritorio (botón «Instalar» en la cabecera y en Ajustes → App) y en iPhone/iPad (Compartir → «Añadir a pantalla de inicio»).
- Manifiesto completo: iconos «any» y «maskable» (los PNG anteriores estaban rotos y se han regenerado), icono de iOS, capturas, accesos directos (Practicar, Buscar, Colecciones).
- **Sin conexión**: la app y los datos básicos se precargan; trazos, voces y diccionarios se guardan al usarlos o con «Guardar todo para uso sin conexión» (Ajustes).
- **Actualizaciones**: al publicar una versión nueva aparece un aviso «Hay una versión nueva · Actualizar» (no se recarga sola, para no interrumpir una sesión). Al publicar, cambia `VERSION` en `sw.js`; si cambias trazos, voces o diccionarios, sube también el número de `DATA`.
- **Datos protegidos**: Ajustes → Datos permite pedir almacenamiento persistente para que el navegador no borre tu progreso.
- Requiere HTTPS (GitHub Pages ya lo es) o `localhost`.


## Colección del curso «1º Semestre UGR»
`data/ugr.json` contiene el vocabulario de los cuadros «Palabras Nuevas» del libro (45 caracteres y 48 palabras, con las glosas del libro). Se crea sola la primera vez que se abre la app (una vez; si la borras, se recupera en Colecciones → «Mi curso»). Nota: el libro escribe 0 como 〇, que no tiene datos de trazos; se usa 零.

## Práctica (v13)
- **Selección múltiple**: marca una o varias colecciones (o «Todas»); se recuerda la elección.
- **Modos**: Inteligente (repasos por urgencia + nuevos regulados + facetas por estrenar), Escritura (caracteres y palabras, ayuda graduada según lo aprendido), Dictado (elegir, pinyin, trazos y oraciones) y Repaso libre (lo más débil aunque no toque; no mueve el calendario si aciertas).
- **Algoritmo** (`js/plan.js`): urgencia = probabilidad de olvido FSRS + retraso + dificultad + recaídas + fallos recientes; los nuevos se reducen si hay muchos repasos atrasados o la precisión reciente es baja; se intercalan elementos y facetas; los fallos vuelven a la cola con espaciado creciente.
- **Dictado**: `data/sentences.json` (298 oraciones con pinyin y traducción); solo salen las que se pueden formar con el vocabulario elegido (por palabra o por caracteres conocidos).
