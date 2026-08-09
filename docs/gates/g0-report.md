# Rapport de gate G0 — Fondations

- SHA de l’implémentation validée : `6550c911d5e364a80e248723da87c40042c0a01d`
- Date : 9 août 2026
- OS de vérification : Windows 11 Professionnel 64 bits `10.0.26200` en local,
  `windows-latest` et `ubuntu-latest` dans GitHub Actions
- Runtime local : Node `22.23.2`, npm `10.9.8`
- Runtime Electron : Electron `39.8.10`, Node embarqué `22.22.1`
- Run de preuve : [CI 31299328181](https://github.com/julienrous/bellepoule-kata-choregraphie/actions/runs/31299328181)

## 1. Résultat du gate

Le gate est vert en local, sous Windows CI et sous Linux CI. Le run de preuve a terminé
les deux jobs avec succès :

- [Windows — 2 min 15 s](https://github.com/julienrous/bellepoule-kata-choregraphie/actions/runs/31299328181/job/93209460059)
- [Linux — 1 min 44 s](https://github.com/julienrous/bellepoule-kata-choregraphie/actions/runs/31299328181/job/93209460086)

### Sortie complète de `npm run gate` en local

La sortie est reproduite sans les codes de couleur du terminal.

```text
> kata-choregraphie-sl@0.1.0 gate
> npm run lint && npm run typecheck && npm run test:unit && npm run test:contract && npm run test:e2e

> kata-choregraphie-sl@0.1.0 lint
> npm run lint:eslint && npm run lint:format

> kata-choregraphie-sl@0.1.0 lint:eslint
> eslint . --max-warnings 0

> kata-choregraphie-sl@0.1.0 lint:format
> prettier --check .

Checking formatting...
All matched files use Prettier code style!

> kata-choregraphie-sl@0.1.0 typecheck
> npm run typecheck -w @kcsl/shared && npm run typecheck -w @kcsl/server && npm run typecheck -w @kcsl/frontend && npm run typecheck -w @kcsl/desktop

> @kcsl/shared@0.1.0 typecheck
> tsc --noEmit -p tsconfig.json

> @kcsl/server@0.1.0 typecheck
> tsc --noEmit -p tsconfig.json

> @kcsl/frontend@0.1.0 typecheck
> tsc --noEmit -p tsconfig.json

> @kcsl/desktop@0.1.0 typecheck
> tsc --noEmit -p tsconfig.json

> kata-choregraphie-sl@0.1.0 test:unit
> vitest run --config vitest.config.ts

RUN v4.1.10
Test Files  2 passed (2)
Tests       2 passed (2)
Duration    1.90s

> kata-choregraphie-sl@0.1.0 test:contract
> vitest run --config vitest.contract.config.ts --passWithNoTests

RUN v4.1.10
No test files found, exiting with code 0

> kata-choregraphie-sl@0.1.0 test:e2e
> npm run build:app && playwright test

> kata-choregraphie-sl@0.1.0 build:app
> npm run build -w @kcsl/frontend && npm run build -w @kcsl/server && npm run build -w @kcsl/desktop

> @kcsl/frontend@0.1.0 build
> vite build

vite v8.2.1 building client environment for production...
17 modules transformed.
dist/index.html                             0.55 kB │ gzip:  0.35 kB
dist/assets/InterVariable-DpK-iCPk.woff2  133.33 kB
dist/assets/index-C8yVgIOa.css              3.64 kB │ gzip:  1.27 kB
dist/assets/index-M_eFM7dF.js             142.54 kB │ gzip: 46.51 kB
built in 144ms

> @kcsl/server@0.1.0 build
> tsc -p tsconfig.build.json

> @kcsl/desktop@0.1.0 build
> vite build --config vite.config.ts

vite v8.2.1 building ssr environment for production...
157 modules transformed.
dist/main.js  1,511.72 kB │ gzip: 357.26 kB │ map: 2,057.31 kB
built in 142ms

[WebServer] Serveur local disponible sur http://127.0.0.1:8420.

Running 2 tests using 1 worker
ok 1 e2e/g0/foundations.spec.ts › G0-FND-10 table page renders non-empty French content
ok 2 e2e/g0/foundations.spec.ts › G0-FND-06 Electron loads the table through HTTP
2 passed (2.5s)
```

L’absence de contrats est attendue en G0 : les contrats normatifs commencent en G2.
La commande existe dès maintenant, interdit `allowOnly` et échoue dès qu’un contrat rouge
est ajouté.

### Matrice G0-FND

| Critère   | Résultat | Preuve                                                                                          |
| --------- | -------: | ----------------------------------------------------------------------------------------------- |
| G0-FND-01 |     PASS | `npm ci` puis ESLint et Prettier sans erreur ni avertissement sur les deux OS                   |
| G0-FND-02 |     PASS | TypeScript strict, quatre packages, alias source shared, aucune project reference               |
| G0-FND-03 |     PASS | `Test Files 2 passed (2)` et `Tests 2 passed (2)`                                               |
| G0-FND-04 |     PASS | Tests réels : `/` → 302 `/table`, `/table` → 200 HTML, health → 200 JSON                        |
| G0-FND-05 |     PASS | Tests réels : repli 8420 → 8421, borne 8430 et erreur française après épuisement                |
| G0-FND-06 |     PASS | Playwright Electron contrôle une URL HTTP loopback dynamique, jamais `file://`                  |
| G0-FND-07 |     PASS | Méta-test sans only/skip/todo/fixme, `allowOnly:false` sur les deux suites et `forbidOnly:true` |
| G0-FND-08 |     PASS | README, BACKLOG, CI et release présents ; aucun fichier LICENSE de projet                       |
| G0-FND-09 |     PASS | Scan de l’arbre de production, y compris `binding.gyp`, `.node`, `prebuilds` et scripts natifs  |
| G0-FND-10 |     PASS | `/table` non vide en Chromium et Electron, quatre captures archivées                            |

### Build et smokes réels

| Environnement |             `npm run dev` | `npm run build` |  Binaire unpacked |
| ------------- | ------------------------: | --------------: | ----------------: |
| Windows local | BrowserWindow en 3 948 ms |            PASS | lancé en 8 388 ms |
| Windows CI    | BrowserWindow en 4 999 ms |            PASS |   lancé en 924 ms |
| Linux CI      | BrowserWindow en 8 305 ms |            PASS |   lancé en 742 ms |

Chaque smoke attend `/api/health`, découvre le port réel entre 8420 et 8430, s’attache à
la BrowserWindow Electron, vérifie son URL `/table`, attend le contenu React et échoue à
la moindre erreur console. Les trois démarrages de développement sont sous la limite de
15 secondes.

### Captures archivées

L’unique écran livré en G0, `/table`, est capturé dans un navigateur et dans la vraie
BrowserWindow, sur les deux OS du gate :

- [Navigateur Windows](g0/table.png)
- [Electron Windows](g0/electron.png)
- [Navigateur Linux](g0/table-linux.png)
- [Electron Linux](g0/electron-linux.png)

## 2. ▸ How to activate

Depuis un clone existant :

```powershell
git fetch origin
git checkout 6550c911d5e364a80e248723da87c40042c0a01d
npm ci
npm run dev
```

La fenêtre Electron doit afficher « Kata · Chorégraphie » et « Table de marque ». Son
URL est `http://127.0.0.1:8420/table`, ou le premier port disponible jusqu’à 8430.

Pour reproduire tous les tests :

```powershell
npx playwright install chromium
npm run gate
npm run build
npm run smoke:packaged
```

Sous Linux CI, l’installation des dépendances système de Playwright et le mode SUID du
helper sandbox Electron sont préparés par le workflow.

## 3. ▸ What to test

Procédure destinée à une personne non technique :

1. Lancer `npm run dev` sur Windows puis Linux. La fenêtre doit apparaître en moins de
   15 secondes, afficher la page française ci-dessus et ne produire aucune erreur dans
   la console. Résultat mesuré : PASS, 4 999 ms sous Windows CI et 8 305 ms sous Linux CI.
2. Ouvrir le [run GitHub Actions de preuve](https://github.com/julienrous/bellepoule-kata-choregraphie/actions/runs/31299328181).
   Les lignes « Gate and build (windows-latest) » et « Gate and build (ubuntu-latest) »
   doivent être vertes. Résultat observé : PASS pour les deux.
3. Lancer `npm run build`, puis le binaire de la plateforme courante. Sous Windows, le
   chemin exact est `release/win-unpacked/Kata-Choregraphie-SL.exe`. Sous Linux, le build
   est dans `release/linux-unpacked/`. La même page doit apparaître et répondre sur
   `/api/health` et `/table`. Résultat observé : PASS en local Windows et dans les deux
   jobs CI.

Le checkout propre et `npm ci` ont également réussi dans chacun des deux jobs avant tout
test. Les artefacts unpacked et les captures sont attachés au run.

## 4. Écarts et questions de spécification

Deux ambiguïtés sont documentées dans [BACKLOG.md](../../BACKLOG.md) :

- **SI-001 — périmètre CI** : le document maître demande lint, tests et build sous
  Windows et Linux, alors que TESTPLAN §1.4 décrit d’abord les contrôles complets sous
  Linux seulement. La décision la plus stricte est appliquée : tout passe sur les deux OS.
- **SI-002 — runtime Node Electron** : les versions Electron maintenues embarquent Node
  24, alors que le document maître verrouille Node 22. Electron 39.8.10, qui embarque
  Node 22.22.1, est donc épinglé. Cette branche Electron est hors support amont ; une
  montée de version devra être autorisée explicitement par la spécification.

Ces deux points n’ont aucun impact sur les règles métier FFE. Aucun autre écart G0 n’est
ouvert. Les installateurs finaux NSIS, portable, AppImage et deb restent volontairement
hors périmètre : ils appartiennent à la Phase 7.
