import { BrowserWindow, Notification, ipcMain } from "electron";
import { DesktopIntegrationService } from "./desktop/service.js";
import { getSaveData, setSaveData } from "./store.js";
import type { SaveData } from "./types.js";

export function registerIpc(window: BrowserWindow): void {
  const desktopIntegration = new DesktopIntegrationService();
  ipcMain.handle("save:load", () => getSaveData());
  ipcMain.handle("save:update", (_event, save: SaveData) => setSaveData(save));
  ipcMain.handle("desktop:get-capabilities", () => desktopIntegration.getCapabilities());
  ipcMain.handle("desktop:list-targets", () => desktopIntegration.listDesktopTargets());
  ipcMain.handle("desktop:get-foreground-window", () => desktopIntegration.getForegroundWindow());
  ipcMain.handle("window:move", (_event, delta: { x: number; y: number }) => {
    const [x, y] = window.getPosition();
    window.setPosition(x + delta.x, y + delta.y);
  });
  ipcMain.handle("window:set-position", (_event, position: { x: number; y: number }) => {
    window.setPosition(position.x, position.y);
  });
  ipcMain.handle("window:set-mouse-passthrough", (_event, enabled: boolean) => {
    window.setIgnoreMouseEvents(enabled, {
      forward: enabled
    });
  });
  ipcMain.handle("window:toggle-visibility", () => {
    if (window.isVisible()) {
      window.hide();
      return false;
    }

    window.show();
    return true;
  });
  ipcMain.handle("system:notify", (_event, payload: { title: string; body: string }) => {
    new Notification({
      title: payload.title,
      body: payload.body,
      silent: true
    }).show();
  });
}
