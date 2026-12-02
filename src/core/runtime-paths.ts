import { homedir } from "node:os";
import { join, resolve } from "node:path";

export function defaultDataDir(
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
  home: string = homedir(),
): string {
  const configured = env.DESICAST_DATA_DIR?.trim();
  if (configured) return resolve(configured);
  if (platform === "darwin") {
    return join(home, "Library", "Application Support", "DesiCast");
  }
  if (platform === "win32") {
    return join(env.APPDATA || join(home, "AppData", "Roaming"), "DesiCast");
  }
  return join(
    env.XDG_DATA_HOME || join(home, ".local", "share"),
    "desicast",
  );
}
