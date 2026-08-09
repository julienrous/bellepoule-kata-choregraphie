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

## Code provenance

Aucun code de BellePoule Modern ou d’un autre projet n’a été copié ou adapté en Phase 0.
