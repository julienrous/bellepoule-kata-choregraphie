import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const lock = JSON.parse(
  await readFile(resolve(repositoryRoot, "package-lock.json"), "utf8"),
);

const rows = Object.entries(lock.packages)
  .filter(
    ([path, metadata]) =>
      path.includes("node_modules/") &&
      metadata.dev !== true &&
      !path.endsWith("node_modules/@kcsl/desktop") &&
      !path.endsWith("node_modules/@kcsl/frontend") &&
      !path.endsWith("node_modules/@kcsl/server") &&
      !path.endsWith("node_modules/@kcsl/shared"),
  )
  .map(([path, metadata]) => ({
    license: metadata.license ?? "NON RENSEIGNÉE",
    name: metadata.name ?? path.split("node_modules/").at(-1),
    optional: metadata.optional === true,
    version: metadata.version,
  }))
  .filter(
    (row, index, all) =>
      all.findIndex(
        (candidate) =>
          candidate.name === row.name && candidate.version === row.version,
      ) === index,
  )
  .sort((left, right) =>
    `${left.name}@${left.version}`.localeCompare(
      `${right.name}@${right.version}`,
      "en",
    ),
  );

const workspacePackages = [
  "packages/shared/package.json",
  "packages/server/package.json",
  "packages/frontend/package.json",
  "packages/desktop/package.json",
];
const directDependencies = new Map();
for (const packagePath of workspacePackages) {
  const packageJson = JSON.parse(
    await readFile(resolve(repositoryRoot, packagePath), "utf8"),
  );
  for (const [name, version] of Object.entries(
    packageJson.dependencies ?? {},
  )) {
    if (!name.startsWith("@kcsl/")) directDependencies.set(name, version);
  }
}
const directRows = [...directDependencies]
  .map(([name, version]) =>
    rows.find((row) => row.name === name && row.version === version),
  )
  .filter(Boolean)
  .sort((left, right) => left.name.localeCompare(right.name, "en"));

function table(items) {
  return [
    "| Paquet | Version | Licence déclarée | Optionnelle dans le lock |",
    "|---|---:|---|:---:|",
    ...items.map(
      ({ name, version, license, optional }) =>
        `| \`${name}\` | \`${version}\` | ${license} | ${optional ? "oui" : "non"} |`,
    ),
  ].join("\n");
}

const markdown = `# Dépendances de production et licences — v0.1.0

Inventaire généré depuis \`package-lock.json\` par
\`node scripts/generate-production-licenses.mjs\`. Il exclut les quatre workspaces internes
\`@kcsl/*\` et les paquets marqués \`dev: true\`, mais inclut les dépendances transitives et
optionnelles de production. Plusieurs versions d’un même paquet restent listées séparément.

- Dépendances directes tierces : **${directRows.length}** couples paquet/version.
- Inventaire tiers complet : **${rows.length}** couples paquet/version.
- Module natif : **aucun**, vérifié par \`npm run check:no-native\` et par le scan ASAR.
- Point juridique à traiter : \`buffers@0.1.1\` ne déclare aucune licence dans son
  \`package.json\` installé et ne fournit aucun fichier de licence.

## Dépendances directes

${table(directRows)}

## Inventaire transitif exhaustif

${table(rows)}
`;

await writeFile(
  resolve(repositoryRoot, "docs/dependances-production-v0.1.0.md"),
  markdown,
  "utf8",
);
