import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { repositoryUrl } from "./repositories";
const exec = promisify(execFile);
const macOsExtraPaths = ["/opt/homebrew/bin", "/usr/local/bin"];
const loopbackHosts = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
const proxyEnvKeys = [
  "https_proxy",
  "HTTPS_PROXY",
  "all_proxy",
  "ALL_PROXY",
] as const;

export function mergedPath(current: string | undefined): string | undefined {
  if (process.platform !== "darwin") return current;
  const parts = (current ?? "").split(":").filter(Boolean);
  for (const dir of macOsExtraPaths) {
    if (!parts.includes(dir)) parts.push(dir);
  }
  return parts.join(":");
}

const quietEnv = () => {
  const path = mergedPath(process.env.PATH);
  return {
    ...process.env,
    ...(path ? { PATH: path } : {}),
    GIT_TERMINAL_PROMPT: "0",
    GIT_ASKPASS: "/usr/bin/false",
  };
};

function formatProxyHost(host: string): string {
  return host.includes(":") && !host.startsWith("[") ? `[${host}]` : host;
}

export function parseMacOsProxy(
  output: string,
): { proxy?: string; noProxy?: string } {
  const values: Record<string, string> = {};
  const exceptions: string[] = [];
  let inExceptions = false;
  for (const rawLine of output.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (inExceptions) {
      if (line === "}") {
        inExceptions = false;
        continue;
      }
      const item = line.match(/^\d+\s*:\s*(.+)$/)?.[1]?.trim();
      if (!item || item === "<local>") continue;
      exceptions.push(item.startsWith("*.") ? item.slice(1) : item);
      continue;
    }
    if (/^ExceptionsList\s*:\s*<array>\s*\{$/.test(line)) {
      inExceptions = true;
      continue;
    }
    const match = line.match(/^([A-Za-z0-9_]+)\s*:\s*(.+)$/);
    if (match && !match[2].startsWith("<")) values[match[1]] = match[2].trim();
  }
  const build = (scheme: string, host?: string, port?: string) =>
    host ? `${scheme}://${formatProxyHost(host)}${port ? `:${port}` : ""}` : undefined;
  const proxy =
    (values.HTTPSEnable === "1"
      ? build("http", values.HTTPSProxy, values.HTTPSPort)
      : undefined) ??
    (values.HTTPEnable === "1"
      ? build("http", values.HTTPProxy, values.HTTPPort)
      : undefined) ??
    (values.SOCKSEnable === "1"
      ? build("socks5h", values.SOCKSProxy, values.SOCKSPort)
      : undefined);
  if (!proxy) return {};
  const noProxy = [
    ...new Set(["localhost", "127.0.0.1", "::1", ...exceptions]),
  ].join(",");
  return { proxy, noProxy };
}

const allProxyEnvKeys = [
  "http_proxy",
  "HTTP_PROXY",
  "https_proxy",
  "HTTPS_PROXY",
  "all_proxy",
  "ALL_PROXY",
  "no_proxy",
  "NO_PROXY",
] as const;

export function isLoopbackHost(value: string): boolean {
  const host = new URL(repositoryUrl(value)).hostname.toLowerCase();
  return loopbackHosts.has(host);
}

export function stripProxyEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const next: NodeJS.ProcessEnv = { ...env };
  for (const key of allProxyEnvKeys) {
    delete next[key];
  }
  return next;
}

export function effectiveProxy(env: NodeJS.ProcessEnv): string | undefined {
  for (const key of [
    "https_proxy",
    "HTTPS_PROXY",
    "all_proxy",
    "ALL_PROXY",
    "http_proxy",
    "HTTP_PROXY",
  ] as const) {
    const value = env[key]?.trim();
    if (value) return value;
  }
  return undefined;
}

export async function systemGitProxyEnv(
  value: string,
): Promise<Record<string, string>> {
  const normalized = repositoryUrl(value);
  if (isLoopbackHost(normalized)) return {};
  try {
    const { stdout } = await exec(
      "git",
      ["config", "--get-urlmatch", "http.proxy", normalized],
      { env: quietEnv(), timeout: 5_000 },
    );
    const configured = stdout.trim();
    if (configured) {
      return {
        https_proxy: configured,
        HTTPS_PROXY: configured,
        http_proxy: configured,
        HTTP_PROXY: configured,
      };
    }
  } catch {}
  if (process.platform === "darwin") {
    try {
      const { stdout } = await exec("/usr/sbin/scutil", ["--proxy"], {
        timeout: 5_000,
      });
      const resolved = parseMacOsProxy(stdout);
      if (resolved.proxy) {
        return {
          https_proxy: resolved.proxy,
          HTTPS_PROXY: resolved.proxy,
          http_proxy: resolved.proxy,
          HTTP_PROXY: resolved.proxy,
          ...(resolved.noProxy
            ? { no_proxy: resolved.noProxy, NO_PROXY: resolved.noProxy }
            : {}),
        };
      }
    } catch {}
  }
  return {};
}

export async function gitProxyEnv(
  value: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<Record<string, string>> {
  if (isLoopbackHost(value)) return {};
  if (proxyEnvKeys.some((key) => Boolean(env[key]?.trim()))) return {};
  return systemGitProxyEnv(value);
}
export interface LocalCredential {
  username: string;
  password: string;
  method: string;
}
export async function localCredential(
  value: string,
): Promise<LocalCredential | undefined> {
  const url = new URL(repositoryUrl(value));
  try {
    const output = await new Promise<string>((resolve, reject) => {
      const child = spawn("git", ["credential", "fill"], {
        env: quietEnv(),
        stdio: ["pipe", "pipe", "ignore"],
      });
      let result = "";
      const timer = setTimeout(() => child.kill(), 10_000);
      child.stdout.on("data", (data) => {
        result += data;
        if (result.length > 16384) child.kill();
      });
      child.on("error", reject);
      child.on("close", (code) => {
        clearTimeout(timer);
        code === 0 ? resolve(result) : reject(new Error("Unavailable"));
      });
      child.stdin.end(
        `protocol=https\nhost=${url.host}\npath=${url.pathname.slice(1)}\n\n`,
      );
    });
    const entries = Object.fromEntries(
      output
        .trim()
        .split("\n")
        .map((line) => {
          const i = line.indexOf("=");
          return [line.slice(0, i), line.slice(i + 1)];
        }),
    );
    if (entries.username && entries.password)
      return {
        username: entries.username,
        password: entries.password,
        method: "本机 Git 凭据",
      };
  } catch {}
  if (url.hostname === "github.com") {
    try {
      const { stdout } = await exec(
        "gh",
        ["auth", "token", "--hostname", url.hostname],
        { env: quietEnv(), timeout: 10_000 },
      );
      if (stdout.trim())
        return {
          username: "x-access-token",
          password: stdout.trim(),
          method: "GitHub CLI",
        };
    } catch {}
  } else {
    try {
      const { stdout } = await exec(
        "glab",
        ["auth", "token", "--hostname", url.hostname],
        { env: quietEnv(), timeout: 10_000 },
      );
      if (stdout.trim())
        return {
          username: "oauth2",
          password: stdout.trim(),
          method: "GitLab CLI",
        };
    } catch {}
  }
}
export async function withRepositoryAccess<T>(
  url: string,
  credential: LocalCredential | undefined,
  run: (
    git: (args: string[]) => Promise<string>,
    temporary: string,
  ) => Promise<T>,
): Promise<T> {
  url = repositoryUrl(url);
  const temporary = await mkdtemp(join(tmpdir(), "desicast-browse-"));
  try {
    const helper = join(temporary, "credentials.sh");
    await writeFile(
      helper,
      '#!/bin/sh\n[ "$1" = get ] || exit 0\nwhile IFS="=" read -r key value; do\ncase "$key" in protocol) protocol="$value" ;; host) host="$value" ;; esac\ndone\n[ "$protocol" = https ] && [ "$host" = "$DESICAST_GIT_HOST" ] || exit 0\n[ -n "$DESICAST_GIT_TOKEN" ] || exit 0\nprintf "username=%s\\npassword=%s\\n" "$DESICAST_GIT_USER" "$DESICAST_GIT_TOKEN"\n',
      { mode: 0o700 },
    );
    const proxyEnv = await gitProxyEnv(url);
    const env = {
      ...quietEnv(),
      ...proxyEnv,
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_CONFIG_GLOBAL: "/dev/null",
      DESICAST_GIT_HOST: new URL(url).host,
      DESICAST_GIT_USER: credential?.username ?? "",
      DESICAST_GIT_TOKEN: credential?.password ?? "",
    };
    const git = async (args: string[]) =>
      (
        await exec(
          "git",
          [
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
            ...args,
          ],
          { env, timeout: 120_000, maxBuffer: 8 * 1024 * 1024 },
        )
      ).stdout;
    return await run(git, temporary);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}
export async function browseRepository(
  value: string,
  branch?: string,
  credential?: LocalCredential,
) {
  const url = repositoryUrl(value);
  credential ??= await localCredential(url);
  try {
    return await withRepositoryAccess(
      url,
      credential,
      async (git, temporary) => {
        const refs = await git([
          "ls-remote",
          "--symref",
          "--",
          url,
          "HEAD",
          "refs/heads/*",
        ]);
        const branches = [
          ...new Set(
            [...refs.matchAll(/^[a-f0-9]+\trefs\/heads\/(.+)$/gm)].map(
              (m) => m[1],
            ),
          ),
        ].sort();
        const defaultBranch =
          refs.match(/^ref: refs\/heads\/(.+)\tHEAD$/m)?.[1] ?? branches[0];
        if (!defaultBranch) throw new Error("empty");
        const selected = branch ?? defaultBranch;
        if (!branches.includes(selected)) throw new Error("branch");
        const tree = join(temporary, "tree");
        const cloneArgs = [
          "clone",
          "--depth=1",
          "--single-branch",
          "--no-tags",
          "--no-checkout",
          "--branch",
          selected,
        ];
        try {
          await git([...cloneArgs, "--filter=blob:none", "--", url, tree]);
        } catch {
          await rm(tree, { recursive: true, force: true });
          await git([...cloneArgs, "--", url, tree]);
        }
        const directories = (
          await git([
            "-C",
            tree,
            "ls-tree",
            "-r",
            "-d",
            "--name-only",
            "-z",
            "HEAD",
          ])
        )
          .split("\0")
          .filter(Boolean);
        return {
          branches,
          defaultBranch,
          branch: selected,
          directories,
          authorization: credential?.method ?? "公开仓库访问",
        };
      },
    );
  } catch {
    throw new Error(
      "无法读取仓库：请检查 HTTPS 地址、网络及本机 Git / gh / glab 登录授权",
    );
  }
}
