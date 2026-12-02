import { build } from "esbuild";
import { chmod, copyFile, cp, mkdir, readFile, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const esmBanner =
  'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);';

export async function buildCliArtifacts() {
  const distCli = resolve(rootDir, "dist/cli/index.mjs");
  const distMcp = resolve(rootDir, "dist/mcp/server.mjs");
  const pkgRoot = resolve(rootDir, "packages/cli");
  const pkgDist = resolve(pkgRoot, "dist");
  const pkgPlugin = resolve(pkgRoot, "plugin");
  const sourcePlugin = resolve(rootDir, "plugins/desicast");

  await mkdir(dirname(distCli), { recursive: true });
  await mkdir(dirname(distMcp), { recursive: true });
  await mkdir(pkgDist, { recursive: true });

  await build({
    entryPoints: [resolve(rootDir, "src/cli/main.ts")],
    outfile: distCli,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node24",
    external: ["sharp"],
    banner: {
      js: `#!/usr/bin/env node\n${esmBanner}`,
    },
  });
  await chmod(distCli, 0o755);

  await build({
    entryPoints: [resolve(rootDir, "src/mcp/server.ts")],
    outfile: distMcp,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node24",
    external: ["sharp"],
    banner: {
      js: esmBanner,
    },
  });

  await copyFile(distCli, resolve(pkgDist, "cli.mjs"));
  await chmod(resolve(pkgDist, "cli.mjs"), 0o755);
  await copyFile(distMcp, resolve(pkgDist, "mcp.mjs"));
  await copyFile(resolve(rootDir, "LICENSE"), resolve(pkgRoot, "LICENSE"));

  if (existsSync(sourcePlugin)) {
    await rm(pkgPlugin, { recursive: true, force: true });
    await cp(sourcePlugin, pkgPlugin, { recursive: true });
  }

  const rootPkg = JSON.parse(
    await readFile(resolve(rootDir, "package.json"), "utf8"),
  );
  const cliPkg = JSON.parse(
    await readFile(resolve(pkgRoot, "package.json"), "utf8"),
  );
  if (rootPkg.version !== cliPkg.version) {
    throw new Error(
      `packages/cli/package.json version (${cliPkg.version}) does not match root package.json (${rootPkg.version})`,
    );
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  await buildCliArtifacts();
}
