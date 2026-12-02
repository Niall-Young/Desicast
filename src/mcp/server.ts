import { resolve } from "node:path";
import { defaultDataDir } from "../core/runtime-paths";
import { runMcpServer } from "./create-server";

const args = process.argv.slice(2);
const dirIndex = args.indexOf("--data-dir");
const directory = dirIndex >= 0 ? args[dirIndex + 1] : defaultDataDir();
if (!directory) throw new Error("--data-dir requires a directory");

await runMcpServer({ dataDir: resolve(directory) });
