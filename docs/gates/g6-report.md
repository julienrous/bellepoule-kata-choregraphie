# Rapport de gate G6 — Exports, écran public & confort

Branche : `agent/phase-6-choreography` · Date : 2026-08-10 · OS de vérification : Windows

## 1. Résultat du gate

- Commande : `npm run gate`
- Sortie complète mesurée :
  - Lint/typecheck : OK (0 erreur)
  - Vitest unitaire : `Test Files 11 passed (11) · Tests 41 passed (41)`
  - Vitest contrat : `Test Files 1 passed (1) · Tests 2 passed (2)`
  - Playwright : `16 passed`
- Build applicatif exécuté par le gate : frontend, serveur et Electron compilés avec
  succès.
- Contrôle des dépendances : `No native production dependency found.`
- Goldens : 8 sorties déterministes comparées au manifeste SHA-256
  `tests/golden/phase6-sha256.json` sous `KCSL_TEST_NOW`.

| Test du gate                                              | Résultat automatisé                               |
| --------------------------------------------------------- | ------------------------------------------------- |
| G6-EXP-01 — .fff WIN, CRLF, Windows-1252 et éliminés omis | PASS (octets + golden)                            |
| G6-EXP-02 — .fff UTF8 sans BOM                            | PASS (octets + golden)                            |
| G6-EXP-03 — XML FFE Latin-1 `CompetitionIndividuelle`     | PASS (contenu + golden)                           |
| G6-EXP-04 — .xlsx classement et détail par juge           | PASS (relecture exceljs + golden)                 |
| G6-EXP-05 — JSON national kata                            | PASS (schéma Zod strict + valeurs canoniques)     |
| G6-EXP-06 — JSON national chorégraphie                    | PASS (Alpha 21,82 + Golf/Hotel départagés)        |
| G6-EXP-07 — PDF classement                                | PASS (magic, taille et texte relu par pdfjs-dist) |
| G6-EXP-08 — PDF feuilles vierges depuis le profil         | PASS (3 pages et critères du profil)              |
| G6-EXP-09 — PDF fiche compétiteur et 404                  | PASS                                              |
| G6-EXP-10 — erreurs 400/404/409 et instantané courant     | PASS                                              |
| G6-E2E-11 — écran public et publication explicite         | PASS (UI + protocole)                             |
| G6-E2E-12 — journal d’audit, filtres et recherche         | PASS (UI + correction motivée)                    |
| G6-E2E-13 — mode démo déterministe et restauration        | PASS (Kata + Choré)                               |

Captures Playwright :

- [Écran public après révélation](g6/public-result.png)
- [Centre d’exports](g6/exports.png)
- [Journal d’audit filtré](g6/audit.png)
- [Mode démo Kata](g6/demo-kata.png)

## 2. ▸ How to activate

1. Depuis la racine du dépôt :

   ```powershell
   git switch agent/phase-6-choreography
   npm ci
   npm run dev
   ```

2. Ouvrir la table sur `http://127.0.0.1:8420/table`, puis créer ou reprendre une
   compétition.
3. Pour projeter, ouvrir `http://<IP-DU-PC>:8420/public` sur le PC relié à l’écran.
4. Dans « Conduite », terminer le passage et attendre la validation de toutes les feuilles,
   puis cliquer « Publier sur l’écran public ». La note et le classement live deviennent
   alors visibles ; aucune note non publiée n’est affichée.
5. Dans la navigation « Jour J », ouvrir « Exports », renseigner les métadonnées fédérales,
   cliquer « Enregistrer les métadonnées », puis « Exporter… » sur le format voulu.
6. Ouvrir « Journal d’audit » pour filtrer par rôle/type et rechercher un motif.
7. Depuis l’accueil, cliquer « Mode démo », puis « Kata » ou « Chorégraphie ». Pour revenir
   aux données officielles intactes, cliquer « Quitter la démo » dans le bandeau.

## 3. ▸ What to test

1. **Interopérabilité .fff WIN.** Dans « Exports », choisir « .fff Windows » et ouvrir le
   fichier dans BellePoule ou un éditeur Windows-1252. **Succès si** : « Léa » et « Zoé »
   ont leurs accents corrects, DURAND porte le rang 1 et la note 16.13.
2. **Classeur.** Exporter le `.xlsx`, l’ouvrir dans Excel puis LibreOffice. **Succès si** :
   les feuilles « Classement » et « Détail par juge » sont lisibles et les notes sont des
   nombres affichés avec deux décimales.
3. **Papier A4.** Exporter « PDF classement » puis « PDF feuilles vierges » et imprimer.
   **Succès si** : le classement tient sur A4 et chaque feuille contient les six cellules,
   les retraits et les critères d’engagement du règlement actif.
4. **Projection.** Ouvrir `/public` sur un écran à 5 m, terminer un passage et publier.
   **Succès si** : le nom est lisible avant la note, la note n’apparaît qu’après le clic et
   l’animation ne se rejoue pas au prochain snapshot identique.
5. **Formation.** Lancer la démo Kata puis Chorégraphie avec un juge débutant pendant dix
   minutes. **Succès si** : les surfaces portent toutes le bandeau de démo, les données sont
   identiques à chaque relance et « Quitter la démo » restaure la compétition officielle.

Les ouvertures dans les applications réelles, impressions papier et projection physique
restent à effectuer sur le matériel de salle ; les fichiers sont relus automatiquement par
iconv-lite, exceljs et pdfjs-dist, et les surfaces sont exercées par Chromium aux dimensions
tablette et projecteur.

## 4. Écarts à la spec

Aucun écart fonctionnel identifié. Le navigateur télécharge les exports via les endpoints
locaux ; le choix final du dossier par dialogue natif Electron reste un confort de packaging
de la phase 7 et ne modifie ni le contenu ni les formats G6.
