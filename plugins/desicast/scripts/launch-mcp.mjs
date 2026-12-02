#!/usr/bin/env node
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const pluginRoot = resolve(here, "..");
const extraArgs = process.argv.slice(2);

function commandExists(cmd) {
  const probe = process.platform === "win32" ? "where" : "which";
  const result = spawnSync(probe, [cmd], { stdio: "ignore" });
  return result.status === 0;
}

function resolveLaunch() {
  const override = process.env.DESICAST_MCP_COMMAND?.trim();
  if (override) {
    return { command: override, args: extraArgs };
  }

  // 1. Standalone CLI installed via npm / pnpm / Homebrew
  if (commandExists("desicast")) {
    return { command: "desicast", args: ["mcp", ...extraArgs] };
  }

  // 2. Bundled CLI inside macOS Electron app (Orca-style)
  const appCli = "/Applications/DesiCast.app/Contents/Resources/bin/desicast";
  if (existsSync(appCli)) {
    return { command: appCli, args: ["mcp", ...extraArgs] };
  }

  // 3. Legacy bundled MCP binary inside macOS Electron app
  const appMcp = "/Applications/DesiCast.app/Contents/Resources/desicast-mcp";
  if (existsSync(appMcp)) {
    return { command: appMcp, args: extraArgs };
  }

  // 4. Sibling dist inside installed npm package (`packages/cli/plugin`)
  const pkgMcp = resolve(pluginRoot, "../dist/mcp.mjs");
  if (existsSync(pkgMcp)) {
    return { command: process.execPath, args: [pkgMcp, ...extraArgs] };
  }

  // 5. Local repository checkout (`plugins/desicast`)
  const repoMcp = resolve(pluginRoot, "../../dist/mcp/server.mjs");
  if (existsSync(repoMcp)) {
    return { command: process.execPath, args: [repoMcp, ...extraArgs] };
  }

  // 6. Fallback via npx
  if (commandExists("npx")) {
    return {
      command: "npx",
      args: ["-y", "desicast", "mcp", ...extraArgs],
    };
  }

  process.stderr.write(
    "未找到 DesiCast CLI 或 MCP 服务，请先运行 npm i -g desicast 或安装 DesiCast.app\n",
  );
  process.exit(1);
}

const target = resolveLaunch();
const child = spawn(target.command, target.args, {
  stdio: "inherit",
  env: process.env,
});

child.on("error", (error) => {
  process.stderr.write(
    `启动 DesiCast MCP 失败 (${target.command}): ${error.message}\n`,
  );
  process.exit(1);
});

child.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  process.exit(code ?? 0);
});
