import { APP_NAME } from "@kcsl/shared/app";

import { TableApp } from "./TableApp";
import { TabletApp } from "./TabletApp";
import { PublicApp } from "./PublicApp";
import { NetworkHelp } from "./NetworkHelp";

const surfaceLabels: Record<string, string> = {
  "/j": "Juge",
  "/judge": "Juge",
  "/president": "Président du jury",
  "/public": "Écran public",
  "/table": "Table de marque",
};

export function App(): React.JSX.Element {
  if (window.location.pathname === "/table") {
    return <TableApp />;
  }
  if (["/j", "/judge", "/president"].includes(window.location.pathname)) {
    return <TabletApp />;
  }
  if (window.location.pathname === "/public") {
    return <PublicApp />;
  }
  if (window.location.pathname === "/help/network") {
    return <NetworkHelp />;
  }
  const surfaceLabel =
    surfaceLabels[window.location.pathname] ?? "Table de marque";

  return (
    <div className="foundation-shell">
      <header className="foundation-header">
        <p className="foundation-product">{APP_NAME}</p>
        <h1 data-testid="foundation-title">Kata · Chorégraphie</h1>
        <p className="foundation-surface">{surfaceLabel}</p>
      </header>

      <main className="foundation-card">
        <p className="foundation-kicker">Application locale</p>
        <h2>Le poste d’arbitrage est prêt</h2>
        <p>
          Cette première version vérifie le démarrage du poste depuis le PC et
          son fonctionnement sans connexion internet.
        </p>
        <dl className="foundation-status" aria-label="État des fondations">
          <div>
            <dt>Application</dt>
            <dd>Chargée depuis ce PC</dd>
          </div>
          <div>
            <dt>Connexion internet</dt>
            <dd>Non requise</dd>
          </div>
          <div>
            <dt>Surface</dt>
            <dd>{surfaceLabel}</dd>
          </div>
        </dl>
      </main>

      <footer>Sabre laser · Arbitrage FFE</footer>
    </div>
  );
}
