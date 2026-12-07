import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { runCli } from "../src/cli/index";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const run = promisify(execFile);
const loadReleaseScript = () =>
  import(new URL("../scripts/release.mjs", import.meta.url).href);

test("release target parsing and artifact naming cover CLI-only, Plugin-only, and CLI+Desktop", async () => {
  const {
    parseReleaseTargets,
    releaseArtifactNames,
    formatSha256Sums,
    renderPluginArchiveReadme,
  } = await loadReleaseScript();

  assert.deepEqual(parseReleaseTargets("all"), ["cli", "plugin", "desktop"]);
  assert.deepEqual(parseReleaseTargets("cli"), ["cli"]);
  assert.deepEqual(parseReleaseTargets("plugin,client"), ["plugin", "desktop"]);
  assert.deepEqual(parseReleaseTargets("desktop,cli,plugin"), [
    "cli",
    "plugin",
    "desktop",
  ]);
  assert.throws(() => parseReleaseTargets("unknown"), /Unsupported release target/);

  assert.deepEqual(releaseArtifactNames("0.3.0", "arm64"), {
    cli: "desicast-cli-0.3.0.tgz",
    plugin: "desicast-plugin-0.3.0.zip",
    desktop: ["DesiCast-0.3.0-arm64.dmg", "DesiCast-0.3.0-arm64.zip"],
  });

  const formatted = formatSha256Sums([
    { name: "z.zip", sha256: "222" },
    { name: "a.dmg", sha256: "111" },
  ]);
  assert.equal(formatted, "111  a.dmg\n222  z.zip\n");

  const readme = renderPluginArchiveReadme("0.3.0");
  assert.match(readme, /desicast-plugin-0\.3\.0\.zip/);
  assert.match(readme, /desicast-cli-0\.3\.0\.tgz/);
  assert.match(readme, /codex plugin marketplace add/);
  assert.match(readme, /desicast setup codex --plugin-dir/);
});

test("CLI-only tarball and Plugin-only ZIP maintain strict boundaries and integrate cleanly", async () => {
  const {
    packageCliTarball,
    packagePluginArchive,
    writeSha256Sums,
    sha256File,
  } = await loadReleaseScript();
  const rootPkg = JSON.parse(await readFile(resolve("package.json"), "utf8"));
  const version = rootPkg.version as string;
  const outDir = await mkdtemp(join(tmpdir(), "desicast-release-test-"));

  try {
    // 1. CLI-only tarball
    const cliResult = await packageCliTarball({ outDir });
    assert.equal(cliResult.variant, "cli");
    assert.equal(cliResult.files.length, 1);
    const cliTgz = cliResult.files[0];
    assert.ok(cliTgz.endsWith(`desicast-cli-${version}.tgz`));

    const { stdout: tarListRaw } = await run("tar", ["-tzf", cliTgz]);
    const tarEntries = tarListRaw.trim().split(/\r?\n/);
    assert.ok(tarEntries.includes("package/package.json"));
    assert.ok(tarEntries.includes("package/bin/desicast.mjs"));
    assert.ok(tarEntries.includes("package/bin/desicast-mcp.mjs"));
    assert.ok(tarEntries.includes("package/dist/cli.mjs"));
    assert.ok(tarEntries.includes("package/dist/mcp.mjs"));
    assert.ok(tarEntries.includes("package/README.md"));
    assert.ok(tarEntries.includes("package/LICENSE"));
    assert.equal(
      tarEntries.some((entry) => entry.startsWith("package/plugin/")),
      false,
      "CLI-only tarball must not contain plugin/",
    );

    // Exercise the shipped entrypoints, including the import-based MCP wrapper.
    await run("tar", ["-xzf", cliTgz, "-C", outDir]);
    const cliDir = join(outDir, "package");
    await symlink(resolve("node_modules"), join(cliDir, "node_modules"), "dir");
    const cliVersion = await run(process.execPath, [
      join(cliDir, "bin/desicast.mjs"), "--version",
    ]);
    assert.equal(cliVersion.stdout.trim(), version);
    const client = new Client({ name: "release-package-test", version: "1" });
    try {
      await client.connect(new StdioClientTransport({
        command: process.execPath,
        args: [join(cliDir, "bin/desicast-mcp.mjs"), "--data-dir", join(outDir, "data")],
        env: { ...process.env, DESICAST_TEST_MODE: "1" },
        stderr: "pipe",
      }));
      assert.equal(client.getServerVersion()?.version, version);
      const { tools } = await client.listTools();
      assert.ok(tools.some((tool) => tool.name === "search_icons"));
      const { resources } = await client.listResources();
      assert.ok(resources.length > 0);
      const resource = await client.readResource({ uri: resources[0].uri });
      assert.ok(resource.contents.some((entry) =>
        "text" in entry && entry.text.includes(`version: "${version}"`),
      ));
    } finally {
      await client.close();
    }

    // 2. Plugin-only archive
    const pluginResult = await packagePluginArchive({ outDir });
    assert.equal(pluginResult.variant, "plugin");
    assert.equal(pluginResult.files.length, 1);
    const pluginZip = pluginResult.files[0];
    assert.ok(pluginZip.endsWith(`desicast-plugin-${version}.zip`));

    const { stdout: zipListRaw } = await run("unzip", ["-Z1", pluginZip]);
    const zipEntries = zipListRaw.trim().split(/\r?\n/);
    const prefix = `desicast-plugin-${version}/`;
    assert.ok(zipEntries.includes(`${prefix}.agents/plugins/marketplace.json`));
    assert.ok(zipEntries.includes(`${prefix}plugins/desicast/plugin.json`));
    assert.ok(
      zipEntries.includes(`${prefix}plugins/desicast/.codex-plugin/plugin.json`),
    );
    assert.ok(
      zipEntries.includes(`${prefix}plugins/desicast/skills/desicast/SKILL.md`),
    );
    assert.ok(zipEntries.includes(`${prefix}README.md`));
    assert.ok(zipEntries.includes(`${prefix}LICENSE`));
    assert.equal(
      zipEntries.some((entry) => entry.endsWith(".mcp.json")),
      false,
      "Plugin-only ZIP must not include .mcp.json",
    );
    assert.equal(
      zipEntries.some((entry) => entry.endsWith(".mjs")),
      false,
      "Plugin-only ZIP must not include CLI JS bundles",
    );

    // Extract the plugin archive and verify `desicast setup codex --plugin-dir` accepts it
    const extractDir = join(outDir, "extracted");
    await run("unzip", ["-q", pluginZip, "-d", extractDir]);
    const stagedDir = join(outDir, "staged-marketplace");
    const stdoutLines: string[] = [];
    const stderrLines: string[] = [];
    const exitCode = await runCli(
      [
        "setup",
        "codex",
        "--plugin-dir",
        join(extractDir, `desicast-plugin-${version}`),
        "--target-dir",
        stagedDir,
        "--json",
      ],
      {
        stdout: (line) => stdoutLines.push(line),
        stderr: (line) => stderrLines.push(line),
        env: { DESICAST_TEST_MODE: "1" },
      },
    );
    assert.equal(exitCode, 0, stderrLines.join("\n"));
    const stagedPayload = JSON.parse(stdoutLines.join("\n"));
    assert.equal(stagedPayload.marketplaceDir, stagedDir);
    const stagedMarketplace = JSON.parse(
      await readFile(join(stagedDir, ".agents/plugins/marketplace.json"), "utf8"),
    );
    assert.equal(stagedMarketplace.plugins[0].name, "desicast");

    // 3. SHA256SUMS.txt generation
    const sums = await writeSha256Sums({ outDir, version });
    assert.ok(sums);
    const sumsContent = await readFile(sums.sumsPath, "utf8");
    const expectedCliHash = await sha256File(cliTgz);
    const expectedPluginHash = await sha256File(pluginZip);
    assert.match(
      sumsContent,
      new RegExp(`${expectedCliHash}  desicast-cli-${version}\\.tgz`),
    );
    assert.match(
      sumsContent,
      new RegExp(`${expectedPluginHash}  desicast-plugin-${version}\\.zip`),
    );
  } finally {
    await rm(outDir, { recursive: true, force: true });
  }
});
