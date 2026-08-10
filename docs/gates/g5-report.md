# Rapport de gate G5 — Mode Chorégraphie

Branche : `agent/phase-5-choreography` · Date : 2026-08-10 · OS de vérification : Windows

## 1. Résultat du gate

- Commande : `npm run gate`
- Sortie complète mesurée :
  - Lint/typecheck : OK (0 erreur)
  - Vitest unitaire : `Test Files 10 passed (10) · Tests 37 passed (37)`
  - Vitest contrat : `Test Files 1 passed (1) · Tests 2 passed (2)`
  - Playwright : `14 passed`
- Scénario canonique : 7 juges et 1 présidente, quatre équipes, feuilles réglementaires,
  trois votes Alpha et classement final **Golf 23,00 / Hotel 23,00 / Beta 21,92 /
  Alpha 21,82**, avec départage N1 **16,0 vs 15,0**.

| Test du gate                                                                    | Résultat automatisé                       |
| ------------------------------------------------------------------------------- | ----------------------------------------- |
| G5-E2E-01 — duel national, 7 juges, moyenne tronquée, votes et classement exact | PASS (protocole réel + surface Résultats) |
| G5-E2E-02 — bataille régionale, déficit d’opposition 4 % → −4                   | PASS (serveur + moteur canonique)         |
| G5-E2E-03 — vote différé pendant N1, revote et bulletin tardif silencieux       | PASS (UI + serveur + client outbox)       |
| G5-E2E-04 — double chrono indépendant et suggestion de dépassement −2           | PASS (UI + serveur)                       |
| G5-E2E-05 — absence de run 2, projet verrouillé et bornes d’équipe              | PASS (UI + serveur)                       |
| G5-E2E-06 — juge 7 hors ligne conservé dans l’électorat                         | PASS (UI + serveur)                       |

Captures Playwright :

- [Double chrono et pilotage des phrases](g5/table-double-timer.png)
- [Saisie N1 phrase par phrase](g5/judge-n1.png)
- [Saisie N2 artistique](g5/judge-n2.png)
- [Modale de vote juge](g5/judge-vote.png)
- [Orchestration du vote par la présidente](g5/president-vote.png)
- [Résultats chorégraphiques](g5/choreo-results.png)

## 2. ▸ How to activate

1. Depuis la racine du dépôt :

   ```powershell
   git switch agent/phase-5-choreography
   npm ci
   npm run dev
   ```

2. Dans la fenêtre Electron sur `http://127.0.0.1:8420/table`, choisir « Nouvelle
   compétition », « Chorégraphie », la catégorie, le niveau et le nombre de juges.
3. Ouvrir « Règlements », sélectionner « Chorégraphie 2025-2026 », puis « Assigner à la
   compétition ».
4. Ouvrir « Participants », importer `tests/fixtures/participants-choreo-duel.csv`,
   déplier chaque équipe, choisir le nombre de phrases et « Créer le projet » ; ajuster
   les classifications Simple, Complexe ou Avancée.
5. Ouvrir « Ordres de passage », puis « Tirage au sort ».
6. Ouvrir `http://<IP-DU-PC>:8420/j?code=<CODE>` sur chaque tablette juge et
   `http://<IP-DU-PC>:8420/president?code=<CODE>` sur celle de la présidence ; prendre les
   slots affichés.
7. Dans « Conduite », lancer le passage, piloter « Phrase suivante », démarrer/arrêter
   « Opposition » pendant les échanges, puis « Terminer le passage » au second ding.
8. Les juges saisissent N1 pendant la performance, puis « Note artistique »,
   « Récapitulatif » et « Valider mes notes ».
9. Saisir au besoin les deux temps officiels, proposer la pénalité calculée, la soumettre
   au vote depuis la présidence, clore le vote et valider la proposition adoptée.
10. Ouvrir « Résultats » puis « Classement ».

## 3. ▸ What to test

1. **Double chrono.** Lancer Alpha, démarrer/arrêter plusieurs fois « Opposition », puis
   saisir 252 s / 155 s. **Succès si** : les chronos restent indépendants et seule la
   proposition « Dépassement 12 s → carton rouge ×2 (−2) » apparaît, sans application
   automatique.
2. **N1/N2.** Saisir deux phrases Simple avec Actions 3, Mouvements 2, Gestuelle 3, puis
   les cinq critères artistiques à 1. **Succès si** : N1 affiche 12,80, N2 affiche 5,00
   et la validation n’est possible qu’après la fin du passage et complétude totale.
3. **Rattrapage.** Laisser Wei sur la phrase 1 quand la table passe à la phrase 2.
   **Succès si** : « Phrase 2 en cours » apparaît sans changer son écran, la phrase 2
   reste inaccessible avant le pilotage table, et Wei peut revenir à la phrase 1.
4. **Vote déconnecté.** Ouvrir un vote à 7, couper le wifi de Wei, saisir cinq Pour et un
   Contre. **Succès si** : la présidence affiche « Juge 7 hors ligne — son silence compte
   contre l’adoption », peut clore à 6/7, puis doit encore valider la pénalité adoptée.
5. **Classement canonique.** Rejouer `npm run gate`. **Succès si** : le scénario G5
   vérifie Golf 23,00 devant Hotel 23,00 par N1 16,0 vs 15,0, puis Beta 21,92 et Alpha
   21,82, avec la mention « Notes extrêmes exclues ».

Les trois essais ergonomiques sur tablettes physiques prévus par `TESTPLAN.md` §2.5(b)
restent à effectuer en salle ; leurs équivalents tactiles Chromium, réseau hors ligne et
charge continue de saisie sont automatisés.

## 4. Écarts à la spec

Aucun écart fonctionnel identifié. Pour garder le gate rapide et déterministe, la saisie
tactile complète est exercée sur Alpha, tandis que le classement canonique des quatre
équipes passe par de vrais clients du protocole puis est vérifié sur la vraie surface
Résultats.
