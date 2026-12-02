import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { arch, tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { buildCliArtifacts } from "./build-cli.mjs";
import { runPackage } from "./package.mjs";

const execFileAsync = promisify(execFile);
const defaultRootDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export const RELEASE_TARGETS = ["cli", "plugin", "desktop"];

const TARGET_ALIASES = {
  cli: "cli",
  plugin: "plugin",
  desktop: "desktop",
  client: "desktop",
  app: "desktop",
};

export function parseReleaseTargets(raw = "all") {
  const input = String(raw || "all")
    .trim()
    .toLowerCase();
  if (!input || input === "all") {
    return [...RELEASE_TARGETS];
  }
  const selected = new Set();
  for (const part of input.split(",")) {
    const token = part.trim();
    if (!token) continue;
    if (token === "all") {
      for (const target of RELEASE_TARGETS) selected.add(target);
      continue;
    }
    const mapped = TARGET_ALIASES[token];
    if (!mapped) {
      throw new Error(
        `Unsupported release target "${token}". Expected one of: all, cli, plugin, desktop.`,
      );
    }
    selected.add(mapped);
  }
  if (selected.size === 0) {
    return [...RELEASE_TARGETS];
  }
  return RELEASE_TARGETS.filter((target) => selected.has(target));
}

export function normalizeReleaseArch(rawArch = arch()) {
  return rawArch === "arm64" ? "arm64" : "x64";
}

export function releaseArtifactNames(version, archName = normalizeReleaseArch()) {
  return {
    cli: `desicast-cli-${version}.tgz`,
    plugin: `desicast-plugin-${version}.zip`,
    desktop: [
      `DesiCast-${version}-${archName}.dmg`,
      `DesiCast-${version}-${archName}.zip`,
    ],
  };
}

export function formatSha256Sums(entries) {
  return (
    [...entries]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((entry) => `${entry.sha256}  ${entry.name}`)
      .join("\n") + "\n"
  );
}

export function renderPluginArchiveReadme(version) {
  return `# DesiCast Plugin (v${version})

[中文](#中文) | [English](#english)

<a id="中文"></a>

## 中文

本压缩包为 DesiCast **独立插件包**（仅包含零常驻 Codex 插件清单、本地插件市场配置与版本匹配的 Agent Skill，不包含 Electron 桌面客户端或 CLI 二进制文件）。

插件默认按需调用本机 \`desicast\` CLI，不常驻后台 MCP 进程。使用前请配合以下任一方式安装 CLI：

- **仅 CLI**：从 GitHub Release 安装 \`desicast-cli-${version}.tgz\`（\`npm install -g <URL>\`）
- **CLI + 客户端**：安装 macOS 桌面端 \`DesiCast-${version}-arm64.dmg\` 并在设置中将 CLI 软链到 PATH

### 方式一：安装为 Codex 插件

\`\`\`sh
unzip desicast-plugin-${version}.zip
codex plugin marketplace add ./desicast-plugin-${version}
codex plugin add desicast@desicast
\`\`\`

如已安装 \`desicast\` CLI，也可直接执行：

\`\`\`sh
desicast setup codex --plugin-dir ./desicast-plugin-${version} --install
\`\`\`

### 方式二：仅复用 Agent Skill（Codex / Claude Code）

将解压目录中的 \`plugins/desicast/skills/desicast\` 复制到：

- Codex: \`~/.codex/skills/desicast\`
- Claude Code: \`~/.claude/skills/desicast\`

<a id="english"></a>

## English

This archive is the standalone **DesiCast Plugin** distribution (contains only the zero-resident Codex plugin manifests, local marketplace config, and Agent Skill—no Electron desktop app or CLI binary).

The plugin invokes the local \`desicast\` CLI on demand without a background MCP daemon. Install the CLI via either option before use:

- **CLI only**: install \`desicast-cli-${version}.tgz\` from GitHub Releases (\`npm install -g <URL>\`)
- **CLI + Desktop**: install \`DesiCast-${version}-arm64.dmg\` and link the bundled CLI to your PATH

### Option 1: Install as a Codex Plugin

\`\`\`sh
unzip desicast-plugin-${version}.zip
codex plugin marketplace add ./desicast-plugin-${version}
codex plugin add desicast@desicast
\`\`\`

If the \`desicast\` CLI is already installed, you can also run:

\`\`\`sh
desicast setup codex --plugin-dir ./desicast-plugin-${version} --install
\`\`\`

### Option 2: Reuse the Agent Skill Directly (Codex / Claude Code)

Copy \`plugins/desicast/skills/desicast\` from the extracted folder to:

- Codex: \`~/.codex/skills/desicast\`
- Claude Code: \`~/.claude/skills/desicast\`
`;
}

export async function sha256File(filePath) {
  const hash = createHash("sha256");
  hash.update(await readFile(filePath));
  return hash.digest("hex");
}

async function readVersionAndValidate(rootDir) {
  const rootPkg = JSON.parse(
    await readFile(resolve(rootDir, "package.json"), "utf8"),
  );
  const cliPkg = JSON.parse(
    await readFile(resolve(rootDir, "packages/cli/package.json"), "utf8"),
  );
  const portableManifest = JSON.parse(
    await readFile(resolve(rootDir, "plugins/desicast/plugin.json"), "utf8"),
  );
  const codexManifest = JSON.parse(
    await readFile(
      resolve(rootDir, "plugins/desicast/.codex-plugin/plugin.json"),
      "utf8",
    ),
  );

  for (const [label, version] of [
    ["packages/cli/package.json", cliPkg.version],
    ["plugins/desicast/plugin.json", portableManifest.version],
    ["plugins/desicast/.codex-plugin/plugin.json", codexManifest.version],
  ]) {
    if (version !== rootPkg.version) {
      throw new Error(
        `${label} version (${version}) does not match root package.json (${rootPkg.version})`,
      );
    }
  }

  if (
    portableManifest.mcpServers !== undefined ||
    codexManifest.mcpServers !== undefined ||
    existsSync(resolve(rootDir, "plugins/desicast/.mcp.json"))
  ) {
    throw new Error(
      "DesiCast plugin must remain zero-resident (no .mcp.json or mcpServers)",
    );
  }

  if (Array.isArray(cliPkg.files) && cliPkg.files.includes("plugin/")) {
    throw new Error(
      'packages/cli/package.json must not bundle "plugin/" in the CLI-only package',
    );
  }

  return rootPkg.version;
}

export async function packageCliTarball({
  rootDir = defaultRootDir,
  outDir = resolve(rootDir, "release"),
  skipBuild = false,
} = {}) {
  const version = await readVersionAndValidate(rootDir);
  if (!skipBuild) {
    await buildCliArtifacts();
  }

  const pkgDir = resolve(rootDir, "packages/cli");
  if (existsSync(resolve(pkgDir, "plugin"))) {
    await rm(resolve(pkgDir, "plugin"), { recursive: true, force: true });
  }

  await mkdir(outDir, { recursive: true });
  const tempDir = await mkdtemp(join(tmpdir(), "desicast-cli-pack-"));
  try {
    const npmBin = process.platform === "win32" ? "npm.cmd" : "npm";
    const { stdout } = await execFileAsync(
      npmBin,
      ["pack", "--ignore-scripts", "--pack-destination", tempDir],
      { cwd: pkgDir },
    );
    const packedName = stdout
      .trim()
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .at(-1);
    if (!packedName || !packedName.endsWith(".tgz")) {
      throw new Error(`Unexpected npm pack output: ${stdout}`);
    }
    const targetName = releaseArtifactNames(version).cli;
    const targetPath = resolve(outDir, targetName);
    await rm(targetPath, { force: true });
    await rename(join(tempDir, packedName), targetPath);
    return { variant: "cli", version, files: [targetPath] };
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

export async function packagePluginArchive({
  rootDir = defaultRootDir,
  outDir = resolve(rootDir, "release"),
} = {}) {
  const version = await readVersionAndValidate(rootDir);
  const archiveName = releaseArtifactNames(version).plugin;
  const bundleFolderName = `desicast-plugin-${version}`;
  await mkdir(outDir, { recursive: true });

  const tempDir = await mkdtemp(join(tmpdir(), "desicast-plugin-pack-"));
  try {
    const stageRoot = join(tempDir, bundleFolderName);
    await mkdir(join(stageRoot, ".agents", "plugins"), { recursive: true });
    await mkdir(join(stageRoot, "plugins"), { recursive: true });

    await cp(
      resolve(rootDir, ".agents/plugins/marketplace.json"),
      join(stageRoot, ".agents/plugins/marketplace.json"),
    );
    await cp(
      resolve(rootDir, "plugins/desicast"),
      join(stageRoot, "plugins/desicast"),
      {
        recursive: true,
        filter: (src) => basename(src) !== ".DS_Store",
      },
    );
    await cp(resolve(rootDir, "LICENSE"), join(stageRoot, "LICENSE"));
    await writeFile(
      join(stageRoot, "README.md"),
      renderPluginArchiveReadme(version),
      "utf8",
    );

    const targetPath = resolve(outDir, archiveName);
    await rm(targetPath, { force: true });
    await execFileAsync(
      "zip",
      ["-rq", "-X", targetPath, bundleFolderName],
      { cwd: tempDir },
    );
    return { variant: "plugin", version, files: [targetPath] };
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

export async function packageDesktopBundle({
  rootDir = defaultRootDir,
  outDir = resolve(rootDir, "release"),
  skipBuild = false,
} = {}) {
  const version = await readVersionAndValidate(rootDir);
  if (!skipBuild) {
    await execFileAsync(process.execPath, [resolve(rootDir, "scripts/build.mjs")], {
      cwd: rootDir,
    });
  }
  await runPackage();
  const archName = normalizeReleaseArch();
  const expectedFiles = releaseArtifactNames(version, archName).desktop.map(
    (name) => resolve(outDir, name),
  );
  for (const file of expectedFiles) {
    if (!existsSync(file)) {
      throw new Error(`Expected desktop artifact was not generated: ${file}`);
    }
  }
  return { variant: "desktop", version, files: expectedFiles };
}

export async function writeSha256Sums({
  outDir,
  version,
  archName = normalizeReleaseArch(),
}) {
  const names = releaseArtifactNames(version, archName);
  const candidates = [names.cli, names.plugin, ...names.desktop];
  const entries = [];
  for (const name of candidates) {
    const filePath = resolve(outDir, name);
    if (!existsSync(filePath)) continue;
    entries.push({ name, sha256: await sha256File(filePath) });
  }
  if (entries.length === 0) return undefined;
  const sumsPath = resolve(outDir, "SHA256SUMS.txt");
  await writeFile(sumsPath, formatSha256Sums(entries), "utf8");
  return { sumsPath, entries };
}

function parseCliArgs(argv) {
  let target = "all";
  let skipBuild = false;
  let outDir;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--target" || arg === "-t") {
      target = argv[i + 1] ?? "all";
      i += 1;
    } else if (arg.startsWith("--target=")) {
      target = arg.slice("--target=".length);
    } else if (arg === "--out-dir") {
      outDir = argv[i + 1];
      i += 1;
    } else if (arg.startsWith("--out-dir=")) {
      outDir = arg.slice("--out-dir=".length);
    } else if (arg === "--skip-build") {
      skipBuild = true;
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        "Usage: node scripts/release.mjs [--target all|cli|plugin|desktop|cli,plugin,...] [--out-dir <dir>] [--skip-build]",
      );
      process.exit(0);
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }
  return {
    targets: parseReleaseTargets(target),
    skipBuild,
    outDir: outDir ? resolve(outDir) : resolve(defaultRootDir, "release"),
  };
}

export async function runReleasePackaging(options = {}) {
  const rootDir = options.rootDir ?? defaultRootDir;
  const outDir = options.outDir ?? resolve(rootDir, "release");
  const targets = options.targets ?? [...RELEASE_TARGETS];
  const skipBuild = Boolean(options.skipBuild);
  const version = await readVersionAndValidate(rootDir);

  let builtAll = false;
  if (!skipBuild && targets.includes("desktop")) {
    await execFileAsync(process.execPath, [resolve(rootDir, "scripts/build.mjs")], {
      cwd: rootDir,
    });
    builtAll = true;
  }

  const results = [];
  for (const target of targets) {
    if (target === "cli") {
      results.push(
        await packageCliTarball({
          rootDir,
          outDir,
          skipBuild: skipBuild || builtAll,
        }),
      );
    } else if (target === "plugin") {
      results.push(await packagePluginArchive({ rootDir, outDir }));
    } else if (target === "desktop") {
      results.push(
        await packageDesktopBundle({
          rootDir,
          outDir,
          skipBuild: true,
        }),
      );
    }
  }

  const checksums = await writeSha256Sums({ outDir, version });
  return { version, outDir, targets, results, checksums };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const parsed = parseCliArgs(process.argv.slice(2));
  const summary = await runReleasePackaging(parsed);
  for (const result of summary.results) {
    for (const file of result.files) {
      console.log(`[${result.variant}] ${file}`);
    }
  }
  if (summary.checksums) {
    console.log(`[checksums] ${summary.checksums.sumsPath}`);
  }
}
