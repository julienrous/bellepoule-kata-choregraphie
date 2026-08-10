# Gate G2 — serveur et protocole

Date : 10 août 2026  
Résultat automatisé : **PASS**

## Exécution

Commande : `npm run test:contract`

- 10 fichiers de contrat exécutés ;
- 17 tests passés ;
- zéro test ignoré, désactivé ou marqué `todo` ;
- huit scénarios normatifs PS-1 à PS-8, chacun dans son propre fichier.

## Scénarios PS-1 à PS-8

| ID       | Preuve principale                                                         | Résultat |
| -------- | ------------------------------------------------------------------------- | -------- |
| G2-PS-01 | appairage QR, `WELCOME`, prise du slot et liaison persistée               | PASS     |
| G2-PS-02 | saisie kata, undo, révision et journal exacts                             | PASS     |
| G2-PS-03 | coupure, rejeu FIFO et déduplication                                      | PASS     |
| G2-PS-04 | reprise forcée d'un slot, révocation du premier token, brouillon conservé | PASS     |
| G2-PS-05 | carton proposé, validation présidentielle et rejeu idempotent             | PASS     |
| G2-PS-06 | vote vert avec juge déconnecté et bulletin tardif purgé                   | PASS     |
| G2-PS-07 | correction post-validation avec motif dans l'audit                        | PASS     |
| G2-PS-08 | crash au milieu du snapshot, purge du `.tmp`, reprise par le journal      | PASS     |

## Contrats serveur

Les tests serveur complémentaires prouvent :

- validation Zod stricte des 44 commandes et des messages client, y compris l'index zéro de
  la première phrase ;
- authentification, version de protocole et ordre `ACK` puis `STATE` ;
- matrice exhaustive des 44 commandes pour les rôles table, juge, président et public ;
- rejet des origines étrangères et lecture seule du rôle public ;
- `RESYNC` envoyé au seul demandeur ;
- heartbeat avec fermeture d'un client sans `PONG` ;
- LRU persistant et borné aux 2 000 derniers `cmdId` ;
- rejeu du journal si le snapshot est absent, ancien ou corrompu ;
- traitement strictement séquentiel des messages d'une même connexion WebSocket.

Les invariants fonctionnels associés (chronos, votes, démo, adaptation état/moteur,
complétude des feuilles, sanction temporelle unique) restent également couverts par les 49
tests unitaires des phases 3 à 7 et par les scénarios E2E G4 à G7.

## Durabilité

Une commande acceptée est écrite dans le journal avec l'état résultant et synchronisée avant
l'acquittement. Le snapshot est remplacé atomiquement ; s'il est interrompu, la dernière ligne
complète du journal permet la reprise. Les identifiants de commande sont reconstruits depuis le
journal, ce qui empêche une seconde application après perte de l'ACK.

## Réserve manuelle

Ce gate automatisé ne remplace pas la répétition physique avec routeur et tablettes ni le test
de panne électrique réelle. Ces essais restent dans la check-list de recette finale.
