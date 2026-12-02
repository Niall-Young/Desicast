import { build, Platform, Arch } from "electron-builder";
import { mkdir, writeFile, chmod } from "node:fs/promises";
import { arch } from "node:os";
import { pathToFileURL } from "node:url";

export function createPackageConfig(env = process.env) {
  const unsigned =
    env.DESICAST_UNSIGNED === "1" ||
    env.CSC_IDENTITY_AUTO_DISCOVERY === "false";
  const skipNotarize = unsigned || env.DESICAST_NOTARIZE === "0";

  const mac = {
    icon: "assets/icon.icns",
    category: "public.app-category.developer-tools",
    hardenedRuntime: !unsigned,
    ...(unsigned
      ? { identity: null }
      : {
          gatekeeperAssess: false,
          // Electron locale data is sealed by the enclosing framework signature.
          signIgnore: ["/Resources/[^/]+\\.lproj/locale\\.pak$"],
          entitlements: "build/entitlements.mac.plist",
          entitlementsInherit: "build/entitlements.mac.plist",
        }),
    ...(skipNotarize ? { notarize: false } : {}),
  };

  return {
    appId: "com.niallyoung.desicast",
    productName: "DesiCast",
    directories: { output: "release" },
    files: ["dist/**/*", "package.json"],
    extraResources: [{ from: ".work/desicast-mcp", to: "desicast-mcp" }],
    asarUnpack: ["node_modules/sharp/**/*", "node_modules/@img/**/*"],
    npmRebuild: false,
    forceCodeSigning: !unsigned,
    mac,
    artifactName: "DesiCast-${version}-${arch}.${ext}",
  };
}

async function runPackage() {
  await mkdir(".work", { recursive: true });
  await writeFile(
    ".work/desicast-mcp",
    '#!/bin/sh\nRESOURCES="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"\nexport ELECTRON_RUN_AS_NODE=1\nexec "$RESOURCES/../MacOS/DesiCast" "$RESOURCES/app.asar/dist/mcp/server.mjs" "$@"\n',
  );
  await chmod(".work/desicast-mcp", 0o755);
  await build({
    targets: Platform.MAC.createTarget(
      ["dir", "zip", "dmg"],
      arch() === "arm64" ? Arch.arm64 : Arch.x64,
    ),
    config: createPackageConfig(),
  });
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  await runPackage();
}
