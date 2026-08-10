# Notes de release v0.1.0 — candidat de recette

Statut de la recette du 10 août 2026 : **candidat automatisé vert, diffusion encore bloquée**.
Le tag final `v0.1.0` ne sera créé qu'après production et essai des artefacts CI.

## Couverture fonctionnelle du candidat

- Application Electron locale Windows/Linux, serveur HTTP sur les ports 8420 à 8430.
- Table de marque, tablettes juges, président et écran public sur réseau local.
- Kata et chorégraphie : préparation, appairage, conduite, notes, sanctions, votes,
  classements et corrections auditées.
- Imports `.fff`/CSV et exports `.fff`, XML FFE, XLSX, PDF et JSON national.
- Profils de règlement versionnés, démonstrations déterministes et reprise de compétition.
- Police Inter embarquée, aucune ressource web distante ni vérification de mise à jour.
- QR utilisant l’interface LAN physique plutôt qu’une interface Tailscale/WSL connue.
- Rejeu des saisies tablette après trois arrêts brutaux à des moments distincts.
- Gate G2 : schémas réseau stricts, matrice des rôles, heartbeat, resynchronisation ciblée,
  déduplication bornée et scénarios PS-1 à PS-8.
- Les paramètres du règlement (critères, points, cellules, passes, durées, jury, sanctions,
  votes, départages et codes d'export) sont modifiables dans un profil dupliqué.
- Aucun module natif dans l’arbre de production ni dans l’ASAR Windows local.

## Non couvert ou non validé — bloquant avant diffusion

- Le workflow GitHub `release.yml` n’est pas enregistré parce qu’il n’existe pas sur la
  branche par défaut ; aucun artefact CI de release n’a donc été produit.
- Les quatre artefacts CI réels n’ont pas pu être téléchargés ni testés.
- Installateur NSIS et règle pare-feu non exécutés avec élévation sur un Windows de recette.
- AppImage et `.deb` non exécutés sur un hôte Linux à partir des artefacts CI.
- Test hors ligne par coupure physique et observation réseau au démarrage non réalisé.
- Répétition avec routeur dédié, six tablettes et vrais juges non réalisée.
- Les 27 entrées de SPEC-RULES §8 sont des paramètres de règlement configurables par
  l'organisateur ou la FFE ; aucune validation de valeur par la FFE n'est attendue par le logiciel.
- `buffers@0.1.1`, dépendance transitive, ne déclare aucune licence.
- Les exécutables Windows locaux contrôlés ne sont pas signés numériquement.

## Limitations connues

- La sélection d’IP est heuristique : avec plusieurs cartes physiques privées actives, aucune
  interface ne peut être choisie manuellement dans l’application.
- L’auto-test prouve que le PC répond sur sa propre IP LAN ; il ne peut pas prouver qu’une
  tablette traverse réellement le pare-feu ou l’isolation du routeur.
- Le portable ne crée pas lui-même la règle pare-feu ; il dépend de la demande Windows ou
  d’une règle créée manuellement.
- Le glisser-déposer des ordres de passage annoncé par le plan manuel G3 n’est pas livré ; les
  boutons accessibles ↑/↓ fonctionnent.
- Electron 39.8.10 est conservé pour Node 22 mais n’est plus une branche maintenue en amont.

## Avant de créer `v0.1.0`

1. Mettre `release.yml` sur la branche par défaut, puis produire un candidat CI.
2. Tester les quatre fichiers issus de ce même run sur Windows et Linux.
3. Exécuter les essais physiques hors ligne, pare-feu et six tablettes.
4. Résoudre ou accepter formellement les risques de licence et de signature.
5. Obtenir la CI verte, puis seulement créer le tag final.
