# Rapport de gate G3 — Front table de marque

Commit : `ef5c5ee` · Date : 2026-08-10 · OS de vérification : Windows

## 1. Résultat du gate

- Commande : `npm run gate`
- Sortie complète (compteurs) :
  - Lint/typecheck : OK (0 erreur)
  - Vitest unitaire : `Test Files 8 passed (8) · Tests 29 passed (29)`
  - Vitest contrat : `Test Files 1 passed (1) · Tests 2 passed (2)`
  - Playwright : `6 passed` (fondations Electron incluses)
- Packaging : `npm run build` OK ; aucune dépendance native ; répertoire Windows produit dans `release/win-unpacked`.
- Calcul canonique : MARTIN 68,50 technique, 19,0625 engagement, 16,0125 final ; DURAND 16,125 et premier ; BERNARD forfait sans rang.

Captures exécutées par Playwright à 1280 × 800 :

- [Éditeur de règlement](g3/profile-editor.png)
- [Ordres des deux passages](g3/running-orders.png)

## 2. Fonctionnalités livrées

- Accueil et reprise d’une compétition persistée.
- Création et mise à jour d’une compétition kata ou chorégraphie.
- Bibliothèque de profils : duplication des profils officiels, édition, import/export JSON, assignation et suppression protégée.
- Import `.fff` UTF-8/BOM et Windows-1252, avec rapport ligne par ligne.
- Import CSV chorégraphie, équipes, rôles, capitaine unique, doublons de licence et projet chorégraphique classé par phrases.
- Saisie manuelle, statuts forfait/abandon/éliminé et suppression protégée après début d’un passage.
- Partitions kata, connexions déclarées et ordres indépendants des deux passages.
- Conduite avec chrono serveur, pause/reprise/fin, progression, présence et sanctions soumises au président.
- Résultats calculés depuis les seules feuilles validées, classement, correction avec motif obligatoire et trace d’audit.
- Persistance JSON, journal JSONL, snapshot autoritaire WebSocket et réouverture après redémarrage.

## 3. ▸ How to activate

1. Installer Node.js 22 LTS et npm 10.
2. Depuis la racine du dépôt :

   ```powershell
   npm ci
   npm run dev
   ```

3. Attendre l’ouverture de la fenêtre Electron sur `/table`.
4. Cliquer sur « Nouvelle compétition ».
5. Renseigner le nom, le mode, la catégorie, le niveau, la date et le nombre de juges, puis cliquer sur « Créer la compétition ».
6. Dans « Règlements », dupliquer le profil officiel du mode choisi, l’adapter et cliquer sur « Assigner à la compétition ».
7. Dans « Participants », importer un `.fff` en kata ou un CSV en chorégraphie.
8. Dans « Ordres de passage », cliquer sur « Tirage au sort », puis ajuster avec ↑/↓.
9. Ouvrir « Conduite », sélectionner un passage et cliquer sur « Lancer le passage ».
10. Ouvrir « Résultats » pour consulter les feuilles validées et le classement.

## 4. ▸ What to test

1. Créer « Open Kata de Test », mode Kata, Dulon, National, 14/03/2026, 3 juges. Succès : le bandeau affiche ces informations et « Enregistré ».
2. Dupliquer « Kata 2025-2026 », nommer la copie « Kata 2025-2026 (test) », passer la cellule 2 à 4 passes, modifier un barème et l’assigner. Succès : la copie porte « Révision 2 » et la liste des paramètres personnalisables reste visible.
3. Importer `tests/fixtures/participants-kata-win.fff`. Succès : 3 pratiquants et « MARTIN Léa » sans erreur d’accent.
4. Importer `tests/fixtures/participants-kata-bad.fff`. Succès : 1 ligne importée, 2 ignorées avec un motif pour chaque ligne.
5. Marquer BERNARD forfait, tirer l’ordre puis placer MARTIN devant DURAND avec ↑/↓. Succès : le premier et le second passage montrent le même ordre, BERNARD n’est pas ordonné.
6. Lancer le passage MARTIN et attendre deux secondes. Succès : le chrono affiche `00:02` sans rechargement ; terminer affiche un avertissement si les feuilles manquent.
7. Proposer « Sortie de l’espace ». Succès : la sanction affiche « En attente du président » puis « Validé » après la commande du président.
8. Recharger `/table`. Succès : la carte « Reprendre la compétition en cours » est l’action primaire et restaure participants, profil et ordres.
9. Créer une compétition Chorégraphie/Duel puis importer `tests/fixtures/participants-choreo-duel.csv`. Succès : 4 équipes avec un capitaine unique et les rôles des membres.
10. Exécuter `npm run gate` puis `npm run build`. Succès : toutes les commandes terminent avec un code 0.

## 5. Écarts et limites connus

- Le réordonnancement accessible par boutons ↑/↓ est automatisé ; le geste glisser-déposer n’est pas encore implémenté.
- La base reçue ne contenait pas la Phase 2. Cette branche livre le transport autoritaire, la persistance et les commandes nécessaires à G3, mais ne revendique pas le gate G2 exhaustif (rotation de sauvegardes, reprise `kill -9`, LRU persistante de 2 000 commandes et scénarios PS-1 à PS-8 restent à compléter).
- Les scénarios navigateur couvrent préparation, encodages, CSV choré, conduite, reprise, état vide et saisie manuelle. Le résultat numérique canonique est couvert au niveau unitaire et le flux table → président au niveau contrat, pas encore dans un même scénario Playwright avec les clients juges simulés.
- Aucun conflit de spécification nouveau n’a été identifié ; aucune entrée n’a été ajoutée à `BACKLOG.md` « Spec issues ».
