import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const exec = promisify(execFile);

export type McpClientKind = "codex" | "claude" | "cursor" | "json";

export interface McpSetupInfo {
  client: McpClientKind;
  command: string;
  args: string[];
  dataDir?: string;
  idleTimeoutSeconds?: number;
  jsonConfig: string;
  tomlConfig: string;
  codexCommand: string;
  claudeCommand: string;
}

function shellQuote(value: string): string {
  if (/^[A-Za-z0-9_./:@=-]+$/.test(value)) return value;
  return `'${value.replaceAll("'", "'\\''")}'`;
}

function tomlString(value: string): string {
  return JSON.stringify(value);
}

export function buildMcpSetup(options: {
  client?: McpClientKind;
  command?: string;
  dataDir?: string;
  includeDataDirArg?: boolean;
  idleTimeoutSeconds?: number;
}): McpSetupInfo {
  const client = options.client ?? "codex";
  const command = options.command?.trim() || "desicast";
  const args = [
    "mcp",
    ...(options.includeDataDirArg && options.dataDir
      ? ["--data-dir", resolve(options.dataDir)]
      : []),
    ...(options.idleTimeoutSeconds && options.idleTimeoutSeconds > 0
      ? ["--idle-timeout", String(options.idleTimeoutSeconds)]
      : []),
  ];
  const jsonConfig = JSON.stringify(
    {
      mcpServers: {
        desicast: {
          command,
          args,
        },
      },
    },
    null,
    2,
  );
  const tomlConfig = [
    "[mcp_servers.desicast]",
    `command = ${tomlString(command)}`,
    `args = [${args.map(tomlString).join(", ")}]`,
  ].join("\n");
  const fullCmd = [command, ...args].map(shellQuote).join(" ");
  const codexCommand = `codex mcp add desicast -- ${fullCmd}`;
  const claudeCommand = `claude mcp add desicast -- ${fullCmd}`;

  return {
    client,
    command,
    args,
    dataDir: options.dataDir ? resolve(options.dataDir) : undefined,
    idleTimeoutSeconds: options.idleTimeoutSeconds,
    jsonConfig,
    tomlConfig,
    codexCommand,
    claudeCommand,
  };
}

export async function writeCodexMcpConfig(setup: McpSetupInfo) {
  try {
    const { stdout, stderr } = await exec("codex", [
      "mcp",
      "add",
      "desicast",
      "--",
      setup.command,
      ...setup.args,
    ]);
    return {
      ok: true as const,
      stdout: stdout.trim(),
      stderr: stderr.trim(),
    };
  } catch (error) {
    const err = error as NodeJS.ErrnoException & { stderr?: string };
    if (err.code === "ENOENT") {
      throw new Error("未检测到 codex 命令，请先安装 Codex CLI 或手动粘贴配置");
    }
    throw new Error(
      err.stderr?.trim() || err.message || "写入 Codex MCP 配置失败",
    );
  }
}

function hasPluginManifest(dir: string): boolean {
  return (
    existsSync(join(dir, "plugin.json")) ||
    existsSync(join(dir, ".codex-plugin", "plugin.json"))
  );
}

export function resolvePluginSourceDir(pluginDir: string): string | undefined {
  const resolved = resolve(pluginDir);
  if (hasPluginManifest(resolved)) return resolved;
  const nested = join(resolved, "plugins", "desicast");
  if (hasPluginManifest(nested)) return nested;
  return undefined;
}

export function locateBundledPluginDir(fromUrl = import.meta.url): string | undefined {
  const here = dirname(fileURLToPath(fromUrl));
  const candidates = [
    resolve(here, "../../plugins/desicast"),
    resolve(here, "../../../plugins/desicast"),
    resolve(process.cwd(), "plugins/desicast"),
  ];
  for (const candidate of candidates) {
    if (hasPluginManifest(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

export async function stageCodexMarketplace(options: {
  sourcePluginDir?: string;
  targetDir?: string;
} = {}): Promise<{ marketplaceDir: string; pluginDir: string }> {
  const sourcePluginDir = options.sourcePluginDir
    ? resolvePluginSourceDir(options.sourcePluginDir)
    : locateBundledPluginDir();
  if (!sourcePluginDir) {
    if (options.sourcePluginDir) {
      throw new Error(
        `指定的插件目录无效：${resolve(options.sourcePluginDir)}（未找到 plugin.json 或 plugins/desicast）`,
      );
    }
    throw new Error(
      "未找到本地 DesiCast 插件目录。独立 CLI 与客户端包默认不含插件，请从 Release 下载独立插件包（desicast-plugin-*.zip）解压后传入 --plugin-dir <路径>，或直接运行 desicast skills install --agent codex",
    );
  }
  const marketplaceDir = resolve(
    options.targetDir ?? join(homedir(), ".desicast", "codex-marketplace"),
  );
  const pluginDir = join(marketplaceDir, "plugins", "desicast");
  const agentsPluginsDir = join(marketplaceDir, ".agents", "plugins");

  await rm(pluginDir, { recursive: true, force: true });
  await mkdir(join(marketplaceDir, "plugins"), { recursive: true });
  await mkdir(agentsPluginsDir, { recursive: true });
  await cp(sourcePluginDir, pluginDir, { recursive: true });

  const marketplaceManifest = {
    name: "desicast",
    interface: {
      displayName: "DesiCast",
    },
    plugins: [
      {
        name: "desicast",
        source: {
          source: "local",
          path: "./plugins/desicast",
        },
        policy: {
          installation: "AVAILABLE",
          authentication: "ON_USE",
        },
        category: "Design",
      },
    ],
  };

  await writeFile(
    join(agentsPluginsDir, "marketplace.json"),
    `${JSON.stringify(marketplaceManifest, null, 2)}\n`,
    "utf8",
  );

  return { marketplaceDir, pluginDir };
}

export async function installCodexPlugin(options: {
  sourcePluginDir?: string;
  targetDir?: string;
} = {}) {
  const staged = await stageCodexMarketplace(options);
  try {
    await exec("codex", ["plugin", "marketplace", "add", staged.marketplaceDir]);
  } catch (error) {
    const err = error as NodeJS.ErrnoException & { stderr?: string };
    if (err.code === "ENOENT") {
      throw new Error(
        `插件市场文件已准备在 ${staged.marketplaceDir}，但未检测到 codex 命令`,
      );
    }
    const stderr = err.stderr?.trim() ?? "";
    if (!/already exists|already configured/i.test(stderr)) {
      throw new Error(stderr || err.message || "添加 Codex 插件市场失败");
    }
  }
  try {
    const { stdout } = await exec("codex", [
      "plugin",
      "add",
      "desicast@desicast",
    ]);
    return {
      ...staged,
      installed: true,
      output: stdout.trim(),
    };
  } catch (error) {
    const err = error as NodeJS.ErrnoException & { stderr?: string };
    throw new Error(
      err.stderr?.trim() || err.message || "安装 DesiCast Codex 插件失败",
    );
  }
}

export async function checkCommandVersion(
  command: string,
  args: string[] = ["--version"],
): Promise<string | undefined> {
  try {
    const { stdout } = await exec(command, args, { timeout: 5000 });
    return stdout.trim().split(/\r?\n/)[0] || undefined;
  } catch {
    return undefined;
  }
}

export async function openDesktopApp(env: NodeJS.ProcessEnv = process.env) {
  if (process.platform !== "darwin") {
    throw new Error("当前仅 macOS 支持唤起 DesiCast 桌面端");
  }
  const appPath =
    env.DESICAST_APP_PATH?.trim() ||
    (existsSync("/Applications/DesiCast.app")
      ? "/Applications/DesiCast.app"
      : undefined);
  const args = appPath ? [appPath] : ["-a", "DesiCast"];
  try {
    await exec("/usr/bin/open", args, { timeout: 10_000 });
    return { opened: true, target: appPath ?? "DesiCast" };
  } catch (error) {
    const err = error as { stderr?: string; message?: string };
    throw new Error(
      err.stderr?.trim() ||
        err.message ||
        "未找到已安装的 DesiCast.app，请确认已安装桌面应用",
    );
  }
}
