# Rapport Gate G7 — Packaging & durcissement

Date d’exécution : 2026-08-10

Branche : `agent/phase-7-packaging-hardening`

Version : `0.1.0`

## 1. Résultat du gate

### Suite complète G0 → G7

Commande :

```powershell
npm run gate
```

Résultat mesuré :

- lint ESLint et format Prettier : verts ;
- typecheck strict des quatre workspaces : vert ;
- unitaires : **12 fichiers, 46 tests passés** ;
- contrats : **1 fichier, 2 tests passés** ;
- Playwright : **22 tests passés** en 1,0 minute ;
- durée totale du gate : **97,3 s**.

Les six scénarios G7 couvrent le QR et les slots, l’aide réseau en échec simulé, le focus
clavier, `prefers-reduced-motion`, les tailles tactiles, ainsi qu’un crash réel du serveur
avec saisie hors ligne puis rejeu de l’outbox après relance.

### CI multiplateforme

Le run [CI 31392060463](https://github.com/julienrous/bellepoule-kata-choregraphie/actions/runs/31392060463)
est vert sur `ubuntu-latest` et `windows-latest`. Sur les deux systèmes, il valide le
smoke de développement, le gate complet, le build unpacked, le smoke de l’application
packagée et le scan d’absence de modules natifs.

### Packaging Windows local

Commande :

```powershell
npm run package:win
npm run check:packaged-no-native -- release/win-unpacked/resources/app.asar
$env:KCSL_EXECUTABLE = (Get-ChildItem release\*Portable*.exe | Select-Object -First 1).FullName
npm run smoke:release
```

Résultat mesuré :

- `Kata-Choregraphie-SL-Portable-0.1.0-x64.exe` : **96 192 916 octets** ;
- `Kata-Choregraphie-SL-Setup-0.1.0-x64.exe` : **96 405 964 octets** ;
- scan `app.asar` : **aucun module natif** ;
- smoke portable : `/api/health` et fenêtre Electron prêts en **16 561 ms**, sous la
  limite G7 de 30 s.

L’installateur NSIS est `perMachine` et élevé afin de poser la règle pare-feu privée TCP
8420–8430 ; la désinstallation retire cette règle.

### Packaging Linux

Le CI de branche a construit, démarré et scanné `linux-unpacked` sur Ubuntu. La
configuration de release produit en plus un AppImage x64 et un `.deb` x64 dans le job
Ubuntu de `.github/workflows/release.yml`, contrôle une taille supérieure à 50 Mio,
scanne `app.asar`, puis démarre l’AppImage sous `xvfb-run` et attend `/api/health` moins
de 30 s.

La tentative locale depuis Windows a construit `linux-unpacked`, dont le scan natif est
vert, puis AppImage s’est arrêté sur `EPERM` lors d’un lien symbolique Linux. Le workflow
de release n’est pas encore déclenchable manuellement depuis cette branche, car GitHub
exige que le fichier `workflow_dispatch` existe d’abord sur la branche par défaut. La
preuve des AppImage et `.deb` finaux sera donc produite après fusion ou par un tag `v*`.

### Captures

![Écran d’appairage QR](g7/pairing.png)

![Aide réseau française](g7/network-help.png)

## 2. ▸ How to activate

### Développement

```powershell
npm ci
npx playwright install chromium
npm run dev
```

1. Ouvrir `http://127.0.0.1:8420/table`.
2. Créer ou reprendre une compétition.
3. Dans la navigation **Jour J**, cliquer **Appairage**.
4. Scanner le QR ou saisir l’URL affichée et le code sur une tablette.
5. En cas d’alerte rouge, ouvrir **Aide pare-feu et Wi-Fi**.

### Artefacts Windows

```powershell
npm run package:win
```

Les fichiers versionnés sont créés dans `release/`. L’installateur demande une élévation
Windows pour installer l’application et sa règle pare-feu privée.

### Artefacts Linux

```bash
npm ci
npm run package:linux
```

Cette commande doit être exécutée sur Linux. Les tags `v*` et le déclenchement manuel du
workflow **Release desktop** produisent et téléversent les quatre artefacts.

## 3. ▸ What to test

1. Installer le NSIS sur Windows 10/11, ouvrir le pare-feu avancé et vérifier la règle
   **Kata-Choregraphie-SL**, profil privé, ports TCP 8420–8430. Depuis une tablette sur le
   même Wi-Fi, scanner le QR : succès si la page de choix du juge apparaît.
2. Sur Ubuntu LTS vierge, rendre l’AppImage exécutable puis double-cliquer : succès si la
   table s’ouvre et permet de lancer une démo sans terminal.
3. Avec un routeur sans internet, un PC et trois tablettes en charge, lancer 20 passages
   démo. Couper puis rétablir le Wi-Fi d’une tablette pendant une saisie : succès si la
   bannière annonce la conservation puis la reconnexion, sans perte ni doublon.
4. Lancer BellePoule Modern puis le portable G7 : succès si BellePoule reste sur 8066 et
   Kata · Chorégraphie sur 8420–8430.
5. Donner `docs/guide-utilisateur.md` à une personne non technicienne : succès si elle
   installe, prépare la veille 15–30 min, garde les tablettes en charge et rejoint le QR
   sans aide orale.

## 4. Vérifications manuelles et écarts

Les cinq vérifications physiques de TESTPLAN G7(b) nécessitent un Windows 10/11 réel avec
pare-feu, un Ubuntu LTS vierge, un routeur isolé, trois tablettes et BellePoule Modern.
Elles ne sont pas déclarées faites par les tests automatisés et restent à cocher sur le
matériel de l’organisation.

Aucun écart de code identifié par rapport aux spécifications G7. La validation physique
ci-dessus reste la condition finale de recette terrain.
