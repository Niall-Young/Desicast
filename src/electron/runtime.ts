export function isPackagedRuntime(
  appIsPackaged: boolean,
  defaultApp: boolean | undefined,
): boolean {
  // Renamed macOS dev bundles set app.isPackaged=true while still booting via default_app.asar
  return appIsPackaged && !defaultApp;
}
