# Kata-Choregraphie-SL

Kata-Choregraphie-SL est le logiciel hors ligne de la FFE destiné à l’arbitrage des
épreuves techniques de kata et des combats chorégraphiés de sabre laser. Le PC de la
table de marque héberge l’application Electron et sert les futures interfaces des juges,
du président du jury et de l’écran public sur le réseau local de la salle.

La table de marque couvre désormais la préparation et la conduite d’une compétition :
profils de règlement, imports `.fff`/CSV, participants et équipes, ordres des deux
passages kata, chrono autoritaire, sanctions soumises au président, corrections tracées
et classement calculé depuis les feuilles validées. Elle fournit aussi les exports FFE,
Excel, PDF et JSON, un écran public projetable, le journal d’audit consultable et deux
compétitions de démonstration déterministes pour former le jury.

## Prérequis

- Windows 10/11 ou une distribution Linux récente
- Node.js 22 LTS
- npm 10

L’application finale ne demandera aucune connexion internet. Une connexion est encore
nécessaire au développement pour installer les dépendances npm.

## Installation

```powershell
npm ci
```

## Développement

```powershell
npm run dev
```

La fenêtre Electron ouvre `http://127.0.0.1:8420/table`. Cliquez sur « Nouvelle
compétition », renseignez l’épreuve, puis suivez la navigation Préparation → Conduite →
Résultats. L’écran de projection est disponible sur `http://127.0.0.1:8420/public` ;
les exports et le journal se trouvent dans la navigation « Jour J ». Si le port 8420 est occupé, le
serveur essaie successivement les ports 8421 à 8430. Les modifications du frontend sont
rechargées par Vite ; celles du serveur ou de la coquille redémarrent Electron.

## Vérification

```powershell
npx playwright install chromium
npm run gate
npm run build
```

`npm run gate` exécute le lint, le contrôle TypeScript, les tests unitaires, les tests de
contrat disponibles et les tests Playwright. `npm run build` produit ensuite une version
Electron non installable mais lançable dans `release/` pour la plateforme courante.

## Distribution desktop

Les quatre artefacts de livraison sont construits à chaque tag `v*` par
`.github/workflows/release.yml` : installateur NSIS et exécutable portable sous Windows,
AppImage et paquet `.deb` sous Linux.

```powershell
npm run package:win    # Windows : NSIS + portable
npm run package:linux  # Linux : AppImage + deb
```

Le [guide utilisateur](docs/guide-utilisateur.md) décrit l’installation, la préparation
du Wi-Fi et des tablettes, l’appairage QR et la reprise après incident.

## Structure

- `packages/shared` : types partagés, protocole et moteur de notation pur
- `packages/server` : serveur Express/WebSocket, autorité et persistance de compétition
- `packages/frontend` : application React unique pour toutes les surfaces
- `packages/desktop` : coquille Electron minimale
