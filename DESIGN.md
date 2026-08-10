# DESIGN.md — Kata-Choregraphie-SL

Autorité sur toute l'interface (cf. `agent.md` §2). Toute décision d'UI non couverte ici se
tranche par analogie avec ce document, jamais par goût personnel. Relis ce fichier au début
de chaque tâche frontend. Les valeurs réglementaires citées (retraits, barèmes, cartons)
sont des **exemples issus des profils par défaut** (SPEC-RULES.md) : l'UI les lit TOUJOURS
depuis le `RulesProfile` actif, jamais en dur. Les noms de commandes et de statuts cités
(`CLAIM_SLOT`, `status:'draft'`…) sont ceux de PROTOCOL.md — l'UI ne les affiche jamais
tels quels, elle affiche leur traduction française normée ici.

---

## 1. Intention

Un outil d'arbitrage officiel : autorité tranquille, zéro spectacle. Canvas clair famille
papier/porcelaine/encre, typographie légère, hairlines — le premium vient de la retenue
travaillée (espacement, finitions, alignements), pas de la décoration. La couleur est rare
et signifiante : quand un élément est coloré, c'est qu'il porte du sens d'arbitrage
(carton, état de connexion, passage en cours) ou qu'il est interactif.

## 2. Tokens

Implémentation : custom properties CSS dans `packages/frontend/src/styles/tokens.css`,
importé une seule fois à la racine de l'app. CSS pur, pas de Tailwind, pas de framework
de composants (agent.md §4.2).

### 2.1 Palette neutre (le fond de l'app)

| Token | Hex | Rôle (exclusif) | Contraste vérifié |
|---|---|---|---|
| `--paper` | `#F6F4EF` | Canvas de toutes les pages | avec `--ink` : **13,88:1** |
| `--porcelain` | `#FFFFFF` | Surfaces surélevées : cartes, panneaux, lignes de tableau actives | avec `--ink` : **15,25:1** |
| `--paper-sunken` | `#EFEBE3` | Zones en creux : en-têtes de tableau, zones désactivées, fond de champ | avec `--ink` : **12,83:1** |
| `--ink` | `#21262B` | Texte principal, chiffres, icônes | — |
| `--ink-2` | `#565E66` | Texte secondaire : labels, légendes, aides | sur `--paper` : **5,99:1**, sur `--porcelain` : **6,59:1** |
| `--ink-3` | `#98A0A8` | UNIQUEMENT éléments désactivés et filigranes décoratifs. **Jamais pour de l'information** (2,41:1 — sous le seuil, assumé car hors périmètre WCAG) | 2,41:1 (désactivé uniquement) |
| `--hairline` | `#E2DDD3` | Filets 1px : séparation par traits, pas par ombres | — |

### 2.2 L'accent et sa règle de rationnement

| Token | Hex | Rôle | Contraste |
|---|---|---|---|
| `--accent` | `#14555E` | **Interactif uniquement** : bouton primaire, liens, focus ring, segment sélectionné d'une échelle, onglet actif | texte sur `--paper` : **7,67:1** ; blanc sur fond `--accent` : **8,43:1** |

Règle de rationnement (stricte) :
- **Un seul bouton primaire (fond `--accent`) par écran.** Le bouton primaire est l'action
  que l'utilisateur est venu faire (« Lancer le passage », « Valider mes notes »).
- L'accent ne colore JAMAIS un titre, une icône décorative, un fond de section, un état
  non interactif. Si un élément accentué n'est pas cliquable, c'est un bug.
- L'accent ne sert jamais à signaler un état d'arbitrage : ça, c'est le rôle des couleurs
  fonctionnelles (§2.3).

### 2.3 Couleurs fonctionnelles (exemptées du rationnement — elles PORTENT le sens)

Chaque famille = un duo `tint` (fond) / `deep` (texte ou bord sur tint et sur `--paper`),
et pour les cartons un usage « plein » (fond `deep`, texte blanc).

**Cartons** (Livret 5 §VI.f ; Livret 4 §pénalités) :

| Token | Hex | Rôle | Contraste vérifié |
|---|---|---|---|
| `--card-yellow-tint` / `--card-yellow-deep` | `#FBEFC9` / `#6D5200` | Carton jaune (−0,5) : chip, file de validation | deep/tint : **6,40:1** ; deep/`--paper` : **6,69:1** |
| `--card-red-tint` / `--card-red-deep` | `#F9E4E0` / `#A02B1E` | Carton rouge (−1) ; aussi couleur d'erreur système et d'action destructive | deep/tint : **6,02:1** ; blanc/deep : **7,35:1** ; deep/`--paper` : **6,68:1** |
| `--card-black` | `#191C1F` | Carton noir (statut « Éliminé ») — fond plein, texte blanc | blanc/noir : **17,11:1** |
| `--card-green-tint` / `--card-green-deep` | `#E1F0E5` / `#1F6B3B` | Carton vert choré (bonification +0,5, Livret 4) ; aussi couleur de succès/confirmation | deep/tint : **5,52:1** ; blanc/deep : **6,51:1** ; deep/`--paper` : **5,93:1** |

**États de connexion** (bannière §6.8, présence des slots) :

| Token | Hex | Rôle | Contraste |
|---|---|---|---|
| `--status-ok` | `#1F6B3B` | Connecté / reconnecté (réutilise green-deep) | 5,93:1 sur `--paper` |
| `--status-lost` | `#A02B1E` | Hors ligne / slot déconnecté (réutilise red-deep) | 6,68:1 sur `--paper` |
| `--status-wait-tint` / `--status-wait-deep` | `#F8ECD2` / `#8A5A00` | En attente : reconnexion en cours, proposition non résolue, vote ouvert, bandeau mode démo | deep/tint : **5,06:1** ; deep/`--paper` : **5,39:1** |

**Fonds de passage** (exigence maquette client : fond différent par run ; mêmes tokens
pour les deux modes) :

| Token | Hex | Rôle | Contraste |
|---|---|---|---|
| `--run1-bg` / `--run1-deep` | `#EAF1F6` / `#33586E` | Fond des écrans du **1er passage kata** (technique) et de la **saisie N1 choré** (en direct). `deep` = libellé « 1er passage » / « Note technique » | `--ink`/bg : **13,37:1** ; deep/bg : **6,67:1** ; deep/`--paper` : **6,92:1** |
| `--run2-bg` / `--run2-deep` | `#F5EEDF` / `#7A5A22` | Fond des écrans du **2e passage kata** (engagement) et de la **saisie N2 choré** (artistique). `deep` = libellé « 2e passage » / « Note artistique » | `--ink`/bg : **13,20:1** ; deep/bg : **5,49:1** ; deep/`--paper` : **5,77:1** |

Règle : le fond de run s'applique à la page entière (liste filtrée sur ce run, écran de
saisie). Les surfaces posées dessus restent `--porcelain`. Un juge sait où il est SANS
lire : bleu porcelaine = 1er passage / N1, sable = 2e passage / N2. En choré, le passage
unique est `run1` (PROTOCOL.md §3.2) : les deux fonds distinguent les deux MOMENTS de
saisie (N1 pendant, N2 après), pas deux passages.

### 2.4 Typographie

**Famille unique : Inter** (variable font, licence SIL OFL), **embarquée dans le repo** :
`packages/frontend/src/assets/fonts/inter/InterVariable.woff2` + `OFL.txt`, déclarée en
`@font-face` avec `font-display: swap`. **Aucun CDN, aucune requête réseau de police**
(l'app tourne sans internet). Fallback : `system-ui, -apple-system, "Segoe UI", sans-serif`.

Poids autorisés : **300** (display), **400** (corps), **500** (labels, emphase, boutons).
**Jamais 600+.** L'emphase se fait par le poids 500, la taille ou `--ink` vs `--ink-2`,
jamais par du gras lourd.

Tous les chiffres (notes, chronos, tableaux) : `font-variant-numeric: tabular-nums` —
obligatoire, sinon les colonnes de notes dansent.

| Token | Taille / interligne | Usage |
|---|---|---|
| `--text-xs` | 13px / 1.4 | légendes, métadonnées, journal d'audit |
| `--text-sm` | 15px / 1.45 | texte secondaire, cellules de tableau denses |
| `--text-md` | 17px / 1.5 | corps par défaut (tablettes : jamais moins pour du contenu) |
| `--text-lg` | 20px / 1.4 | labels de critères sur écrans juges, lignes de liste |
| `--text-xl` | 24px / 1.3 | titres de section, nom du pratiquant en saisie |
| `--display-sm` | 32px / 1.2, poids 300, `letter-spacing: -0.01em` | titres d'écran, code d'accès |
| `--display-md` | 44px / 1.1, poids 300, `-0.02em` | chrono table, totaux |
| `--display-lg` | 64px / 1.05, poids 300, `-0.02em` | nom compétiteur écran public |
| `--display-xl` | 144px / 1, poids 300, `-0.02em`, tabular | note finale écran public (lisible à 10 m sur 1080p) |

### 2.5 Espacement

Échelle unique, base 4 : `--space-1` 4px, `--space-2` 8px, `--space-3` 12px, `--space-4`
16px, `--space-5` 24px, `--space-6` 32px, `--space-7` 48px, `--space-8` 64px, `--space-9`
96px. Rythme généreux : sections d'écran séparées d'au moins `--space-7` ; les écrans
juges respirent (`--space-5` minimum entre groupes tactiles pour éviter les erreurs de
doigt). Aucune valeur hors échelle.

### 2.6 Radius (3 valeurs, pas une de plus)

`--radius-control` 6px (boutons, champs, segments d'échelle) ; `--radius-surface` 12px
(cartes, panneaux, modales) ; `--radius-pill` 999px (chips carton, badges d'état, points
de présence).

### 2.7 Ombres et hairlines

La séparation se fait par filets 1px (`--hairline`) et niveaux de surface (`--paper` /
`--porcelain` / `--paper-sunken`), pas par ombres. Deux ombres seulement :
`--shadow-1: 0 1px 2px rgba(33, 38, 43, 0.05)` (cartes posées) ;
`--shadow-2: 0 6px 24px rgba(33, 38, 43, 0.07)` (modales, dropdowns — éléments réellement
au-dessus du flux). Rien d'autre. Pas de glow, pas de blur décoratif.

### 2.8 Z-index (échelle déclarée, aucune valeur sauvage)

`--z-base: 0` (flux) ; `--z-sticky: 100` (en-têtes collants, bannière de connexion,
bandeau mode démo) ; `--z-dropdown: 200` (menus, popovers) ; `--z-modal: 300` (modales +
leur voile, modale de vote) ; `--z-critical: 500` (toasts, alerte de reconnexion).
Interdit : 999, 9999, valeurs ad hoc.

### 2.9 Bloc de référence

```css
:root {
  /* neutrals */
  --paper: #F6F4EF; --porcelain: #FFFFFF; --paper-sunken: #EFEBE3;
  --ink: #21262B; --ink-2: #565E66; --ink-3: #98A0A8; --hairline: #E2DDD3;
  /* accent — interactive only, one primary button per screen */
  --accent: #14555E;
  /* functional: cards */
  --card-yellow-tint: #FBEFC9; --card-yellow-deep: #6D5200;
  --card-red-tint: #F9E4E0;    --card-red-deep: #A02B1E;
  --card-black: #191C1F;
  --card-green-tint: #E1F0E5;  --card-green-deep: #1F6B3B;
  /* functional: connection */
  --status-ok: #1F6B3B; --status-lost: #A02B1E;
  --status-wait-tint: #F8ECD2; --status-wait-deep: #8A5A00;
  /* functional: run backgrounds */
  --run1-bg: #EAF1F6; --run1-deep: #33586E;
  --run2-bg: #F5EEDF; --run2-deep: #7A5A22;
  /* radius */
  --radius-control: 6px; --radius-surface: 12px; --radius-pill: 999px;
  /* shadows */
  --shadow-1: 0 1px 2px rgba(33, 38, 43, 0.05);
  --shadow-2: 0 6px 24px rgba(33, 38, 43, 0.07);
  /* z-scale */
  --z-base: 0; --z-sticky: 100; --z-dropdown: 200; --z-modal: 300; --z-critical: 500;
}
```

## 3. Le geste signature : la révélation de note (écran public)

**UN geste mémorable dans toute l'app, et il vit sur `/public`** — la seule surface où
une animation ne coûte rien à personne (lecture seule, basse fréquence, moment solennel :
la délibération puis l'annonce, Livret 5 §VII).

Déroulé exact, déclenché à la réception d'un STATE où un passageId vient d'apparaître
dans `publicDisplay.publishedPassageIds` (la table a publié via `PUBLISH_RESULT`) :

1. **t = 0 ms** : un filet 1px `--hairline` se trace sous l'emplacement de la note —
   `transform: scaleX(0 → 1)`, `transform-origin: center`, 300 ms,
   `cubic-bezier(0.22, 1, 0.36, 1)`.
2. **t = 180 ms** : les chiffres de la note (`--display-xl`, ex. « 16,25 ») apparaissent
   un à un, de gauche à droite : chaque chiffre `translateY(14px → 0)` + `opacity 0 → 1`,
   420 ms, `cubic-bezier(0.16, 1, 0.3, 1)`, décalage de 70 ms entre chiffres. La virgule
   et le « / 20 » suivent le même traitement.
3. **t ≈ 900 ms** : tout est posé, plus rien ne bouge. Le libellé « Note finale » en
   `--text-xl` `--ink-2` était présent dès t = 0 (jamais de contenu dont l'existence
   dépend d'une animation).

Contraintes : `transform` + `opacity` uniquement ; le geste ne se rejoue jamais deux fois
pour la même note ; si une nouvelle note arrive pendant l'animation, elle est interrompue
et la nouvelle se joue depuis t = 0 (interruptible).

**Fallback `prefers-reduced-motion: reduce`** : aucun mouvement — la note apparaît
entière en un fondu d'opacité de 150 ms. Même information, même moment.

Ce geste n'existe QUE là. Ni sur les tablettes juges, ni sur la table, ni sur l'écran
président. Un seul accessoire, bien porté.

## 4. Inventaire des écrans

### 4.0 Doctrines transverses (s'appliquent à CHAQUE écran, sans exception)

**États de premier rang :**
- **Vide** : jamais une page blanche. Un titre `--text-xl`, une phrase d'explication
  `--ink-2`, et l'action qui remplit l'écran (ex. « Aucun participant — Importer un
  fichier .fff » avec le bouton). Pas d'illustration décorative.
- **Chargement** : spinner sobre (rotation continue, seul élément autorisé en animation
  infinie) + libellé (« Chargement de la compétition… »). Pas de skeleton animé, pas de
  shimmer. Au-delà de 5 s : ajouter « Cela prend plus de temps que prévu. Vérifiez le
  wifi de la salle. »
- **Erreur** : encadré `--card-red-tint` / texte `--card-red-deep`, message humain (§7),
  action de récupération (« Réessayer »), jamais de stack trace, jamais de code d'erreur
  seul.
- **Hors ligne** (tablettes `/judge`, `/president`, et `/public` si distant) : la bannière
  §6.8 est PERMANENTE (toujours montée, `--z-sticky`). L'écran reste utilisable : les
  saisies vont dans l'outbox (PROTOCOL.md §5.2), l'UI l'affiche : « Hors ligne — vos
  saisies sont conservées ». À la reconnexion : « Reconnecté », resync par snapshot,
  jamais de perte visible.
- **Mode démo** (`state.info.demo === true`) : bandeau permanent `--status-wait-tint` /
  `--status-wait-deep` en haut de TOUTES les surfaces : « Mode démo — aucune donnée
  officielle », avec sur `/table` le bouton « Quitter la démo » (`EXIT_DEMO`).

**Discipline d'affichage (normative — PROTOCOL.md §3.1 et §6.2 la délèguent ici).**
L'état complet est diffusé identique à tous les rôles ; c'est l'UI, et elle seule, qui
s'interdit d'afficher ce qui suit :
1. **Le contenu d'une feuille de notation en brouillon (`status:'draft'`) n'est affiché
   qu'à son juge propriétaire.** Les autres surfaces n'en montrent que le STATUT
   (« Brouillon » / « Validée »). Unique exception : l'éditeur de corrections de la table
   (T7) peut ouvrir une feuille brouillon pour la saisie de secours « tablette morte »
   (T28 `CORRECT_SCORE`) — action explicite, motif obligatoire, tracée au journal.
2. **Le choix d'un bulletin de vote n'est jamais affiché à un juge.** Un juge voit
   uniquement « a voté / n'a pas voté ». Le président et la table voient le décompte
   AGRÉGÉ (pour / contre / abstentions / sans bulletin), jamais « qui a voté quoi ».
3. **Aucune note agrégée n'existe dans l'état** : toute note affichée (note technique,
   note d'engagement, NFJ, NFP, classement) est recalculée à la volée par le moteur pur
   de `packages/shared` à partir de `CompetitionState`. L'UI ne stocke ni ne cache
   jamais un score.

**Traduction normée des statuts protocole** (seule forme affichable) :

| Statut protocole | Libellé UI |
|---|---|
| passage `pending` / `running` / `paused` / `done` | « À venir » / « En cours » / « En pause » / « Terminé » |
| feuille `draft` / `validated` | « Brouillon » / « Validée » |
| entité `active` / `eliminated` / `forfeit` / `withdrawn` | (rien) / « Éliminé » / « Forfait » / « Abandon » |
| proposition `proposed` / `validated` / `rejected` | « En attente » / « Validé » / « Refusé » |
| vote `open` / `closed` | « Vote en cours » / « Vote clos » |

Chaque écran ci-dessous : **Objectif / Layout / Composants / États / Comportements**.
Les composants nommés (`Button`, `ScoreScale`…) sont spécifiés au §6. Phase de livraison
entre crochets (plan agent.md §5).

### 4.1 Surface `/table` (PC table de marque, fenêtre Electron, clavier + souris)

Gabarit commun : barre supérieure fixe (nom de la compétition, mode, catégorie, badge de
présence des slots, accès Journal / Exports / Écran d'appairage) ; en dessous, le
**stepper de phases** (§6.9) : Préparation → Conduite → Résultats. Étapes futures
grisées, étapes passées re-visitables. Largeur de contenu max 1200px centrée.

**T1 — Accueil / reprise** [Phase 3]
- Objectif : entrer dans une compétition en < 10 s, ne jamais perdre un état existant.
- Layout : centré, une colonne. Si un état existe : carte `--porcelain` « Reprendre la
  compétition en cours » (nom, mode, date, progression) avec bouton primaire
  « Reprendre » ; en dessous, actions secondaires « Nouvelle compétition », « Ouvrir un
  fichier… », « Mode démo ».
- Composants : `Button`, cartes de compétitions sur disque (`GET /api/competitions`).
- États : vide (première ouverture : « Bienvenue — créez votre première compétition ») ;
  erreur de chargement d'un fichier (message + « Choisir un autre fichier »).
- Comportements : « Reprendre » est TOUJOURS l'action primaire quand elle existe
  (agent.md §4.3) ; « Mode démo » demande le mode (Kata / Chorégraphie) puis envoie
  `START_DEMO` — compétition fictive déterministe (8 pratiquants ou 4 équipes), bandeau
  démo §4.0 partout tant qu'elle est active.

**T2 — Préparation · Compétition** [Phase 3]
- Objectif : créer/éditer la compétition : nom, mode (`kata` | `choreo`), niveau
  (sélecteur « Niveau » : Régional | National — `info.level`), catégorie (une seule —
  décision verrouillée « 1 compétition = 1 catégorie » ; la liste des catégories
  proposées se lit du profil sélectionné, `profile.categories`), règlement assigné
  (sélecteur de `RulesProfile`), nombre de juges (paramètre de la compétition).
- Layout : formulaire une colonne, groupes séparés par hairlines, labels au-dessus.
- Composants : `TextField`, `Select`, `Stepper` numérique (nombre de juges — bornes
  indicatives affichées depuis le profil : jury 3–6 national kata, Livret 5 VII.c ; 6–8
  national choré, Livret 4).
- États : hors bornes du profil → avertissement `--status-wait-*` non bloquant (« Le
  Livret indique 3 à 6 juges pour ce niveau ») — la table reste souveraine ; réduction
  du nombre de juges pendant un vote ouvert → refusée avec message (« Impossible pendant
  un vote du jury » — PROTOCOL.md §6.3) ; catégorie absente du profil assigné → refus
  `BAD_STATE` avec message « Ce règlement ne contient pas la catégorie de la
  compétition » (PROTOCOL.md T4).
- Comportements : sauvegarde à chaque commande acceptée (pas de bouton « Enregistrer »
  global) ; indicateur discret « Enregistré » `--ink-2` après chaque écriture.

**T3 — Préparation · Éditeur de règlement** [Phase 3]
- Objectif : lister, dupliquer (« Dupliquer pour la saison suivante » —
  `POST /api/profiles/:id/duplicate`), éditer (`PUT /api/profiles/:id`), supprimer
  (`DELETE /api/profiles/:id`, refusé si builtin), importer/exporter (JSON,
  `GET/POST /api/profiles`) les profils de règlement — endpoints PROTOCOL.md §7,
  restreints au loopback. C'est l'écran le plus dense — il assume d'être un outil
  d'expert, mais chaque champ a un libellé français et l'unité visible.
- Layout : liste des profils à gauche (rail 280px), détail à droite en sections
  repliables : identité (nom, saison, mode, version), barèmes (retraits kata / grilles
  choré), malus, cartons, agrégation, départage, chronos, votes.
- Composants : `Table` éditable, `NumberField` avec unité, chips `Paramètre modifiable`
  rendues visibles : les badges se rendent depuis `profile.configurable` (liste de
  chemins de champs, ex. `units.cellValuePolicy`) — chaque champ listé porte un badge
  `--status-wait-*` avec le défaut retenu en infobulle.
- États : profil préchargé (« Kata 2025-2026 », « Chorégraphie 2025-2026 ») = badge
  « Officiel » et édition via duplication uniquement ; import JSON invalide → erreur Zod
  traduite en français (« Le fichier n'est pas un profil de règlement valide : champ
  “deductions” manquant »).
- Comportements : toute modification d'un profil utilisé par la compétition en cours
  demande confirmation explicite.

**T4 — Préparation · Participants** [Phase 3, volet choré Phase 5]
- Objectif : constituer la liste. Kata : pratiquants individuels + ordre de leurs
  cellules (partition technique, Livret 5 §IV — `SET_CELL_ORDER`). Choré : équipes (2–8
  selon catégorie d'épreuve, Livret 4 §1) avec rôles (compétiteur / figurant / assistant
  plateau, capitaine obligatoire) + projet chorégraphique (`SET_CHOREO_PROJECT`) : liste
  ordonnée des phrases d'armes, chacune classée simple / complexe / avancée
  (pondérations 0,8 / 0,9 / 1,0, Livret 4 §2) [qui effectue la classification : non
  précisé publiquement — la table la saisit depuis le projet écrit ; paramètre de
  profil], durées annoncées.
- Layout : barre d'actions (Importer .fff / Importer CSV / Ajouter manuellement) +
  compteur (« 18 pratiquants ») + tableau. Choré : liste d'équipes dépliables.
- Composants : `Table` triable, `SearchField`, éditeur de ligne inline, éditeur de
  phrases (liste réordonnançable + sélecteur de classification).
- États : vide (« Aucun participant — Importer un fichier .fff ») ; import partiellement
  invalide → rapport ligne par ligne (« 17 lignes importées, 2 ignorées : … »), jamais de
  rejet silencieux ; doublon de licence → avertissement AVANT envoi (le serveur ne
  dédoublonne pas, PROTOCOL.md T5).
- Comportements : import .fff tolérant (en-tête `WIN`/`UTF8` — annexe exports) ; toute
  suppression demande confirmation ; suppression impossible si un passage de l'entité a
  commencé (le serveur répond `BAD_STATE` → message « Ce pratiquant a déjà un passage —
  utilisez le statut Forfait ou Abandon »).

**T5 — Préparation · Ordres de passage** [Phase 3]
- Objectif : fixer l'ordre (`SET_RUNNING_ORDER`). Kata : un tirage au sort unique fixe
  l'ordre commun aux deux passages (Livret 5 §V) — l'écran édite l'ordre du 1er passage
  et le recopie sur le 2e par défaut ; bouton « Recopier depuis le 1er passage » si la
  table les a dissociés manuellement (dissociation possible : la table est souveraine,
  l'écart est tracé au journal). Choré : un seul ordre (tirage annoncé 1 semaine avant,
  Livret 4).
- Layout : deux colonnes en kata (1er / 2e passage, chacune avec bandeau d'en-tête
  `--run1-bg` / `--run2-bg`), une en choré. Boutons « Tirage au sort »,
  réordonnancement par glisser-déposer + boutons ↑↓ (accessibilité clavier).
- États : vide tant qu'aucun participant ; changement d'ordre après début de conduite →
  confirmation + trace d'audit.

**T6 — Conduite** [Phase 3 ; votes et double chrono Phase 5]
- Objectif : dérouler la compétition passage par passage. C'est l'écran où la table vit
  pendant des heures : densité maîtrisée, zéro animation parasite.
- Layout : 3 zones.
  **Gauche** (rail 320px) : liste des passages du run en cours (ordre, nom, statut
  « À venir / En cours / En pause / Terminé »), bascule 1er/2e passage (fonds §2.3 en
  bandeau d'en-tête ; masquée en choré — run unique).
  **Centre** : le passage courant — nom (`--text-xl`), club, cellule ou phrase courante
  (choré : « Phrase 4 / 12 » + boutons « Phrase précédente / suivante » —
  `SET_CURRENT_PHRASE`, la table pilote), **chrono** (`TimerDisplay`, `--display-md`)
  avec bornes min/max du profil [durées 2025-2026 : PARAMÈTRE MODIFIABLE — valeur initiale :
  paramètre du profil], boutons « Lancer le passage » (primaire), « Mettre en pause »,
  « Terminer le passage » ; en choré : deux chronos étiquetés « Performance » et
  « Opposition » (2 chronométreurs, Livret 4), start/stop indépendants, règle des 5 s de
  respiration rappelée en légende `--text-sm`, plus la saisie manuelle des temps
  (`SET_RECORDED_TIMES`) si les chronos ont été tenus à la main.
  **Droite** (rail 320px) : panneau cartons/malus — saisie d'une proposition
  (`PROPOSE_CARD` / `PROPOSE_FIXED_PENALTY` : jaune −0,5, rouge −1, noir = Éliminé,
  Livret 5 §VI.f ; malus salut −10 sur /100, sortie −5 max ×3, Livret 5 §VI.e) → chip
  « En attente du président » ou « Soumis au vote du jury » selon la règle de vote
  effective du profil (famille activée + `requiresVote` de la définition + exemption
  éventuelle de carton, jamais selon le mode seul) en `--status-wait-*` ; état de
  saisie de chaque juge
  (statut de feuille UNIQUEMENT : « Brouillon / Validée », n/6 validées — jamais le
  contenu, discipline §4.0) ; présence des slots (points `--status-ok` /
  `--status-lost` + nom du juge `displayName`).
- Composants : `TimerDisplay`, `CardChip`, `Button`, liste de progression, badge de vote
  en cours (« Vote en cours — 4/6 exprimés », choré).
- États : slot déconnecté pendant un passage → point `--status-lost` + toast
  `--z-critical` (« Juge 3 déconnecté — ses saisies reprendront à la reconnexion ») ;
  « Terminer le passage » sans toutes les feuilles validées → confirmation (les juges
  valident sur l'écran récap APRÈS la fin du passage — l'avertissement concerne le
  passage au suivant) ; pied de page permanent : IP LAN, port (8420), nombre de clients
  connectés (`GET /api/health`).
- Comportements : le chrono est autoritaire côté serveur — l'UI l'affiche (interpolation
  §6.7), ne le calcule jamais ; dépassement de durée = alerte STATIQUE (fond du bloc
  chrono → `--card-red-tint`, texte `--card-red-deep`, icône fixe) — la pénalité reste
  une décision humaine (décision verrouillée « la pénalité reste une décision
  humaine ») ; pénalités formule choré (−1 / 10 s de dépassement, −1 / % d'opposition
  manquant, Livret 4) : calculées et AFFICHÉES comme proposition à soumettre (vote si la
  règle de vote effective du profil l'exige), jamais appliquées seules.

**T7 — Résultats · corrections · classement** [Phase 3, complété Phases 4-5]
- Objectif : vérifier, corriger (tracé), classer, annoncer.
- Layout : onglets « Détail par juge » (tableau croisé : lignes = cellules/phrases,
  colonnes = juges, totaux — `ScoreTable` §6.5 ; seules les feuilles VALIDÉES y montrent
  leurs valeurs, une feuille brouillon affiche « Brouillon ») et « Classement » (rang,
  nom, notes intermédiaires, NFP/note finale /20, statuts « Éliminé / Forfait /
  Abandon »). Bouton « Publier sur l'écran public » (`PUBLISH_RESULT { passageId }` —
  ajoute le passage à `publicDisplay.publishedPassageIds` ; actif seulement quand toutes
  les feuilles de notation du passage sont validées).
- Composants : `ScoreTable` ; éditeur de corrections : clic sur une cellule → panneau
  latéral avec la feuille concernée, chaque opération (`CORRECT_SCORE`) exige un
  **motif non vide** avant envoi ; c'est AUSSI l'outil de **saisie de secours** —
  tablette morte : la table ouvre la feuille (même brouillon, exception §4.0) et
  ressaisit, chaque op tracée au journal ; badges de départage (choré : cascade
  pénalités → carton vert → N1 → N2 → décision du jury, Livret 4 ; kata : [départage
  non spécifié au Livret 5 — PARAMÈTRE MODIFIABLE — valeur initiale : cascade paramétrée du
  profil]).
- États : notes manquantes = tiret cadratin « — », jamais 0 ; correction en cours =
  fond `--status-wait-tint` jusqu'à l'ACK serveur ; jury hors bornes du profil →
  bannière d'avertissement `--status-wait-*` en tête de l'écran (le moteur calcule quand
  même et porte `warnings`, ex. `jurySizeOutOfBounds`).
- Comportements : moyenne tronquée (min/max éliminés) appliquée seulement si le profil
  l'exige (national choré, Livret 4) — l'UI indique alors « Notes extrêmes exclues »
  sous la moyenne.

**T8 — Écrans annexes table** [Phases 3, 6, 7]
- **Appairage (QR)** : plein écran projetable : QR code géant (min 480px, `GET /api/qr` —
  l'URL encodée contient le code : `http://<IP-LAN>:8420/j?code=<accessCode>`), l'URL en
  toutes lettres `--display-sm`, le code d'accès à 6 caractères en `--display-md`
  espacé, et la liste des slots (Juge 1..N, Président) avec leur état : libre (`--ink-3`),
  pris + connecté (`--status-ok`, nom), pris + hors ligne (`--status-lost`, « hors ligne
  depuis 2 min »). Actions par slot : « Libérer » (`FREE_SLOT`, confirmation — la
  tablette concernée est déconnectée) ; action globale : « Régénérer le code »
  (`REGENERATE_ACCESS_CODE`, confirmation : « Les tablettes déjà appairées restent
  connectées »). État d'erreur réseau (auto-test `GET /api/health?selftest=1` en échec) :
  encadré erreur + lien vers la page d'aide pare-feu en français.
- **Journal d'audit** : tableau chronologique lecture seule (horodatage, rôle, slot,
  action traduite en français, détail), filtres par rôle et type, recherche. Source :
  journal d'événements JSONL. Aucune ligne n'est jamais supprimable.
- **Exports** : une carte par format (.fff WIN/UTF8, XML FFE, .xlsx, PDF classement,
  PDF feuilles de notation vierges, PDF fiche compétiteur, JSON classement national —
  endpoints PROTOCOL.md §7) : description une ligne, options minimales (encodage .fff) ;
  le dialogue d'export liste les métadonnées `info.exportMeta` (qualificative, lieu,
  ligueOrganisatrice, idExtranetFfe, dtReferentAsl, sexe, titreLong) — champs
  pré-remplis s'ils existent, persistés dans la compétition via `UPDATE_COMPETITION` ;
  bouton « Exporter… » → dialogue fichier natif. État : succès = chemin du fichier
  affiché ; échec = message humain + « Réessayer » ; aucune compétition chargée (409) =
  cartes désactivées avec raison.
- **Mode démo** : voir T1 et bandeau §4.0. « Quitter la démo » (`EXIT_DEMO`) recharge la
  compétition précédente.

### 4.2 Surface `/judge` (alias `/j` — tablette/téléphone, tactile, usage sous pression)

Gabarit commun : bouton « Menu » en haut à gauche (ouvre un panneau : retour à la liste
des passages, identité du slot « Juge 3 — Claire », état de connexion, aide — AUCUNE
action destructive) ; **bannière de connexion §6.8 permanente** ; hauteurs en `100dvh` ;
orientation libre, layouts testés en 768px portrait ET paysage, dégradé téléphone ≥ 360px.
Les notes affichées sur cette surface sont TOUJOURS celles du juge connecté (feuilles de
son slot, brouillon compris) — jamais celles d'un autre juge (discipline §4.0).

**J1 — Appairage** [Phase 4]
- Objectif : de « je scanne le QR » à « je suis Juge 3 » en < 30 s, sans compte.
- Layout : centré, une colonne : titre « Rejoindre la compétition » ; champ code 6
  caractères (auto-focus, majuscules forcées, `--display-sm`) — **pré-rempli et sauté si
  l'arrivée vient du QR** (`?code=` dans l'URL) ; champ « Votre prénom (facultatif) »
  (alimente `displayName` de `CLAIM_SLOT`, affiché sur l'écran table) ; puis la grille
  des slots (« Juge 1 » … « Président » sur `/president`) en gros boutons ≥ 64px de haut.
- États : code invalide (« Le code saisi ne correspond pas. Demandez le code affiché sur
  l'écran de la table de marque. ») ; slot pris + connecté : grisé « Occupé » ; slot pris
  + hors ligne : « Occupé — hors ligne depuis 2 min » avec action « Reprendre ce slot »
  → confirmation (« L'ancienne tablette sera déconnectée ») → `CLAIM_SLOT {force:true}`
  (PROTOCOL.md §2.5 — changement de tablette, les saisies du slot sont conservées) ;
  token en localStorage → saut direct à J2 avec toast « Reconnecté en tant que Juge 3 ».
- Comportements : le slot est acquis à l'ACK, pas avant (aucun optimisme) ; jamais de
  formulaire mot de passe.

**J2 — Liste des passages** [Phase 4]
- Objectif : situer le juge : où en est la compétition, quelles notes ai-je déjà posées.
- Layout (maquette client) : bouton Menu ; bascule de run en tête (« 1er passage /
  2e passage » — kata uniquement ; en choré, liste unique sans bascule) ; **fond de page
  `--run1-bg` ou `--run2-bg` selon le run affiché** ; lignes numérotées : ordre, Nom,
  Prénom, note technique, note d'engagement — les notes du juge lui-même, recalculées de
  ses feuilles (« — » tant que rien n'est saisi), badge « Brouillon / Validée » ; en
  bas, bouton primaire pleine largeur « Lancer la saisie ».
- Comportements : **navigation par balayage horizontal** entre les deux runs en kata
  (geste suivi au doigt, interruptible — geste macro de la surface, §5) ; la bascule en
  tête fait la même chose au tap ; la ligne du passage en cours (piloté par la table)
  est surlignée `--porcelain` + point `--status-ok` ; « Lancer la saisie » ouvre l'écran
  de saisie du passage en cours — actif seulement quand un passage est « En cours » ou
  « En pause » (le protocole refuse toute saisie sur un passage « À venir »), sinon
  désactivé avec la légende « En attente du lancement par la table de marque » ; un
  passage « Terminé » reste ouvrable tant que la feuille n'est pas validée (fin de
  saisie + récap).
- États : vide (« La compétition n'a pas encore de participants ») ; hors ligne : liste
  consultable depuis le dernier snapshot, bannière visible.

**J3 — Saisie kata · 1er passage (technique)** [Phase 4]
- Objectif : retirer des points en < 1 s par erreur constatée, sans jamais regarder
  l'écran plus que la scène. Fond `--run1-bg`.
- Layout (maquette client) : Menu ; nom du pratiquant `--text-xl` + cellule en cours
  (ordre des cellules propre au pratiquant) ; « Passe N° X / Y » `--display-sm` ;
  **grille des boutons de retrait côte à côte** (`DeductionButton` §6.4), un par critère
  du profil — profil « Kata 2025-2026 » (Corpus d'évaluation technique) : Forme −1,5 ·
  Trajectoires −1 · Posture −0,5 · Coordination −0,5 · Espace −0,25 ; bouton distinct
  « Passe oubliée = 0 » (Corpus ; `MARK_PASS_MISSED`) en contour `--card-red-deep`,
  confirmation par second tap sous 3 s, annulable (`UNMARK_PASS_MISSED`) ; à droite,
  colonne : bouton « Passe suivante » (primaire, ≥ 64px) + rappel du cumul de la passe
  et de la cellule ; sous la grille : liste des retraits de la passe courante, chacun
  avec « × » (`REMOVE_DEDUCTION`), + bouton « Annuler le dernier retrait »
  (`UNDO_LAST_DEDUCTION`) ; **barre inférieure fixe : carton JAUNE | carton ROUGE |
  carton NOIR** (maquette client) — boutons de **signalement local** : un tap (+
  confirmation par second tap) pose un aide-mémoire « Signalé » sur le passage, stocké
  sur la tablette (localStorage du slot), repris sur l'écran récapitulatif J7. **Aucune
  commande réseau** : le catalogue de PROTOCOL.md est fermé et le circuit officiel des
  cartons est table → président (décision verrouillée « cartons saisis par la table,
  validés par le président ») — le juge signale ORALEMENT à la table ou
  en délibération, l'aide-mémoire l'aide à ne pas oublier. Chip « Signalé » en
  `--status-wait-*`, retirable d'un tap sur elle-même.
- États : cellule à plancher 0 (Livret 5 §VI.c) → les boutons de retrait restent actifs
  (les faits sont enregistrés, le plancher est appliqué par le moteur de calcul —
  PROTOCOL.md J2), le cumul affiche « 0 (plancher atteint) » ; hors ligne : tout
  fonctionne, outbox.
- Comportements : CHAQUE retrait est instantané (aucune transition, §5) ; « Passe
  suivante » avance selon l'ordre du pratiquant ; retour possible (chevron « Passe
  précédente » discret) ; zéro retrait sur tout le passage = passage parfait, la
  validation ne l'exige pas (PROTOCOL.md J11).

**J4 — Saisie kata · 2e passage (engagement)** [Phase 4]
- Objectif : noter 3 échelles + la connexion, par cellule, à vitesse de délibération.
  Fond `--run2-bg`.
- Layout (maquette client) : Menu ; nom ; cellule courante en tête ; **lignes de
  critères en échelles à sélection directe** (`ScoreScale` §6.3) — profil « Kata
  2025-2026 » (Livret 5 §VI.d + Corpus) : Fluidité, rythme et intensité 0–10 ·
  Interprétation et implication 0–10 · Concentration et respiration 0–5
  (`SET_ENGAGEMENT_SCORE`) · Connexion −1 | NE | 0 | 1 | 2 (`SET_CONNECTION_SCORE` ;
  « NE » = non évalué, valeur renseignée au sens de la complétude — une case par
  connexion DÉCLARÉE du pratiquant, lue de `declaredConnections`) ; **colonne des
  totaux à droite** (sticky) : total par cellule et total engagement, tabular-nums.
- États : critère non renseigné = segment vide + total « — » ; le récapitulatif J7
  signale les manques ; hors ligne : idem J3.
- Comportements : navigation entre cellules par les mêmes chevrons que J3 ; sélection
  d'un segment = instantané, tap sur un autre segment = remplacement (pas de
  désélection accidentelle).

**J5 — Saisie choré · N1 phrase par phrase** [Phase 5]
- Objectif : noter chaque phrase d'armes EN DIRECT pendant la performance. Fond
  `--run1-bg`.
- Layout : Menu ; nom de l'équipe ; « Phrase X / Y » + badge de classification (simple
  0,8 / complexe 0,9 / avancée 1,0 — Livret 4, lu du projet chorégraphique) ; trois
  `ScoreScale` compactes : Actions /3 · Mouvements /3 · Gestuelle /4 (sous-libellés
  Faible / Correct / Bon, Livret 4 ; `SET_PHRASE_SCORE`) ; bouton « Phrase non
  réalisée = 0 » (`MARK_PHRASE_MISSED`) en contour `--card-red-deep`, même pattern de
  confirmation par second tap que « Passe oubliée = 0 », annulable
  (`UNMARK_PHRASE_MISSED`) — la phrase vaut 0 et compte comme renseignée au sens de la
  complétude ; chevron « Phrase précédente » (le juge peut revenir en arrière — la table
  pilote la phrase courante via `SET_CURRENT_PHRASE`, le juge rattrape à son rythme).
- Comportements : quand la table avance la phrase courante, une pastille « Phrase 5 en
  cours » apparaît si le juge est resté en arrière — il n'est JAMAIS forcé, jamais
  interrompu dans un tap ; quand le passage passe « Terminé », un bouton « Note
  artistique » apparaît en tête et mène à J6.
- États : phrases non notées = compteur en tête (« 2 phrases sans note ») ; vote ouvert
  pendant la performance → pastille persistante « Vote en cours » (`--status-wait-*`),
  la modale de vote §6.10 ne s'ouvre JAMAIS par-dessus une saisie de phrase : elle
  s'ouvre quand le passage quitte l'état « En cours » ou quand le juge revient à la
  liste. Hors ligne : idem J3.

**J6 — Saisie choré · N2 artistique** [Phase 5]
- Objectif : 5 critères /2 par pas de 0,25 (Livret 4), en fin de prestation. Fond
  `--run2-bg`.
- Layout : 5 lignes `ScoreScale` (Compréhension de l'histoire · Scénographie · Gestion
  de l'espace scénique · Harmonie entre combattants · Interprétation), segments 0 à 2
  par pas de 0,25 (9 segments ; `SET_ARTISTIC_SCORE`) ; colonne totaux à droite
  (N2 /10).

**J7 — Récapitulatif + Valider** [Phase 4/5]
- Objectif : dernière relecture, correction libre, engagement du juge.
- Layout : tableau complet des saisies du passage (par cellule/phrase : retraits, passes
  oubliées, notes), chaque ligne cliquable → retourne à l'écran de saisie
  correspondant ; manques surlignés `--status-wait-tint` ; les signalements locaux de
  cartons (J3) rappelés en tête (« Vous avez signalé : carton rouge — pensez à le dire à
  la table ») ; en bas, bouton primaire pleine largeur « Valider mes notes »
  (`VALIDATE_SCORESHEET`).
- Comportements : « Valider mes notes » est actif seulement si (1) le passage est
  « Terminé » (le protocole refuse avant — la légende dit « Le passage n'est pas
  terminé ») et (2) la feuille est complète : run 2 kata = toutes les cases
  cellule × critère + toutes les connexions DÉCLARÉES (« NE » compte comme renseigné) ;
  N1 choré = toutes les phrases × 3 critères (une phrase « non réalisée » compte comme
  renseignée) ; N2 choré = les 5 critères ; run 1 kata = aucune
  exigence (zéro retrait = passage parfait). Sinon désactivé avec la raison écrite
  (« 1 critère non renseigné en cellule 4 ») ; si le serveur répond `SHEET_INCOMPLETE`
  (course rare), les cases listées par le message sont surlignées. Après validation,
  tout devient lecture seule pour le juge (décision verrouillée « après validation,
  seule la table corrige, chaque correction tracée au journal ») — bandeau « Notes validées —
  adressez-vous à la table pour toute correction » ; la validation est idempotente
  (cmdId) et confirmée à l'ACK (chip « Transmis »).

**J8 — Modale de vote (choré)** [Phase 5] : voir §6.10.

### 4.3 Surface `/president` (tablette, pouvoirs étendus)

Gabarit : identique à `/judge` (Menu, bannière, slot « Président »). Le président ne
tient pas de feuille de notation (`presidentScores` est un **paramètre de compétition**,
valeur initiale `false` [PARAMÈTRE MODIFIABLE] — PROTOCOL.md §4.4) : aucune UI de saisie sur cette
surface.

**P1 — Appairage** [Phase 4] : identique à J1, slot « Président » (unique), reprise
forcée incluse.

**P2 — File de validation cartons/malus** [Phase 4]
- Objectif : résoudre chaque proposition saisie par la table (décision verrouillée
  « cartons saisis par la table, validés par le président »).
- Layout : file verticale de `CardChip` étendues : couleur du carton ou malus, motif
  (catalogue du profil), passage et pratiquant/équipe concernés, valeur lue du profil
  (−0,5 / −1 / « Éliminé » / −10…). Actions selon la règle effective : famille dans
  `votedEvents` ET `requiresVote` de la définition visée (CardDef / FixedPenaltyDef /
  FormulaPenaltyDef / BonusDef), moins `exemptCardIds` pour un carton — jamais selon le
  mode seul. **Vote effectif faux** (défaut des cartons kata) → deux boutons « Valider »
  (primaire) / « Refuser » (contour) — `RESOLVE_PROPOSAL` ; **vote effectif vrai**
  (famille activée, définition `requiresVote: true`, sans exemption ; défaut de la plupart
  des pénalités choré, Livret 4) → un bouton « Soumettre au vote » (`OPEN_VOTE` sur la
  proposition), puis la carte affiche l'état du vote ; un
  vote clos « accepté » ramène la carte en tête de file en statut « En attente du
  président » — la pénalité ne s'applique qu'à sa validation (« Valider »,
  `RESOLVE_PROPOSAL`). Carte résolue → quitte la file (geste macro §5).
- États : file vide (« Aucun carton en attente ») ; carton noir → confirmation renforcée
  avant validation (« Le carton noir élimine ce pratiquant. Confirmer ? » — bouton
  « Éliminer ») car il impose l'interruption « Cessez » (Livret 5 §VI.f) ; hors ligne :
  résolution en outbox, chip « En attente d'envoi ».

**P3 — Ajout d'un carton, libellé libre** [Phase 4]
- Objectif : le président ajoute un carton à tout moment — pendant un passage ou a
  posteriori — avec libellé personnalisé (décision verrouillée « le président peut
  ajouter un carton à tout moment, avec libellé personnalisé » ; `ADD_CUSTOM_CARD`).
- Layout : bouton « + Ajouter un carton » permanent en tête de P2 → modale : choix du
  passage (défaut : en cours) et de l'entité, couleur **jaune / rouge / noir**
  (le carton vert n'est jamais un ajout direct : il naît d'un vote — PROTOCOL.md P2),
  libellé : liste des motifs du profil OU champ libre, champ « Valeur » **pré-rempli
  avec la valeur standard de la couleur** (lue du profil) et **modifiable** (payload
  `value`, négatif — requis et stocké dans `customValue` pour jaune/rouge, normalisé à
  `null` pour noir), aperçu de l'effet (« −1 sur la note finale »).
- Comportements : la sanction personnalisée suit la famille `cards` du profil. Si son vote
  est effectif (défaut choré), elle entre en file `proposed`, puis vote et validation P1 ;
  sinon (défaut kata), elle est validée à l'ACK. Carton noir → même confirmation renforcée
  que P2 ; l'élimination est immédiate seulement à cette validation.

**P4 — Conduite en lecture + votes** [Phases 4-5]
- Objectif : suivre la conduite comme la table (T6 en lecture seule : chrono, passage en
  cours, statuts de feuilles n/6 validées — jamais leur contenu) et orchestrer les votes
  choré : ouvrir un vote (« Proposer un carton vert » → `OPEN_VOTE {greenCard}` ; les
  pénalités arrivent par P2), suivre le décompte AGRÉGÉ en direct (« 4/6 exprimés —
  3 pour · 1 contre · 0 abstention », jamais qui a voté quoi — discipline §4.0),
  clore : « Clore le vote » (`CLOSE_VOTE` — rappel affiché : « Sans majorité stricte du
  jury, la proposition est rejetée », égalité = rejet, PROTOCOL.md §6.1) ou « Annuler le
  vote » (`CLOSE_VOTE {cancel:true}`, aucun effet).
- États : vote ouvert = bandeau `--status-wait-*` persistant jusqu'à clôture (un seul
  vote ouvert à la fois — invariant serveur) ; juge de l'électorat déconnecté = signalé
  dans le décompte (« Juge 5 hors ligne — son silence compte contre l'adoption »).

### 4.4 Surface `/public` (projecteur, lecture seule, lisible à 10 m)

**S1 — Passage en cours** [Phase 6]
- Objectif : le public sait qui passe et ce qu'il se passe. Rien d'autre.
- Layout : canvas `--paper` ; nom du compétiteur/de l'équipe `--display-lg`, club et
  catégorie `--text-xl` `--ink-2`, indicateur de passage (« 1er passage » sur pastille
  `--run1-bg`/`--run1-deep`) ; à l'annonce de la note : **le geste signature §3**.
- États : entre deux passages : « Prochain passage — NOM Prénom » ; vide : nom de la
  compétition seul, centré.
- Comportements : la table pilote ce qui s'affiche (T7 « Publier sur l'écran public » —
  `PUBLISH_RESULT`, état `publicDisplay.publishedPassageIds`) ; aucune interaction
  locale ; aucun chrome (pas de menu, pas de bouton) ; jamais de brouillon ni de note
  non publiée — la note d'un passage absent de `publicDisplay.publishedPassageIds` n'est
  JAMAIS rendue (discipline §4.0).

**S2 — Classement live** [Phase 6]
- Layout : tableau rang / nom / club / note finale, `--text-xl` minimum, 10 lignes max
  par vue avec défilement par page (transition fondu 250 ms, jamais de scroll animé
  infini) ; statuts en toutes lettres (« Éliminé », blanc sur pastille `--card-black`).
- États : aucune note publiée → « Classement disponible après les premiers passages ».

## 5. Motion

**Registre : Signature.** Micro-animations discrètes partout, UN geste macro par surface,
et une liste d'interdits absolus. Chaque animation doit avoir une intention nommable ;
dans le doute, supprimer.

Règles universelles :
- `transform` + `opacity` uniquement. Jamais de layout animé (width/height/top), jamais
  de blur animé.
- Easing : `cubic-bezier(0.22, 1, 0.36, 1)` (ease-out) par défaut. Pas de bounce, pas
  d'élastique.
- Toute transition est **interruptible** (CSS transitions, jamais de keyframes sur un
  élément re-déclenchable).
- `prefers-reduced-motion: reduce` : TOUT tombe à ≤ 150 ms opacité seule ou instantané.
  Aucune information ne dépend d'une animation pour exister.

Durées par famille :

| Famille | Durée | Note |
|---|---|---|
| Tooltip / légende | 80–120 ms | apparition opacité |
| Bouton (press/release) | 100–160 ms | feedback visuel au `pointerdown`, §6.0 |
| Dropdown / panneau Menu | 150–250 ms | translateY 8px + opacité |
| Modale + voile (vote comprise) | 250–400 ms | scale 0.98 → 1 + opacité |
| Toast | 200 ms entrée / 150 ms sortie | translateY |
| Bannière de connexion | 200 ms | slide-down du conteneur ; le TEXTE change instantanément |
| Changement d'écran (stepper, navigation) | 200 ms | fondu + translateY 8px du contenu entrant |

Le geste macro, UN par surface :
- `/table` : la transition de phase du stepper — le contenu sortant s'efface (120 ms),
  le contenu entrant glisse de 8px en fondu (200 ms). Sobre, il marque le franchissement
  d'étape.
- `/judge` : le **balayage entre 1er et 2e passage** (J2, kata) — le doigt entraîne les
  deux pages, le fond interpole entre `--run1-bg` et `--run2-bg`, relâcher termine en
  ≤ 250 ms ease-out. Suivi au doigt = interruptible par nature. (En choré, pas de
  balayage : la surface n'a pas de geste macro — assumé.)
- `/president` : la carte résolue glisse hors de la file (`translateX` 200 ms) pendant
  que la suivante remonte (150 ms).
- `/public` : le geste signature §3.

**Ne s'anime JAMAIS (liste ferme)** :
- Les saisies répétées des juges : retraits, sélection de segment d'échelle, annulation,
  « Passe suivante », signalement carton → **0 ms, instantané**. Fréquence élevée =
  aucune animation.
- Les chiffres du chrono (tick sec, aucun morphing, aucun fondu par seconde).
- Les totaux et compteurs pendant la saisie (le total change, point).
- Le changement d'état de la bannière de connexion (le conteneur peut glisser, le texte
  et la couleur changent instantanément).
- Toute action initiée au clavier.
- Aucun indicateur ne « respire », ne pulse, ne clignote — nulle part, jamais. Les états
  d'alerte sont portés par la couleur et l'icône, statiques.

## 6. Composants récurrents

### 6.0 Règles tactiles transverses (toutes surfaces tablette)
- Cible ≥ 44 × 44px ; si le visuel est plus petit, hitbox étendue par pseudo-élément
  (`::after` en `position: absolute; inset: -8px`).
- Feedback au **`pointerdown`**, pas au release : changement d'état visuel immédiat
  (fond assombri de 6 %, ou `transform: scale(0.98)` pour les gros boutons).
- Hover UNIQUEMENT sous `@media (hover: hover) and (pointer: fine)`. Aucune information
  n'est accessible seulement au survol.
- `100dvh`, jamais `100vh`. Pas de double-tap zoom sur les zones de saisie
  (`touch-action: manipulation`).
- Focus clavier visible partout : `outline: 2px solid var(--accent); outline-offset: 2px`.

### 6.1 Boutons (`Button`)
- **Primaire** : fond `--accent`, texte blanc (8,43:1), radius `--radius-control`,
  poids 500, hauteur ≥ 48px (≥ 64px pour les actions de rythme juge : « Lancer la
  saisie », « Passe suivante », « Valider mes notes »). UN par écran.
- **Secondaire** : fond `--porcelain`, bord 1px `--hairline`, texte `--ink`.
- **Tertiaire** : texte `--accent` seul, sans fond (liens d'action).
- **Destructif** : contour et texte `--card-red-deep` ; fond plein `--card-red-deep` +
  blanc uniquement après confirmation engagée.
- Désactivé : fond `--paper-sunken`, texte `--ink-3`, curseur default, TOUJOURS
  accompagné de la raison en légende `--ink-2` à proximité.

### 6.2 Champs (`TextField`, `NumberField`, `Select`, `SearchField`)
- Label AU-DESSUS (poids 500, `--text-sm`), jamais de placeholder-comme-label. Fond
  `--porcelain`, bord 1px `--hairline`, focus : bord `--accent`. Hauteur ≥ 48px tactile.
- Erreur : bord + message `--card-red-deep` sous le champ, message humain (§7). L'unité
  et les bornes sont visibles (« secondes », « 0 à 10 »).

### 6.3 Échelle de notation tactile (`ScoreScale`) — LE composant central du produit
- Anatomie : label du critère (`--text-lg`, poids 400) + valeur max (« /10 » `--ink-2`) ;
  rangée de segments contigus, un par valeur permise (**définies par le profil** :
  entiers 0–10, pas de 0,25 sur 0–2, ou valeurs nommées −1 | NE | 0 | 1 | 2) ; séparés
  par hairlines, radius `--radius-control` aux extrémités du groupe.
- Dimensions : chaque segment ≥ 44px de large × ≥ 56px de haut ; chiffre centré
  `--text-lg` tabular. Sous 560px de largeur d'écran, une échelle > 8 segments se replie
  en deux rangées alignées (0–5 puis 6–10), ordre croissant, jamais de scroll horizontal.
- États : repos = fond `--porcelain`, chiffre `--ink-2` ; **sélectionné** = fond
  `--accent`, chiffre blanc (8,43:1), poids 500 ; pressé (`pointerdown`) = fond assombri
  immédiat ; désactivé = `--paper-sunken` + `--ink-3` ; segments « NE » (non évalué) et
  « −1 » (Connexion, Corpus) : signification en toutes lettres en légende sous l'échelle
  (pas en infobulle seule — tablette).
- Comportement : **sélection directe, instantanée, sans animation**. Tap sur un autre
  segment = remplacement immédiat (c'est l'undo naturel) ; re-tap sur le segment
  sélectionné = rien (pas de désélection accidentelle) ; désélection explicite
  impossible — une valeur posée se remplace, elle ne se retire pas (la complétude
  l'exige à la validation). Chaque sélection émet une commande idempotente (cmdId) ;
  l'échelle affiche l'état serveur — si l'ACK ne revient pas, la bannière §6.8
  l'explique, la valeur locale reste affichée (outbox).
- Accessibilité : rôle `radiogroup`, flèches ← → au clavier, focus ring visible.

### 6.4 Boutons de retrait (`DeductionButton`)
- Gros pavés côte à côte (grille 2 ou 3 colonnes, gaps `--space-3`), ≥ 96px de haut :
  libellé du critère (poids 500) + valeur (« −1,5 » `--display-sm` tabular, snapshotée
  du profil à la saisie). Fond `--porcelain`, bord `--hairline`.
- Un tap = un retrait (`SUBMIT_DEDUCTION`), **instantané** : compteur en badge
  `--radius-pill` sur le coin du bouton (« ×2 ») + ligne ajoutée à la liste des retraits
  de la passe. Feedback `pointerdown` : fond assombri 6 %, retour en 120 ms.
- Undo : chaque ligne de la liste a un « × » (hitbox 44px, `REMOVE_DEDUCTION`) ; bouton
  « Annuler le dernier retrait » (`UNDO_LAST_DEDUCTION`) toujours visible. Suppression
  instantanée, tracée (commande serveur, jamais un état local).
- « Passe oubliée = 0 » : pavé séparé, contour `--card-red-deep`, second tap de
  confirmation sous 3 s (le libellé devient « Confirmer ? »), annulable
  (`UNMARK_PASS_MISSED`).

### 6.5 Tableaux de notes (`ScoreTable`)
- En-têtes `--paper-sunken`, poids 500, `--text-sm` ; lignes séparées par hairlines,
  hauteur ≥ 44px ; chiffres alignés à droite, tabular-nums ; totaux poids 500 sur fond
  `--porcelain` avec filet supérieur 1px `--ink-2`.
- Valeur manquante : « — » (jamais 0, jamais vide). Feuille brouillon d'un autre juge :
  la colonne affiche « Brouillon », jamais les valeurs (discipline §4.0). Cellule
  corrigée par la table : point `--status-wait-deep` en coin + détail au survol/tap
  (motif, auteur, heure — depuis le `CorrectionRecord`).
- Statuts en pastilles : « Éliminé » blanc sur `--card-black`, « Forfait » / « Abandon »
  `--ink-2` sur `--paper-sunken`.

### 6.6 Cartes carton (`CardChip`)
- Chip `--radius-pill` : pastille couleur pleine (`--card-*-deep` / `--card-black`) +
  libellé (« Carton jaune ») + valeur depuis le profil (« −0,5 »).
- États : **en attente** (`status:'proposed'` : fond tint, bord deep, badge « En attente
  du président » ou « Soumis au vote du jury » selon la règle de vote effective du profil)
  ; **validé**
  (fond deep/black, texte blanc ; libellé personnalisé du président affiché tel quel) ;
  **refusé** (barré, `--ink-3`, conservé au journal) ; **signalé (local, J3)** : contour
  seul + « Signalé » — n'existe que sur la tablette du juge, jamais dans l'état partagé.
- La version étendue (file P2) ajoute motif, passage, entité et les actions de
  résolution (§4.3 P2).

### 6.7 Chrono (`TimerDisplay`)
- Affichage `mm:ss` (choré : + dixièmes UNIQUEMENT à l'arrêt), `--display-md` tabular,
  poids 300. Bornes min/max du profil en légende `--text-sm` `--ink-2`
  (« min 1:30 · max 3:00 »). En choré, deux instances étiquetées « Performance » /
  « Opposition ».
- États STATIQUES : neutre (`--ink`) ; sous la durée minimale : légende
  `--status-wait-deep` ; dépassement : bloc sur fond `--card-red-tint`, chiffres
  `--card-red-deep`, icône fixe. Jamais de clignotement — la pénalité est une décision
  humaine, l'UI constate.
- Le serveur est l'horloge (`status:'idle'|'running'|'paused'`) ; le client affiche
  `accumulatedMs + (running ? now − startedAtServerMs : 0)` avec l'offset d'horloge du
  WELCOME — il interpole l'affichage mais ne décide jamais du départ/arrêt.

### 6.8 Bannière d'état de connexion (`ConnectionBanner`)
- Permanente sur `/judge` et `/president` (montée en haut, `--z-sticky`, pleine largeur,
  hauteur 36px, `--text-sm` poids 500).
- États : **connecté** = discrète, fond `--paper`, point `--status-ok` + « Connecté » ;
  **hors ligne** = fond `--card-red-tint`, texte `--card-red-deep`, « Hors ligne — vos
  saisies sont conservées » ; **reconnexion** = fond `--status-wait-tint`, texte
  `--status-wait-deep`, « Reconnexion… » ; **reconnecté** = fond `--card-green-tint`,
  texte `--card-green-deep`, « Reconnecté », retombe à l'état discret après 3 s.
- Le texte change instantanément (§5). La bannière ne masque jamais un contrôle
  (le layout lui réserve sa hauteur en permanence — pas de saut de contenu).

### 6.9 Stepper de phases (`PhaseStepper`)
- Pattern connu des bénévoles (référentiel BellePoule) : étapes numérotées reliées par
  connecteurs hairline — Préparation → Conduite → Résultats. Étape courante : numéro sur
  pastille `--accent` ; passées : coche `--ink` cliquable (re-visite) ; futures :
  `--ink-3` non cliquables (la raison au survol/tap : « Terminez la préparation »).

### 6.10 Modale de vote (`VoteModal`, choré uniquement)
- Poussée à tout l'électorat quand un vote s'ouvre (`state.votes` — un seul ouvert à la
  fois) : objet du vote en une phrase (« Carton vert : +0,5 — prise de risque »), trois
  choix ≥ 64px : « Pour » / « Contre » (secondaires tous les deux — pas de biais
  visuel) et « S'abstenir » (tertiaire, avec légende « L'abstention compte contre
  l'adoption » — PROTOCOL.md §6.1) → `CAST_VOTE`.
- Après le bulletin : « Vote transmis — vous pouvez le modifier tant que le vote est
  ouvert » (revoter écrase, PROTOCOL.md V2), les trois choix restent actifs, le choix
  courant marqué. Jamais le décompte ni le choix des autres (discipline §4.0) — juste
  « n/6 ont voté ».
- Jamais affichée par-dessus une saisie de phrase en cours (§J5). Fermée automatiquement
  à la clôture, avec toast du résultat (« Carton vert accordé » / « Proposition
  rejetée »). Bulletin arrivé après clôture : l'outbox le jette (`VOTE_NOT_OPEN`),
  aucun message d'erreur au juge — le toast de résultat suffit.
- Reduced-motion : apparition en fondu 150 ms.

## 7. Copy

Ton : sobre, direct, vouvoiement, verbes simples à l'impératif. Un label = une intention.
Pas de jargon technique, pas de points d'exclamation, pas d'emojis (nulle part, titres
compris). Vocabulaire FFE EXACT — jamais de synonyme improvisé :

| Terme imposé (UI) | Ne jamais écrire |
|---|---|
| pratiquant (kata) / équipe (choré) | joueur, athlète, candidat (sauf citation livret) |
| passage · 1er passage · 2e passage | run, manche, round |
| passe · cellule technique | figure, exercice |
| phrase d'armes | séquence, enchaînement |
| retrait | pénalité (réservé aux cartons/malus), déduction |
| carton jaune/rouge/noir/vert | avertissement, flag |
| malus | bonus négatif |
| note technique · note d'engagement · note artistique | score (réservé au code) |
| table de marque · président du jury · juge | admin, modérateur, arbitre |
| journal d'audit | logs, historique système |

Libellés des boutons clés (exhaustif pour les actions de rythme) : « Reprendre »,
« Nouvelle compétition », « Mode démo », « Quitter la démo », « Tirage au sort »,
« Lancer le passage », « Mettre en pause », « Terminer le passage », « Lancer la
saisie », « Passe suivante », « Passe précédente », « Annuler le dernier retrait »,
« Passe oubliée = 0 », « Phrase non réalisée = 0 », « Note artistique », « Valider mes
notes », « Valider » /
« Refuser » / « Soumettre au vote » (président), « + Ajouter un carton », « Pour » /
« Contre » / « S'abstenir », « Clore le vote », « Annuler le vote », « Reprendre ce
slot », « Libérer », « Régénérer le code », « Publier sur l'écran public »,
« Exporter… », « Réessayer ».

Messages d'erreur : structure fixe **constat + action**, jamais de code seul, jamais de
mot technique (socket, timeout, parse, undefined). Traductions normées des erreurs
protocole visibles des utilisateurs :

| Code (PROTOCOL.md §4.1) | Message affiché |
|---|---|
| déconnexion / échec réseau | « Impossible d'enregistrer pour l'instant. Vos saisies sont conservées sur cette tablette et seront envoyées dès le retour du wifi. » |
| `SLOT_TAKEN` | « Cette place de juge est déjà occupée. Choisissez-en une autre ou voyez avec la table de marque. » |
| `SLOT_REVOKED` | « Votre place a été reprise sur une autre tablette. Voyez avec la table de marque. » |
| code d'accès invalide | « Le code saisi ne correspond pas. Demandez le code affiché sur l'écran de la table de marque. » |
| `SHEET_INCOMPLETE` | « Il reste des notes à renseigner : {liste}. » (+ surlignage J7) |
| `SHEET_VALIDATED` | « Vos notes sont validées. Adressez-vous à la table pour toute correction. » |
| `VOTE_NOT_OPEN` | (silencieux — §6.10) |
| import de fichier illisible | « Ce fichier n'a pas pu être lu. Vérifiez qu'il s'agit bien d'un fichier .fff, ou essayez l'import CSV. » |
| `BAD_STATE` / `UNKNOWN_TARGET` / `OUT_OF_RANGE` (résiduels) | « Cette action n'est pas possible en l'état. L'écran vient d'être resynchronisé. » (+ resync) |

Confirmations dangereuses : la conséquence en toutes lettres (« Le carton noir élimine ce
pratiquant. Confirmer ? »), bouton d'action nommé (« Éliminer », « Libérer », jamais
« OK »).

## 8. Deliberately not done

- **Pas de mode sombre en v1.** Le canvas clair est l'identité (exigence client) ; un
  thème double = double surface de test de contraste pour zéro besoin exprimé en salle.
- **Pas d'animations de célébration** (confetti, fanfares) : outil d'arbitrage officiel,
  la solennité de la révélation de note (§3) suffit.
- **Pas de son.** Les « dings » choré viennent de la bande-son de l'équipe (Livret 4),
  pas de l'app. Une app qui bipe dans un gymnase sonorisé est une nuisance.
- **Pas d'optimistic UI ni de compteurs animés** : l'écran affiche l'état serveur
  (règles d'or PROTOCOL.md), la confiance des juges vaut plus que 200 ms de latence
  perçue.
- **Pas de transmission réseau des signalements carton des juges** (J3) : le catalogue
  de messages est fermé et le circuit officiel est table → président (décision
  verrouillée « cartons saisis par la table, validés par le président »). Le
  signalement reste un aide-mémoire local. Si la FFE formalise un jour un signalement
  des juges, c'est une évolution de PROTOCOL.md (BACKLOG.md « v2 »), pas un contournement
  UI.
- **Pas d'auto-avancement** après sélection d'une échelle ou d'un retrait : le juge
  décide quand il passe à la suite (« Passe suivante » explicite) — pas de tap perdu par
  écran qui change tout seul.
- **Pas de skeleton screens animés, pas de shimmer** : spinner + libellé, point.
- **Pas de photos, avatars ni illustrations** : le contenu (noms, notes, chronos) EST
  l'imagerie.
- **Pas de glassmorphism, néons, dégradés décoratifs, grosses ombres portées** : hors
  caractère.
- **Pas de personnalisation de thème par club** en v1 : une seule voix visuelle.
- **Pas d'i18n** : UI 100 % français (décision verrouillée « UI 100 % en français »),
  aucune infrastructure de traduction.
- **Pas de gestes cachés** (long-press, double-tap porteurs de sens, hors confirmations
  par second tap spécifiées) : tout ce qui est possible est visible à l'écran.
