# Licencias y atribuciones

Esta app es 100% estática y autoalojada. Componentes de terceros incluidos:

| Componente | Uso | Licencia |
|---|---|---|
| [Hanzi Writer](https://hanziwriter.org) | animación y corrección de trazos (`vendor/hanzi-writer.min.js`) | MIT |
| [HanziLookupJS](https://github.com/gugray/HanziLookupJS) | reconocimiento de escritura a mano (`vendor/hanzilookup.min.js`, `vendor/mmah.json`) | LGPL-3.0 (ver `vendor/LICENSE-hanzilookup-LGPL.txt`) |
| [Make Me a Hanzi](https://github.com/skishore/makemeahanzi) | trazos, descomposición, etimología (`data/strokes/*`, `data/dict.json`) | Arphic Public License (gráficos) / LGPL (diccionario) |
| [CC-CEDICT](https://cc-cedict.org) | palabras de ejemplo y variantes simplificado/tradicional (`data/words.json`) | CC BY-SA 4.0 |
| [pwa-jiayou](https://github.com/danibram/pwa-jiayou) (Yanis Zafirópulos / danibram) | glosas en español de ~2 300 palabras HSK, ~160 caracteres y 610 frases de ejemplo ES (`data/es.json`) | MIT; glosas derivadas de CC-CEDICT (CC BY-SA 4.0) |
| [Wikcionario en español](https://es.wiktionary.org) vía [kaikki.org](https://kaikki.org/dictionary/rawdata.html) (wiktextract) | ~960 palabras y 60 caracteres con glosas/traducciones en español, 21 frases (`data/es.json`) | CC BY-SA 4.0 / GFDL |
| Traducción al español (`data/es.json`) | significados, pistas etimológicas y glosas | derivada de CC-CEDICT / Make Me a Hanzi: CC BY-SA 4.0 |
| [complete-hsk-vocabulary](https://github.com/drkameleon/complete-hsk-vocabulary) | niveles HSK 1-9, pinyin y orden de frecuencia (`data/lex.json`) | MIT (definiciones de CC-CEDICT, CC BY-SA 4.0) |
| Diccionario de palabras (`data/lex.json`, `data/lex2.json`) | ~105 000 palabras: HSK + CC-CEDICT, ordenadas por nivel/frecuencia | CC BY-SA 4.0 |
| [SUBTLEX-CH](http://crr.ugent.be/programs-data/subtitle-frequencies/subtlex-ch) · Jun Da | frecuencias de palabras y caracteres | uso académico, con atribución |
| Voces (`audio/f`, `audio/m`) | sílabas grabadas por una mujer y un hombre, recortadas y recodificadas a MP3 mono; vía el proyecto [pwa-jiayou](https://github.com/danibram/pwa-jiayou) | 數位發展部，CNS11643中文標準交換碼全字庫網站, https://www.cns11643.gov.tw — Licencia de datos abiertos del gobierno de Taiwán, versión 1 |
| [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) | planificador de repetición espaciada FSRS (`vendor/ts-fsrs.mjs`) | MIT |

Los datos derivados en `data/` (sujetos a CC BY-SA 4.0 y Arphic/LGPL) deben conservar esta atribución si se redistribuyen.
