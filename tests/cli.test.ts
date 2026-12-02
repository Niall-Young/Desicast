import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defaultDataDir } from "../src/core/runtime-paths";
import {
  EnvFallbackSecrets,
  FileSecrets,
  MemorySecrets,
} from "../src/core/secrets";
import { renderIconContactSheet, renderIconPreviewHtml } from "../src/core/preview";
import {
  inspectCliOnPath,
  installCliSymlink,
} from "../src/core/cli-install";
import { Store } from "../src/core/store";
import { CLI_VERSION, runCli } from "../src/cli/index";
import type { Icon, Source } from "../src/core/types";

const sampleSvg =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="m20 20-3.5-3.5" fill="none" stroke="currentColor" stroke-width="2"/></svg>';

async function withTempDir<T>(fn: (dir: string) => Promise<T>) {
  const dir = await mkdtemp(join(tmpdir(), "desicast-cli-test-"));
  try {
    return await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function execCli(
  argv: string[],
  options: {
    env?: NodeJS.ProcessEnv;
    secrets?: MemorySecrets;
    stdin?: string;
  } = {},
) {
  const out: string[] = [];
  const err: string[] = [];
  const code = await runCli(argv, {
    stdout: (text) => out.push(text),
    stderr: (text) => err.push(text),
    readStdin: async () => options.stdin ?? "",
    env: options.env ?? { DESICAST_TEST_MODE: "1" },
    secrets: options.secrets,
  });
  return { code, stdout: out.join("\n"), stderr: err.join("\n") };
}

test("defaultDataDir respects DESICAST_DATA_DIR and platform conventions", () => {
  assert.equal(
    defaultDataDir("darwin", {}, "/Users/demo"),
    "/Users/demo/Library/Application Support/DesiCast",
  );
  assert.equal(
    defaultDataDir("linux", { XDG_DATA_HOME: "/home/demo/.data" }, "/home/demo"),
    "/home/demo/.data/desicast",
  );
  assert.equal(
    defaultDataDir("win32", { APPDATA: "C:/Users/demo/AppData/Roaming" }, "C:/Users/demo"),
    join("C:/Users/demo/AppData/Roaming", "DesiCast"),
  );
  assert.equal(
    defaultDataDir("linux", { DESICAST_DATA_DIR: "/tmp/custom-desicast" }, "/home/demo"),
    "/tmp/custom-desicast",
  );
});

test("FileSecrets encrypts credentials outside SQLite config and EnvFallbackSecrets reads env fallback", async () => {
  await withTempDir(async (dir) => {
    const fileSecrets = new FileSecrets(dir);
    await fileSecrets.set("repository:repo-1", "ghp_super_secret_token");
    assert.equal(await fileSecrets.get("repository:repo-1"), "ghp_super_secret_token");

    const rawVault = await readFile(join(dir, "secrets.vault"), "utf8");
    assert.doesNotMatch(rawVault, /ghp_super_secret_token/);

    if (process.platform !== "win32") {
      const vaultStat = await stat(join(dir, "secrets.vault"));
      assert.equal(vaultStat.mode & 0o777, 0o600);
    }

    await fileSecrets.delete("repository:repo-1");
    assert.equal(await fileSecrets.get("repository:repo-1"), undefined);

    const fallback = new EnvFallbackSecrets(new MemorySecrets(), {
      DESICAST_MODEL_API_KEY: "sk-env-only",
      DESICAST_REPO_TOKEN: "tok-env-only",
    });
    assert.equal(await fallback.get("model:123"), "sk-env-only");
    assert.equal(await fallback.get("repository:abc"), "tok-env-only");
  });
});

test("renderIconContactSheet renders valid light and dark PNG sheets", async () => {
  const icons: Icon[] = [
    {
      id: "team:icons/search.svg",
      name: "search",
      sourceId: "team",
      collection: "Team",
      svg: sampleSvg,
      sourceUrl: "https://github.com/team/icons",
    },
    {
      id: "team:icons/home.svg",
      name: "home",
      sourceId: "team",
      collection: "Team",
      svg: sampleSvg,
      sourceUrl: "https://github.com/team/icons",
    },
  ];
  for (const theme of ["light", "dark"] as const) {
    const sheet = await renderIconContactSheet(icons, {
      theme,
      title: "DesiCast · search",
    });
    assert.equal(sheet.mimeType, "image/png");
    assert.equal(sheet.count, 2);
    assert.ok(sheet.width > 300);
    assert.ok(sheet.height > 150);
    // PNG magic header
    assert.deepEqual(
      Array.from(sheet.buffer.subarray(0, 8)),
      [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    );
  }
  await assert.rejects(() => renderIconContactSheet([]));
});

test("CLI supports version, help, doctor, library, source, model, search, preview, get, and setup commands", async () => {
  await withTempDir(async (dir) => {
    const secrets = new MemorySecrets();

    const ver = await execCli(["--version", "--json"], { secrets });
    assert.equal(ver.code, 0);
    assert.equal(JSON.parse(ver.stdout).version, CLI_VERSION);

    const help = await execCli(["--help"], { secrets });
    assert.equal(help.code, 0);
    assert.match(help.stdout, /desicast <command>/);

    // Seed a team repository + icon directly in store for offline search/preview/get testing
    const store = new Store(dir);
    const teamSource: Source = {
      id: "repo-demo",
      kind: "repository",
      name: "Demo Team",
      url: "https://github.com/example/icons",
      branch: "main",
      directories: ["icons"],
      access: "public",
      allowVision: true,
      iconCount: 1,
      commit: "abcdef1234567",
      syncedAt: new Date().toISOString(),
    };
    const teamIcon: Icon = {
      id: "repo-demo:icons/search.svg",
      name: "search",
      sourceId: "repo-demo",
      collection: "Demo Team",
      svg: sampleSvg,
      sourceUrl: "https://github.com/example/icons",
      commit: "abcdef1234567",
      path: "icons/search.svg",
    };
    store.replace(teamSource, [teamIcon]);
    store.close();

    // doctor
    const doc = await execCli(["doctor", "--data-dir", dir, "--json"], { secrets });
    assert.equal(doc.code, 0);
    const doctorData = JSON.parse(doc.stdout);
    assert.equal(doctorData.dataDir, dir);
    assert.equal(doctorData.teamRepositoryCount, 1);

    // search
    const searched = await execCli(
      ["search", "search", "--source", "repo-demo", "--data-dir", dir, "--json"],
      { secrets },
    );
    assert.equal(searched.code, 0);
    const searchJson = JSON.parse(searched.stdout);
    assert.equal(searchJson.total, 1);
    assert.equal(searchJson.icons[0].id, "repo-demo:icons/search.svg");

    // preview
    const previewFile = join(dir, "sheet.png");
    const previewed = await execCli(
      [
        "preview",
        "search",
        "--source",
        "repo-demo",
        "--out",
        previewFile,
        "--data-dir",
        dir,
        "--json",
      ],
      { secrets },
    );
    assert.equal(previewed.code, 0);
    const pngBytes = await readFile(previewFile);
    assert.equal(pngBytes[0], 0x89);
    assert.equal(pngBytes[1], 0x50);

    // get + file export + overwrite guard
    const exportDir = join(dir, "exported");
    const exported = await execCli(
      [
        "get",
        "repo-demo:icons/search.svg",
        "--target",
        "react",
        "--out",
        exportDir,
        "--data-dir",
        dir,
        "--json",
      ],
      { secrets },
    );
    assert.equal(exported.code, 0);
    const exportJson = JSON.parse(exported.stdout);
    assert.ok(exportJson.writtenFiles.length >= 1);
    assert.match(exportJson.code, /export function IconSearch/);

    const blockedOverwrite = await execCli(
      [
        "get",
        "repo-demo:icons/search.svg",
        "--target",
        "react",
        "--out",
        exportDir,
        "--data-dir",
        dir,
      ],
      { secrets },
    );
    assert.equal(blockedOverwrite.code, 1);
    assert.match(blockedOverwrite.stderr, /目标文件已存在/);

    // library add / remove
    const libAdd = await execCli(
      ["library", "add", "heroicons", "--data-dir", dir, "--json"],
      { secrets },
    );
    assert.equal(libAdd.code, 0);
    assert.ok(JSON.parse(libAdd.stdout).activeLibraries.includes("heroicons"));

    const libRemove = await execCli(
      ["library", "remove", "heroicons", "--data-dir", dir, "--json"],
      { secrets },
    );
    assert.equal(libRemove.code, 0);
    assert.ok(!JSON.parse(libRemove.stdout).activeLibraries.includes("heroicons"));

    // source add (private via env var, no token leak) + remove
    const secretToken = "ghp_cli_test_secret_987654";
    const sourceAdd = await execCli(
      [
        "source",
        "add",
        "--name",
        "Private Kit",
        "--url",
        "https://github.com/example/private-kit",
        "--branch",
        "main",
        "--dir",
        "svg",
        "--private",
        "--token-env",
        "TEST_REPO_TOKEN",
        "--no-sync",
        "--data-dir",
        dir,
        "--json",
      ],
      { secrets, env: { DESICAST_TEST_MODE: "1", TEST_REPO_TOKEN: secretToken } },
    );
    assert.equal(sourceAdd.code, 0);
    assert.doesNotMatch(sourceAdd.stdout, /ghp_cli_test_secret_987654/);
    const addedRepo = JSON.parse(sourceAdd.stdout);
    assert.equal(await secrets.get(`repository:${addedRepo.id}`), secretToken);

    const sourceRemove = await execCli(
      ["source", "remove", addedRepo.id, "--data-dir", dir, "--json"],
      { secrets },
    );
    assert.equal(sourceRemove.code, 0);
    assert.equal(await secrets.get(`repository:${addedRepo.id}`), undefined);

    // model add + list + remove
    const modelAdd = await execCli(
      [
        "model",
        "add",
        "--base-url",
        "https://api.openai.com/v1",
        "--model",
        "gpt-4o-mini",
        "--api-key-env",
        "TEST_MODEL_KEY",
        "--data-dir",
        dir,
        "--json",
      ],
      { secrets, env: { DESICAST_TEST_MODE: "1", TEST_MODEL_KEY: "sk-test-secret" } },
    );
    assert.equal(modelAdd.code, 0);
    assert.doesNotMatch(modelAdd.stdout, /sk-test-secret/);
    const addedModel = JSON.parse(modelAdd.stdout);
    assert.equal(addedModel.hasKey, true);

    const modelRemove = await execCli(
      ["model", "remove", addedModel.id, "--data-dir", dir, "--json"],
      { secrets },
    );
    assert.equal(modelRemove.code, 0);

    // setup mcp & setup codex
    const mcpSetup = await execCli(["setup", "mcp", "--client", "codex", "--json"], {
      secrets,
    });
    assert.equal(mcpSetup.code, 0);
    const mcpJson = JSON.parse(mcpSetup.stdout);
    assert.match(mcpJson.codexCommand, /codex mcp add desicast/);
    assert.match(mcpJson.tomlConfig, /\[mcp_servers\.desicast\]/);

    const stageDir = join(dir, "codex-marketplace");
    const codexSetup = await execCli(
      ["setup", "codex", "--target-dir", stageDir, "--json"],
      { secrets },
    );
    assert.equal(codexSetup.code, 0);
    const stagedManifest = JSON.parse(
      await readFile(join(stageDir, ".agents/plugins/marketplace.json"), "utf8"),
    );
    assert.equal(stagedManifest.plugins[0].name, "desicast");

    // status, sources, skill, skills get/install, and interactive HTML preview (zero sharp)
    const statusRes = await execCli(["status", "--data-dir", dir, "--json"], {
      secrets,
    });
    assert.equal(statusRes.code, 0);
    assert.equal(JSON.parse(statusRes.stdout).mode, "cli-on-demand");

    const sourcesRes = await execCli(["sources", "--data-dir", dir, "--json"], {
      secrets,
    });
    assert.equal(sourcesRes.code, 0);
    assert.ok(JSON.parse(sourcesRes.stdout).some((s: Source) => s.id === "repo-demo"));

    const skillRes = await execCli(["skill"], { secrets });
    assert.equal(skillRes.code, 0);
    assert.match(skillRes.stdout, /DesiCast CLI Workflow/);
    assert.match(skillRes.stdout, new RegExp(CLI_VERSION));

    const skillsGetRes = await execCli(["skills", "get", "desicast"], { secrets });
    assert.equal(skillsGetRes.code, 0);
    assert.equal(skillsGetRes.stdout, skillRes.stdout);

    const fakeHome = join(dir, "fake-home");
    const skillsInstallRes = await execCli(
      ["skills", "install", "--agent", "all", "--target-dir", fakeHome, "--json"],
      { secrets },
    );
    assert.equal(skillsInstallRes.code, 0);
    const installedSkills = JSON.parse(skillsInstallRes.stdout).installedPaths as string[];
    assert.equal(installedSkills.length, 2);
    const stubContent = await readFile(installedSkills[0], "utf8");
    assert.match(stubContent, /desicast skill/);

    const htmlFile = join(dir, "preview.html");
    const htmlPreviewRes = await execCli(
      [
        "preview",
        "search",
        "--source",
        "repo-demo",
        "--html",
        htmlFile,
        "--fragment",
        "--data-dir",
        dir,
        "--json",
      ],
      { secrets },
    );
    assert.equal(htmlPreviewRes.code, 0);
    const htmlOut = await readFile(htmlFile, "utf8");
    assert.match(htmlOut, /desicast-preview-root/);
    assert.doesNotMatch(htmlOut, /<!doctype html>/i);

    const fullHtml = renderIconPreviewHtml([teamIcon], { theme: "dark" });
    assert.match(fullHtml, /<!doctype html>/i);

    // installCliSymlink & inspectCliOnPath
    const binDir = join(dir, "bin");
    const targetScript = join(dir, "fake-desicast.mjs");
    await import("node:fs/promises").then((fs) =>
      fs.writeFile(targetScript, "#!/usr/bin/env node\n", { mode: 0o755 }),
    );
    const linked = await installCliSymlink({
      targetPath: targetScript,
      binDir,
      env: { PATH: binDir },
    });
    assert.equal(linked.inPath, true);
    const inspected = await inspectCliOnPath(fakeHome, { PATH: binDir });
    assert.equal(inspected.installed, true);
    assert.equal(inspected.linkPath, linked.linkPath);
  });
});
