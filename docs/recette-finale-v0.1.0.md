# Rapport de recette finale — candidat v0.1.0

Date : 10 août 2026 · Statut : **NO-GO — ne pas diffuser**

## 1. Verdict

Le candidat ne peut pas être étiqueté `v0.1.0` ni diffusé. Trois blocages suffisent à ce
verdict :

1. le gate G2 normatif n’existe pas dans la suite exécutée et plusieurs exigences G2 sont
   absentes du code ;
2. GitHub n’enregistre pas le workflow `release.yml`, absent de la branche par défaut, donc la
   CI ne produit actuellement aucun binaire de release ;
3. les essais matériels exigés — quatre artefacts CI, Windows/Linux, pare-feu NSIS, coupure
   physique d’internet, routeur et six tablettes — ne peuvent pas être déclarés passés.

Deux défauts de sûreté découverts pendant la recette ont été corrigés : mauvaise IP du QR en
présence de Tailscale et perte possible d’une saisie si le processus mourait entre journal et
snapshot. Ces corrections sont couvertes par des tests, mais ne lèvent pas les blocages G2/CI.

## 2. Régression depuis un clone propre

Clone de départ :
`C:\Users\julie\AppData\Local\Temp\bellepoule-kata-recette-v0.1.0-20260810-155352\repo`
au commit `f0e40457ac8ec5dcca2d605e6aaee6b500276e60`.

- Clone distant neuf, état Git vide avant installation.
- Cache npm dédié neuf : 0 entrée avant `npm ci`.
- Node `22.23.2`, npm `10.9.8`.
- `npm ci --cache <cache-vierge> --prefer-online` : 662 paquets, code 0.
- `npm run gate` : code 0 en 115,4 s.
- 12 fichiers / 46 tests unitaires passés.
- 1 fichier / 2 tests de contrat passés.
- 22 tests Playwright passés.
- `npm run check:test-integrity` passé : aucun only, skip, todo ou fixme.
- Aucun délai de test ni timeout produit n’a été augmenté.

Après les deux corrections ciblées, la suite cumulée a été rejouée dans l’arbre de travail :
12 fichiers / 48 tests unitaires, 2 contrats et 22 e2e passés en 173,4 s. Le scénario de crash
étendu reste sous son délai existant de 45 s.

### Réserve bloquante sur la formule « G0→G7 »

`npm run gate` passe tous les tests présents, mais ne rejoue pas le gate G2 décrit par
TESTPLAN.md :

- `docs/gates/g2-report.md` est absent ;
- aucun test `G2-PS-01` à `G2-PS-08` ;
- aucun test `G2-SRV-01` à `G2-SRV-21` ;
- les deux contrats existants portent le préfixe G3 ;
- le rapport G3 reconnaît explicitement que G2 n’est pas exhaustif.

L’inspection confirme notamment : messages WebSocket non validés par Zod, ensemble de cmdId
non borné à 2 000, absence d’expiration heartbeat, `RESYNC` diffusé à tous, absence de rotation
des snapshots et absence de rejeu autoritaire du journal. Un gate vert ne peut donc pas être
présenté comme une preuve totale G0→G7.

Autre effet observé : le gate lancé dans le clone propre réécrit dix PNG versionnés des rapports
G3 à G7. Le résultat reste vert, mais le clone n’est plus propre après exécution ; les captures
ne sont pas déterministes octet pour octet.

## 3. CI et artefacts

### CI de branche

Le run CI `31392060463` est vert sur Windows et Ubuntu au commit de code `2c84bdd`. Le commit
suivant `f0e4045` ne modifie que le rapport G7 et porte `[skip ci]`.

### Workflow de release

Le fichier de branche prévoit bien :

- Windows portable `.exe` ;
- installateur NSIS `.exe` ;
- Linux AppImage ;
- Linux `.deb`.

Mais GitHub ne liste que le workflow `CI`. Un essai par tag candidat n’a déclenché aucun run :
`release.yml` n’est pas enregistré car il n’existe pas sur la branche par défaut. Le tag
temporaire a été supprimé localement et à distance immédiatement après ce constat.

Conclusion : **0 artefact CI de release disponible**, donc aucun des quatre fichiers réels n’a
pu être téléchargé, haché ou exécuté. Les binaires locaux ne sont pas recevables comme preuve
de ce point.

## 4. Diagnostic des binaires locaux — preuve secondaire uniquement

Windows 10/11 64 bits, compte `DESKTOP-D0B1VP2\julie` non administrateur :

- portable local : démarrage réussi sans élévation ;
- `/table` chargé ;
- `/api/health` : 200, `ok:true`, port 8420 ;
- QR : `http://192.168.1.10:8420/j`, conforme à la carte Ethernet de la route par défaut ;
- auto-test : `reachable:true` sur la même URL LAN ;
- aide réseau : texte français clair, Wi-Fi, profil privé, pare-feu, isolation AP et conseils
  tablette ;
- ASAR : aucun module natif ;
- NSIS et portable produits localement au-dessus de 96 Mo ;
- les deux exécutables locaux sont `NotSigned` selon `Get-AuthenticodeSignature`.

Le premier portable testé choisissait à tort `100.97.159.115`, adresse Tailscale. La sélection
a été corrigée pour pénaliser les interfaces Tailscale/ZeroTier/WSL/Hyper-V/Docker/VMware/
VirtualBox et privilégier un LAN privé physique. Un test reproduit exactement Tailscale + WSL +
Ethernet et exige `192.168.1.10`.

Le script NSIS contient bien une commande `netsh advfirewall` entrante, profil privé, TCP,
ports 8420 à 8430, suivie d’une suppression à la désinstallation. Elle n’a pas été exécutée avec
élévation pendant cette recette ; sa présence statique ne prouve ni son succès ni son effet.

Les paquets Linux n’existent pas dans la CI et n’ont pas été exécutés. WSL2 Ubuntu 26.04 est
présent sur le poste, mais il ne remplace pas un test des artefacts CI demandés.

## 5. Hors ligne et trafic réseau

Éléments prouvés sur le portable Windows local :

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
présents et la table affiche **Reprendre la compétition en cours**. Le serveur utilise désormais
`appendFile(..., { flush:true })`, ne déduplique plus une commande dont la révision dépasse le
snapshot chargé et purge les `.tmp` UUID orphelins au démarrage.

Limite : cela prouve la survie des saisies tablette couvertes. Cela ne remplace pas les crash
points exhaustifs PS-8, la rotation des sauvegardes, le rejeu complet du WAL ni un test de panne
électrique.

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

## 10. Paramètres SPEC-RULES §8 encore [À CONFIRMER FFE]

Les 27 entrées du registre restent non confirmées ; aucune confirmation FFE n’est documentée.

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

- G2 absent/incomplet, donc résilience et protocole non certifiés.
- Workflow de release non enregistré sur GitHub ; aucun binaire CI.
- Aucun essai réel des quatre artefacts CI sur Windows et Linux.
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
- Icône Electron par défaut dans les paquets locaux.
- Dépendances transitives anciennes/dépréciées ; aucun refactor ou upgrade de confort effectué.

## 12. Tag et décision de diffusion

Le tag `v0.1.0` n’est pas créé. Le créer aurait déclenché zéro release et donné un signal de
diffusion malgré les blocages. Les notes de release sont préparées dans
`RELEASE-NOTES-v0.1.0.md`, avec couverture et exclusions explicites.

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
