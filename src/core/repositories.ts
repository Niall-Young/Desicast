import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import {
  mkdtemp,
  mkdir,
  writeFile,
  readdir,
  readFile,
  rm,
  realpath,
  stat,
} from "node:fs/promises";
import { join, resolve, relative, sep } from "node:path";
import { randomUUID } from "node:crypto";
import { Store } from "./store";
import { sanitizeSvg } from "./svg";
import type { Icon, Source, SecretStore } from "./types";
import {
  effectiveProxy,
  gitProxyEnv,
  isLoopbackHost,
  localCredential,
  mergedPath,
  stripProxyEnv,
  systemGitProxyEnv,
} from "./repository-access";
const exec = promisify(execFile);
const MAX_SVG_BYTES = 1_000_000;
const MAX_REPOSITORY_ICONS = 50_000;

interface ExecErrorLike {
  code?: string | number;
  killed?: boolean;
  signal?: string | null;
  stderr?: string | Buffer;
  message?: string;
}

class SyncValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SyncValidationError";
  }
}

function errorStderr(error: unknown): string {
  const value = (error as ExecErrorLike | undefined)?.stderr;
  if (typeof value === "string") return value;
  if (Buffer.isBuffer(value)) return value.toString("utf8");
  return "";
}

export function classifyGitSyncError(error: unknown, branch: string): string {
  const err = error as ExecErrorLike | undefined;
  const stderr = errorStderr(error);
  const message = typeof err?.message === "string" ? err.message : "";
  const combined = `${stderr}\n${message}`;
  if (err?.code === "ENOENT") {
    return "未检测到 Git，请先安装 Git 后重试";
  }
  if (err?.code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER") {
    return "仓库文件列表过大，请缩小索引目录后重试";
  }
  if (
    err?.killed ||
    err?.code === "ETIMEDOUT" ||
    /timed out|operation timed out|timeout|operation too slow/i.test(combined)
  ) {
    return "Git 同步超时，请检查网络连接或代理设置后重试";
  }
  if (/remote branch .* not found|couldn't find remote ref/i.test(combined)) {
    return `未找到分支 ${branch}，请检查分支名称是否正确`;
  }
  if (
    /authentication failed|could not read username|could not read password|invalid username or token|401|403|permission denied|terminal prompts disabled|access denied/i.test(
      combined,
    )
  ) {
    return "仓库认证失败，请检查访问令牌或本机 Git / gh / glab 授权";
  }
  if (
    /repository not found|does not appear to be a git repository|\b404\b/i.test(
      combined,
    )
  ) {
    return "未找到该仓库，请检查仓库地址或访问权限";
  }
  if (
    /could not resolve host|failed to connect|proxy|ssl|tls|gnutls|schannel|unable to access|connection reset|empty reply|recv failure|early eof|network is unreachable|cannot communicate securely/i.test(
      combined,
    )
  ) {
    return "网络连接失败，请检查网络或系统代理设置后重试";
  }
  return "Git 同步失败，请检查仓库地址、分支、访问凭证和网络";
}

export function isRetryableNetworkError(error: unknown): boolean {
  const err = error as ExecErrorLike | undefined;
  if (
    err?.code === "ENOENT" ||
    err?.code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER"
  ) {
    return false;
  }
  const combined = `${errorStderr(error)}\n${typeof err?.message === "string" ? err.message : ""}`;
  if (
    /authentication failed|could not read username|could not read password|invalid username or token|401|403|permission denied|terminal prompts disabled|access denied|remote branch .* not found|couldn't find remote ref|repository not found|\b404\b/i.test(
      combined,
    )
  ) {
    return false;
  }
  if (err?.killed || err?.code === "ETIMEDOUT") {
    return true;
  }
  return /timed out|operation timed out|timeout|operation too slow|ssl_error_syscall|ssl_connect|connection reset|empty reply|recv failure|early eof|unexpected disconnect|rpc failed|failed to connect|could not connect to proxy|proxy connect aborted/i.test(
    combined,
  );
}

export interface GitSyncRetryAttempt {
  label: "retry" | "system-proxy" | "direct";
  env: NodeJS.ProcessEnv;
}

export function buildGitSyncFallbackAttempts(
  url: string,
  currentEnv: NodeJS.ProcessEnv,
  liveSystemProxy: Record<string, string>,
): GitSyncRetryAttempt[] {
  if (isLoopbackHost(url)) {
    return [{ label: "retry", env: currentEnv }];
  }
  const currentProxy = effectiveProxy(currentEnv);
  const systemProxy = effectiveProxy(liveSystemProxy);
  const attempts: GitSyncRetryAttempt[] = [];
  if (systemProxy !== currentProxy) {
    if (systemProxy) {
      attempts.push({
        label: "system-proxy",
        env: { ...stripProxyEnv(currentEnv), ...liveSystemProxy },
      });
    } else {
      attempts.push({
        label: "direct",
        env: stripProxyEnv(currentEnv),
      });
    }
  }
  if (currentProxy) {
    if (systemProxy === currentProxy) {
      attempts.push({ label: "retry", env: currentEnv });
    }
    if (!attempts.some((attempt) => attempt.label === "direct")) {
      attempts.push({
        label: "direct",
        env: stripProxyEnv(currentEnv),
      });
    }
  } else if (attempts.length === 0) {
    attempts.push({ label: "retry", env: currentEnv });
  }
  return attempts;
}

export function formatGitSyncDiagnostic(
  phase: string,
  error: unknown,
  elapsedMs: number,
  secretsToRedact: Array<string | undefined> = [],
): string {
  const err = error as ExecErrorLike | undefined;
  const meta: string[] = [phase, `${elapsedMs}ms`];
  if (err?.code !== undefined) meta.push(`code=${String(err.code)}`);
  if (err?.signal) meta.push(`signal=${err.signal}`);
  if (err?.killed) meta.push("killed=true");
  let detail = (errorStderr(error) || err?.message || "")
    .replace(/\r?\n+/g, " | ")
    .trim();
  detail = detail
    .replace(/(https?:\/\/)[^@\s/]+@/gi, "$1***@")
    .replace(/(authorization:\s*)[^\s|]+(?:\s+[^\s|]+)?/gi, "$1***");
  for (const secret of secretsToRedact) {
    if (secret) detail = detail.replaceAll(secret, "***");
  }
  if (detail.length > 240) detail = `${detail.slice(0, 237)}...`;
  return detail ? `[${meta.join(", ")}] ${detail}` : `[${meta.join(", ")}]`;
}

function shouldFallbackFromPartialClone(error: unknown): boolean {
  if (error instanceof SyncValidationError) return false;
  const err = error as ExecErrorLike | undefined;
  if (
    err?.code === "ENOENT" ||
    err?.code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER" ||
    err?.killed ||
    err?.code === "ETIMEDOUT"
  ) {
    return false;
  }
  const combined = `${errorStderr(error)}\n${typeof err?.message === "string" ? err.message : ""}`;
  if (
    /authentication failed|could not read username|could not read password|invalid username or token|401|403|permission denied|terminal prompts disabled|access denied|remote branch .* not found|couldn't find remote ref|repository not found|\b404\b|timed out|operation timed out|operation too slow/i.test(
      combined,
    )
  ) {
    return false;
  }
  return true;
}

interface TreeEntry {
  mode: string;
  type: string;
  path: string;
}

function parseLsTreeEntries(output: string): TreeEntry[] {
  const entries: TreeEntry[] = [];
  for (const record of output.split("\0")) {
    if (!record) continue;
    const tab = record.indexOf("\t");
    if (tab < 0) continue;
    const meta = record.slice(0, tab).trim().split(/\s+/);
    if (meta.length < 3) continue;
    const [mode, type] = meta;
    const path = record.slice(tab + 1);
    entries.push({ mode, type, path });
  }
  return entries;
}

function escapeSparseCheckoutPattern(path: string): string {
  const escaped = path
    .replace(/([\\*?[\]])/g, "\\$1")
    .replace(/ $/g, "\\ ");
  return `/${escaped}`;
}

async function applySparseCheckoutPatterns(
  tree: string,
  patterns: string[],
  env: NodeJS.ProcessEnv,
) {
  await exec(
    "git",
    [
      "-C",
      tree,
      "-c",
      "core.hooksPath=/dev/null",
      "-c",
      "protocol.file.allow=never",
      "sparse-checkout",
      "init",
      "--no-cone",
    ],
    { env, timeout: 30_000 },
  );
  await new Promise<void>((resolvePromise, reject) => {
    const child = spawn(
      "git",
      [
        "-C",
        tree,
        "-c",
        "core.hooksPath=/dev/null",
        "-c",
        "protocol.file.allow=never",
        "sparse-checkout",
        "set",
        "--no-cone",
        "--stdin",
      ],
      { env, stdio: ["pipe", "ignore", "pipe"] },
    );
    let stderr = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, 30_000);
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolvePromise();
      else {
        const error = new Error(
          stderr.trim() ||
            (timedOut
              ? "sparse-checkout timed out"
              : `sparse-checkout exited ${code}`),
        ) as Error & ExecErrorLike;
        if (timedOut) {
          error.code = "ETIMEDOUT";
          error.killed = true;
        }
        reject(error);
      }
    });
    child.stdin.end(`${patterns.join("\n")}\n`);
  });
}

export function repositoryUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("请输入 HTTPS Git 仓库地址");
  }
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !url.pathname.replace(/\//g, "")
  )
    throw new Error("仓库地址必须为不含凭证、参数或片段的 HTTPS URL");
  return url.toString().replace(/\/$/, "");
}
export function repositoryDirectories(directories: string[]) {
  return [
    ...new Set(
      directories.map(
        (value) =>
          value
            .trim()
            .replace(/\\/g, "/")
            .replace(/^\.\//, "")
            .replace(/\/$/, "") || ".",
      ),
    ),
  ].map((value) => {
    if (
      value.startsWith("/") ||
      value.split("/").includes("..") ||
      value.includes("\0") ||
      value === ".git" ||
      value.startsWith(".git/")
    )
      throw new Error("SVG 目录必须为仓库内的相对路径");
    return value;
  });
}

export async function indexRepository(
  directory: string,
  source: Source,
  commit: string,
): Promise<{ icons: Icon[]; skipped: number }> {
  directory = await realpath(resolve(directory));
  const files: { path: string; rel: string; name: string }[] = [],
    seen = new Set<string>();
  const walk = async (folder: string) => {
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      if (entry.name === ".git" || entry.isSymbolicLink()) continue;
      const path = join(folder, entry.name);
      if (entry.isDirectory()) await walk(path);
      else if (entry.isFile() && /\.svg$/i.test(entry.name)) {
        const rel = relative(directory, path).split(sep).join("/");
        if (seen.has(rel)) continue;
        seen.add(rel);
        files.push({
          path,
          rel,
          name: entry.name.replace(/\.svg$/i, ""),
        });
      }
    }
  };
  for (const selected of source.directories ?? ["."]) {
    const path = await realpath(resolve(directory, selected));
    if (path !== directory && !path.startsWith(directory + sep))
      throw new Error("目录越界");
    // readdir intentionally fails for missing directories instead of publishing an empty snapshot.
    await walk(path);
  }
  const icons: Icon[] = [];
  let skipped = 0;
  for (let start = 0; start < files.length; start += 16) {
    const batch = await Promise.all(
      files.slice(start, start + 16).map(async (file): Promise<Icon | null> => {
        try {
          if ((await stat(file.path)).size > MAX_SVG_BYTES)
            throw new Error("SVG 过大");
          const svg = sanitizeSvg(await readFile(file.path, "utf8"));
          return {
            id: `${source.id}:${file.rel}`,
            name: file.name,
            sourceId: source.id,
            collection: source.name,
            svg,
            sourceUrl: source.url!,
            commit,
            path: file.rel,
          };
        } catch {
          return null;
        }
      }),
    );
    for (const item of batch) {
      if (!item) {
        skipped++;
        continue;
      }
      if (icons.length >= MAX_REPOSITORY_ICONS)
        throw new Error("仓库图标超过首版 50,000 个上限，请缩小索引目录");
      icons.push(item);
    }
  }
  return { icons, skipped };
}

export async function syncRepository(
  store: Store,
  secrets: SecretStore,
  id: string,
) {
  const source = store.source(id);
  if (!source || source.kind !== "repository") throw new Error("仓库不存在");
  const owner = randomUUID(),
    lock = `sync:${id}`;
  if (!store.acquire(lock, owner))
    throw new Error("这个仓库正在同步，请稍后重试");
  const staging = join(store.directory, "staging");
  await mkdir(staging, { recursive: true, mode: 0o700 });
  let temporary: string | undefined;
  try {
    temporary = await mkdtemp(join(staging, "sync-"));
    const url = repositoryUrl(source.url!);
    const branch = source.branch || "main";
    const directories = repositoryDirectories(source.directories ?? ["."]);
    const savedToken = await secrets.get(`repository:${id}`);
    const local =
      savedToken || source.access === "public"
        ? undefined
        : await localCredential(url);
    const token = savedToken ?? local?.password;
    const helper = join(temporary, "credentials.sh");
    await writeFile(
      helper,
      '#!/bin/sh\n[ "$1" = get ] || exit 0\nprotocol=\nhost=\nwhile IFS="=" read -r key value; do\ncase "$key" in protocol) protocol="$value" ;; host) host="$value" ;; esac\ndone\n[ "$protocol" = https ] && [ "$host" = "$DESICAST_GIT_HOST" ] || exit 0\n[ -n "$DESICAST_GIT_TOKEN" ] || exit 0\nprintf "username=%s\\npassword=%s\\n" "$DESICAST_GIT_USER" "$DESICAST_GIT_TOKEN"\n',
      { mode: 0o700 },
    );
    const tree = join(temporary, "tree");
    const proxyEnv = await gitProxyEnv(url);
    const path = mergedPath(process.env.PATH);
    let activeEnv: NodeJS.ProcessEnv = {
      ...process.env,
      ...(path ? { PATH: path } : {}),
      ...proxyEnv,
      GIT_TERMINAL_PROMPT: "0",
      GIT_ASKPASS: "/usr/bin/false",
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_CONFIG_GLOBAL: "/dev/null",
      DESICAST_GIT_USER: local?.username || source.username || "oauth2",
      DESICAST_GIT_TOKEN: token ?? "",
      DESICAST_GIT_HOST: new URL(url).host,
    };
    const gitBaseArgs = [
      "-c",
      "core.hooksPath=/dev/null",
      "-c",
      "credential.helper=",
      "-c",
      `credential.helper=!'${helper.replaceAll("'", "'\\''")}'`,
      "-c",
      "protocol.file.allow=never",
      "-c",
      "http.version=HTTP/1.1",
      "-c",
      "http.lowSpeedLimit=1024",
      "-c",
      "http.lowSpeedTime=20",
    ];
    const runGit = async (
      args: string[],
      options?: { timeout?: number; onRetry?: () => Promise<void> },
    ) => {
      const execOptions = (envOverride: NodeJS.ProcessEnv) => ({
        env: envOverride,
        timeout: options?.timeout ?? 60_000,
        maxBuffer: 8 * 1024 * 1024,
      });
      try {
        return await exec(
          "git",
          [...gitBaseArgs, ...args],
          execOptions(activeEnv),
        );
      } catch (firstError) {
        if (!isRetryableNetworkError(firstError)) throw firstError;
        const liveSystemProxy = await systemGitProxyEnv(url);
        const fallbacks = buildGitSyncFallbackAttempts(
          url,
          activeEnv,
          liveSystemProxy,
        );
        let lastError: unknown = firstError;
        for (const attempt of fallbacks) {
          await options?.onRetry?.();
          await new Promise((done) => setTimeout(done, 500));
          try {
            const result = await exec(
              "git",
              [...gitBaseArgs, ...args],
              execOptions(attempt.env),
            );
            activeEnv = attempt.env;
            return result;
          } catch (retryError) {
            lastError = retryError;
            if (!isRetryableNetworkError(retryError)) throw retryError;
          }
        }
        throw lastError;
      }
    };
    const resetTree = () => rm(tree, { recursive: true, force: true });
    let phase = "partial-clone";
    const syncStartedAt = Date.now();
    if (source.commit && source.syncedAt && !source.error) {
      try {
        phase = "ls-remote";
        const remote = (
          await runGit(["ls-remote", "--heads", "--", url, `refs/heads/${branch}`], {
            timeout: 20_000,
          })
        ).stdout.trim();
        const remoteCommit = remote.split(/\s+/)[0];
        if (remoteCommit && remoteCommit === source.commit) {
          if (!store.source(id)) throw new Error("仓库已被移除");
          store.saveSource({
            ...source,
            syncedAt: new Date().toISOString(),
            error: undefined,
          });
          return store.source(id)!;
        }
      } catch {
        // Fall back to standard clone flow so errors are classified consistently.
      }
    }
    try {
      let partialCompleted = false;
      try {
        phase = "partial-clone";
        await runGit(
          [
            "clone",
            "--depth=1",
            "--single-branch",
            "--no-tags",
            "--no-checkout",
            "--filter=blob:none",
            "--branch",
            branch,
            "--",
            url,
            tree,
          ],
          { timeout: 60_000, onRetry: resetTree },
        );
        phase = "ls-tree";
        const treeOutput = (
          await exec("git", ["-C", tree, "ls-tree", "-r", "-t", "-z", "HEAD"], {
            env: activeEnv,
            timeout: 30_000,
            maxBuffer: 16 * 1024 * 1024,
          })
        ).stdout;
        const entries = parseLsTreeEntries(treeOutput);
        const treeDirs = new Set<string>();
        for (const entry of entries) {
          if (entry.type === "tree" && entry.mode === "040000") {
            treeDirs.add(entry.path);
          }
        }
        for (const selected of directories) {
          if (selected !== "." && !treeDirs.has(selected)) {
            throw new SyncValidationError(`未找到指定目录：${selected}`);
          }
        }
        const svgPaths: string[] = [];
        const seenPaths = new Set<string>();
        for (const entry of entries) {
          if (entry.type !== "blob" || entry.mode === "120000") continue;
          if (!/\.svg$/i.test(entry.path.slice(entry.path.lastIndexOf("/") + 1)))
            continue;
          const inSelected = directories.some(
            (selected) =>
              selected === "." || entry.path.startsWith(`${selected}/`),
          );
          if (!inSelected || seenPaths.has(entry.path)) continue;
          seenPaths.add(entry.path);
          if (entry.path.includes("\n") || entry.path.includes("\r")) {
            throw new Error("newline-path");
          }
          svgPaths.push(entry.path);
          if (svgPaths.length > MAX_REPOSITORY_ICONS) {
            throw new SyncValidationError(
              "仓库图标超过首版 50,000 个上限，请缩小索引目录",
            );
          }
        }
        if (svgPaths.length > 0) {
          phase = "sparse-checkout";
          await applySparseCheckoutPatterns(
            tree,
            svgPaths.map(escapeSparseCheckoutPattern),
            activeEnv,
          );
          phase = "partial-checkout";
          await runGit(["-C", tree, "checkout", "--force", "HEAD"], {
            timeout: 60_000,
          });
        }
        for (const selected of directories) {
          if (selected !== ".") {
            await mkdir(resolve(tree, selected), { recursive: true });
          }
        }
        partialCompleted = true;
      } catch (partialError) {
        if (!shouldFallbackFromPartialClone(partialError)) throw partialError;
        await rm(tree, { recursive: true, force: true });
      }
      if (!partialCompleted) {
        phase = "full-clone";
        await runGit(
          [
            "clone",
            "--depth=1",
            "--single-branch",
            "--no-tags",
            "--branch",
            branch,
            "--",
            url,
            tree,
          ],
          { timeout: 120_000, onRetry: resetTree },
        );
      }
    } catch (gitError) {
      if (gitError instanceof SyncValidationError) throw gitError;
      const reason = classifyGitSyncError(gitError, branch);
      const diagnostic = formatGitSyncDiagnostic(
        phase,
        gitError,
        Date.now() - syncStartedAt,
        [token],
      );
      console.warn(
        `[DesiCast] 仓库同步失败 (${source.name}, ${branch}): ${reason} ${diagnostic}`,
      );
      throw new Error(reason);
    }
    const commit = (
      await exec("git", ["-C", tree, "rev-parse", "HEAD"], { env: activeEnv })
    ).stdout.trim();
    const indexed = await indexRepository(tree, source, commit);
    // The source could have been removed by another process while the network operation ran.
    if (!store.source(id)) throw new Error("仓库已被移除");
    const updated: Source = {
      ...source,
      commit,
      syncedAt: new Date().toISOString(),
      error: indexed.skipped
        ? `已跳过 ${indexed.skipped} 个不支持或不安全的 SVG`
        : undefined,
      iconCount: indexed.icons.length,
    };
    store.replace(updated, indexed.icons);
    return store.source(id)!;
  } catch (error) {
    const current = store.source(id);
    if (current)
      store.saveSource({
        ...current,
        error: error instanceof Error ? error.message : "同步失败",
      });
    throw error;
  } finally {
    if (temporary) await rm(temporary, { recursive: true, force: true });
    store.unlock(lock, owner);
  }
}
