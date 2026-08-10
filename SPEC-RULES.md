# SPEC-RULES.md — Moteur de règlement Kata-Choregraphie-SL

Ce document est **l'autorité sur toute règle métier** du projet (cf. `agent.md` §2). Il définit :
le modèle de données `RulesProfile`, le pipeline de calcul des notes, les deux profils par défaut
chiffrés depuis les livrets officiels, les exemples numériques qui deviennent les tests unitaires
de la Phase 1, les formats de fichiers, et le registre des zones grises réglementaires.

Sources primaires citées :
- **Livret 5** « Système pour les épreuves de démonstrations techniques », ASL-FFE, v.Juin25, saison 2025-2026.
- **Corpus d'évaluation technique** ASL-FFE (grilles de notation, mis en ligne déc. 2025) — cité « Corpus ».
- **Livret 4** « Système pour le combat chorégraphié », ASL-FFE, v.Sept25, saison 2025-2026.
- **Livret 0** « Organisation », ASL-FFE, v.Sept25.

Règles de rédaction appliquées : toute valeur chiffrée cite sa source ; toute valeur non confirmée
publiquement est marquée `[PARAMÈTRE MODIFIABLE — valeur initiale : …]`, est un **paramètre du profil**
(jamais un comportement codé en dur), et figure au registre §8.

---

## Table des matières

1. Glossaire
2. Le modèle RulesProfile
3. Pipeline de calcul
4. Profil par défaut « Kata 2025-2026 »
5. Profil par défaut « Chorégraphie 2025-2026 »
6. Exemples numériques (tests unitaires de la Phase 1)
7. Formats de fichiers
8. Registre des zones grises

---

## 1. Glossaire

Terminologie imposée (reprend `decisions` ; FR = UI/docs, EN = code). Tout identifiant de code
utilise la colonne EN, toute chaîne d'UI la colonne FR.

| FR (UI, docs) | EN (code) | Définition |
|---|---|---|
| Compétition | `competition` | Un événement noté ; 1 compétition = 1 catégorie, 1 règlement assigné. |
| Épreuve / mode | `mode` (`'kata' \| 'choreo'`) | Kata = épreuve technique (Livret 5) ; Choré = combat chorégraphié (Livret 4). |
| Règlement / profil de règlement | `RulesProfile` | Objet versionné décrivant TOUTES les règles de notation d'une saison. |
| Catégorie (d'épreuve) | `event category` | Dulon (kata) ; Duel / Bataille / Mouvement d'ensemble (choré). |
| Niveau | `level` (`'regional' \| 'national'`) | Niveau de l'épreuve ; conditionne taille du jury et méthode de moyenne. |
| Cellule technique | `cell` | Unité fixe de notation kata (ensemble de passes, Livret 5 IV.a). |
| Passe | `pass` | Unité d'action au sein d'une cellule (Livret 5 IV.a). |
| Connexion | `connection` | Passe simple facultative liant deux cellules (Livret 5 IV.b). |
| Forme | `form` | Codification technique 1 à 6 (Livret 5 IV.a). |
| Phrase d'armes | `phrase` | Unité dynamique de notation choré, déclarée dans le projet chorégraphique. |
| Classe de phrase | `phrase class` | simple / complexe / avancée, pondérations 0,8 / 0,9 / 1,0 (Livret 4 §4.4.1). |
| Passage (1er/2e) | `run` (`run1`/`run2`) | Kata : 2 passages ; choré : 1 `performance`. |
| Pratiquant / candidat | `competitor` | Entité individuelle notée (kata) ou membre d'équipe (choré). |
| Équipe | `team` | Entité notée en choré (2 à 8 compétiteurs selon catégorie). |
| Figurant | `extra` | Rôle non noté (choré, Livret 4 §1.2). |
| Assistant plateau | `stage assistant` | Rôle non noté, montage/démontage uniquement (Livret 4 §1.2). |
| Capitaine | `captain` | Compétiteur désigné responsable d'équipe (Livret 4 §1.2). |
| Juge | `judge` | Membre notant du jury. |
| Président du jury | `president` | Interlocuteur unique jury↔DT, valide cartons/malus, peut en ajouter. |
| Table de marque | `table` | Rôle pilote (PC), saisit cartons/malus, corrige après validation. |
| Directoire technique | `technical directorate (DT)` | 3 experts hors jury ; hors périmètre logiciel sauf saisies qui en émanent. |
| Chronométreur | `timekeeper` | Opérateur des chronos performance/opposition (à la table). |
| Retrait | `deduction` | Points retirés par critère (notation soustractive kata run 1). |
| Grille critérielle | `criteria grid` | Barème additif par critère avec échelle (kata run 2, choré N1/N2). |
| Échelon | `step` | Niveau nommé d'une échelle (ex. Faible/Correct/Bon) avec valeur numérique. |
| Note technique | `technical score` | Kata : /75 ; Choré : N1. |
| Note d'engagement | `engagement score` | Kata : /25 (Livret 5 VI.d). |
| Note artistique | `artistic score` | Choré : N2 /10 (Livret 4 §4.4.2). |
| NFJ | `judge final score` | Choré : note finale par juge /30 = moyenne(N1)×2 + N2 (Livret 4 §4.4.3). |
| NFP | `performance final score` | Choré : moyenne(NFJ) − pénalités + bonification (Livret 4 §4.4.3). |
| Malus | `fixed penalty` | Pénalité fixe hors carton (kata : salut, sortie d'espace — Livret 5 VI.e). |
| Carton (jaune/rouge/noir/vert) | `card` (`yellow/red/black/green`) | Pénalité (ou bonification pour le vert) cataloguée. |
| Bonification | `bonus` | Carton vert +0,5 (choré, Livret 4 §4.4.3). |
| Pénalité-formule | `formula penalty` | Pénalité calculée depuis une mesure chrono (dépassement, opposition). |
| Vote majoritaire | `majority vote` | Décision collective du jury (choré : cartons, pénalités, bonification). |
| Plancher | `floor` | Borne basse d'une note (cellule kata : 0, Livret 5 VI.c). |
| Moyenne tronquée | `trimmed mean` | Moyenne après élimination de la note la plus haute et la plus basse (Livret 4 §5.2). |
| Départage | `tie-break` | Cascade ordonnée de critères en cas d'égalité. |
| Classement | `ranking` | Ordre final avec statuts. |
| Statut | `status` | `ranked / eliminated / forfeit / withdrawn` (classé / éliminé / forfait / abandon). |
| Ordre de passage | `running order` | Ordre issu du tirage au sort (unique pour les 2 runs en kata, Livret 5 V.a). |
| Journal d'audit | `audit log` | Trace append-only des commandes acceptées. |
| Partition technique | `technical partition` | Document d'inscription kata (ordre des cellules, connexions — Livret 5 IV.b). |
| Projet chorégraphique | `choreo project` | Document d'inscription choré (phrases, durées, bande-son — Livret 4 §3.2). |
| Temps de performance | `performance time` | Durée entre ding de début et ding de fin (Livret 4 §5.3). |
| Temps d'opposition | `opposition time` | Somme des phrases d'armes, respiration 5 s incluse (Livret 4 §5.3). |
| Temps de passage | `slot time` | Montage + phrase d'intro + performance + démontage (Livret 4 §3.3). |

---

## 2. Le modèle RulesProfile

Tous les types vivent dans `packages/shared/src/rules/types.ts`, avec leurs schémas Zod dans
`packages/shared/src/rules/schemas.ts`. Le moteur (`packages/shared/src/rules/engine/`) est
**pur** : fonctions sans I/O, entrée = profil + saisies, sortie = notes + classement.

Principes :
- Le profil décrit TOUT : le moteur ne contient aucune valeur réglementaire.
- Le **nombre de juges est un paramètre de la compétition**, validé contre `judging.jurySize`.
- La compétition choisit UNE `EventCategory` du profil et UN `level`.
- Tout montant de pénalité est stocké **négatif** (ex. `-0.5`), toute bonification **positive** :
  le moteur ne fait qu'additionner, jamais deviner un signe.

### 2.1 Racine

```ts
export const RULES_PROFILE_SCHEMA_VERSION = 1 as const;

export type Mode = 'kata' | 'choreo';
export type CompetitionLevel = 'regional' | 'national';

export interface RulesProfile {
  schemaVersion: typeof RULES_PROFILE_SCHEMA_VERSION; // migration à la lecture si inférieur
  id: string;                 // UUID (crypto.randomUUID())
  name: string;               // ex. "Kata 2025-2026" (affiché tel quel)
  season: string;             // ex. "2025-2026"
  mode: Mode;
  sourceRegulation: string;   // ex. "Livret 5 v.Juin25 + Corpus évaluation technique"
  revision: number;           // +1 à chaque modification dans l'éditeur de profils
  builtin: boolean;           // true = profil préchargé (non supprimable, duplicable)
  configurable: string[];     // chemins des paramètres modifiables (registre §8),
                              // ex. 'units.cellValuePolicy' — les badges de l'UI
                              // (éditeur de profils) se rendent depuis ce champ

  categories: EventCategory[];      // la compétition en choisit exactement une
  units: UnitsRule;                 // unités de notation (cellules fixes | phrases déclarées)
  components: ScoringComponent[];   // composantes de note, dans l'ordre de calcul
  judging: JudgingRule;             // jury et méthode d'agrégation inter-juges
  combination: CombinationRule;     // assemblage des composantes + conversions d'échelle
  fixedPenalties: FixedPenaltyDef[];   // malus (kata : salut, sortie d'espace)
  cards: CardDef[];                 // catalogue de cartons
  formulaPenalties: FormulaPenaltyDef[]; // pénalités chrono (dépassement, opposition)
  bonuses: BonusDef[];              // bonifications (carton vert)
  vote: VoteRule;                   // quels événements passent au vote majoritaire
  tieBreak: TieBreakCriterion[];    // cascade de départage, ordonnée
  rounding: RoundingRule;           // arrondi et affichage
}
```

| Champ | Description |
|---|---|
| `schemaVersion` | Version du schéma JSON du profil. Migrations explicites à la lecture (Zod refuse un schéma supérieur). |
| `name`, `season`, `mode`, `sourceRegulation` | Métadonnées exigées ; `sourceRegulation` trace le livret source (affiché dans l'UI de l'éditeur). |
| `revision` | Compteur d'édition ; l'export JSON l'embarque ; l'audit log note `profileId+revision` utilisés. |
| `builtin` | Les deux profils par défaut sont `builtin: true` ; l'UI force la duplication avant édition. |
| `configurable` | Chemins des paramètres du registre §8, remplis dans les DEUX profils par défaut ; l'UI les rend et permet leur édition après duplication. |

### 2.2 Catégories d'épreuve et entité notée

```ts
export interface EventCategory {
  id: string;                 // 'dulon' | 'duel' | 'battle' | 'ensemble' | libre
  label: string;              // libellé FR affiché ("Duel", "Bataille"…)
  entity: EntityRule;
  timing: RunTiming[];        // un élément par run (kata : 2 ; choré : 1)
}

export type EntityRule =
  | { kind: 'individual' }
  | {
      kind: 'team';
      minCompetitors: number;       // combattants NOTÉS (duel : 2, bataille : 3…)
      maxCompetitors: number;
      requiresCaptain: boolean;     // Livret 4 §1.2 : capitaine obligatoire
      singleClub: boolean;          // Livret 4 §1.2 : une équipe = un seul club
      unscoredRoles: UnscoredRoleDef[];
    };

export interface UnscoredRoleDef {
  id: string;                 // 'extra' | 'stageAssistant'
  label: string;              // "Figurant", "Assistant plateau"
  maxCount: number | null;    // assistants : 2 max par club (Livret 4 §3.2) ; null = illimité
}

export interface RunTiming {
  runId: 'run1' | 'run2' | 'performance';
  label: string;                    // "1er passage (technique)"…
  minSeconds: number | null;        // durée minimale imposée ; null = aucune
  maxSeconds: number | null;        // durée maximale imposée ; null = aucune
  slotSeconds: number | null;       // temps de passage total (choré) ; null = non applicable
  opposition: OppositionRule | null;// null = pas de contrainte d'opposition
}

export interface OppositionRule {
  minPercentOfPerformance: number;  // 60 (duel), 50 (bataille) — Livret 4 §2.1, §5.3
  countedFromCombatants: number;    // 2 (duel) ; 3 (bataille : compté si ≥3 impliqués)
  graceSeconds: number;             // temps de respiration : 5 s (Livret 4 §5.3)
}
```

Mapping état ↔ profil (normatif) : en mode choré, `passage.run === 'run1'` (état,
PROTOCOL.md) correspond au `runId 'performance'` du profil (timings et composantes).
Le schéma relationnel impose une entité `individual` en kata et `team` en chorégraphie.
`minPercentOfPerformance` reste dans `[0,100]`, `countedFromCombatants` ne dépasse jamais
`team.maxCompetitors`, une opposition n'existe pas sur une catégorie individuelle et, lorsqu'un
`slotSeconds` est défini, il ne peut être plus court que `maxSeconds`.
Chaque catégorie porte exactement les runs du mode : `{run1, run2}` en kata et `{performance}`
en chorégraphie, sans doublon. Chaque composante référence un de ces timings et, réciproquement,
chaque timing alimente au moins une composante ; un run supplémentaire ou orphelin est refusé.

Sémantique du chrono d'opposition (implémentée par le serveur, consommée par le moteur) : le
chronométreur maintient un bouton pendant chaque phrase d'opposition. Au relâchement, une fenêtre
de grâce de `graceSeconds` continue de compter ; si l'opposition reprend dans la fenêtre, le
comptage est continu ; sinon le chrono s'arrête, **les secondes de grâce écoulées restant
comptées** (« un temps de respiration de 5 secondes sera comptabilisé », Livret 4 §5.3).

### 2.3 Unités de notation

```ts
export type UnitsRule = FixedCellsRule | DeclaredPhrasesRule;

// KATA — unités FIXES : les cellules techniques de la saison.
export interface FixedCellsRule {
  kind: 'fixedCells';
  cells: CellDef[];                 // exactement les cellules imposées (6 en Dulon)
  cellValuePolicy:
    | { kind: 'equalShare'; totalPoints: number }  // total réparti à parts égales
    | { kind: 'explicit' };                        // valeurs saisies dans CellDef.value
  passValuePolicy: 'equalSplit';    // valeur de passe = valeur cellule / nb passes (cf. §8 K3)
  connectionsAllowed: boolean;      // passes de connexion facultatives entre cellules (Livret 5 IV.b)
}

export interface CellDef {
  id: string;                       // 'cell1'…'cell6'
  label: string;                    // "Cellule 1 — Forme 1"
  form: string;                     // 'F1'…'F6' (Livret 5 IV.b)
  passCount: number;                // 4 à 8 (Livret 5 IV.a) — valeur saison [À CONFIRMER, §8 K2]
  value: number | null;             // valeur en points si cellValuePolicy 'explicit', sinon null
}

// CHORÉ — unités DYNAMIQUES : le flux de phrases déclarées par l'équipe.
export interface DeclaredPhrasesRule {
  kind: 'declaredPhrases';
  minPhrases: number | null;        // Livret 4 : non chiffré → null
  maxPhrases: number | null;
  classes: PhraseClassDef[];        // classes et pondérations
  missedUnitPolicy: 'scoreZero' | 'excludeFromMean';
    // phrase déclarée non réalisée : 'scoreZero' = comptée 0 dans la moyenne
    // [PARAMÈTRE MODIFIABLE — valeur initiale : 'scoreZero'] (§8 C2)
    // une phrase marquée missed est réputée RENSEIGNÉE pour la complétude de validation
}

export interface PhraseClassDef {
  id: string;                       // 'simple' | 'complex' | 'advanced'
  label: string;                    // "Simple"…
  weight: number;                   // 0.8 / 0.9 / 1.0 (Livret 4 §4.4.1)
}
```

Les phrases elles-mêmes (nombre, classe de chacune) sont des **données de compétition** saisies
depuis le projet chorégraphique de chaque équipe (Phase 3), PAS des données de profil. Le profil
ne définit que les classes possibles et leurs pondérations.

### 2.4 Composantes de note

Une composante = une note produite **par juge**. Trois genres couvrent les deux livrets :

```ts
export type ScoringComponent =
  | SubtractiveComponent      // kata run 1 : technique soustractive
  | AdditiveGridComponent     // kata run 2 : engagement ; choré N2 : artistique
  | PerUnitGridComponent;     // choré N1 : technique phrase par phrase

interface ComponentBase {
  id: string;                 // 'technical' | 'engagement' | 'n1' | 'n2'
  label: string;              // "Note Technique"…
  runId: 'run1' | 'run2' | 'performance';  // run qui alimente la saisie
  weight: number;             // points apportés au score combiné (kata : 75/25 ; choré : max de la composante)
}

// —— Soustractif (kata run 1) ————————————————————————————————
export interface SubtractiveComponent extends ComponentBase {
  kind: 'subtractive';
  per: 'cell';                          // saisie par passe, agrégée par cellule
  deductions: DeductionDef[];           // catalogue de retraits, hiérarchisé
  missedPassScoresZero: boolean;        // passe oubliée = 0 point (Corpus)
  floorZeroPerUnit: boolean;            // une cellule ne peut pas être négative (Livret 5 VI.c)
  maxOccurrencesPerPassPerCriterion: number | null; // null = illimité [À CONFIRMER, §8 K5]
}

export interface DeductionDef {
  id: string;                 // 'form' | 'bladePath' | 'posture' | 'coordination' | 'placement'
  label: string;              // libellé FR du bouton juge
  value: number;              // NÉGATIF : -1.5, -1, -0.5, -0.5, -0.25 (Corpus)
  rank: number;               // ordre d'affichage (hiérarchie du Livret 5 VI.c)
}

// —— Grille additive (kata run 2, choré N2) ————————————————————
export interface AdditiveGridComponent extends ComponentBase {
  kind: 'additiveGrid';
  per: 'cell' | 'performance';          // kata engagement : 'cell' ; choré N2 : 'performance'
  criteria: CriterionDef[];
  optionalCriteria: OptionalCriterionDef[]; // kata : la case Connexion ; sinon []
  normalization: 'scaleToWeight' | 'none';
    // 'scaleToWeight' : brut/max × weight (kata engagement, cf. §3.1 étape 4 et §8 K4)
    // 'none' : la somme des critères EST la note (choré N2, déjà /10)
}

export interface CriterionDef {
  id: string;
  label: string;
  max: number;                          // 10, 5, 3, 4, 2…
  input:
    | { kind: 'integer'; min: number }              // entiers min..max (kata : échelles 10→0, 5→0)
    | { kind: 'step'; stepValue: number; min: number } // pas fixe (choré N2 : 0.25, min 0)
    | { kind: 'levels'; levels: StepDef[] };        // échelons nommés (choré N1 : Faible/Correct/Bon)
}

export interface StepDef { label: string; value: number; }

export interface OptionalCriterionDef {
  id: string;                           // 'connection'
  label: string;                        // "Connexion"
  levels: { label: string; value: number | null }[];
    // kata : 2, 1, 0, "Non évalué" (null), -1 (Corpus)
  appliesOnlyWhenDeclared: boolean;     // true : évalué seulement si déclaré dans la partition
  countsInMax: boolean;                 // true : le max de normalisation inclut ce critère quand évalué
                                        // false : hors dénominateur, mais weight reste un plafond strict
}

// —— Grille par unité dynamique (choré N1) ————————————————————
export interface PerUnitGridComponent extends ComponentBase {
  kind: 'perUnitGrid';
  per: 'phrase';
  criteria: CriterionDef[];             // Actions /3, Mouvements /3, Gestuelle /4
  applyClassWeight: boolean;            // note de phrase × pondération de sa classe (Livret 4 §4.4.1)
  aggregate: 'mean';                    // moyenne des phrases (Livret 4 §4.4.3)
  coefficient: number;                  // 2 : appliqué APRÈS la moyenne (→ /20)
}
```

Pour que `weight` et les bornes publiées soient atteignables, `CriterionDef.max` appartient
toujours au domaine de saisie : bornes entières pour `integer`, nombre entier de pas entre
`min` et `max` pour `step`, et échelon égal à `max` pour `levels`.

En schéma v1, plusieurs grilles additives kata peuvent partager `run2`, à condition que leurs
`criteria[].id` soient uniques entre grilles et qu'une seule porte le critère optionnel de
connexion. Les `optionalCriteria` sont réservés à ces grilles kata par cellule : une grille
chorégraphique `per: 'performance'` doit fournir `[]`, faute de donnée de feuille compatible.
En chorégraphie, les ids de critères sont uniques entre toutes les composantes qui lisent le
même canal de feuille : toutes les `perUnitGrid` partagent N1 et toutes les `additiveGrid`
`per: 'performance'` partagent N2. Une même clé ne peut donc jamais désigner deux barèmes.

### 2.5 Jury et combinaison

```ts
export interface JudgingRule {
  jurySize: Record<CompetitionLevel, { min: number; max: number }>;
    // kata : national 3-6, régional 2-4 (Livret 5 VII.c)
    // choré : national 6-8, régional 2-4 (Livret 4 §5.2)
  aggregation: Record<CompetitionLevel, 'mean' | 'trimmedMean'>;
    // trimmedMean : élimine LA note la plus haute et LA plus basse (une de chaque,
    // en cas d'ex æquo une seule occurrence), moyenne du reste (Livret 4 §5.2)
  trimmedMeanMinJury: number;           // garde-fou moteur : si effectif < ce seuil,
                                        // repli sur 'mean' + avertissement. Défaut : 4.
  aggregationStage: 'perComponent' | 'onCombined';
    // 'perComponent' (kata) : moyenne inter-juges composante par composante,
    //   PUIS assemblage (Livret 5 VI.e : « notes Techniques moyennées…,
    //   notes d'Engagement moyennées… »)
    // 'onCombined' (choré) : assemblage par juge (NFJ), PUIS moyenne inter-juges
    //   (Livret 4 §4.4.3 : « Moyenne des NFJ »)
}

export interface CombinationRule {
  formula: 'weightedSum';               // somme des composantes finales (seule formule v1)
  combinedScaleMax: number;             // kata : 100 ; choré : 30 (documentaire + validation)
  finalScale: { divideBy: number } | null;
    // kata : { divideBy: 5 } (la note /100 est ramenée /20, Livret 5 VI.b) ; choré : null
  combinedFloorZero: boolean;           // plancher 0 sur le score combiné [À CONFIRMER, §8 K7]
  finalFloorZero: boolean;              // plancher 0 sur la note finale [À CONFIRMER, §8 K7/C13]
}
```

### 2.6 Malus, cartons, pénalités-formule, bonifications

```ts
export interface FixedPenaltyDef {      // « malus » kata (Livret 5 VI.e)
  id: string;                           // 'missedSalute' | 'areaExit'
  label: string;
  value: number;                        // NÉGATIF : -10, -5
  appliesTo: 'combined' | 'final';      // kata : 'combined' (sur la note /100)
  maxOccurrences: number | null;        // sortie d'espace : 3 (Livret 5 VI.e) ; null = illimité
  requiresVote: boolean;                // kata : false (validation président seulement)
}

export interface CardDef {
  id: string;
  color: 'yellow' | 'red' | 'black';
  label: string;                        // motif du livret ; libellé PERSONNALISABLE :
                                        // le président peut créer une occurrence ad hoc
                                        // avec un libellé libre (customLabel sur l'événement)
  effect:
    | { kind: 'points'; value: number }         // -0.5 (jaune), -1 (rouge)
    | { kind: 'formula'; formulaPenaltyId: string } // renvoi à une pénalité-formule (durée…)
    | { kind: 'elimination' };                  // noir : statut 'eliminated', pas un nombre
  appliesTo: 'combined' | 'final';      // kata : 'final' (« impactent directement la note
                                        // finale sur 20 », Livret 5 VI.f) ; choré : 'final' (NFP)
  requiresVote: boolean;                // choré : true sauf exceptions (§8 C11)
  enabled: boolean;                     // « Sabre qui cogne au sol » suspendu 2025-2026 → false
  maxOccurrences: number | null;
}

export interface FormulaPenaltyDef {
  id: string;                           // 'overDuration' | 'underDuration' | 'missingOpposition'
  label: string;
  input: 'overDurationSeconds' | 'underDurationSeconds' | 'missingOppositionPercent';
  pointsPerUnit: number;                // NÉGATIF : -1
  unit:
    | { kind: 'startedSlice'; sliceSeconds: number }  // tranche ENTAMÉE de N secondes
    | { kind: 'startedPercent' };                     // pourcent ENTAMÉ manquant
  cardColor: 'red';                     // matérialisée comme carton rouge (Livrets 4 §4.5 / 5 VI.f)
  appliesTo: 'final';
  requiresVote: boolean;                // choré : true ; kata : false (validation président)
}
// Montant : points = pointsPerUnit × unités, unités = ceil(mesure / taille de tranche),
// uniquement si mesure > 0. Interprétation « tranche entamée » : cf. §8 C4/C3.

export interface BonusDef {
  id: string;                           // 'greenCard'
  color: 'green';
  label: string;
  value: number;                        // POSITIF : +0.5 (Livret 4 §4.4.3)
  appliesTo: 'final';
  requiresVote: boolean;                // true : majorité des juges (Livret 4 §4.4.3)
  maxOccurrences: number;               // 1 par performance [PARAMÈTRE MODIFIABLE — valeur
                                        // singulier du Livret 4 §4.4.3, défaut : 1 — §8 C15]
}
```

Les ids de `fixedPenalties`, `cards`, `formulaPenalties` et `bonuses` sont uniques dans un
espace global, car `PenaltyEvent.defId` ne transporte pas la famille. L'id `custom` est réservé
aux occurrences personnalisées et ne peut appartenir à aucun catalogue. Un carton noir porte
nécessairement et exclusivement un effet `elimination`. Un carton à effet `formula` reprend la
couleur et l'échelle `appliesTo` de la pénalité-formule référencée.

### 2.7 Vote majoritaire, départage, arrondi

```ts
export interface VoteRule {
  votedEvents: ('cards' | 'fixedPenalties' | 'formulaPenalties' | 'bonuses')[];
    // kata : [] — choré : ['cards','formulaPenalties','bonuses'] (Livret 4 §4.4.3)
  presidentVotes: boolean;
    // le président participe-t-il au vote ? Défaut : false (Livret 4 §4.4.3
    // « la majorité des juges l'emporte ») [PARAMÈTRE MODIFIABLE — §8 C10]
  majority: 'strictOverHalf';
    // électorat N = TOUS les slots juges LIÉS de la compétition (bound, présents ou
    // non — déterministe, un juge déconnecté ne réduit pas le seuil), + le président
    // si presidentVotes ; adopté ssi Pour > floor(N/2) ; abstentions et non-votants
    // comptent contre [PARAMÈTRE MODIFIABLE — valeur initiale, §8 C9]
  exemptCardIds: string[];
    // exceptions explicites appliquées après le commutateur de famille et requiresVote ;
    // défaut choré : [] — réclamation invalidée et hors sujet restent votés (§8 C11)
}

export type TieBreakCriterion =
  | { kind: 'noPenalty' }               // P = 0 l'emporte sur P > 0 (Livret 4 §4.7)
  | { kind: 'lowestPenaltyPoints' }     // somme |points de pénalité| la plus faible l'emporte
  | { kind: 'hasBonus'; bonusId: string }  // a obtenu le carton vert (Livret 4 §4.7)
  | { kind: 'componentScore'; componentId: string; aggregation: 'mean' }
    // meilleure composante l'emporte ; 'mean' = moyenne simple sur TOUS les juges,
    // même en national [PARAMÈTRE MODIFIABLE — valeur initiale, §8 C8]
  | { kind: 'juryDecision' };           // décision manuelle saisie par la table (tracée à l'audit)

export interface RoundingRule {
  intermediate: 'none';       // AUCUN arrondi intermédiaire : le moteur calcule en double IEEE 754
  displayDecimals: number;    // 2 — arrondi d'AFFICHAGE et d'EXPORT uniquement
  displayRounding: 'halfUp';  // 16.125 → « 16,13 »
  tieEpsilon: number;         // 1e-9 : deux notes sont égales si |a−b| < tieEpsilon
}
```

La cascade contient exactement un `juryDecision`, obligatoirement en dernière position : aucun
profil valide ne peut rendre une égalité complète impossible à résoudre humainement.

Mécanisme opérationnel du vote (UNIQUE) : une proposition de pénalité ou de bonification
passe au vote ssi sa famille figure dans `votedEvents`, si la définition visée
(`CardDef` / `FixedPenaltyDef` / `FormulaPenaltyDef` / `BonusDef`) porte
`requiresVote: true` et, pour un carton, si son id ne figure pas dans `exemptCardIds`.
Ces trois niveaux sont des paramètres effectifs, pas de simples métadonnées. Une sanction
personnalisée suit le commutateur de famille `cards`. Sinon la proposition va directement
en validation président. Un vote adopté ne s'applique jamais seul : la validation président
reste obligatoire (cf. §2.8).

Contrat moteur associé (impératif) :
1. Aucune valeur intermédiaire n'est arrondie ; seules les valeurs affichées/exportées le sont.
2. Les comparaisons d'égalité (classement, départage) utilisent `tieEpsilon`.
3. Les tests unitaires comparent avec une tolérance de `1e-9` (`toBeCloseTo(x, 9)`).

### 2.8 Entrées du moteur (saisies)

Types de saisie (mêmes fichiers `shared`) — le moteur les reçoit, il ne les stocke pas :

```ts
export interface KataJudgeSheet {          // une par juge et par compétiteur
  judgeSlot: number;
  run1: {                                  // retraits par cellule
    cells: {
      cellId: string;
      passes: { passIndex: number; missed: boolean; deductions: DeductionEvent[] }[];
        // passIndex 1-based dans le contrat moteur ; conversion PROTOCOL.md §3.1
    }[];
  } | null;                                // null = passage non encore noté
  run2: {
    cells: { cellId: string; values: Record<string, number> }[];  // criterionId → valeur
    connections: { afterCellId: string; value: number | null }[]; // null = Non évalué
  } | null;
  validated: boolean;                      // après validation, seule la table corrige (audit)
}
export interface DeductionEvent { deductionId: string; }  // 1 événement = 1 retrait

export interface ChoreoJudgeSheet {
  judgeSlot: number;
  n1: { phraseIndex: number; values: Record<string, number>; missed: boolean }[];
    // phraseIndex 1-based dans le contrat moteur ; conversion PROTOCOL.md §3.1
  n2: Record<string, number> | null;       // criterionId → valeur (pas de 0,25)
  validated: boolean;
}

export interface PenaltyEvent {            // carton / malus / pénalité-formule / bonification
  id: string;                              // UUID de l'événement
  defId: string;                           // référence CardDef / FixedPenaltyDef / … ; ou 'custom'
  customLabel: string | null;              // custom : libellé libre non vide ; null sinon
  customValue: number | null;              // custom jaune/rouge : valeur négative ; null sinon/noir
  customColor?: 'yellow' | 'red' | 'black' | null;
                                             // couleur/effect custom ; optionnel pour lire les données v1
  measure: number | null;                  // pénalité-formule : mesure d'entrée (s ou %)
  count?: number | null;                   // occurrences ou unités de formule snapshotées, entier > 0
  vote: { yes: number; no: number } | null;// résultat du vote si requiresVote
  eligibleVoterCount?: number | null;      // électorat figé ; inclut abstentions/non-votants
  validatedByPresident: boolean;           // rien ne s'applique sans validation président
}

export interface TimingMeasures {          // fournies par le chrono serveur
  runId: string;
  performanceSeconds: number | null;
  oppositionSeconds: number | null;
}

export type CompetitorStatus = 'ranked' | 'eliminated' | 'forfeit' | 'withdrawn';

export interface DeclaredPhrase { phraseIndex: number; classId: string; } // phraseIndex 1-based
export interface ComputeOptions {
  declaredPhrases?: DeclaredPhrase[];
  expectedJurySize?: number;
}
```

`customLabel`, `customValue` et `customColor` ne peuvent surcharger aucune définition du
catalogue : hors `defId: 'custom'`, ils valent respectivement `null`, `null` et `null`/absent.

Tous les indices de passe et de phrase reçus par le moteur sont donc **1-based**. L'état et les
commandes réseau restent **0-based** ; l'adaptateur normatif de PROTOCOL.md §3.1 réalise la
conversion explicite dans les deux sens.

Un `PenaltyEvent` n'entre dans le calcul QUE si `validatedByPresident === true` ET (si le profil
l'exige) si son vote est acquis. Tout le reste (file d'attente, votes en cours) relève de
PROTOCOL.md.

La conversion de l'état serveur vers ces types d'entrée (judgeSlot, déductions imbriquées
par cellule/passe, connexions, décomptes de vote, statuts, `customColor`, `customValue`…) est spécifiée
par la sous-section « Adaptateur CompetitionState → moteur » de PROTOCOL.md §3.1 ; en
particulier `validatedByPresident ≡ status === 'validated'` côté état.
Une carte protocolaire dont l'effet est une formule conserve l'id de la `CardDef` comme
`PenaltyEvent.defId` : le moteur déréférence la formule pour les points, mais la règle de vote
effective reste celle de la famille `cards`. Un `defId` de `FormulaPenaltyDef` représente une
occurrence directe distincte, que le modèle d'état v1 ne produit pas.

---

## 3. Pipeline de calcul

Le moteur expose deux fonctions pures dans `packages/shared/src/rules/engine/` :

```ts
computeCompetitorResult(profile, category, level, sheets, penalties, timing, options?): CompetitorResult
computeRanking(profile, results, statuses, juryDecisions): RankingEntry[]
```

Dans `CompetitorResult`, `fixedPenaltyPoints` conserve la somme nominale des sanctions ciblant
l'échelle `combined` (avant `finalScale`) et `penaltyPoints` celle des sanctions ciblant déjà
l'échelle `final`. Ces valeurs ne sont jamais remplacées par le delta après plancher : le
départage `lowestPenaltyPoints` compare
`fixedPenaltyPoints / (finalScale.divideBy ?? 1) + penaltyPoints`.

### 3.1 Mode Kata — de la saisie brute au classement

Entrées : profil (§4), N juges (paramètre compétition, validé dans `jurySize[level]`),
une `KataJudgeSheet` **validée** par juge, les `PenaltyEvent` validés, les statuts.

**Étape 1 — valeurs de cellules et de passes.**
`cellValue(c) = totalPoints / cells.length` si `equalShare` (défaut : 75/6 = 12,5), sinon
`CellDef.value`. `passValue(c) = cellValue(c) / passCount(c)` (politique `equalSplit`).

**Étape 2 — note technique par juge (composante `technical`).**
Pour chaque cellule : `earned = cellValue − Σ passValue(passes oubliées)` ;
`cellScore = max(0, earned − Σ |valeurs des retraits|)` (plancher 0 par cellule, Livret 5 VI.c —
les retraits marqués sur une passe oubliée sont ignorés : la passe vaut déjà 0).
`technical(judge) = Σ cellScore` — bornée par construction à [0 ; 75].

**Étape 3 — moyenne technique inter-juges.**
`aggregationStage = 'perComponent'` : `technicalAvg = mean(technical(j))` (les tailles de jury
kata utilisent `mean` aux deux niveaux — Livret 5 VI.e « moyennées et ramenées sur 75 » ; les
valeurs de cellules sommant déjà à 75, aucune mise à l'échelle supplémentaire).

**Étape 4 — note d'engagement par juge (composante `engagement`).**
Brut : `raw(judge) = Σ_cellules (Σ critères) + Σ connexions évaluées` (connexion « Non évalué »
= exclue). Maximum : `max = Σ_cellules (Σ criterion.max) + Σ_connexions évaluées (2)`.
`engagement(judge) = min(weight, raw / max × weight)` (normalisation `scaleToWeight`,
weight = 25). Le plafond explicite garantit la borne `/25` si un critère optionnel édité porte
`countsInMax: false` et contribue donc au numérateur sans augmenter le dénominateur.
[PARAMÈTRE MODIFIABLE — le Livret 5 VI.d définit 3 critères /25 pour « le passage complet », le Corpus
les décline PAR cellule avec la case Connexion ; défaut retenu : normalisation proportionnelle
incluant les connexions évaluées — §8 K4.]

**Étape 5 — moyenne engagement inter-juges.** `engagementAvg = mean(engagement(j))`.

**Étape 6 — score combiné /100.** `combined = technicalAvg + engagementAvg`.

**Étape 7 — malus sur /100** (Livret 5 VI.e). Pour chaque `FixedPenaltyDef` : occurrences
validées président, plafonnées à `maxOccurrences` (les occurrences au-delà sont ignorées AU
CALCUL mais restent à l'audit). `combined += Σ valeurs` (négatives). Si `combinedFloorZero` :
`combined = max(0, combined)`.

**Étape 8 — conversion /100 → /20.** `final = combined / 5` (Livret 5 VI.b).

**Étape 9 — cartons sur /20** (Livret 5 VI.f). Cartons jaunes/rouges validés : `final += value`.
Carton rouge « durée » : renvoi à la pénalité-formule `overDuration` — points =
`-1 × ceil(dépassement_s / 10)` (« 1 au dépassement, puis 1 par tranche de 10 s
supplémentaires » ≡ tranches entamées de 10 s — §8 C4). Le dépassement est proposé par le chrono
serveur, la pénalité reste une décision humaine validée par le président. Cartons `custom`
(président, libellé libre) : `customValue` appliqué sur la note désignée. Si `finalFloorZero` :
`final = max(0, final)`.

**Étape 10 — carton noir.** Un carton noir validé (à n'importe quel moment) force
`status = 'eliminated'` ; la note n'est plus calculée ni publiée (l'audit garde tout).

**Étape 11 — statuts et classement.**
- `forfeit` : jamais présenté (aucune sheet run 1) ; `withdrawn` : a commencé sans finir
  (sheets partielles) ; les deux sont saisis par la table.
- Classement des `ranked` par `final` décroissant (comparaison à `tieEpsilon` près).
- Égalité → cascade `tieBreak` (§4.8). Si tout échoue → `juryDecision` saisie manuelle.
- Non-classés listés APRÈS les classés, sans rang, dans l'ordre : abandons, forfaits, éliminés
  [choix produit, paramétrable en v2].

### 3.2 Mode Chorégraphie — de la saisie brute au classement

Entrées : profil (§5), catégorie (duel/bataille/ensemble), N juges, une `ChoreoJudgeSheet`
validée par juge, phrases déclarées de l'équipe (avec classe), `PenaltyEvent` votés+validés,
`TimingMeasures`.

**Étape 1 — N1 par phrase et par juge.**
`phraseRaw = actions + mouvements + gestuelle` (valeurs d'échelons du profil, ∈ [0 ; 10]).
`phraseScore = phraseRaw × weight(classe)` (0,8 / 0,9 / 1,0 — Livret 4 §4.4.1).
Phrase marquée `missed` : `phraseScore = 0`, comptée dans la moyenne (`missedUnitPolicy
'scoreZero'`, §8 C2) ; une phrase missed est réputée renseignée pour la complétude de
validation de la feuille.

**Étape 2 — N1 par juge.** `n1(judge) = mean(phraseScore) × 2` (moyenne des phrases puis
coefficient 2 → /20, Livret 4 §4.4.1 et §4.4.3).

**Étape 3 — N2 par juge.** `n2(judge) = Σ 5 critères` (chacun /2, saisie par pas de 0,25 —
Livret 4 §4.4.2). Bornée [0 ; 10], `normalization: 'none'`.

**Étape 4 — NFJ.** `nfj(judge) = n1(judge) + n2(judge)` (/30, Livret 4 §4.4.3).
`aggregationStage = 'onCombined'`.

**Étape 5 — moyenne inter-juges.**
- `level = 'national'` : `trimmedMean` — retirer UNE occurrence de la NFJ maximale et UNE de la
  minimale, moyenner le reste (Livret 4 §5.2). Si N < `trimmedMeanMinJury` (4) : repli `mean`
  + avertissement UI.
- `level = 'regional'` : `mean`.

**Étape 6 — pénalités P.** Somme des événements APPLIQUÉS : cartons jaune/rouge votés OUI et
validés président ; pénalités-formule (calculées par le moteur à partir des mesures chrono,
**proposées** à la table, soumises au vote puis validées) :
- `overDuration` : `mesure = max(0, performanceSeconds − maxSeconds)` →
  `-1 × ceil(mesure / 10)` (Livret 4 §4.5 « 1 toutes les 10 secondes », tranches entamées).
- `underDuration` : `mesure = max(0, minSeconds − performanceSeconds)` → même formule
  [interprétation : le non-respect couvre aussi la durée minimale — §8 C5].
- `missingOpposition` : `requis = minPercentOfPerformance` ; `réel = oppositionSeconds /
  performanceSeconds × 100` ; `mesure = max(0, requis − réel)` → `-1 × ceil(mesure)`
  (« 1 par pourcent manquant », pourcents entamés — §8 C3). Sans objet si `opposition: null`
  (mouvement d'ensemble).
- Le profil par défaut n'exempte aucun carton : la réclamation invalidée et le malus DT
  « hors sujet » requièrent eux aussi la majorité, puis la validation président (§8 C11).

**Étape 7 — bonification B.** Carton vert : +0,5 si vote OUI majoritaire ET validation
président (Livret 4 §4.4.3) ; 1 max par performance (inféré du singulier — §8 C15).

**Étape 8 — NFP.** `nfp = aggregatedNfj + Σ P + B` (P stockées négatives). Si
`finalFloorZero` : `max(0, nfp)` [défaut : true, §8 C13].

**Étape 9 — carton noir / disqualification.** Carton noir voté+validé → `eliminated`
(Livret 4 §4.5-4.6). Absence de projet chorégraphique, assistant hors rôle, etc. : la table
saisit directement le statut (motif tracé).

**Étape 10 — classement.** NFP décroissante (Livret 4 §4.7) ; égalité → cascade §5.8 ;
non-classés comme en §3.1.

### 3.3 Invariants (assertions du moteur, testés en Phase 1)

1. `technical(judge) ∈ [0 ; 75]` (plancher 0 par cellule). `engagement(judge) ≤ 25` ; sa borne
   basse peut être légèrement négative (connexions à -1, Corpus) : le moteur n'applique AUCUN
   plancher à l'engagement — seul le plancher par cellule technique existe (Livret 5 VI.c).
2. `phraseRaw ∈ [0 ; 10]`, `n1 ∈ [0 ; 20]`, `n2 ∈ [0 ; 10]`, `nfj ∈ [0 ; 30]`.
3. Un `PenaltyEvent` non validé président n'a AUCUN effet.
4. Idempotence : recalculer avec les mêmes entrées produit bit à bit le même résultat.
5. Le moteur refuse (erreur typée) : sheet non validée, cellId/phraseIndex inconnus, valeur
   hors échelle, pas de saisie non conforme (`0.25`). Un jury hors bornes (`jurySize[level]`)
   ne bloque PAS le calcul : le moteur calcule quand même et le résultat porte
   `warnings: string[]` (ex. `'jurySizeOutOfBounds'`), affiché par l'UI (bannière
   d'avertissement sur l'écran Résultats).

---

## 4. Profil par défaut « Kata 2025-2026 »

`packages/shared/src/rules/defaults/kata-2025-2026.ts`. Sources : Livret 5 v.Juin25 + Corpus.
Métadonnées : `name: "Kata 2025-2026"`, `season: "2025-2026"`, `mode: 'kata'`,
`sourceRegulation: "Livret 5 v.Juin25 + Corpus d'évaluation technique"`, `builtin: true`.
`configurable` : chemins des paramètres du registre §8 applicables au profil (K1–K10,
plus C4 pour la tranche `overDuration` et C9 pour la règle de majorité).

### 4.1 Catégorie et runs

Une seule catégorie : `dulon` (« seules les épreuves Dulon sont proposées », Livret 5 I) ;
`entity: { kind: 'individual' }`. Timing :

| Run | min | max | Source |
|---|---|---|---|
| `run1` « 1er passage — faible intensité » | `null` | `null` | Durées « définies à chaque saison », non publiées (Livret 5 V.e) → [PARAMÈTRE MODIFIABLE — valeur initiale : null, pas de proposition automatique de pénalité durée] (§8 K6) |
| `run2` « 2e passage — intensité réaliste » | `null` (aucun min au livret) | `null` | idem |

`opposition: null` pour les deux runs. Ordre de passage : tirage au sort unique, même ordre aux
deux passages (Livret 5 V.a) — appliqué par la table (Phase 3), pas par le moteur.

### 4.2 Unités : 6 cellules techniques

```
units: {
  kind: 'fixedCells',
  cellValuePolicy: { kind: 'equalShare', totalPoints: 75 },
  passValuePolicy: 'equalSplit',
  connectionsAllowed: true,
  cells: cell1…cell6, formes F1…F6 (Livret 5 IV.b), passCount: 6 chacune
}
```

- 6 cellules imposées, une par Forme 1→6 (Livret 5 IV.b) ; 4 à 8 passes par cellule
  (Livret 5 IV.a).
- Valeur des cellules : « part de chaque cellule équivalente », « somme = 75 % de la note »
  (Livret 5 VI.c) ; la valeur exacte est fixée par la CNSL et non publiée →
  [PARAMÈTRE MODIFIABLE — valeur initiale : parts égales de 75, soit 12,5 pts/cellule] (§8 K1).
- `passCount` réel des cellules 2025-2026 non publié → [PARAMÈTRE MODIFIABLE — valeur initiale : 6 ;
  champ éditable par cellule] (§8 K2).
- Valeur d'une passe : non publiée → [PARAMÈTRE MODIFIABLE — valeur initiale : `equalSplit`,
  passe = valeur cellule / nb passes] (§8 K3).

### 4.3 Composante `technical` (run 1, soustractive, weight 75)

Retraits hiérarchisés (Corpus, grille « Brique ») :

| id | Libellé (bouton juge) | Valeur |
|---|---|---|
| `form` | Respect de l'action dans sa forme | **-1,5** |
| `bladePath` | Respect des trajectoires de lame | **-1** |
| `posture` | Respect de la posture associée à l'action | **-0,5** |
| `coordination` | Coordination de l'action motrice bras/jambe | **-0,5** |
| `placement` | Respect du positionnement dans l'espace | **-0,25** |

`missedPassScoresZero: true` (« Une passe oubliée vaut 0 points », Corpus) ;
`floorZeroPerUnit: true` (Livret 5 VI.c) ; `maxOccurrencesPerPassPerCriterion: null`
[À CONFIRMER — défaut : illimité, le plancher 0 borne l'effet] (§8 K5).
Rappel : l'oubli d'un geste imposé vaut EN PLUS un carton rouge (§4.6) — deux objets distincts.

### 4.4 Composante `engagement` (run 2, grille additive par cellule, weight 25)

Critères PAR CELLULE (Livret 5 VI.d pour les intitulés et maxima ; Corpus pour la déclinaison
par cellule et les échelles entières) :

| id | Libellé | max | Saisie |
|---|---|---|---|
| `fluidity` | Fluidité, rythme et intensité | 10 | entier 0–10 |
| `interpretation` | Interprétation et implication | 10 | entier 0–10 |
| `focus` | Concentration et respiration | 5 | entier 0–5 |

Critère optionnel `connection` (une case par connexion DÉCLARÉE dans la partition, Corpus) :
échelons `2 / 1 / 0 / Non évalué (null) / -1` ; `appliesOnlyWhenDeclared: true` ;
`countsInMax: true`. Les libellés descriptifs des échelons (Corpus) sont fournis à l'UI juge
comme aide, ils ne portent pas de valeur autre que celle du barème. Nota : le Corpus intervertit
les descripteurs des blocs « Fluidité » et « Interprétation » (coquille d'édition) ; les
intitulés canoniques sont ceux du Livret 5 VI.d.
`normalization: 'scaleToWeight'` (§3.1 étape 4, [À CONFIRMER] §8 K4).

### 4.5 Jury et combinaison

- `jurySize`: national **3–6**, régional **2–4** (Livret 5 VII.c).
- `aggregation`: `mean` aux deux niveaux (Livret 5 VI.e — pas de moyenne tronquée en kata).
- `aggregationStage: 'perComponent'` (Livret 5 VI.e).
- `combination`: `combinedScaleMax: 100`, `finalScale: { divideBy: 5 }` (75 % + 25 % → /100 → /20,
  Livret 5 VI.b/VI.e), `combinedFloorZero: true`, `finalFloorZero: true`
  [À CONFIRMER — défaut : plancher 0] (§8 K7).

### 4.6 Malus, cartons

Malus (`appliesTo: 'combined'`, sur /100 — Livret 5 VI.e), saisis table, validés président,
sans vote :

| id | Libellé | Valeur | Plafond |
|---|---|---|---|
| `missedSalute` | Oubli de salut | **-10 par salut** | `null` [défaut : illimité — 2 saluts par passage de fait] (§8 K8) |
| `areaExit` | Sortie de l'espace de démonstration | **-5** | **3** sorties max sanctionnées (Livret 5 VI.e) |

Cartons (`appliesTo: 'final'`, sur /20 — Livret 5 VI.f), saisis table, validés président,
sans vote (`vote.votedEvents: []`) :

| id | Couleur | Motif (label) | Effet | `enabled` |
|---|---|---|---|---|
| `lateCall` | Jaune | Retard à l'appel sur scène ou sur la zone | -0,5 | oui |
| `bladeGroundHit` | Jaune | Sabre laser qui cogne au sol | -0,5 | **non** (suspendu saison 2025-2026, Livret 5 VI.f note) |
| `selfContact` | Jaune | Se toucher soi-même avec la lame | -0,5 | oui |
| `bladeDrop` | Rouge | Tenue du sabre par la lame / chute du sabre | -1 | oui |
| `missedGesture` | Rouge | Oubli d'un geste imposé au sein d'une cellule | -1 | oui |
| `endangerment` | Rouge | Mise en danger du combattant ou de quiconque | -1 | oui |
| `overDurationCard` | Rouge | Non-respect de la durée de la performance | formule `overDuration` | oui |
| `invalidClaim` | Rouge | Réclamation invalidée | -1 | oui |
| `injuryCaused` | Noir | Blessure causée par une arme | élimination | oui |
| `unsportsmanlike` | Noir | Faute contre l'esprit sportif | élimination | oui |
| `stageAbandon` | Noir | Abandon de l'espace de démonstration sans autorisation | élimination | oui |

Pénalité-formule `overDuration` : `input: 'overDurationSeconds'`, `pointsPerUnit: -1`,
`unit: { kind: 'startedSlice', sliceSeconds: 10 }` (« 1 au dépassement puis 1 par tranche de
10 s supplémentaires », Livret 5 VI.f ≡ `ceil(dépassement/10)` — §8 C4). Inactive tant que les
durées de la saison ne sont pas saisies (§4.1). `underDuration` (run 1 a un minimum,
Livret 5 V.e) : même formule, inactive par défaut (§8 K6). `bonuses: []`,
`vote.votedEvents: []`, `vote.presidentVotes: false` (§8 C10).

### 4.7 Arrondi

`rounding: { intermediate: 'none', displayDecimals: 2, displayRounding: 'halfUp',
tieEpsilon: 1e-9 }`.

### 4.8 Départage

Aucune règle d'ex æquo dans le Livret 5 → [PARAMÈTRE MODIFIABLE] (§8 K9). Cascade par
défaut PROPOSÉE (calquée sur l'esprit du Livret 4 §4.7) :

```
tieBreak: [
  { kind: 'lowestPenaltyPoints' },                                  // 1. le moins pénalisé (malus + cartons)
  { kind: 'componentScore', componentId: 'technical', aggregation: 'mean' },  // 2. meilleure technique
  { kind: 'componentScore', componentId: 'engagement', aggregation: 'mean' }, // 3. meilleur engagement
  { kind: 'juryDecision' },                                         // 4. décision du jury
]
```

---

## 5. Profil par défaut « Chorégraphie 2025-2026 »

`packages/shared/src/rules/defaults/choreo-2025-2026.ts`. Source : Livret 4 v.Sept25.
Métadonnées : `name: "Chorégraphie 2025-2026"`, `season: "2025-2026"`, `mode: 'choreo'`,
`sourceRegulation: "Livret 4 v.Sept25"`, `builtin: true`.
`configurable` : chemins des paramètres du registre §8 applicables au profil (C1–C13, C15).

### 5.1 Catégories (Livret 4 §2.1, §3.3, §5.3)

| id | Libellé | Équipe (combattants) | Performance | Opposition min | Temps de passage |
|---|---|---|---|---|---|
| `duel` | Duel | 2–2 | 120–240 s | 60 % (dès 2 combattants) | 600 s |
| `battle` | Bataille | 3–6 | 240–420 s | 50 % (compté si ≥ 3 impliqués) | 780 s |
| `ensemble` | Mouvement d'ensemble | 3–8 | 150–210 s | aucune (`opposition: null`) | [PARAMÈTRE MODIFIABLE — valeur initiale : 780 s] (§8 C6) |

Chaque catégorie : `entity.kind: 'team'`, `requiresCaptain: true`, `singleClub: true`
(Livret 4 §1.2), `unscoredRoles`: `extra` (« Figurant », `maxCount: null`) et `stageAssistant`
(« Assistant plateau », `maxCount: 2` par club, Livret 4 §3.2). `opposition.graceSeconds: 5`
(Livret 4 §5.3). Un seul run : `performance`.

### 5.2 Unités : phrases déclarées

```
units: {
  kind: 'declaredPhrases', minPhrases: null, maxPhrases: null,
  missedUnitPolicy: 'scoreZero',        // [À CONFIRMER, §8 C2]
  classes: [
    { id: 'simple',   label: 'Simple',   weight: 0.8 },
    { id: 'complex',  label: 'Complexe', weight: 0.9 },
    { id: 'advanced', label: 'Avancée',  weight: 1.0 },   // Livret 4 §4.4.1
  ]
}
```

La classification de chaque phrase est saisie à la préparation depuis le projet chorégraphique
(la grille exhaustive de classification n'est pas publiée — « liste non exhaustive »,
Livret 4 §4.4.1 ; qui classe = choix d'organisation, la table saisit — §8 C14).

### 5.3 Composante `n1` (perUnitGrid, run `performance`, weight 20)

`applyClassWeight: true`, `aggregate: 'mean'`, `coefficient: 2` (Livret 4 §4.4.1/§4.4.3).
Critères par phrase (Livret 4 §4.4.1, tableau N1) — le livret donne les maxima (3/3/4) et
l'échelle Faible/Correct/Bon SANS valeurs numériques → valeurs d'échelons
[PARAMÈTRE MODIFIABLE — valeur initiale : pas uniforme de 1 pt calé sur le max] (§8 C1) :

| id | Libellé | max | Échelons (défaut) |
|---|---|---|---|
| `actions` | Actions (offensives, défensives, contre-offensives, composées) | 3 | Faible = 1, Correct = 2, Bon = 3 |
| `movements` | Mouvements (déplacements) | 3 | Faible = 1, Correct = 2, Bon = 3 |
| `gesture` | Gestuelle (sécuritaire, lisible, logique) | 4 | Faible = 2, Correct = 3, Bon = 4 |

Chaque valeur d'échelon est un champ éditable du profil. Une phrase notée aux minima vaut donc
4/10 avant pondération. `missed` (phrase non réalisée) → 0 (§8 C2).

### 5.4 Composante `n2` (additiveGrid, `per: 'performance'`, weight 10)

Saisie **par pas de 0,25** (« par quart de point maximum », Livret 4 §4.4.2), de 0 à 2 par
critère : `input: { kind: 'step', stepValue: 0.25, min: 0 }`, `normalization: 'none'`.

| id | Libellé | max |
|---|---|---|
| `story` | Compréhension de l'histoire et de son développement | 2 |
| `scenography` | Scénographie | 2 |
| `stageSpace` | Gestion de l'espace scénique | 2 |
| `harmony` | Harmonie entre les combattants | 2 |
| `acting` | Interprétation | 2 |

Les 4 colonnes descriptives du livret par critère sont fournies à l'UI comme guide de bandes ;
la valeur saisie reste libre sur la grille 0,25.

### 5.5 Jury et combinaison

- `jurySize`: national **6–8**, régional **2–4** (Livret 4 §5.2).
- `aggregation`: national `trimmedMean` (« la plus élevée et la plus basse seront éliminées »,
  Livret 4 §5.2), régional `mean`. `trimmedMeanMinJury: 4`.
- `aggregationStage: 'onCombined'` (NFJ par juge puis moyenne — Livret 4 §4.4.3).
- `combination`: `combinedScaleMax: 30` (NFJ = moyenne(N1)×2 + N2), `finalScale: null`,
  `combinedFloorZero: false`, `finalFloorZero: true` [À CONFIRMER — défaut : plancher 0 sur
  NFP] (§8 C13).

### 5.6 Pénalités, bonification, vote (Livret 4 §4.4.3, §4.5)

`vote.votedEvents: ['cards', 'formulaPenalties', 'bonuses']` ; `vote.presidentVotes: false`
(§8 C10) ; `majority: 'strictOverHalf'` (§8 C9) ; `exemptCardIds: []` (§8 C11).
`fixedPenalties: []`.

Cartons (`appliesTo: 'final'` — la NFP) :

| id | Couleur | Motif | Effet |
|---|---|---|---|
| `accidentalContact` | Jaune | Contact jugé involontaire | -0,5 |
| `setupOvertime` | Jaune | Dépassement du temps de montage/démontage | -0,5 |
| `lateCall` | Jaune | Retard à l'appel sur scène ou sur la zone | -0,5 |
| `accidentalExit` | Jaune | Sortie involontaire, même partielle, de l'espace scénique pendant la phrase d'armes | -0,5 |
| `bladeGrab` | Jaune | Saisie de l'arme par la lame allumée | -0,5 |
| `propExit` | Rouge | Sortie non maîtrisée ou côté public d'un élément scénique ou d'une arme | -1 |
| `extraTouchesWeapon` | Rouge | Figurant touchant une arme | -1 |
| `dangerousExecution` | Rouge | Exécution jugée dangereuse | -1 |
| `nonCompliantOutfit` | Rouge | Tenue non conforme | -1 |
| `overDurationCard` | Rouge | Non-respect de la durée de la performance | formule `overDuration` |
| `missingOppositionCard` | Rouge | Non-respect du temps d'opposition | formule `missingOpposition` |
| `invalidClaim` | Rouge | Réclamation invalidée | -1 (vote majoritaire puis validation président) |
| `injury` | Noir | Blessure causée lors de l'exécution | élimination |
| `assistantIntervention` | Noir | Intervention d'un assistant plateau dans la chorégraphie | élimination |
| `unsportsmanlike` | Noir | Faute contre l'esprit sportif, absence de salut | élimination |
| `stageAbandon` | Noir | Abandon de l'espace scénique sans autorisation | élimination |

Pénalités-formule :

| id | input | Formule | Source |
|---|---|---|---|
| `overDuration` | `overDurationSeconds` | -1 × ceil(s / 10) | Livret 4 §4.5 « 1 toutes les 10 secondes » (§8 C4) |
| `underDuration` | `underDurationSeconds` | -1 × ceil(s / 10) | [interprétation : la durée min fait partie du « non-respect de la durée » — §8 C5] |
| `missingOpposition` | `missingOppositionPercent` | -1 × ceil(%) | Livret 4 §4.5 « 1 par pourcent manquant » (§8 C3) |

Bonification : `greenCard` (carton vert), **+0,5** sur la note finale, vote majoritaire
obligatoire (Livret 4 §4.4.3) ; 1 max par performance [PARAMÈTRE MODIFIABLE — valeur initiale inférée du
singulier du Livret 4 §4.4.3, défaut : 1 — §8 C15]. Malus DT « hors sujet » (`dtOffTopic`) : occurrence
`custom` créée par le président (valeur saisie), soumise à la majorité puis à la validation
président (§8 C11).

### 5.7 Arrondi

Identique au kata : `{ intermediate: 'none', displayDecimals: 2, displayRounding: 'halfUp',
tieEpsilon: 1e-9 }`.

### 5.8 Départage (Livret 4 §4.7 — cascade explicite du livret)

```
tieBreak: [
  { kind: 'noPenalty' },                                            // 1. sans pénalité l'emporte
  { kind: 'hasBonus', bonusId: 'greenCard' },                       // 2. carton vert l'emporte
  { kind: 'componentScore', componentId: 'n1', aggregation: 'mean' }, // 3. meilleure N1
  { kind: 'componentScore', componentId: 'n2', aggregation: 'mean' }, // 4. meilleure N2
  { kind: 'juryDecision' },                                         // 5. le jury décide
]
```

`componentScore n1` = moyenne simple sur tous les juges de `n1(judge)` (post-coefficient) ;
idem `n2` [À CONFIRMER — défaut : moyenne simple même en national, §8 C8].

---

## 6. Exemples numériques (tests unitaires de la Phase 1)

Chaque exemple ci-dessous est un test unitaire nommé de `packages/shared` (Vitest). Les valeurs
attendues sont exactes (recalculées à la main et vérifiées par script) ; assertions avec
tolérance `1e-9`. Convention : les retraits sont donnés en valeur absolue, le signe est porté
par le profil.

### 6.1 Kata — Test `kata_full_three_judges` (compétition nationale, jury de 3)

Profil §4 (cellules 12,5 pts). Compétitrice **MARTIN Léa**. Partition : 6 cellules, **5
connexions déclarées** (après C1…C5). Max d'engagement par juge : 25×6 + 2×5 = **160**.

**Run 1 — retraits par cellule** (valeur cellule 12,5 ; plancher 0) :

| Cellule | Juge 1 | Juge 2 | Juge 3 |
|---|---|---|---|
| C1 | forme 1,5 + placement 0,25 = 1,75 → **10,75** | trajectoires 1 → **11,5** | forme 1,5 + posture 0,5 + placement 0,25 = 2,25 → **10,25** |
| C2 | trajectoires 1 → **11,5** | posture 0,5 → **12** | trajectoires 1 → **11,5** |
| C3 | — → **12,5** | placement 0,25 → **12,25** | placement 0,25 → **12,25** |
| C4 | posture 0,5 + coordination 0,5 = 1 → **11,5** | — → **12,5** | coordination 0,5 → **12** |
| C5 | forme 1,5 + trajectoires 1 = 2,5 → **10** | forme 1,5 + posture 0,5 = 2 → **10,5** | forme 1,5 + traject. 1 + posture 0,5 = 3 → **9,5** |
| C6 | placement 0,25 → **12,25** | forme 1,5 → **11** | posture 0,5 + placement 0,25 = 0,75 → **11,75** |
| **Technique juge** | **68,5** | **69,75** | **67,25** |

Moyenne technique = (68,5 + 69,75 + 67,25) / 3 = 205,5 / 3 = **68,5** /75.

**Run 2 — engagement** (par cellule : Fluidité/10, Interprétation/10, Concentration/5 ;
connexions : 5 valeurs) :

| | Juge 1 | Juge 2 | Juge 3 |
|---|---|---|---|
| C1 (F,I,C) | 8,7,4 = 19 | 8,8,4 = 20 | 7,7,4 = 18 |
| C2 | 7,7,4 = 18 | 8,7,4 = 19 | 7,6,4 = 17 |
| C3 | 9,8,5 = 22 | 9,9,5 = 23 | 8,8,5 = 21 |
| C4 | 8,8,4 = 20 | 8,9,4 = 21 | 7,8,4 = 19 |
| C5 | 7,6,3 = 16 | 7,7,3 = 17 | 6,6,3 = 15 |
| C6 | 8,7,4 = 19 | 8,8,4 = 20 | 7,7,4 = 18 |
| Σ cellules | 114 | 120 | 108 |
| Connexions (×5) | 2,1,2,2,1 = 8 | 2,2,2,2,2 = 10 | 1,1,2,1,1 = 6 |
| Brut | 122 | 130 | 114 |
| **/25** (brut × 25/160) | **19,0625** | **20,3125** | **17,8125** |

Moyenne engagement = 57,1875 / 3 = **19,0625** /25.

**Assemblage** : /100 = 68,5 + 19,0625 = **87,5625**. Malus : 1 sortie d'espace validée
président → −5 → **82,5625**. Conversion /20 : 82,5625 / 5 = **16,5125**. Cartons : 1 jaune
« Retard à l'appel » validé → −0,5 → note finale = **16,0125**. Affichage : **16,01**.

### 6.2 Kata — Test `kata_missed_pass` (même compétition, jury de 3)

Compétiteur **DURAND Hugo**. C2 a **4 passes** (valeur de passe 12,5/4 = 3,125) ; il **oublie la
passe 3** (constat unanime). Aucune connexion déclarée (max engagement = 150).

Run 1 (C2 : passe oubliée −3,125 + retraits sur les autres passes) :

| Cellule | Juge 1 | Juge 2 | Juge 3 |
|---|---|---|---|
| C1 | — → 12,5 | placement 0,25 → 12,25 | — → 12,5 |
| C2 | oubli (3,125) + posture 0,5 + placement 0,25 → **8,625** | oubli + posture 0,5 → **8,875** | oubli + trajectoires 1 → **8,375** |
| C3 | trajectoires 1 → 11,5 | forme 1,5 → 11 | trajectoires 1 → 11,5 |
| C4 | — → 12,5 | — → 12,5 | placement 0,25 → 12,25 |
| C5 | posture 0,5 → 12 | posture 0,5 → 12 | posture 0,5 + placement 0,25 → 11,75 |
| C6 | placement 0,25 → 12,25 | — → 12,5 | — → 12,5 |
| **Technique** | **69,375** | **69,125** | **68,875** |

Moyenne technique = 207,375 / 3 = **69,125**.

Engagement (bruts sur 150) : J1 : cellules 17+14+17+18+16+17 = 99 → 99×25/150 = **16,5** ;
J2 : 17+15+18+18+17+17 = 102 → **17** ; J3 : 16+14+17+17+16+16 = 96 → **16**.
Moyenne = 49,5 / 3 = **16,5**.

/100 = 69,125 + 16,5 = **85,625**. Malus : aucun. /20 = **17,125**. Carton **rouge « Oubli d'un
geste imposé »** validé président → −1 → **16,125**. Affichage : **16,13**.

**Classement du test** (MARTIN 16,0125 ; DURAND 16,125) : 1er DURAND, 2e MARTIN. Le test
vérifie que l'oubli de passe produit bien DEUX effets indépendants — 0 point sur la valeur de
la passe (3,125) dans la note technique de chaque juge, ET un carton rouge −1 sur la note /20 —
sans double application ni oubli de l'un des deux.

### 6.3 Kata — Test `kata_cell_floor_zero` (compétition régionale, jury de 2)

Compétiteur **PETIT Yann**. C2 catastrophique : le plancher 0 s'applique.

| Cellule | Juge 1 | Juge 2 |
|---|---|---|
| C1 | forme+traj.+posture+coord.+placement = 3,75 → 8,75 | forme 1,5 + traject. 1 = 2,5 → 10 |
| C2 | forme ×5 (7,5) + traject. ×4 (4) + posture ×2 (1) + coord. ×2 (1) = **13,5 → 0** (plancher) | forme ×5 (7,5) + traject. ×3 (3) + posture ×2 (1) + placement (0,25) = 11,75 → **0,75** |
| C3 | trajectoires 1 → 11,5 | posture 0,5 + placement 0,25 → 11,75 |
| C4 | — → 12,5 | placement 0,25 → 12,25 |
| C5 | trajectoires ×2 = 2 → 10,5 | forme 1,5 → 11 |
| C6 | posture 0,5 → 12 | trajectoires 1 → 11,5 |
| **Technique** | **55,25** | **57,25** |

Le test vérifie que J1/C2 vaut **0** et non −1 : les 13,5 pts de retraits ne « débordent » pas.
Moyenne technique = 112,5 / 2 = **56,25**. Engagement (0 connexion, max 150) : J1 brut
15+10+14+16+13+13 = 81 → **13,5** ; J2 brut 16+12+15+17+14+16 = 90 → **15** ; moyenne **14,25**.
/100 = **70,5** ; pas de malus ni carton ; note finale = 70,5/5 = **14,1**. Affichage : **14,10**.

### 6.4 Choré — Test `choreo_national_trimmed_mean` (duel, national, jury de 7)

Profil §5, catégorie `duel` (perf 120–240 s, opposition ≥ 60 %). Échelons N1 par défaut
(Actions/Mouvements : F=1, C=2, B=3 ; Gestuelle : F=2, C=3, B=4). Notation `a·m·g = brut`.
Électorat des votes = les 7 slots juges liés (le président ne vote pas,
`vote.presidentVotes: false`) → majorité stricte : Pour > floor(7/2) = 3, soit 4.

**Équipe Alpha** — 6 phrases : P1 simple (0,8), P2 simple, P3 complexe (0,9), P4 complexe,
P5 avancée (1,0), P6 avancée.

| Juge | P1 | P2 | P3 | P4 | P5 | P6 | Σ pondérée | N1 = Σ/6×2 | N2 (5 crit.) | NFJ |
|---|---|---|---|---|---|---|---|---|---|---|
| J1 | 3·2·4=9→7,2 | 2·2·3=7→5,6 | 3·2·4=9→8,1 | 2·3·4=9→8,1 | 3·3·4=10→10 | 3·3·3=9→9 | 48,0 | 16,0 | 1,75+1,5+1,75+1,5+1,5=8,0 | **24,0** |
| J2 | 2·2·4=8→6,4 | 3·2·3=8→6,4 | 3·3·3=9→8,1 | 2·3·3=8→7,2 | 3·2·4=9→9 | 3·3·4=10→10 | 47,1 | 15,7 | 1,5×5=7,5 | **23,2** |
| J3 | 3·3·3=9→7,2 | 3·2·4=9→7,2 | 3·3·4=10→9 | 2·3·4=9→8,1 | 3·3·3=9→9 | 3·2·4=9→9 | 49,5 | 16,5 | 1,75×4+1,5=8,5 | **25,0** |
| J4 | 2·3·3=8→6,4 | 2·2·4=8→6,4 | 3·2·4=9→8,1 | 3·3·3=9→8,1 | 3·3·4=10→10 | 2·3·4=9→9 | 48,0 | 16,0 | 1,5+1,5+1,75+1,75+1,5=8,0 | **24,0** |
| J5 | 3·2·4=9→7,2 | 2·3·4=9→7,2 | 2·2·4=8→7,2 | 3·3·3=9→8,1 | 3·2·4=9→9 | 2·3·4=9→9 | 47,7 | 15,9 | 1,25+1,25+1,5+1,5+1,5=7,0 | **22,9** |
| J6 | 3·3·4=10→8 | 10→8 | 10→9 | 10→9 | 10→10 | 10→10 | 54,0 | 18,0 | 2+1,75+2+1,75+2=9,5 | **27,5** |
| J7 | 2·3·3=8→6,4 | 8→6,4 | 8→7,2 | 8→7,2 | 8→8 | 8→8 | 43,2 | 14,4 | 1,25+1,25+1,5+1,25+1,25=6,5 | **20,9** |

Moyenne tronquée : élimination de 27,5 (J6) et 20,9 (J7) → (24,0+23,2+25,0+24,0+22,9)/5 =
119,1/5 = **23,82**.

Chronos : performance mesurée **252 s** (max 240) → dépassement 12 s → pénalité proposée
`overDuration` = −1 × ceil(12/10) = **−2** ; vote 5/7 adopté (5>3), validée président.
Opposition mesurée 155 s ; requis 60 % × 252 = 151,2 s → conforme, pas de pénalité. Carton
jaune « Contact involontaire » : vote 4/7 adopté (4>3), validé président → **−0,5**. Carton
vert : vote 5/7 adopté (5>3), validé président → **+0,5**. NFP = 23,82 − 2 − 0,5 + 0,5 =
**21,82**.

**Équipe Beta** — 5 phrases : P1 simple, P2 complexe, P3 complexe, P4 avancée, P5 avancée.

| Juge | P1 | P2 | P3 | P4 | P5 | Σ pond. | N1 = Σ/5×2 | N2 | NFJ |
|---|---|---|---|---|---|---|---|---|---|
| J1 | 3·2·4=9→7,2 | 2·2·4=8→7,2 | 3·2·4=9→8,1 | 3·3·3=9→9 | 2·3·3=8→8 | 39,5 | 15,8 | 1,25+1,25+1,25+1,0+1,25=6,0 | **21,8** |
| J2 | 2·3·3=8→6,4 | 3·2·4=9→8,1 | 2·2·4=8→7,2 | 2·3·4=9→9 | 3·3·3=9→9 | 39,7 | 15,88 | 1,25×5=6,25 | **22,13** |
| J3 | 2·3·4=9→7,2 | 3·3·3=9→8,1 | 3·2·4=9→8,1 | 2·3·3=8→8 | 3·2·4=9→9 | 40,4 | 16,16 | 1,25+1,0+1,25+1,25+1,0=5,75 | **21,91** |
| J4 | 3·3·4=10→8 | 3·2·4=9→8,1 | 2·3·4=9→8,1 | 3·3·3=9→9 | 3·2·4=9→9 | 42,2 | 16,88 | 1,5+1,5+1,5+1,25+1,5=7,25 | **24,13** |
| J5 | 2·3·3=8→6,4 | 2·2·4=8→7,2 | 3·2·3=8→7,2 | 2·2·4=8→8 | 2·3·3=8→8 | 36,8 | 14,72 | 1,0+0,75+1,0+0,75+1,0=4,5 | **19,22** |
| J6 | 3·2·4=9→7,2 | 2·3·4=9→8,1 | 2·2·4=8→7,2 | 3·3·3=9→9 | 2·3·3=8→8 | 39,5 | 15,8 | 1,25+1,25+1,5+1,25+1,25=6,5 | **22,3** |
| J7 | 2·2·4=8→6,4 | 2·3·3=8→7,2 | 3·2·4=9→8,1 | 3·2·3=8→8 | 2·3·4=9→9 | 38,7 | 15,48 | 1,25+1,25+1,25+1,0+1,25=6,0 | **21,48** |

Moyenne tronquée : élimination de 24,13 (J4) et 19,22 (J5) → (21,8+22,13+21,91+22,3+21,48)/5 =
109,62/5 = **21,924**. Chronos : performance 228 s ✓ (120–240), opposition 140 s ≥ 60 % × 228 =
136,8 ✓. Aucune pénalité. Carton vert : vote 3/7 → **rejeté** (3≤3 — règle
`strictOverHalf` : il faut Pour > floor(7/2) = 3), B = 0. NFP = **21,924**.

**Classement** : 1er Beta (21,924, affiché 21,92) ; 2e Alpha (21,82). Le test vérifie : la
troncature (une seule occurrence max/min éliminée), la formule de dépassement, le rejet d'un
vote 3/7 et l'adoption d'un vote 4/7.

### 6.5 Choré — Test `choreo_regional_opposition_penalty` (bataille, régional, jury de 3)

Catégorie `battle` (perf 240–420 s, opposition ≥ 50 % compté si ≥ 3 impliqués). Moyenne simple.

**Équipe Gamma** — 4 phrases : P1 simple, P2 complexe, P3 avancée, P4 avancée.

| Juge | P1 | P2 | P3 | P4 | Σ pond. | N1 = Σ/4×2 | N2 | NFJ |
|---|---|---|---|---|---|---|---|---|
| J1 | 2·2·4=8→6,4 | 3·2·4=9→8,1 | 3·3·3=9→9 | 2·3·3=8→8 | 31,5 | 15,75 | 1,5+1,25+1,25+1,25+1,25=6,5 | **22,25** |
| J2 | 3·2·4=9→7,2 | 2·3·3=8→7,2 | 2·2·4=8→8 | 3·3·3=9→9 | 31,4 | 15,7 | 1,5+1,25+1,5+1,25+1,25=6,75 | **22,45** |
| J3 | 2·3·3=8→6,4 | 2·2·4=8→7,2 | 3·2·4=9→9 | 2·3·4=9→9 | 31,6 | 15,8 | 1,25×5=6,25 | **22,05** |

Moyenne simple = (22,25+22,45+22,05)/3 = 66,75/3 = **22,25**.
Chronos : performance **300 s** ✓ ; opposition mesurée **138 s** ; requis 50 % → 150 s ;
réel = 138/300 = 46 % → manquant = 4,0 points de pourcentage → pénalité proposée
`missingOpposition` = −1 × ceil(4,0) = **−4** ; vote 2/3 adopté (2>1, électorat = les
3 slots juges liés), validée président. NFP = 22,25 − 4 = **18,25**.

**Équipe Delta** — 5 phrases : P1–P3 complexes, P4 avancée, P5 simple.

| Juge | P1 | P2 | P3 | P4 | P5 | Σ pond. | N1 | N2 | NFJ |
|---|---|---|---|---|---|---|---|---|---|
| J1 | 2·2·4=8→7,2 | 2·3·3=8→7,2 | 3·2·3=8→7,2 | 2·2·4=8→8 | 2·3·3=8→6,4 | 36,0 | 14,4 | 1,25+1,25+1,25+1,0+1,25=6,0 | **20,4** |
| J2 | 2·3·3=8→7,2 | 3·2·4=9→8,1 | 2·2·4=8→7,2 | 2·3·3=8→8 | 3·3·3=9→7,2 | 37,7 | 15,08 | 1,0+1,25+1,0+1,0+1,25=5,5 | **20,58** |
| J3 | 3·2·4=9→8,1 | 2·2·4=8→7,2 | 2·3·3=8→7,2 | 3·3·3=9→9 | 2·2·4=8→6,4 | 37,9 | 15,16 | 1,25+1,0+1,25+1,0+1,25=5,75 | **20,91** |

Moyenne = 61,89/3 = **20,63**. Chronos : perf 290 s ✓, opposition 152 s ≥ 145 ✓ → P = 0, B = 0.
NFP = **20,63**.

**Classement** : 1er Delta (20,63) ; 2e Gamma (18,25). Le test vérifie que la pénalité
d'opposition (−4) inverse l'ordre des moyennes de jury (22,25 > 20,63 mais NFP inférieure).

### 6.6 Choré — Test `choreo_tiebreak_cascade` (duel, régional, jury de 2)

Deux équipes à NFP strictement égale, départage résolu à l'étape 3 (meilleure N1).

**Équipe Echo** — 4 phrases : complexe, complexe, avancée, avancée.

| Juge | P1 | P2 | P3 | P4 | Σ pond. | N1 | N2 | NFJ |
|---|---|---|---|---|---|---|---|---|
| J1 | 3·2·4=9→8,1 | 2·3·4=9→8,1 | 3·3·3=9→9 | 2·2·4=8→8 | 33,2 | 16,6 | 1,25+1,25+1,25+1,0+1,25=6,0 | **22,6** |
| J2 | 2·3·3=8→7,2 | 3·2·4=9→8,1 | 2·2·4=8→8 | 3·3·3=9→9 | 32,3 | 16,15 | 1,25+1,0+1,25+1,0+1,25=5,75 | **21,9** |

NFP = (22,6 + 21,9)/2 = **22,25**. P = 0, pas de carton vert.

**Équipe Foxtrot** — 5 phrases : simple, simple, complexe, avancée, avancée.

| Juge | P1 | P2 | P3 | P4 | P5 | Σ pond. | N1 | N2 | NFJ |
|---|---|---|---|---|---|---|---|---|---|
| J1 | 3·2·4=9→7,2 | 3·3·4=10→8 | 2·3·4=9→8,1 | 3·3·3=9→9 | 3·2·4=9→9 | 41,3 | 16,52 | 1,25×5=6,25 | **22,77** |
| J2 | 2·2·4=8→6,4 | 3·2·4=9→7,2 | 2·3·4=9→8,1 | 3·3·3=9→9 | 2·3·3=8→8 | 38,7 | 15,48 | 1,25×5=6,25 | **21,73** |

NFP = (22,77 + 21,73)/2 = **22,25**. P = 0, pas de carton vert.

**Départage** (|22,25 − 22,25| < 1e-9 → cascade §5.8) :
1. `noPenalty` : Echo P=0, Foxtrot P=0 → non discriminant, on continue.
2. `hasBonus greenCard` : aucune des deux → on continue.
3. `componentScore n1` : Echo = (16,6 + 16,15)/2 = **16,375** ; Foxtrot = (16,52 + 15,48)/2 =
   **16,0** → **Echo l'emporte**.

**Classement** : 1er Echo (22,25) ; 2e Foxtrot (22,25) — même note affichée, rangs distincts,
motif de départage tracé au journal d'audit (« départage N1 : 16,375 vs 16,0 »).

### 6.7 Tests complémentaires obligatoires (Phase 1, mêmes fixtures)

- `kata_black_card_eliminates` : ajouter un carton noir validé à 6.1 → statut `eliminated`,
  aucun score publié, classement recalculé sans MARTIN.
- `kata_area_exit_cap` : 5 sorties d'espace validées → seules 3 comptent (−15, pas −25).
- `choreo_trimmed_mean_tie_values` : NFJ = [20, 22, 22, 23, 24, 24, 25] → on retire UNE
  occurrence de 25 et UNE de 20 → moyenne (22+22+23+24+24)/5 = 23.
- `choreo_unvalidated_penalty_ignored` : pénalité votée OUI mais non validée président → NFP
  inchangée.
- `profile_roundtrip` : export JSON → import → objet strictement égal (Zod + deep equal).

---

## 7. Formats de fichiers

### 7.1 Profil de règlement JSON

Un fichier = un `RulesProfile` sérialisé (types §2), UTF-8, extension `.kcsl-rules.json`.
Validation Zod stricte à l'import ; `schemaVersion` inférieur → migration ; supérieur → refus
avec message clair. Export : `JSON.stringify(profile, null, 2)`.

Exemple (extrait abrégé du profil kata ; le fichier réel contient toutes les sections §4) :

```json
{
  "schemaVersion": 1,
  "id": "018f3c1a-2b6e-7c4d-9e0f-5a6b7c8d9e0f",
  "name": "Kata 2025-2026",
  "season": "2025-2026",
  "mode": "kata",
  "sourceRegulation": "Livret 5 v.Juin25 + Corpus d'évaluation technique",
  "revision": 1,
  "builtin": true,
  "categories": [{
    "id": "dulon", "label": "Dulon",
    "entity": { "kind": "individual" },
    "timing": [
      { "runId": "run1", "label": "1er passage (technique)", "minSeconds": null,
        "maxSeconds": null, "slotSeconds": null, "opposition": null },
      { "runId": "run2", "label": "2e passage (engagement)", "minSeconds": null,
        "maxSeconds": null, "slotSeconds": null, "opposition": null }
    ]
  }],
  "units": {
    "kind": "fixedCells",
    "cellValuePolicy": { "kind": "equalShare", "totalPoints": 75 },
    "passValuePolicy": "equalSplit",
    "connectionsAllowed": true,
    "cells": [
      { "id": "cell1", "label": "Cellule 1 — Forme 1", "form": "F1", "passCount": 6, "value": null }
    ]
  },
  "components": [
    { "kind": "subtractive", "id": "technical", "label": "Note Technique", "runId": "run1",
      "weight": 75, "per": "cell",
      "deductions": [
        { "id": "form", "label": "Respect de l'action dans sa forme", "value": -1.5, "rank": 1 },
        { "id": "bladePath", "label": "Respect des trajectoires de lame", "value": -1, "rank": 2 },
        { "id": "posture", "label": "Respect de la posture associée à l'action", "value": -0.5, "rank": 3 },
        { "id": "coordination", "label": "Coordination de l'action motrice bras/jambe", "value": -0.5, "rank": 4 },
        { "id": "placement", "label": "Respect du positionnement dans l'espace", "value": -0.25, "rank": 5 }
      ],
      "missedPassScoresZero": true, "floorZeroPerUnit": true,
      "maxOccurrencesPerPassPerCriterion": null }
  ],
  "judging": { "jurySize": { "regional": { "min": 2, "max": 4 }, "national": { "min": 3, "max": 6 } },
    "aggregation": { "regional": "mean", "national": "mean" },
    "trimmedMeanMinJury": 4, "aggregationStage": "perComponent" },
  "combination": { "formula": "weightedSum", "combinedScaleMax": 100,
    "finalScale": { "divideBy": 5 }, "combinedFloorZero": true, "finalFloorZero": true },
  "rounding": { "intermediate": "none", "displayDecimals": 2,
    "displayRounding": "halfUp", "tieEpsilon": 1e-9 }
}
```

### 7.2 Format .fff (import participants, export classement)

Aucune spécification publique FFE n'existe : cette spec est **rétro-documentée** depuis le code
source officiel de BellePoule (`people_management/checkin.cpp` pour l'import,
`application/classification.cpp` pour l'export) et ses fichiers d'exemple, interopérables avec
l'extranet FFE et Engarde.

**Structure générale** — fichier texte, lignes terminées **CRLF**, champs séparés `,`, sections
séparées `;`.

- **Ligne 1 (en-tête)** : `FFF;<ENC>;<TYPE>;…`
  - `<ENC>` : `WIN` = encodage **Windows-1252** (BellePoule lit/écrit ISO-8859-1, sous-ensemble
    compatible — nos écritures WIN utilisent Windows-1252 via `iconv-lite`) ; `UTF8` = UTF-8
    sans BOM (BOM toléré en lecture).
  - Formes rencontrées : `FFF;WIN;CLASSEMENT;FFE` (fichiers extranet et classements) et
    `FFF;WIN;competition;<organisateur>;individuel` (export résultats BellePoule). L'import
    accepte les deux ; notre export écrit `FFF;<ENC>;CLASSEMENT;FFE`.
- **Ligne 2 (métadonnées)** : `JJ/MM/AAAA;arme;sexe;catégorie;nom[;nom]` — souvent
  `07/11/2009;;;;` dans les fichiers extranet. Notre export écrit la date de la compétition et
  laisse les autres champs vides.
- **Lignes suivantes : 1 tireur par ligne**, 3 sections + 1 optionnelle, `;` final :
  1. État-civil : `NOM,Prénom,JJ/MM/AAAA,Sexe,Nation` — sexe `M`/`F` (`H` toléré en lecture,
     corrigé en `M`) ; année sur 2 chiffres acceptée en lecture (fenêtrage : `AA` >
     année-courante-mod-100 → 19AA, sinon 20AA).
  2. Section FIE : `licenceFIE,classementFIE` — vide (`,,`) dans les fichiers FFE.
  3. Fédération : `licence,ligue,club,classement,points` — licence FFE 12 chiffres, ligue
     souvent vide, points avec point décimal.
  4. (export résultats uniquement) : `place,statut` — statut `t` si classé/qualifié (« Q »),
     `p` sinon ; les tireurs au statut commençant par `E` (exclus/éliminés) sont **omis du
     fichier** (comportement BellePoule, conservé).

**Exemples réels** (dépôt BellePoule, `Exemples/`) :

```text
FFF;WIN;CLASSEMENT;FFE
22/11/2009;;;;
CARESMEL,Tristan,15/08/1988,M,FRA;,,;007015323022,,DINAN EA,1178,15.27;
BONNOT,Robin,14/05/1990,M,FRA;,,;007020223022,,DINAN EA,1436,0.92;
```

**Notre import** (Phase 3) : détecte l'encodage sur le token 2 de l'en-tête ; ne lit que les
sections 1 et 3 ; lignes invalides → rapport d'erreurs ligne à ligne, jamais d'abandon silencieux.
**Notre export classement** (Phase 6) : une ligne par participant classé, section 3 avec
`classement` = rang final et `points` = note finale (2 décimales, point décimal — champ réutilisé,
choix documenté : la FFE n'a pas de champ « note /20 » en .fff), section 4 `place,statut`. Les
éliminés sont omis (compatibilité BellePoule), les forfaits/abandons reçoivent `p`. En mode
choré, une ligne par **compétiteur** avec le rang de son équipe (le .fff est individuel par
nature). Deux variantes d'export proposées dans l'UI : WIN et UTF8.

### 7.3 XML FFE `CompetitionIndividuelle` (export)

Schéma rétro-documenté depuis les fichiers officiels échangés avec l'extranet
(`Exemples/FFE/Individuelle.XML`, `Exemples/Classements/*.xml` de BellePoule). Encodage
**ISO-8859-1** (déclaré dans le prologue XML, conservé pour compatibilité extranet).

```xml
<?xml version="1.0" encoding="ISO-8859-1"?>
<!DOCTYPE BaseCompetitionIndividuelle>
<BaseCompetitionIndividuelle xmlns:xsd="http://www.w3.org/2001/XMLSchema"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  Championnat="FFE" ID="" Arme="SL" Sexe="M" Domaine="I" Federation="FFE"
  Categorie="S" TitreLong="Championnat régional Kata — Ligue X" Annee="2025/2026"
  Date="14.03.2026" DateDebut="14.03.2026" DateFin="14.03.2026"
  DateFichierXML="14.03.2026 18:05" Type="I">
  <Tireurs>
    <Tireur ID="1" Nom="DURAND" Prenom="Hugo" DateNaissance="12.04.1998" Sexe="M"
      Nation="FRA" Licence="010130022073" Club="PARIS ASL" Ligue="IDF"
      Classement="1" Points="16.13" Statut="Q"/>
  </Tireurs>
  <Arbitres/>
  <Equipes/>
</BaseCompetitionIndividuelle>
```

Règles d'écriture :
- Dates au format `JJ.MM.AAAA` ; `Annee` au format `AAAA/AAAA`.
- `Arme` : aucun code officiel publié pour le sabre laser → `"SL"` [PARAMÈTRE MODIFIABLE — valeur initiale
  retenu : `SL`, paramètre d'export] (§8 G1). `Sexe` : `M`/`F`/`X` selon la compétition
  (pratique mixte → paramètre, défaut `M` non pertinent : l'UI demande).
- `Classement` = rang final ; `Points` = note finale affichée (2 décimales, point).
- `Statut` : `Q` (classé), `A` (abandon), `F` (forfait), `E` (exclu/éliminé) — codes
  rétro-documentés de BellePoule (§8 G2).
- Mode choré : un `Tireur` par compétiteur, `Classement` = rang de l'équipe (le format est
  individuel ; choix documenté, cohérent avec 7.2).

### 7.4 Export JSON « classement national »

Schéma repris de la recherche classement-national (§a) et finalisé ici — **c'est cette version
qui fait foi**. Objectif : permettre à un futur agrégateur (v2, hors périmètre) de recalculer
quotas et points sans rejouer la compétition. Clés en français `snake_case` : c'est un format
d'échange à destination de l'écosystème fédéral FR (exception assumée à la règle « identifiants
EN », qui vaut pour le code). UTF-8, extension `.classement.json`.

```json
{
  "schema_version": "1.0",
  "generateur": { "logiciel": "Kata-Choregraphie-SL", "version": "1.0.0",
                  "profil_reglement": { "nom": "Kata 2025-2026", "revision": 3 } },
  "competition": {
    "id_extranet_ffe": "",
    "discipline": "sabre-laser",
    "epreuve": "epreuve-technique",
    "mode": "kata",
    "categorie_epreuve": "dulon",
    "niveau": "national",
    "qualificative": true,
    "saison": "2025-2026",
    "date": "2026-03-14",
    "categorie_age": "senior",
    "sexe": "mixte",
    "ligue_organisatrice": { "code": "IDF", "nom": "Île-de-France" },
    "lieu": "Gymnase X, Ville",
    "nb_juges": 3,
    "livret_source": "Livret 5 v.Juin25"
  },
  "effectif_total": 3,
  "resultats": [
    {
      "rang": 1,
      "statut": "classe",
      "entite": "individu",
      "licence_ffe": "010130022073",
      "engage_via_extranet": true,
      "nom": "DURAND", "prenom": "Hugo",
      "date_naissance": "1998-04-12", "sexe": "M", "nationalite": "FRA",
      "club": { "nom": "PARIS ASL", "code": "" }, "ligue": "IDF",
      "categorie_age": "senior", "surclassement": false,
      "note_finale": 16.125,
      "note_finale_affichee": "16,13",
      "notes": {
        "technique_sur_75": 69.125,
        "engagement_sur_25": 16.5,
        "note_sur_100_apres_malus": 85.625,
        "detail_juges": [
          { "slot": 1, "technique": 69.375, "engagement": 16.5 },
          { "slot": 2, "technique": 69.125, "engagement": 17.0 },
          { "slot": 3, "technique": 68.875, "engagement": 16.0 }
        ]
      },
      "penalites": [
        { "type": "carton", "couleur": "rouge", "motif": "Oubli d'un geste imposé",
          "points": -1, "vote": null }
      ],
      "bonifications": [],
      "departage": null
    },
    {
      "rang": null,
      "statut": "forfait",
      "entite": "individu",
      "licence_ffe": "010130027789",
      "engage_via_extranet": true,
      "nom": "BERNARD", "prenom": "Zoé",
      "date_naissance": "1995-01-21", "sexe": "F", "nationalite": "FRA",
      "club": { "nom": "PARIS ASL", "code": "" }, "ligue": "IDF",
      "categorie_age": "senior", "surclassement": false,
      "note_finale": null,
      "note_finale_affichee": null,
      "notes": null,
      "penalites": [],
      "bonifications": [],
      "departage": null
    }
  ],
  "signature": { "dt_referent_asl": "", "date_validation": "2026-03-14T18:30:00+01:00" }
}
```

Spécificités par mode :
- **kata** : `entite: "individu"` ; bloc `notes` comme ci-dessus.
- **choreo** : `entite: "equipe"`, plus `"equipe": { "nom": "Echo", "capitaine_licence": "…",
  "membres": [{ "licence_ffe", "nom", "prenom", "role": "combattant|figurant|assistant" }] }` ;
  bloc `notes` : `{ "nfj": [n…], "nfj_eliminees": [max, min] | null, "moyenne_nfj": n,
  "penalites_totales": n, "bonification": n, "nfp": n, "n1_moyenne": n, "n2_moyenne": n }`.
- `statut` ∈ `classe | forfait | abandon | elimine` (mapping direct de `CompetitorStatus` ;
  les non-classés ont `"rang": null`).
- `departage` : TOUTE entrée dont le rang a été décidé par la cascade porte `departage` ;
  `detail` liste les valeurs comparées dans l'ordre du classement (gagnant d'abord) —
  ex. `{ "critere": "componentScore:n1", "detail": "16,375 vs 16,0" }`.
- Champs d'identité obligatoires (licence, nom, prénom, naissance, sexe, nation, club, ligue) :
  ils rendent l'export convertible en .fff/XML. `effectif_total` et `niveau` obligatoires
  (nécessaires aux formules de quotas/points fédérales).

### 7.5 CSV d'import participants

- Encodage : UTF-8 (BOM toléré) ; repli automatique Windows-1252 si la séquence UTF-8 est
  invalide. Séparateur `;` ou `,` (auto-détecté sur la ligne d'en-tête). Ligne d'en-tête
  **obligatoire**, noms de colonnes exacts (insensibles à la casse).
- Colonnes communes : `nom` (requis), `prenom` (requis), `date_naissance` (JJ/MM/AAAA),
  `sexe` (M/F), `nation` (défaut FRA), `licence`, `ligue`, `club`.
- Mode choré, colonnes supplémentaires : `equipe` (nom d'équipe, requis), `role`
  (`combattant` par défaut | `figurant` | `assistant`), `capitaine` (`O`/`N`, un seul `O` par
  équipe — contrôlé à l'import).
- Équipe non conforme à la catégorie de la compétition (effectifs hors bornes, rôles en
  surnombre…) → lignes rejetées, listées dans le rapport d'import, non bloquant.
- Rapport d'import : liste des lignes rejetées avec motif ; aucun rejet silencieux ; doublons
  de licence signalés (non bloquants).

Exemple :

```csv
nom;prenom;date_naissance;sexe;nation;licence;ligue;club;equipe;role;capitaine
DURAND;Hugo;12/04/1998;M;FRA;010130022073;IDF;PARIS ASL;Echo;combattant;O
MARTIN;Léa;03/09/2001;F;FRA;010130025512;IDF;PARIS ASL;Echo;combattant;N
```

---

## 8. Registre des paramètres modifiables

Ces 27 valeurs sont des paramètres métier, avec leur valeur initiale et leur propriétaire.
Elles ne sont soumises à aucune validation préalable de la FFE : l'organisateur ou la FFE les
configure lors de la création/duplication du règlement, de la compétition ou de l'export.
Toute valeur représentable par le schéma v1 est éditable dans son domaine, sérialisée,
réimportable et consommée par le calcul — jamais codée en dur. K10 est sérialisé, mais un
mapping incompatible avec les feuilles v1 est refusé explicitement (SI-013) ; C10/C14 et G1/G2
relèvent respectivement de la compétition et de l'export. Chaque sauvegarde incrémente la
révision. Les chemins portés par un profil remplissent `RulesProfile.configurable` (§2.1).

| # | Sujet | Défaut retenu | Champ du profil |
|---|---|---|---|
| K1 | Valeur en points de chaque cellule kata (fixée par la CNSL, non publiée) | Parts égales de 75 → 12,5/cellule | `units.cellValuePolicy` (`equalShare 75` → `explicit` + `CellDef.value`) |
| K2 | Nombre de passes des 6 cellules 2025-2026 (contenu non vérifié publiquement) | 6 passes par cellule | `units.cells[].passCount` |
| K3 | Valeur d'une passe (« passe oubliée = 0 » sans barème par passe publié) | Répartition égale : cellule / nb passes | `units.passValuePolicy` |
| K4 | Normalisation de l'engagement /25 (Livret 5 : 3 critères /25 globaux ; Corpus : grilles par cellule + connexion) | Proportionnelle : brut / max × 25, connexions évaluées incluses au max | `components[engagement].normalization` |
| K5 | Répétition d'un même retrait sur une même passe | Illimitée (le plancher 0 borne) | `components[technical].maxOccurrencesPerPassPerCriterion` |
| K6 | Durées min/max des passages kata 2025-2026 (« définies à chaque saison », non publiées) | `null` → chrono sans proposition automatique de pénalité | `categories[dulon].timing[].min/maxSeconds` |
| K7 | Plancher 0 sur la note /100 et la note /20 kata (livret silencieux) | Plancher 0 aux deux étages | `combination.combinedFloorZero`, `finalFloorZero` |
| K8 | Plafond du malus « oubli de salut » | Illimité (de fait ≤ 2 par passage) | `fixedPenalties[missedSalute].maxOccurrences` |
| K9 | Départage kata (absent du Livret 5) | Cascade proposée §4.8 : pénalités → technique → engagement → jury | `tieBreak` |
| K10 | Part exacte des passages dans chaque note (« dépend majoritairement du 1er/2e passage ») | Technique = 100 % run 1 ; Engagement = 100 % run 2 ; la forme v1 des feuilles ne représente pas le mapping inverse, qui est donc refusé explicitement (SI-013) | `components[].runId` (mapping FFE sérialisé ; extension du contrat de feuille requise pour une autre répartition) |
| C1 | Valeurs numériques des échelons N1 Faible/Correct/Bon (non chiffrées au Livret 4) | Pas uniforme de 1 pt calé sur le max : /3 → 1/2/3 ; /4 → 2/3/4 | `components[n1].criteria[].input.levels` |
| C2 | Phrase déclarée non réalisée | Notée 0, comptée dans la moyenne | `units.missedUnitPolicy` |
| C3 | Arrondi du « pourcent d'opposition manquant » | Pourcent entamé : `ceil` | `formulaPenalties[missingOpposition].unit` |
| C4 | Lecture « 1 toutes les 10 secondes » / « 1 au dépassement puis 1 par tranche » | Tranches entamées : `ceil(s/10)` (formule unique, cohérente avec les deux livrets) | `formulaPenalties[overDuration].unit` |
| C5 | Durée inférieure au minimum (duel < 2 min…) | Même formule que le dépassement | `formulaPenalties[underDuration]` |
| C6 | Temps de passage total « Mouvement d'ensemble » (10' duel / 13' bataille, rien pour l'ensemble) | 780 s (13 min) | `categories[ensemble].timing[].slotSeconds` |
| C7 | Contrainte d'opposition « Mouvement d'ensemble » | Aucune (`opposition: null`) | `categories[ensemble].timing[].opposition` |
| C8 | Agrégation de N1/N2 pour le départage (troncature ou pas ?) | Moyenne simple sur tous les juges | `tieBreak[].aggregation` |
| C9 | Définition de « la majorité des juges l'emporte » | Majorité STRICTE : adopté ssi Pour > floor(N/2), N = tous les slots juges LIÉS de la compétition (présents ou non), + le président si `vote.presidentVotes` ; abstentions et non-votants comptent contre ; égalité = rejet | `vote.majority` |
| C10 | Le président du jury note-t-il et vote-t-il ? | Non aux deux (Livret 4 §4.4.3 « la majorité des juges l'emporte ») : il orchestre et valide. Noter : `presidentScores` = paramètre de COMPÉTITION (défaut `false` — PROTOCOL.md) ; voter : `vote.presidentVotes` = paramètre de PROFIL (défaut `false`) | `vote.presidentVotes` (+ paramètre de compétition `presidentScores`) |
| C11 | Vote pour « réclamation invalidée » et malus DT « hors sujet » | Soumis à la majorité des juges puis à la validation président ; aucune exemption par défaut (SI-006) | `vote.exemptCardIds` (`[]`) |
| C12 | Moyenne tronquée avec petit jury (garde-fou) | Si N < 4 : repli moyenne simple + avertissement | `judging.trimmedMeanMinJury` |
| C13 | Plancher de la NFP (peut-elle être négative ?) | Plancher 0 | `combination.finalFloorZero` |
| C14 | Qui classe chaque phrase simple/complexe/avancée (non précisé) | La table saisit depuis le projet chorégraphique ; le président peut corriger (tracé) | donnée de compétition (pas du profil) |
| C15 | Plafond de la bonification carton vert (le Livret 4 §4.4.3 emploie le singulier « une bonification » sans chiffrer de plafond) | 1 par performance (inféré du singulier) | `bonuses[greenCard].maxOccurrences` |
| G1 | Code `Arme` XML FFE pour le sabre laser | `"SL"` | paramètre d'export XML |
| G2 | Codes `Statut` .fff/XML (spec FFE non publiée) | Rétro-documentés BellePoule : `Q/A/F/E`, `t/p`, éliminés omis du .fff | mapping d'export (constantes `shared`) |

Divers observés, sans impact sur les défauts : le Corpus intervertit les descripteurs des blocs
« Fluidité » et « Interprétation » (§4.4) ; la pénalité kata « sabre qui cogne au sol » est
suspendue pour 2025-2026 (cataloguée `enabled: false`, §4.6).
