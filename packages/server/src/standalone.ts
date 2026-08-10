import { startServer, type FrontendMode } from "./server.js";

const configuredMode = process.env.KCSL_FRONTEND_MODE;
const frontendMode: FrontendMode =
  configuredMode === "development" || configuredMode === "test"
    ? configuredMode
    : "static";
const configuredPort = Number(process.env.KCSL_PORT);
const port = Number.isInteger(configuredPort) ? configuredPort : undefined;

const runningServer = await startServer({
  frontendMode,
  ...(port === undefined ? {} : { startPort: port, endPort: port }),
  ...(process.env.KCSL_LAN_IP ? { lanIp: process.env.KCSL_LAN_IP } : {}),
});
console.log(`Serveur local disponible sur ${runningServer.origin}.`);

let shuttingDown = false;
async function shutdown(): Promise<void> {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  await runningServer.close();
  process.exitCode = 0;
}

process.once("SIGINT", () => {
  void shutdown();
});
process.once("SIGTERM", () => {
  void shutdown();
});
