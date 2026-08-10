# Guide utilisateur — Kata · Chorégraphie

Ce guide est écrit pour la bénévole qui tient la table de marque. L’application fonctionne
sans internet : le PC et les tablettes communiquent uniquement par le routeur Wi-Fi local de
la salle.

> Important : faites une répétition complète avant le jour J. Gardez une copie des exports et
> du dossier de sauvegarde à la fin de l’épreuve.

## 1. Installer l’application

### Windows 10 ou 11 — installation recommandée

1. Copiez `Kata-Choregraphie-SL-Setup-0.1.0-x64.exe` sur le PC de la table.
2. Double-cliquez dessus, acceptez la demande Windows, puis suivez l’assistant.
3. L’installateur doit ajouter la règle pare-feu privée pour les ports 8420 à 8430.
4. Lancez **Kata-Choregraphie-SL** depuis le menu Démarrer.

La variante `Kata-Choregraphie-SL-Portable-0.1.0-x64.exe` ne s’installe pas et démarre sans
droits administrateur. Si Windows demande une autorisation réseau, cochez seulement
**Réseaux privés**, puis **Autoriser l’accès**.

### Linux

- AppImage : rendez le fichier exécutable dans ses propriétés, puis ouvrez-le.
- Debian ou Ubuntu : installez le fichier `.deb`, puis ouvrez **Kata-Choregraphie-SL** dans le
  menu des applications.

## 2. Premier lancement

La première page propose **Nouvelle compétition**. Après une fermeture ou un incident, elle
propose en priorité **Reprendre la compétition en cours** : choisissez toujours **Reprendre**,
jamais une nouvelle compétition, pour retrouver l’épreuve commencée.

![Premier lancement du portable Windows](guide/01-accueil-portable-windows.png)

## 3. Préparer le routeur et les tablettes

Faites ces réglages avant l’arrivée du jury :

1. Branchez le routeur Wi-Fi dédié sur secteur. Internet n’est pas nécessaire.
2. Donnez au réseau un nom facile à reconnaître et un mot de passe simple à dicter.
3. Désactivez **Isolation AP**, **Client isolation** et le **réseau invités** dans le routeur.
4. Connectez le PC et les six tablettes au même réseau.
5. Sous Windows, ouvrez **Paramètres → Réseau et Internet → Wi-Fi/Ethernet → Propriétés** et
   choisissez **Réseau privé**.
6. Sur chaque tablette, réglez la mise en veille sur 15 à 30 minutes.
7. Chargez toutes les tablettes à 100 %, branchez-les pendant l’épreuve et gardez au moins un
   chargeur de secours.
8. Désactivez le mode économie d’énergie. Sur Android, désactivez aussi l’optimisation batterie
   du navigateur.
9. Fermez les onglets inutiles et ouvrez un seul onglet de l’application par tablette.

## 4. Préparer la compétition

1. Cliquez sur **Nouvelle compétition** et renseignez nom, mode, catégorie, niveau, date et
   nombre de juges.
2. Dans **Règlements**, assignez le profil de la saison. Ne modifiez pas un profil officiel le
   jour de l’épreuve ; utilisez une copie préparée à l’avance si nécessaire. Pour créer votre
   règlement, cliquez sur **Dupliquer pour la saison suivante**, puis réglez les catégories, le
   nombre de cellules ou phrases, les passes, les critères, leurs points, les durées, le jury,
   les sanctions, les votes et les départages. Enregistrez, puis assignez cette copie à la
   compétition. La FFE ou l'organisateur choisit ces valeurs : l'application ne demande aucune
   confirmation externe.
3. Dans **Participants**, importez le fichier `.fff` en kata ou le CSV en chorégraphie. Lisez
   le rapport des lignes ignorées et corrigez-les avant de continuer.
4. Vérifiez chaque participant, équipe, statut et projet chorégraphique.
5. Dans **Ordres de passage**, effectuez le tirage puis contrôlez les deux passages kata.
6. Vérifiez que l’état en haut de l’écran indique **Enregistré**.

![Éditeur réel d'un règlement personnalisable](gates/g3/profile-editor.png)

## 5. Connecter les juges et le président

1. Ouvrez **Jour J → Appairage**.
2. Faites scanner le QR à chaque tablette. En secours, saisissez l’adresse affichée en entier
   dans la barre d’adresse du navigateur, puis le code à six caractères.
3. Chaque juge choisit sa place. Le président choisit **Président**.
4. Vérifiez les prénoms et attendez que toutes les places soient connectées avant le premier
   passage.

![QR d’appairage servi par l’application packagée](guide/02-appairage-qr-lan.png)

![Adresse LAN et code de secours](guide/03-adresse-code-appairage.png)

Le bouton **Libérer** remplace une tablette sans effacer la feuille de sa place. Le bouton
**Régénérer le code** invalide uniquement le code d’entrée ; les tablettes déjà appairées
restent connectées.

## 6. Dérouler la compétition

Pour chaque passage :

1. La table choisit le passage et clique sur **Lancer le passage**.
2. Les juges vérifient le bon compétiteur ou la bonne équipe avant de saisir.
3. Les juges saisissent leurs retraits ou notes, relisent, puis valident leur feuille.
4. Le président traite les cartons, propositions et votes affichés en attente.
5. La table ne termine le passage qu’après avoir contrôlé les feuilles attendues.
6. Dans **Résultats**, contrôlez la note, le statut et le classement avant publication.
7. Si une correction est indispensable, saisissez un motif précis : elle restera dans le
   journal d’audit.
8. À la fin, ouvrez **Exports** et enregistrez les formats nécessaires ainsi que le PDF du
   classement. Conservez aussi le journal d’audit.

## 7. Si une tablette se déconnecte

1. Ne rechargez pas la page et ne changez pas de place immédiatement.
2. Vérifiez que la tablette n’est pas en veille et qu’elle est toujours sur le Wi-Fi du
   routeur.
3. Les saisies faites avec la bannière **Hors ligne** restent en attente et repartent dans
   l’ordre à la reconnexion. Attendez que le compteur revienne à zéro.
4. Si la tablette est inutilisable, prenez une tablette de secours, ouvrez le QR, choisissez la
   même place avec la reprise forcée, puis confirmez côté table. La feuille déjà saisie reste
   attachée à la place.
5. Ne créez jamais une nouvelle compétition pour résoudre une coupure.

## 8. Si aucune tablette ne se connecte

L’écran d’appairage lance un auto-test. Ouvrez **Aide pare-feu et Wi-Fi**, puis contrôlez le
réseau privé Windows, la règle pare-feu, le même nom de Wi-Fi et l’absence d’isolation des
clients. Essayez ensuite l’adresse affichée sous le QR, qui doit commencer par `http://` et se
terminer par `/j`.

![Aide réseau intégrée de l’application packagée](guide/04-aide-reseau.png)

## 9. Si l’application PC s’arrête

1. Relancez l’application.
2. Cliquez sur **Reprendre la compétition en cours**.
3. Attendez la reconnexion automatique des tablettes et le retour à zéro des saisies en
   attente.
4. Contrôlez le dernier passage et les dernières feuilles avant de reprendre l’épreuve.

## 10. Où sont les sauvegardes ?

L’application enregistre automatiquement après chaque action acceptée.

- Windows, installateur ou portable :
  `%APPDATA%\kata-choregraphie-sl\competitions`
- Linux : `~/.config/kata-choregraphie-sl/competitions`

Sous Windows, copiez le premier chemin dans la barre d’adresse de l’Explorateur. Fermez
l’application avant de copier le dossier entier vers une clé USB. Ne modifiez jamais les
fichiers JSON ou JSONL à la main. Les fichiers principaux sont :

- `competition-….json` : état courant de chaque compétition ;
- `events-….jsonl` : journal des actions ;
- `current.json` : compétition proposée à la reprise ;
- `server-session.json` : appairages et déduplication ;
- `profile-….json` : profils de règlement personnalisés.

Les captures réseau ont été prises le 10 août 2026 depuis le portable Windows 0.1.0 packagé.
La capture de l'éditeur provient du bundle de production exécuté par la recette E2E. Aucune
capture ne vient du serveur Vite de développement.
