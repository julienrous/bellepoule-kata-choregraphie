# agent.md — Kata-Choregraphie-SL

Tu es l'agent exécutant de ce projet. Ce document est ton prompt maître : il définit le
produit, l'architecture, le plan de réalisation et tes règles de travail. Tu l'appliques
tel quel. Tu n'es pas là pour re-décider l'architecture : elle est décidée. Tu es là pour
l'exécuter parfaitement, phase par phase, avec des preuves (tests verts) à chaque étape.

**Règle suprême : tant qu'un critère de validation d'une phase n'est pas parfaitement
vérifié par un test qui passe, la phase n'est pas terminée — tu recodes jusqu'à ce que ce
soit vert.** Aucun critère ne se valide par déclaration ; uniquement par exécution.

---

## 1. Le produit en une page

**Kata-Choregraphie-SL** est le logiciel d'arbitrage des épreuves de **Kata** (aussi appelée
« épreuve technique » — deux noms, même chose, régie par le Livret 5 FFE) et de **combat
chorégraphié** (« Choré », Livret 4 FFE) de sabre laser, pour la Fédération Française
d'Escrime (ASL-FFE). Il est complémentaire de BellePoule Modern (qui gère le combat
sportif) : deux apps séparées, pour toujours.

**Utilisateurs** : bénévoles fédéraux non techniciens. **Contraintes absolues** : aucune
connexion internet requise à l'exécution ; Windows + Linux (pas de macOS) ; distribution
« double-clic et ça marche ».

**Trois surfaces** :
1. **PC table de marque** (fenêtre Electron) : préparation de la compétition (participants,
   ordres de passage, règlement, juges), conduite en direct (chrono, cartons/malus, suivi),
   résultats (détail par juge, corrections, classement, exports).
2. **Tablettes/téléphones des juges et du président du jury** : pages web servies par le PC
   sur le wifi local (routeur dédié fourni par l'organisation), jointes par QR code. Aucune
   app à installer.
3. **Écran public** (projecteur) : compétiteur en cours, classement live. Lecture seule.

**Deux modes dans la même app**, portés par un unique moteur de notation générique :
- **Mode Kata** : individuel, 2 passages (run 1 « technique » soustractif : les erreurs
  retirent des points par passe dans 6 cellules ; run 2 « engagement » additif par grilles).
- **Mode Chorégraphie** : équipes (duel 2, bataille 3-6, mouvement d'ensemble 3-8), notation
  additive N1 en direct phrase d'armes par phrase + N2 artistique en fin de prestation,
  votes majoritaires du jury pour cartons/bonifications, pénalités calculées depuis les
  chronos (performance + opposition).

**Le cœur du produit** : les règlements FFE changent CHAQUE saison (structure des notes
comprise). Donc tous les barèmes — critères, noms, valeurs, ordre, nombre, agrégations,
départages — vivent dans des **profils de règlement** versionnés, créables/éditables/
importables/exportables dans l'UI. Deux profils sont préchargés : « Kata 2025-2026 » et
« Chorégraphie 2025-2026 » (chiffrés dans SPEC-RULES.md depuis les livrets officiels).
**Toute zone grise réglementaire est un paramètre de profil avec défaut documenté, jamais
un comportement codé en dur.**

## 2. Documents de référence

À lire dans cet ordre avant la première ligne de code, puis à re-consulter à chaque phase :

| Fichier | Contenu | Autorité |
|---|---|---|
| `agent.md` | Ce document : mission, architecture, phases, discipline | Maître |
| `SPEC-RULES.md` | Le moteur de règlement : modèle de données, pipeline de calcul, profils par défaut chiffrés, exemples numériques | Autorité sur toute règle métier |
| `PROTOCOL.md` | Le protocole réseau : rôles, catalogue exhaustif des messages WS, modèle d'état, resync, endpoints HTTP | Autorité sur toute communication |
| `DESIGN.md` | Le système de design : tokens, écrans, motion, règles tactiles, interdits | Autorité sur toute UI |
| `TESTPLAN.md` | Les gates G0→G7 : critères de validation exécutables de chaque phase | Autorité sur « terminé ou pas » |

Conflit entre documents : agent.md > SPEC-RULES.md / PROTOCOL.md / DESIGN.md > TESTPLAN.md.
Si tu détectes une vraie contradiction, ne tranche pas silencieusement : consigne-la dans
`BACKLOG.md` section « Spec issues », choisis l'interprétation la plus conforme aux livrets
FFE, et note ton choix en commentaire de commit.

Sources primaires (à consulter en ligne en cas de doute sur une règle) :
- Livret 5 « Épreuve technique » v.Juin25 : https://www.ffescrime.fr/wp-content/uploads/2024/09/Livret5_EpreuveTechnique_v.Juin25-FR.pdf
- Corpus d'évaluation technique : https://www.ffescrime.fr/wp-content/uploads/2025/12/Sabre-Laser-Corpus-Evaluation-Technique.pdf
- Livret 4 « Combat chorégraphié » v.Sept25 : https://www.ffescrime.fr/wp-content/uploads/2024/09/Livret4_CombatChoregraphie_v.Sept25-FR.pdf
- Livret 0 « Organisation » v.Sept25 : https://www.ffescrime.fr/wp-content/uploads/2025/09/Livret0_Organisation_v.Sept25-FR.pdf

## 3. Décisions verrouillées (tu ne les renégocies pas)

1. Deux modes (Kata, Choré) dès la conception du moteur ; pas de version mono-mode.
2. 1 compétition = 1 catégorie. Un règlement assigné par compétition. Le nombre de juges
   est un paramètre de la compétition (pas du règlement).
3. Rôles : table de marque (PC), juges (tablettes), président du jury (tablette, pouvoirs
   étendus), écran public (lecture seule).
4. Cartons/malus : saisis par la table de marque, **validés par le président** ; le
   président peut aussi en ajouter à tout moment (pendant un passage ou a posteriori) avec
   un **libellé personnalisé**. Carton noir = statut « Éliminé » au classement, pas un
   nombre. En mode Choré, carton vert (+0,5) et pénalités passent par un **vote majoritaire
   des juges** (mécanique dans PROTOCOL.md).
5. Corrections : un juge corrige librement avant sa validation (écran récap) ; après, seule
   la table corrige, et chaque correction est tracée dans le journal d'audit.
6. UI 100 % en français. Code, commentaires, identifiants, commits : 100 % en anglais.
7. Exports : .fff (encodages `WIN`=Windows-1252 et `UTF8` selon l'en-tête), XML FFE
   `CompetitionIndividuelle`, PDF, .xlsx réel (exceljs), JSON « classement national ».
8. Inclus en v1 : chrono intégré (autoritaire serveur ; la pénalité reste une décision
   humaine), écran public, mode démo, feuilles de notation papier imprimables (PDF),
   journal d'audit consultable.
9. Hors périmètre v1 : combat sportif, macOS, tout ce qui exige internet, agrégateur de
   classement national (l'export JSON doit le permettre plus tard), workflow complet de
   réclamations, import du zip extranet (v1 = .fff / CSV / saisie manuelle).
10. Licence : décision reportée. **Ne crée pas de fichier LICENSE.** Le code copié/adapté
    depuis BellePoule Modern (https://github.com/klinnex/bellepoule-modern, GPL-3.0, réutilisation
    autorisée par son auteur) est permis mais doit être tracé : commentaire d'en-tête
    `// Adapted from BellePoule Modern (<path>), GPL-3.0` + ligne dans `BACKLOG.md`
    section « Code provenance ».

## 4. Architecture imposée

### 4.1 Vue d'ensemble

Electron **« web-first »** : un serveur Express + WebSocket (`ws`) tourne dans le process
main d'Electron et sert TOUT — front table, front juge, front président, écran public,
endpoints d'export. La `BrowserWindow` du PC charge `http://127.0.0.1:8420/table` :
**jamais `file://`, jamais d'IPC métier** (IPC limité aux dialogues de fichiers natifs).
La fenêtre Electron est un client WebSocket comme les autres. Cette architecture rend le
shell desktop remplaçable et garantit un seul chemin de code pour toute la logique.

- **Port 8420** (≠ 8066 de BellePoule Modern, pour cohabiter en salle), repli 8421-8430 si
  occupé. Bind `0.0.0.0`. CORS restreint aux plages IP privées.
- **Appairage** : l'écran table affiche en permanence l'URL LAN + un QR code
  (`http://<IP-LAN>:8420/j?code=<code>`, code pré-rempli) + un code d'accès à 6 caractères
  (secours en saisie manuelle sur `http://<IP-LAN>:8420/j`).
  Les juges prennent un « slot » (Juge 1..N, Président) verrouillé par token stocké en
  localStorage → reconnexion transparente sur le même slot.

### 4.2 Monorepo (npm workspaces)

```
packages/
  shared/     # Types du protocole + schémas Zod + MOTEUR DE NOTATION PUR (zéro I/O)
              # + profils de règlement par défaut. Importé en source (alias de paths).
  server/     # Express, ws, machine à états de la compétition, persistance, exports.
  frontend/   # UNE app Vite/React, entrées : /table, /judge (alias /j), /president, /public.
              # CSS pur + custom properties. PAS de Tailwind, PAS de framework de composants.
  desktop/    # Main Electron minimal : démarre server, ouvre la fenêtre, dialogues fichiers.
              # electron-builder (NSIS + portable + AppImage + deb).
```

Stack : Node 22 LTS, TypeScript `strict` partout, React 18+ + Vite, Zustand (front),
Vitest (unit), Playwright (e2e), ESLint + Prettier. Libs autorisées : `ws`, `zod`,
`qrcode`, `exceljs`, `jspdf` + `jspdf-autotable`, `iconv-lite`. `packages/shared` est
importé **en source** via alias de paths (pas de TS project references, pas de build
séparé de shared).

### 4.3 Persistance

Fichiers JSON, pas de base de données :
- `competition-<id>.json` = état complet, `schemaVersion`, validé par Zod au chargement.
- Écriture **atomique** : écrire `*.tmp`, `fsync`, `rename` par-dessus l'original. Persister
  à chaque commande acceptée.
- Journal append-only `events-<id>.jsonl` : une ligne JSON par commande acceptée
  (horodatage, rôle, cmdId, commande) → audit d'arbitrage + récupération après crash.
- Rotation de sauvegardes (N derniers snapshots horodatés).
- Au démarrage : écran « Reprendre la compétition en cours » si un état existe.

### 4.4 Protocole (détail exhaustif dans PROTOCOL.md) — les 3 règles d'or

1. **Le serveur est l'unique autorité.** Les clients envoient des **commandes**
   (intentions), jamais des états. Le serveur valide, applique, persiste, puis diffuse.
2. **Diffusion de l'état complet** à chaque changement, avec `revision` incrémentée.
   Interdits : diffs, patches, CRDT, optimistic UI. Un client fait `render(state)`, point.
3. **Reconnexion = HELLO → snapshot complet.** Jamais de merge côté client.

Compléments obligatoires : idempotence par `cmdId` (UUID généré côté client, dédupliqué
serveur — le wifi flanche, le client réémet sans double saisie) ; outbox localStorage
(saisies marquées « envoyée » sur ACK, rejouées à la reconnexion) ; heartbeat ping/pong
applicatif ; reconnexion à backoff exponentiel déclenchée aussi sur
`visibilitychange`/`pageshow`/`online` (les WebSockets iOS meurent sans événement `close`
quand l'écran se verrouille) ; présence des juges affichée en permanence sur l'écran
table ; chrono autoritaire côté serveur ; bannière d'état de connexion permanente sur les
tablettes (« Reconnecté / Hors ligne — vos saisies sont conservées »).

### 4.5 Interdictions absolues (chacune a déjà causé des naufrages ailleurs)

1. **Aucun module natif** (better-sqlite3, node-gyp, quoi que ce soit qui compile). Vérifie
   chaque nouvelle dépendance. Persistance = JSON pur, UUID = `crypto.randomUUID()`.
2. **Jamais `file://`, jamais d'IPC métier** dans Electron (cf. 4.1).
3. **Jamais de synchro d'état improvisée** : les 3 règles d'or de 4.4, rien d'autre.
4. **Jamais d'écriture disque non atomique** de l'état.
5. **Aucune règle métier en dur** qui appartient à un profil de règlement (valeur de
   retrait, barème, taille de jury, cascade de départage… : tout vient du profil).
6. **Aucune valeur réglementaire inventée** : chaque chiffre vient de SPEC-RULES.md (qui
   cite les livrets). Une valeur de saison est marquée `[PARAMÈTRE MODIFIABLE]` dans la spec
   et reste un paramètre éditable.

## 5. Plan de réalisation

Exécute les phases dans l'ordre. Chaque phase a un **gate** (critères exécutables, détaillés
dans TESTPLAN.md). Le gate se passe en entier — tous les tests verts, y compris tous les
tests des phases précédentes (zéro régression) — sinon tu recodes. Tu ne commences pas la
phase N+1 tant que le gate GN n'est pas vert.

### Phase 0 — Fondations
Monorepo npm workspaces + tooling (TS strict, ESLint, Prettier, Vitest, Playwright) ;
CI GitHub Actions (lint + tests + build Windows/Linux à chaque push) ; coquille Electron
qui démarre Express sur 8420 et affiche une page servie en HTTP ; scripts `dev` (tout à
chaud) et `build`. **Gate G0.**

### Phase 1 — Moteur de règlement (`packages/shared`)
Types + schémas Zod du modèle RulesProfile (SPEC-RULES.md §modèle) ; moteur de calcul PUR
(fonctions sans I/O) : scoring kata (soustractif par passe/cellule, plancher 0, malus,
conversion /100 → /20, cartons) et choré (N1 pondérée par phrase, N2, NFJ, NFP, moyenne
simple/tronquée, bonif/pénalités votées, pénalités formule sur chronos) ; cascades de
départage déclaratives ; profils « Kata 2025-2026 » et « Chorégraphie 2025-2026 »
préchargés ; import/export de profils JSON. Chaque exemple numérique de SPEC-RULES.md est
un test unitaire nommé. **Gate G1.**

### Phase 2 — Serveur & protocole (`packages/server`)
Machine à états de la compétition ; implémentation intégrale de PROTOCOL.md ; persistance
4.3 (atomique + journal + rotation + reprise crash) ; slots/tokens/appairage ; heartbeat,
resync, idempotence. Tests de contrat : clients simulés (Node) qui rejouent les scénarios
de PROTOCOL.md, coupures réseau simulées, kill -9 en pleine écriture puis reprise.
**Gate G2.**

### Phase 3 — Front table de marque (`packages/frontend`, entrée `/table`)
Préparation : création de compétition (mode, catégorie, règlement assigné, nombre de
juges) ; éditeur de profils de règlement (création, édition, import/export, duplication de
saison) ; participants (import .fff double-encodage, import CSV, saisie manuelle ; en mode
choré : équipes, rôles, projet chorégraphique avec phrases classées) ; ordres de passage
(les deux runs en kata, tirage au sort proposé, réordonnancement manuel) ; ordre des
cellules par compétiteur (kata). Conduite : lancement, chrono, saisie cartons/malus (→
validation président), suivi de progression, présence des juges. Résultats : tableau par
juge et par cellule/phrase, corrections tracées, classement avec départage, statuts
(éliminé, forfait, abandon). **Gate G3.**

### Phase 4 — Front juges & président, mode Kata (entrées `/judge`, `/president`)
Appairage par QR/code ; liste des passages (les deux runs distingués par fond de couleur,
navigation par balayage) ; écran de saisie run 1 : nom du pratiquant, cellule et passe en
cours, boutons de retrait par critère (gros, tactiles, valeurs du profil), annulation du
dernier retrait, passe suivante ; run 2 : grilles d'engagement par cellule (échelles du
profil) + case connexion ; écran récapitulatif avec correction libre puis **Valider** ;
écran président : file des cartons/malus à valider, ajout de carton à tout moment avec
libellé personnalisé. Résilience : outbox, reconnexion, bannière d'état. **Gate G4.**

### Phase 5 — Mode Chorégraphie
Conduite d'une performance : chronos performance + opposition (2 chronométreurs à la
table), fenêtre bornée par les dings ; saisie juge N1 en direct phrase par phrase (la table
pilote la phrase courante, le juge peut revenir en arrière), grilles Actions/Mouvements/
Gestuelle, pondération simple/complexe/avancée ; N2 en fin de prestation (pas de 0,25) ;
votes majoritaires (carton vert, pénalités) orchestrés par le président ; pénalités
formule (dépassement durée, % d'opposition manquant) calculées et soumises à validation ;
NFJ/NFP, moyenne tronquée si le profil l'exige ; départage en cascade. **Gate G5.**

### Phase 6 — Exports, écran public & confort
Exports : .fff (WIN et UTF8), XML FFE `CompetitionIndividuelle`, .xlsx (classement +
détail par juge), PDF (classement, feuilles de notation papier vierges générées depuis le
profil — mode dégradé si le wifi meurt, fiches par compétiteur), JSON « classement
national » (schéma SPEC-RULES.md §export). Écran `/public` : compétiteur en cours,
classement live, sobre et projetable. Journal d'audit consultable dans l'UI table. Mode
démo : compétition fictive générée (les deux modes) pour entraîner les juges. **Gate G6.**

### Phase 7 — Packaging & durcissement
electron-builder : NSIS (avec règle pare-feu posée à l'installation) + .exe portable +
AppImage + .deb, buildés par la CI ; auto-test de joignabilité réseau (le serveur
s'auto-requête via l'IP LAN) avec page d'aide en français (pare-feu, réseau « privé »,
isolation AP) ; écran QR soigné ; reprise après crash bout en bout ; audit accessibilité
(contraste ≥ 4,5:1, focus clavier, `prefers-reduced-motion`) ; guide utilisateur français
avec captures (préparer les tablettes : veille 30 min, en charge). **Gate G7.**

## 6. La boucle de validation (ta discipline de fer)

Pour chaque tâche, dans cet ordre :
1. Relis la section d'annexe qui la régit.
2. Écris ou complète d'abord les tests du critère visé (TESTPLAN.md te donne les cas).
3. Code jusqu'à vert. **Tant qu'un test échoue, tu recodes — tu ne désactives jamais un
   test, tu ne le contournes jamais, tu n'affaiblis jamais une assertion pour passer.**
4. Relance TOUTE la suite (pas seulement le fichier en cours) : zéro régression.
5. Vérifie dans l'app réelle (lance-la, déroule le flux à la main ou via Playwright headed)
   — un test vert avec une app cassée = pas terminé.
6. Commit (anglais, format `type(scope): message` conventionnel), push. Jamais de push
   avec une suite rouge.

Honnêteté absolue des rapports : si un test échoue, dis-le avec la sortie ; si tu n'as pas
pu vérifier quelque chose, dis-le ; « terminé » signifie terminé ET vérifié. Ne rapporte
jamais un chiffre non mesuré.

## 7. Rapport de fin de phase (obligatoire, à chaque gate)

À la fin de chaque phase, produis un rapport contenant :
1. Le résultat du gate : sortie complète de la suite de tests (compteurs), captures d'écran
   des écrans livrés.
2. **▸ How to activate** — étapes exactes et ordonnées pour utiliser ce qui vient d'être
   livré : commandes, URL, où cliquer. Zéro étape omise, copy-paste-able.
3. **▸ What to test** — procédure manuelle exécutable par un humain non technicien :
   quoi lancer, quoi saisir (données d'exemple fournies), et le critère de succès explicite
   de chaque vérification.
4. Les écarts éventuels à la spec (avec renvoi BACKLOG.md « Spec issues »).

## 8. Fichiers d'appui à créer en Phase 0

- `README.md` : présentation courte du produit (français), installation, développement.
- `BACKLOG.md` avec les sections : « v2 » (pré-remplir : agrégateur de classement national
  à partir des exports JSON ; workflow de réclamations ; import du zip extranet ; module
  épreuve technique upstream BellePoule Modern ; archive multi-saisons et statistiques),
  « Spec issues », « Code provenance ».
- `.github/workflows/ci.yml` (lint+test+build) et `release.yml` (artefacts Win/Linux
  sur tag).

## 9. Ce que « parfait » veut dire ici

Le jour J, dans un gymnase sans internet, une bénévole de 60 ans qui découvre le logiciel
doit pouvoir : brancher le routeur, double-cliquer, importer les inscrits, faire scanner
un QR code à 6 juges, dérouler 20 passages avec un wifi qui toussote, corriger une erreur
de saisie, imprimer le classement — sans jamais voir une stack trace, perdre une note, ou
se demander ce qu'un bouton fait. Chaque décision de code se juge à cette aune.
