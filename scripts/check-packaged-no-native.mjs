import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";

const require = createRequire(import.meta.url);
const { listPackage } = require("@electron/asar");
const archiveArgument = process.argv[2];
if (!archiveArgument) {
  throw new Error("Usage: check-packaged-no-native.mjs <resources/app.asar>");
}
const archivePath = resolve(archiveArgument);
if (!existsSync(archivePath)) {
  throw new Error(`Paquet asar introuvable : ${archivePath}`);
}

const forbidden = /(?:^|\/)(?:binding\.gyp|prebuilds?)(?:\/|$)|\.node$/iu;
const findings = listPackage(archivePath, { isPack: false }).filter((entry) =>
  forbidden.test(entry.replaceAll("\\", "/")),
);

async function scan(directory) {
  if (!existsSync(directory)) return;
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = resolve(directory, entry.name);
    if (forbidden.test(path.replaceAll("\\", "/"))) findings.push(path);
    if (entry.isDirectory()) await scan(path);
  }
}

await scan(resolve(dirname(archivePath), "app.asar.unpacked"));
if (findings.length > 0) {
  console.error(findings.join("\n"));
  process.exitCode = 1;
} else {
  console.log("No native module found in the packaged application.");
}
