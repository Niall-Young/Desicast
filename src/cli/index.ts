import { existsSync } from "node:fs";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { IconService } from "../core/service";
import { createDefaultSecrets } from "../core/secrets";
import { defaultDataDir } from "../core/runtime-paths";
import { APP_VERSION } from "../core/version";
import {
  inspectCliOnPath,
  installCliSymlink,
} from "../core/cli-install";
import {
  activePublicCollections,
  addPublicLibrary,
  removePublicLibrary,
} from "../core/library-management";
import { exportSchema, searchSchema } from "../core/contracts";
import type { Icon, SecretStore, Target } from "../core/types";
import {
  buildMcpSetup,
  checkCommandVersion,
  installCodexPlugin,
  locateBundledPluginDir,
  openDesktopApp,
  stageCodexMarketplace,
  writeCodexMcpConfig,
  type McpClientKind,
} from "./setup";
import {
  installSkillStubs,
  renderDesiCastSkill,
  type SkillAgentTarget,
} from "./skill";

export const CLI_VERSION = APP_VERSION;

export interface CliIo {
  stdout: (text: string) => void;
  stderr: (text: string) => void;
  readStdin?: () => Promise<string>;
  env?: NodeJS.ProcessEnv;
  secrets?: SecretStore;
  fetcher?: typeof fetch;
  publicApi?: string;
}

interface ParsedArgs {
  positionals: string[];
  flags: Record<string, string | boolean | string[]>;
}

const VALUE_FLAGS = new Set([
  "data-dir",
  "source",
  "collection",
  "limit",
  "offset",
  "target",
  "size",
  "color",
  "out",
  "html",
  "ids",
  "theme",
  "name",
  "url",
  "branch",
  "dir",
  "username",
  "token-env",
  "query",
  "base-url",
  "model",
  "api-key-env",
  "client",
  "command",
  "target-dir",
  "agent",
  "idle-timeout",
]);

const MULTI_FLAGS = new Set(["dir"]);

function parseArgv(argv: string[]): ParsedArgs {
  const positionals: string[] = [];
  const flags: Record<string, string | boolean | string[]> = {};
  let endOfFlags = false;

  const pushFlag = (key: string, value: string | boolean) => {
    if (MULTI_FLAGS.has(key)) {
      const existing = flags[key];
      const list = Array.isArray(existing) ? existing : [];
      list.push(String(value));
      flags[key] = list;
      return;
    }
    flags[key] = value;
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (endOfFlags) {
      positionals.push(token);
      continue;
    }
    if (token === "--") {
      endOfFlags = true;
      continue;
    }
    if (token === "-h") {
      flags.help = true;
      continue;
    }
    if (token === "-v") {
      flags.version = true;
      continue;
    }
    if (token.startsWith("--")) {
      const eq = token.indexOf("=");
      if (eq > 2) {
        const key = token.slice(2, eq);
        const value = token.slice(eq + 1);
        pushFlag(key, value);
        continue;
      }
      const key = token.slice(2);
      if (VALUE_FLAGS.has(key)) {
        const next = argv[i + 1];
        if (next === undefined || (next.startsWith("--") && next !== "--")) {
          throw new Error(`参数 --${key} 需要提供值`);
        }
        i++;
        pushFlag(key, next);
      } else {
        pushFlag(key, true);
      }
      continue;
    }
    positionals.push(token);
  }

  return { positionals, flags };
}

function stringFlag(flags: ParsedArgs["flags"], key: string): string | undefined {
  const value = flags[key];
  return typeof value === "string" ? value : undefined;
}

function boolFlag(flags: ParsedArgs["flags"], key: string): boolean {
  return flags[key] === true;
}

function numberFlag(flags: ParsedArgs["flags"], key: string): number | undefined {
  const raw = stringFlag(flags, key);
  if (raw === undefined) return undefined;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    throw new Error(`参数 --${key} 必须是有效数字`);
  }
  return parsed;
}

function arrayFlag(flags: ParsedArgs["flags"], key: string): string[] {
  const value = flags[key];
  if (Array.isArray(value)) return value;
  if (typeof value === "string") return [value];
  return [];
}

async function readStreamStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
  }
  return Buffer.concat(chunks).toString("utf8").trim();
}

async function readSecretInput(
  flags: ParsedArgs["flags"],
  envFlagKey: string,
  stdinFlagKey: string,
  io: CliIo,
): Promise<string | undefined> {
  const envName = stringFlag(flags, envFlagKey);
  if (envName) {
    const env = io.env ?? process.env;
    const value = env[envName]?.trim();
    if (!value) throw new Error(`环境变量 ${envName} 未设置或为空`);
    return value;
  }
  if (boolFlag(flags, stdinFlagKey)) {
    const reader = io.readStdin ?? readStreamStdin;
    const value = (await reader()).trim();
    if (!value) throw new Error("标准输入未读取到凭据内容");
    return value;
  }
  return undefined;
}

function resolveSelfCliExecutable(): string {
  const packagedBin = "/Applications/DesiCast.app/Contents/Resources/bin/desicast";
  if (existsSync(packagedBin)) return packagedBin;
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    resolve(here, "../bin/desicast.mjs"),
    resolve(here, "../../dist/cli/index.mjs"),
    resolve(process.cwd(), "dist/cli/index.mjs"),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return process.argv[1] ? resolve(process.argv[1]) : resolve(process.cwd(), "dist/cli/index.mjs");
}

function formatHelp(): string {
  return `DesiCast CLI v${CLI_VERSION}
零常驻公共及团队 SVG 图库命令行工具（与桌面客户端共享本地图库核心）

用法：
  desicast <command> [options]

核心命令（按需执行完即退出，不常驻后台）：
  status [--json]                           查看 CLI、本地图库、来源和 Codex 环境状态
  sources [--json]                          列出公共与团队图标来源（等价于 source list）
  search [query] [options]                  搜索公共与团队图标
  preview [query] [options]                 生成编号 PNG 拼图（--out）或交互式 HTML 预览（--html）
  get <id> [options]                        获取或导出 SVG / HTML / React / Vue / SwiftUI 代码与文件
  sync <sourceId> [--json]                  同步指定团队 Git 仓库（等价于 source sync）
  vision <imagePath> [options]              使用已配置的多模态模型以图搜图
  open                                      按需唤起 macOS DesiCast 桌面端

图库与模型管理：
  source list | add | update | sync | remove
  library list | add | remove
  model list | add | select | remove | test

Agent Skill 与插件接入（推荐零常驻 CLI + Skill）：
  skill                                     输出与当前版本严格匹配的 Agent Skill 指南
  skills get [desicast]                     输出版本匹配的 Skill 文档
  skills install [--agent codex|claude|all] 安装轻量 Skill 入口到 Codex / Claude Code
  setup codex [--plugin-dir <dir>] [--install] [--target-dir <dir>]
                                            从独立插件包或本地源码安装零常驻 Codex 插件
  install-cli [--dir <dir>]                 将 desicast 软链安装到 PATH（默认 ~/.local/bin）
  doctor [--json]                           诊断运行环境（status 别名）

可选按需 MCP（非默认，显式按需启用）：
  mcp [--idle-timeout <sec>] [--data-dir]   启动可选 stdio MCP 服务（含 MCP Apps 预览面板）
  setup mcp [--client codex|claude|cursor|json] [--idle-timeout <sec>]

全局选项：
  --data-dir <dir>                          指定独立数据目录（默认与桌面端共享）
  --json                                    以 JSON 输出结果
  -h, --help                                显示帮助信息
  -v, --version                             显示版本号`;
}

function createService(dataDir: string, io: CliIo): IconService {
  const env = io.env ?? process.env;
  const secrets = io.secrets ?? createDefaultSecrets(dataDir, process.platform, env);
  return new IconService(dataDir, secrets, io.fetcher, io.publicApi);
}

export async function runCli(
  argv: string[],
  io: CliIo = {
    stdout: (text) => process.stdout.write(`${text}\n`),
    stderr: (text) => process.stderr.write(`${text}\n`),
  },
): Promise<number> {
  let parsed: ParsedArgs;
  try {
    parsed = parseArgv(argv);
  } catch (error) {
    io.stderr(error instanceof Error ? error.message : "参数解析失败");
    return 1;
  }

  const { positionals, flags } = parsed;
  const jsonMode = boolFlag(flags, "json");
  const env = io.env ?? process.env;
  const explicitDataDir = stringFlag(flags, "data-dir");
  const dataDir = resolve(explicitDataDir ?? defaultDataDir(process.platform, env));

  if (boolFlag(flags, "version") && !positionals.length) {
    io.stdout(jsonMode ? JSON.stringify({ version: CLI_VERSION }) : CLI_VERSION);
    return 0;
  }

  const command = positionals[0];
  if (!command || boolFlag(flags, "help") || command === "help") {
    io.stdout(formatHelp());
    return 0;
  }

  if (command === "skill") {
    const content = renderDesiCastSkill(CLI_VERSION);
    io.stdout(
      jsonMode
        ? JSON.stringify({ name: "desicast", version: CLI_VERSION, content }, null, 2)
        : content,
    );
    return 0;
  }

  if (command === "skills") {
    const sub = positionals[1] ?? "get";
    try {
      if (sub === "get") {
        const requested = positionals[2] ?? "desicast";
        if (requested !== "desicast" && requested !== "desicast-cli") {
          throw new Error(`未找到技能 ${requested}，可用技能：desicast`);
        }
        const content = renderDesiCastSkill(CLI_VERSION);
        io.stdout(
          jsonMode
            ? JSON.stringify({ name: "desicast", version: CLI_VERSION, content }, null, 2)
            : content,
        );
        return 0;
      }
      if (sub === "install") {
        const agent = (stringFlag(flags, "agent") ?? "all") as SkillAgentTarget;
        if (!["codex", "claude", "all"].includes(agent)) {
          throw new Error("不支持的 --agent 类型，请使用 codex、claude 或 all");
        }
        const installed = await installSkillStubs({
          agent,
          homeDir: stringFlag(flags, "target-dir"),
        });
        if (jsonMode) {
          io.stdout(JSON.stringify(installed, null, 2));
        } else {
          io.stdout(`已安装 DesiCast Skill 入口：\n  ${installed.installedPaths.join("\n  ")}`);
        }
        return 0;
      }
      throw new Error("请指定 skills 子命令：get 或 install");
    } catch (error) {
      io.stderr(error instanceof Error ? error.message : "技能操作失败");
      return 1;
    }
  }

  if (command === "open") {
    try {
      const opened = await openDesktopApp(env);
      if (jsonMode) io.stdout(JSON.stringify(opened, null, 2));
      else io.stdout(`已唤起 DesiCast 桌面端 (${opened.target})`);
      return 0;
    } catch (error) {
      io.stderr(error instanceof Error ? error.message : "唤起桌面端失败");
      return 1;
    }
  }

  if (command === "install-cli") {
    try {
      const binDir = arrayFlag(flags, "dir")[0];
      const installed = await installCliSymlink({
        targetPath: resolveSelfCliExecutable(),
        binDir,
        env,
      });
      if (jsonMode) {
        io.stdout(JSON.stringify(installed, null, 2));
      } else {
        io.stdout(`已安装 CLI 软链：${installed.linkPath} -> ${installed.targetPath}`);
        if (!installed.inPath) {
          io.stdout(`提示：请将 ${installed.binDir} 加入 PATH 后重新打开终端`);
        }
      }
      return 0;
    } catch (error) {
      io.stderr(error instanceof Error ? error.message : "安装 CLI 失败");
      return 1;
    }
  }

  if (command === "mcp") {
    const idleTimeoutSeconds = numberFlag(flags, "idle-timeout");
    const here = dirname(fileURLToPath(import.meta.url));
    const siblingMcp = [
      join(here, "mcp.mjs"),
      join(here, "../mcp/server.mjs"),
    ].find((candidate) => existsSync(candidate));
    const mcpModulePath = siblingMcp
      ? pathToFileURL(siblingMcp).href
      : "../mcp/create-server";
    const { runMcpServer } = (await import(mcpModulePath)) as typeof import("../mcp/create-server");
    await runMcpServer({
      dataDir,
      secrets: io.secrets,
      fetcher: io.fetcher,
      publicApi: io.publicApi,
      version: CLI_VERSION,
      idleTimeoutSeconds,
    });
    return 0;
  }

  if (command === "setup") {
    const sub = positionals[1];
    try {
      if (sub === "skill") {
        const agent = (stringFlag(flags, "agent") ?? "all") as SkillAgentTarget;
        if (!["codex", "claude", "all"].includes(agent)) {
          throw new Error("不支持的 --agent 类型，请使用 codex、claude 或 all");
        }
        const installed = await installSkillStubs({
          agent,
          homeDir: stringFlag(flags, "target-dir"),
        });
        if (jsonMode) {
          io.stdout(JSON.stringify(installed, null, 2));
        } else {
          io.stdout(`已安装 DesiCast Skill 入口：\n  ${installed.installedPaths.join("\n  ")}`);
        }
        return 0;
      }

      if (sub === "codex") {
        const targetDir = stringFlag(flags, "target-dir");
        const sourcePluginDir = stringFlag(flags, "plugin-dir");
        if (boolFlag(flags, "install")) {
          const installed = await installCodexPlugin({
            sourcePluginDir,
            targetDir,
          });
          if (jsonMode) {
            io.stdout(JSON.stringify(installed, null, 2));
          } else {
            io.stdout(
              `已安装零常驻 DesiCast Codex 插件\n市场目录：${installed.marketplaceDir}\n插件目录：${installed.pluginDir}`,
            );
          }
          return 0;
        }
        const staged = await stageCodexMarketplace({
          sourcePluginDir,
          targetDir,
        });
        const commands = [
          `codex plugin marketplace add ${JSON.stringify(staged.marketplaceDir)}`,
          "codex plugin add desicast@desicast",
        ];
        if (jsonMode) {
          io.stdout(JSON.stringify({ ...staged, installed: false, commands }, null, 2));
        } else {
          io.stdout(
            `已生成零常驻 Codex 插件市场目录：${staged.marketplaceDir}\n\n运行以下命令完成安装（或追加 --install 自动安装）：\n  ${commands.join("\n  ")}`,
          );
        }
        return 0;
      }

      if (sub === "mcp") {
        const client = (stringFlag(flags, "client") ?? "codex") as McpClientKind;
        if (!["codex", "claude", "cursor", "json"].includes(client)) {
          throw new Error("不支持的客户端类型，请使用 codex、claude、cursor 或 json");
        }
        const setup = buildMcpSetup({
          client,
          command: stringFlag(flags, "command"),
          dataDir: explicitDataDir,
          includeDataDirArg: Boolean(explicitDataDir),
          idleTimeoutSeconds: numberFlag(flags, "idle-timeout"),
        });
        let written = false;
        if (boolFlag(flags, "write")) {
          if (client !== "codex") {
            throw new Error("当前 --write 仅支持自动写入 codex，其他客户端请复制下方配置");
          }
          await writeCodexMcpConfig(setup);
          written = true;
        }
        if (jsonMode) {
          io.stdout(JSON.stringify({ ...setup, written, optional: true }, null, 2));
        } else if (client === "codex") {
          if (written) {
            io.stdout("已将可选 DesiCast MCP 注册到 Codex（日常更推荐使用零常驻 CLI + Skill）");
          } else {
            io.stdout(`可选按需 MCP 配置（日常推荐使用零常驻 desicast setup codex --install）：\n  ${setup.codexCommand}\n\n或添加到 ~/.codex/config.toml：\n${setup.tomlConfig}`);
          }
        } else if (client === "claude") {
          io.stdout(`可选 MCP 快捷命令：\n  ${setup.claudeCommand}\n\n或使用 JSON 配置：\n${setup.jsonConfig}`);
        } else {
          io.stdout(setup.jsonConfig);
        }
        return 0;
      }

      throw new Error("请指定 setup 子命令：codex、skill 或 mcp");
    } catch (error) {
      io.stderr(error instanceof Error ? error.message : "配置失败");
      return 1;
    }
  }

  const service = createService(dataDir, io);
  try {
    if (command === "status" || command === "doctor") {
      const [gitVersion, codexVersion, sources, cliPath] = await Promise.all([
        checkCommandVersion("git"),
        checkCommandVersion("codex"),
        service.sources(),
        inspectCliOnPath(undefined, env),
      ]);
      const pluginDir = locateBundledPluginDir();
      const activeLibraries = activePublicCollections(service.store);
      const report = {
        version: CLI_VERSION,
        mode: "cli-on-demand",
        node: process.version,
        platform: process.platform,
        dataDir,
        databaseExists: existsSync(join(dataDir, "desicast.sqlite")),
        cliInstalled: cliPath.installed,
        cliPath: cliPath.linkPath ?? null,
        cliInPath: cliPath.inPath,
        git: gitVersion ?? null,
        codex: codexVersion ?? null,
        bundledPluginDir: pluginDir ?? null,
        activePublicLibraries: activeLibraries,
        sourceCount: sources.length,
        teamRepositoryCount: sources.filter((s) => s.kind === "repository").length,
      };
      if (jsonMode) {
        io.stdout(JSON.stringify(report, null, 2));
      } else {
        io.stdout(
          [
            `DesiCast CLI: v${report.version}（按需运行，零后台常驻）`,
            `Node.js: ${report.node} (${report.platform})`,
            `数据目录: ${report.dataDir}`,
            `CLI 路径: ${report.cliPath ?? "未安装到 PATH（可运行 desicast install-cli）"}`,
            `Git: ${report.git ?? "未检测到"}`,
            `Codex CLI: ${report.codex ?? "未检测到"}`,
            `本地 Codex 插件: ${report.bundledPluginDir ?? "未内置（可下载独立插件包或运行 desicast skills install）"}`,
            `已启用公共图库: ${report.activePublicLibraries.join(", ") || "无"}`,
            `已配置团队仓库: ${report.teamRepositoryCount}`,
          ].join("\n"),
        );
      }
      return 0;
    }

    if (command === "sources") {
      const sources = await service.sources();
      if (jsonMode) {
        io.stdout(JSON.stringify(sources, null, 2));
      } else {
        for (const source of sources) {
          const extra =
            source.kind === "repository"
              ? `${source.url} (${source.branch ?? "main"}) · ${source.iconCount} 个图标`
              : `开源图库 · 已缓存 ${source.iconCount} 个图标`;
          io.stdout(`${source.id}  ${source.name}  ${extra}`);
        }
      }
      return 0;
    }

    if (command === "sync") {
      const id = positionals[1];
      if (!id) throw new Error("请提供要同步的仓库 ID");
      const synced = await service.sync(id);
      if (jsonMode) {
        io.stdout(JSON.stringify(synced, null, 2));
      } else {
        io.stdout(
          `同步完成：${synced.name} (${synced.commit?.slice(0, 7) ?? "-"}) · ${synced.iconCount} 个图标`,
        );
      }
      return 0;
    }

    if (command === "search") {
      const query = positionals.slice(1).join(" ");
      const input = searchSchema.parse({
        query,
        sourceId: stringFlag(flags, "source"),
        collection: stringFlag(flags, "collection"),
        limit: numberFlag(flags, "limit") ?? 24,
        offset: numberFlag(flags, "offset") ?? 0,
      });
      const found = await service.search(input);
      const summary = {
        ...found,
        icons: found.icons.map(({ svg, ...meta }) => meta),
      };
      if (jsonMode) {
        io.stdout(JSON.stringify(summary, null, 2));
      } else {
        if (!summary.icons.length) {
          io.stdout(summary.warning || "未找到匹配的图标");
        } else {
          for (const [index, icon] of summary.icons.entries()) {
            io.stdout(
              `${String(index + 1).padStart(2, " ")}. ${icon.id}  [${icon.collection}]  ${icon.name}`,
            );
          }
          io.stdout(`\n共 ${summary.total} 个结果，当前显示 ${summary.icons.length} 个`);
          if (summary.warning) io.stderr(`提示：${summary.warning}`);
        }
      }
      return 0;
    }

    if (command === "preview") {
      const rawIds = stringFlag(flags, "ids");
      const query = positionals.slice(1).join(" ");
      const theme = stringFlag(flags, "theme") === "dark" ? "dark" : "light";
      const htmlPathFlag = stringFlag(flags, "html");
      const maxLimit = htmlPathFlag ? 48 : 16;
      let icons: Icon[] = [];
      if (rawIds) {
        const ids = rawIds
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean)
          .slice(0, maxLimit);
        for (const id of ids) {
          const exported = await service.getIcon({ id, target: "svg" });
          icons.push(exported.icon);
        }
      } else {
        const found = await service.search({
          query,
          sourceId: stringFlag(flags, "source"),
          collection: stringFlag(flags, "collection"),
          limit: Math.min(numberFlag(flags, "limit") ?? (htmlPathFlag ? 16 : 8), maxLimit),
        });
        icons = found.icons.slice(0, maxLimit);
      }
      if (!icons.length) throw new Error("未找到可预览的图标");

      const preview = await import("../core/preview");
      const title = query ? `DesiCast · ${query}` : "DesiCast 图标预览";

      if (htmlPathFlag) {
        const htmlOut = resolve(htmlPathFlag);
        const html = preview.renderIconPreviewHtml(icons, {
          theme,
          title,
          fragment: boolFlag(flags, "fragment"),
        });
        await mkdir(dirname(htmlOut), { recursive: true });
        await writeFile(htmlOut, html, "utf8");
        const output = {
          format: "html",
          fragment: boolFlag(flags, "fragment"),
          path: htmlOut,
          theme,
          count: icons.length,
          icons: icons.map(({ svg, ...meta }, index) => ({
            index: index + 1,
            ...meta,
          })),
        };
        if (jsonMode) {
          io.stdout(JSON.stringify(output, null, 2));
        } else {
          io.stdout(`已生成交互式 HTML 预览：${htmlOut}（共 ${icons.length} 个图标）`);
        }
        return 0;
      }

      const sheet = await preview.renderIconContactSheet(icons, { theme, title });
      const outPath = resolve(
        stringFlag(flags, "out") ?? join(process.cwd(), "desicast-preview.png"),
      );
      await mkdir(dirname(outPath), { recursive: true });
      await writeFile(outPath, sheet.buffer);
      const output = {
        format: "png",
        path: outPath,
        width: sheet.width,
        height: sheet.height,
        theme,
        icons: icons.map(({ svg, ...meta }, index) => ({
          index: index + 1,
          ...meta,
        })),
      };
      if (jsonMode) {
        io.stdout(JSON.stringify(output, null, 2));
      } else {
        io.stdout(`已生成预览拼图：${outPath} (${sheet.width}×${sheet.height})`);
        for (const item of output.icons) {
          io.stdout(`  #${item.index} ${item.id} (${item.collection})`);
        }
      }
      return 0;
    }

    if (command === "get" || command === "export") {
      const id = positionals[1];
      if (!id) throw new Error("请提供图标 ID，例如 desicast get public:lucide:search");
      const input = exportSchema.parse({
        id,
        target: (stringFlag(flags, "target") ?? "svg") as Target,
        size: numberFlag(flags, "size"),
        color: stringFlag(flags, "color"),
      });
      const exported = await service.getIcon(input);
      const outDir = stringFlag(flags, "out");
      const writtenFiles: string[] = [];
      if (outDir) {
        const base = resolve(outDir);
        const force = boolFlag(flags, "force");
        for (const file of exported.files) {
          const targetPath = resolve(base, file.path);
          if (!targetPath.startsWith(base)) {
            throw new Error(`导出路径越界：${file.path}`);
          }
          if (!force && existsSync(targetPath)) {
            throw new Error(`目标文件已存在：${targetPath}（可添加 --force 覆盖）`);
          }
        }
        for (const file of exported.files) {
          const targetPath = resolve(base, file.path);
          await mkdir(dirname(targetPath), { recursive: true });
          await writeFile(targetPath, file.content, "utf8");
          writtenFiles.push(targetPath);
        }
      }
      const { previewSvg, icon, ...rest } = exported;
      const { svg, ...iconMeta } = icon;
      const payload = { ...rest, icon: iconMeta, ...(outDir ? { writtenFiles } : {}) };
      if (jsonMode) {
        io.stdout(JSON.stringify(payload, null, 2));
      } else if (outDir) {
        io.stdout(`已导出 ${exported.icon.id} (${exported.target}) 到 ${resolve(outDir)}`);
        for (const file of writtenFiles) io.stdout(`  ${file}`);
      } else {
        io.stdout(exported.code);
      }
      return 0;
    }

    if (command === "source") {
      const sub = positionals[1] ?? "list";
      if (sub === "list") {
        const sources = await service.sources();
        if (jsonMode) {
          io.stdout(JSON.stringify(sources, null, 2));
        } else {
          for (const source of sources) {
            const extra =
              source.kind === "repository"
                ? `${source.url} (${source.branch ?? "main"}) · ${source.iconCount} 个图标`
                : `开源图库 · 已缓存 ${source.iconCount} 个图标`;
            io.stdout(`${source.id}  ${source.name}  ${extra}`);
          }
        }
        return 0;
      }
      if (sub === "add") {
        const name = stringFlag(flags, "name");
        const url = stringFlag(flags, "url");
        if (!name || !url) {
          throw new Error("添加团队仓库需要提供 --name 和 --url");
        }
        const isPrivate = boolFlag(flags, "private");
        const token = await readSecretInput(flags, "token-env", "token-stdin", io);
        const dirs = arrayFlag(flags, "dir");
        const created = await service.addRepository({
          name,
          url,
          branch: stringFlag(flags, "branch") ?? "main",
          directories: dirs.length ? dirs : ["."],
          access: isPrivate || token ? "private" : "public",
          username: stringFlag(flags, "username"),
          token,
          allowVision: !boolFlag(flags, "no-vision"),
        });
        const finalSource = boolFlag(flags, "no-sync")
          ? created
          : await service.sync(created.id);
        if (jsonMode) {
          io.stdout(JSON.stringify(finalSource, null, 2));
        } else {
          io.stdout(
            `已添加仓库 ${finalSource.name} (${finalSource.id})，已索引 ${finalSource.iconCount} 个图标`,
          );
        }
        return 0;
      }
      if (sub === "update") {
        const id = positionals[2];
        if (!id) throw new Error("请提供要更新的仓库 ID");
        const existing = service.store.source(id);
        if (!existing || existing.kind !== "repository") {
          throw new Error("仓库不存在");
        }
        const token = await readSecretInput(flags, "token-env", "token-stdin", io);
        const dirs = arrayFlag(flags, "dir");
        const access = boolFlag(flags, "public")
          ? "public"
          : boolFlag(flags, "private") || token
            ? "private"
            : existing.access;
        const allowVision = boolFlag(flags, "no-vision")
          ? false
          : boolFlag(flags, "vision")
            ? true
            : existing.allowVision;
        const updated = await service.updateRepository(id, {
          name: stringFlag(flags, "name") ?? existing.name,
          url: stringFlag(flags, "url") ?? existing.url ?? "",
          branch: stringFlag(flags, "branch") ?? existing.branch ?? "main",
          directories: dirs.length ? dirs : (existing.directories ?? ["."]),
          access,
          username: stringFlag(flags, "username") ?? existing.username,
          token,
          allowVision,
        });
        if (jsonMode) {
          io.stdout(JSON.stringify(updated, null, 2));
        } else {
          io.stdout(`已更新仓库 ${updated.name} (${updated.id})`);
        }
        return 0;
      }
      if (sub === "sync") {
        const id = positionals[2];
        if (!id) throw new Error("请提供要同步的仓库 ID");
        const synced = await service.sync(id);
        if (jsonMode) {
          io.stdout(JSON.stringify(synced, null, 2));
        } else {
          io.stdout(
            `同步完成：${synced.name} (${synced.commit?.slice(0, 7) ?? "-"}) · ${synced.iconCount} 个图标`,
          );
        }
        return 0;
      }
      if (sub === "remove") {
        const id = positionals[2];
        if (!id) throw new Error("请提供要移除的仓库 ID");
        await service.removeRepository(id);
        if (jsonMode) {
          io.stdout(JSON.stringify({ removed: id }));
        } else {
          io.stdout(`已移除仓库 ${id}`);
        }
        return 0;
      }
      throw new Error(`未知的 source 子命令：${sub}`);
    }

    if (command === "library") {
      const sub = positionals[1] ?? "list";
      if (sub === "list") {
        const active = new Set(activePublicCollections(service.store));
        const installedOnly = boolFlag(flags, "installed");
        const availableOnly = boolFlag(flags, "available");
        const query = (stringFlag(flags, "query") ?? "").trim().toLowerCase();
        const limit = numberFlag(flags, "limit") ?? 40;
        let items: Array<{ id: string; name: string; total?: number; license?: string; active: boolean }>;
        if (installedOnly && !query) {
          items = Array.from(active).map((id) => ({ id, name: id, active: true }));
        } else {
          const all = await service.collections();
          items = all
            .map((c) => ({
              id: c.id,
              name: c.name,
              total: c.total,
              license: c.license,
              active: active.has(c.id),
            }))
            .filter((item) => {
              if (installedOnly && !item.active) return false;
              if (availableOnly && item.active) return false;
              if (!query) return true;
              return `${item.id} ${item.name}`.toLowerCase().includes(query);
            })
            .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name));
        }
        const sliced = items.slice(0, limit);
        if (jsonMode) {
          io.stdout(JSON.stringify({ activeLibraries: Array.from(active), total: items.length, libraries: sliced }, null, 2));
        } else {
          for (const item of sliced) {
            const status = item.active ? "[已启用]" : "[未启用]";
            const count = item.total !== undefined ? ` · ${item.total} 个图标` : "";
            io.stdout(`${status} ${item.id}  ${item.name}${count}`);
          }
        }
        return 0;
      }
      if (sub === "add") {
        const id = positionals[2];
        if (!id) throw new Error("请提供要启用的公共图库前缀，例如 heroicons");
        addPublicLibrary(service.store, id);
        const activeLibraries = activePublicCollections(service.store);
        if (jsonMode) {
          io.stdout(JSON.stringify({ added: id, activeLibraries }, null, 2));
        } else {
          io.stdout(`已启用公共图库 ${id}`);
        }
        return 0;
      }
      if (sub === "remove") {
        const id = positionals[2];
        if (!id) throw new Error("请提供要移除的公共图库前缀");
        removePublicLibrary(service.store, id);
        const activeLibraries = activePublicCollections(service.store);
        if (jsonMode) {
          io.stdout(JSON.stringify({ removed: id, activeLibraries }, null, 2));
        } else {
          io.stdout(`已移除公共图库 ${id}`);
        }
        return 0;
      }
      throw new Error(`未知的 library 子命令：${sub}`);
    }

    if (command === "model") {
      const sub = positionals[1] ?? "list";
      if (sub === "list") {
        const settings = await service.settings();
        if (jsonMode) {
          io.stdout(
            JSON.stringify(
              { active: settings.model, providers: settings.modelProviders ?? [] },
              null,
              2,
            ),
          );
        } else {
          const providers = settings.modelProviders ?? [];
          if (!providers.length) {
            io.stdout("尚未配置视觉模型供应商");
          } else {
            for (const provider of providers) {
              const mark = provider.id === settings.model.id ? "*" : " ";
              io.stdout(
                `${mark} ${provider.id}  ${provider.model}  ${provider.baseUrl}  ${provider.hasKey ? "已配置密钥" : "无密钥"}`,
              );
            }
          }
        }
        return 0;
      }
      if (sub === "add") {
        const baseUrl = stringFlag(flags, "base-url");
        const model = stringFlag(flags, "model");
        if (!baseUrl || !model) {
          throw new Error("添加模型供应商需要提供 --base-url 和 --model");
        }
        const apiKey = await readSecretInput(
          flags,
          "api-key-env",
          "api-key-stdin",
          io,
        );
        const updated = await service.addModelProvider({ baseUrl, model, apiKey });
        if (jsonMode) {
          io.stdout(JSON.stringify(updated.model, null, 2));
        } else {
          io.stdout(`已添加并启用视觉模型 ${updated.model.model} (${updated.model.id})`);
        }
        return 0;
      }
      if (sub === "select") {
        const id = positionals[2];
        if (!id) throw new Error("请提供要切换的模型供应商 ID");
        const updated = await service.selectModelProvider(id);
        if (jsonMode) {
          io.stdout(JSON.stringify(updated.model, null, 2));
        } else {
          io.stdout(`已切换到视觉模型 ${updated.model.model}`);
        }
        return 0;
      }
      if (sub === "remove") {
        const id = positionals[2];
        if (!id) throw new Error("请提供要移除的模型供应商 ID");
        await service.removeModelProvider(id);
        if (jsonMode) {
          io.stdout(JSON.stringify({ removed: id }));
        } else {
          io.stdout(`已移除模型供应商 ${id}`);
        }
        return 0;
      }
      if (sub === "test") {
        const baseUrl = stringFlag(flags, "base-url");
        const model = stringFlag(flags, "model");
        const apiKey = await readSecretInput(
          flags,
          "api-key-env",
          "api-key-stdin",
          io,
        );
        const draft = baseUrl && model ? { baseUrl, model, apiKey } : undefined;
        const result = await service.testModel(draft);
        if (jsonMode) {
          io.stdout(JSON.stringify(result, null, 2));
        } else {
          io.stdout(`模型连接正常，识别关键词：${result.keywords.join(", ")}`);
        }
        return 0;
      }
      throw new Error(`未知的 model 子命令：${sub}`);
    }

    if (command === "vision") {
      const imagePath = positionals[1];
      if (!imagePath) throw new Error("请提供本地图片路径");
      const fullPath = resolve(imagePath);
      const extension = extname(fullPath).toLowerCase();
      const mime: Record<string, string> = {
        ".png": "png",
        ".jpg": "jpeg",
        ".jpeg": "jpeg",
        ".webp": "webp",
      };
      const fileStat = await stat(fullPath);
      if (!mime[extension] || !fileStat.isFile() || fileStat.size > 8 * 1024 * 1024) {
        throw new Error("图片必须是小于 8 MB 的 PNG、JPEG 或 WebP 文件");
      }
      const dataUrl = `data:image/${mime[extension]};base64,${(await readFile(fullPath)).toString("base64")}`;
      const found = await service.vision({
        dataUrl,
        sourceId: stringFlag(flags, "source"),
        collection: stringFlag(flags, "collection"),
        limit: numberFlag(flags, "limit") ?? 12,
      });
      const summary = {
        ...found,
        icons: found.icons.map(({ svg, ...meta }) => meta),
      };
      if (jsonMode) {
        io.stdout(JSON.stringify(summary, null, 2));
      } else {
        for (const [index, icon] of summary.icons.entries()) {
          io.stdout(
            `${String(index + 1).padStart(2, " ")}. ${icon.id}  [${icon.collection}]${icon.reason ? `  ${icon.reason}` : ""}`,
          );
        }
      }
      return 0;
    }

    throw new Error(`未知命令：${command}（运行 desicast --help 查看可用命令）`);
  } catch (error) {
    io.stderr(error instanceof Error ? error.message : "操作失败");
    return 1;
  } finally {
    service.close();
  }
}
