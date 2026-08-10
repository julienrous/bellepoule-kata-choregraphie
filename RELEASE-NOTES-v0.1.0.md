# Notes de release v0.1.0 — candidat de recette

Statut de la recette du 10 août 2026 : **candidat automatisé vert, diffusion encore bloquée**.
Le tag final `v0.1.0` ne sera créé qu'après les essais matériels des artefacts CI et la décision
explicite de diffusion.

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

- Installateur NSIS et règle pare-feu non exécutés avec élévation sur un Windows de recette.
- `.deb` non installé sur un hôte Linux réel ; AppImage CI exécutée avec succès sous Ubuntu.
- Test hors ligne par coupure physique et observation réseau au démarrage non réalisé.
- Répétition avec routeur dédié, six tablettes et vrais juges non réalisée.
- Les 27 entrées de SPEC-RULES §8 sont des paramètres de règlement configurables par
  l'organisateur ou la FFE ; aucune validation de valeur par la FFE n'est attendue par le logiciel.
- `buffers@0.1.1`, dépendance transitive, ne déclare aucune licence.
- Les deux exécutables Windows CI ne sont pas signés numériquement.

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

1. Installer le NSIS et le `.deb` issus du run CI `31412024122` sur les hôtes cibles.
2. Exécuter les essais physiques hors ligne, pare-feu et six tablettes.
3. Résoudre ou accepter formellement les risques de licence et de signature.
4. Signer la recette, puis seulement créer le tag final.
