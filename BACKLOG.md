# Backlog

## v2

- Agrégateur de classement national à partir des exports JSON
- Workflow complet de réclamations
- Import du fichier zip de l’extranet FFE
- Module d’épreuve technique upstream pour BellePoule Modern
- Archives multi-saisons et statistiques

## Spec issues

### SI-001 — Périmètre des jobs CI de la Phase 0

- Documents concernés : `agent.md` §5 Phase 0 et `TESTPLAN.md` §1.4 / Gate G0.
- Constat : `TESTPLAN.md` §1.4 décrit lint, typecheck et tests sur Linux avec le build sur
  Windows et Linux, tandis que le prompt maître et la définition de G0 demandent lint,
  tests et build sur Windows et Linux à chaque push.
- Décision retenue : la CI exécute l’installation, le lint, le typecheck, tous les tests
  et le build sur les deux systèmes. `agent.md`, document prioritaire, est ainsi respecté.
- Impact réglementaire FFE : aucun.

### SI-002 — Version Node du runtime Electron

- Documents concernés : `agent.md` §4 (« Node 22 LTS ») et choix de la version Electron.
- Constat : Electron 43.3.0, version maintenue lors de l’initialisation, embarque Node
  24.18.1. La dernière branche Electron embarquant Node 22 est la branche 39, désormais
  hors support amont ; Electron 39.8.10 embarque précisément Node 22.22.1.
- Décision retenue : Electron est épinglé à 39.8.10 afin que le processus principal
  exécute bien Node 22, conformément à la décision verrouillée. Une montée vers une
  branche Electron maintenue exigera que le prompt maître autorise Node 24.
- Impact réglementaire FFE : aucun ; l’écart porte uniquement sur le runtime technique.

### SI-003 — Contexte de calcul incomplet dans la signature du moteur

- Documents concernés : `SPEC-RULES.md` §2.3, §2.8 et §3, `agent.md` §3.
- Constat : la classe de chaque phrase chorégraphique et le nombre de juges configuré sont
  des données de compétition indispensables au calcul, mais ni les feuilles ni la signature
  normative à six arguments ne les transportent. Le type de phrase déclarée n’est pas défini.
- Décision retenue : la signature reste compatible avec les six arguments publiés et accepte
  un septième argument optionnel `ComputeOptions`. Il porte `declaredPhrases` (indices en base
  un et `classId`) et `expectedJurySize`. Les connexions kata déclarées restent celles présentes
  dans la feuille, seule donnée disponible en Phase 1. Une absence de contexte indispensable
  produit une erreur métier typée.
- Impact réglementaire FFE : cette extension permet d’appliquer les pondérations de classes et
  les bornes de jury publiées sans les coder en dur ni les déduire arbitrairement.

### SI-004 — Contrats de résultat, classement et erreurs absents

- Documents concernés : `SPEC-RULES.md` §3 et §3.3, `TESTPLAN.md` Gate G1.
- Constat : `CompetitorResult`, `RankingEntry`, la forme de `statuses` et
  `juryDecisions`, les codes d’erreur et le code d’avertissement du repli de moyenne tronquée
  sont utilisés mais jamais définis.
- Décision retenue : la Phase 1 publie des types minimaux stables couvrant le détail par juge,
  les composantes, les sanctions appliquées, la note finale, le statut et le motif de
  départage. Les erreurs portent un code fermé ; les avertissements sont
  `jurySizeOutOfBounds` et `trimmedMeanFallback`. Les statuts sont indexés par identifiant
  d’entité et les décisions de jury donnent une priorité numérique par entité.
- Impact réglementaire FFE : les valeurs exactes et les motifs de départage restent auditables,
  notamment pour les exports futurs.

### SI-005 — Mesure ou décompte des pénalités chrono

- Documents concernés : `SPEC-RULES.md` §2.8 et §3.2, `PROTOCOL.md` §3.1.
- Constat : la SPEC demande au moteur de recalculer depuis `TimingMeasures`, tandis que le
  protocole impose le montant snapshoté `count × pointsPerUnit` et qualifie `measure`
  d’informative. Or `PenaltyEvent` ne contient pas `count`, et un seul objet de timing ne peut
  pas décrire les deux passages kata.
- Décision retenue : `PenaltyEvent` gagne un `count` optionnel. Pour une formule il représente
  les unités snapshotées ; pour un malus, carton à points ou bonus il représente le nombre
  d’occurrences, plafond de définition compris. À défaut, une occurrence est retenue ou les
  unités sont calculées depuis `measure`, puis depuis le chrono. L’adaptateur serveur de Phase 2
  devra toujours fournir un entier strictement positif pour figer la décision historique.
- Impact réglementaire FFE : la formule déclarée dans le profil demeure la source des points,
  et une correction ultérieure du chrono ne réécrit pas rétroactivement une sanction validée.

### SI-006 — Vote des sanctions décidées par le directoire technique

- Documents concernés : `agent.md` §3.4, `SPEC-RULES.md` §3.2, §5.6 et registre C11,
  `TESTPLAN.md` G1-PROF-02.
- Constat : le prompt maître dit de manière générale que les pénalités chorégraphiques passent
  au vote, alors que la SPEC et le gate exemptent `invalidClaim` et `dtOffTopic`, présentés
  comme décisions du directoire technique.
- Décision retenue : `invalidClaim` et le malus personnalisé `dtOffTopic` exigent eux aussi une
  majorité, puis la validation du président. `exemptCardIds` est donc vide,
  `invalidClaim.requiresVote` vaut `true` et un événement `custom` choré exige un vote. Cette
  décision a d'abord contredit la valeur littérale de G1-PROF-02 ; `SPEC-RULES.md` et
  `TESTPLAN.md` sont alignés dans le même changement que le test afin que le gate prouve la
  règle FFE retenue au lieu de maintenir l’exemption contradictoire.
- Impact réglementaire FFE : le Livret 4 §4.4.3 soumet une pénalité à la majorité des juges,
  classe la réclamation invalidée parmi les pénalités et prévoit l’accord du jury pour le
  hors-sujet. Cette lecture suit également la décision verrouillée du prompt maître.

### SI-007 — Zones grises déclarées mais variantes non modélisées

- Documents concernés : `agent.md` §1, `SPEC-RULES.md` §2 et registre §8,
  `TESTPLAN.md` §2.6.
- Constat : K3, C3/C4, C8 et C9 sont présentés comme des paramètres éditables, mais les unions
  TypeScript ne proposent respectivement que `equalSplit`, les tranches/pourcents entamés,
  `mean` et `strictOverHalf`. C10/C14 sont des données de compétition et G1/G2 des paramètres
  d’export, pas des champs de profil.
- Décision mise à jour pour v0.1.0 : ces valeurs appartiennent à l'organisateur et ne demandent
  aucune validation FFE. Les champs et leur provenance `configurable` sont sérialisés ;
  l'éditeur structuré permet de modifier les catégories, unités, critères, niveaux, points,
  durées, jury, sanctions, votes et départages. Les données de compétition/export restent dans
  leur domaine et les codes arme/statut sont configurables dans l'écran Exports.
- Impact réglementaire FFE : les défauts publiés restent visibles et traçables sans créer une
  règle sportive absente des livrets.

### SI-008 — Sanction personnalisée sous-spécifiée

- Documents concernés : `agent.md` §3.4, `SPEC-RULES.md` §2.6, §2.8 et §5.6.
- Constat : un événement `custom` ne transporte ni couleur, ni type d’effet, ni échelle
  d’application, alors que le président peut ajouter un carton ou malus personnalisé.
- Décision retenue : `PenaltyEvent.customColor` discrimine jaune/rouge (ajustement numérique
  final négatif) et noir (élimination avec `customValue: null`), avec `customValue` conservé pour les points et la
  compatibilité des données v1. Toute sanction custom exige la validation président et suit
  la famille de vote `cards` : vote en chorégraphie, validation directe en kata. L'adaptateur
  P2 transporte la couleur de `PenaltyEntry.card` ; PROTOCOL.md et DESIGN.md sont alignés dans
  le même changement sur cette règle effective. Un futur malus custom sur `/100` nécessiterait
  encore une cible explicite.
- Impact réglementaire FFE : aucun effet sportif non représentable n’est deviné silencieusement.

### SI-009 — Validation, migration et valeurs implicites des profils

- Documents concernés : `SPEC-RULES.md` §2, §4-§5 et §7.1, `TESTPLAN.md` G1-PROF-03.
- Constat : aucun schéma v0 n’existe malgré l’obligation de migration ; les contraintes
  relationnelles Zod ne sont pas énumérées ; `enabled` et `maxOccurrences` manquent dans
  plusieurs tableaux descriptifs de cartons.
- Décision retenue : l’import v0 applique uniquement la montée de `schemaVersion` avant une
  validation v1 stricte. Les objets refusent les clés inconnues et contrôlent unicité,
  références, bornes, signes et cohérence min/max. Sauf indication contraire, les cartons
  listés sont `enabled: true` et sans plafond (`maxOccurrences: null`). Une version future est
  refusée avec le message français prescrit.
- Impact réglementaire FFE : seuls les catalogues explicitement publiés sont actifs et aucune
  donnée inconnue n’est perdue à l’import.

### SI-010 — Égalités, échelles de pénalité et cas limites

- Documents concernés : `SPEC-RULES.md` §3.1, §3.3 et §4.8, `TESTPLAN.md` G1-CHORE-03.
- Constat : la décision de jury, les ex æquo multiples, la numérotation des rangs et l’ordre
  interne des non-classés ne sont pas spécifiés. Le départage kata additionne en outre des
  malus `/100` et des cartons `/20` sans conversion. Zéro phrase, chrono nul et définition
  désactivée n’ont pas de comportement publié.
- Décision retenue : les rangs classés sont séquentiels après résolution de la cascade ; une
  priorité de jury plus faible l'emporte. Si la cascade reste indécidable sans priorité de jury,
  le moteur refuse le classement avec `MISSING_JURY_DECISION` : un identifiant technique ne
  décide jamais d'un rang sportif. Les non-classés suivent `withdrawn`, `forfeit`, `eliminated`,
  puis leur ordre d'entrée. Le critère de pénalité compare l'impact nominal ramené à la note
  finale, même si un plancher a écrêté le score. Zéro phrase et chrono incohérent sont des erreurs
  typées ; une définition désactivée n'est pas appliquée.
- Impact réglementaire FFE : les échelles ne sont pas mélangées et aucun rang sportif n’est
  rendu non déterministe.

### SI-011 — Taille de l’électorat absente des événements votés

- Documents concernés : `SPEC-RULES.md` §2.7-§2.8 et registre C9, `PROTOCOL.md` §6.
- Constat : un vote ne stocke que `yes` et `no`, alors que la majorité se calcule sur tous les
  slots liés, abstentionnistes et déconnectés compris. Le nombre de feuilles n’est pas un
  substitut valide à l’électorat figé à l’ouverture.
- Décision retenue : `PenaltyEvent` gagne `eligibleVoterCount`, optionnel pour lire les données
  v1 déjà décrites mais obligatoire dans l’adaptateur serveur de Phase 2. Le moteur l’utilise
  en priorité ; à défaut, les fixtures Phase 1 entièrement exprimées utilisent `yes + no`.
- Impact réglementaire FFE : une abstention ou déconnexion ne peut pas abaisser artificiellement
  le seuil de majorité.

### SI-012 — Portée « par club » et aides descriptives non modélisées

- Documents concernés : `SPEC-RULES.md` §2.2, §2.4, §5.1 et §5.4.
- Constat : la limite de deux assistants est annoncée par club mais `maxCount` est attaché à
  l’équipe ; les guides descriptifs N2 sont annoncés sans champ dans `CriterionDef`.
- Décision retenue : la Phase 1 conserve le schéma normatif sans traitement spécial codé sur
  un identifiant. Le contrôle par club et les aides éditables exigent respectivement un champ
  de portée et un champ de contenu lors de l’implémentation des écrans Phase 3 ; jusque-là,
  le profil expose seulement la limite par équipe et les libellés canoniques.
- Impact réglementaire FFE : cette limite est signalée comme non entièrement contrôlable au
  lieu d’être présentée comme garantie par un modèle qui ne la représente pas.

### SI-013 — Passage éditable K10 incompatible avec la forme des feuilles

- Documents concernés : `SPEC-RULES.md` §2.4, §2.8 et registre K10, `agent.md` §1.
- Constat : K10 présente `components[].runId` comme éditable, mais `KataJudgeSheet.run1` porte
  uniquement les retraits par passe et `run2` uniquement les grilles d’engagement. Déplacer
  une composante soustractive vers `run2` ne laisse donc aucune donnée compatible à calculer.
- Décision retenue : le schéma v1 refuse explicitement les mappings inexécutables au lieu de
  les accepter puis de les ignorer. Il accepte plusieurs grilles compatibles avec un passage,
  mais garde la composante soustractive sur `run1`, les grilles kata sur `run2` et les
  composantes choré sur `performance`. Rendre K10 réellement libre exigera une feuille générique
  indexée par composante dans une version de schéma ultérieure. Le registre et la vérification
  manuelle G1 distinguent désormais ce refus structurel explicite d'une valeur éditable mais
  silencieusement ignorée.
- Impact réglementaire FFE : aucun calcul ne change silencieusement de sens après une édition
  de profil ; une structure saisonnière non représentable est refusée avec une erreur explicite.

### SI-014 — Bases d'indices différentes entre protocole et moteur

- Documents concernés : `PROTOCOL.md` §3.1-§3.2 et commandes J2/J9/J12,
  `SPEC-RULES.md` §2.8, fixtures canoniques de `TESTPLAN.md`.
- Constat : le protocole définit explicitement les passes et phrases en base zéro, alors que le
  moteur et les fixtures Phase 1 les valident en base un. L'adaptateur normatif ne précisait
  aucune conversion, ce qui aurait refusé l'indice zéro et décalé toutes les autres saisies.
- Décision retenue : les données persistées et commandes restent 0-based ; le contrat pur du
  moteur reste 1-based. L'adaptateur Phase 2 ajoute exactement un aux indices de passes et de
  phrases à l'entrée du moteur, et retire exactement un dans le sens inverse. G2-SRV-20 prouve
  cette conversion aux bornes et l'absence de décalage.
- Impact réglementaire FFE : chaque retrait et chaque note reste attaché au geste ou à la phrase
  réellement saisi, sans décalage silencieux.

### SI-015 — Ancre de connexion et ordre de cellules propre au compétiteur

- Documents concernés : `PROTOCOL.md` §3.1, `CompetitionState.cellOrders` et T34,
  `SPEC-RULES.md` §2.8.
- Constat : la feuille moteur porte seulement `afterCellId`, sans l'ordre de cellules du
  compétiteur. Déduire les ancres valides de l'ordre canonique du profil interdirait à tort une
  cellule déplacée avant la dernière par la partition individuelle.
- Décision retenue : le moteur accepte comme ancre toute cellule connue et borne le nombre de
  connexions à `nombre de cellules − 1`. L'adaptateur Phase 2 valide plus précisément chaque
  ancre contre le `cellOrder` réel du compétiteur et refuse sa dernière cellule.
- Impact réglementaire FFE : l'ordre libre de la partition est respecté tout en interdisant une
  connexion après la dernière cellule exécutée.

### SI-016 — Espace d'identifiants des sanctions non défini

- Documents concernés : `SPEC-RULES.md` §2.6 et §2.8.
- Constat : `PenaltyEvent.defId` ne transporte pas la famille, mais les quatre catalogues de
  sanctions n'imposaient une unicité qu'en leur sein ; l'id sentinelle `custom` pouvait aussi
  être déclaré dans un catalogue. Une collision aurait été résolue selon un ordre de recherche
  implicite et appliqué le mauvais effet.
- Décision retenue : les ids de malus, cartons, pénalités-formule et bonifications sont uniques
  globalement dans un profil ; `custom` est réservé. Le schéma refuse toute collision avant
  calcul ou import.
- Impact réglementaire FFE : une décision humaine ne peut pas être transformée en un autre type
  de sanction par une collision de configuration.

### SI-017 — Critère optionnel hors dénominateur et borne de composante

- Documents concernés : `SPEC-RULES.md` §2.4, §3.1 et invariant §3.3,
  `TESTPLAN.md` G1-ENG-01.
- Constat : `countsInMax: false` exclut explicitement un critère optionnel du dénominateur de
  normalisation tout en conservant sa valeur dans le brut. Sans autre règle, une note
  d'engagement pouvait donc dépasser son poids `/25`, en contradiction avec l'invariant publié.
- Décision retenue : pour `scaleToWeight`, le critère reste hors dénominateur et agit comme un
  apport optionnel, mais le résultat est plafonné à `component.weight`. Pour `normalization:
'none'`, son maximum atteignable est inclus dans la validation relationnelle du poids.
- Impact réglementaire FFE : l'engagement reste toujours une note sur 25 tout en laissant le
  paramètre optionnel produire un effet observable.

### SI-018 — Identifiant d'une carte à effet formule dans l'adaptateur

- Documents concernés : `PROTOCOL.md` §3.1, `PenaltyEntry`, T26 et
  `SPEC-RULES.md` §2.6-§2.8.
- Constat : l'état ne stocke que des entrées `card`/`fixed-penalty` et les suggestions chrono
  référencent une `CardDef`, tandis que certaines fixtures moteur utilisaient directement l'id
  de la `FormulaPenaltyDef`. Les deux chemins peuvent avoir des familles et commutateurs de vote
  différents dans un profil valide.
- Décision retenue : l'adaptateur v1 conserve toujours l'id de la `CardDef` comme `defId` pour
  une entrée carte, puis le moteur déréférence son effet formule pour calculer les points. Le
  vote effectif vient donc de la famille `cards`. Une occurrence directe de formule reste
  supportée par l'API pure, avec la famille `formulaPenalties`, mais n'a pas de producteur dans
  le protocole v1. Les fixtures canoniques suivent la voie carte.
- Impact réglementaire FFE : la pénalité proposée et votée garde exactement l'identité et le
  circuit de validation affichés aux officiels.

### SI-019 — Doublon d'une sanction temporelle snapshotée

- Documents concernés : `PROTOCOL.md` T26 et §3.1, `SPEC-RULES.md` §3.2,
  `TESTPLAN.md` G2-SRV-21.
- Constat : plusieurs `PenaltyEntry` validées avec la même carte à effet formule pouvaient
  additionner plusieurs fois une seule violation chrono, alors que `count` est déjà le snapshot
  complet des tranches ou pourcentages constatés pour ce passage.
- Décision retenue : T26 refuse toute seconde carte à effet formule non rejetée pour le même
  triplet `(entityId, passageId, reasonCode)`. Une erreur de `count` encore en proposition se
  corrige en rejetant cette proposition puis en la recréant ; le journal conserve les deux
  décisions. Le moteur pur ne déduplique pas silencieusement des événements d'état fautifs.
- Impact réglementaire FFE : une seule infraction temporelle produit une seule sanction, tout en
  gardant une correction humaine explicite et auditée avant validation.

## Code provenance

Aucun code de BellePoule Modern ou d’un autre projet n’a été copié ou adapté en Phase 0 ou 1.
