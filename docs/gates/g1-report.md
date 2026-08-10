# Rapport de gate G1 — Moteur de règlement

Commit : `88f626a9017424533e263984279471aa2b9b3734` · Date : `2026-08-10` · OS de
vérification : Windows 11 Professionnel 64 bits `10.0.26200` en local,
`windows-latest` et `ubuntu-latest` dans GitHub Actions

- Runtime local : Node `22.23.2`, npm `10.9.8`
- Run de preuve : [CI 31361630390](https://github.com/julienrous/bellepoule-kata-choregraphie/actions/runs/31361630390)
- Jobs : [Windows](https://github.com/julienrous/bellepoule-kata-choregraphie/actions/runs/31361630390/job/93371467984) — PASS ; [Linux](https://github.com/julienrous/bellepoule-kata-choregraphie/actions/runs/31361630390/job/93371467918) — PASS

## 1. Résultat du gate

- Commande : `npm run gate`
- Installation propre préalable : `npm ci` — PASS, 547 paquets installés en 22 s.
- Lint/typecheck : PASS, 0 erreur et 0 avertissement ESLint/Prettier ; TypeScript strict
  passe dans les quatre packages.
- Vitest : `Test Files 6 passed (6) · Tests 26 passed (26)`.
- Contrats : aucune suite G2 présente, commande PASS avec
  `No test files found, exiting with code 0`.
- Playwright : `2 passed`.
- Build packagé : PASS ; aucun module natif ; exécutable Windows produit.
- Smoke développement à froid : PASS sur le port 8420 en 3 782 ms localement, 4 121 ms sous
  Linux CI et 4 970 ms sous Windows CI.
- Smoke packagé : PASS sur le port 8420 en 5 429 ms localement, 773 ms sous Linux CI et 936 ms
  sous Windows CI.
- CI : gate, build de l’application unpacked et smoke packagé PASS sous Windows et Linux.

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
Test Files  6 passed (6)
Tests       26 passed (26)
Duration    3.30s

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
built in 132ms

> @kcsl/server@0.1.0 build
> tsc -p tsconfig.build.json

> @kcsl/desktop@0.1.0 build
> vite build --config vite.config.ts

vite v8.2.1 building ssr environment for production...
157 modules transformed.
dist/main.js  1,511.72 kB │ gzip: 357.26 kB │ map: 2,057.31 kB
built in 140ms

[WebServer] Serveur local disponible sur http://127.0.0.1:8420.

Running 2 tests using 1 worker
ok 1 e2e/g0/foundations.spec.ts › G0-FND-10 table page renders non-empty French content
ok 2 e2e/g0/foundations.spec.ts › G0-FND-06 Electron loads the table through HTTP
2 passed (2.5s)
```

Les 26 tests unitaires comprennent 24 scénarios G1 rattachés aux 22 IDs stables ci-dessous
(`G1-PROF-04` et `G1-ENG-06` ont chacun deux scénarios) et les deux smokes unitaires G0.
L'absence de contrats est attendue jusqu'à la Phase 2.

### Build et smoke du vrai binaire

```text
> kata-choregraphie-sl@0.1.0 build
> npm run check:no-native && npm run build:app && npm run package:dir

> kata-choregraphie-sl@0.1.0 check:no-native
> node scripts/check-no-native.mjs
No native production dependency found.

> @kcsl/frontend@0.1.0 build
> vite build
17 modules transformed.

> @kcsl/server@0.1.0 build
> tsc -p tsconfig.build.json

> @kcsl/desktop@0.1.0 build
> vite build --config vite.config.ts
157 modules transformed.

> kata-choregraphie-sl@0.1.0 package:dir
> electron-builder --dir --config electron-builder.yml
packaging platform=win32 arch=x64 electron=39.8.10 appOutDir=release\win-unpacked
executablePath=release\win-unpacked\Kata-Choregraphie-SL.exe

> kata-choregraphie-sl@0.1.0 smoke:packaged
> node scripts/smoke-desktop.mjs packaged
Desktop packaged ready on win32 at port 8420 in 5429 ms.
```

### Matrice des tests G1

| ID          | Résultat | Preuve principale                                                                         |
| ----------- | -------: | ----------------------------------------------------------------------------------------- |
| G1-KATA-01  |     PASS | MARTIN : finale `16.0125`, affichage `16,01`                                              |
| G1-KATA-02  |     PASS | DURAND : passe oubliée `-3.125`, carton `-1`, finale `16.125`, rang 1                     |
| G1-KATA-03  |     PASS | PETIT : plancher cellule, finale `14.1`, affichage `14,10`                                |
| G1-KATA-04  |     PASS | Carton noir : élimination, aucune note calculée ni publiée                                |
| G1-KATA-05  |     PASS | Cinq sorties conservées, trois appliquées, malus `-15`, finale `14.5125`                  |
| G1-CHORE-01 |     PASS | Alpha `21.82`, Beta `21.924`, moyenne tronquée et votes                                   |
| G1-CHORE-02 |     PASS | Gamma `18.25` après `-4`, Delta `20.63`, ordre inversé                                    |
| G1-CHORE-03 |     PASS | Égalité `22.25`, N1 départage Echo devant Foxtrot                                         |
| G1-CHORE-04 |     PASS | Une seule occurrence minimale et maximale retirée, moyenne `23`                           |
| G1-CHORE-05 |     PASS | Sanctions kata et choré non validées ignorées                                             |
| G1-PROF-01  |     PASS | Round-trip JSON strict des deux profils                                                   |
| G1-PROF-02  |     PASS | Profils préchargés conformes aux valeurs publiées                                         |
| G1-PROF-03  |     PASS | Versionnage et contraintes relationnelles strictes, dont décision jury finale obligatoire |
| G1-PROF-04  |     PASS | Les valeurs éditables du profil modifient réellement le calcul                            |
| G1-ENG-01   |     PASS | Bornes kata/choré, engagement négatif admis et plafond supérieur conservé                 |
| G1-ENG-02   |     PASS | Refus métier typés et avertissement jury non bloquant                                     |
| G1-ENG-03   |     PASS | Idempotence bit à bit ; décision jury exigée après cascade indécidable                    |
| G1-ENG-04   |     PASS | Half-up, aucun arrondi intermédiaire, `tieEpsilon` exact                                  |
| G1-ENG-05   |     PASS | Tranches de secondes et pourcentages entamés                                              |
| G1-ENG-06   |     PASS | Majorité stricte, égalité rejetée, familles de vote autoritaires                          |
| G1-ENG-07   |     PASS | Repli moyenne simple sous le seuil, avec `trimmedMeanFallback`                            |
| G1-ENG-08   |     PASS | Ordre des non-classés et pénalités comparées à la bonne échelle                           |

### Captures d'écran

Sans objet : la Phase 1 livre exclusivement le moteur pur et les profils dans
`packages/shared`. Aucun écran n'est ajouté ou modifié. Les deux e2e G0 et le smoke du binaire
packagé sont restés verts pour prouver la non-régression de la coquille Electron ; ils ne sont
pas présentés comme des captures G1.

## 2. ▸ How to activate

Depuis PowerShell, se placer d'abord dans le dépôt. L'erreur `ENOENT` obtenue depuis
`C:\Users\julie` signifie seulement que ce dossier ne contient pas de `package.json`.

```powershell
Set-Location "C:\Users\julie\OneDrive\Divers\Sabre laser\bellepoule-kata-choregraphie"
git fetch origin
git checkout 88f626a9017424533e263984279471aa2b9b3734
npm ci
npm run dev
```

La fenêtre Electron doit ouvrir `http://127.0.0.1:8420/table`, ou le premier port disponible
jusqu'à 8430. G1 ne fournit pas encore d'écran d'édition ou de saisie du moteur.

Pour reproduire le gate et le build :

```powershell
npm run gate
npm run build
npm run smoke:packaged
```

Le binaire Windows se trouve à
`release\win-unpacked\Kata-Choregraphie-SL.exe`. Le moteur et ses profils sont exportés depuis
`packages/shared/src/rules/index.ts` ; les exemples exécutables sont dans
`packages/shared/tests/rules`.

## 3. ▸ What to test

### Vérification manuelle 1 — recalcul indépendant de MARTIN

- **Faire** : ouvrir une calculatrice et reprendre les moyennes des trois juges.
- **Saisir** :

  ```text
  Technique = (68.5 + 69.75 + 67.25) / 3 = 68.5
  Engagement J1 = 122 × 25 / 160 = 19.0625
  Engagement J2 = 130 × 25 / 160 = 20.3125
  Engagement J3 = 114 × 25 / 160 = 17.8125
  Engagement moyen = 19.0625
  Combiné = 68.5 + 19.0625 = 87.5625
  Après sortie = 87.5625 − 5 = 82.5625
  Conversion = 82.5625 / 5 = 16.5125
  Après carton jaune = 16.5125 − 0.5 = 16.0125
  ```

- **Succès si** : le résultat exact est `16.0125` et l'affichage half-up est `16,01`, comme
  `G1-KATA-01`. Résultat observé : PASS.

### Vérification manuelle 2 — relecture croisée FFE

- **Faire** : ouvrir les trois sources officielles et comparer les champs des profils par défaut.
- **Saisir** : les six sondages suivants.

| Profil | Valeur du profil                                              | Source officielle                                                                                                                                     | Résultat |
| ------ | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | -------: |
| Kata   | Retraits `-1.5/-1/-0.5/-0.5/-0.25`                            | [Corpus d'évaluation technique, grille Brique, p. 2](https://www.ffescrime.fr/wp-content/uploads/2025/12/Sabre-Laser-Corpus-Evaluation-Technique.pdf) |     PASS |
| Kata   | Technique `/75`, engagement `/25`, total `/100` puis `/20`    | [Livret 5, §VI.b–VI.e, p. 11–13](https://www.ffescrime.fr/wp-content/uploads/2024/09/Livret5_EpreuveTechnique_v.Juin25-FR.pdf)                        |     PASS |
| Kata   | Jury national 3–6, régional 2–4                               | [Livret 5, §VII.c, p. 14](https://www.ffescrime.fr/wp-content/uploads/2024/09/Livret5_EpreuveTechnique_v.Juin25-FR.pdf)                               |     PASS |
| Choré  | Classes `0.8/0.9/1.0`, N1 sur 10 coefficient 2                | [Livret 4, §4.4.1, p. 14](https://www.ffescrime.fr/wp-content/uploads/2024/09/Livret4_CombatChoregraphie_v.Sept25-FR.pdf)                             |     PASS |
| Choré  | NFJ/NFP, majorité et carton vert `+0.5`                       | [Livret 4, §4.4.3, p. 16–17](https://www.ffescrime.fr/wp-content/uploads/2024/09/Livret4_CombatChoregraphie_v.Sept25-FR.pdf)                          |     PASS |
| Choré  | Jury national 6–8, régional 2–4, extrêmes retirés au national | [Livret 4, §5.2, p. 20](https://www.ffescrime.fr/wp-content/uploads/2024/09/Livret4_CombatChoregraphie_v.Sept25-FR.pdf)                               |     PASS |

- **Succès si** : les six valeurs sont identiques au document cité. Résultat observé : 6/6 PASS.

### Vérification manuelle 3 — cinq zones grises

- **Faire** : depuis la racine du dépôt, copier-coller la commande suivante. Elle exécute les
  preuves versionnées qui dupliquent les profils, appliquent les modifications et recalculent ou
  valident le schéma :

  ```powershell
  npx vitest run --config vitest.config.ts packages/shared/tests/rules/profiles.test.ts packages/shared/tests/rules/kata.test.ts packages/shared/tests/rules/engine.test.ts
  ```

  Résultat observé : `Test Files 3 passed (3)`, `Tests 19 passed (19)`.

  Puis copier-coller ce contrôle indépendant de sérialisation K10 :

  ```powershell
  npx tsx -e "import { KATA_2025_2026_PROFILE, exportRulesProfile, importRulesProfile } from './packages/shared/src/rules/index.ts'; const before=KATA_2025_2026_PROFILE.components.map(({id,runId})=>({id,runId})); const after=importRulesProfile(exportRulesProfile(KATA_2025_2026_PROFILE)).components.map(({id,runId})=>({id,runId})); console.log(JSON.stringify({before,after,identical:JSON.stringify(before)===JSON.stringify(after)},null,2));"
  ```

  Résultat observé : les mappings `technical/run1` et `engagement/run2` sont identiques avant et
  après l'export/import ; `identical: true`.

- **Saisir** : les paramètres et mutations ci-dessous sur les fixtures canoniques.

| Zone | Champ et modification                                                                                 | Effet mesuré                                                                   |
| ---- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| K2   | `units.cells[cell2].passCount : 6 → 4` dans le profil de compétition                                  | Une passe oubliée vaut `-12.5 / 4 = -3.125` ; DURAND termine à `16.125`        |
| K4   | `components[engagement].normalization : scaleToWeight → none`, poids `160`, total `235`               | Une feuille d'engagement au maximum vaut `160` ; finale MARTIN `45.7`          |
| C9   | `vote.majority : strictOverHalf`, électorat de sept puis de quatre                                    | `4/7` est adopté ; `3/7` et l'égalité `2/2` sont rejetés                       |
| C12  | `judging.trimmedMeanMinJury : 4`, jury de trois                                                       | Repli en moyenne simple à `22.25` avec avertissement `trimmedMeanFallback`     |
| K10  | Export/import du mapping `technical/run1`, `engagement/run2`, puis mutation `technical : run1 → run2` | Mapping supporté préservé à l'identique ; mapping inexécutable refusé (SI-013) |

- **Succès si** : les quatre premières valeurs configurent effectivement le calcul ou la décision
  ; le mapping K10 supporté survit à la sérialisation et le mapping inexécutable est refusé
  explicitement. Résultat observé : 5/5 PASS.

## 4. Écarts à la spec

Aucun autre écart n'a été identifié pendant G1. Les ambiguïtés rencontrées sont consignées sous
`BACKLOG.md` → **Spec issues**, SI-003 à SI-019, et les annexes autoritaires ont été alignées dans
le même commit que les tests. Décisions principales :

| Issues           | Choix retenu et raison                                                                                                                                                                                                                          |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SI-003 à SI-005  | Le contexte de phrases/jury est explicite ; résultats et erreurs sont typés ; lorsqu'il est fourni, `count` snapshoté est autoritaire pour les formules chrono. L'adaptateur G2 devra toujours le fournir.                                      |
| SI-006           | `invalidClaim` et le hors-sujet DT restent soumis au vote. Ce choix dérogeait au texte annexe initial mais suit la règle FFE : une pénalité requiert la majorité et le DT agit en accord avec le jury. SPEC et TESTPLAN sont désormais alignés. |
| SI-007 à SI-009  | Les zones grises ont un propriétaire explicite ; sanctions custom typées par couleur ; import/migration et relations de profil refusent les configurations inexécutables couvertes par G1-PROF-03.                                              |
| SI-010 et SI-011 | Égalités comparées à la bonne échelle, décision jury finale obligatoire ; `eligibleVoterCount`, prioritaire mais optionnel en G1, devra toujours être snapshoté par G2 pour une majorité déterministe.                                          |
| SI-012           | Rôles « par club » et guides descriptifs restent explicitement à intégrer en Phase 3, sans valeur silencieuse en G1.                                                                                                                            |
| SI-013           | Le mapping K10 est sérialisé ; un mapping incompatible avec les feuilles v1 est refusé plutôt qu'ignoré.                                                                                                                                        |
| SI-014 et SI-015 | L'adaptateur G2 convertira les indices réseau 0-based en indices moteur 1-based et validera les connexions dans l'ordre propre au compétiteur.                                                                                                  |
| SI-016 et SI-017 | IDs de sanctions uniques globalement ; `custom` réservé ; un critère optionnel hors dénominateur ne peut dépasser le poids de composante.                                                                                                       |
| SI-018 et SI-019 | Une carte à effet formule conserve l'identité et la famille de vote de la carte ; G2 interdira le doublage d'une même violation temporelle snapshotée.                                                                                          |

Aucun code de BellePoule Modern ou d'un autre projet n'a été copié ou adapté.
