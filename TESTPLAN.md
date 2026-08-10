# TESTPLAN.md — Kata-Choregraphie-SL

Ce document est **l'autorité sur « terminé ou pas »** (agent.md §2). Il traduit chaque gate
G0→G7 du plan de phases (agent.md §5) en critères EXÉCUTABLES. Un gate est passé quand TOUS
ses tests sont verts, TOUTE la suite des gates précédents est verte (zéro régression), et les
vérifications manuelles du gate sont cochées. Rien d'autre ne compte. En cas de conflit :
agent.md > SPEC-RULES.md / PROTOCOL.md / DESIGN.md > ce document.

---

## Table des matières

1. Principes
   - 1.1 La boucle rouge → recode
   - 1.2 Interdictions absolues
   - 1.3 Zéro régression : toute la suite à chaque gate
   - 1.4 Les tests vivent dans le repo et tournent en CI
   - 1.5 Conventions de nommage et d'outillage
2. Gates G0 → G7
   - 2.0 Gate G0 — Fondations
   - 2.1 Gate G1 — Moteur de règlement
   - 2.2 Gate G2 — Serveur & protocole
   - 2.3 Gate G3 — Front table de marque
   - 2.4 Gate G4 — Front juges & président, mode Kata
   - 2.5 Gate G5 — Mode Chorégraphie
   - 2.6 Gate G6 — Exports, écran public & confort
   - 2.7 Gate G7 — Packaging & durcissement
3. Suite de résilience transverse (RES)
4. Données de test canoniques
5. Rapport de gate (format exact)

---

## 1. Principes

### 1.1 La boucle rouge → recode (agent.md §6, rappelée ici car c'est TA discipline)

Pour chaque tâche : (1) relis la section d'annexe qui la régit ; (2) écris ou complète
D'ABORD les tests du critère visé (ce document te donne les cas et les valeurs attendues) ;
(3) code jusqu'à vert — **tant qu'un test échoue, tu recodes** ; (4) relance TOUTE la suite ;
(5) vérifie dans l'app réelle ; (6) commit + push, jamais avec une suite rouge. « Terminé »
signifie terminé ET vérifié par exécution — jamais par déclaration.

### 1.2 Interdictions absolues

1. **Interdit de désactiver un test** : aucun `.skip`, `.only`, `xit`, `xdescribe`,
   `test.todo`, `test.fixme` dans le repo (vérifié par le méta-test G0-FND-07, qui tourne à
   chaque gate). Vitest est configuré `allowOnly: false`, Playwright `forbidOnly: true`.
2. **Interdit d'affaiblir une assertion pour passer** : les notes se comparent avec
   `toBeCloseTo(x, 9)` (tolérance 1e-9, SPEC-RULES.md §2.7) — jamais moins de décimales ;
   une chaîne attendue ne devient jamais un `toContain` partiel pour masquer un écart.
3. **Interdit de gonfler un timeout pour masquer une lenteur** : timeouts par défaut
   (Vitest 5 s par test, Playwright 30 s par test). Toute élévation ponctuelle exige un
   commentaire `// timeout raised: <raison mesurée>` et ne compense JAMAIS une attente
   passive (utiliser les hooks de test : temps injectables §2.2, saisie manuelle des
   chronos T24 — jamais de `sleep` de la durée réelle d'une performance).
4. **Interdit de contourner** : pas de mock du moteur dans les tests e2e, pas de seed
   d'état par écriture directe du fichier JSON quand une commande du protocole existe
   (le seed passe par les commandes — c'est aussi un test du protocole).
5. Un test flaky est un bug : il se corrige (cause racine), il ne se re-lance pas en boucle.

### 1.3 Zéro régression : toute la suite à chaque gate

À chaque gate GN, la commande `npm run gate` exécute : lint + typecheck + **tous** les tests
unitaires + **tous** les tests de contrat + **tous** les e2e + golden-files des gates 0..N.
Un seul rouge = gate non passé. La suite de résilience transverse (§3) tourne intégralement
à chaque gate à partir de G2.

### 1.4 Les tests vivent dans le repo et tournent en CI

- Tout test de ce document est un fichier versionné du monorepo. Aucun test « manuel
  automatisable » : si un script peut le vérifier, un script le vérifie.
- `.github/workflows/ci.yml` exécute lint + typecheck + unit + contract + e2e (Linux) et
  build (Windows + Linux) à **chaque push**. Les golden-files (G6) et smokes de packaging
  (G7) s'y ajoutent à leurs gates. Un push avec CI rouge est interdit (agent.md §6).
- Emplacements imposés :
  - `packages/shared/tests/` — unitaires moteur + profils (G1).
  - `packages/server/tests/contract/` — tests de contrat protocole (G2), avec le client
    simulé de référence `packages/server/tests/helpers/sim-client.ts` (implémente HELLO,
    outbox §5.2, backoff §5.4 de PROTOCOL.md — c'est un client NORMATIF : il suit le
    protocole à la lettre).
  - `e2e/` — Playwright, un dossier par gate (`e2e/g3/`, `e2e/g4/`…).
  - `packages/shared/tests/fixtures/canonical.ts` — le jeu de données canonique (§4),
    source unique importée par les unitaires, les tests de contrat et le seed e2e.
  - `tests/golden/` — fichiers golden des exports (G6), commités après vérification
    manuelle octet par octet.

### 1.5 Conventions de nommage et d'outillage

- **Identifiant stable** : `G<gate>-<AREA>-<NN>` (AREA ∈ FND, KATA, CHORE, PROF, ENG, PS,
  SRV, E2E, EXP, PKG, A11Y) ; suite transverse : `RES-<NN>`. L'identifiant apparaît en
  préfixe du titre du test : `test('G1-KATA-01 kata_full_three_judges — final 16.0125', …)`.
  Les noms de tests issus de SPEC-RULES.md §6 sont repris **verbatim** (snake_case).
- Code des tests en anglais, messages d'assertion en anglais ; seules les chaînes d'UI
  attendues sont en français (elles SONT le produit).
- Sélecteurs e2e : `data-testid` kebab-case anglais obligatoire sur tout élément ciblé par
  un test (`data-testid="validate-scoresheet"`), jamais de sélecteur par texte seul pour
  les actions (le texte français est asserté séparément, comme contenu).
- Scripts npm imposés : `npm run lint`, `npm run typecheck`, `npm run test:unit`,
  `npm run test:contract`, `npm run test:e2e`, `npm run test:golden` (à partir de G6),
  `npm run gate` (tout, dans cet ordre).
- Hooks de test serveur (actifs uniquement si `NODE_ENV === 'test'`, sans effet sinon —
  vérifié par G2-SRV-01) :
  - timings injectables : options `{ pingIntervalMs, presenceTimeoutMs, clientWatchdogMs }`
    (défauts de production 5000/12000/12000 assertés par G2-SRV-09) ;
  - injection de crash : env `KCSL_TEST_CRASH_POINT` ∈ `after-journal-before-snapshot` |
    `mid-snapshot-before-rename` → le process s'envoie `SIGKILL` au point exact (simule le
    kill -9 de PS-8 de façon déterministe) ;
  - horloge injectable : env `KCSL_TEST_NOW` (instant gelé) → TOUS les exports l'utilisent
    pour toute date « de génération » (XML `DateFichierXML`, xlsx created/modified, PDF
    `CreationDate`, JSON `date_validation`) ; les goldens de G6 sont générés ET comparés
    sous cette horloge gelée.

---

## 2. Gates G0 → G7

### 2.0 Gate G0 — Fondations

#### (a) Tests automatisés

| ID | Comportement testé | Résultat attendu |
|---|---|---|
| G0-FND-01 | `npm ci && npm run lint` sur clone frais | 0 erreur, 0 warning ESLint/Prettier |
| G0-FND-02 | `npm run typecheck` — TS `strict` sur les 4 packages, `shared` importé en source par alias de paths (pas de project references) | 0 erreur ; la config vérifie `"strict": true` partout |
| G0-FND-03 | Vitest opérationnel : un test trivial par package `shared` et `server` | 2 tests verts ; sortie `Test Files 2 passed` |
| G0-FND-04 | Serveur : `GET http://127.0.0.1:8420/` | `302` → `/table` ; `GET /table` → `200` HTML ; `GET /api/health` → `200 { ok: true, port: 8420 }` |
| G0-FND-05 | Repli de port : un listener occupe 8420, le serveur démarre | il sert sur 8421 ; `/api/health` répond `port: 8421` ; scan borné à 8430 (8421-8430 tous occupés → erreur explicite en français) |
| G0-FND-06 | Coquille Electron (Playwright `_electron.launch`) | la BrowserWindow charge une URL commençant par `http://127.0.0.1:` et finissant par `/table` — jamais `file://` |
| G0-FND-07 | Méta-test anti-triche : grep sur `packages/**/tests/**` et `e2e/**` | 0 occurrence de `.only`, `.skip`, `xit(`, `xdescribe(`, `test.todo`, `test.fixme` ; `allowOnly:false` et `forbidOnly:true` présents dans les configs |
| G0-FND-08 | Fichiers d'appui (agent.md §8) | `README.md`, `BACKLOG.md` (sections « v2 » pré-remplie, « Spec issues », « Code provenance »), `.github/workflows/ci.yml`, `release.yml` existent ; **aucun fichier `LICENSE`** (décision 10 — le test asserte son ABSENCE) |
| G0-FND-09 | Aucune dépendance native : `scripts/check-no-native.mjs` scanne l'arbre de production | 0 paquet avec `binding.gyp` / `node-gyp` / `prebuild` ; le script tourne en CI et échoue le build sinon |
| G0-FND-10 | Playwright opérationnel : smoke e2e qui ouvre `http://127.0.0.1:8420/table` | la page rend un contenu non vide ; capture d'écran archivée |

#### (b) Vérifications manuelles (max 5)

1. `npm run dev` sur Windows ET Linux : la fenêtre Electron s'ouvre en < 15 s — succès si la page servie s'affiche sans erreur console.
2. Le run GitHub Actions du commit de gate est vert sur les deux OS (lint+test+build).
3. `npm run build` produit un binaire de dev lançable à la main sur l'OS courant.

#### (c) Définition de fini

G0 est vert quand un clone frais s'installe, linte, type-check, teste et build sur Windows
et Linux en CI, et que la coquille Electron sert sa page par HTTP sur le port 8420 (repli
8421-8430), sans fichier LICENSE et sans module natif.

---

### 2.1 Gate G1 — Moteur de règlement (`packages/shared`)

Chaque exemple numérique de SPEC-RULES.md §6 est un test unitaire Vitest **nommé verbatim**,
alimenté par les fixtures canoniques (§4). Toutes les assertions numériques :
`toBeCloseTo(x, 9)`. Les valeurs ci-dessous sont EXACTES (SPEC-RULES.md fait foi).

#### (a) Tests automatisés

**Exemples kata (SPEC-RULES.md §6.1–6.3, §6.7) :**

| ID | Test (nom verbatim) | Résultats attendus exacts |
|---|---|---|
| G1-KATA-01 | `kata_full_three_judges` (MARTIN Léa, national, jury 3, 5 connexions déclarées, max engagement 160) | technique par juge **[68.5, 69.75, 67.25]**, moyenne **68.5** ; engagement par juge **[19.0625, 20.3125, 17.8125]**, moyenne **19.0625** ; combiné **87.5625** ; après malus sortie −5 : **82.5625** ; /20 : **16.5125** ; après carton jaune −0,5 : **16.0125** ; affichage **« 16,01 »** |
| G1-KATA-02 | `kata_missed_pass` (DURAND Hugo, C2 à 4 passes, passe 3 oubliée par les 3 juges, 0 connexion, max 150) | technique **[69.375, 69.125, 68.875]**, moyenne **69.125** ; engagement **[16.5, 17, 16]**, moyenne **16.5** ; combiné **85.625** ; /20 : **17.125** ; après carton rouge −1 : **16.125** ; affichage **« 16,13 »** ; classement du couple : **1er DURAND (16.125), 2e MARTIN (16.0125)** ; le test vérifie les DEUX effets indépendants de l'oubli (−3.125 sur la passe ET −1 carton), sans double application |
| G1-KATA-03 | `kata_cell_floor_zero` (PETIT Yann, régional, jury 2) | J1/C2 = **0** (pas −1 : 13,5 pts de retraits ne débordent pas) ; J2/C2 = **0.75** ; technique **[55.25, 57.25]**, moyenne **56.25** ; engagement **[13.5, 15]**, moyenne **14.25** ; combiné **70.5** ; finale **14.1** ; affichage **« 14,10 »** |
| G1-KATA-04 | `kata_black_card_eliminates` (fixture 6.1 + carton noir validé) | `status === 'eliminated'` ; aucun score publié pour MARTIN ; classement recalculé sans elle (DURAND 1er) ; MARTIN listée après les classés, sans rang |
| G1-KATA-05 | `kata_area_exit_cap` (fixture 6.1, 5 sorties d'espace validées) | malus appliqué **−15** (3 max, pas −25) ; combiné 87.5625 − 15 = **72.5625** ; finale **14.5125** (« 14,51 » sans les autres pénalités) ; les 5 occurrences restent dans les entrées (l'audit garde tout) |

**Exemples choré (SPEC-RULES.md §6.4–6.7) :**

| ID | Test (nom verbatim) | Résultats attendus exacts |
|---|---|---|
| G1-CHORE-01 | `choreo_national_trimmed_mean` (duel, national, jury 7 — équipes Alpha et Beta) | Alpha : NFJ **[24.0, 23.2, 25.0, 24.0, 22.9, 27.5, 20.9]** ; moyenne tronquée (élimine 27.5 et 20.9, UNE occurrence chacune) = **23.82** ; `overDuration` mesure 12 s → **−2** (vote 5/7 adopté (5>3)) ; carton jaune voté 4/7 adopté (4>3) → **−0.5** ; carton vert voté 5/7 adopté (5>3) → **+0.5** ; NFP = **21.82**. Beta : NFJ **[21.8, 22.13, 21.91, 24.13, 19.22, 22.3, 21.48]** ; tronquée = **21.924** ; carton vert voté 3/7 → **rejeté** (`strictOverHalf` : 3 ≤ 3) ; NFP = **21.924**. Classement : **1er Beta (« 21,92 »), 2e Alpha (« 21,82 »)** |
| G1-CHORE-02 | `choreo_regional_opposition_penalty` (bataille, régional, jury 3 — Gamma et Delta) | Gamma : NFJ **[22.25, 22.45, 22.05]**, moyenne simple **22.25** ; opposition 138/300 = 46 %, requis 50 % → mesure 4,0 → **−4** (vote 2/3 adopté) ; NFP **18.25**. Delta : moyenne **20.63**, P = 0, NFP **20.63**. Classement : **1er Delta, 2e Gamma** (la pénalité inverse l'ordre des moyennes) |
| G1-CHORE-03 | `choreo_tiebreak_cascade` (duel, régional, jury 2 — Echo et Foxtrot) | Echo NFP **22.25** (NFJ 22.6, 21.9) ; Foxtrot NFP **22.25** (22.77, 21.73) ; égalité à `tieEpsilon` près → cascade : `noPenalty` non discriminant, `hasBonus` non discriminant, `componentScore n1` : Echo **16.375** vs Foxtrot **16.0** → **1er Echo** ; TOUTE entrée dont le rang a été décidé par la cascade (Echo ET Foxtrot) porte le motif de départage `{ critere: 'componentScore:n1', detail: '16,375 vs 16,0' }` — valeurs comparées dans l'ordre du classement, gagnant d'abord (SPEC-RULES.md §7.4) |
| G1-CHORE-04 | `choreo_trimmed_mean_tie_values` | NFJ [20, 22, 22, 23, 24, 24, 25] → retire UNE occurrence de 25 et UNE de 20 → moyenne (22+22+23+24+24)/5 = **23** |
| G1-CHORE-05 | `choreo_unvalidated_penalty_ignored` | pénalité votée OUI mais `validatedByPresident: false` → NFP **inchangée** (idem pour un malus kata non validé) |
| G1-PROF-01 | `profile_roundtrip` | export JSON → import → objet strictement égal (Zod + deep equal) pour les DEUX profils par défaut |

**Profils et contrats moteur (SPEC-RULES.md §2, §3.3, §4, §5) :**

| ID | Comportement testé | Résultat attendu |
|---|---|---|
| G1-PROF-02 | Profils préchargés conformes | « Kata 2025-2026 » : 5 retraits **[−1.5, −1, −0.5, −0.5, −0.25]** (ids `form`, `bladePath`, `posture`, `coordination`, `placement`), 6 cellules `equalShare 75`, malus `missedSalute` −10 / `areaExit` −5 max 3, carton « Sabre laser qui cogne au sol » `enabled: false`, jury national 3-6 / régional 2-4, `finalScale.divideBy: 5`. « Chorégraphie 2025-2026 » : classes 0.8/0.9/1.0, N1 échelons 1/2/3 et 2/3/4, N2 pas 0.25, jury national 6-8 `trimmedMean`, régional 2-4 `mean`, `greenCard` +0.5 max 1 (paramètre modifiable C15, valeur initiale 1), `votedEvents: ['cards','formulaPenalties','bonuses']`, `exemptCardIds: []` : `invalidClaim` et le malus DT « hors sujet » restent soumis à la majorité (§8 C11, SI-006) |
| G1-PROF-03 | Versionnage et schéma relationnel strict | `schemaVersion` supérieur refusé avec message français explicite ; version inférieure → migration (v1 : identité) ; `builtin: true` sur les deux profils par défaut ; refus des clés inconnues, mappings de passage inexécutables, domaines de critères dont le max est inatteignable, catégorie incompatible avec le mode, timing supplémentaire/orphelin (kata exactement `run1+run2`, choré exactement `performance`, chaque run couvert), ids de critères dupliqués dans un même canal de feuille N1/N2, cascade sans exactement un `juryDecision` final, règle d'opposition impossible, créneau plus court que la performance, carton noir non éliminatoire, couleur/échelle de carton-formule incohérente, ids de sanctions globaux dupliqués ou `custom`, et `optionalCriteria` choré sans donnée compatible |
| G1-PROF-04 | Zone grise = paramètre : éditer `deductions[form].value` à −2 dans un profil dupliqué, recalculer G1-KATA-01 | le résultat change en conséquence — preuve que la valeur réglementaire évaluée vient du profil et n'est pas codée en dur. Deux grilles kata compatibles peuvent partager `run2`, avec critères disjoints et un seul propriétaire des connexions, et modifient effectivement le calcul. `appliesOnlyWhenDeclared:false`, `countsInMax:false`, `normalization:'none'` et un id spécial comme `__proto__` sont exécutés sans champ ignoré ni dépassement de poids. Les autres entrées représentables sont couvertes par les tests de schéma/comportement ; les contraintes structurelles et domaines propriétaires explicités au registre §8 sont vérifiés selon G1(b)-3. |
| G1-ENG-01 | Invariants de bornes (SPEC-RULES.md §3.3.1-2) | `technical ∈ [0, 75]` ; l'engagement n'a PAS de plancher (une feuille toutes connexions à −1 produit un engagement négatif accepté) mais reste ≤ `weight` même avec `countsInMax:false` ; `phraseRaw ∈ [0,10]`, `n1 ∈ [0,20]`, `n2 ∈ [0,10]`, `nfj ∈ [0,30]` ; une ancre de connexion reste valide lorsque l'ordre individuel place `cell6` avant la dernière position |
| G1-ENG-02 | Refus typés (§3.3.5) et avertissements | erreur typée (pas un throw générique) pour : sheet non `validated`, `cellId`/`phraseIndex` inconnu, critère hérité mais absent en propre, valeur hors échelle (engagement 11), pas non conforme (N2 à 1.3), run chrono absent de la catégorie, opposition sans performance ou supérieure à elle, ou `customLabel`/`customValue` injecté sur une sanction catalogue ; jury hors bornes (kata national à 7 juges) → le moteur CALCULE quand même et le résultat porte `warnings: ['jurySizeOutOfBounds']` (avertissement non bloquant, pas d'erreur) |
| G1-ENG-03 | Idempotence bit à bit (§3.3.4) | deux appels `computeCompetitorResult` mêmes entrées → `deepStrictEqual` ; idem `computeRanking` avec la même décision jury ; sans décision après échec complet de la cascade → erreur typée `MISSING_JURY_DECISION`, jamais un ordre par identifiant technique |
| G1-ENG-04 | Arrondi (§2.7) | `formatScore(16.125) === '16,13'` (halfUp), `formatScore(14.1) === '14,10'`, `formatScore(21.924) === '21,92'` ; AUCUN arrondi intermédiaire (l'engagement moyen 19.0625 traverse le pipeline non arrondi) ; `computeRanking` traite un écart de `0.5e-9` comme une égalité résolue par la cascade, mais un écart de `1e-9` par la note |
| G1-ENG-05 | Pénalités-formule (tranches/pourcents ENTAMÉS) | `overDuration` : 0 s → 0 ; 1 s → −1 ; 10 s → −1 ; 11 s → −2 ; 12 s → −2 ; 21 s → −3. `missingOpposition` : 0 → 0 ; 0,3 → −1 ; 4,0 → −4. `underDuration` : même formule que `overDuration` |
| G1-ENG-06 | Vote `strictOverHalf` côté moteur | `{yes:4, no:3}` → appliqué ; `{yes:3, no:4}` → ignoré ; `{yes:2, no:2}` (égalité) → ignoré |
| G1-ENG-07 | Garde-fou moyenne tronquée | profil édité (national min 2, `trimmedMean`), jury 3 < `trimmedMeanMinJury` 4 → repli `mean` + drapeau d'avertissement dans le résultat |
| G1-ENG-08 | Statuts, ordre des non-classés et échelle du départage | `ranked` triés par note ; puis, sans rang : abandons, forfaits, éliminés — dans CET ordre. `lowestPenaltyPoints` compare l'impact nominal ramené à la note finale (`combined` divisé par `finalScale`, puis pénalités `final`), même si un plancher a écrêté le score affiché : −5 sur /100 vaut −1 sur /20 et l'emporte sur −2 final. |

#### (b) Vérifications manuelles (max 5)

1. Recalcul À LA MAIN (calculatrice) d'un exemple au choix parmi 6.1-6.6 — succès si identique au test au centime près.
2. Relecture croisée des deux profils par défaut contre Livret 5/Corpus et Livret 4 (3 valeurs sondées chacun) — succès si chaque valeur cite la bonne source.
3. Sonder 5 entrées du registre des zones grises (SPEC-RULES.md §8) : toute valeur représentable par le schéma v1 correspond à un champ éditable et modifie ou configure le calcul. Pour K10, vérifier que le mapping FFE supporté est sérialisé et qu'un mapping incompatible avec la forme v1 des feuilles est refusé explicitement (SI-013), jamais ignoré. C10/C14 et G1/G2 sont vérifiés dans leur domaine propriétaire indiqué par le registre, pas artificiellement dans `RulesProfile`.

#### (c) Définition de fini

G1 est vert quand le moteur pur reproduit à 1e-9 près CHAQUE exemple chiffré de
SPEC-RULES.md §6, refuse proprement toute entrée invalide, et que les deux profils par
défaut passent le round-trip JSON — sans aucune valeur réglementaire en dur.

---

### 2.2 Gate G2 — Serveur & protocole (`packages/server`)

Les scénarios PS-1 à PS-8 de PROTOCOL.md §9 sont rejoués **tels quels** par des clients Node
simulés (`sim-client.ts`, §1.5) contre un serveur réel démarré sur un port éphémère. Les
coupures réseau sont simulées par destruction de socket sans close-frame ; le kill -9 par
`KCSL_TEST_CRASH_POINT` (§1.5). Chaque scénario asserte EXACTEMENT les assertions listées en
fin de scénario dans PROTOCOL.md.

#### (a) Tests automatisés

**Tests de contrat (un fichier par scénario) :**

| ID | Scénario | Assertions exécutables (PROTOCOL.md §9) |
|---|---|---|
| G2-PS-01 | PS-1 Appairage nominal par QR | WELCOME `slotId:null` puis CLAIM_SLOT → ACK + STATE ; le fichier de session contient la liaison (`judge-2`, token) ; `displayName` « Camille » dans `slots` |
| G2-PS-02 | PS-2 Saisie kata run 1 avec undo | 4 lignes de journal exactement (c-10..c-13, pas c-14) ; feuille finale à 0 retrait ; `revision` finale 44 ; `NOTHING_TO_UNDO` n'incrémente pas ; `value` snapshotée (1.5) dans la Deduction |
| G2-PS-03 | PS-3 Coupure wifi + rejeu outbox | exactement UN retrait `cell-3/pass 0` après rejeu ; aucune nouvelle ligne de journal au rejeu ; re-ACK à la révision courante (47) ; présence `connected:false` puis `true` diffusée |
| G2-PS-04 | PS-4 Changement de tablette (force) | `SLOT_TAKEN` sans force ; avec `force:true` : liaison remplacée, ancien token → `INVALID_TOKEN`, ancienne connexion → `SLOT_REVOKED` + fermeture ; feuille draft du slot intacte |
| G2-PS-05 | PS-5 Carton table → validation président | proposition `status:'proposed'` diffusée ; après RESOLVE_PROPOSAL : `validated` ; le moteur appliqué à l'état produit **−1 × 2** sur la note /20 ; rejeu du RESOLVE (même cmdId) dédupliqué |
| G2-PS-06 | PS-6 Vote carton vert, juge déconnecté | électorat = 5 (les 5 slots juges LIÉS ; le président ne vote pas, `vote.presidentVotes: false` par défaut) ; 4 pour > floor(5/2)=2 → clôture `accepted` → statut `awaiting-president` ; le président VALIDE (P1) → `validated` ; PenaltyEntry green `origin:'vote'` ; bulletin tardif de judge-4 → `VOTE_NOT_OPEN`, l'outbox du sim-client purge l'entrée |
| G2-PS-07 | PS-7 Correction post-validation | juge sur feuille validée → `SHEET_VALIDATED` ; CORRECT_SCORE table : feuille reste `validated`, valeur 9 posée, `corrections[]` contient motif non vide, ligne de journal avec le patch complet |
| G2-PS-08 | PS-8 kill -9 pendant l'écriture + reprise | crash injecté `mid-snapshot-before-rename` : au redémarrage le snapshot original (rev 130) est intact, le `.tmp` orphelin supprimé, le journal rejoué → rev 131, `endedAtMs` IDENTIQUE à l'avant-crash (rejoué avec l'`atMs` de la ligne de journal) ; LRU cmdId reconstruit → rejeu de c-70 re-ACKé sans ré-application ; WELCOME réinitialise la base de révision du client |

**Serveur, pipeline, invariants :**

| ID | Comportement testé | Résultat attendu |
|---|---|---|
| G2-SRV-01 | Pipeline canonique §1.3, dans l'ordre | message non-Zod → `MALFORMED_MESSAGE` sans incrément de révision ; CMD avant HELLO → `NOT_AUTHENTICATED` ; commande refusée ni journalisée ni dédupliquée ; commande acceptée → journal (fsync) PUIS snapshot PUIS ACK PUIS STATE broadcast à TOUS (émetteur inclus) ; les hooks de test sont inertes hors `NODE_ENV=test` |
| G2-SRV-02 | Authentification/rôles | HELLO `role:'table'` depuis une adresse non-loopback → `ROLE_FORBIDDEN` ; toute CMD du rôle `public` → `ROLE_FORBIDDEN` ; `PROTOCOL_VERSION_MISMATCH` sur mauvaise version, connexion laissée ouverte (re-HELLO possible) |
| G2-SRV-03 | Matrice rôle × commande §4.7, exhaustive | test paramétré : CHAQUE `kind` du catalogue × chaque rôle → conforme à la matrice (✔ accepté ou précondition suivante, — → `ROLE_FORBIDDEN`) |
| G2-SRV-04 | Déduplication §5.1 | LRU 2000 cmdId ; cmdId connu → re-ACK révision courante, zéro ré-application ; une commande REFUSÉE peut être ré-émise (pas dans le LRU) |
| G2-SRV-05 | Révision | +1 exactement par broadcast, jamais deux fois la même ; ERROR n'incrémente pas ; changement de présence incrémente + broadcast mais N'EST PAS journalisé |
| G2-SRV-06 | Invariants d'état §3.3 (1-8) | au plus un vote `open` ; au plus un passage `running` ; `order` permutation compacte par run ; feuille `validated` intouchable hors T28 ; carton noir validé ⇒ entité `eliminated` ; mode kata ⇒ `teams=[]`, choré ⇒ `competitors=[]` et `run2` `pending` ; slots = judgesCount + président ; T3 refuse de réduire judgesCount si slot excédentaire lié (`BAD_STATE`) |
| G2-SRV-07 | Persistance §4.3 agent.md | écriture atomique (tmp+fsync+rename) vérifiée par inspection ; snapshot corrompu → LOAD_COMPETITION `UNKNOWN_TARGET` avec message français ; rotation : N snapshots horodatés conservés, le plus ancien purgé |
| G2-SRV-08 | Crash `after-journal-before-snapshot` | reprise : journal rejoué par-dessus le dernier snapshot valide, état final identique au réducteur direct (déterminisme), aucun doublon |
| G2-SRV-09 | Heartbeat/présence §5.3 (timings injectés) | PING périodique ; sans PONG au-delà du timeout → `connected:false` + broadcast ; PONG → `lastSeenMs` rafraîchi SANS broadcast ; constantes de prod = 5000/12000/12000 ms (test dédié) |
| G2-SRV-10 | Reconnexion & resync §5.5 | HELLO+token → WELCOME avec snapshot complet et reprise du slot ; `RESYNC` → STATE au seul demandeur ; client : STATE de révision ≤ dernière rendue ignoré |
| G2-SRV-11 | Code d'accès §2.2 | format 6 caractères de l'alphabet `ABCDEFGHJKMNPQRSTUVWXYZ23456789` ; REGENERATE_ACCESS_CODE : ancien code → `INVALID_ACCESS_CODE`, tokens émis restent valides, re-WELCOME envoyé aux SEULS clients table (unique commande à re-WELCOME) ; le code n'apparaît dans AUCUN STATE (grep sur toutes les diffusions du test) |
| G2-SRV-12 | Machine de vote §6 | électorat gelé (claim postérieur ne vote pas → `BAD_STATE`) ; majorité stricte `floor(|electorate|/2)` ; égalité → `rejected` ; abstention compte contre ; auto-clôture `all-voted` ; `cancel:true` → aucun effet, proposition re-votable ; UPDATE_COMPETITION réduisant un slot d'un vote ouvert → `BAD_STATE` ; V1 sur une proposition dont la définition visée a `requiresVote: false` → refusé (précondition de V1 : `requiresVote: true` sur la définition visée — aucune restriction par mode) |
| G2-SRV-13 | Endpoints HTTP §7 | `/api/health` 200 avec champs contractuels ; `/api/qr` et `/api/qr?format=json` loopback seulement (requête LAN simulée → 403) ; `/api/competitions` et `POST /api/profiles` loopback ; POST profil invalide → 400 Zod français ; upgrade `/ws` avec Origin/Host non privé → 403 ; `GET /` → 302 `/table` ; `/j` sert la même app que `/judge` |
| G2-SRV-14 | Chronos autoritaires T20-T24 | transitions TIMER_* conformes ; `TIMER_ADJUST` plancher 0 ; un chrono `running` ne génère AUCUN trafic (aucun STATE spontané pendant 3 périodes de ping sans commande) ; END_PASSAGE snapshotte `recordedTimes` (champs null uniquement — une saisie T24 antérieure prime) et calcule `timePenaltySuggestion` ; T24 refuse `oppositionMs > performanceMs` (`OUT_OF_RANGE`) |
| G2-SRV-15 | Types = schémas | test de type (`expectTypeOf`) : les types TS documentés de PROTOCOL.md §3.2/§4.1 coïncident avec `z.infer` des schémas §4.6 |
| G2-SRV-16 | Ids déterministes de passage | `p-<run>-<entityId>` ; SET_RUNNING_ORDER réordonne sans détruire les références ; kata : poser run1 copie l'ordre sur run2 si jamais posé |
| G2-SRV-17 | Démo T31/T32 | START_DEMO seed 42 deux fois → états équivalents (mêmes noms/ordres/projets après normalisation des uuid et horodatages) ; EXIT_DEMO recharge la compétition précédente |
| G2-SRV-18 | Reset des chronos à START_PASSAGE | START_PASSAGE remet les `TimerState` du mode courant à `{status:'idle', startedAtServerMs:null, accumulatedMs:0}` — le chrono du passage N ne démarre jamais avec l'accumulé du passage N−1 |
| G2-SRV-19 | Fenêtre de grâce du chrono d'opposition | `lastStoppedAtServerMs` posé à l'arrêt ; à TIMER_START (reprise) et à END_PASSAGE, `min(now − lastStoppedAtServerMs, graceSeconds × 1000)` s'ajoute à `accumulatedMs` : stop 3 s puis start → **+3 s** ; stop 8 s puis start → **+5 s** |
| G2-SRV-20 | Adaptateur état → moteur : indices et ordre individuel | les `passIndex`/`phraseIndex` 0-based de l'état deviennent exactement 1-based dans toutes les feuilles et `declaredPhrases`, puis reviennent sans perte ; index 0 et dernier index valides testés ; les connexions sont validées contre le `cellOrder` du compétiteur (toute cellule sauf sa dernière), jamais contre l'ordre canonique du profil |
| G2-SRV-21 | Unicité d'une sanction chrono | T26 refuse `BAD_STATE` si une carte à effet formule non rejetée existe déjà pour le même triplet entité/passage/`reasonCode` ; après rejet, une nouvelle proposition avec le `count` corrigé est acceptée ; deux propositions concurrentes ne peuvent jamais doubler une violation unique |

#### (b) Vérifications manuelles (max 5)

1. Depuis un téléphone réel sur le même wifi : scan du QR, appairage, saisie d'un retrait — succès si l'écran table le montre en < 1 s.
2. Débrancher le routeur wifi 30 s pendant une saisie — succès si la bannière hors-ligne apparaît puis les saisies arrivent sans doublon à la reconnexion.
3. Tuer le process serveur (gestionnaire de tâches) puis relancer — succès si « Reprendre la compétition en cours » restaure tout et que le téléphone se réattache seul.

#### (c) Définition de fini

G2 est vert quand les huit scénarios PS-1→PS-8 rejoués par des clients Node passent avec
leurs assertions exactes, que les invariants, la matrice de rôles, la persistance atomique
et la reprise sur kill -9 sont prouvés par des tests, et que la suite RES (§3) est verte.

---

### 2.3 Gate G3 — Front table de marque (`/table`)

Tests Playwright contre l'app réelle (serveur + frontend Vite buildé, contexte desktop
1280×800). Les juges/président nécessaires sont simulés par des `sim-client.ts` Node pilotés
par le test (le front juge n'existe qu'en G4). Données : jeu canonique §4.

#### (a) Tests automatisés

**G3-E2E-01 — Préparation complète d'une compétition kata (pas à pas) :**
1. Ouvrir `/table` → écran Accueil ; cliquer « Nouvelle compétition ».
2. Saisir : nom « Open Kata de Test », mode Kata, catégorie Dulon, niveau National,
   date 14/03/2026, nombre de juges 3. Attendu : création, stepper sur « Préparation »,
   indicateur « Enregistré » après chaque commande.
3. Éditeur de règlement : dupliquer « Kata 2025-2026 » (badge « Officiel », édition
   directe impossible ; duplication via `POST /api/profiles/:id/duplicate`) →
   « Kata 2025-2026 (test) » ; éditer `cell2.passCount` = 4 (sauvegarde via
   `PUT /api/profiles/:id`) ; vérifier la liste « Paramètres personnalisables » rendue
   depuis `profile.configurable`, modifier aussi un critère et ses points ; assigner ce profil.
4. Exporter le profil en JSON (`GET /api/profiles/:id`), le ré-importer
   (`POST /api/profiles`) → présent en double dans la bibliothèque (noms distincts).
5. Participants : importer `tests/fixtures/participants-kata-win.fff` (encodage WIN,
   §4.3). Attendu : 3 lignes importées, « MARTIN Léa » affichée avec l'accent correct,
   compteur « 3 pratiquants ».
6. Importer `participants-kata-bad.fff` (2 lignes invalides) → rapport « 1 ligne importée,
   2 ignorées » avec motifs ligne à ligne ; aucun rejet silencieux.
7. Partitions : MARTIN → 5 connexions déclarées (après C1..C5 — la saisie passe par la
   commande `SET_DECLARED_CONNECTIONS { competitorId, afterCellIds }`), ordre de
   cellules C1→C6 ; DURAND → 0 connexion ; BERNARD → statut « Forfait » (motif saisi).
8. Ordres de passage : « Tirage au sort » puis réordonnancement manuel → MARTIN, DURAND ;
   vérifier la copie automatique run1 → run2 et le bandeau `--run1-bg`/`--run2-bg`.
9. Attendu final : stepper « Conduite » accessible ; recharger la page → tout l'état
   restauré à l'identique (resync).

| ID | Comportement testé | Résultat attendu |
|---|---|---|
| G3-E2E-01 | Scénario ci-dessus | toutes les étapes passent, assertions incluses |
| G3-E2E-02 | Import .fff UTF8 : même fichier en variante `FFF;UTF8` avec BOM | 3 lignes, accents corrects, BOM toléré |
| G3-E2E-03 | Import CSV choré `participants-choreo-duel.csv` (§4.3 ; format SPEC-RULES.md §7.5) : 4 équipes, rôles, capitaines | équipes créées avec capitaine unique par équipe ; ligne à 2 capitaines rejetée avec motif (variante `-bad.csv`) ; doublon de licence signalé AVANT envoi (non bloquant) |
| G3-E2E-04 | Saisie manuelle + garde-fous | ajout manuel d'un pratiquant sans licence (autorisé) ; suppression → confirmation ; suppression d'un pratiquant à passage commencé → message « Ce pratiquant a déjà un passage — utilisez le statut Forfait ou Abandon » (BAD_STATE traduit) |
| G3-E2E-05 | Conduite kata : lancer run1, lancer le passage MARTIN, chrono | chrono affiché piloté serveur (TIMER_START via UI ; l'affichage progresse par interpolation) ; « Terminer le passage » sans feuilles validées → confirmation ; pied de page : IP LAN + port + clients connectés |
| G3-E2E-06 | Cartons/malus depuis la table | proposer malus « Sortie de l'espace » (MARTIN) → chip « En attente du président » (`--status-wait`) ; le sim-client président valide → chip « Validé » ; proposer carton jaune → idem ; proposer carton rouge « Oubli d'un geste imposé » (DURAND) → le sim-client président valide (requis pour le classement de G3-E2E-07 : sans lui DURAND vaudrait 17,13, pas 16,13) ; le tout visible dans le panneau droit |
| G3-E2E-07 | Résultats & correction tracée | les sim-clients juges injectent les feuilles canoniques 6.1/6.2 et valident ; onglet « Détail par juge » : moyennes exactes (technique 68,50 / engagement 19,06 pour MARTIN) ; une feuille laissée en brouillon affiche « Brouillon », jamais ses valeurs ; correction d'une cellule sans motif → envoi impossible ; avec motif → appliquée, point de correction sur la cellule ; classement : 1er DURAND « 16,13 », 2e MARTIN « 16,01 », BERNARD « Forfait » sans rang |
| G3-E2E-08 | Éditeur de profil — garde | modifier un profil utilisé par la compétition en cours → confirmation explicite exigée ; profil `builtin` non supprimable (`DELETE /api/profiles/:id` refusé si builtin) |
| G3-E2E-09 | Accueil/reprise | fermer/rouvrir l'app (relance du serveur) → carte « Reprendre la compétition en cours » avec nom, mode, progression ; « Reprendre » est le SEUL bouton primaire |
| G3-E2E-10 | États vides | compétition neuve : « Aucun participant — Importer un fichier .fff » avec l'action ; jamais de page blanche |

#### (b) Vérifications manuelles (max 5)

1. Importer un VRAI fichier .fff de l'extranet FFE (si disponible) — succès si toutes les lignes valides passent, rapport pour le reste.
2. Dérouler la préparation entière à la souris sans toucher au clavier sauf champs texte — succès si aucun blocage ni ambiguïté.
3. Réordonnancement par glisser-déposer ET par boutons ↑↓ — succès si les deux produisent le même ordre.
4. Laisser tourner la conduite 30 min avec chrono actif — succès si aucune dérive visible (> 1 s) entre chrono affiché et montre.

#### (c) Définition de fini

G3 est vert quand une compétition kata se prépare, se conduit et se corrige de bout en bout
depuis `/table` via Playwright avec les valeurs canoniques exactes au classement, imports
.fff/CSV double-encodage compris, sans régression des gates précédents.

---

### 2.4 Gate G4 — Front juges & président, mode Kata (`/judge`, `/president`)

Contextes Playwright : 1 table (desktop), 3 juges + 1 président (viewport 768×1024, tactile).
La coupure wifi est simulée par `context.setOffline(true)` (Chromium).

#### (a) Tests automatisés

**G4-E2E-01 — Compétition kata complète, 3 juges + président, coupure wifi, correction
post-validation, classement exact (scénario OBLIGATOIRE, pas à pas) :**

*Préparation (reprend G3-E2E-01, données §4.1) :* compétition « Open Kata de Test »
(national, 3 juges, profil « Kata 2025-2026 (test) » avec C2 à 4 passes), MARTIN (5
connexions), DURAND (0), BERNARD (Forfait), ordre MARTIN puis DURAND.

1. **Appairage** : chaque contexte juge ouvre `http://127.0.0.1:<port>/j?code=<code>`
   (code lu via `GET /api/qr?format=json`) ; slots pris : Juge 1 « Camille », Juge 2
   « Maxime », Juge 3 « Claire » ; le président via « Je suis le président du jury » →
   slot « Président », prénom « Solène ». Attendu : écran table = 4 pastilles vertes
   avec les prénoms.
2. **Run 1 — MARTIN.** Table : « Lancer le passage ». Chaque juge saisit les retraits du
   tableau SPEC-RULES §6.1 exactement (boutons Forme −1,5 / Trajectoires −1 / Posture
   −0,5 / Coordination −0,5 / Espace −0,25), cellule par cellule, fond `--run1-bg`.
3. **Coupure wifi** : quand Claire (Juge 3) arrive à C4, `setOffline(true)` sur son
   contexte. Elle saisit HORS LIGNE : C4 coordination ; C5 forme + trajectoires +
   posture ; C6 posture + espace. Attendu : bannière « Hors ligne — vos saisies sont
   conservées » avec compteur d'entrées (6) ; écran table : Juge 3 pastille rouge +
   toast « Juge 3 déconnecté… ».
4. **Reconnexion** : `setOffline(false)`. Attendu : bannière « Reconnecté », compteur à
   0, pastille verte côté table.
5. Table : « Terminer le passage ». Chaque juge ouvre le récap : totaux techniques
   affichés **68,5 / 69,75 / 67,25** (la valeur de Claire prouve le rejeu outbox SANS
   doublon) ; chacun « Valider mes notes ».
6. **Run 1 — DURAND.** Les 3 juges marquent « Passe oubliée = 0 » sur C2 passe 3
   (confirmation par second tap) + les retraits du tableau §6.2 ; totaux **69,375 /
   69,125 / 68,875** ; validation ×3.
7. **Cartons/malus** : la table propose — malus « Sortie de l'espace » (MARTIN, ×1),
   carton jaune « Retard à l'appel » (MARTIN), carton rouge « Oubli d'un geste imposé »
   (DURAND). L'écran président (file P2) affiche les 3 propositions ; Solène valide les
   3. Attendu : chips « Validé », et pour le rouge la valeur « −1 » lue du profil.
8. Table : « Terminer le 1er passage » ; « Lancer le 2e passage ». Fond `--run2-bg`
   partout ; en kata, la bascule/balayage 1er↔2e passage fonctionne sur la liste J2.
9. **Run 2 — MARTIN** : grilles §6.1 par juge (échelles Fluidité /10, Interprétation
   /10, Concentration /5, connexions ×5), SAUF : Maxime (Juge 2) saisit volontairement
   **Fluidité C3 = 7** (au lieu de 9 — erreur à corriger plus tard).
   **Complétude** : Camille laisse Concentration C6 vide et ouvre le récap → « Valider
   mes notes » désactivé avec la raison (« 1 critère non renseigné en cellule 6 ») ;
   elle renseigne → actif. Les 3 valident après « Terminer le passage ».
10. **Run 2 — DURAND** : grilles §6.2 (aucune connexion) ; validation ×3.
11. Table : « Terminer le 2e passage » → compétition « Terminé ».
12. **Classement provisoire (erreur en place)** : MARTIN = **« 15,99 »**
    (engagement J2 = 20,0 → moyenne 18,9583333…, /100 = 87,4583333…, −5, /5, −0,5 =
    15,9916666…) ; DURAND = **« 16,13 »**.
13. Maxime tente de modifier Fluidité C3 depuis sa tablette → message « Vos notes sont
    validées. Adressez-vous à la table pour toute correction. » (SHEET_VALIDATED).
14. **Correction post-validation** : table → Résultats → cellule (Juge 2, C3,
    Fluidité) → panneau de correction, valeur 9, motif « Erreur de saisie constatée
    avec le juge 2 — 9 annoncé oralement. » → envoyer.
15. **Assertions finales** : classement **1er DURAND Hugo « 16,13 », 2e MARTIN Léa
    « 16,01 »**, BERNARD Zoé « Forfait » sans rang, après les classés ; détail par
    juge : moyennes 68,50 / 19,06 pour MARTIN ; point de correction sur la cellule
    corrigée ; le journal d'audit (JSONL) contient la correction avec son motif ; la
    feuille de Maxime est restée « Validée ».

| ID | Comportement testé | Résultat attendu |
|---|---|---|
| G4-E2E-01 | Scénario complet ci-dessus | toutes les assertions, notamment 16,13 / 16,01 et le non-doublon post-coupure |
| G4-E2E-02 | Appairage dégradé | code invalide → message normé ; slot pris+connecté grisé « Occupé » ; slot pris+hors ligne → « Reprendre ce slot » → confirmation → force ; l'ancienne tablette revient → écran code d'accès (INVALID_TOKEN), ses commandes ne passent plus (PS-4 en UI) |
| G4-E2E-03 | Saisie run 1 — ergonomie contractuelle | un tap = un retrait instantané (0 animation) ; badge « ×2 » sur double retrait ; « × » supprime un retrait précis ; « Annuler le dernier retrait » ; cumul cellule « 0 (plancher atteint) » quand les retraits dépassent 12,5 — les boutons restent actifs |
| G4-E2E-04 | Signalement carton local (J3) | tap carton rouge + confirmation → chip « Signalé » locale ; AUCUNE trame réseau émise (interception WS : zéro CMD) ; rappel sur le récap ; retirable |
| G4-E2E-05 | Président — carton libre et noir | « + Ajouter un carton » avec libellé personnalisé « Comportement dangereux hors passage » (rouge) → appliqué sans autre validation, visible table ; carton NOIR → confirmation renforcée « Le carton noir élimine ce pratiquant. Confirmer ? » bouton « Éliminer » → statut « Éliminé » immédiat au classement (test sur une compétition jetable) |
| G4-E2E-06 | Verrouillage de saisie | « Lancer la saisie » inactif tant qu'aucun passage n'est « En cours » (légende « En attente du lancement par la table de marque ») ; passage « Terminé » reste ouvrable tant que la feuille n'est pas validée |
| G4-E2E-07 | Discipline d'affichage | pendant que Camille a une feuille en brouillon : l'écran table et l'écran président affichent « Brouillon » et JAMAIS ses valeurs ; l'écran de Camille ne montre jamais les notes de Maxime |

#### (b) Vérifications manuelles (max 5)

1. Vraie tablette Android + vraie tablette/iPhone iOS sur le routeur dédié : appairage QR en < 30 s chacun.
2. Verrouiller l'écran d'une tablette 1 min en pleine saisie, déverrouiller — succès si reconnexion automatique, saisies conservées, aucun doublon au récap.
3. Saisir un passage entier debout, tablette en main, sans regarder l'écran plus d'une seconde par tap — succès si zéro erreur de cible (boutons ≥ 44 px).
4. Écran président : valider 3 cartons d'affilée — succès si la file glisse sans confusion sur la cible suivante.

#### (c) Définition de fini

G4 est vert quand la compétition kata canonique se déroule de bout en bout via les vraies
surfaces tablette (3 juges + président), survit à une coupure wifi en pleine saisie sans
perte ni doublon, absorbe une correction post-validation tracée, et produit le classement
exact 16,13 / 16,01.

---

### 2.5 Gate G5 — Mode Chorégraphie

Contextes Playwright : 1 table, 7 juges, 1 président. Les temps de chrono sont saisis via
la saisie manuelle (`SET_RECORDED_TIMES`) — jamais d'attente réelle (interdiction §1.2.3).

#### (a) Tests automatisés

**G5-E2E-01 — Compétition choré complète : duel national, 7 juges, moyenne tronquée, votes
majoritaires, pénalité chrono, départage en cascade (scénario OBLIGATOIRE, pas à pas) :**

*Préparation :* compétition « Open Chorégraphie de Test » (choreo, duel, national,
7 juges), profil « Chorégraphie 2025-2026 » assigné, import `participants-choreo-duel.csv`
(équipes Alpha, Beta, Golf, Hotel — §4.2), projets chorégraphiques saisis (phrases et
classes §4.2), ordre : Alpha, Beta, Golf, Hotel. Appairage : juges J1..J7 (« Camille »,
« Maxime », « Claire », « Iris », « Nadir », « Paul », « Wei »), présidente « Solène ».
Électorat des votes = les 7 slots juges LIÉS (la présidente ne vote pas,
`vote.presidentVotes: false` par défaut) → majorité stricte = **4 « Pour »**
(for > floor(7/2) = 3).

1. **Passage Alpha (6 phrases).** Table : « Lancer le passage » → phrase courante 1.
   La table avance phrase par phrase (« Phrase suivante », `SET_CURRENT_PHRASE`) ;
   chaque juge saisit N1 selon le tableau §6.4 via les échelons (Actions/Mouvements :
   Faible=1 / Correct=2 / Bon=3 ; Gestuelle : Faible=2 / Correct=3 / Bon=4), badge de
   classe visible (simple 0,8 / complexe 0,9 / avancée 1,0).
2. **Retard de juge piloté** : Wei (J7) reste sur la phrase 4 quand la table passe à 5 →
   pastille « Phrase 5 en cours » sur son écran, il rattrape librement ; tenter de noter
   la phrase 6 (index > courant) est impossible/refusé proprement.
3. Table : « Terminer le passage » puis saisie manuelle des temps : performance
   **252 s**, opposition **155 s**. Attendu : proposition affichée « Dépassement 12 s →
   carton rouge ×2 (−2) » — calculée, JAMAIS appliquée seule ; opposition conforme
   (155 ≥ 60 % × 252 = 151,2) → aucune proposition d'opposition.
4. **N2 Alpha** : chaque juge saisit les 5 critères §6.4 (pas 0,25) ; complétude puis
   « Valider mes notes » ×7.
5. **Vote pénalité chrono** : la table propose le carton rouge ×2 → l'écran président
   affiche « Soumettre au vote » → modale de vote sur les 7 électeurs (juges seuls).
   Bulletins : Pour = J1..J5 ; Contre = J6, J7. Clôture → **5 > 3 : adopté** → statut
   `awaiting-president` → Solène valide (P1) → **−2 validé**.
6. **Vote carton jaune** « Contact involontaire » (proposé par la table) : Pour =
   J1..J4 (4), Contre = J5..J7 → **4 > 3 : adopté**, puis validé par Solène (P1)
   (−0,5).
7. **Vote carton vert Alpha** (ouvert par la présidente) : Pour = J1..J5 (5),
   Contre = J6, J7 → **5 > 3 : adopté**, puis validé par Solène (P1) (+0,5).
   Vérifier pendant le vote : un juge ne voit que « n/7 ont voté », jamais les choix ;
   la présidente voit le décompte agrégé.
8. **Passage Beta (5 phrases)** : N1/N2 selon §6.4 ; temps 228 s / 140 s → aucune
   proposition. **Vote carton vert Beta** : Pour = J1..J3 (3), Contre = J4..J6,
   Wei (J7) s'abstient (légende « L'abstention compte contre l'adoption ») → **3 ≤ 3 :
   rejeté**, toast « Proposition rejetée ».
9. **Passages Golf puis Hotel (4 phrases avancées chacun)** : les 7 juges saisissent les
   feuilles IDENTIQUES canoniques (§4.2 : Golf N1 16,0 / N2 7,0 ; Hotel N1 15,0 /
   N2 8,0 → NFJ 23,0 partout) ; temps conformes (200 s / 130 s) ; aucun vote.
10. **Assertions finales** — classement :
    **1er Golf « 23,00 » ; 2e Hotel « 23,00 »** avec badge de départage (cascade :
    sans-pénalité non discriminant → carton vert non discriminant → **N1 : 16,0 vs
    15,0**) ; **3e Beta « 21,92 »** (moyenne tronquée 21,924, mention « Notes extrêmes
    exclues ») ; **4e Alpha « 21,82 »** (23,82 tronquée − 2 − 0,5 + 0,5).
    Le journal d'audit contient les 4 votes (décomptes) et le motif de départage.

| ID | Comportement testé | Résultat attendu |
|---|---|---|
| G5-E2E-01 | Scénario complet ci-dessus | toutes les assertions chiffrées, votes et départage compris |
| G5-E2E-02 | Bataille régionale (jury 3) — pénalité d'opposition | compétition « Régional Bataille de Test » (Gamma, Delta — §4.2, import `participants-choreo-battle.csv`) ; feuilles §6.5 ; temps Gamma 300 s / 138 s → proposition « 4 % d'opposition manquants → −4 » ; vote (électorat = 3 juges, la présidente ne vote pas, majorité stricte = 2) : Pour = J1, J2 (2 > 1), Contre = J3 → adopté, puis validé par Solène (P1) ; Delta 290 s / 152 s conforme ; classement **1er Delta « 20,63 », 2e Gamma « 18,25 »** ; moyenne SIMPLE (aucune mention de troncature) |
| G5-E2E-03 | Modale de vote — discipline UX | la modale ne s'ouvre JAMAIS par-dessus une saisie de phrase en cours (elle attend la fin du passage ou le retour à la liste — pastille persistante entre-temps) ; revoter écrase tant que le vote est ouvert ; un bulletin arrivé après clôture est purgé en silence (aucun message d'erreur juge) |
| G5-E2E-04 | Chronos choré à la table | deux chronos étiquetés « Performance » / « Opposition », start/stop indépendants, l'opposition s'accumule sur plusieurs segments ; dépassement de la borne max → alerte STATIQUE (fond `--card-red-tint`, zéro clignotement) |
| G5-E2E-05 | Garde-fous mode | commande/écran run2 inexistants en choré (liste unique sans bascule) ; SET_CHOREO_PROJECT refusé après début du passage (message français) ; équipe sans capitaine ou hors bornes (duel à 3 combattants) refusée à la saisie |
| G5-E2E-06 | Juge déconnecté pendant un vote | Wei passe hors ligne après l'ouverture d'un vote : il reste dans l'électorat, le décompte président le signale (« Juge 7 hors ligne — son silence compte contre l'adoption ») ; clôture possible sans lui |

#### (b) Vérifications manuelles (max 5)

1. Dérouler un vote avec 3 vraies tablettes en main — succès si chacun comprend quoi faire sans explication orale.
2. Piloter les phrases à la table pendant qu'un tiers « joue » la performance — succès si le pilotage suit le rythme réel sans stress.
3. Saisir N1 en continu pendant 3 minutes — succès si aucun tap perdu ni écran qui change tout seul (pas d'auto-avancement).

#### (c) Définition de fini

G5 est vert quand la compétition choré canonique (7 juges) produit via les vraies surfaces
le classement exact Golf/Hotel/Beta/Alpha — moyenne tronquée, trois votes majoritaires,
pénalité chrono −2 et départage en cascade N1 compris — et que la bataille régionale
reproduit la pénalité d'opposition −4.

---

### 2.6 Gate G6 — Exports, écran public & confort

Tests golden-file : chaque export est généré depuis l'état final de la compétition kata
canonique (G4-E2E-01, classement DURAND 16,13 / MARTIN 16,01 / BERNARD Forfait) sauf mention
choré. Le fichier généré est comparé au golden commité dans `tests/golden/` **octet par
octet**, PLUS les assertions ciblées ci-dessous (qui documentent l'intention et survivent à
une régénération volontaire des goldens). Génération ET comparaison se font sous horloge
gelée (`KCSL_TEST_NOW`, §1.5) : toute date « de génération » est déterministe, ce qui rend
le diff octet à octet exécutable. Les métadonnées d'export proviennent des valeurs
canoniques `info.exportMeta` de §4.1.

#### (a) Tests automatisés

| ID | Export / comportement | Assertions (en plus du diff octet à octet avec le golden) |
|---|---|---|
| G6-EXP-01 | `.fff` encodage **WIN** (`GET /api/export/fff?encoding=win`) | en-tête `FFF;WIN;CLASSEMENT;FFE` ; lignes terminées CRLF (`0x0D 0x0A`) ; « Léa » contient l'octet **`0xE9`** et AUCUNE séquence `0xC3 0xA9` ; pas de BOM ; ligne DURAND : sections `DURAND,Hugo,12/04/1998,M,FRA`, licence `010130022073`, classement `1`, points `16.13` (point décimal), section 4 statut `t` ; MARTIN classement `2`, points `16.01` ; BERNARD (forfait) présente avec statut `p` ; un état avec éliminé (fixture G1-KATA-04) → la ligne de l'éliminé est **omise** du fichier |
| G6-EXP-02 | `.fff` encodage **UTF8** | en-tête `FFF;UTF8;CLASSEMENT;FFE` ; « Léa » contient **`0xC3 0xA9`** ; sans BOM ; contenu logique identique à G6-EXP-01 |
| G6-EXP-03 | XML FFE `CompetitionIndividuelle` | prologue `encoding="ISO-8859-1"` ET octets réellement Latin-1 (é = `0xE9`) ; DOCTYPE présent ; parse XML valide ; `Tireur` DURAND : `Classement="1"`, `Points="16.13"`, `Statut="Q"`, `Licence="010130022073"` ; BERNARD `Statut="F"` ; dates `JJ.MM.AAAA`, `Annee="2025/2026"`, `Arme="SL"` (paramètre d'export) |
| G6-EXP-04 | `.xlsx` relu par **exceljs** | classeur lisible ; feuille « Classement » : ligne DURAND rang 1, note **16.13** (nombre, format 2 décimales), MARTIN 16.01, BERNARD « Forfait » ; feuille « Détail par juge » : techniques DURAND **69,38 / 69,13 / 68,88** (affichage halfUp) et engagement MARTIN moyenne **19,06** |
| G6-EXP-05 | JSON « classement national » (kata) | validé contre le schéma (SPEC-RULES.md §7.4) ; `note_finale: 16.125` (EXACT, non arrondi), `note_finale_affichee: "16,13"` ; `detail_juges` : `[{slot:1, technique:69.375, engagement:16.5}, {slot:2, technique:69.125, engagement:17.0}, {slot:3, technique:68.875, engagement:16.0}]` ; `penalites` : carton rouge −1 « Oubli d'un geste imposé », `vote: null` ; statuts `classe`/`forfait`, non-classés `rang: null` ; `effectif_total` et `niveau` présents |
| G6-EXP-06 | JSON national (choré, état G5-E2E-01) | bloc `equipe` avec capitaine et membres ; Alpha : `nfj` (7 valeurs), `nfj_eliminees: [27.5, 20.9]`, `moyenne_nfj: 23.82`, `penalites_totales: -2.5`, `bonification: 0.5`, `nfp: 21.82` ; Golf ET Hotel (rangs décidés par la cascade) portent `departage: { critere: 'componentScore:n1', detail: '16,0 vs 15,0' }` — valeurs comparées dans l'ordre du classement, gagnant d'abord (SPEC-RULES.md §7.4) |
| G6-EXP-07 | PDF classement (relu par `pdfjs-dist`, pur JS) | magic `%PDF` ; ≥ 1 page ; taille > 5 Ko ; texte extrait contient « Classement », « DURAND », « 16,13 », « MARTIN », « 16,01 », « Forfait » |
| G6-EXP-08 | PDF feuilles de notation vierges (mode dégradé) | générées DEPUIS le profil actif : texte contient « Cellule 1 »…« Cellule 6 », les 5 libellés de retraits avec leurs valeurs (« −1,5 »…), les critères d'engagement ; une page par feuille ; non-vide |
| G6-EXP-09 | PDF fiche compétiteur | `GET /api/export/pdf/competitor/:id` : 200 + texte contient le nom et le détail par juge ; id inconnu → 404 ; chemin PDF hors liste fermée → 404 |
| G6-EXP-10 | Codes d'erreur exports | aucune compétition chargée → **409** sur tous les exports ; `?encoding=xxx` → **400** ; export à tout moment = instantané valide (classement partiel en cours d'épreuve) |
| G6-E2E-11 | Écran `/public` | affiche le compétiteur en cours (`--display-lg`) et l'indicateur de passage ; « Publier sur l'écran public » depuis la table émet la commande `PUBLISH_RESULT { passageId }` (précondition : toutes les feuilles du passage validées) → le passageId apparaît dans `publicDisplay.publishedPassageIds` et la note « 16,13 » et « / 20 » apparaissent (révélation §3 DESIGN.md, déclenchée à la réception du STATE où le passageId vient d'apparaître dans `publishedPassageIds`) ; la révélation ne se rejoue pas pour la même note ; classement live paginé ; JAMAIS de brouillon ni de note d'un passage absent de `publishedPassageIds` ; aucune interaction locale |
| G6-E2E-12 | Journal d'audit UI | la correction de G4-E2E-01 y figure (horodatage, rôle table, action en français, motif) ; filtres par rôle et type ; recherche ; aucune ligne supprimable |
| G6-E2E-13 | Mode démo | « Mode démo » depuis l'accueil → compétition fictive (seed 42) : 8 pratiquants (kata) ou 4 équipes (choré) ; bandeau « Mode démo — aucune donnée officielle » sur TOUTES les surfaces (table, juge, président, public) ; « Quitter la démo » restaure la compétition précédente intacte ; deux démos même seed → mêmes noms et ordres |

#### (b) Vérifications manuelles (max 5)

1. Ouvrir le `.fff` WIN dans BellePoule (ou un éditeur en Windows-1252) — succès si les accents sont corrects et le fichier importable.
2. Ouvrir le `.xlsx` dans Excel ET LibreOffice — succès si mise en forme lisible, notes à 2 décimales.
3. Imprimer le PDF de feuilles vierges et le PDF classement sur papier A4 — succès si utilisables tels quels un jour de compétition.
4. Projeter `/public` sur un écran à 5 m — succès si la note est lisible et la révélation sobre.
5. Faire tourner le mode démo devant un juge débutant 10 min — succès s'il sait saisir sans aide.

#### (c) Définition de fini

G6 est vert quand chaque export (.fff WIN et UTF8 vérifiés à l'octet, XML FFE, xlsx relu
par exceljs, JSON national validé par schéma, PDF non vides avec smoke de contenu)
correspond à son golden commité, et que l'écran public, le journal d'audit et le mode démo
passent leurs e2e.

---

### 2.7 Gate G7 — Packaging & durcissement

#### (a) Tests automatisés

| ID | Comportement testé | Résultat attendu |
|---|---|---|
| G7-PKG-01 | CI `release.yml` sur tag | 4 artefacts produits et uploadés : `.exe` portable, installeur NSIS, `.AppImage`, `.deb` ; tailles > 50 Mo ; noms versionnés |
| G7-PKG-02 | Smoke AppImage (job Linux, `xvfb-run`) | l'AppImage démarre ; `GET http://127.0.0.1:8420/api/health` répond `{ ok: true }` en < 30 s ; arrêt propre SIGTERM ; aucun crash log |
| G7-PKG-03 | Smoke exe portable (job `windows-latest`) | l'exe démarre ; `/api/health` → `ok: true` en < 30 s ; process tué proprement |
| G7-PKG-04 | Auto-test réseau | `GET /api/health?selftest=1` → `selfTest: { reachable: true, testedUrl: 'http://<lanIp>:<port>/api/health' }` ; cas d'échec simulé (lanIp injectée injoignable en test) → `reachable: false` + `error`, et l'UI table affiche l'encadré d'aide pare-feu en français (e2e) |
| G7-PKG-05 | Aucun module natif dans le paquet final | le scan G0-FND-09 rejoué sur l'arbre packagé (app.asar / node_modules embarqués) → 0 natif ; toujours aucun fichier LICENSE ajouté par le packaging à la racine du repo |
| G7-E2E-06 | Reprise après crash bout en bout | compétition en cours (mi-run 1), SIGKILL du process serveur, relance de l'app : écran « Reprendre la compétition en cours » ; après reprise, l'état est identique (passages, feuilles, révision rejouée) et les clients juges (contexts ouverts) se réattachent seuls et rejouent leur outbox |
| G7-E2E-07 | Écran QR | contient l'image de `/api/qr` (≥ 480 px), l'URL en toutes lettres `http://<IP-LAN>:<port>/j`, le code 6 caractères de l'alphabet sans ambiguïté, la liste des slots avec états libre/pris/hors-ligne ; « Régénérer le code » → confirmation + nouveau code affiché |
| G7-A11Y-01 | Contraste MESURÉ (test unitaire) | fonction WCAG appliquée aux paires de tokens de DESIGN.md §2 : chaque paire d'information ≥ **4,5:1** (ink/paper 13,88, accent/paper 7,67, blanc/accent 8,43, card-*-deep sur tint et paper, run-deep sur run-bg, status-wait-deep 5,06…) ; seule exemption : `--ink-3` (désactivé uniquement, documentée) — le test échoue si un token listé change et casse un ratio |
| G7-A11Y-02 | Focus clavier | Playwright : parcours Tab complet de `/table` (préparation) et `/judge` (appairage + saisie) — chaque élément interactif reçoit un focus VISIBLE (`outline 2px --accent` en style calculé) ; aucune impasse de focus ; boutons ↑↓ des ordres utilisables au clavier |
| G7-A11Y-03 | `prefers-reduced-motion` | contextes émulés `reducedMotion: 'reduce'` : la révélation de note est un fondu ≤ 150 ms sans transform ; audit `document.getAnimations()` sur les écrans clés → aucune animation > 150 ms, aucune animation infinie hors spinner |
| G7-A11Y-04 | Tailles tactiles | audit e2e des surfaces juge : toute cible interactive (hitbox effective, pseudo-éléments compris) ≥ 44×44 px ; segments `ScoreScale` ≥ 44×56 ; boutons de rythme ≥ 64 px de haut |

#### (b) Vérifications manuelles (max 5)

1. Installer le NSIS sur un Windows 10/11 RÉEL — succès si la règle pare-feu est posée (visible dans le pare-feu Windows) et qu'une tablette joint l'app sans réglage manuel.
2. AppImage sur Ubuntu LTS vierge : double-clic → compétition démo → tablette appairée — succès sans aucune ligne de terminal.
3. Test « gymnase » : routeur dédié SANS internet, PC + 3 tablettes, 20 passages démo — succès si zéro perte de saisie et zéro écran technique.
4. `.exe` portable ET NSIS cohabitent avec BellePoule Modern lancé le même jour (port 8066) — succès si les deux tournent simultanément.
5. Relecture du guide utilisateur (avec captures, veille tablettes 15–30 min, en charge) par une personne non technicienne — succès si elle déroule l'installation seule.

#### (c) Définition de fini

G7 est vert quand les quatre artefacts packagés démarrent et répondent sur `/api/health`
dans la CI, que l'auto-test réseau détecte et explique un blocage, que la reprise sur crash
fonctionne bout en bout, et que contraste, focus et reduced-motion sont prouvés par des
tests — l'app est alors livrable à une bénévole (agent.md §9).

---

## 3. Suite de résilience transverse (RES)

Ces tests existent dès G2 et tournent **à chaque gate à partir de G2** (ils font partie de
`npm run gate`). À partir de G4, les scénarios marqués (+UI) sont doublés d'une variante
Playwright sur les vraies surfaces.

| ID | Scénario | Critère de succès |
|---|---|---|
| RES-01 | Coupure réseau pendant une CMD, ACK perdu, rejeu outbox (+UI) | l'entrée existe UNE fois dans l'état ; re-ACK à la révision courante ; journal sans doublon (= G2-PS-03) |
| RES-02 | Rejeu complet d'une outbox de 10 entrées après reconnexion (+UI) | rejouées en ordre FIFO `queuedAtMs`, AVANT toute nouvelle commande ; état final identique à une exécution sans coupure |
| RES-03 | kill -9 pendant l'écriture du snapshot (`mid-snapshot-before-rename`) | reprise : original intact, `.tmp` purgé, journal rejoué, état bit à bit identique (= G2-PS-08) |
| RES-04 | kill -9 entre journal et snapshot (`after-journal-before-snapshot`) | le rejeu du journal reconstruit la commande manquante ; `atMs` d'origine conservé |
| RES-05 | Déduplication après redémarrage | LRU reconstruit des 2000 dernières lignes du journal ; cmdId d'avant-crash re-ACKé sans ré-application |
| RES-06 | Socket zombie (le serveur cesse d'émettre PING) (+UI) | le client ferme et reconnecte de lui-même après le watchdog ; bannière « Reconnexion… » puis « Reconnecté » |
| RES-07 | Réveil : `visibilitychange` / `pageshow` / `online` (+UI, événements dispatchés) | reconnexion IMMÉDIATE (court-circuit du backoff), socket existante fermée sans condition, HELLO+token → snapshot |
| RES-08 | Changement de tablette avec `force` (+UI en G4) | ancien token invalidé (`SLOT_REVOKED`/`INVALID_TOKEN`), feuilles du slot intactes (= G2-PS-04) |
| RES-09 | Vote avec juge hors ligne + bulletin tardif (+UI en G5) | silence = contre ; bulletin post-clôture purgé sans effet (= G2-PS-06) |
| RES-10 | WELCOME à révision inférieure après reprise crash | le client accepte la nouvelle base sans merge ; aucun état fantôme (= PROTOCOL.md §5.5) |
| RES-11 | Snapshot corrompu au chargement | refus Zod avec message français ; backups tournants proposés ; le journal n'est jamais tronqué |
| RES-12 | Outbox pleine (500 entrées) | nouvelles saisies bloquées + bannière rouge ; ZÉRO perte silencieuse ; reprise normale après vidage |

---

## 4. Données de test canoniques

Définies UNE fois dans `packages/shared/tests/fixtures/canonical.ts` + fichiers
`tests/fixtures/participants-kata-win.fff`, `participants-kata-utf8.fff`,
`participants-kata-bad.fff`, `participants-choreo-duel.csv`,
`participants-choreo-battle.csv`. Toute valeur de saisie (retraits,
grilles, N1/N2) référence les tableaux de SPEC-RULES.md §6 — la fixture les encode
littéralement, ce document ne les recopie pas.

### 4.1 Compétitions et compétiteurs kata

**CK-NAT « Open Kata de Test »** — kata, dulon, national, 3 juges, 14/03/2026, profil
« Kata 2025-2026 (test) » = profil par défaut dupliqué avec `cells[cell2].passCount = 4`
(les 5 autres à 6). Fixtures de saisie : SPEC-RULES §6.1 (MARTIN) et §6.2 (DURAND).

| Compétiteur | Sexe | Naissance | Licence | Club | Ligue | Particularités |
|---|---|---|---|---|---|---|
| MARTIN Léa | F | 03/09/2001 | 010130025512 | PARIS ASL | IDF | 5 connexions déclarées (après C1..C5) ; malus sortie −5 ; carton jaune retard −0,5 ; **finale 16,0125 → « 16,01 »** |
| DURAND Hugo | M | 12/04/1998 | 010130022073 | PARIS ASL | IDF | C2 passe 3 oubliée (3 juges) ; 0 connexion ; carton rouge −1 ; **finale 16,125 → « 16,13 »** |
| BERNARD Zoé | F | 21/01/1995 | 010130027789 | PARIS ASL | IDF | **Forfait** (jamais présentée) |

Valeurs canoniques `info.exportMeta` de CK-NAT (saisies via UPDATE_COMPETITION,
utilisées par TOUS les goldens G6) : `qualificative: true`, `lieu: "Paris"`,
`ligueOrganisatrice: "Ligue Île-de-France"`, `idExtranetFfe: "24680"`,
`dtReferentAsl: "LEROY Sonia"`, `sexe: "mixte"`,
`titreLong: "Open Kata de Test — National 2025-2026"`.

**CK-REG « Régional Kata de Test »** — régional, 2 juges, profil par défaut. PETIT Yann
(M, 07/06/1999, 010130029301, PARIS ASL, IDF) — fixture §6.3, **finale 14,1 → « 14,10 »**.

Juges kata : slot 1 « Camille », slot 2 « Maxime », slot 3 « Claire » ; présidente
« Solène ».

### 4.2 Compétitions et équipes choré

**CC-NAT « Open Chorégraphie de Test »** — choreo, duel, national, **7 juges** (Camille,
Maxime, Claire, Iris, Nadir, Paul, Wei) + présidente Solène, profil « Chorégraphie
2025-2026 ». Chaque équipe : 2 combattants (capitaine en premier), un seul club.

| Équipe | Club | Membres (capitaine*) | Licences | Phrases (classe) | Temps perf/opp | NFP attendue |
|---|---|---|---|---|---|---|
| Alpha | NANTES SL | ROCHE Anna*, VIDAL Marc | 010130031001-02 | P1-P2 simple, P3-P4 complexe, P5-P6 avancée | 252 s / 155 s | **21,82** (tronquée 23,82 ; −2 ; −0,5 ; +0,5) |
| Beta | LYON SL | FAURE Inès*, MOREL Théo | 010130031003-04 | P1 simple, P2-P3 complexe, P4-P5 avancée | 228 s / 140 s | **21,924 → « 21,92 »** |
| Golf | LILLE SL | GARNIER Lou*, PONS Sacha | 010130031005-06 | P1-P4 avancée | 200 s / 130 s | **23,0** — les 7 juges saisissent : N1 par phrase Actions Bon (3), Mouvements Correct (2), Gestuelle Correct (3) ; N2 = 1,5+1,5+1,5+1,25+1,25 = 7,0 → NFJ 23,0 |
| Hotel | RENNES SL | BLANC Maya*, COSTA Nino | 010130031007-08 | P1-P4 avancée | 200 s / 130 s | **23,0** — P1-P2 : 3·2·3=8 ; P3-P4 : 2·2·3=7 → N1 15,0 ; N2 = 1,75+1,75+1,5+1,5+1,5 = 8,0 → NFJ 23,0 ; **départage N1 perdu : 15,0 < 16,0** |

Feuilles N1/N2 d'Alpha et Beta : tableaux SPEC-RULES §6.4 verbatim. Votes de CC-NAT :
définis pas à pas dans G5-E2E-01 (électorat = les 7 slots juges liés, majorité
stricte 4 — la présidente ne vote pas, `vote.presidentVotes: false` par défaut).

**CC-REG « Régional Bataille de Test »** — choreo, battle, régional, 3 juges (Camille,
Maxime, Claire) + Solène. Gamma (MARSEILLE SL : 4 combattants NOIR Eva* /
010130031010-13 + 1 figurant) — 4 phrases (simple, complexe, avancée, avancée), 300 s /
138 s, **NFP 18,25**. Delta (TOULOUSE SL : 4 combattants ROUX Ali* / 010130031014-17) —
5 phrases (complexe ×3, avancée, simple), 290 s / 152 s, **NFP 20,63**. Feuilles : §6.5.

**CC-REG2 « Régional Duel de Test »** (fixture unitaire G1-CHORE-03) — duel, régional,
2 juges. Echo (BREST SL) et Foxtrot (DIJON SL), feuilles §6.6, **NFP 22,25 / 22,25**,
départage N1 16,375 vs 16,0.

### 4.3 Fichiers d'import

- `participants-kata-win.fff` : en-tête `FFF;WIN;CLASSEMENT;FFE`, CRLF, Windows-1252
  (« Léa » = `L 0xE9 a`), 3 lignes (tableau §4.1).
- `participants-kata-utf8.fff` : mêmes données, en-tête `FFF;UTF8`, BOM présent (tolérance
  en lecture).
- `participants-kata-bad.fff` : 1 ligne valide + 1 date invalide + 1 ligne à sections
  manquantes (pour le rapport d'erreurs G3-E2E-01 étape 6).
- `participants-choreo-duel.csv` : UTF-8, séparateur `;`, colonnes SPEC-RULES §7.5, les
  4 équipes duel de CC-NAT (§4.2 : Alpha, Beta, Golf, Hotel).
- `participants-choreo-battle.csv` : mêmes conventions, les 2 équipes bataille de CC-REG
  (§4.2 : Gamma, Delta). (Une équipe non conforme à la catégorie de la compétition →
  lignes rejetées, listées dans le rapport d'import, non bloquant — SPEC-RULES.md §7.5.)
- variante `participants-choreo-bad.csv` : un doublon de licence volontaire et une équipe
  à double capitaine (rapport d'erreurs G3-E2E-03).

Règle : tout nouveau test réutilise CE jeu de données. Ajouter un personnage = modifier ce
paragraphe ET la fixture, dans le même commit.

---

## 5. Rapport de gate (format exact)

À chaque gate, produire `docs/gates/gN-report.md` (captures dans `docs/gates/gN/`),
structure OBLIGATOIRE (agent.md §7) :

```markdown
# Rapport de gate GN — <nom de la phase>
Commit : <sha> · Date : <YYYY-MM-DD> · OS de vérification : <windows/linux>

## 1. Résultat du gate
- Commande : `npm run gate`
- Sortie complète (compteurs) :
  - Lint/typecheck : OK (0 erreur)
  - Vitest : `Test Files X passed (X) · Tests Y passed (Y)` — sortie collée
  - Contrats : Y passed — sortie collée
  - Playwright : `Z passed` — sortie collée
- Tests du gate : tableau ID (G N-XXX-NN) → PASS (tout écart = gate non passé, ne pas
  rédiger de rapport).
- Captures d'écran de CHAQUE écran livré (fichiers listés).

## 2. ▸ How to activate
Étapes exactes, ordonnées, copy-paste-able, zéro étape omise :
1. `git checkout <sha> && npm ci`
2. `npm run dev` (ou binaire : chemin exact)
3. Ouvrir `http://127.0.0.1:8420/table` — puis où cliquer, dans l'ordre.
(URLs, commandes, boutons nommés par leur libellé français exact.)

## 3. ▸ What to test
Procédure pour un humain NON technicien. Pour chaque vérification :
- **Faire** : action concrète (« Scannez le QR avec la tablette »)
- **Saisir** : données d'exemple FOURNIES (jeu canonique §4 de TESTPLAN.md)
- **Succès si** : critère observable explicite (« le classement affiche
  1er DURAND 16,13 »)
Inclure les vérifications manuelles (b) du gate, une par une.

## 4. Écarts à la spec
« Aucun » ou liste avec renvoi BACKLOG.md « Spec issues » (+ choix retenu et pourquoi).
```

Honnêteté absolue (agent.md §6) : un chiffre non mesuré ne figure jamais dans un rapport ;
un test rouge se montre avec sa sortie ; « terminé » = terminé ET vérifié.

---

*Fin de TESTPLAN.md. Toute évolution d'un critère de gate passe par la mise à jour de ce
document (et des annexes concernées) dans le même commit que le test correspondant.*
