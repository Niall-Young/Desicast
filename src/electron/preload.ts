import { contextBridge, ipcRenderer } from "electron";
contextBridge.exposeInMainWorld("desicast", {
  call: (method: string, input?: unknown) =>
    ipcRenderer.invoke("desicast:call", method, input),
  onSourcesChanged: (listener: () => void) => {
    const handler = () => listener();
    ipcRenderer.on("desicast:sources-changed", handler);
    return () => {
      ipcRenderer.removeListener("desicast:sources-changed", handler);
    };
  },
});
