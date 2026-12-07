import {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  clipboard,
  shell,
  nativeTheme,
  Tray,
  Menu,
  nativeImage,
  net,
} from "electron";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { join, resolve, sep } from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
import { z } from "zod";
import { browseRepository } from "../core/repository-access";
import { IconService } from "../core/service";
import {
  inspectCliOnPath,
  installCliSymlink,
} from "../core/cli-install";
import {
  addedPublicLibraries,
  addPublicLibrary,
  libraryPreferences,
  publicLibraryIdSchema,
  removePublicLibrary,
  saveLibraryPreference,
} from "../core/library-management";
import { KeychainSecrets, MemorySecrets } from "../core/secrets";
import {
  searchSchema,
  exportSchema,
  repositorySchema,
  settingsSchema,
  visionSchema,
} from "../core/contracts";
import type { ExportResult } from "../core/types";

import { readClipboardImage } from "./clipboard-image";
import { MenuBarController } from "./menu-bar";
import { isPackagedRuntime } from "./runtime";
import { menuBarLabels } from "../shared/menu-bar";

const exec = promisify(execFile);

app.setName("DesiCast");
const dataDirectory =
  process.env.DESICAST_DATA_DIR || join(app.getPath("appData"), "DesiCast");
app.setPath("userData", dataDirectory);
let service: IconService, window: BrowserWindow | undefined;
const menuBar = new MenuBarController(() => {
  const image = nativeImage.createFromPath(join(__dirname, "trayTemplate.png"));
  if (image.isEmpty())
    throw new Error("菜单栏图标加载失败，请重新构建并重启 DesiCast");
  image.setTemplateImage(true);
  const tray = new Tray(image);
  tray.setToolTip("DesiCast");
  return {
    destroy: () => tray.destroy(),
    setMenu: (labels) => {
      tray.setContextMenu(
        Menu.buildFromTemplate([
          { label: labels.cliStatus, enabled: false },
          { type: "separator" },
          { label: labels.open, click: showWindow },
          { type: "separator" },
          { label: labels.quit, click: () => app.quit() },
        ]),
      );
    },
  };
});
function updateMenuBar(settings = service.store.settings()) {
  menuBar.update(
    settings.showInMenuBar ?? false,
    menuBarLabels(settings, app.getPreferredSystemLanguages()),
  );
}
function showWindow() {
  if (!window) createWindow();
  if (window!.isMinimized()) window!.restore();
  window!.show();
  window!.focus();
}
const packaged = isPackagedRuntime(app.isPackaged, process.defaultApp);
const testMode = process.env.DESICAST_TEST_MODE === "1" && !packaged;
async function cliInfo() {
  const cliExecutable = packaged
    ? join(process.resourcesPath, "bin", "desicast")
    : join(app.getAppPath(), "dist/cli/index.mjs");
  const command = packaged ? cliExecutable : process.execPath;
  const baseArgs = packaged ? [] : [cliExecutable];
  const env = packaged ? {} : { ELECTRON_RUN_AS_NODE: "1" };
  const pathStatus = await inspectCliOnPath();
  const quote = (s: string) =>
    /^[A-Za-z0-9_./:@=-]+$/.test(s) ? s : `'${s.replaceAll("'", "'\\''")}'`;
  const cliReady = pathStatus.installed && pathStatus.inPath;
  const cliInvoke = cliReady
    ? "desicast"
    : packaged
      ? quote(cliExecutable)
      : `ELECTRON_RUN_AS_NODE=1 ${quote(process.execPath)} ${quote(cliExecutable)}`;
  const codexCommand = cliReady
    ? "desicast skills install --agent codex"
    : [`${cliInvoke} install-cli`, "desicast skills install --agent codex"].join(
        "\n",
      );
  const claudeCommand = cliReady
    ? "desicast skills install --agent claude"
    : [
        `${cliInvoke} install-cli`,
        "desicast skills install --agent claude",
      ].join("\n");
  const configuration = [
    `${cliInvoke} status --json`,
    `${cliInvoke} search settings --json`,
    `${cliInvoke} preview settings --out /tmp/desicast-preview.png`,
    `${cliInvoke} get public:lucide:settings --target react`,
  ].join("\n");
  return {
    command,
    cliExecutable,
    args: [...baseArgs, "--data-dir", dataDirectory],
    env,
    cliInstalled: pathStatus.installed,
    cliPath: pathStatus.linkPath,
    cliInPath: pathStatus.inPath,
    recommendedDir: pathStatus.recommendedDir,
    configuration,
    codexCommand,
    claudeCommand,
    dataDirectory,
    packaged,
  };
}
async function exportFiles(result: ExportResult) {
  const selection = await dialog.showOpenDialog(window!, {
    title: "选择资源导出目录",
    properties: ["openDirectory", "createDirectory"],
  });
  if (selection.canceled) return { canceled: true };
  const root = join(
    selection.filePaths[0],
    `DesiCast-${result.icon.name.replace(/[^a-zA-Z0-9_-]/g, "-")}`,
  );
  if (
    result.files.some(
      (file) =>
        file.path.startsWith("/") || file.path.split("/").includes(".."),
    )
  )
    throw new Error("导出路径无效");
  // Export into a fresh child to avoid silently overwriting user files.
  let output = root;
  try {
    await mkdir(output);
  } catch {
    output = `${root}-${Date.now()}`;
    await mkdir(output);
  }
  for (const file of result.files) {
    const path = resolve(output, file.path);
    if (!path.startsWith(output + sep)) throw new Error("导出路径越界");
    await mkdir(resolve(path, ".."), { recursive: true });
    await writeFile(path, file.content, "utf8");
  }
  return { canceled: false, path: output };
}
async function call(method: string, input: unknown) {
  switch (method) {
    case "libraryPreferences":
      return libraryPreferences(service.store);
    case "saveLibraryPreference":
      return saveLibraryPreference(service.store, input);
    case "addedPublicLibraries":
      return addedPublicLibraries(service.store);
    case "addPublicLibrary":
      return addPublicLibrary(service.store, input);
    case "removePublicLibrary":
      return removePublicLibrary(service.store, input);
    case "sources":
      return service.sources();
    case "collections":
      return service.collections(input === true);
    case "previewCollection": {
      const value = z
        .object({
          collection: publicLibraryIdSchema,
          limit: z.number().int().min(1).max(12).optional(),
        })
        .parse(input);
      return service.previewCollection(value.collection, value.limit);
    }
    case "acknowledgeChanges": {
      const value = z
        .object({ id: z.string(), revision: z.string() })
        .parse(input);
      return service.acknowledgeChanges(value.id, value.revision);
    }
    case "settings":
      return {
        ...(await service.settings()),
        systemDark: nativeTheme.shouldUseDarkColors,
      };
    case "saveSettings": {
      const value = z
        .object({ settings: settingsSchema, apiKey: z.string().optional() })
        .parse(input);
      const previous = service.store.settings();
      let saved;
      try {
        // Confirm the native item exists before persisting an enabled preference
        updateMenuBar({
          ...previous,
          ...value.settings,
          showInMenuBar: value.settings.showInMenuBar ?? previous.showInMenuBar,
        });
        saved = await service.saveSettings(value.settings, value.apiKey);
      } catch (error) {
        updateMenuBar(previous);
        throw error;
      }
      const zoomFactor = (saved.zoom ?? 100) / 100;
      if (window && window.webContents.getZoomFactor() !== zoomFactor)
        window.webContents.setZoomFactor(zoomFactor);
      return saved;
    }
    case "search":
      return service.search(searchSchema.parse(input));
    case "getIcon":
      return service.getIcon(exportSchema.parse(input));
    case "browseRepository": {
      const value = z
        .object({
          sourceId: z.string().optional(),
          url: z.string().max(2000),
          branch: z.string().max(200).optional(),
          username: z.string().max(200).optional(),
          token: z.string().max(4096).optional(),
        })
        .parse(input);
      const source = value.sourceId
        ? service.store.source(value.sourceId)
        : undefined;
      const savedToken =
        source?.kind === "repository" && source.url === value.url
          ? await service.secrets.get(`repository:${source.id}`)
          : undefined;
      const token = value.token || savedToken;
      return browseRepository(
        value.url,
        value.branch,
        token
          ? {
              username: value.username || source?.username || "oauth2",
              password: token,
              method: "访问令牌",
            }
          : undefined,
      );
    }
    case "addRepository": {
      const source = await service.addRepository(repositorySchema.parse(input));
      service.sync(source.id).catch(() => {});
      return source;
    }
    case "updateRepository": {
      const value = z
        .object({ id: z.string(), repository: repositorySchema })
        .parse(input);
      return service.updateRepository(value.id, value.repository);
    }
    case "removeRepository":
      return service.removeRepository(z.string().parse(input));
    case "sync":
      return service.sync(z.string().parse(input));
    case "vision":
      return service.vision(visionSchema.parse(input));
    case "addModelProvider":
      return service.addModelProvider(
        z
          .object({
            baseUrl: z.string().min(1).max(2000),
            model: z.string().min(1).max(200),
            apiKey: z.string().max(4096).optional(),
          })
          .parse(input),
      );
    case "selectModelProvider":
      return service.selectModelProvider(
        z.string().min(1).max(100).parse(input),
      );
    case "removeModelProvider":
      return service.removeModelProvider(
        z.string().min(1).max(100).parse(input),
      );
    case "testModel":
      return service.testModel(
        input === undefined
          ? undefined
          : z
              .object({
                baseUrl: z.string().min(1).max(2000),
                model: z.string().min(1).max(200),
                apiKey: z.string().max(4096).optional(),
              })
              .parse(input),
      );
    case "cliInfo":
    case "mcpInfo":
      return cliInfo();
    case "installCli": {
      const info = await cliInfo();
      const installed = await installCliSymlink({
        targetPath: info.cliExecutable,
      });
      return { installed, info: await cliInfo() };
    }
    case "cliCheck":
    case "mcpCheck": {
      const info = await cliInfo();
      const env = Object.fromEntries(
        Object.entries({ ...process.env, ...info.env }).filter(
          (entry): entry is [string, string] => typeof entry[1] === "string",
        ),
      );
      const { stdout } = await exec(
        info.command,
        [...info.args, "status", "--json"],
        { env, timeout: 10_000 },
      );
      const report = JSON.parse(stdout) as {
        version?: string;
        sourceCount?: number;
        activePublicLibraries?: string[];
      };
      return {
        version: report.version ?? app.getVersion(),
        sourceCount: report.sourceCount ?? 0,
        activeLibraryCount: report.activePublicLibraries?.length ?? 0,
      };
    }
    case "clipboardImage":
      return readClipboardImage(await clipboard.read());
    case "copy":
      clipboard.writeText(z.string().max(2_000_000).parse(input));
      return true;
    case "export":
      return exportFiles(await service.getIcon(exportSchema.parse(input)));
    case "openUrl": {
      const url = new URL(z.string().parse(input));
      if (url.protocol !== "https:") throw new Error("只能打开 HTTPS 链接");
      await shell.openExternal(url.toString());
      return true;
    }
    case "reveal": {
      const path = z.string().parse(input);
      if (!path.startsWith(dataDirectory + sep)) throw new Error("路径无效");
      shell.showItemInFolder(path);
      return true;
    }
    default:
      throw new Error("未知操作");
  }
}
function createWindow() {
  window = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 640,
    title: "DesiCast",
    titleBarStyle: "hiddenInset",
    // 19px top margin + 7px native control radius = 26px navigation center
    trafficLightPosition: { x: 20, y: 19 },
    backgroundColor: "#ffffff",
    webPreferences: {
      zoomFactor: (service.store.settings().zoom ?? 100) / 100,
      preload: join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event) => event.preventDefault());
  window.on("closed", () => {
    window = undefined;
  });
  if (process.env.DESICAST_DEV_URL && !packaged)
    window.loadURL(process.env.DESICAST_DEV_URL);
  else window.loadFile(join(__dirname, "../renderer/index.html"));
}
async function bootstrap() {
  await app.whenReady();
  if (!packaged && process.platform === "darwin")
    app.dock?.setIcon(join(app.getAppPath(), "assets/icon.png"));
  if (!app.requestSingleInstanceLock()) {
    app.quit();
  } else {
    if (
      !packaged &&
      process.env.DESICAST_DEV_SESSION &&
      process.env.DESICAST_DEV_SESSION_FILE
    )
      await writeFile(
        process.env.DESICAST_DEV_SESSION_FILE,
        JSON.stringify({
          pid: process.pid,
          session: process.env.DESICAST_DEV_SESSION,
        }),
      );
    const electronFetch = ((input, init) =>
      net.fetch(
        input as Parameters<typeof net.fetch>[0],
        init as Parameters<typeof net.fetch>[1],
      )) as typeof fetch;
    service = new IconService(
      dataDirectory,
      testMode ? new MemorySecrets() : new KeychainSecrets(),
      testMode ? fetch : electronFetch,
    );
    ipcMain.handle("desicast:call", async (event, method, input) => {
      if (
        event.sender !== window?.webContents ||
        event.senderFrame !== window.webContents.mainFrame
      )
        return { ok: false, error: "无权调用" };
      try {
        return { ok: true, value: await call(method, input) };
      } catch (error) {
        return {
          ok: false,
          error: error instanceof Error ? error.message : "操作失败",
        };
      }
    });
    createWindow();
    updateMenuBar();
    if (!testMode) {
      const repos = service.store
        .sources()
        .filter((source) => source.kind === "repository");
      void (async () => {
        for (let start = 0; start < repos.length; start += 2) {
          await Promise.all(
            repos.slice(start, start + 2).map((source) =>
              service
                .sync(source.id)
                .catch(() => {})
                .finally(() => {
                  if (window && !window.isDestroyed()) {
                    window.webContents.send("desicast:sources-changed");
                  }
                }),
            ),
          );
        }
      })();
    }
    app.on("activate", () => {
      showWindow();
    });
    app.on("second-instance", () => {
      showWindow();
    });
    app.on("window-all-closed", () => {
      if (!menuBar.enabled) app.quit();
    });
    app.on("will-quit", () => {
      menuBar.destroy();
      service.close();
    });
  }
}
bootstrap().catch((error) => {
  console.error(error instanceof Error ? error.message : "启动失败");
  app.quit();
});
