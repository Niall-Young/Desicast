import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

test("Codex plugin manifests, marketplace, MCP config, assets, and skill are valid", async () => {
  const rootPkg = JSON.parse(await readFile(resolve("package.json"), "utf8"));
  const cliPkg = JSON.parse(
    await readFile(resolve("packages/cli/package.json"), "utf8"),
  );
  const marketplace = JSON.parse(
    await readFile(resolve(".agents/plugins/marketplace.json"), "utf8"),
  );
  const portableManifest = JSON.parse(
    await readFile(resolve("plugins/desicast/plugin.json"), "utf8"),
  );
  const codexManifest = JSON.parse(
    await readFile(resolve("plugins/desicast/.codex-plugin/plugin.json"), "utf8"),
  );
  const mcpConfig = JSON.parse(
    await readFile(resolve("plugins/desicast/.mcp.json"), "utf8"),
  );
  const skillText = await readFile(
    resolve("plugins/desicast/skills/desicast/SKILL.md"),
    "utf8",
  );

  // Version parity across root, CLI package, and plugin manifests
  assert.equal(cliPkg.version, rootPkg.version);
  assert.equal(portableManifest.version, rootPkg.version);
  assert.equal(codexManifest.version, rootPkg.version);

  // Standalone CLI package must not depend on Electron, React, or Playwright
  const cliDeps = {
    ...(cliPkg.dependencies ?? {}),
    ...(cliPkg.devDependencies ?? {}),
  };
  assert.equal("electron" in cliDeps, false);
  assert.equal("react" in cliDeps, false);
  assert.equal("@playwright/test" in cliDeps, false);
  assert.equal(cliPkg.bin.desicast, "./bin/desicast.mjs");

  // Marketplace registration
  assert.equal(marketplace.name, "desicast");
  assert.equal(marketplace.plugins[0].name, "desicast");
  assert.equal(marketplace.plugins[0].source.path, "./plugins/desicast");

  // OpenAI interface constraints (shortDescription <= 30 chars)
  const portableUi = portableManifest.extensions["com.openai"].interface;
  const codexUi = codexManifest.interface;
  assert.ok(portableUi.shortDescription.length <= 30);
  assert.ok(codexUi.shortDescription.length <= 30);
  assert.equal(portableUi.displayName, "DesiCast");
  assert.equal(codexUi.displayName, "DesiCast");

  // Asset files referenced by manifest exist
  for (const rel of [
    codexUi.logo,
    codexUi.composerIcon,
    "./scripts/launch-mcp.mjs",
    "./.mcp.json",
  ]) {
    assert.ok(
      existsSync(resolve("plugins/desicast", rel)),
      `missing plugin file ${rel}`,
    );
  }

  // MCP config wires local stdio launcher
  assert.equal(mcpConfig.mcpServers.desicast.command, "node");
  assert.deepEqual(mcpConfig.mcpServers.desicast.args, [
    "${PLUGIN_ROOT}/scripts/launch-mcp.mjs",
  ]);

  // Skill frontmatter and key tool references
  assert.match(skillText, /^---\nname: desicast\n/);
  assert.match(skillText, /preview_icons/);
  assert.match(skillText, /browse_icons/);
  assert.match(skillText, /get_icon/);
});
