import { contextBridge, ipcRenderer } from "electron";
import type { SaveData } from "../main/types";

const api = {
  loadSave: () => ipcRenderer.invoke("save:load") as Promise<SaveData>,
  updateSave: (save: SaveData) => ipcRenderer.invoke("save:update", save) as Promise<SaveData>,
  moveWindow: (delta: { x: number; y: number }) => ipcRenderer.invoke("window:move", delta) as Promise<void>,
  toggleWindowVisibility: () => ipcRenderer.invoke("window:toggle-visibility") as Promise<boolean>
};

contextBridge.exposeInMainWorld("pawdesk", api);

declare global {
  interface Window {
    pawdesk: typeof api;
  }
}
