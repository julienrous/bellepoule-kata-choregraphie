# Kata-Choregraphie-SL

Kata-Choregraphie-SL est le logiciel hors ligne de la FFE destiné à l’arbitrage des
épreuves techniques de kata et des combats chorégraphiés de sabre laser. Le PC de la
table de marque héberge l’application Electron et sert les futures interfaces des juges,
du président du jury et de l’écran public sur le réseau local de la salle.

La Phase 0 fournit les fondations techniques : monorepo TypeScript strict, serveur HTTP
local avec repli de port, page React servie par Express et coquille Electron sans
`file://`.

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

La fenêtre Electron ouvre `http://127.0.0.1:8420/table`. Si le port 8420 est occupé, le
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

## Structure

- `packages/shared` : types partagés et futur moteur de notation pur
- `packages/server` : serveur Express et future autorité de compétition
- `packages/frontend` : application React unique pour toutes les surfaces
- `packages/desktop` : coquille Electron minimale
