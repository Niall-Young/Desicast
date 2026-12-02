import { existsSync } from "node:fs";
import {
  chmod,
  lstat,
  mkdir,
  readlink,
  symlink,
  unlink,
} from "node:fs/promises";
import { homedir } from "node:os";
import { delimiter, join, resolve } from "node:path";

export interface CliInstallResult {
  linkPath: string;
  targetPath: string;
  inPath: boolean;
  binDir: string;
}

export interface CliPathStatus {
  installed: boolean;
  linkPath?: string;
  targetPath?: string;
  inPath: boolean;
  recommendedDir: string;
}

export function defaultCliBinDir(
  home = homedir(),
  env: NodeJS.ProcessEnv = process.env,
): string {
  const pathEntries = (env.PATH ?? "").split(delimiter).filter(Boolean);
  const localBin = join(home, ".local", "bin");
  if (pathEntries.includes(localBin)) return localBin;
  return localBin;
}

export function isDirInPath(
  directory: string,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const normalized = resolve(directory);
  return (env.PATH ?? "")
    .split(delimiter)
    .filter(Boolean)
    .some((entry) => resolve(entry) === normalized);
}

export async function inspectCliOnPath(
  home = homedir(),
  env: NodeJS.ProcessEnv = process.env,
): Promise<CliPathStatus> {
  const recommendedDir = defaultCliBinDir(home, env);
  const searchDirs = [
    ...(env.PATH ?? "").split(delimiter).filter(Boolean),
    recommendedDir,
    "/usr/local/bin",
    "/opt/homebrew/bin",
  ];
  const seen = new Set<string>();
  for (const dir of searchDirs) {
    const resolvedDir = resolve(dir);
    if (seen.has(resolvedDir)) continue;
    seen.add(resolvedDir);
    const candidate = join(resolvedDir, "desicast");
    if (!existsSync(candidate)) continue;
    let targetPath = candidate;
    try {
      const stat = await lstat(candidate);
      if (stat.isSymbolicLink()) {
        targetPath = resolve(resolvedDir, await readlink(candidate));
      }
    } catch {}
    return {
      installed: true,
      linkPath: candidate,
      targetPath,
      inPath: isDirInPath(resolvedDir, env),
      recommendedDir,
    };
  }
  return {
    installed: false,
    inPath: isDirInPath(recommendedDir, env),
    recommendedDir,
  };
}

export async function installCliSymlink(options: {
  targetPath: string;
  binDir?: string;
  home?: string;
  env?: NodeJS.ProcessEnv;
}): Promise<CliInstallResult> {
  const targetPath = resolve(options.targetPath);
  if (!existsSync(targetPath)) {
    throw new Error(`未找到 CLI 可执行文件：${targetPath}`);
  }
  const home = options.home ?? homedir();
  const env = options.env ?? process.env;
  const binDir = resolve(options.binDir ?? defaultCliBinDir(home, env));
  const linkPath = join(binDir, "desicast");

  await mkdir(binDir, { recursive: true });
  await chmod(targetPath, 0o755).catch(() => {});

  try {
    const existing = await lstat(linkPath);
    if (existing.isSymbolicLink()) {
      await unlink(linkPath);
    } else {
      throw new Error(`目标路径已存在非符号链接文件：${linkPath}`);
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
  }

  await symlink(targetPath, linkPath);
  return {
    linkPath,
    targetPath,
    inPath: isDirInPath(binDir, env),
    binDir,
  };
}
