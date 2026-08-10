# Rapport de gate G4 — Front juges et président, mode Kata

Branche : `agent/phase-4-judge-president` · Date : 2026-08-10 · OS de vérification : Windows

## 1. Résultat du gate

- Commande : `npm run gate`
- Sortie complète mesurée :
  - Lint/typecheck : OK (0 erreur)
  - Vitest unitaire : `Test Files 9 passed (9) · Tests 32 passed (32)`
  - Vitest contrat : `Test Files 1 passed (1) · Tests 2 passed (2)`
  - Playwright : `12 passed`
- Scénario canonique : 3 juges et 1 présidente, deux passages de MARTIN et DURAND, coupure réseau, cartons/malus, erreur volontaire puis correction tracée ; classement final **1er DURAND 16,13, 2e MARTIN 16,01, BERNARD Forfait**.

| Test du gate                                                           | Résultat automatisé         |
| ---------------------------------------------------------------------- | --------------------------- |
| G4-E2E-01 — kata canonique complet, correction et classement exact     | PASS                        |
| G4-E2E-02 — code, slot occupé, reprise forcée et ancien token invalidé | PASS                        |
| G4-E2E-03 — retrait instantané, suppression, annulation et plancher    | PASS (UI + contrat serveur) |
| G4-E2E-04 — signalement carton local, sans commande réseau             | PASS                        |
| G4-E2E-05 — validation présidentielle et carton personnalisé           | PASS                        |
| G4-E2E-06 — verrouillage avant lancement et ouverture après fin        | PASS                        |
| G4-E2E-07 — brouillon/validée sans divulgation inter-juges             | PASS                        |

Captures Playwright à 768 × 1024 :

- [Appairage et choix du slot](g4/pairing-slots.png)
- [Liste des passages](g4/judge-passages.png)
- [Saisie technique du premier passage](g4/judge-run1.png)
- [Saisie engagement du second passage](g4/judge-run2.png)
- [File présidentielle](g4/president-queue.png)
- [Carton personnalisé](g4/president-custom-card.png)

## 2. ▸ How to activate

1. Depuis la racine du dépôt :

   ```powershell
   git switch agent/phase-4-judge-president
   npm ci
   npm run dev
   ```

2. Dans la fenêtre Electron ouverte sur `http://127.0.0.1:8420/table`, créer une compétition Kata, lui assigner « Kata 2025-2026 », importer les participants et préparer les deux ordres de passage.
3. Relever le code d’accès affiché par la table, puis ouvrir `http://<IP-DU-PC>:8420/j?code=<CODE>` sur chaque tablette juge.
4. Saisir le prénom, choisir « Juge 1 », « Juge 2 » ou « Juge 3 », puis lancer le passage depuis la table.
5. Ouvrir `http://<IP-DU-PC>:8420/president?code=<CODE>` sur la tablette du président et choisir « Président ».
6. Sur les juges, utiliser « Lancer la saisie », saisir les retraits ou les grilles, ouvrir « Récapitulatif », puis « Valider mes notes » après la fin du passage.
7. Sur le président, traiter « Cartons et malus » ou utiliser « + Ajouter un carton ».
8. Pour rejouer exactement le gate :

   ```powershell
   npm run gate
   ```

## 3. ▸ What to test

1. **Faire** : scanner le QR avec trois tablettes et la tablette présidentielle. **Saisir** : Camille, Maxime, Claire et Solène. **Succès si** : l’appairage dure moins de 30 s et quatre pastilles vertes avec les prénoms apparaissent à la table.
2. **Faire** : lancer MARTIN au premier passage et saisir les retraits de `SPEC-RULES.md` §6.1. **Succès si** : les récapitulatifs indiquent 68,5 / 69,75 / 67,25.
3. **Faire** : couper le wifi de Claire en cellule 4, saisir six retraits puis rétablir le wifi. **Succès si** : la bannière annonce la conservation locale, le compteur revient à zéro et aucun retrait n’est doublé.
4. **Faire** : verrouiller l’écran d’une tablette une minute puis le déverrouiller. **Succès si** : le même slot est repris automatiquement, sans perte ni doublon.
5. **Faire** : au second passage, laisser « Concentration et respiration » vide en cellule 6. **Succès si** : la validation est désactivée avec la raison exacte et la ligne ramène à la cellule 6.
6. **Faire** : valider la feuille, puis tenter de toucher une autre note. **Succès si** : les boutons sont en lecture seule et le bandeau demande de s’adresser à la table.
7. **Faire** : proposer depuis la table une sortie d’espace, un carton jaune et un carton rouge. **Succès si** : Solène peut les valider à la suite sans confusion et les valeurs proviennent du profil.
8. **Faire** : ajouter depuis le président un carton rouge « Comportement dangereux hors passage », puis un carton noir dans une compétition jetable. **Succès si** : le rouge est immédiatement visible à la table et le noir exige « Éliminer » avant de classer le pratiquant « Éliminé ».
9. **Faire** : corriger à la table Fluidité C3 du juge 2 de 7 à 9 avec le motif fourni dans `TESTPLAN.md`. **Succès si** : le classement passe de MARTIN 15,99 à 16,01, DURAND reste premier à 16,13 et la correction figure dans le journal JSONL.

Les quatre vérifications sur matériel réel prévues par `TESTPLAN.md` §2.4(b) restent à exécuter en salle avec le routeur, une tablette Android et une tablette iOS ; les équivalents Chromium tactiles et coupure réseau sont automatisés.

## 4. Écarts à la spec

Aucun écart fonctionnel identifié pour la phase 4. Les votes chorégraphiques et la saisie N1/N2 restent volontairement réservés à la phase 5.
