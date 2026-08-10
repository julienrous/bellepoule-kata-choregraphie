# PROTOCOL.md — Kata-Choregraphie-SL

Ce document est **l'autorité sur toute communication réseau et sur le modèle d'état** du
produit. Il complète `agent.md` (maître) et s'articule avec `SPEC-RULES.md` (autorité sur
les règles métier : le type `RulesProfile`, les barèmes, le pipeline de calcul) et
`DESIGN.md` (autorité UI). En cas de conflit : `agent.md` > ce document.

Conventions de ce document :
- Document en français ; identifiants, types et snippets de code en anglais
  (terminologie FR→EN imposée par `SPEC-RULES.md` §1, glossaire FR→EN).
- Tout ce qui est écrit ici est **normatif**. Les listes de messages, de codes d'erreur
  et d'endpoints sont **fermées** : rien ne s'y ajoute sans modifier ce document.
- Les scénarios PS-1 à PS-8 (§9) sont les **tests de contrat** de la Phase 2 : ils se
  rejouent tels quels par des clients Node simulés (TESTPLAN.md, gate G2).
- Toute valeur de saison non publiée est marquée
  `[PARAMÈTRE MODIFIABLE — valeur initiale : …]` et appartient au créateur du règlement.

---

## 1. Vue d'ensemble

### 1.1 Les 3 règles d'or (reprises d'agent.md §4.4 — non négociables)

1. **Le serveur est l'unique autorité.** Les clients envoient des **commandes**
   (intentions), jamais des états. Le serveur valide, applique, persiste, puis diffuse.
   Toute commande invalide pour l'état courant reçoit un `ERROR` explicite — jamais
   d'application partielle.
2. **Diffusion de l'état complet** (`CompetitionState`) à chaque changement, avec
   `revision` incrémentée de exactement 1. Interdits : diffs, patches, CRDT, optimistic
   UI. Un client fait `render(state)`, point. L'état pèse quelques dizaines de Ko au
   maximum : sur un LAN, c'est négligeable.
3. **Reconnexion = HELLO → snapshot complet** (dans `WELCOME`). Jamais de merge côté
   client. Le `WELCOME` **réinitialise inconditionnellement** la `revision` de référence
   du client (voir §5.5 — indispensable après une reprise sur crash serveur).

### 1.2 Cycle de vie d'une connexion (diagramme de séquence)

```
Tablette (juge/président/public)              Serveur (PC table, port 8420)
        |                                             |
        |-- HTTP GET /j (scan QR) ------------------->|  200, app frontend
        |-- ouverture WebSocket ws://<IP>:8420/ws --->|  upgrade (vérif Origin/Host, §8)
        |-- HELLO {role, token? | accessCode?,        |
        |          protocolVersion: 1} -------------->|  authentifie (§2)
        |<-- WELCOME {token, role, slotId, revision,  |
        |            state, serverTimeMs} ------------|  snapshot complet
        |-- CMD (rejeu outbox, ordre FIFO, §5.2) ---->|  dédup par cmdId (§5.1)
        |<-- ACK {cmdId, revision} -------------------|  (ou ERROR {cmdId, code})
        |<-- STATE {revision, state} -----------------|  broadcast à TOUS les clients
        |                                             |
        |<-- PING {serverTimeMs}  (toutes les 5 s) ---|  heartbeat applicatif (§5.3)
        |-- PONG ------------------------------------>|
        |                                             |
        |   ~~~ coupure wifi / écran verrouillé ~~~   |  serveur : slot marqué
        |                                             |  déconnecté après 12 s sans PONG
        |   reconnexion : backoff expo + jitter,      |
        |   déclenchée aussi sur visibilitychange /   |
        |   pageshow / online (§5.4)                  |
        |-- nouvelle WS + HELLO {token} ------------->|  reprise du même slot
        |<-- WELCOME {…, state} ----------------------|  puis rejeu outbox → cycle
```

### 1.3 Pipeline canonique de traitement d'une commande (ordre STRICT)

Chaque `CMD` reçu suit exactement cette séquence — c'est le cœur de la fiabilité :

1. **Parse Zod** du message (`ClientMessageSchema`). Échec → `ERROR MALFORMED_MESSAGE`.
2. **Authentification** : connexion ayant passé un HELLO valide, sinon
   `ERROR NOT_AUTHENTICATED`. **Autorisation** : rôle émetteur autorisé pour ce `kind`
   (matrice §4.7), sinon `ERROR ROLE_FORBIDDEN`.
3. **Déduplication** : si `cmdId` déjà connu (§5.1) → renvoyer `ACK {cmdId, revision:
   <revision courante>}` et **s'arrêter** (aucune ré-application).
4. **Préconditions d'état** (détaillées par commande, §4.3–4.5). Échec → `ERROR` avec le
   code indiqué. Une commande refusée n'est **ni journalisée ni dédupliquée** (le client
   la retire de son outbox, §5.2).
5. **Application** en mémoire (réducteur pur, `revision + 1`).
6. **Journal** : append d'une ligne JSONL `{atMs, revision, role, slotId, cmdId, cmd}`
   dans `events-<id>.jsonl` + `fsync`. Échec I/O → rollback mémoire,
   `ERROR PERSIST_FAILED`.
7. **Snapshot** : écriture atomique de `competition-<id>.json` (tmp + fsync + rename,
   agent.md §4.3).
8. **`ACK {cmdId, revision}`** au client émetteur.
9. **`STATE {revision, state}`** broadcast à **tous** les clients connectés (émetteur
   inclus).

Événements non commandés qui incrémentent aussi `revision` et déclenchent un broadcast
`STATE` (mais **ne sont pas journalisés** — ils sont transitoires et reconstruits à vide
après un crash) : changement de présence d'un slot (connexion/déconnexion, §5.3),
clôture automatique d'un vote (§6.1).

### 1.4 Horloge et chronos autoritaires

- Le temps de référence est **l'horloge du serveur**, en millisecondes epoch
  (`serverTimeMs`). `WELCOME` et chaque `PING` la transportent ; le client calcule
  `clockOffset = serverTimeMs - Date.now()` (latence LAN < 10 ms, ignorée).
- Les chronos (`TimerState`, §3.2) sont **pilotés par commandes et stockés dans l'état**
  sous forme `{status, startedAtServerMs, accumulatedMs}`. Le serveur **n'émet pas** de
  tick : l'affichage `mm:ss` est calculé côté client à la volée :
  `elapsedMs = accumulatedMs + (status === 'running' ? serverNow() - startedAtServerMs : 0)`.
  Ainsi un chrono qui tourne ne génère **aucun** trafic ni aucune montée de `revision`.
- Les alertes min/max de durée (kata) et les fenêtres de durée (choré) sont calculées
  côté client à partir du profil de règlement + `TimerState` (valeurs : SPEC-RULES.md).

---

## 2. Rôles et appairage

### 2.1 Rôles et slots

| Rôle (`role`) | Surface | Slot | Authentification |
|---|---|---|---|
| `table` | Fenêtre Electron (`/table`) | aucun (singleton de fait) | **loopback uniquement** : un HELLO `role:'table'` venant d'une adresse non-loopback → `ERROR ROLE_FORBIDDEN`. Plusieurs connexions table simultanées sont permises (multi-fenêtres). |
| `judge` | Tablette (`/judge`, alias `/j`) | `judge-1` … `judge-N` (N = `info.judgesCount`) | token de slot OU code d'accès (§2.2) |
| `president` | Tablette (`/president`) | `president` (unique) | token de slot OU code d'accès |
| `public` | Projecteur (`/public`) | aucun | libre (lecture seule ; aucune commande autorisée) |

- `SlotId = 'judge-1' | … | 'judge-N' | 'president'`. Les slots `judge-*` existent dès
  que la compétition est créée (leur nombre suit `info.judgesCount`).
- Un client `judge`/`president` fraîchement authentifié par code d'accès n'a **pas de
  slot** (`slotId: null` dans `WELCOME`) : il voit l'écran de choix de slot et envoie
  `CLAIM_SLOT` (§4.4 J1).
- Les feuilles de notation (`scoresheets`) sont **rattachées au `slotId`, pas au token ni
  à l'appareil** : changer de tablette sur le même slot retrouve les saisies en cours.

### 2.2 Code d'accès

- **Format** : 6 caractères, alphabet sans ambiguïté `ABCDEFGHJKMNPQRSTUVWXYZ23456789`
  (pas de I, L, O, 0, 1), généré par 6 tirages `crypto.randomInt(alphabet.length)`.
  Exemple : `K7WM4P`.
- **Génération** : au premier démarrage du serveur ; **persisté dans un fichier serveur
  GLOBAL** `server-session.json` (écriture atomique), **indépendant des compétitions** →
  il survit aux redémarrages ET aux changements de compétition (un QR imprimé reste
  valable toute la journée). Seul `REGENERATE_ACCESS_CODE` (T30) le change.
- **Durée de vie** : illimitée tant qu'il n'est pas régénéré. La table peut le régénérer
  (`REGENERATE_ACCESS_CODE`, §4.3 T30) : l'ancien code est invalidé immédiatement ; les
  **tokens déjà émis restent valides** (le code ne sert qu'au premier appairage).
- **Saisie manuelle** (secours si le scan QR échoue) : l'utilisateur tape l'URL affichée
  en toutes lettres sous le QR (`http://<IP>:8420/j`), la page demande alors le code à
  6 caractères (champ unique, majuscules forcées, sans distinction I/1 grâce à
  l'alphabet). Le code saisi part dans `HELLO.accessCode`.
- Le code n'est **jamais** dans `CompetitionState` (qui est diffusé à tous, écran public
  compris). Il est délivré : dans `WELCOME.accessCode` (rôle `table` uniquement) et par
  `GET /api/qr` (loopback uniquement, §7).

### 2.3 QR code

- Contenu : `http://<IP-LAN>:8420/j?code=<accessCode>` — le scan par l'appareil photo
  natif (iOS/Android) ouvre la page juge **et** pré-remplit le code (zéro saisie).
  Pas de mDNS (non fiable sur Android — IP littérale imposée) : IP en dur, régénérée à
  chaque démarrage si l'IP DHCP a changé.
- Généré par le serveur (lib `qrcode`) et servi par `GET /api/qr` (§7). L'écran table
  l'affiche en permanence avec l'URL en clair et le code d'accès en gros.
- La page `/president` est atteignable par le lien « Je suis le président du jury »
  depuis `/j` (même code d'accès).

### 2.4 Tokens de slot et reprise transparente

- **Token** : chaîne hexadécimale de 32 caractères (128 bits, `crypto.randomBytes(16)`),
  émise par le serveur dans `WELCOME` à chaque authentification réussie **sans token**
  (par code d'accès). Le client la stocke en `localStorage` clé `kcsl:token`.
- Le serveur maintient le **code d'accès** dans `server-session.json` (global, §2.2) et
  les **liaisons de slot** dans `session-<competitionId>.json` (jamais diffusés) :
  ```ts
  interface ServerSessionFile {         // server-session.json — GLOBAL (§2.2)
    schemaVersion: 1;
    accessCode: string;                 // changé uniquement par T30
  }
  interface SessionFile {               // session-<competitionId>.json
    schemaVersion: 1;
    competitionId: string;
    previousCompetitionId: string | null; // pour EXIT_DEMO (§4.3 T32)
    bindings: Array<{
      slotId: SlotId;
      token: string;                    // seul endroit où un token est persisté
      displayName: string | null;       // nom affiché du juge (saisi au claim)
      boundAtMs: number;
    }>;
  }
  ```
  `CREATE_COMPETITION` / `LOAD_COMPETITION` / `START_DEMO` / `EXIT_DEMO` **recopient les
  liaisons juges actives** dans la session de la compétition qui devient courante : les
  juges gardent slots et tokens, y compris en mode démo.
- **Reconnexion transparente** : `HELLO {token}` → le serveur retrouve la liaison →
  `WELCOME {slotId: 'judge-3', …}` sans code d'accès ni re-claim. Token inconnu →
  `ERROR INVALID_TOKEN` (connexion laissée ouverte : l'UI bascule sur l'écran code
  d'accès et le client peut ré-émettre un HELLO).

### 2.5 Reprise de slot après changement de tablette

Tablette morte (batterie, casse) → le juge prend une tablette neuve :
1. Scan du QR → `HELLO {role:'judge', accessCode}` → `WELCOME {token: <nouveau>, slotId: null}`.
2. L'écran de slots montre `judge-3` « occupé — hors ligne depuis 2 min » (présence §5.3).
3. `CLAIM_SLOT {slotId:'judge-3'}` → `ERROR SLOT_TAKEN` (une liaison existe).
4. L'UI propose « Reprendre ce slot ? » → `CLAIM_SLOT {slotId:'judge-3', force:true}` →
   le serveur **remplace la liaison** (l'ancien token est invalidé ; si l'ancienne
   connexion est encore ouverte, elle reçoit `ERROR SLOT_REVOKED` puis est fermée) →
   `ACK` + `STATE`. Les brouillons du slot sont intacts (§2.1).
5. L'ancienne tablette, si elle revient : `HELLO {token: <ancien>}` →
   `ERROR INVALID_TOKEN` → écran code d'accès (elle ne peut plus écraser personne).

La table peut aussi libérer un slot bloqué : `FREE_SLOT` (§4.3 T29). Déroulé complet :
scénario PS-4 (§9).

---

## 3. Modèle d'état

### 3.1 Conventions

- **Ids** : `crypto.randomUUID()` pour les entités créées à l'exécution (compétiteurs,
  équipes, retraits, propositions, votes, corrections). Les ids issus du **profil de
  règlement** (`cellId`, `criterionId`, `penaltyId`, `reasonCode`) sont des slugs stables
  définis par SPEC-RULES.md. Les ids de passage sont **déterministes** :
  `p-<run>-<entityId>` (ex. `p-run1-3f2a…`) — ainsi ré-ordonner un ordre de passage ne
  détruit pas les références.
- **Temps** : millisecondes epoch serveur (`…AtMs`), durées en millisecondes (`…Ms`).
- **`entityId`** : id du `Competitor` (kata) ou de la `Team` (choré) — l'entité notée.
- **L'état stocke des FAITS, jamais des notes calculées.** Les notes (note technique,
  NFJ, NFP, classement, départages) sont recalculées à la demande par le moteur pur de
  `packages/shared` (SPEC-RULES.md) à partir de `CompetitionState`. Aucun champ « score
  agrégé » n'existe dans l'état : c'est ce qui rend les corrections et les validations
  de cartons rétroactives triviales et sans bug de cache.
- L'état complet est diffusé **identique à tous les rôles** (règle d'or n° 2 — pas de
  filtrage par rôle, donc pas de bugs de filtrage). Conséquence assumée et documentée
  en §8 : les brouillons d'un juge transitent vers les autres clients ; **l'UI seule**
  s'interdit de les afficher (DESIGN.md). Les tokens et le code d'accès, eux, ne sont
  **jamais** dans l'état (§2.2, §2.4).

**Adaptateur `CompetitionState` → moteur (normatif).** Le moteur pur de
`packages/shared` (SPEC-RULES.md §2.8) consomme des types de saisie (`KataJudgeSheet`,
`ChoreoJudgeSheet`, `PenaltyEvent`…) qui ne sont PAS le modèle d'état : un adaptateur
(même package, `packages/shared/src/rules/adapter.ts`) fait la conversion, selon ces
règles :
- `judgeSlotId` → `judgeSlot` numérique : `'judge-2'` → `2`.
- `Scoresheet.deductions` (liste plate) + `missedPasses` → structure imbriquée par
  cellule/passe de `KataJudgeSheet.run1` (`cells[].passes[].deductions`).
- Les indices réseau sont **0-based**, ceux du moteur **1-based** : l'adaptateur ajoute
  exactement `1` à chaque `Deduction.passIndex`, `missedPasses[].passIndex`,
  `phraseScores[].phraseIndex`, `missedPhrases[]` et `ChoreoPhrase.index` lorsqu'il produit
  les passes, scores/phrases manquées et `DeclaredPhrase.phraseIndex` du moteur. La conversion
  inverse retire exactement `1` si une donnée moteur doit être réémise sur le protocole.
- Connexions : état `{ cellId, value: number | 'not-evaluated' }` → moteur
  `{ afterCellId: cellId, value: number | null }` (`'not-evaluated'` → `null`). L'adaptateur
  valide l'ancre contre le `cellOrder` du compétiteur : toute cellule sauf la dernière dans
  cet ordre peut être une ancre ; le moteur n'infère jamais cette position depuis l'ordre
  canonique du profil.
- `Vote` (bulletins `for`/`against`/`abstain`) → `PenaltyEvent.vote { yes, no }` :
  `yes = count(for)` ; `no = |electorate| − count(for)` (abstentions ET non-votants
  comptés dans `no`) ; `PenaltyEvent.eligibleVoterCount = |Vote.electorate|` conserve
  explicitement le snapshot de l'électorat.
- `EntityStatus 'active'` → `CompetitorStatus 'ranked'` (les autres statuts se
  correspondent un à un).
- Ids de rôles d'équipe : **unifiés** sur ceux du profil — `'extra' | 'stageAssistant'`
  (`TeamMemberRole`, §3.2).
- `PenaltyEvent.validatedByPresident ≡ PenaltyEntry.status === 'validated'` (§6.2).
- Résolution de `defId` : une `PenaltyEntry kind:'card'` conserve son `reasonCode` de
  **CardDef** (par exemple `overDurationCard`) comme `PenaltyEvent.defId`, même si l'effet de
  cette carte référence une `FormulaPenaltyDef`; le moteur déréférence alors la formule mais
  applique la règle de vote de la famille `cards`. Une entrée `kind:'fixed-penalty'` utilise
  son `penaltyId`. Le protocole v1 ne crée aucune occurrence directe de
  `FormulaPenaltyDef` ; cette voie reste une API générique du moteur pour un futur modèle
  d'état explicite.
- Montant d'une pénalité-formule : `count` (snapshoté à la proposition) ×
  `pointsPerUnit` du profil — la mesure chrono (`measure`) n'est qu'informative après
  validation.
- `PenaltyEvent.customLabel`, `customColor` et `customValue` sont lus respectivement de
  `PenaltyEntry.customLabel`, `.card` et `.customValue` pour une entrée personnalisée (P2,
  §4.5) : jaune/rouge = points finaux négatifs, noir = élimination et `customValue: null`.
  Pour toute entrée catalogue, les trois champs moteur valent `null` (la couleur peut aussi être
  absente dans le contrat moteur compatible v1) : le catalogue actif reste autoritaire.

### 3.2 Le type `CompetitionState` (normatif, complet)

```ts
// packages/shared/src/protocol/state.ts
// Every field is server-owned. Clients NEVER mutate this shape locally.

import type { RulesProfile } from '../rules/types'; // defined by SPEC-RULES.md

export type Mode = 'kata' | 'choreo';
export type RunId = 'run1' | 'run2';
// Normative mapping (choreo): passage.run === 'run1' corresponds to the profile
// runId 'performance' (timings and components) — SPEC-RULES.md §2.2. The state
// NEVER uses a 'performance' RunId.
export type SlotId = string;              // 'judge-1'…'judge-N' | 'president'
export type Role = 'table' | 'judge' | 'president' | 'public';

/** Competitor / team lifecycle status shown in rankings. */
export type EntityStatus =
  | 'active'      // competes normally
  | 'eliminated'  // black card (Livret 5 VI.f / Livret 4) — ranked as "Éliminé"
  | 'forfeit'     // did not show up (forfait)
  | 'withdrawn';  // abandoned mid-competition (abandon)

export interface Competitor {
  id: string;                 // uuid
  lastName: string;           // UPPERCASE convention at import (.fff)
  firstName: string;
  license: string | null;     // FFE license (12 digits) — nullable: manual entry allowed
  club: string | null;
  ligue: string | null;
  birthDate: string | null;   // ISO 'YYYY-MM-DD'
  sex: 'M' | 'F' | null;
  nation: string | null;      // IOC trigram, default 'FRA'
  status: EntityStatus;
}

export type TeamMemberRole =        // ids UNIFIED with the profile's UnscoredRoleDef ids
  | 'competitor'        // combattant : chronométré en opposition, récompensé
  | 'extra'             // figurant : no combat, "Force powers" only (Livret 4 §statuts)
  | 'stageAssistant';   // assistant plateau : décor uniquement, 2 max/club

export interface TeamMember {
  id: string;                 // uuid
  lastName: string;
  firstName: string;
  license: string | null;
  role: TeamMemberRole;
  isCaptain: boolean;         // exactly one captain among 'competitor' members
}

export interface Team {
  id: string;                 // uuid
  name: string;               // team display name
  club: string | null;        // one team = one club (Livret 4)
  members: TeamMember[];
  status: EntityStatus;
}

/** Choreo project (projet chorégraphique, Livret 4 — deposited before the event). */
export interface ChoreoPhrase {
  index: number;              // 0-based, defines the live N1 order
  label: string | null;       // free label shown to judges ("Phrase 3 — duel escalier")
  classification: 'simple' | 'complex' | 'advanced'; // weight 0.8/0.9/1.0 from profile
}

export interface ChoreoProject {
  title: string | null;
  phrases: ChoreoPhrase[];               // the N1 scoring units
  announcedPerformanceMs: number | null; // declared duration (project document)
  announcedOppositionMs: number | null;
  notes: string | null;
}

/** One scheduled appearance of one entity in one run. */
export interface Passage {
  id: string;                 // DETERMINISTIC: `p-${run}-${entityId}`
  run: RunId;                 // choreo: always 'run1' (= profile runId 'performance')
  entityId: string;           // competitorId (kata) | teamId (choreo)
  order: number;              // 0-based position in the running order
  status: 'pending' | 'running' | 'paused' | 'done';
  startedAtMs: number | null; // first START_PASSAGE
  endedAtMs: number | null;   // END_PASSAGE
  /** Official measured times. Auto-snapshotted from timers at END_PASSAGE,
   *  overridable by SET_RECORDED_TIMES (manual chronometer entry). */
  recordedTimes: {
    durationMs: number | null;      // kata passage duration ('passage' timer)
    performanceMs: number | null;   // choreo, between the two dings
    oppositionMs: number | null;    // choreo, cumulated opposition time
  };
  /** Server-computed SUGGESTION from profile formulas (overrun, missing opposition %).
   *  NEVER auto-applied: a human proposes it as card/penalty (agent.md decision 8). */
  timePenaltySuggestion: Array<{
    reasonCode: string;             // profile card catalog id, e.g. 'overDurationCard',
                                    // 'missingOppositionCard' (SPEC-RULES.md §5.6)
    card: 'red' | null;             // suggested card color, if card-shaped
    count: number;                  // e.g. number of started 10 s slices
    detail: string;                 // human-readable French explanation
  }>;
}

export interface RunState {
  status: 'pending' | 'running' | 'paused' | 'done';
}

export type TimerId = 'passage' | 'performance' | 'opposition';

export interface TimerState {
  status: 'idle' | 'running' | 'paused';
  startedAtServerMs: number | null; // set while running
  accumulatedMs: number;            // frozen time; display rule: §1.4
  lastStoppedAtServerMs: number | null; // 'opposition' only: grace-window anchor
                                        // (T20–T23; graceSeconds from the profile)
}

/** One deduction tap (kata run 1, subtractive scoring). */
export interface Deduction {
  id: string;                 // uuid
  cellId: string;             // from profile (6 cells, Livret 5)
  passIndex: number;          // 0-based pass inside the cell
  criterionId: string;        // deduction criterion (profile, Corpus)
  value: number;              // SNAPSHOT of the SIGNED profile value at entry time —
                              // stored NEGATIVE (e.g. -1.5, SPEC-RULES.md §2).
                              // Editing the profile later NEVER rewrites past entries.
  atMs: number;               // server receive time — defines UNDO order
}

/** Per judge × per passage scoring sheet. Created lazily on first entry. */
export interface Scoresheet {
  judgeSlotId: SlotId;        // OWNER is the slot, not the device (§2.1)
  passageId: string;
  status: 'draft' | 'validated';   // 'validated' is definitive for the judge;
                                   // afterwards only table CORRECT_SCORE may touch it
  validatedAtMs: number | null;
  // ---- kata run 1 (subtractive) ----
  deductions: Deduction[];
  missedPasses: Array<{ cellId: string; passIndex: number }>; // pass = 0 point (Corpus)
  // ---- kata run 2 (additive engagement) ----
  engagement: Array<{ cellId: string; criterionId: string; value: number }>;
  connections: Array<{ cellId: string; value: number | 'not-evaluated' }>; // 2|1|0|-1
  // ---- choreo N1 (per-phrase grids: actions /3, movements /3, gesture /4) ----
  phraseScores: Array<{ phraseIndex: number; criterionId: string; value: number }>;
  missedPhrases: number[];    // phrase declared but not performed → scores 0
                              // (missedUnitPolicy); counted as filled for J11 (J12/J13)
  // ---- choreo N2 (artistic, 5 criteria /2, step 0.25) ----
  artistic: Array<{ criterionId: string; value: number }>;
}

/** Card or fixed penalty, with its validation lifecycle.
 *  Locked flow (agent.md decision 4): table proposes → jury vote IF the profile enables
 *  the event family AND the targeted definition requires it (minus explicit card
 *  exemptions) → the president validates EVERYTHING (P1). A president's custom card
 *  follows the effective `cards` family rule. */
export interface PenaltyEntry {
  id: string;                 // uuid
  kind: 'card' | 'fixed-penalty';
  card: 'yellow' | 'red' | 'black' | 'green' | null; // null for fixed penalties
  penaltyId: string | null;   // profile id for fixed penalties (e.g. 'missedSalute')
  entityId: string;
  passageId: string | null;   // null = attached to the whole competition (a posteriori)
  reasonCode: string | null;  // profile catalog reason ('lateCall', …)
  customLabel: string | null; // president free-text label (ADD_CUSTOM_CARD); null otherwise
  customValue: number | null; // NEGATIVE value entered for custom cards (P2); null otherwise
  count: number;              // e.g. 3 slices of 10 s overrun, 2 missed salutes
  status: 'proposed' | 'awaiting-president' | 'validated' | 'rejected';
                              // 'awaiting-president' = vote accepted, P1 pending (§6.2)
  origin: 'table' | 'president' | 'vote';
  proposedAtMs: number;
  resolvedAtMs: number | null;
  note: string | null;        // free comment from proposer
}

/** Majority vote (effective profile vote rule) — full state machine in §6. */
export type VoteSubject =
  | { kind: 'greenCard'; passageId: string }         // +0.5 bonus (Livret 4)
  | { kind: 'penalty'; proposalId: string };           // votes on a 'proposed' PenaltyEntry

export interface Vote {
  id: string;                 // uuid
  subject: VoteSubject;
  openedBy: 'table' | 'president';
  openedAtMs: number;
  /** Electorate FROZEN at opening: ALL bound judge slots, connected or not
   *  (+ president if profile param vote.presidentVotes, default false) — §6.1. */
  electorate: SlotId[];
  ballots: Partial<Record<SlotId, 'for' | 'against' | 'abstain'>>;
  status: 'open' | 'closed';
  closedReason: 'president' | 'all-voted' | 'cancelled' | null;
  result: 'accepted' | 'rejected' | null;  // null while open or if cancelled
  closedAtMs: number | null;
}

/** Post-validation correction by the table — mirrored in the audit journal. */
export interface CorrectionRecord {
  id: string;                 // uuid
  atMs: number;
  judgeSlotId: SlotId;        // whose sheet was corrected
  passageId: string;
  patch: ScorePatch;          // §4.3 T28
  reason: string;             // MANDATORY non-empty French reason
}

/** Presence of a slot, shown permanently on the table screen. */
export interface SlotState {
  slotId: SlotId;
  claimed: boolean;           // a binding exists in the session file
  displayName: string | null; // judge name given at CLAIM_SLOT
  connected: boolean;         // live WS with fresh PONGs (§5.3)
  lastSeenMs: number | null;  // last PONG / message received
}

export interface CompetitionState {
  schemaVersion: 1;           // bump on breaking change; Zod-validated at load
  revision: number;           // monotonic per server run; +1 per broadcast (§1.3)
  competitionId: string;      // uuid — also names the files on disk

  info: {
    name: string;
    mode: Mode;               // locked at creation (decision 1: one engine, two modes)
    category: string;         // ONE category per competition (decision 3)
    date: string;             // ISO 'YYYY-MM-DD'
    level: 'regional' | 'national'; // jury bounds + aggregation depend on it (SPEC-RULES §2.5)
    judgesCount: number;      // competition parameter, NOT profile (decision 3)
    presidentScores: boolean; // competition parameter, default false (§4.4)
                              // [PARAMÈTRE MODIFIABLE — valeur initiale : false]
    status: 'setup' | 'running' | 'finished';
    demo: boolean;            // demo/training competition (START_DEMO)
    /** Optional FFE export metadata — edited via UPDATE_COMPETITION (T3), pre-filled
     *  in the export dialog and persisted with the competition. */
    exportMeta?: {
      qualificative?: boolean; lieu?: string; ligueOrganisatrice?: string;
      idExtranetFfe?: string; dtReferentAsl?: string; sexe?: 'mixte' | 'H' | 'F';
      titreLong?: string;
    };
  };

  /** SNAPSHOT of the assigned profile (deep copy at ASSIGN_RULES_PROFILE time).
   *  Editing the profile library later does not mutate a running competition. */
  rulesProfile: RulesProfile | null;

  competitors: Competitor[];  // kata mode ([] in choreo)
  teams: Team[];              // choreo mode ([] in kata)

  /** Kata: per-competitor cell order (partition technique, Livret 5 V). */
  cellOrders: Record<string /* competitorId */, string[] /* cellId[] */>;

  /** Kata: per-competitor DECLARED connections — one optional connection AFTER each
   *  listed cell (partition technique). Judges' run-2 connection boxes (J8), J11
   *  completeness and the engine's engagement max all derive from this field (T34). */
  declaredConnections: Record<string /* competitorId */, string[] /* afterCellId[] */>;

  /** Choreo: per-team project. Judges' N1 screens are built from `phrases`. */
  choreoProjects: Record<string /* teamId */, ChoreoProject>;

  runs: Record<RunId, RunState>;  // choreo: run1 only (= profile 'performance');
                                  // run2 stays 'pending'
  passages: Passage[];            // both runs, ordered by (run, order)

  conduct: {
    currentRun: RunId | null;
    currentPassageId: string | null;
    /** Choreo live N1: index of the phrase being performed. Piloted by the table
     *  (SET_CURRENT_PHRASE). Judges may score any index <= current (going back OK). */
    currentPhraseIndex: number | null;
    timers: Record<TimerId, TimerState>; // kata: 'passage'; choreo: 'performance'+'opposition'
  };

  scoresheets: Scoresheet[];        // one per (judgeSlotId × passageId), lazy
  penalties: PenaltyEntry[];        // cards + fixed penalties, all lifecycles
  votes: Vote[];                    // history included; at most ONE 'open' (invariant)
  corrections: CorrectionRecord[];  // post-validation table corrections (UI display;
                                    // the authoritative audit trail is the JSONL journal)
  slots: SlotState[];               // judgesCount judge slots + 'president'

  /** Public screen publication (T33 PUBLISH_RESULT). /public receives the full state
   *  but NEVER renders the score of a passage absent from publishedPassageIds. */
  publicDisplay: { publishedPassageIds: string[] };
}
```

Phrase normative (mapping run choré) : en mode choré, `passage.run === 'run1'`
correspond au `runId 'performance'` du profil (timings et composantes) — l'état
n'utilise jamais de `RunId 'performance'`.

### 3.3 Invariants (le serveur les garantit, les tests de G2 les vérifient)

1. Au plus **un** `Vote` avec `status:'open'`.
2. Au plus **un** `Passage` avec `status:'running'` ; `conduct.currentPassageId` pointe
   sur lui (ou `null`).
3. `passages` contient exactement une entrée par `(run, entité de l'ordre de passage)` ;
   `order` est une permutation compacte `0..n-1` par run.
4. Un `Scoresheet` `validated` n'est modifiable **que** par `CORRECT_SCORE` (table).
5. `PenaltyEntry.status === 'validated'` avec `card:'black'` ⇒ l'entité visée a
   `status:'eliminated'` (posé par le serveur au moment de la validation).
6. `revision` n'apparaît jamais deux fois : tout broadcast `STATE` l'a incrémentée de 1.
7. En mode `kata` : `teams = []`, `choreoProjects = {}` ; en mode `choreo` :
   `competitors = []`, `cellOrders = {}`, `declaredConnections = {}`,
   `runs.run2.status === 'pending'`.
8. `slots` contient exactement `info.judgesCount` slots juges + `president` ; si
   `judgesCount` diminue, les slots excédentaires **non liés** disparaissent (un slot lié
   excédentaire → `UPDATE_COMPETITION` refusée, voir T3).

---

## 4. Catalogue exhaustif et fermé des messages

### 4.1 Enveloppes

```ts
// packages/shared/src/protocol/messages.ts
export const PROTOCOL_VERSION = 1 as const;

// ---------- Client → Serveur ----------
export type ClientMessage =
  | {
      type: 'HELLO';
      protocolVersion: typeof PROTOCOL_VERSION;
      role: Role;
      token?: string;       // slot resume (§2.4)
      accessCode?: string;  // first pairing (§2.2) — required for judge/president
                            // when no valid token; ignored for table/public
    }
  | { type: 'CMD'; cmdId: string /* uuid, client-generated, idempotence §5.1 */; cmd: Command }
  | { type: 'PONG' }                    // §5.3 — reply to server PING
  | { type: 'RESYNC' };                 // §5.5 — "resend me a full STATE"

// ---------- Serveur → Client ----------
export type ServerMessage =
  | {
      type: 'WELCOME';
      protocolVersion: typeof PROTOCOL_VERSION;
      token: string;                    // store in localStorage 'kcsl:token'
      role: Role;
      slotId: SlotId | null;            // null until CLAIM_SLOT (judge/president)
      revision: number;
      state: CompetitionState | null;   // null only if no competition loaded yet
      serverTimeMs: number;             // clock sync (§1.4)
      accessCode?: string;              // PRESENT ONLY for role 'table' (§2.2)
    }
  | { type: 'STATE'; revision: number; state: CompetitionState }
  | { type: 'ACK'; cmdId: string; revision: number }
  | { type: 'ERROR'; cmdId?: string; code: ErrorCode; message: string /* French, displayable */ }
  | { type: 'PING'; serverTimeMs: number };

// ---------- Codes d'erreur (liste FERMÉE) ----------
export type ErrorCode =
  | 'PROTOCOL_VERSION_MISMATCH' // HELLO.protocolVersion ≠ server's
  | 'MALFORMED_MESSAGE'         // Zod parse failed
  | 'NOT_AUTHENTICATED'         // CMD/RESYNC before a successful HELLO
  | 'INVALID_ACCESS_CODE'
  | 'INVALID_TOKEN'
  | 'ROLE_FORBIDDEN'            // role not allowed for this command / table from non-loopback
  | 'SLOT_TAKEN'                // CLAIM_SLOT without force on a bound slot
  | 'SLOT_REVOKED'              // sent to the OLD connection when its slot is taken over
  | 'SLOT_NOT_CLAIMED'          // scoring/vote command from a slotless client
  | 'NO_COMPETITION'            // command requires a loaded competition
  | 'WRONG_MODE'                // kata command in choreo mode or vice-versa
  | 'BAD_STATE'                 // any other precondition failure (message says which)
  | 'UNKNOWN_TARGET'            // unknown id (passage, entity, cell, criterion, vote…)
  | 'OUT_OF_RANGE'              // value outside profile scale/step
  | 'SHEET_VALIDATED'           // judge write on a validated sheet
  | 'SHEET_INCOMPLETE'          // VALIDATE_SCORESHEET with missing required values
  | 'NOTHING_TO_UNDO'
  | 'VOTE_ALREADY_OPEN'
  | 'VOTE_NOT_OPEN'
  | 'PERSIST_FAILED';           // disk write failed; command NOT applied
```

Règles d'enveloppe :
- Premier message obligatoire d'une connexion : `HELLO`. Tout autre → `ERROR
  NOT_AUTHENTICATED`. `HELLO` invalide (version, code, token) → `ERROR` puis la
  connexion **reste ouverte** (le client peut retenter un HELLO corrigé).
- `ERROR.message` est en **français** et affichable tel quel (bénévoles non
  techniciens) ; `code` est l'API stable pour la logique client.
- `role:'public'` : toute `CMD` → `ROLE_FORBIDDEN`.

### 4.2 Convention de description des commandes

Chaque commande ci-dessous est décrite par : **Payload** (type TS exact — le miroir Zod
est en §4.6), **Préconditions** (toutes vérifiées à l'étape 4 du pipeline §1.3, dans
l'ordre listé ; la première qui échoue produit l'erreur indiquée), **Effet** (mutation
d'état exacte), **Erreurs** (codes possibles hors erreurs génériques — les codes
`MALFORMED_MESSAGE`, `NOT_AUTHENTICATED`, `ROLE_FORBIDDEN`, `PERSIST_FAILED` et
`NO_COMPETITION` s'appliquent partout et ne sont pas répétés ; `NO_COMPETITION` ne
s'applique pas à T1, T2, T31).

Toutes les commandes acceptées produisent `ACK` + broadcast `STATE` (§1.3) ; ce n'est
pas répété non plus.

### 4.3 Commandes de la table (`role: 'table'`)

#### T1 `CREATE_COMPETITION`
- Payload : `{ kind:'CREATE_COMPETITION'; name: string; mode: Mode; category: string; date: string; level: 'regional' | 'national'; judgesCount: number; presidentScores?: boolean }`
- Préconditions : `1 ≤ judgesCount ≤ 12` (borne logicielle ; les tailles réglementaires
  — kata 3–6 national, choré 6–8 national — sont des bornes de profil : hors bornes,
  **rien n'est bloqué**, le moteur calcule quand même et porte l'avertissement
  `jurySizeOutOfBounds`, SPEC-RULES.md §3.3.5) sinon `OUT_OF_RANGE`.
- Effet : crée un `CompetitionState` neuf (`competitionId` uuid, `status:'setup'`,
  `presidentScores` défaut `false`, `revision` repartant du compteur serveur), le rend
  courant, crée les fichiers de persistance et le fichier de session (§2.4) en y
  **recopiant les liaisons juges actives** (slots + tokens conservés — les juges déjà
  appairés le restent ; le code d'accès, global, ne change pas, §2.2). L'éventuelle
  compétition précédente reste sur disque.
- Erreurs : `OUT_OF_RANGE`.

#### T2 `LOAD_COMPETITION`
- Payload : `{ kind:'LOAD_COMPETITION'; competitionId: string }`
- Préconditions : le fichier `competition-<id>.json` existe et passe la validation Zod
  (`schemaVersion` compris) sinon `UNKNOWN_TARGET` (message : fichier absent ou
  corrompu — les backups tournants sont proposés côté UI).
- Effet : charge l'état, le rend courant, recharge/récrée `session-<id>.json` en y
  **recopiant les liaisons juges actives** (slots + tokens conservés, §2.4). Tous les
  clients reçoivent le nouveau `STATE` ; les juges appairés gardent leurs slots.
- Erreurs : `UNKNOWN_TARGET`.
- Découverte des ids : `GET /api/competitions` (§7).

#### T3 `UPDATE_COMPETITION`
- Payload : `{ kind:'UPDATE_COMPETITION'; name?: string; category?: string; date?: string; level?: 'regional' | 'national'; judgesCount?: number; presidentScores?: boolean; exportMeta?: CompetitionState['info']['exportMeta'] }`
- Préconditions : si `judgesCount` diminue, aucun slot excédentaire (`judge-k`,
  `k > judgesCount`) n'est **lié** (sinon `BAD_STATE`, message « libérez d'abord le
  slot ») ; bornes comme T1. Le `mode` n'est **pas** modifiable (recréer une
  compétition).
- Effet : met à jour `info` ; ajuste la liste `slots` (invariant 8).
- Erreurs : `BAD_STATE`, `OUT_OF_RANGE`.

#### T4 `ASSIGN_RULES_PROFILE`
- Payload : `{ kind:'ASSIGN_RULES_PROFILE'; profile: RulesProfile }` (objet complet,
  validé par `RulesProfileSchema` de SPEC-RULES.md)
- Préconditions : `profile.mode === info.mode` sinon `WRONG_MODE` ;
  `info.category ∈ profile.categories[].id` sinon `BAD_STATE` (message : « ce règlement
  ne contient pas la catégorie de la compétition ») ;
  `info.status === 'setup'`, ou aucune feuille validée ni pénalité existante si on
  ré-assigne en cours de préparation tardive (`BAD_STATE` sinon — on ne change pas de
  barème après le début des saisies).
- Effet : `rulesProfile = deepCopy(profile)` (snapshot, §3.2).
- Erreurs : `WRONG_MODE`, `BAD_STATE`.

#### T5 `IMPORT_COMPETITORS` (kata)
- Payload : `{ kind:'IMPORT_COMPETITORS'; competitors: Array<Omit<Competitor,'id'|'status'>> }`
  — le **front table** parse le .fff (double encodage WIN/UTF8) ou le CSV et envoie le
  résultat structuré ; le serveur ne parse jamais de fichier via WS.
- Préconditions : `info.mode === 'kata'` sinon `WRONG_MODE`.
- Effet : ajoute chaque entrée avec `id` uuid neuf et `status:'active'` (pas de
  dédoublonnage silencieux : les doublons de licence sont signalés par l'UI avant envoi).
- Erreurs : `WRONG_MODE`.

#### T6 `UPSERT_COMPETITOR` (kata)
- Payload : `{ kind:'UPSERT_COMPETITOR'; competitor: Competitor }`
- Préconditions : mode kata (`WRONG_MODE`) ; si `competitor.id` existe → mise à jour,
  sinon création.
- Effet : upsert dans `competitors`. Le champ `status` passe par T13, pas ici (le
  serveur ignore `competitor.status` en mise à jour).
- Erreurs : `WRONG_MODE`.

#### T7 `REMOVE_COMPETITOR` (kata)
- Payload : `{ kind:'REMOVE_COMPETITOR'; competitorId: string }`
- Préconditions : mode kata ; id connu (`UNKNOWN_TARGET`) ; le compétiteur n'a **aucun
  passage commencé** (`status` de ses passages tous `pending`) sinon `BAD_STATE`
  (utiliser T13 forfait/abandon à la place).
- Effet : retire de `competitors`, de `cellOrders`, des deux ordres de passage
  (ré-indexation compacte des `order`).
- Erreurs : `WRONG_MODE`, `UNKNOWN_TARGET`, `BAD_STATE`.

#### T8 `UPSERT_TEAM` (choré)
- Payload : `{ kind:'UPSERT_TEAM'; team: Team }`
- Préconditions : mode choré (`WRONG_MODE`) ; exactement un `isCaptain` parmi les membres
  `role:'competitor'` et effectifs conformes aux bornes du profil (duel 2, bataille 3–6,
  ensemble 3–8, assistants ≤ 2 — valeurs SPEC-RULES.md) sinon `OUT_OF_RANGE`.
- Effet : upsert dans `teams` (statut via T13, ignoré ici comme T6).
- Erreurs : `WRONG_MODE`, `OUT_OF_RANGE`.

#### T9 `REMOVE_TEAM` (choré)
- Miroir exact de T7 pour `teams` (+ suppression de `choreoProjects[teamId]`).

#### T10 `SET_CHOREO_PROJECT` (choré)
- Payload : `{ kind:'SET_CHOREO_PROJECT'; teamId: string; project: ChoreoProject }`
- Préconditions : mode choré ; `teamId` connu (`UNKNOWN_TARGET`) ; `phrases[].index`
  forme `0..n-1` compact sinon `BAD_STATE` ; le passage de l'équipe n'est pas commencé
  sinon `BAD_STATE` (le nombre de phrases fige les écrans N1).
- Effet : `choreoProjects[teamId] = project`.
- Erreurs : `WRONG_MODE`, `UNKNOWN_TARGET`, `BAD_STATE`.

#### T11 `SET_CELL_ORDER` (kata)
- Payload : `{ kind:'SET_CELL_ORDER'; competitorId: string; cellIds: string[] }`
- Préconditions : mode kata ; compétiteur connu ; `cellIds` = permutation exacte des
  cellules du profil sinon `BAD_STATE` ; passages du compétiteur non commencés
  (`BAD_STATE`).
- Effet : `cellOrders[competitorId] = cellIds` (ordre libre, Livret 5 V).
- Erreurs : `WRONG_MODE`, `UNKNOWN_TARGET`, `BAD_STATE`.

#### T12 `SET_RUNNING_ORDER`
- Payload : `{ kind:'SET_RUNNING_ORDER'; run: RunId; entityIds: string[] }`
- Préconditions : `run:'run2'` interdit en choré (`WRONG_MODE`) ; `entityIds` =
  permutation d'entités connues et actives-ou-non (les forfaits restent listés) sinon
  `BAD_STATE`/`UNKNOWN_TARGET` ; aucun passage `running` sur ce run (`BAD_STATE` —
  réordonner entre deux passages est permis, les passages `done` gardent leurs ids
  déterministes).
- Effet : (re)crée/réordonne `passages` du run avec ids déterministes `p-<run>-<entityId>`
  (les passages `done`/`paused` existants sont conservés tels quels, seul `order`
  change). **Kata** : si l'ordre de `run2` n'a jamais été posé, poser `run1` copie
  automatiquement le même ordre sur `run2` (tirage unique, Livret 5 V) — modifiable
  ensuite.
- Erreurs : `WRONG_MODE`, `UNKNOWN_TARGET`, `BAD_STATE`.

#### T13 `SET_COMPETITOR_STATUS`
- Payload : `{ kind:'SET_COMPETITOR_STATUS'; entityId: string; status: EntityStatus; reason?: string }`
- Préconditions : entité connue (`UNKNOWN_TARGET`). Repasser un `eliminated` en `active`
  est permis (annulation d'un carton noir par correction) — la cohérence avec les
  pénalités validées reste de la responsabilité de la table, tracée par le journal.
- Effet : met à jour `status` de l'entité.
- Erreurs : `UNKNOWN_TARGET`.

#### T14 `START_RUN` / T15 `PAUSE_RUN` / T16 `END_RUN`
- Payload : `{ kind:'START_RUN'|'PAUSE_RUN'|'END_RUN'; run: RunId }`
- Préconditions : `rulesProfile` assigné et ordre de passage du run posé sinon
  `BAD_STATE` ; transitions permises : START sur `pending|paused` (reprise), PAUSE sur
  `running`, END sur `running|paused` ; sinon `BAD_STATE`. `run2` en choré →
  `WRONG_MODE`. END avec un passage `running` → `BAD_STATE` (terminer le passage
  d'abord).
- Effet : `runs[run].status` ; START pose `conduct.currentRun = run` et
  `info.status = 'running'` (première fois) ; END remet `currentRun = null` ; quand tous
  les runs utiles du mode sont `done`, `info.status = 'finished'` (kata : run1 et run2 ;
  choré : run1).
- Erreurs : `WRONG_MODE`, `BAD_STATE`.

#### T17 `START_PASSAGE` / T18 `PAUSE_PASSAGE` / T19 `END_PASSAGE`
- Payload : `{ kind:'START_PASSAGE'|'PAUSE_PASSAGE'|'END_PASSAGE'; passageId: string }`
- Préconditions : passage connu (`UNKNOWN_TARGET`) ; son run est `running`
  (`BAD_STATE`) ; transitions : START sur `pending|paused` (invariant 2 : aucun autre
  passage `running`, sinon `BAD_STATE`), PAUSE sur `running` (interruption, ex. « Cessez »
  du président), END sur `running|paused` ; entité ni `forfeit` ni `eliminated` pour
  START (`BAD_STATE`).
- Effet : START → `status:'running'`, `startedAtMs` (première fois),
  `conduct.currentPassageId = passageId`, et en choré `conduct.currentPhraseIndex = 0` ;
  START **remet les `TimerState` du mode courant à `{status:'idle',
  startedAtServerMs:null, accumulatedMs:0, lastStoppedAtServerMs:null}`** (aucun résidu
  du passage précédent). **Aucun chrono n'est démarré automatiquement** (le « son » qui
  lance le chrono reste un geste opérateur : T20). PAUSE → `status:'paused'` (les
  chronos qui tournent sont mis en pause aussi). END → `status:'done'`, `endedAtMs`,
  arrêt des chronos du mode encore actifs (l'opposition applique d'abord sa **fenêtre de
  grâce**, T20–T23), **snapshot** de leurs valeurs dans `recordedTimes` (champs encore
  `null` uniquement : une saisie manuelle T24 antérieure prime), calcul de
  `timePenaltySuggestion` (formules du profil), `currentPassageId = null`,
  `currentPhraseIndex = null`.
- Erreurs : `UNKNOWN_TARGET`, `BAD_STATE`.

#### T20 `TIMER_START` / T21 `TIMER_STOP` / T22 `TIMER_ADJUST` / T23 `TIMER_RESET`
- Payloads :
  `{ kind:'TIMER_START'|'TIMER_STOP'|'TIMER_RESET'; timer: TimerId }` ;
  `{ kind:'TIMER_ADJUST'; timer: TimerId; deltaMs: number }` (entier, peut être négatif).
- Préconditions : `timer:'passage'` seulement en kata, `'performance'|'opposition'`
  seulement en choré (`WRONG_MODE`) ; un passage est `running` (`BAD_STATE`) ; START sur
  `idle|paused`, STOP sur `running` (→ `paused`), ADJUST sur `running|paused`
  (`accumulatedMs` plancher 0), RESET sur tout état (→ `idle`, `accumulatedMs: 0`,
  `lastStoppedAtServerMs: null`) ; sinon `BAD_STATE`. L'opposition (choré) se
  démarre/arrête autant de fois que nécessaire : le temps s'accumule.
- Effet : mutation du `TimerState` correspondant (§1.4). **Fenêtre de grâce de
  l'opposition (choré, SPEC-RULES.md §2.2)** : STOP sur `'opposition'` pose
  `lastStoppedAtServerMs = now` ; au START suivant (reprise) — et à END_PASSAGE si le
  chrono est resté arrêté — le serveur ajoute
  `min(now − lastStoppedAtServerMs, graceSeconds × 1000)` à `accumulatedMs`
  (`graceSeconds` : `OppositionRule` du profil), puis remet
  `lastStoppedAtServerMs = null`.
- Erreurs : `WRONG_MODE`, `BAD_STATE`.

#### T24 `SET_RECORDED_TIMES` (saisie manuelle des 2 temps choré, ou du temps kata)
- Payload : `{ kind:'SET_RECORDED_TIMES'; passageId: string; durationMs?: number; performanceMs?: number; oppositionMs?: number }`
- Préconditions : passage connu ; `durationMs` réservé au kata, `performanceMs`/
  `oppositionMs` au choré (`WRONG_MODE`) ; valeurs `≥ 0` (`OUT_OF_RANGE`) ;
  `oppositionMs ≤ performanceMs` si les deux sont posés (`OUT_OF_RANGE`).
- Effet : écrit les champs fournis dans `recordedTimes` (écrase un snapshot chrono) puis
  **recalcule** `timePenaltySuggestion`. Utilisable avant ou après END_PASSAGE (les 2
  chronométreurs officiels peuvent dicter leurs temps après coup).
- Erreurs : `WRONG_MODE`, `UNKNOWN_TARGET`, `OUT_OF_RANGE`.

#### T25 `SET_CURRENT_PHRASE` (choré — la table pilote la phrase courante)
- Payload : `{ kind:'SET_CURRENT_PHRASE'; passageId: string; phraseIndex: number }`
- Préconditions : mode choré ; `conduct.currentPassageId === passageId` (`BAD_STATE`) ;
  `0 ≤ phraseIndex < choreoProjects[teamId].phrases.length` (`OUT_OF_RANGE`). Avancer
  ou reculer est libre (rattrapage d'une erreur de pilotage).
- Effet : `conduct.currentPhraseIndex = phraseIndex`. Les juges peuvent saisir toute
  phrase d'index ≤ courant pendant le passage (J9).
- Erreurs : `WRONG_MODE`, `BAD_STATE`, `OUT_OF_RANGE`.

#### T26 `PROPOSE_CARD`
- Payload : `{ kind:'PROPOSE_CARD'; entityId: string; passageId: string | null; card:'yellow'|'red'|'black'; reasonCode: string; count?: number; note?: string }`
- Préconditions : entité connue ; `passageId` connu s'il est fourni ; `reasonCode`
  appartient au catalogue du profil pour cette couleur (`UNKNOWN_TARGET`) ;
  `count ≥ 1` (défaut 1 ; sert aux tranches de 10 s : rouge ×3) (`OUT_OF_RANGE`).
  Si la carte porte un effet `formula`, aucune autre entrée non `rejected` ne peut exister
  pour le même triplet `(entityId, passageId, reasonCode)` (`BAD_STATE`) : une violation chrono
  ne produit qu'un snapshot. Avant validation, corriger le `count` consiste à rejeter la
  proposition erronée puis à la reproposer ; les deux événements restent dans le journal.
  Le **carton vert n'est pas proposable ici** : il naît d'un vote (V1, §6).
- Effet : ajoute un `PenaltyEntry {kind:'card', status:'proposed', origin:'table'}`.
  La suite dépend de la règle de vote **effective** du profil (`cards` dans
  `votedEvents` ET `CardDef.requiresVote: true` ET id absent de `exemptCardIds`) :
  false → validation président directe (P1) ; true → vote (V1 sur
  `{kind:'penalty'}`), puis validation président après adoption (§6.2).
- Erreurs : `UNKNOWN_TARGET`, `OUT_OF_RANGE`, `BAD_STATE`.

#### T27 `PROPOSE_FIXED_PENALTY` (malus kata : salut oublié −10/salut, sortie −5 max 3 — valeurs du profil)
- Payload : `{ kind:'PROPOSE_FIXED_PENALTY'; entityId: string; passageId: string | null; penaltyId: string; count?: number; note?: string }`
- Préconditions : comme T26 (`penaltyId` au catalogue du profil) ; `count` respecte le
  plafond du profil (ex. 3 sorties max) sinon `OUT_OF_RANGE`.
- Effet : `PenaltyEntry {kind:'fixed-penalty', status:'proposed', origin:'table'}` ;
  résolution selon la règle effective (`fixedPenalties` dans `votedEvents` ET
  `FixedPenaltyDef.requiresVote`), comme T26.
- Erreurs : `UNKNOWN_TARGET`, `OUT_OF_RANGE`.

#### T28 `CORRECT_SCORE` (correction post-validation — décision verrouillée 6)
- Payload :
  ```ts
  { kind:'CORRECT_SCORE'; judgeSlotId: SlotId; passageId: string;
    patch: ScorePatch; reason: string /* non-empty */ }

  type ScorePatch =
    | { op:'ADD_DEDUCTION'; cellId: string; passIndex: number; criterionId: string }
    | { op:'REMOVE_DEDUCTION'; deductionId: string }
    | { op:'SET_PASS_MISSED'; cellId: string; passIndex: number; missed: boolean }
    | { op:'SET_ENGAGEMENT'; cellId: string; criterionId: string; value: number }
    | { op:'SET_CONNECTION'; cellId: string; value: number | 'not-evaluated' }
    | { op:'SET_PHRASE_SCORE'; phraseIndex: number; criterionId: string; value: number }
    | { op:'SET_PHRASE_MISSED'; phraseIndex: number; missed: boolean }
    | { op:'SET_ARTISTIC'; criterionId: string; value: number };
  ```
- Préconditions : feuille du couple (slot, passage) existante — pour un ajout sur
  feuille inexistante, elle est créée (cas « tablette morte, la table ressaisit ») ;
  `reason` non vide (`BAD_STATE`) ; ids/valeurs valides contre profil et projet
  (`UNKNOWN_TARGET`/`OUT_OF_RANGE`) ; `op` compatible avec le mode/run (`WRONG_MODE`).
  Fonctionne sur feuille `draft` **ou** `validated` (le statut n'est pas modifié).
- Effet : applique le patch (sémantique identique aux commandes juges J2–J10 et
  J12–J13, y compris
  snapshot de `value` pour `ADD_DEDUCTION`) + ajoute un `CorrectionRecord` ; la ligne de
  journal (§1.3) vaut trace d'audit.
- Erreurs : `WRONG_MODE`, `UNKNOWN_TARGET`, `OUT_OF_RANGE`, `BAD_STATE`.

#### T29 `FREE_SLOT`
- Payload : `{ kind:'FREE_SLOT'; slotId: SlotId }`
- Préconditions : slot connu et lié (`UNKNOWN_TARGET` / `BAD_STATE`).
- Effet : supprime la liaison de la session (token invalidé ; connexion vivante →
  `ERROR SLOT_REVOKED` + fermeture), `slots[slotId]` repasse
  `{claimed:false, connected:false, displayName:null}`. Les feuilles du slot sont
  conservées.
- Erreurs : `UNKNOWN_TARGET`, `BAD_STATE`.

#### T30 `REGENERATE_ACCESS_CODE`
- Payload : `{ kind:'REGENERATE_ACCESS_CODE' }`
- Préconditions : aucune.
- Effet : nouveau code (§2.2), persisté dans `server-session.json` (fichier global,
  §2.2). Le code n'étant jamais dans l'état
  (§2.2), il n'est pas diffusé par `STATE` : le serveur renvoie l'`ACK` puis un
  **nouveau `WELCOME`** aux seuls clients `table` (champ `accessCode` à jour) ; l'écran
  QR se re-rend. C'est la **seule** commande qui déclenche un re-WELCOME.
- Erreurs : aucune spécifique.

#### T31 `START_DEMO` / T32 `EXIT_DEMO` (mode démo/entraînement des juges)
- Payloads : `{ kind:'START_DEMO'; mode: Mode; seed?: number }` ; `{ kind:'EXIT_DEMO' }`.
- Préconditions : T31 : aucune (la compétition courante est déjà persistée à jour par
  construction). T32 : `info.demo === true` sinon `BAD_STATE`.
- Effet : T31 : génère une compétition fictive **déterministe** (seed par défaut 42 —
  reproductible en test) : profil par défaut du mode assigné, 8 compétiteurs ou 4
  équipes fictifs, ordres tirés, `info.demo = true` ; mémorise
  `previousCompetitionId` dans la session et **recopie les liaisons juges actives**
  (slots + tokens conservés : les juges déjà appairés s'entraînent sans re-scanner,
  §2.4) ; la démo se persiste comme une compétition normale (fichiers séparés). T32 :
  recharge `previousCompetitionId` (ou état « aucune compétition » si null), en
  recopiant de même les liaisons actives.
- Erreurs : `BAD_STATE`.

#### T33 `PUBLISH_RESULT` (publication d'un résultat sur l'écran public)
- Payload : `{ kind:'PUBLISH_RESULT'; passageId: string }`
- Préconditions : passage connu (`UNKNOWN_TARGET`) ; **toutes** les feuilles de
  notation du passage (une par slot juge) sont `validated` sinon `BAD_STATE` ;
  `passageId` pas déjà publié (`BAD_STATE`).
- Effet : ajoute `passageId` à `publicDisplay.publishedPassageIds`. L'écran `/public`
  reçoit l'état complet mais ne rend **jamais** la note d'un passage non publié
  (§3.2) ; le geste signature (DESIGN.md) se déclenche à la réception d'un `STATE` où
  un `passageId` vient d'apparaître dans `publishedPassageIds`.
- Erreurs : `UNKNOWN_TARGET`, `BAD_STATE`.

#### T34 `SET_DECLARED_CONNECTIONS` (kata — connexions déclarées de la partition)
- Payload : `{ kind:'SET_DECLARED_CONNECTIONS'; competitorId: string; afterCellIds: string[] }`
- Préconditions : mode kata (`WRONG_MODE`) ; compétiteur connu (`UNKNOWN_TARGET`) ;
  chaque `afterCellId` est une cellule du profil, sans doublon (`BAD_STATE`) ; passages
  du compétiteur non commencés, comme T11 (`BAD_STATE`).
- Effet : `declaredConnections[competitorId] = afterCellIds` (une connexion déclarée
  **après** chacune des cellules listées). L'écran juge run 2 affiche une case
  connexion par cellule déclarée (J8) ; la complétude de validation (J11) exige toutes
  les connexions **déclarées** renseignées ; le max d'engagement du moteur se calcule
  depuis ce champ (adaptateur §3.1).
- Erreurs : `WRONG_MODE`, `UNKNOWN_TARGET`, `BAD_STATE`.

### 4.4 Commandes des juges (`role: 'judge'` ; J1 aussi `president`)

Préconditions communes à J2–J13 (vérifiées avant celles propres à chaque commande,
erreurs : `SLOT_NOT_CLAIMED`, `UNKNOWN_TARGET`, `SHEET_VALIDATED`, `BAD_STATE`) :
le client a un slot **juge** ; le passage existe ; la feuille (slot, passage) n'est pas
`validated` ; le passage est `running`, `paused` ou `done` (jamais `pending`).
Le président ne note pas **par défaut** : J2–J13 depuis le slot `president` →
`ROLE_FORBIDDEN`, sauf si le **paramètre de compétition** `info.presidentScores` est
vrai `[PARAMÈTRE MODIFIABLE — valeur initiale : false, le président du jury ne tient pas de
feuille de notation]`.

#### J1 `CLAIM_SLOT` (judge et president)
- Payload : `{ kind:'CLAIM_SLOT'; slotId: SlotId; displayName?: string; force?: boolean }`
- Préconditions : `slotId` existe (`UNKNOWN_TARGET`) ; type de slot compatible avec le
  rôle du HELLO (`judge` → `judge-k`, `president` → `'president'`) sinon
  `ROLE_FORBIDDEN` ; si une liaison existe et `force !== true` → `SLOT_TAKEN`.
- Effet : lie le **token de la connexion courante** au slot (session file §2.4) ;
  `force:true` remplace la liaison existante (ancienne connexion : `SLOT_REVOKED` +
  fermeture) ; met à jour `slots` (claimed, displayName, connected:true). Le client
  considère son slot acquis **à l'ACK** (pas d'optimisme).
- Erreurs : `UNKNOWN_TARGET`, `ROLE_FORBIDDEN`, `SLOT_TAKEN`.

#### J2 `SUBMIT_DEDUCTION` (kata run 1 — retrait par critère sur passe/cellule identifiées)
- Payload : `{ kind:'SUBMIT_DEDUCTION'; passageId: string; cellId: string; passIndex: number; criterionId: string }`
- Préconditions : passage de `run1` kata (`WRONG_MODE`) ; `cellId` au profil,
  `passIndex` dans `[0, passCount(cellId))` (profil), `criterionId` au barème de
  retraits (`UNKNOWN_TARGET`/`OUT_OF_RANGE`).
- Effet : crée la feuille si absente ; ajoute un `Deduction` avec `value` **snapshotée**
  signée depuis le profil (ex. `bladePath` → −1). Aucun plafonnement ici : le plancher 0
  par cellule est appliqué par le moteur de calcul (SPEC-RULES.md), pas à la saisie.
- Erreurs : communes + `WRONG_MODE`, `UNKNOWN_TARGET`, `OUT_OF_RANGE`.

#### J3 `UNDO_LAST_DEDUCTION` (kata run 1)
- Payload : `{ kind:'UNDO_LAST_DEDUCTION'; passageId: string }`
- Préconditions : la feuille contient ≥ 1 retrait sinon `NOTHING_TO_UNDO`.
- Effet : retire le `Deduction` le plus récent (`atMs` max, départage par ordre
  d'insertion) **de ce juge sur ce passage**. N'affecte pas `missedPasses`.
- Erreurs : communes + `NOTHING_TO_UNDO`.

#### J4 `REMOVE_DEDUCTION` (kata run 1 — correction ciblée avant validation, écran récap)
- Payload : `{ kind:'REMOVE_DEDUCTION'; passageId: string; deductionId: string }`
- Préconditions : `deductionId` présent dans la feuille (`UNKNOWN_TARGET`).
- Effet : retire ce retrait précis.
- Erreurs : communes + `UNKNOWN_TARGET`.

#### J5 `MARK_PASS_MISSED` / J6 `UNMARK_PASS_MISSED` (kata run 1 — passe oubliée = 0 point, Corpus)
- Payload : `{ kind:'MARK_PASS_MISSED'|'UNMARK_PASS_MISSED'; passageId: string; cellId: string; passIndex: number }`
- Préconditions : cellule/passe valides (comme J2) ; J5 : passe non déjà marquée, J6 :
  passe marquée (`BAD_STATE`).
- Effet : ajoute/retire `{cellId, passIndex}` de `missedPasses`. Note : l'oubli d'un
  geste imposé vaut **en plus** un carton rouge (Livret 5 VI.f) — c'est une décision
  humaine distincte : la table le propose via T26, rien d'automatique.
- Erreurs : communes + `WRONG_MODE`, `UNKNOWN_TARGET`, `OUT_OF_RANGE`, `BAD_STATE`.

#### J7 `SET_ENGAGEMENT_SCORE` (kata run 2 — score d'échelle par critère/cellule)
- Payload : `{ kind:'SET_ENGAGEMENT_SCORE'; passageId: string; cellId: string; criterionId: string; value: number }`
- Préconditions : passage de `run2` kata (`WRONG_MODE`) ; critère d'engagement du profil
  (fluidité /10, interprétation /10, concentration /5 — échelles du profil) ; `value`
  dans l'échelle (bornes + pas) sinon `OUT_OF_RANGE`.
- Effet : upsert (une valeur par couple cellule×critère — la ré-émission écrase :
  correction libre avant validation).
- Erreurs : communes + `WRONG_MODE`, `UNKNOWN_TARGET`, `OUT_OF_RANGE`.

#### J8 `SET_CONNECTION_SCORE` (kata run 2 — case connexion)
- Payload : `{ kind:'SET_CONNECTION_SCORE'; passageId: string; cellId: string; value: number | 'not-evaluated' }`
- Préconditions : run2 kata ; la connexion après `cellId` est **déclarée**
  (`declaredConnections[competitorId]`, T34) sinon `BAD_STATE` ; `value` ∈ échelle
  connexion du profil (`2 | 1 | 0 | -1 | 'not-evaluated'` par défaut, Corpus) sinon
  `OUT_OF_RANGE`.
- Effet : upsert de la case connexion de la cellule.
- Erreurs : communes + `WRONG_MODE`, `UNKNOWN_TARGET`, `OUT_OF_RANGE`, `BAD_STATE`.

#### J9 `SET_PHRASE_SCORE` (choré N1 — grille par phrase : actions /3, mouvements /3, gestuelle /4)
- Payload : `{ kind:'SET_PHRASE_SCORE'; passageId: string; phraseIndex: number; criterionId: string; value: number }`
- Préconditions : mode choré (`WRONG_MODE`) ; `phraseIndex` valide pour le projet de
  l'équipe (`OUT_OF_RANGE`) ; **si le passage est `running`** :
  `phraseIndex ≤ conduct.currentPhraseIndex` (on peut revenir en arrière, pas noter en
  avance) sinon `BAD_STATE` ; critère N1 du profil ; `value` dans l'échelle du critère.
- Effet : upsert (phrase × critère). Ré-émission = correction avant validation.
- Erreurs : communes + `WRONG_MODE`, `UNKNOWN_TARGET`, `OUT_OF_RANGE`, `BAD_STATE`.

#### J10 `SET_ARTISTIC_SCORE` (choré N2 — 5 critères /2, pas de 0,25)
- Payload : `{ kind:'SET_ARTISTIC_SCORE'; passageId: string; criterionId: string; value: number }`
- Préconditions : mode choré ; critère N2 du profil ; `value` dans `[0, max]` et
  multiple du pas du profil (0,25) sinon `OUT_OF_RANGE`.
- Effet : upsert.
- Erreurs : communes + `WRONG_MODE`, `UNKNOWN_TARGET`, `OUT_OF_RANGE`.

#### J11 `VALIDATE_SCORESHEET` (VALIDATE — définitif pour le juge)
- Payload : `{ kind:'VALIDATE_SCORESHEET'; passageId: string }`
- Préconditions : passage `done` (`BAD_STATE` : on valide sur l'écran récap, après le
  passage) ; feuille non déjà `validated` (`SHEET_VALIDATED`) ; **complétude** :
  run2 kata → toutes les cases cellule×critère + toutes les connexions **déclarées**
  (`declaredConnections[competitorId]`, T34) renseignées (`'not-evaluated'` est une
  valeur renseignée) ; N1 choré → toutes les phrases × 3 critères, une phrase marquée
  `missed` (J12) étant **réputée renseignée** ; N2 choré → les 5 critères ; run1 kata →
  aucune exigence (zéro retrait = passage parfait). Manque → `SHEET_INCOMPLETE` (le
  message liste les cases manquantes).
- Effet : crée la feuille si absente (run1 vierge), `status:'validated'`,
  `validatedAtMs`. Ensuite, seule la table corrige (T28).
- Erreurs : communes (sauf SHEET_VALIDATED déjà listée) + `SHEET_INCOMPLETE`,
  `BAD_STATE`.

#### J12 `MARK_PHRASE_MISSED` / J13 `UNMARK_PHRASE_MISSED` (choré N1 — phrase déclarée non réalisée = 0)
- Payload : `{ kind:'MARK_PHRASE_MISSED'|'UNMARK_PHRASE_MISSED'; passageId: string; phraseIndex: number }`
- Préconditions : mode choré (`WRONG_MODE`) ; `phraseIndex` valide pour le projet de
  l'équipe (`OUT_OF_RANGE`) ; **si le passage est `running`** :
  `phraseIndex ≤ conduct.currentPhraseIndex` comme J9 (`BAD_STATE`) ; J12 : phrase non
  déjà marquée, J13 : phrase marquée (`BAD_STATE`).
- Effet : ajoute/retire `phraseIndex` de `missedPhrases`. Une phrase `missed` vaut 0
  (`missedUnitPolicy` du profil, SPEC-RULES.md §2.3) et est **réputée renseignée** pour
  la complétude de validation (J11).
- Erreurs : communes + `WRONG_MODE`, `OUT_OF_RANGE`, `BAD_STATE`.

### 4.5 Commandes du président (`role: 'president'`) et commandes de vote partagées

Préconditions communes P1–P2, V2–V3 : slot `president` acquis (`SLOT_NOT_CLAIMED`).

#### P1 `RESOLVE_PROPOSAL` (valider/refuser un carton ou malus proposé — voté ou non)
- Payload : `{ kind:'RESOLVE_PROPOSAL'; proposalId: string; decision:'validated'|'rejected' }`
- Préconditions : `proposalId` connu (`UNKNOWN_TARGET`) avec `status:'proposed'` ou
  `'awaiting-president'` (`BAD_STATE`) ; si `status:'proposed'`, la règle de vote effective
  (famille activée, définition `requiresVote`, exemption de carton éventuelle) vaut false,
  sinon `BAD_STATE` (message : « cette pénalité est soumise au vote du jury » — voie V1).
  P1 valide donc **les propositions sans vote effectif ET les propositions
  votées-acceptées** (`awaiting-president`, §6.2).
- Effet : `status = decision`, `resolvedAtMs`. Si validé et `card:'black'` → entité
  `status:'eliminated'` (invariant 5). Les valeurs numériques (−0,5 / −1 / −10…) sont
  appliquées par le moteur de calcul à la lecture des `PenaltyEntry` validées
  (`validatedByPresident ≡ status === 'validated'`, adaptateur §3.1).
- Erreurs : `UNKNOWN_TARGET`, `BAD_STATE`.

#### P2 `ADD_CUSTOM_CARD` (carton à libellé personnalisé, à tout moment — décision verrouillée 4)
- Payload : `{ kind:'ADD_CUSTOM_CARD'; entityId: string; passageId: string | null; card:'yellow'|'red'|'black'; customLabel: string; value?: number; count?: number }`
- Préconditions : entité connue ; `customLabel` non vide (`BAD_STATE`) ; `value`
  **NÉGATIF et requis pour `'yellow'|'red'`** (`OUT_OF_RANGE` si absent ou ≥ 0),
  **normalisé à `null` pour `'black'` même s'il est fourni** ; `count ≥ 1`. Utilisable pendant un passage ou a
  posteriori, dans les deux modes. Pas de vert ici (le vert naît d'un vote, §6). L'UI
  président pré-remplit `value` avec la valeur standard de la couleur lue du profil,
  modifiable (DESIGN.md P3).
- Effet : crée `PenaltyEntry {kind:'card', origin:'president', customLabel,
  customValue: card === 'black' ? null : value, reasonCode:null}`. Si la famille `cards` est votée dans le
  profil actif (défaut choré), `status:'proposed'` puis voie V1 → P1 ; sinon (défaut kata),
  `status:'validated'`. Noir → élimination dès validation (invariant 5). L'adaptateur
  transmet `card` comme `PenaltyEvent.customColor` ; le moteur applique les points
  jaune/rouge ou l'élimination noire.
- Erreurs : `UNKNOWN_TARGET`, `BAD_STATE`, `OUT_OF_RANGE`.

#### V1 `OPEN_VOTE` (table **ou** président)
- Payload : `{ kind:'OPEN_VOTE'; subject: VoteSubject }`
- Préconditions : aucun vote `open` (`VOTE_ALREADY_OPEN`) ; sujet valide :
  `greenCard` → `passageId` connu et la règle effective de sa bonification vaut true ;
  `penalty` → `proposalId` connu, `status:'proposed'`, et la règle effective de la
  définition visée vaut true (`UNKNOWN_TARGET`/`BAD_STATE`). **Le mode ne conditionne pas
  directement le vote** : le profil actif combine `votedEvents`, `requiresVote` et, pour
  les cartons, `exemptCardIds`.
- Effet : crée le `Vote` avec électorat **gelé** (§6.1) ; `status:'open'`.
- Erreurs : `VOTE_ALREADY_OPEN`, `UNKNOWN_TARGET`, `BAD_STATE`.

#### V2 `CAST_VOTE` (juges et président)
- Payload : `{ kind:'CAST_VOTE'; voteId: string; choice:'for'|'against'|'abstain' }`
- Préconditions : slot juge ou président acquis (`SLOT_NOT_CLAIMED`) ; vote connu et
  `open` (`UNKNOWN_TARGET`/`VOTE_NOT_OPEN`) ; slot dans l'électorat (`BAD_STATE`).
- Effet : `ballots[slotId] = choice` — **revoter écrase** son bulletin tant que le vote
  est ouvert. Si tous les membres de l'électorat ont un bulletin → clôture automatique
  (§6.1, `closedReason:'all-voted'`).
- Erreurs : `SLOT_NOT_CLAIMED`, `UNKNOWN_TARGET`, `VOTE_NOT_OPEN`, `BAD_STATE`.

#### V3 `CLOSE_VOTE` (président uniquement)
- Payload : `{ kind:'CLOSE_VOTE'; voteId: string; cancel?: boolean }`
- Préconditions : vote connu et `open`.
- Effet : `cancel:true` → `status:'closed'`, `closedReason:'cancelled'`, `result:null`,
  aucun effet (une proposition `penalty` redevient votable par un nouveau V1). Sinon :
  calcul du résultat (§6.1), application (§6.2).
- Erreurs : `UNKNOWN_TARGET`, `VOTE_NOT_OPEN`.

### 4.6 Schémas Zod miroirs (fichier normatif complet)

Les schémas sont la **source de vérité** : les types TS du protocole sont dérivés par
`z.infer` et doivent coïncider avec les blocs de ce document (test de type dans G2).
Les valeurs (`value`, échelles, pas) sont validées **en deux temps** : forme par Zod,
bornes contre le profil par le serveur (`OUT_OF_RANGE`).

```ts
// packages/shared/src/protocol/schemas.ts
import { z } from 'zod';
import { RulesProfileSchema } from '../rules/schemas'; // SPEC-RULES.md
import { CompetitionStateSchema } from './state-schemas'; // mirror of §3.2, same rigor

export const PROTOCOL_VERSION = 1;

const uuid = z.string().uuid();
const id = z.string().min(1);
const ms = z.number().int().min(0);
const intDelta = z.number().int();
const count = z.number().int().min(1);
const RunIdSchema = z.enum(['run1', 'run2']);
const ModeSchema = z.enum(['kata', 'choreo']);
const TimerIdSchema = z.enum(['passage', 'performance', 'opposition']);
const SlotIdSchema = z.string().regex(/^(judge-[1-9][0-9]?|president)$/);
const ProposableCardSchema = z.enum(['yellow', 'red', 'black']);
const EntityStatusSchema = z.enum(['active', 'eliminated', 'forfeit', 'withdrawn']);
const ConnectionValueSchema = z.union([z.number(), z.literal('not-evaluated')]);
const LevelSchema = z.enum(['regional', 'national']);
const ExportMetaSchema = z.object({
  qualificative: z.boolean().optional(), lieu: z.string().optional(),
  ligueOrganisatrice: z.string().optional(), idExtranetFfe: z.string().optional(),
  dtReferentAsl: z.string().optional(), sexe: z.enum(['mixte', 'H', 'F']).optional(),
  titreLong: z.string().optional(),
});

const CompetitorInputSchema = z.object({
  lastName: z.string().min(1), firstName: z.string().min(1),
  license: z.string().nullable(), club: z.string().nullable(),
  ligue: z.string().nullable(), birthDate: z.string().nullable(),
  sex: z.enum(['M', 'F']).nullable(), nation: z.string().nullable(),
});
const CompetitorSchema = CompetitorInputSchema.extend({ id: uuid, status: EntityStatusSchema });

const TeamMemberSchema = z.object({
  id: uuid, lastName: z.string().min(1), firstName: z.string().min(1),
  license: z.string().nullable(),
  role: z.enum(['competitor', 'extra', 'stageAssistant']),
  isCaptain: z.boolean(),
});
const TeamSchema = z.object({
  id: uuid, name: z.string().min(1), club: z.string().nullable(),
  members: z.array(TeamMemberSchema), status: EntityStatusSchema,
});

const ChoreoPhraseSchema = z.object({
  index: z.number().int().min(0), label: z.string().nullable(),
  classification: z.enum(['simple', 'complex', 'advanced']),
});
const ChoreoProjectSchema = z.object({
  title: z.string().nullable(), phrases: z.array(ChoreoPhraseSchema),
  announcedPerformanceMs: ms.nullable(), announcedOppositionMs: ms.nullable(),
  notes: z.string().nullable(),
});

const ScorePatchSchema = z.discriminatedUnion('op', [
  z.object({ op: z.literal('ADD_DEDUCTION'), cellId: id, passIndex: z.number().int().min(0), criterionId: id }),
  z.object({ op: z.literal('REMOVE_DEDUCTION'), deductionId: uuid }),
  z.object({ op: z.literal('SET_PASS_MISSED'), cellId: id, passIndex: z.number().int().min(0), missed: z.boolean() }),
  z.object({ op: z.literal('SET_ENGAGEMENT'), cellId: id, criterionId: id, value: z.number() }),
  z.object({ op: z.literal('SET_CONNECTION'), cellId: id, value: ConnectionValueSchema }),
  z.object({ op: z.literal('SET_PHRASE_SCORE'), phraseIndex: z.number().int().min(0), criterionId: id, value: z.number() }),
  z.object({ op: z.literal('SET_PHRASE_MISSED'), phraseIndex: z.number().int().min(0), missed: z.boolean() }),
  z.object({ op: z.literal('SET_ARTISTIC'), criterionId: id, value: z.number() }),
]);

const VoteSubjectSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('greenCard'), passageId: id }),
  z.object({ kind: z.literal('penalty'), proposalId: uuid }),
]);

export const CommandSchema = z.discriminatedUnion('kind', [
  // ---- table T1..T34 ----
  z.object({ kind: z.literal('CREATE_COMPETITION'), name: z.string().min(1), mode: ModeSchema, category: z.string().min(1), date: z.string(), level: LevelSchema, judgesCount: z.number().int().min(1).max(12), presidentScores: z.boolean().optional() }),
  z.object({ kind: z.literal('LOAD_COMPETITION'), competitionId: uuid }),
  z.object({ kind: z.literal('UPDATE_COMPETITION'), name: z.string().min(1).optional(), category: z.string().min(1).optional(), date: z.string().optional(), level: LevelSchema.optional(), judgesCount: z.number().int().min(1).max(12).optional(), presidentScores: z.boolean().optional(), exportMeta: ExportMetaSchema.optional() }),
  z.object({ kind: z.literal('ASSIGN_RULES_PROFILE'), profile: RulesProfileSchema }),
  z.object({ kind: z.literal('IMPORT_COMPETITORS'), competitors: z.array(CompetitorInputSchema).min(1) }),
  z.object({ kind: z.literal('UPSERT_COMPETITOR'), competitor: CompetitorSchema }),
  z.object({ kind: z.literal('REMOVE_COMPETITOR'), competitorId: uuid }),
  z.object({ kind: z.literal('UPSERT_TEAM'), team: TeamSchema }),
  z.object({ kind: z.literal('REMOVE_TEAM'), teamId: uuid }),
  z.object({ kind: z.literal('SET_CHOREO_PROJECT'), teamId: uuid, project: ChoreoProjectSchema }),
  z.object({ kind: z.literal('SET_CELL_ORDER'), competitorId: uuid, cellIds: z.array(id).min(1) }),
  z.object({ kind: z.literal('SET_RUNNING_ORDER'), run: RunIdSchema, entityIds: z.array(uuid) }),
  z.object({ kind: z.literal('SET_COMPETITOR_STATUS'), entityId: uuid, status: EntityStatusSchema, reason: z.string().optional() }),
  z.object({ kind: z.literal('START_RUN'), run: RunIdSchema }),
  z.object({ kind: z.literal('PAUSE_RUN'), run: RunIdSchema }),
  z.object({ kind: z.literal('END_RUN'), run: RunIdSchema }),
  z.object({ kind: z.literal('START_PASSAGE'), passageId: id }),
  z.object({ kind: z.literal('PAUSE_PASSAGE'), passageId: id }),
  z.object({ kind: z.literal('END_PASSAGE'), passageId: id }),
  z.object({ kind: z.literal('TIMER_START'), timer: TimerIdSchema }),
  z.object({ kind: z.literal('TIMER_STOP'), timer: TimerIdSchema }),
  z.object({ kind: z.literal('TIMER_ADJUST'), timer: TimerIdSchema, deltaMs: intDelta }),
  z.object({ kind: z.literal('TIMER_RESET'), timer: TimerIdSchema }),
  z.object({ kind: z.literal('SET_RECORDED_TIMES'), passageId: id, durationMs: ms.optional(), performanceMs: ms.optional(), oppositionMs: ms.optional() }),
  z.object({ kind: z.literal('SET_CURRENT_PHRASE'), passageId: id, phraseIndex: z.number().int().min(0) }),
  z.object({ kind: z.literal('PROPOSE_CARD'), entityId: uuid, passageId: id.nullable(), card: ProposableCardSchema, reasonCode: id, count: count.optional(), note: z.string().optional() }),
  z.object({ kind: z.literal('PROPOSE_FIXED_PENALTY'), entityId: uuid, passageId: id.nullable(), penaltyId: id, count: count.optional(), note: z.string().optional() }),
  z.object({ kind: z.literal('CORRECT_SCORE'), judgeSlotId: SlotIdSchema, passageId: id, patch: ScorePatchSchema, reason: z.string().min(1) }),
  z.object({ kind: z.literal('FREE_SLOT'), slotId: SlotIdSchema }),
  z.object({ kind: z.literal('REGENERATE_ACCESS_CODE') }),
  z.object({ kind: z.literal('START_DEMO'), mode: ModeSchema, seed: z.number().int().optional() }),
  z.object({ kind: z.literal('EXIT_DEMO') }),
  z.object({ kind: z.literal('PUBLISH_RESULT'), passageId: id }),
  z.object({ kind: z.literal('SET_DECLARED_CONNECTIONS'), competitorId: uuid, afterCellIds: z.array(id) }),
  // ---- judge J1..J13 ----
  z.object({ kind: z.literal('CLAIM_SLOT'), slotId: SlotIdSchema, displayName: z.string().optional(), force: z.boolean().optional() }),
  z.object({ kind: z.literal('SUBMIT_DEDUCTION'), passageId: id, cellId: id, passIndex: z.number().int().min(0), criterionId: id }),
  z.object({ kind: z.literal('UNDO_LAST_DEDUCTION'), passageId: id }),
  z.object({ kind: z.literal('REMOVE_DEDUCTION'), passageId: id, deductionId: uuid }),
  z.object({ kind: z.literal('MARK_PASS_MISSED'), passageId: id, cellId: id, passIndex: z.number().int().min(0) }),
  z.object({ kind: z.literal('UNMARK_PASS_MISSED'), passageId: id, cellId: id, passIndex: z.number().int().min(0) }),
  z.object({ kind: z.literal('SET_ENGAGEMENT_SCORE'), passageId: id, cellId: id, criterionId: id, value: z.number() }),
  z.object({ kind: z.literal('SET_CONNECTION_SCORE'), passageId: id, cellId: id, value: ConnectionValueSchema }),
  z.object({ kind: z.literal('SET_PHRASE_SCORE'), passageId: id, phraseIndex: z.number().int().min(0), criterionId: id, value: z.number() }),
  z.object({ kind: z.literal('SET_ARTISTIC_SCORE'), passageId: id, criterionId: id, value: z.number() }),
  z.object({ kind: z.literal('VALIDATE_SCORESHEET'), passageId: id }),
  z.object({ kind: z.literal('MARK_PHRASE_MISSED'), passageId: id, phraseIndex: z.number().int().min(0) }),
  z.object({ kind: z.literal('UNMARK_PHRASE_MISSED'), passageId: id, phraseIndex: z.number().int().min(0) }),
  // ---- president P1..P2 + votes V1..V3 ----
  z.object({ kind: z.literal('RESOLVE_PROPOSAL'), proposalId: uuid, decision: z.enum(['validated', 'rejected']) }),
  z.object({ kind: z.literal('ADD_CUSTOM_CARD'), entityId: uuid, passageId: id.nullable(), card: ProposableCardSchema, customLabel: z.string().min(1), value: z.number().negative().optional(), count: count.optional() }),
  z.object({ kind: z.literal('OPEN_VOTE'), subject: VoteSubjectSchema }),
  z.object({ kind: z.literal('CAST_VOTE'), voteId: uuid, choice: z.enum(['for', 'against', 'abstain']) }),
  z.object({ kind: z.literal('CLOSE_VOTE'), voteId: uuid, cancel: z.boolean().optional() }),
]);
export type Command = z.infer<typeof CommandSchema>;

export const ClientMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('HELLO'), protocolVersion: z.literal(PROTOCOL_VERSION), role: z.enum(['table', 'judge', 'president', 'public']), token: z.string().optional(), accessCode: z.string().optional() }),
  z.object({ type: z.literal('CMD'), cmdId: uuid, cmd: CommandSchema }),
  z.object({ type: z.literal('PONG') }),
  z.object({ type: z.literal('RESYNC') }),
]);
export type ClientMessage = z.infer<typeof ClientMessageSchema>;

export const ErrorCodeSchema = z.enum([
  'PROTOCOL_VERSION_MISMATCH', 'MALFORMED_MESSAGE', 'NOT_AUTHENTICATED',
  'INVALID_ACCESS_CODE', 'INVALID_TOKEN', 'ROLE_FORBIDDEN', 'SLOT_TAKEN',
  'SLOT_REVOKED', 'SLOT_NOT_CLAIMED', 'NO_COMPETITION', 'WRONG_MODE', 'BAD_STATE',
  'UNKNOWN_TARGET', 'OUT_OF_RANGE', 'SHEET_VALIDATED', 'SHEET_INCOMPLETE',
  'NOTHING_TO_UNDO', 'VOTE_ALREADY_OPEN', 'VOTE_NOT_OPEN', 'PERSIST_FAILED',
]);

export const ServerMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('WELCOME'), protocolVersion: z.literal(PROTOCOL_VERSION), token: z.string(), role: z.enum(['table', 'judge', 'president', 'public']), slotId: SlotIdSchema.nullable(), revision: z.number().int().min(0), state: CompetitionStateSchema.nullable(), serverTimeMs: ms, accessCode: z.string().optional() }),
  z.object({ type: z.literal('STATE'), revision: z.number().int().min(0), state: CompetitionStateSchema }),
  z.object({ type: z.literal('ACK'), cmdId: uuid, revision: z.number().int().min(0) }),
  z.object({ type: z.literal('ERROR'), cmdId: uuid.optional(), code: ErrorCodeSchema, message: z.string() }),
  z.object({ type: z.literal('PING'), serverTimeMs: ms }),
]);
export type ServerMessage = z.infer<typeof ServerMessageSchema>;
```

### 4.7 Matrice rôle × commande (le serveur la fait respecter — `ROLE_FORBIDDEN`)

| Commandes | table | judge | president | public |
|---|---|---|---|---|
| T1–T34 (toutes les commandes T) | ✔ | — | — | — |
| J1 `CLAIM_SLOT` | — | ✔ (slots `judge-*`) | ✔ (slot `president`) | — |
| J2–J13 (saisie + validation) | — | ✔ | — | — |
| P1 `RESOLVE_PROPOSAL`, P2 `ADD_CUSTOM_CARD` | — | — | ✔ | — |
| V1 `OPEN_VOTE` | ✔ | — | ✔ | — |
| V2 `CAST_VOTE` | — | ✔ | ✔ | — |
| V3 `CLOSE_VOTE` | — | — | ✔ | — |

---

## 5. Idempotence et résilience

### 5.1 Déduplication par `cmdId`

- Chaque `CMD` porte un `cmdId` UUID **généré côté client** à la création de
  l'intention (pas à l'envoi : un rejeu garde le même id).
- Le serveur maintient un **LRU des 2 000 derniers `cmdId` acceptés** de la compétition
  courante (fenêtre de rétention largement supérieure à toute outbox possible, §5.2).
  `cmdId` connu → re-`ACK {cmdId, revision: <courante>}`, **aucune ré-application**
  (pipeline §1.3 étape 3).
- Après un crash, le LRU est **reconstruit depuis les 2 000 dernières lignes du journal**
  `events-<id>.jsonl` (qui contiennent `cmdId`) : la déduplication survit au redémarrage
  (scénario PS-8).
- Une commande **refusée** (ERROR) n'entre pas dans le LRU : le client corrigé peut la
  ré-émettre à l'identique s'il le souhaite (rare ; en pratique l'outbox l'abandonne).

### 5.2 Outbox localStorage côté client (`judge`, `president`, `table`)

- Clé : `kcsl:outbox` (une seule par appareil — un appareil = un rôle).
- Schéma d'une entrée :
  ```ts
  interface OutboxEntry {
    cmdId: string;        // uuid, generated when the user acts
    cmd: Command;
    queuedAtMs: number;   // client clock — defines replay order (FIFO)
    attempts: number;     // incremented at each send
  }
  ```
- **Cycle de vie** : action utilisateur → entrée ajoutée (`pending`) et **persistée
  avant l'envoi** → envoi si la WS est ouverte → sur `ACK {cmdId}` : entrée
  **supprimée** → sur `ERROR {cmdId}` avec un code définitif (tout code sauf
  `PERSIST_FAILED`) : entrée supprimée + notification UI (la commande était invalide, la
  rejouer ne servirait à rien) → sur `PERSIST_FAILED` : entrée conservée, ré-essai au
  prochain cycle.
- **Rejeu ordonné à la reconnexion** : après `WELCOME`, le client envoie **toutes** les
  entrées par `queuedAtMs` croissant, **avant** toute nouvelle commande (les nouvelles
  actions s'ajoutent en queue). La dédup serveur (§5.1) rend le rejeu inoffensif même si
  l'ACK d'origine s'était perdu en vol : **jamais de double saisie** (scénario PS-3).
- Plafond : 500 entrées ; au-delà, blocage des nouvelles saisies + bannière rouge
  (jamais de perte silencieuse). L'UI affiche en permanence le nombre d'entrées en
  attente (« 3 saisies à synchroniser » — bannière d'état, agent.md §4.4).

### 5.3 Heartbeat ping/pong et présence

- **Serveur → client** : `PING {serverTimeMs}` toutes les **5 000 ms** par connexion.
- **Client → serveur** : répond `PONG` immédiatement.
- **Marquage présence (serveur)** : à chaque `PONG` (ou tout message reçu),
  `slots[slot].lastSeenMs` est rafraîchi. Sans PONG depuis **12 000 ms**, ou sur `close`
  WS : `connected:false` → `revision+1` → broadcast `STATE` (l'écran table affiche le
  juge hors ligne en continu). Les mises à jour de `lastSeenMs` seules (sans changement
  de `connected`) ne déclenchent **pas** de broadcast.
- **Watchdog client** : sans `PING` reçu depuis **12 000 ms**, le client considère la
  socket zombie, la ferme (`close()`) et enclenche la reconnexion §5.4. C'est la parade
  principale aux sockets iOS mortes sans événement (`PONG` seul ne suffit pas : c'est le
  silence du serveur qui fait foi côté client).

### 5.4 Reconnexion : backoff exponentiel + jitter + événements de réveil

- **Backoff** : tentative immédiate à la détection de coupure, puis 1 s, 2 s, 4 s, 8 s,
  plafond **10 s**, chaque délai multiplié par un jitter aléatoire ±30 % (évite que 8
  tablettes re-frappent le serveur à la même milliseconde). Remise à zéro du backoff sur
  `WELCOME` reçu.
- **Déclencheurs immédiats** (court-circuitent le délai en cours) : `visibilitychange`
  (document redevenu `visible`), `pageshow`, `online`. **Pourquoi (documenté, à coder
  tel quel)** : sur iOS Safari, dès que l'écran se verrouille ou que l'onglet passe en
  arrière-plan, la WebSocket **meurt souvent sans événement `close`** (connexion
  zombie) ; sur Chrome Android écran éteint, les timers JS sont gelés donc aucun
  watchdog ne tourne. Au réveil, ces trois événements sont le seul signal fiable : le
  handler doit **fermer la socket existante sans condition** puis reconnecter
  (HELLO+token → snapshot). Il n'y a pas de Wake Lock possible en HTTP (§8) : la veille
  arrivera, la reconnexion est le mécanisme nominal, pas un mode dégradé.
- Chaque reconnexion réussie = `HELLO {token}` → `WELCOME {state}` → rejeu outbox (§5.2).

### 5.5 Resync et `revision`

- Chaque `STATE` étant un **état complet**, un trou de `revision` (ex. reçu 57 puis 60)
  n'exige aucun rattrapage : le dernier reçu fait foi. Règle client : **ignorer** tout
  `STATE` dont `revision ≤` la dernière rendue **sur la connexion courante** (protection
  contre le réordonnancement, impossible sur une WS unique mais gratuit à vérifier).
- Le `WELCOME` **réinitialise la référence** : sa `revision` devient la base, même si
  elle est inférieure à la dernière vue (cas légitime : reprise après crash serveur, le
  journal rejoué peut produire une numérotation plus basse — PS-8).
- `RESYNC` (client → serveur) : demande explicite d'un `STATE` complet. Le client
  l'envoie par prudence quand il **doute** sans avoir perdu la socket (ex. retour de
  `visibilitychange` avec une WS encore vivante). Réponse : `STATE` courant à ce seul
  client. Précondition : HELLO fait, sinon `NOT_AUTHENTICATED`.

---

## 6. Votes majoritaires

### 6.1 Machine à états d'un vote

```
                 OPEN_VOTE (table | president)  — un seul vote ouvert à la fois
                          │
                          ▼
                       ┌──────┐   CAST_VOTE (électorat ; revoter écrase)
                       │ open │◄──────────────────────────────┐
                       └──┬───┘ ──────────────────────────────┘
   ┌──────────────────────┼───────────────────────────┐
   │ CLOSE_VOTE           │ tous les bulletins posés  │ CLOSE_VOTE {cancel:true}
   │ (président)          │ (clôture automatique)     │ (président)
   ▼                      ▼                           ▼
 closed                 closed                      closed
 reason:'president'     reason:'all-voted'          reason:'cancelled'
 result: accepted|rejected (calculé ; l'application  result: null (aucun effet)
 attend la validation président P1, §6.2)
```

- **Électorat gelé à l'ouverture** : **tous** les slots `judge-*` **liés** (bound) de
  la compétition à cet instant — présents ou non : un juge déconnecté ne réduit pas le
  seuil (déterminisme) —, plus le slot `president` si le paramètre de profil
  `vote.presidentVotes` est vrai `[PARAMÈTRE MODIFIABLE — valeur initiale : false ; le
  Livret 4 §4.4.3 dit « la majorité des juges l'emporte » — registre SPEC-RULES.md §8]`.
  Un juge qui prend un slot après l'ouverture ne vote pas sur ce vote.
- **Calcul du résultat** (à la clôture non annulée) :
  `accepted` ssi `count(for) > floor(|electorate| / 2)` — **majorité stricte de
  l'effectif de l'électorat**, pas des seuls votants. Bulletins `abstain` et bulletins
  manquants comptent donc mécaniquement contre l'adoption. **Égalité** (`for ==
  against` ou toute situation sans majorité stricte) → `rejected` (règle
  conservatrice : une bonification/pénalité non majoritaire n'est pas appliquée).
- La clôture (automatique ou par V3) suit le pipeline §1.3 à partir de l'étape 5 ; la
  clôture **automatique** n'étant pas une commande, elle n'est pas journalisée comme
  telle — elle est re-déclenchée à l'identique si le journal rejoue le dernier
  `CAST_VOTE` (déterminisme garanti).

### 6.2 Messages associés et application du résultat

- Commandes : `OPEN_VOTE` (V1), `CAST_VOTE` (V2), `CLOSE_VOTE` (V3) — §4.5. Aucun
  message dédié supplémentaire : l'avancement du vote se lit dans `state.votes`
  (bulletins posés — l'UI juge n'affiche que « a voté / n'a pas voté », pas le choix,
  discipline DESIGN.md ; le contenu est dans l'état, cf. §3.1).
- **Application** à la clôture `accepted` — **un vote adopté ne s'applique pas tout
  seul : la validation du président reste obligatoire (P1, §4.5)** :
  - `greenCard` → création `PenaltyEntry {kind:'card', card:'green',
    status:'awaiting-president', origin:'vote', passageId, entityId}` ; P1
    `decision:'validated'` l'applique (bonification +0,5 lue du profil par le moteur).
  - `penalty` → la proposition passe `status:'awaiting-president'` ; P1
    `decision:'validated'` l'applique (carton noir → élimination, invariant 5).

  Côté moteur : `validatedByPresident ≡ status === 'validated'` (adaptateur §3.1).
- `rejected` : `greenCard` → aucun effet ; `penalty` → proposition `status:'rejected'`.

### 6.3 Cas limites (comportements imposés)

1. **Juge déconnecté pendant un vote** : il reste dans l'électorat. Le président peut
   clôturer sans son bulletin (compte comme abstention → pèse contre l'adoption). S'il
   se reconnecte avant la clôture, son `CAST_VOTE` (rejoué par outbox ou saisi) compte
   normalement — scénario PS-6.
2. **`CAST_VOTE` arrivant après la clôture** (rejeu d'outbox tardif) →
   `ERROR VOTE_NOT_OPEN` ; l'outbox supprime l'entrée (code définitif, §5.2). Aucun
   vote « fantôme ».
3. **Égalité** : rejet (§6.1). L'UI président affiche le décompte avant clôture pour
   qu'il décide en connaissance de cause.
4. **Vote ouvert par erreur** : `CLOSE_VOTE {cancel:true}` — la proposition redevient
   votable via un nouveau `OPEN_VOTE`.
5. **Crash serveur pendant un vote** : le vote (état + bulletins journalisés via les
   commandes) est reconstruit par le rejeu ; il reste `open` et se poursuit.
6. **`judgesCount` ne change pas pendant un vote ouvert** : `UPDATE_COMPETITION` qui
   réduirait un slot de l'électorat d'un vote ouvert → `BAD_STATE`.

---

## 7. Endpoints HTTP

Tous servis par Express sur `0.0.0.0:8420` (repli 8421–8430, agent.md §4.1). La WS est
sur **`GET /ws`** (upgrade). Sauf mention contraire, réponses d'erreur JSON :
`{ error: string /* français */ }`.

| Méthode & chemin | Rôle | Réponses |
|---|---|---|
| `GET /` | Redirection vers l'app | `302 → /table` |
| `GET /table`, `/judge`, `/j` (alias de `/judge`), `/president`, `/public` | App frontend (même bundle Vite, routage par chemin) | `200` HTML |
| `GET /ws` | Upgrade WebSocket (protocole §4) | `101` ; Origin/Host invalides → `403` |
| `GET /api/qr` | PNG du QR `http://<IP-LAN>:<port>/j?code=<accessCode>` — répond **dès le démarrage du serveur**, compétition chargée ou non (code d'accès global, §2.2) | `200 image/png` ; **loopback uniquement** sinon `403` |
| `GET /api/qr?format=json` | `{ url, lanIp, port, accessCode }` | `200` ; loopback uniquement sinon `403` |
| `GET /api/health` | Auto-test de joignabilité : `{ ok:true, lanIp, port, revision, competitionLoaded:boolean, connectedClients:number }` | `200` toujours (aucun secret) |
| `GET /api/health?selftest=1` | Le serveur **s'auto-requête** via `http://<lanIp>:<port>/api/health` (timeout 2 s) et ajoute `selfTest:{ reachable:boolean, testedUrl, error?:string }` — détecte pare-feu/isolation AP (Phase 7) | `200` |
| `GET /api/competitions` | Liste des compétitions sur disque `[{ competitionId, name, mode, date, status }]` (pour T2) | `200` ; loopback uniquement sinon `403` |
| `GET /api/export/fff?encoding=win\|utf8` | Export .fff — en-tête `FFF;WIN;…` + ISO-8859-1 via `iconv-lite`, ou `FFF;UTF8;…` + UTF-8 | `200 text/plain; charset=…` ; `400` encodage inconnu ; `409` pas de compétition |
| `GET /api/export/xml-ffe` | XML FFE `CompetitionIndividuelle` | `200 application/xml` ; `409` |
| `GET /api/export/xlsx` | Classeur exceljs (classement + détail par juge) | `200` (mime xlsx) ; `409` |
| `GET /api/export/pdf/ranking` | PDF classement | `200 application/pdf` ; `409` |
| `GET /api/export/pdf/score-sheets` | PDF feuilles de notation papier vierges (générées depuis le profil — mode dégradé) | `200` ; `409` |
| `GET /api/export/pdf/competitor/:id` | PDF fiche détaillée d'un compétiteur/équipe | `200` ; `404` id inconnu ; `409` |
| `GET /api/export/json-national` | JSON « classement national » (schéma SPEC-RULES.md §export) | `200 application/json` ; `409` |
| `GET /api/profiles` | Bibliothèque de profils `[{ id, name, mode, season, version }]` | `200` |
| `GET /api/profiles/:id` | Export JSON d'un profil (fichier téléchargeable) | `200` ; `404` |
| `POST /api/profiles` | Import d'un profil (body JSON, validé `RulesProfileSchema`) | `201 { id }` ; `400` JSON/Zod invalide ; **loopback uniquement** sinon `403` |
| `PUT /api/profiles/:id` | Mise à jour d'un profil (body JSON, validé `RulesProfileSchema`) | `200` ; `400` ; `404` ; **loopback uniquement** sinon `403` |
| `DELETE /api/profiles/:id` | Suppression d'un profil — **refusé si `builtin`** | `204` ; `403` builtin ou non-loopback ; `404` |
| `POST /api/profiles/:id/duplicate` | Duplication d'un profil (nouvel id, nom suffixé) | `201 { id }` ; `404` ; **loopback uniquement** sinon `403` |

Notes :
- Tout chemin `/api/export/pdf/<doc>` hors de la liste fermée
  (`ranking`, `score-sheets`, `competitor/:id`) → `404`.
- Les exports lisent l'état courant : ils sont valides **à tout moment** (classement
  partiel en cours d'épreuve = instantané). `409` uniquement si aucune compétition
  chargée.
- Les exports et `/api/health` sont accessibles depuis le LAN (lecture seule, aucune
  donnée sensible — §8) ; ce qui touche au secret d'appairage ou au disque
  (`/api/qr`, `/api/competitions`, `POST /api/profiles`, `PUT/DELETE
  /api/profiles/:id`, `POST /api/profiles/:id/duplicate`) est restreint au loopback
  (= la fenêtre Electron).

---

## 8. Sécurité LAN

Modèle de menace assumé : **salle de compétition, routeur wifi dédié, aucune donnée
sensible** (noms, clubs, licences et notes — informations publiques d'une compétition
fédérale affichées à l'écran public). L'objectif est d'empêcher les erreurs et les
curieux, pas un attaquant : aucune crypto d'authentification forte n'est justifiée.

1. **Bind `0.0.0.0`**, port 8420 (repli 8421–8430). Obligatoire pour les tablettes ;
   la règle pare-feu Windows est posée par l'installeur NSIS et vérifiée par
   `/api/health?selftest=1` (Phase 7).
2. **CORS et upgrade WS restreints aux plages IP privées.** Middleware sur toutes les
   routes + vérification à l'upgrade `/ws` : si un en-tête `Origin` est présent, son
   hôte doit être une IP littérale privée (`10/8`, `172.16/12`, `192.168/16`,
   `127/8`, `169.254/16`) ou `localhost`, sinon `403`. L'en-tête `Host` doit lui aussi
   être une IP privée littérale (ou `localhost`) : combiné aux IP littérales dans les
   URLs, cela neutralise le DNS rebinding — la seule attaque réaliste contre un serveur
   HTTP local (une page web malveillante ouverte ailleurs qui tenterait de piloter le
   serveur via un nom DNS piégé).
3. **Tokens de slot** (§2.4) : garantissent qu'un slot de juge n'est piloté que par la
   tablette qui l'a réclamé (code d'accès requis au premier appairage). `FREE_SLOT` et
   `force` gèrent les remplacements, toujours tracés dans le journal.
4. **Pas de HTTPS — choix délibéré et définitif pour la v1** : pas d'autorité de
   certification joignable hors ligne ; un certificat auto-signé déclencherait sur
   chaque tablette des avertissements navigateur bien plus bloquants pour des bénévoles
   que le HTTP en clair sur un LAN fermé.
   **Conséquence documentée** : `http://<IP>` n'est pas un *secure context* → l'API
   **Screen Wake Lock est indisponible** (comme Service Workers, getUserMedia,
   clipboard async). Les écrans de tablette **vont se verrouiller** et les WebSockets
   mourront (souvent sans `close` sur iOS).
   **Parade opérationnelle imposée** (pas de hack anti-veille type vidéo muette en v1 —
   fiabilité incertaine, batterie sacrifiée) :
   - procédure de préparation des tablettes (guide Phase 7 + rappel dans l'UI juge) :
     **délai de veille réglé à 15–30 min, tablettes en charge**, optimisation batterie
     du navigateur désactivée (Android) ;
   - côté logiciel : reconnexion agressive sur réveil + outbox + snapshot (§5) — la
     veille est traitée comme un événement **nominal**, jamais comme une panne.
5. **État diffusé identique à tous** (§3.1) : les brouillons des juges transitent vers
   tous les clients ; c'est accepté (LAN fermé, enjeu nul) et compensé par la discipline
   UI (DESIGN.md : un juge ne voit jamais les saisies d'un autre à l'écran). Les seuls
   secrets (tokens, code d'accès) ne sont **jamais** dans `CompetitionState`.
6. **Écran public** : lecture seule par construction (toute `CMD` du rôle `public` →
   `ROLE_FORBIDDEN`), aucune authentification requise.

---

## 9. Scénarios de référence (tests de contrat de la Phase 2)

Conventions : `S` = serveur ; `T` = client table ; `J2` = client du slot `judge-2` ;
`P` = client président ; `PU` = écran public ; `ALL` = broadcast à tous les clients
connectés. Les champs non discriminants (`serverTimeMs`, contenus d'état non cités) sont
omis ; `state:{…}` note un état complet dont on n'affiche que les assertions utiles.
Chaque scénario est un test G2 : les assertions en fin de scénario sont **exécutables**.

### PS-1 — Appairage nominal d'un juge par QR code

Préambule : compétition kata créée, profil assigné, `judgesCount: 3`, aucun slot lié.
```
J2 : GET http://192.168.8.10:8420/j?code=K7WM4P            → 200 (app)
J2→S  ws open /ws
J2→S  {type:'HELLO', protocolVersion:1, role:'judge', accessCode:'K7WM4P'}
S→J2  {type:'WELCOME', token:'a1b2…', role:'judge', slotId:null, revision:12, state:{…}}
      # UI : écran de choix de slot (slots 1..3, tous libres)
J2→S  {type:'CMD', cmdId:'c-01', cmd:{kind:'CLAIM_SLOT', slotId:'judge-2', displayName:'Camille'}}
S→J2  {type:'ACK', cmdId:'c-01', revision:13}
S→ALL {type:'STATE', revision:13, state:{slots:[…,{slotId:'judge-2', claimed:true,
       displayName:'Camille', connected:true},…]}}
```
Assertions : le fichier de session contient la liaison (`judge-2`, token `a1b2…`) ;
l'écran table montre « Juge 2 — Camille — en ligne » ; `localStorage['kcsl:token']`
vaut `a1b2…`.

### PS-2 — Saisie kata run 1 avec undo

Préambule : run1 `running`, passage `p-run1-alice` `running`, J2 lié et connecté.
```
J2→S  {type:'CMD', cmdId:'c-10', cmd:{kind:'SUBMIT_DEDUCTION', passageId:'p-run1-alice',
       cellId:'cell2', passIndex:1, criterionId:'form'}}                  # -1.5 (profil)
S→J2  {type:'ACK', cmdId:'c-10', revision:41}
S→ALL {type:'STATE', revision:41, state:{scoresheets:[{judgeSlotId:'judge-2',
       passageId:'p-run1-alice', status:'draft', deductions:[{id:'d1', cellId:'cell2',
       passIndex:1, criterionId:'form', value:-1.5}]}]}}
J2→S  {type:'CMD', cmdId:'c-11', cmd:{kind:'SUBMIT_DEDUCTION', passageId:'p-run1-alice',
       cellId:'cell2', passIndex:2, criterionId:'posture'}}               # -0.5
S→J2  {type:'ACK', cmdId:'c-11', revision:42}
S→ALL {type:'STATE', revision:42, …}                       # 2 deductions
J2→S  {type:'CMD', cmdId:'c-12', cmd:{kind:'UNDO_LAST_DEDUCTION', passageId:'p-run1-alice'}}
S→J2  {type:'ACK', cmdId:'c-12', revision:43}
S→ALL {type:'STATE', revision:43, …}                       # back to 1 deduction (d1 only)
J2→S  {type:'CMD', cmdId:'c-13', cmd:{kind:'UNDO_LAST_DEDUCTION', passageId:'p-run1-alice'}}
S→J2  {type:'ACK', cmdId:'c-13', revision:44}              # removes d1
J2→S  {type:'CMD', cmdId:'c-14', cmd:{kind:'UNDO_LAST_DEDUCTION', passageId:'p-run1-alice'}}
S→J2  {type:'ERROR', cmdId:'c-14', code:'NOTHING_TO_UNDO', message:'Aucun retrait à annuler.'}
```
Assertions : la feuille finit avec 0 retrait ; `revision` finale 44 (l'ERROR n'a pas
incrémenté) ; le journal contient exactement 4 lignes (c-10..c-13), pas c-14.

### PS-3 — Coupure wifi pendant la saisie, rejeu outbox sans doublon

Préambule : suite de PS-2 ; passage toujours `running`.
```
J2 : action UI « retrait trajectoire, cellule 3, passe 0 »
J2 : outbox += {cmdId:'c-20', cmd:{kind:'SUBMIT_DEDUCTION', passageId:'p-run1-alice',
     cellId:'cell3', passIndex:0, criterionId:'bladePath'}, queuedAtMs, attempts:1}
J2→S  {type:'CMD', cmdId:'c-20', cmd:{…}}
S     applique (revision 45), persiste, MAIS le wifi tombe : ACK jamais reçu par J2
S→ALL {type:'STATE', revision:45, …}                       # J2 ne le reçoit pas non plus
S     close détecté → slots['judge-2'].connected=false → revision 46 → STATE aux autres
J2 : bannière « Hors ligne — vos saisies sont conservées (1) » ; c-20 reste en outbox
J2 : backoff 0 s→1 s→2 s… ; écran déverrouillé → visibilitychange → tentative immédiate
J2→S  ws open + {type:'HELLO', protocolVersion:1, role:'judge', token:'a1b2…'}
S→J2  {type:'WELCOME', token:'a1b2…', slotId:'judge-2', revision:47, state:{…}}
      # 47 = présence redevenue connected:true ; le snapshot CONTIENT déjà le retrait c-20
J2→S  {type:'CMD', cmdId:'c-20', cmd:{…}}                  # rejeu outbox, même cmdId
S     cmdId 'c-20' ∈ LRU → dédup
S→J2  {type:'ACK', cmdId:'c-20', revision:47}              # re-ACK, PAS de ré-application
J2 : outbox vide ; bannière « Reconnecté »
```
Assertions : la feuille contient **exactement un** retrait `cell3/pass 0` (pas deux) ;
aucune nouvelle ligne de journal au rejeu ; `revision` inchangée par le rejeu (47).

### PS-4 — Changement de tablette d'un juge

Préambule : `judge-3` lié au token `t-old` (tablette A, batterie morte, hors ligne),
feuille draft avec 2 retraits.
```
B→S   ws open + {type:'HELLO', protocolVersion:1, role:'judge', accessCode:'K7WM4P'}
S→B   {type:'WELCOME', token:'t-new', slotId:null, revision:60, state:{…}}
      # UI : judge-3 affiché « occupé — hors ligne depuis 00:02:41 »
B→S   {type:'CMD', cmdId:'c-30', cmd:{kind:'CLAIM_SLOT', slotId:'judge-3'}}
S→B   {type:'ERROR', cmdId:'c-30', code:'SLOT_TAKEN', message:'Slot occupé par « Maxime »
       (hors ligne). Voulez-vous le reprendre ?'}
B→S   {type:'CMD', cmdId:'c-31', cmd:{kind:'CLAIM_SLOT', slotId:'judge-3',
       displayName:'Maxime', force:true}}
S     remplace la liaison : t-old invalidé (tablette A fermée si encore ouverte,
      avec ERROR SLOT_REVOKED)
S→B   {type:'ACK', cmdId:'c-31', revision:61}
S→ALL {type:'STATE', revision:61, …}                       # judge-3 connected:true
      # B affiche la feuille draft du slot : les 2 retraits sont là (feuille liée au slot)
A→S   (si la tablette A ressuscite) {type:'HELLO', …, token:'t-old'}
S→A   {type:'ERROR', code:'INVALID_TOKEN', message:'Session expirée — scannez le QR code.'}
```
Assertions : un seul binding pour `judge-3` (token `t-new`) ; la feuille draft est
intacte ; la tablette A ne peut plus émettre de commande sur le slot.

### PS-5 — Carton proposé par la table → validé par le président (kata)

Préambule : mode kata (les cartons du profil kata ont `requiresVote: false` → voie
P1, sans vote), passage `p-run1-bruno` `done`, président lié/connecté.
```
T→S   {type:'CMD', cmdId:'c-40', cmd:{kind:'PROPOSE_CARD', entityId:'bruno',
       passageId:'p-run1-bruno', card:'red', reasonCode:'overDurationCard', count:2,
       note:'19 s de dépassement'}}   # suggestion issue de timePenaltySuggestion
S→T   {type:'ACK', cmdId:'c-40', revision:80}
S→ALL {type:'STATE', revision:80, state:{penalties:[{id:'pe1', kind:'card', card:'red',
       status:'proposed', origin:'table', count:2, …}]}}
      # écran président : file « à valider » affiche la proposition
P→S   {type:'CMD', cmdId:'c-41', cmd:{kind:'RESOLVE_PROPOSAL', proposalId:'pe1',
       decision:'validated'}}
S→P   {type:'ACK', cmdId:'c-41', revision:81}
S→ALL {type:'STATE', revision:81, state:{penalties:[{id:'pe1', status:'validated',
       resolvedAtMs:…}]}}
```
Assertions : le moteur de calcul (shared) appliqué à cet état produit −1 × 2 sur la note
finale /20 de Bruno (valeurs du profil) ; le journal contient c-40 puis c-41 ; un
`RESOLVE_PROPOSAL` rejoué (même cmdId) est dédupliqué.

### PS-6 — Vote choré (carton vert) avec un juge déconnecté

Préambule : mode choré, `judgesCount:5`, slots judge-1..5 liés, `judge-4` **hors
ligne** ; président lié ; `vote.presidentVotes:false` (défaut) → électorat = les 5
slots juges liés ; majorité stricte = 3 « pour » (3 > floor(5/2) = 2). Passage
`p-run1-teamAlpha` `done`.
```
T→S   {type:'CMD', cmdId:'c-50', cmd:{kind:'OPEN_VOTE',
       subject:{kind:'greenCard', passageId:'p-run1-teamAlpha'}}}
S→T   {type:'ACK', cmdId:'c-50', revision:90}
S→ALL {type:'STATE', revision:90, state:{votes:[{id:'v1', status:'open',
       electorate:['judge-1','judge-2','judge-3','judge-4','judge-5'],
       ballots:{}}]}}
J1→S  {type:'CMD', cmdId:'c-51', cmd:{kind:'CAST_VOTE', voteId:'v1', choice:'for'}}
S→ALL STATE revision 91   # ballots: {judge-1:'for'}
J2→S  CAST_VOTE 'for'   → STATE 92
J3→S  CAST_VOTE 'for'   → STATE 93
J5→S  CAST_VOTE 'against' → STATE 94
      # 3 for / 1 against / judge-4 silencieux — pas d'auto-clôture
P→S   {type:'CMD', cmdId:'c-56', cmd:{kind:'CLOSE_VOTE', voteId:'v1'}}
S     count(for)=3 > floor(5/2)=2 → accepted → PenaltyEntry green créée en
      'awaiting-president' (origin:'vote') — rien ne s'applique sans validation (§6.2)
S→P   {type:'ACK', cmdId:'c-56', revision:95}
S→ALL {type:'STATE', revision:95, state:{votes:[{id:'v1', status:'closed',
       closedReason:'president', result:'accepted'}], penalties:[{id:'pe9',
       kind:'card', card:'green', status:'awaiting-president', origin:'vote', …}]}}
P→S   {type:'CMD', cmdId:'c-57', cmd:{kind:'RESOLVE_PROPOSAL', proposalId:'pe9',
       decision:'validated'}}
S→P   {type:'ACK', cmdId:'c-57', revision:96}
S→ALL {type:'STATE', revision:96, state:{penalties:[{id:'pe9', status:'validated',
       resolvedAtMs:…}]}}
J4→S  (reconnexion tardive, outbox) CAST_VOTE v1 'for'
S→J4  {type:'ERROR', code:'VOTE_NOT_OPEN', message:'Le vote est clos.'}   # outbox purge
```
Assertions : bonification +0,5 présente pour teamAlpha (votée-acceptée PUIS validée
président) ; le bulletin tardif de judge-4 n'a rien modifié ; un seul vote dans
l'historique, `result:'accepted'`.

### PS-7 — Correction post-validation par la table (auditée)

Préambule : feuille (judge-2, `p-run2-alice`) `validated` ; la table découvre une
erreur de saisie (fluidité cellule 5 : 7 au lieu de 9, constat du DT).
```
J2→S  {type:'CMD', cmdId:'c-60', cmd:{kind:'SET_ENGAGEMENT_SCORE',
       passageId:'p-run2-alice', cellId:'cell5', criterionId:'fluidity', value:8}}
S→J2  {type:'ERROR', cmdId:'c-60', code:'SHEET_VALIDATED',
       message:'Feuille validée — seule la table de marque peut corriger.'}
T→S   {type:'CMD', cmdId:'c-61', cmd:{kind:'CORRECT_SCORE', judgeSlotId:'judge-2',
       passageId:'p-run2-alice', patch:{op:'SET_ENGAGEMENT', cellId:'cell5',
       criterionId:'fluidity', value:9}, reason:'Erreur de saisie constatée avec le juge 2
       et le DT — 9 annoncé oralement.'}}
S→T   {type:'ACK', cmdId:'c-61', revision:112}
S→ALL {type:'STATE', revision:112, state:{scoresheets:[{judgeSlotId:'judge-2',
       passageId:'p-run2-alice', status:'validated', engagement:[…{cellId:'cell5',
       criterionId:'fluidity', value:9}…]}], corrections:[{id:'corr1',
       judgeSlotId:'judge-2', passageId:'p-run2-alice', patch:{…}, reason:'…'}]}}
```
Assertions : la feuille reste `validated` ; `corrections` contient l'entrée avec la
raison ; la ligne de journal de c-61 contient le patch complet (journal = audit) ;
l'UI table « journal d'audit » l'affiche.

### PS-8 — Crash serveur pendant une écriture, puis reprise

Préambule : compétition en cours, `revision:130` en mémoire, J1..J3 connectés.
```
T→S   {type:'CMD', cmdId:'c-70', cmd:{kind:'END_PASSAGE', passageId:'p-run1-chloe'}}
S     applique (revision 131) ; append journal + fsync OK ;
      *** kill -9 pendant l'écriture du snapshot (fichier .tmp partiel) ***
      # clients : plus de PING → watchdogs 12 s → reconnexions en backoff (échec, retry)
S     redémarrage (relance manuelle ou service) :
      1. snapshot competition-<id>.json : le rename atomique n'ayant pas eu lieu,
         l'original est INTACT à revision 130 ; le .tmp orphelin est supprimé
      2. rejeu du journal : lignes revision > 130 → c-70 ré-appliqué → revision 131
      3. LRU cmdId reconstruit (contient c-70) ; session file relu (bindings) ;
         server-session.json relu (accessCode)
J1→S  (backoff suivant) ws open + {type:'HELLO', role:'judge', token:'t-j1'}
S→J1  {type:'WELCOME', token:'t-j1', slotId:'judge-1', revision:132, state:{…}}
      # 132 = présence J1 ; le WELCOME réinitialise la base de revision du client (§5.5)
      # passage p-run1-chloe bien 'done' : la commande a survécu au crash
T→S   (reconnexion, rejeu outbox) {type:'CMD', cmdId:'c-70', cmd:{kind:'END_PASSAGE', …}}
S→T   {type:'ACK', cmdId:'c-70', revision:132}             # dédup post-crash : re-ACK à la
      # revision courante — aucune ré-application, aucun broadcast
```
Assertions : après reprise, `p-run1-chloe.status === 'done'` et `endedAtMs` identique à
la valeur d'avant crash — le rejeu applique la commande journalisée avec l'`atMs` de sa
ligne de journal (champ inclus à cette fin, §1.3), jamais l'heure du redémarrage ; le
réducteur étant déterministe, l'état reconstruit est identique à celui d'avant crash ;
aucun doublon d'événement ; l'écran « Reprendre la compétition en cours » est apparu au
démarrage (agent.md §4.3).

---

*Fin de PROTOCOL.md. Toute évolution du protocole passe par : bump de
`PROTOCOL_VERSION`, mise à jour de ce document, mise à jour des schémas Zod, et mise à
jour des scénarios PS-* (qui restent la définition exécutable du contrat).*
