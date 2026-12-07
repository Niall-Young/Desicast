import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { defaultDataDir } from "../core/runtime-paths";
import { runMcpServer } from "./create-server";

export { runMcpServer };

export async function runMcpCli(args = process.argv.slice(2)) {
  const dirIndex = args.indexOf("--data-dir");
  const directory = dirIndex >= 0 ? args[dirIndex + 1] : defaultDataDir();
  if (!directory) throw new Error("--data-dir requires a directory");

  const idleIndex = args.indexOf("--idle-timeout");
  const idleTimeoutSeconds =
    idleIndex >= 0 ? Number(args[idleIndex + 1]) : undefined;
  if (
    idleIndex >= 0 &&
    (!Number.isFinite(idleTimeoutSeconds) || (idleTimeoutSeconds ?? -1) < 0)
  ) {
    throw new Error("--idle-timeout requires a non-negative number of seconds");
  }

  await runMcpServer({ dataDir: resolve(directory), idleTimeoutSeconds });
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  await runMcpCli();
}
