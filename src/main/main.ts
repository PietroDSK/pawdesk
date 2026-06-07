import { app } from "electron";
import { createMainWindow } from "./window.js";
import { registerIpc } from "./ipc.js";
import { createTray } from "./tray.js";
import { buildWindowContextMenu } from "./menu.js";

let mainWindow: ReturnType<typeof createMainWindow> | null = null;
let tray: ReturnType<typeof createTray> | null = null;

async function bootstrap(): Promise<void> {
  mainWindow = createMainWindow();
  registerIpc(mainWindow);
  tray = createTray(mainWindow);
  mainWindow.webContents.on("context-menu", () => {
    buildWindowContextMenu(mainWindow!).popup({ window: mainWindow! });
  });
}

app.whenReady().then(() => {
  void bootstrap().catch((error: unknown) => {
    console.error("Failed to bootstrap Pawdesk", error);
    app.quit();
  });

  app.on("activate", () => {
    if (!mainWindow) {
      void bootstrap().catch((error: unknown) => {
        console.error("Failed to re-open Pawdesk window", error);
      });
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
