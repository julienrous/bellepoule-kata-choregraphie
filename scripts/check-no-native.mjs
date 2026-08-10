import { execFileSync } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { basename, extname, resolve } from "node:path";

const repositoryRoot = process.cwd();
const nativeMarker = /(?:^|\W)(?:node-gyp|prebuild(?:-install|ify)?)(?:$|\W)/iu;
const nativeArtifactNames = new Set(["binding.gyp", "prebuild", "prebuilds"]);

function productionPackagePaths() {
  const npmCliPath = process.env.npm_execpath;
  if (npmCliPath === undefined) {
    throw new Error(
      "Le chemin du CLI npm est indisponible. Lancez ce contrôle avec npm.",
    );
  }

  const output = execFileSync(
    process.execPath,
    [npmCliPath, "ls", "--omit=dev", "--parseable", "--all"],
    {
      cwd: repositoryRoot,
      encoding: "utf8",
      env: process.env,
    },
  );

  return [
    ...new Set(
      output
        .split(/\r?\n/u)
        .filter(Boolean)
        .map((path) => realpathSync(path)),
    ),
  ];
}

async function nativeArtifacts(packagePath) {
  const artifacts = [];

  async function visit(directory) {
    const entries = await readdir(directory, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name === "node_modules") {
        continue;
      }

      const entryPath = resolve(directory, entry.name);
      const normalizedName = entry.name.toLowerCase();
      if (
        nativeArtifactNames.has(normalizedName) ||
        extname(normalizedName) === ".node"
      ) {
        artifacts.push(entryPath);
      }

      if (entry.isDirectory()) {
        await visit(entryPath);
      }
    }
  }

  await visit(packagePath);
  return artifacts;
}

function requestedPackagePaths() {
  const packageRootIndex = process.argv.indexOf("--package-root");
  if (packageRootIndex === -1) {
    return productionPackagePaths();
  }

  const packageRoot = process.argv[packageRootIndex + 1];
  if (packageRoot === undefined) {
    throw new Error("--package-root exige un chemin de paquet.");
  }
  return [realpathSync(resolve(packageRoot))];
}

export async function findNativeProductionDependencies(
  packagePaths = requestedPackagePaths(),
) {
  const findings = [];
  for (const packagePath of packagePaths) {
    for (const artifactPath of await nativeArtifacts(packagePath)) {
      findings.push(
        `${packagePath}: native artifact ${basename(artifactPath)}`,
      );
    }

    const packageJsonPath = resolve(packagePath, "package.json");
    if (!existsSync(packageJsonPath)) {
      continue;
    }

    const packageJson = JSON.parse(await readFile(packageJsonPath, "utf8"));
    const lifecycleScripts = Object.fromEntries(
      ["preinstall", "install", "postinstall"].flatMap((name) =>
        typeof packageJson.scripts?.[name] === "string"
          ? [[name, packageJson.scripts[name]]]
          : [],
      ),
    );
    const inspectedText = JSON.stringify({
      dependencies: packageJson.dependencies,
      gypfile: packageJson.gypfile,
      name: packageJson.name,
      optionalDependencies: packageJson.optionalDependencies,
      scripts: lifecycleScripts,
    });
    if (nativeMarker.test(inspectedText)) {
      findings.push(`${packagePath}: node-gyp/prebuild marker`);
    }
  }
  return findings;
}

const findings = await findNativeProductionDependencies();
if (findings.length > 0) {
  console.error(findings.join("\n"));
  process.exitCode = 1;
} else {
  console.log("No native production dependency found.");
}
