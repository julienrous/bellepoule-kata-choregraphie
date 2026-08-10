# Dépendances de production et licences — v0.1.0

Inventaire généré depuis `package-lock.json` par
`node scripts/generate-production-licenses.mjs`. Il exclut les quatre workspaces internes
`@kcsl/*` et les paquets marqués `dev: true`, mais inclut les dépendances transitives et
optionnelles de production. Plusieurs versions d’un même paquet restent listées séparément.

- Dépendances directes tierces : **11** couples paquet/version.
- Inventaire tiers complet : **211** couples paquet/version.
- Module natif : **aucun**, vérifié par `npm run check:no-native` et par le scan ASAR.
- Point juridique à traiter : `buffers@0.1.1` ne déclare aucune licence dans son
  `package.json` installé et ne fournit aucun fichier de licence.

## Dépendances directes

| Paquet            |  Version | Licence déclarée | Optionnelle dans le lock |
| ----------------- | -------: | ---------------- | :----------------------: |
| `exceljs`         |  `4.4.0` | MIT              |           non            |
| `express`         |  `5.2.1` | MIT              |           non            |
| `iconv-lite`      |  `0.7.0` | MIT              |           non            |
| `jspdf`           |  `3.0.4` | MIT              |           non            |
| `jspdf-autotable` |  `5.0.2` | MIT              |           non            |
| `qrcode`          |  `1.5.4` | MIT              |           non            |
| `react`           | `18.3.1` | MIT              |           non            |
| `react-dom`       | `18.3.1` | MIT              |           non            |
| `ws`              | `8.21.3` | MIT              |           non            |
| `zod`             |  `4.4.3` | MIT              |           non            |
| `zustand`         | `5.0.14` | MIT              |           non            |

## Inventaire transitif exhaustif

| Paquet                    |    Version | Licence déclarée                   | Optionnelle dans le lock |
| ------------------------- | ---------: | ---------------------------------- | :----------------------: |
| `@babel/runtime`          |   `7.29.7` | MIT                                |           non            |
| `@fast-csv/format`        |    `4.3.5` | MIT                                |           non            |
| `@fast-csv/parse`         |    `4.3.6` | MIT                                |           non            |
| `@types/node`             | `14.18.63` | MIT                                |           non            |
| `@types/pako`             |    `2.0.4` | MIT                                |           non            |
| `@types/prop-types`       |  `15.7.15` | MIT                                |           non            |
| `@types/raf`              |    `3.4.3` | MIT                                |           oui            |
| `@types/react`            |  `18.3.31` | MIT                                |           non            |
| `@types/trusted-types`    |    `2.0.7` | MIT                                |           oui            |
| `accepts`                 |    `2.0.0` | MIT                                |           non            |
| `ansi-regex`              |    `5.0.1` | MIT                                |           non            |
| `ansi-styles`             |    `4.3.0` | MIT                                |           non            |
| `archiver-utils`          |    `2.1.0` | MIT                                |           non            |
| `archiver-utils`          |    `3.0.4` | MIT                                |           non            |
| `archiver`                |    `5.3.2` | MIT                                |           non            |
| `async`                   |    `3.2.6` | MIT                                |           non            |
| `balanced-match`          |    `1.0.2` | MIT                                |           non            |
| `base64-arraybuffer`      |    `1.0.2` | MIT                                |           oui            |
| `base64-js`               |    `1.5.1` | MIT                                |           non            |
| `big-integer`             |   `1.6.52` | Unlicense                          |           non            |
| `binary`                  |    `0.3.0` | MIT                                |           non            |
| `bl`                      |    `4.1.0` | MIT                                |           non            |
| `bluebird`                |    `3.4.7` | MIT                                |           non            |
| `body-parser`             |    `2.3.0` | MIT                                |           non            |
| `brace-expansion`         |   `1.1.18` | MIT                                |           non            |
| `brace-expansion`         |    `2.1.4` | MIT                                |           non            |
| `buffer-crc32`            |   `0.2.13` | MIT                                |           non            |
| `buffer-indexof-polyfill` |    `1.0.2` | MIT                                |           non            |
| `buffer`                  |    `5.7.1` | MIT                                |           non            |
| `buffers`                 |    `0.1.1` | NON RENSEIGNÉE                     |           non            |
| `bytes`                   |    `3.1.2` | MIT                                |           non            |
| `call-bind-apply-helpers` |    `1.0.2` | MIT                                |           non            |
| `call-bound`              |    `1.0.4` | MIT                                |           non            |
| `camelcase`               |    `5.3.1` | MIT                                |           non            |
| `canvg`                   |   `3.0.11` | MIT                                |           oui            |
| `chainsaw`                |    `0.1.0` | MIT/X11                            |           non            |
| `cliui`                   |    `6.0.0` | ISC                                |           non            |
| `color-convert`           |    `2.0.1` | MIT                                |           non            |
| `color-name`              |    `1.1.4` | MIT                                |           non            |
| `compress-commons`        |    `4.1.2` | MIT                                |           non            |
| `concat-map`              |    `0.0.1` | MIT                                |           non            |
| `content-disposition`     |    `1.1.0` | MIT                                |           non            |
| `content-type`            |    `1.0.5` | MIT                                |           non            |
| `content-type`            |    `2.0.0` | MIT                                |           non            |
| `cookie-signature`        |    `1.2.2` | MIT                                |           non            |
| `cookie`                  |    `0.7.2` | MIT                                |           non            |
| `core-js`                 |   `3.50.0` | MIT                                |           oui            |
| `core-util-is`            |    `1.0.3` | MIT                                |           non            |
| `crc-32`                  |    `1.2.2` | Apache-2.0                         |           non            |
| `crc32-stream`            |    `4.0.3` | MIT                                |           non            |
| `css-line-break`          |    `2.1.0` | MIT                                |           oui            |
| `csstype`                 |    `3.2.3` | MIT                                |           non            |
| `dayjs`                   |  `1.11.21` | MIT                                |           non            |
| `debug`                   |    `4.4.3` | MIT                                |           non            |
| `decamelize`              |    `1.2.0` | MIT                                |           non            |
| `depd`                    |    `2.0.0` | MIT                                |           non            |
| `dijkstrajs`              |    `1.0.3` | MIT                                |           non            |
| `dompurify`               |   `3.4.13` | (MPL-2.0 OR Apache-2.0)            |           oui            |
| `dunder-proto`            |    `1.0.1` | MIT                                |           non            |
| `duplexer2`               |    `0.1.4` | BSD-3-Clause                       |           non            |
| `ee-first`                |    `1.1.1` | MIT                                |           non            |
| `emoji-regex`             |    `8.0.0` | MIT                                |           non            |
| `encodeurl`               |    `2.0.0` | MIT                                |           non            |
| `end-of-stream`           |    `1.4.5` | MIT                                |           non            |
| `es-define-property`      |    `1.0.1` | MIT                                |           non            |
| `es-errors`               |    `1.3.0` | MIT                                |           non            |
| `es-object-atoms`         |    `1.1.2` | MIT                                |           non            |
| `escape-html`             |    `1.0.3` | MIT                                |           non            |
| `etag`                    |    `1.8.1` | MIT                                |           non            |
| `exceljs`                 |    `4.4.0` | MIT                                |           non            |
| `express`                 |    `5.2.1` | MIT                                |           non            |
| `fast-csv`                |    `4.3.6` | MIT                                |           non            |
| `fast-png`                |    `6.4.0` | MIT                                |           non            |
| `fflate`                  |    `0.8.3` | MIT                                |           non            |
| `finalhandler`            |    `2.1.1` | MIT                                |           non            |
| `find-up`                 |    `4.1.0` | MIT                                |           non            |
| `forwarded`               |    `0.2.0` | MIT                                |           non            |
| `fresh`                   |    `2.0.0` | MIT                                |           non            |
| `fs-constants`            |    `1.0.0` | MIT                                |           non            |
| `fs.realpath`             |    `1.0.0` | ISC                                |           non            |
| `fstream`                 |   `1.0.12` | ISC                                |           non            |
| `function-bind`           |    `1.1.2` | MIT                                |           non            |
| `get-caller-file`         |    `2.0.5` | ISC                                |           non            |
| `get-intrinsic`           |    `1.3.0` | MIT                                |           non            |
| `get-proto`               |    `1.0.1` | MIT                                |           non            |
| `glob`                    |    `7.2.3` | ISC                                |           non            |
| `gopd`                    |    `1.2.0` | MIT                                |           non            |
| `graceful-fs`             |   `4.2.11` | ISC                                |           non            |
| `has-symbols`             |    `1.1.0` | MIT                                |           non            |
| `hasown`                  |    `2.0.4` | MIT                                |           non            |
| `html2canvas`             |    `1.4.1` | MIT                                |           oui            |
| `http-errors`             |    `2.0.1` | MIT                                |           non            |
| `iconv-lite`              |    `0.7.0` | MIT                                |           non            |
| `iconv-lite`              |    `0.7.3` | MIT                                |           non            |
| `ieee754`                 |    `1.2.1` | BSD-3-Clause                       |           non            |
| `immediate`               |    `3.0.6` | MIT                                |           non            |
| `inflight`                |    `1.0.6` | ISC                                |           non            |
| `inherits`                |    `2.0.4` | ISC                                |           non            |
| `iobuffer`                |    `5.4.0` | MIT                                |           non            |
| `ipaddr.js`               |    `1.9.1` | MIT                                |           non            |
| `is-fullwidth-code-point` |    `3.0.0` | MIT                                |           non            |
| `is-promise`              |    `4.0.0` | MIT                                |           non            |
| `isarray`                 |    `1.0.0` | MIT                                |           non            |
| `js-tokens`               |    `4.0.0` | MIT                                |           non            |
| `jspdf-autotable`         |    `5.0.2` | MIT                                |           non            |
| `jspdf`                   |    `3.0.4` | MIT                                |           non            |
| `jszip`                   |   `3.10.1` | (MIT OR GPL-3.0-or-later)          |           non            |
| `lazystream`              |    `1.0.1` | MIT                                |           non            |
| `lie`                     |    `3.3.0` | MIT                                |           non            |
| `listenercount`           |    `1.0.1` | ISC                                |           non            |
| `locate-path`             |    `5.0.0` | MIT                                |           non            |
| `lodash.defaults`         |    `4.2.0` | MIT                                |           non            |
| `lodash.difference`       |    `4.5.0` | MIT                                |           non            |
| `lodash.escaperegexp`     |    `4.1.2` | MIT                                |           non            |
| `lodash.flatten`          |    `4.4.0` | MIT                                |           non            |
| `lodash.groupby`          |    `4.6.0` | MIT                                |           non            |
| `lodash.isboolean`        |    `3.0.3` | MIT                                |           non            |
| `lodash.isequal`          |    `4.5.0` | MIT                                |           non            |
| `lodash.isfunction`       |    `3.0.9` | MIT                                |           non            |
| `lodash.isnil`            |    `4.0.0` | MIT                                |           non            |
| `lodash.isplainobject`    |    `4.0.6` | MIT                                |           non            |
| `lodash.isundefined`      |    `3.0.1` | MIT                                |           non            |
| `lodash.union`            |    `4.6.0` | MIT                                |           non            |
| `lodash.uniq`             |    `4.5.0` | MIT                                |           non            |
| `loose-envify`            |    `1.4.0` | MIT                                |           non            |
| `math-intrinsics`         |    `1.1.0` | MIT                                |           non            |
| `media-typer`             |    `1.1.1` | MIT                                |           non            |
| `merge-descriptors`       |    `2.0.0` | MIT                                |           non            |
| `mime-db`                 |   `1.54.0` | MIT                                |           non            |
| `mime-types`              |    `3.0.2` | MIT                                |           non            |
| `minimatch`               |    `3.1.5` | ISC                                |           non            |
| `minimatch`               |    `5.1.9` | ISC                                |           non            |
| `minimist`                |    `1.2.8` | MIT                                |           non            |
| `mkdirp`                  |    `0.5.6` | MIT                                |           non            |
| `ms`                      |    `2.1.3` | MIT                                |           non            |
| `negotiator`              |    `1.0.0` | MIT                                |           non            |
| `normalize-path`          |    `3.0.0` | MIT                                |           non            |
| `object-inspect`          |   `1.13.4` | MIT                                |           non            |
| `on-finished`             |    `2.4.1` | MIT                                |           non            |
| `once`                    |    `1.4.0` | ISC                                |           non            |
| `p-limit`                 |    `2.3.0` | MIT                                |           non            |
| `p-locate`                |    `4.1.0` | MIT                                |           non            |
| `p-try`                   |    `2.2.0` | MIT                                |           non            |
| `pako`                    |   `1.0.11` | (MIT AND Zlib)                     |           non            |
| `pako`                    |    `2.2.0` | (MIT AND Zlib)                     |           non            |
| `parseurl`                |    `1.3.3` | MIT                                |           non            |
| `path-exists`             |    `4.0.0` | MIT                                |           non            |
| `path-is-absolute`        |    `1.0.1` | MIT                                |           non            |
| `path-to-regexp`          |    `8.4.2` | MIT                                |           non            |
| `performance-now`         |    `2.1.0` | MIT                                |           oui            |
| `pngjs`                   |    `5.0.0` | MIT                                |           non            |
| `process-nextick-args`    |    `2.0.1` | MIT                                |           non            |
| `proxy-addr`              |    `2.0.7` | MIT                                |           non            |
| `qrcode`                  |    `1.5.4` | MIT                                |           non            |
| `qs`                      |   `6.15.3` | BSD-3-Clause                       |           non            |
| `raf`                     |    `3.4.1` | MIT                                |           oui            |
| `range-parser`            |    `1.3.0` | MIT                                |           non            |
| `raw-body`                |    `3.0.2` | MIT                                |           non            |
| `react-dom`               |   `18.3.1` | MIT                                |           non            |
| `react`                   |   `18.3.1` | MIT                                |           non            |
| `readable-stream`         |    `2.3.8` | MIT                                |           non            |
| `readable-stream`         |    `3.6.2` | MIT                                |           non            |
| `readdir-glob`            |    `1.1.3` | Apache-2.0                         |           non            |
| `regenerator-runtime`     |  `0.13.11` | MIT                                |           oui            |
| `require-directory`       |    `2.1.1` | MIT                                |           non            |
| `require-main-filename`   |    `2.0.0` | ISC                                |           non            |
| `rgbcolor`                |    `1.0.1` | MIT OR SEE LICENSE IN FEEL-FREE.md |           oui            |
| `rimraf`                  |    `2.6.3` | ISC                                |           non            |
| `router`                  |    `2.2.0` | MIT                                |           non            |
| `safe-buffer`             |    `5.1.2` | MIT                                |           non            |
| `safer-buffer`            |    `2.1.2` | MIT                                |           non            |
| `saxes`                   |    `5.0.1` | ISC                                |           non            |
| `scheduler`               |   `0.23.2` | MIT                                |           non            |
| `send`                    |    `1.2.1` | MIT                                |           non            |
| `serve-static`            |    `2.2.1` | MIT                                |           non            |
| `set-blocking`            |    `2.0.0` | ISC                                |           non            |
| `setimmediate`            |    `1.0.5` | MIT                                |           non            |
| `setprototypeof`          |    `1.2.0` | ISC                                |           non            |
| `side-channel-list`       |    `1.0.1` | MIT                                |           non            |
| `side-channel-map`        |    `1.0.1` | MIT                                |           non            |
| `side-channel-weakmap`    |    `1.0.2` | MIT                                |           non            |
| `side-channel`            |    `1.1.1` | MIT                                |           non            |
| `stackblur-canvas`        |    `2.7.0` | MIT                                |           oui            |
| `statuses`                |    `2.0.2` | MIT                                |           non            |
| `string_decoder`          |    `1.1.1` | MIT                                |           non            |
| `string-width`            |    `4.2.3` | MIT                                |           non            |
| `strip-ansi`              |    `6.0.1` | MIT                                |           non            |
| `svg-pathdata`            |    `6.0.3` | MIT                                |           oui            |
| `tar-stream`              |    `2.2.0` | MIT                                |           non            |
| `text-segmentation`       |    `1.0.3` | MIT                                |           oui            |
| `tmp`                     |    `0.2.7` | MIT                                |           non            |
| `toidentifier`            |    `1.0.1` | MIT                                |           non            |
| `traverse`                |    `0.3.9` | MIT/X11                            |           non            |
| `type-is`                 |    `2.1.0` | MIT                                |           non            |
| `unpipe`                  |    `1.0.0` | MIT                                |           non            |
| `unzipper`                |  `0.10.14` | MIT                                |           non            |
| `util-deprecate`          |    `1.0.2` | MIT                                |           non            |
| `utrie`                   |    `1.0.2` | MIT                                |           oui            |
| `uuid`                    |    `8.3.2` | MIT                                |           non            |
| `vary`                    |    `1.1.2` | MIT                                |           non            |
| `which-module`            |    `2.0.1` | ISC                                |           non            |
| `wrap-ansi`               |    `6.2.0` | MIT                                |           non            |
| `wrappy`                  |    `1.0.2` | ISC                                |           non            |
| `ws`                      |   `8.21.3` | MIT                                |           non            |
| `xmlchars`                |    `2.2.0` | MIT                                |           non            |
| `y18n`                    |    `4.0.3` | ISC                                |           non            |
| `yargs-parser`            |   `18.1.3` | ISC                                |           non            |
| `yargs`                   |   `15.4.1` | MIT                                |           non            |
| `zip-stream`              |    `4.1.1` | MIT                                |           non            |
| `zod`                     |    `4.4.3` | MIT                                |           non            |
| `zustand`                 |   `5.0.14` | MIT                                |           non            |
