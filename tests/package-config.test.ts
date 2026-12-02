import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const loadPackageScript = () =>
  import(new URL("../scripts/package.mjs", import.meta.url).href);

test("default macOS package config enables Developer ID signing and Hardened Runtime", async () => {
  const { createPackageConfig } = await loadPackageScript();
  const config = createPackageConfig({});

  assert.equal(config.forceCodeSigning, true);
  assert.equal(config.mac.identity, undefined);
  assert.equal(config.mac.hardenedRuntime, true);
  assert.equal(config.mac.gatekeeperAssess, false);
  assert.equal(config.mac.entitlements, "build/entitlements.mac.plist");
  assert.equal(config.mac.entitlementsInherit, "build/entitlements.mac.plist");
  assert.equal(config.mac.notarize, undefined);
});

test("DESICAST_NOTARIZE=0 skips notarization while keeping code signing", async () => {
  const { createPackageConfig } = await loadPackageScript();
  const config = createPackageConfig({ DESICAST_NOTARIZE: "0" });

  assert.equal(config.forceCodeSigning, true);
  assert.equal(config.mac.identity, undefined);
  assert.equal(config.mac.hardenedRuntime, true);
  assert.equal(config.mac.notarize, false);
});

test("unsigned opt-out disables code signing, Hardened Runtime, and notarization", async () => {
  const { createPackageConfig } = await loadPackageScript();

  for (const env of [
    { DESICAST_UNSIGNED: "1" },
    { CSC_IDENTITY_AUTO_DISCOVERY: "false" },
  ]) {
    const config = createPackageConfig(env);
    assert.equal(config.forceCodeSigning, false);
    assert.equal(config.mac.identity, null);
    assert.equal(config.mac.hardenedRuntime, false);
    assert.equal(config.mac.entitlements, undefined);
    assert.equal(config.mac.entitlementsInherit, undefined);
    assert.equal(config.mac.notarize, false);
  }
});

test("macOS entitlements plist is valid and declares required Electron Hardened Runtime keys", async () => {
  const plistPath = resolve(process.cwd(), "build/entitlements.mac.plist");
  const content = await readFile(plistPath, "utf8");

  assert.match(content, /com\.apple\.security\.cs\.allow-jit/);
  assert.match(
    content,
    /com\.apple\.security\.cs\.allow-unsigned-executable-memory/,
  );
  assert.match(content, /com\.apple\.security\.cs\.disable-library-validation/);

  if (process.platform === "darwin") {
    await run("/usr/bin/plutil", ["-lint", plistPath]);
  }
});

test("macOS package config bundles Orca-style CLI launcher, legacy MCP shim, and Codex plugin", async () => {
  const { createPackageConfig, createCliLauncherScript } =
    await loadPackageScript();
  const config = createPackageConfig({});

  assert.deepEqual(config.extraResources, [
    { from: ".work/bin/desicast", to: "bin/desicast" },
    { from: ".work/desicast-mcp", to: "desicast-mcp" },
    { from: "plugins/desicast", to: "plugin" },
  ]);

  const launcher = createCliLauncherScript();
  assert.match(launcher, /ELECTRON_RUN_AS_NODE=1/);
  assert.match(launcher, /dist\/cli\/index\.mjs/);
  assert.match(launcher, /DESICAST_CLI_COMMAND/);
  assert.match(launcher, /readlink/);
});
