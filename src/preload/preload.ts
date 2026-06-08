import { contextBridge, ipcRenderer } from "electron";

type SaveData = Record<string, unknown>;
type DesktopCapabilities = Record<string, unknown>;
type DesktopTarget = Record<string, unknown>;
type ForegroundWindowSnapshot = Record<string, unknown> | null;

const api = {
  loadSave: () => ipcRenderer.invoke("save:load") as Promise<SaveData>,
  updateSave: (save: SaveData) => ipcRenderer.invoke("save:update", save) as Promise<SaveData>,
  getDesktopCapabilities: () => ipcRenderer.invoke("desktop:get-capabilities") as Promise<DesktopCapabilities>,
  listDesktopTargets: () => ipcRenderer.invoke("desktop:list-targets") as Promise<DesktopTarget[]>,
  getForegroundWindow: () => ipcRenderer.invoke("desktop:get-foreground-window") as Promise<ForegroundWindowSnapshot>,
  moveWindow: (delta: { x: number; y: number }) => ipcRenderer.invoke("window:move", delta) as Promise<void>,
  setWindowPosition: (position: { x: number; y: number }) => ipcRenderer.invoke("window:set-position", position) as Promise<void>,
  setMousePassthrough: (enabled: boolean) => ipcRenderer.invoke("window:set-mouse-passthrough", enabled) as Promise<void>,
  toggleWindowVisibility: () => ipcRenderer.invoke("window:toggle-visibility") as Promise<boolean>,
  notify: (payload: { title: string; body: string }) => ipcRenderer.invoke("system:notify", payload) as Promise<void>,
  onOpenSettings: (listener: () => void) => {
    const wrapped = () => listener();
    ipcRenderer.on("ui:open-settings", wrapped);
    return () => {
      ipcRenderer.removeListener("ui:open-settings", wrapped);
    };
  }
};

contextBridge.exposeInMainWorld("pawdesk", api);

declare global {
  interface Window {
    pawdesk: typeof api;
  }
}
