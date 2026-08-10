# Rapport de recette finale — candidat v0.1.0

Date : 10 août 2026 · Statut : **NO-GO — ne pas diffuser**

## 1. Verdict

Le code candidat est **vert sur toute la recette automatisée**, G0 à G7 compris. Le workflow
`release.yml` a produit les quatre artefacts depuis le même SHA CI. La diffusion reste **NO-GO**
tant que les essais matériels Windows/Linux, pare-feu NSIS, hors ligne physique, routeur et six
tablettes ne sont pas signés, et tant que les risques de licence et de signature ne sont pas
acceptés ou résolus.

Les corrections de recette couvrent notamment : IP LAN du QR, journal durable et reprise de
crash, validation réseau Zod, ordre strict des messages WebSocket, heartbeat, resynchronisation,
déduplication bornée, outboxes tablette/table, édition des paramètres de règlement et codes
d'export configurables.

## 2. Régression automatisée

Exécution complète dans l'arbre candidat le 10 août 2026 :

- `npm run gate` : code 0 en 99,6 s ;
- lint ESLint et format Prettier : PASS ;
- typecheck des quatre workspaces : PASS ;
- 12 fichiers / 49 tests unitaires : PASS ;
- 10 fichiers / 17 contrats, dont G2-PS-01 à G2-PS-08 : PASS ;
- 22 tests Playwright : PASS ;
- aucun skip, `only`, `todo`, test désactivé ou timeout augmenté.

Preuve depuis un second clone :

- dossier :
  `C:\Users\julie\AppData\Local\Temp\bellepoule-kata-final-20260810-175328\repo` ;
- commit `d8c0b77a491ac62c7676eee6ea7473af02506985`, état Git vide avant installation ;
- cache npm dédié neuf et vide ; `npm ci --prefer-online` : 662 paquets, code 0 en 15,1 s ;
- `npm run gate` : code 0 en 117,0 s, mêmes totaux 49 + 17 + 22 ;
- `npm run check:test-integrity` : PASS.

Le détail G2 est dans [g2-report.md](gates/g2-report.md). Les E2E réécrivent leurs captures
réelles versionnées ; le clone est donc propre avant la recette, mais les PNG attendus changent
après son exécution (horodatage et données aléatoires de compétition).

## 3. CI et artefacts

Le workflow de branche exécute installation, smoke dev, gate total, build packagé, smoke du
répertoire packagé et scan des modules natifs sur Windows et Ubuntu.

Le workflow de release de `main` produit bien :

- Windows portable `.exe` ;
- installateur NSIS `.exe` ;
- Linux AppImage ;
- Linux `.deb`.

Il vérifie la taille, scanne l'ASAR, lance le portable Windows et l'AppImage sous Xvfb, puis
publie les fichiers avec `if-no-files-found: error`.

Run candidat : [GitHub Actions 31412024122](https://github.com/julienrous/bellepoule-kata-choregraphie/actions/runs/31412024122),
commit `8e027629b3eb2eeaab184d776d43caa555adea03`, conclusion `success` sur Windows et Ubuntu.

| Fichier                                       |             Taille | SHA-256                                                            |
| --------------------------------------------- | -----------------: | ------------------------------------------------------------------ |
| `Kata-Choregraphie-SL-Portable-0.1.0-x64.exe` |  96 207 315 octets | `FDC0CD33BBFCAF7CB5ED415A517A3BF13982E8CFC8FA95E20163C978D6DE9322` |
| `Kata-Choregraphie-SL-Setup-0.1.0-x64.exe`    |  96 420 356 octets | `C7D943C38F6699F5AC9BE86189CFB852B98C19EBCE869EAF86C1535E8FE08ECF` |
| `Kata-Choregraphie-SL-0.1.0-x86_64.AppImage`  | 119 630 067 octets | `FEA13BACD79F845926E74DDC9584DCC8E8A72740E7A421574A5C9F45DD1C5C2C` |
| `Kata-Choregraphie-SL-0.1.0-amd64.deb`        |  93 390 856 octets | `6A1361F6F5C8C9D422441B9EB9782D40EB92EDEBF2651FD0B30F02FC7E9578AC` |

Les quatre fichiers ont été téléchargés depuis ce run et hachés localement. La CI a réellement
lancé le portable Windows et l’AppImage, puis contrôlé `/table`, `/api/health`, la fenêtre
Electron, la taille et l’absence de module natif dans les deux ASAR. Le `.deb` et le NSIS ont été
construits et publiés, mais pas installés par le workflow.

## 4. Diagnostic des artefacts CI

Windows 10/11 64 bits, compte `DESKTOP-D0B1VP2\julie` non administrateur :

- portable CI téléchargé : démarrage réussi sans élévation, jeton moyen
  `S-1-16-8192` et `ELEVATED_ADMIN_TOKEN=False` ;
- `/table` chargé ;
- `/api/health` : 200, `ok:true`, port 8420 ;
- QR : `http://192.168.1.10:8420/j`, conforme à la carte Ethernet de la route par défaut ;
- ASAR : aucun module natif ;
- auto-test réel : `reachable:true` sur `http://192.168.1.10:8420/api/health` ;
- page d’aide rendue et inspectée : même Wi-Fi, réseau privé, pare-feu, isolation AP et saisie
  manuelle de l’URL ;
- les deux exécutables CI sont `NotSigned` selon `Get-AuthenticodeSignature`.

Le premier portable testé choisissait à tort `100.97.159.115`, adresse Tailscale. La sélection
a été corrigée pour pénaliser les interfaces Tailscale/ZeroTier/WSL/Hyper-V/Docker/VMware/
VirtualBox et privilégier un LAN privé physique. Un test reproduit exactement Tailscale + WSL +
Ethernet et exige `192.168.1.10`.

Le script NSIS contient bien une commande `netsh advfirewall` entrante, profil privé, TCP,
ports 8420 à 8430, suivie d’une suppression à la désinstallation. Elle n’a pas été exécutée avec
élévation pendant cette recette ; sa présence statique ne prouve ni son succès ni son effet.

L’AppImage CI a été exécutée sous Ubuntu/Xvfb et a ouvert le desktop en 6,4 s lors du run de
preuve, puis a passé le run final. Le `.deb` CI reste à installer sur un hôte Linux réel ; WSL2
ne remplace pas ce test matériel.

## 5. Hors ligne et trafic réseau

Éléments prouvés sur le portable Windows CI téléchargé :

- police Inter incluse dans l’ASAR ;
- aucun `src`/`href` HTTP distant dans HTML/CSS/JS packagés ;
- aucun auto-updater ni `electron-updater` ;
- au contrôle des sockets, le processus n’avait qu’une écoute `0.0.0.0:8420` et une connexion
  interne `127.0.0.1 ↔ 127.0.0.1:8420` ; aucune destination externe observée ;
- démarrage et navigation fonctionnels sans ressource web distante.

Non prouvé : coupure physique du câble/accès internet et capture exhaustive des paquets au
démarrage sur une machine isolée. Le poste devait conserver le réseau pour la collaboration ;
ce point reste donc **NON TESTÉ**, pas « passé par équivalence ».

## 6. Survie des données

Le scénario automatisé tue réellement le serveur par `SIGKILL` à trois moments :

1. avant une saisie, saisie effectuée hors ligne puis rejouée ;
2. après journal durable mais avant snapshot, via un point de crash actif seulement sous
   `NODE_ENV=test` ;
3. après acquittement et snapshot d’une troisième saisie.

Après chaque relance, l’outbox revient à zéro. Après la troisième, les trois retraits sont
présents et la table affiche **Reprendre la compétition en cours**. Chaque commande acceptée est
journalisée avec l'état résultant et synchronisée avant l'ACK ; un snapshot absent, ancien ou
corrompu est reconstruit depuis la dernière ligne complète. Les `.tmp` orphelins sont purgés.

PS-8 rejoue en plus le crash déterministe `mid-snapshot-before-rename`. Limite : ces preuves ne
remplacent pas une panne électrique matérielle réelle.

## 7. Dépendances et licences

- `npm run check:no-native` : passé dans le clone propre.
- Scan : aucun `binding.gyp`, `.node`, `node-gyp`, prébuild ou module natif de production.
- Scan ASAR Windows local : passé.
- 11 dépendances directes tierces.
- 211 couples paquet/version tiers de production, transitifs et optionnels compris.
- Inventaire exhaustif : [dependances-production-v0.1.0.md](dependances-production-v0.1.0.md).
- `buffers@0.1.1` ne déclare aucune licence et ne fournit aucun fichier de licence : risque à
  résoudre avant diffusion.
- Plusieurs dépendances transitives sont dépréciées, notamment `inflight`, `glob@7`,
  `rimraf@2`, `fstream`, `lodash.isequal`, `boolean` et `uuid@8`.

## 8. Documentation utilisateur

Le [guide utilisateur](guide-utilisateur.md) couvre : installation Windows/Linux, premier
lancement, réglages de veille et charge, routeur, préparation, appairage, déroulé, tablette
déconnectée, aide réseau, crash/reprise, exports et dossier de sauvegarde. Quatre captures ont
été prises depuis le portable Windows packagé, pas depuis le serveur de développement.

## 9. Consolidation de BACKLOG.md — Spec issues

| Entrée | Décision retenue                                                                                                             |
| ------ | ---------------------------------------------------------------------------------------------------------------------------- |
| SI-001 | CI complète — installation, lint, typecheck, tests et build — sur Windows et Linux.                                          |
| SI-002 | Electron épinglé à 39.8.10 pour conserver Node 22 ; une montée maintenue exige Node 24.                                      |
| SI-003 | Signature moteur à six arguments conservée, avec `ComputeOptions` optionnel pour phrases déclarées et taille de jury.        |
| SI-004 | Types stables ajoutés pour résultats, classement, erreurs et avertissements.                                                 |
| SI-005 | `PenaltyEvent.count` fige les unités/occurrences ; le serveur doit toujours le renseigner pour une formule.                  |
| SI-006 | Réclamation invalidée et hors-sujet DT soumis au vote puis à la validation présidentielle ; aucune exemption par défaut.     |
| SI-007 | Défauts et provenance sérialisés ; aucune variante réglementaire non documentée n’est inventée.                              |
| SI-008 | Sanction personnalisée typée par couleur : jaune/rouge numérique, noir éliminatoire ; vote choré, validation directe kata.   |
| SI-009 | Import v0 migré vers v1 puis validation stricte ; clés inconnues et incohérences refusées.                                   |
| SI-010 | Rangs séquentiels ; jury obligatoire si cascade indécidable ; non-classés ordonnés ; pénalités comparées à l’échelle finale. |
| SI-011 | `eligibleVoterCount` prioritaire ; abstentions et déconnectés restent dans l’électorat figé.                                 |
| SI-012 | Limite par club et aides descriptives non modélisées ; seul le contrôle par équipe est exposé.                               |
| SI-013 | Mappings de passages incompatibles avec les feuilles v1 refusés explicitement.                                               |
| SI-014 | Protocole persistant en base zéro, moteur en base un ; conversion dans l’adaptateur.                                         |
| SI-015 | Connexions validées contre l’ordre réel du compétiteur, jamais après sa dernière cellule.                                    |
| SI-016 | Identifiants de sanctions uniques dans tout le profil ; `custom` réservé.                                                    |
| SI-017 | Critère optionnel hors dénominateur mais composante `scaleToWeight` plafonnée à son poids.                                   |
| SI-018 | Une carte à effet formule garde l’id et la famille de vote de la carte.                                                      |
| SI-019 | Seconde sanction temporelle non rejetée pour le même entité/passage/motif refusée.                                           |

## 10. Paramètres configurables de SPEC-RULES §8

Les 27 entrées du registre sont des paramètres appartenant à l'organisateur ou à la FFE. Elles
ne sont pas en attente d'une validation FFE. Leur valeur initiale reste documentée afin que
chaque règlement exporté soit explicable et reproductible. Le dépôt ne contient plus aucun
marqueur de valeur en attente de confirmation FFE. L'éditeur expose catégories, cellules/passes,
critères/échelles/points, pondérations, durées, jury, votes, sanctions, bonus et départages ; les
codes d'export sont réglés dans l'écran Exports de la compétition.

| #   | Paramètre                         | Défaut actuel                           | Propriétaire                                  |
| --- | --------------------------------- | --------------------------------------- | --------------------------------------------- |
| K1  | Valeur des cellules kata          | parts égales de 75, soit 12,5           | `units.cellValuePolicy`                       |
| K2  | Passes des six cellules           | 6 par cellule                           | `units.cells[].passCount`                     |
| K3  | Valeur d’une passe                | cellule / nombre de passes              | `units.passValuePolicy`                       |
| K4  | Normalisation engagement /25      | proportionnelle, connexions incluses    | `components[engagement].normalization`        |
| K5  | Retrait répété sur une passe      | illimité, borné par plancher 0          | `maxOccurrencesPerPassPerCriterion`           |
| K6  | Durées kata                       | `null`, aucune proposition automatique  | timing catégorie dulon                        |
| K7  | Planchers kata                    | 0 sur /100 et /20                       | `combinedFloorZero`, `finalFloorZero`         |
| K8  | Plafond oubli de salut            | illimité                                | `fixedPenalties[missedSalute].maxOccurrences` |
| K9  | Départage kata                    | pénalités, technique, engagement, jury  | `tieBreak`                                    |
| K10 | Part des passages                 | technique run1, engagement run2         | `components[].runId`                          |
| C1  | Échelons N1                       | /3 : 1/2/3 ; /4 : 2/3/4                 | critères N1                                   |
| C2  | Phrase non réalisée               | 0 et incluse dans la moyenne            | `units.missedUnitPolicy`                      |
| C3  | Pourcentage d’opposition manquant | pourcentage entamé, `ceil`              | formule `missingOpposition`                   |
| C4  | Tranches de dépassement           | `ceil(secondes/10)`                     | formule `overDuration`                        |
| C5  | Durée sous le minimum             | même formule que dépassement            | formule `underDuration`                       |
| C6  | Créneau mouvement d’ensemble      | 780 s                                   | `slotSeconds`                                 |
| C7  | Opposition mouvement d’ensemble   | aucune                                  | `opposition:null`                             |
| C8  | Agrégation de départage N1/N2     | moyenne simple                          | `tieBreak[].aggregation`                      |
| C9  | Majorité                          | strictement plus que `floor(N/2)`       | `vote.majority`                               |
| C10 | Président note/vote               | non/non                                 | compétition + `vote.presidentVotes`           |
| C11 | Réclamation invalidée/hors-sujet  | vote puis validation président          | `vote.exemptCardIds:[]`                       |
| C12 | Moyenne tronquée petit jury       | moyenne simple si N < 4 + avertissement | `trimmedMeanMinJury`                          |
| C13 | Plancher NFP                      | 0                                       | `finalFloorZero`                              |
| C14 | Classe des phrases                | table, correction président tracée      | donnée de compétition                         |
| C15 | Plafond carton vert               | 1 par performance                       | `greenCard.maxOccurrences`                    |
| G1  | Code Arme XML                     | `SL`                                    | export XML                                    |
| G2  | Codes Statut .fff/XML             | `Q/A/F/E`, `t/p`, éliminés omis .fff    | mapping export                                |

## 11. Limitations et bugs non corrigés

### Bloquants

- Installation réelle du NSIS et du `.deb` non exécutée.
- Pare-feu NSIS, coupure physique hors ligne et répétition six tablettes non exécutés.
- Licence de `buffers@0.1.1` non établie.

### Autres limites connues

- Exécutables Windows non signés : avertissement SmartScreen probable.
- Electron 39.8.10 hors branche maintenue.
- Sélection d’IP heuristique sans choix manuel en cas de plusieurs LAN physiques.
- Auto-test local incapable de prouver le trajet depuis une tablette.
- Portable sans création automatique de règle pare-feu.
- Glisser-déposer des ordres absent ; boutons ↑/↓ disponibles.
- Captures de gate réécrites et non déterministes après une suite propre.
- Icône Electron par défaut dans les paquets CI.
- Dépendances transitives anciennes/dépréciées ; aucun refactor ou upgrade de confort effectué.

## 12. Tag et décision de diffusion

Le tag `v0.1.0` n’est pas encore créé. Le candidat CI est disponible et vert, mais le tag
donnerait un faux signal de diffusion avant signature de la recette physique, installation
NSIS/`.deb` et décision explicite sur la licence non déclarée et les exécutables non signés. Les
notes de release sont prêtes dans `RELEASE-NOTES-v0.1.0.md` avec couverture et exclusions.

## 13. Check-list de répétition générale — routeur, six tablettes, vrais juges

Ne commencez cette répétition qu’après levée des blocages ci-dessus et téléchargement des
quatre artefacts depuis un même run CI candidat.

1. **Identifier les binaires.** Relever run CI, SHA, noms, tailles et SHA-256 des quatre
   fichiers. Succès : les quatre proviennent du même commit et aucun fichier local n’est utilisé.
2. **Installer Windows.** Sur un PC propre, lancer le NSIS et accepter l’élévation. Observer la
   fin sans erreur. Succès : application visible dans le menu Démarrer.
3. **Contrôler le pare-feu.** Vérifier la règle `Kata-Choregraphie-SL`, profil privé, TCP,
   8420-8430 et chemin installé. Succès : règle active et exactement ciblée.
4. **Tester le portable.** Sur un compte standard, lancer le portable. Succès : aucune demande
   de droits administrateur, `/table` visible et `health.ok=true`.
5. **Tester Linux AppImage.** Rendre exécutable et lancer sans internet. Succès : fenêtre,
   `/table` et `/api/health` opérationnels.
6. **Tester Linux `.deb`.** Installer puis lancer depuis le menu. Succès : mêmes contrôles et
   désinstallation propre.
7. **Couper internet physiquement.** Débrancher WAN/câble internet avant les démarrages, tout en
   gardant le routeur local. Capturer le trafic. Succès : zéro destination externe, aucune erreur
   de police/script/update et application entièrement utilisable.
8. **Préparer le routeur.** Désactiver isolation AP/réseau invités, choisir réseau privé, connecter
   PC + six tablettes. Succès : chaque appareil reçoit une IP du même sous-réseau.
9. **Préparer les tablettes.** Charge 100 %, secteur, veille 30 min, économie d’énergie coupée,
   un seul onglet. Succès : aucune tablette ne dort pendant 30 min.
10. **Créer une compétition d’essai.** Importer les participants, assigner le profil, vérifier
    catégories et ordres. Succès : état `Enregistré` et reprise proposée après relance contrôlée.
11. **Contrôler le QR.** Comparer l’IP affichée à la carte LAN du PC. Succès : pas d’IP VPN/WSL,
    QR ouvrable sur les six tablettes et auto-test vert.
12. **Appairer le jury.** Cinq juges et un président prennent leurs places. Succès : six noms et
    six présences vertes côté table, aucun slot dupliqué.
13. **Saisie simultanée.** Lancer un passage et faire saisir tous les juges. Succès : retours en
    moins d’une seconde, aucune note d’un juge visible par un autre avant validation.
14. **Déconnexion simple.** Couper le Wi-Fi d’une tablette, saisir plusieurs notes, reconnecter.
    Succès : bannière hors ligne, compteur exact, retour à zéro et aucun doublon.
15. **Remplacement tablette.** Éteindre une tablette et reprendre sa place avec une tablette de
    secours. Succès : ancienne session rejetée, feuille et notes conservées.
16. **Crash n°1 avant saisie.** Fin de tâche sur le PC, saisir hors ligne, relancer et reprendre.
    Succès : saisie rejouée une fois.
17. **Crash n°2 pendant une rafale.** Fin de tâche pendant plusieurs saisies. Succès : toutes les
    notes présentes après reconnexion, compteur zéro.
18. **Crash n°3 après validation.** Tuer juste après validation d’une feuille. Succès : feuille
    toujours validée, reprise proposée, classement identique.
19. **Votes et président.** Ouvrir un vote avec une tablette hors ligne, clôturer, faire valider
    par le président. Succès : électorat figé, abstention contre, bulletin tardif sans effet.
20. **Aide réseau.** Provoquer un échec en bloquant le port sur un poste de test. Succès : message
    utile et page d’aide compréhensible sans connaissance technique.
21. **Résultats et publication.** Valider toutes les feuilles, contrôler les calculs, publier.
    Succès : rien n’est public avant action, classement et écran public concordent.
22. **Exports.** Générer `.fff`, XML, XLSX, PDF et JSON, puis ouvrir chaque fichier. Succès : tous
    lisibles, accents corrects, valeurs identiques à l’écran.
23. **Sauvegarde finale.** Fermer l’application, copier le dossier `competitions` et les exports
    sur deux supports. Succès : relance sur le PC, bouton Reprendre et état complet.
24. **Désinstaller.** Désinstaller NSIS et vérifier la règle pare-feu. Succès : application et
    règle supprimées, sauvegardes conservées séparément.
25. **Signer la feuille de recette.** Noter date, personnes, matériels, run CI, SHA et chaque
    résultat. Succès : aucun point « non testé », aucun écart bloquant, décision GO explicite.
