import { BrowserWindow, ipcMain } from "electron";
import { getSaveData, setSaveData } from "./store.js";
import type { SaveData } from "./types.js";

export function registerIpc(window: BrowserWindow): void {
  ipcMain.handle("save:load", () => getSaveData());
  ipcMain.handle("save:update", (_event, save: SaveData) => setSaveData(save));
  ipcMain.handle("window:move", (_event, delta: { x: number; y: number }) => {
    const [x, y] = window.getPosition();
    window.setPosition(x + delta.x, y + delta.y);
  });
  ipcMain.handle("window:toggle-visibility", () => {
    if (window.isVisible()) {
      window.hide();
      return false;
    }

    window.show();
    return true;
  });
}
