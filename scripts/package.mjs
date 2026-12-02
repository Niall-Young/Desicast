import { build, Platform, Arch } from "electron-builder";
import { mkdir, writeFile, chmod } from "node:fs/promises";
import { arch } from "node:os";
import { pathToFileURL } from "node:url";

export function createCliLauncherScript() {
  return `#!/usr/bin/env bash
set -euo pipefail

function real_file() {
  local source=$1 dir
  while [ -h "$source" ]; do
    dir="$(cd -P "$(dirname "$source")" >/dev/null 2>&1 && pwd)"
    source="$(readlink "$source")"
    [[ $source != /* ]] && source="$dir/$source"
  done
  echo "$(cd -P "$(dirname "$source")" >/dev/null 2>&1 && pwd)/$(basename "$source")"
}

SESSION_CLI="\${DESICAST_CLI_COMMAND:-}"
if [[ $SESSION_CLI == /* ]] && [ "\${DESICAST_CLI_HANDOFF:-}" != "$SESSION_CLI" ] &&
  [ -f "$SESSION_CLI" ] && [ -x "$SESSION_CLI" ] &&
  [ "$(real_file "$SESSION_CLI")" != "$(real_file "\${BASH_SOURCE[0]}")" ]; then
  export DESICAST_CLI_HANDOFF="$SESSION_CLI"
  exec "$SESSION_CLI" "$@"
fi
unset DESICAST_CLI_HANDOFF

function app_realpath() {
  local source=$1 dir
  while [ -h "$source" ]; do
    dir="$(cd -P "$(dirname "$source")" >/dev/null 2>&1 && pwd)"
    source="$(readlink "$source")"
    [[ $source != /* ]] && source="$dir/$source"
  done
  local source_dir
  source_dir="$(cd -P "$(dirname "$source")" >/dev/null 2>&1 && pwd)"
  echo "\${source_dir%%\${source_dir#*.app}}"
}

APP_PATH="$(app_realpath "\${BASH_SOURCE[0]}")"
if [ -z "$APP_PATH" ]; then
  echo "Unable to determine DesiCast.app path from launcher: \${BASH_SOURCE[0]}" >&2
  exit 1
fi

CONTENTS="$APP_PATH/Contents"
ELECTRON="$CONTENTS/MacOS/DesiCast"
CLI="$CONTENTS/Resources/app.asar/dist/cli/index.mjs"

unset NODE_OPTIONS
unset NODE_REPL_EXTERNAL_MODULE

ELECTRON_RUN_AS_NODE=1 exec "$ELECTRON" "$CLI" "$@"
`;
}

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
    extraResources: [
      { from: ".work/bin/desicast", to: "bin/desicast" },
      { from: ".work/desicast-mcp", to: "desicast-mcp" },
      { from: "plugins/desicast", to: "plugin" },
    ],
    asarUnpack: ["node_modules/sharp/**/*", "node_modules/@img/**/*"],
    npmRebuild: false,
    forceCodeSigning: !unsigned,
    mac,
    artifactName: "DesiCast-${version}-${arch}.${ext}",
  };
}

async function runPackage() {
  await mkdir(".work/bin", { recursive: true });
  await writeFile(".work/bin/desicast", createCliLauncherScript());
  await chmod(".work/bin/desicast", 0o755);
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
