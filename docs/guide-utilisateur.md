# Guide utilisateur — Kata · Chorégraphie

Ce guide accompagne la version 0.1.0 de l’application. Elle fonctionne sans internet :
le PC de la table de marque et les tablettes communiquent uniquement sur le réseau Wi-Fi
local de la salle.

## 1. Installer sur le PC de la table

### Windows 10 ou 11

1. Téléchargez `Kata-Choregraphie-SL-Setup-0.1.0-x64.exe`.
2. Double-cliquez sur le fichier et acceptez la demande Windows.
3. Suivez l’assistant. L’installation ajoute automatiquement au pare-feu Windows la règle
   nécessaire sur le réseau privé, pour les ports 8420 à 8430.
4. Lancez **Kata-Choregraphie-SL** depuis le menu Démarrer.

La version `Kata-Choregraphie-SL-Portable-0.1.0-x64.exe` peut être lancée sans installation.
Si Windows demande une autorisation réseau au premier démarrage, cochez **Réseaux privés**
puis choisissez **Autoriser l’accès**.

### Linux Ubuntu LTS

- AppImage : rendez le fichier exécutable dans ses propriétés, puis double-cliquez dessus.
- Debian/Ubuntu : installez le fichier `.deb`, puis ouvrez **Kata-Choregraphie-SL** depuis
  le menu des applications.

## 2. Préparer la salle avant l’arrivée du jury

1. Branchez le routeur Wi-Fi dédié. Aucune connexion internet n’est nécessaire.
2. Connectez le PC et toutes les tablettes au même nom de réseau.
3. Dans Windows, ouvrez **Paramètres → Réseau et Internet → Wi-Fi → Propriétés** et vérifiez
   que le profil est **Réseau privé**.
4. Sur chaque tablette, réglez la mise en veille sur **15 à 30 minutes**.
5. Laissez les tablettes **en charge** pendant l’épreuve.
6. Sur Android, désactivez l’optimisation batterie pour le navigateur utilisé.
7. Dans un routeur ou un point d’accès, désactivez « Isolation AP », « Client isolation »
   et le mode réseau invités : ces options empêchent les appareils de se parler.

## 3. Créer ou reprendre une compétition

Au démarrage, l’application propose en priorité **Reprendre la compétition en cours** si
un état existe. Utilisez ce bouton après une fermeture ou un redémarrage imprévu : les
passages, feuilles, corrections et l’ordre de passage sont restaurés.

Pour une nouvelle compétition, choisissez **Nouvelle compétition**, renseignez le mode,
la catégorie, la date et le nombre de juges, puis assignez le règlement de la saison.

![Écran de préparation](gates/g3/profile-editor.png)

## 4. Connecter les juges

1. Dans le menu **Jour J**, ouvrez **Appairage**.
2. Faites scanner le grand QR code par chaque juge. En secours, la personne peut saisir
   l’adresse affichée puis le code à six caractères.
3. Chaque juge choisit sa place ; le président choisit **Président**.
4. Avant de commencer, vérifiez que toutes les places sont marquées **Pris** et connectées.

![Écran QR et présence du jury](gates/g7/pairing.png)

Le bouton **Libérer** révoque une tablette remplacée sans supprimer ses notes. Le bouton
**Régénérer le code** bloque l’ancien code, mais les tablettes déjà appairées restent
connectées.

## 5. En cas de coupure ou de crash

- Une tablette hors ligne conserve ses saisies et les renvoie dans l’ordre dès son retour.
- Après une mise en veille, revenez simplement au navigateur : la reconnexion est
  automatique.
- Si l’application PC s’arrête, relancez-la puis choisissez **Reprendre**. Les tablettes
  déjà appairées se rattachent avec leur place précédente.
- Ne créez pas une nouvelle compétition pour résoudre une coupure réseau.

## 6. Si une tablette ne se connecte pas

L’écran d’appairage lance lui-même un test réseau. En cas d’échec, ouvrez le lien
**Aide pare-feu et Wi-Fi**, puis contrôlez le profil privé Windows, la règle pare-feu et
l’isolation AP.

![Aide réseau intégrée](gates/g7/network-help.png)

Vous pouvez également essayer l’adresse affichée sous le QR dans le navigateur de la
tablette. Elle doit commencer par `http://` et finir par `/j`.

## 7. Fin de compétition et exports

Dans **Résultats**, vérifiez le classement et les statuts. Dans **Exports**, téléchargez
les fichiers requis (`.fff`, XML FFE, `.xlsx`, PDF et JSON national). Conservez aussi le
PDF du classement et le journal d’audit avec les documents de l’épreuve.
