import { Menu, Tray, nativeImage, type BrowserWindow } from "electron";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";

const currentDir = dirname(fileURLToPath(import.meta.url));

function resolveTrayIconPath(): string {
  if (process.env.VITE_DEV_SERVER_URL) {
    return join(currentDir, "../../assets/cats/Cats/Sprites/Idle.png");
  }

  return join(currentDir, "../renderer/cats/Cats/Sprites/Idle.png");
}

export function createTray(window: BrowserWindow): Tray {
  const trayIcon = nativeImage.createFromPath(resolveTrayIconPath()).resize({
    width: 24,
    height: 24
  });

  const tray = new Tray(trayIcon);
  tray.setToolTip("Pawdesk");

  const syncMenu = () => {
    const menu = Menu.buildFromTemplate([
      {
        label: "Open Settings",
        click: () => {
          window.show();
          window.focus();
          window.webContents.send("ui:open-settings");
        }
      },
      { type: "separator" },
      {
        label: window.isVisible() ? "Hide Pawdesk" : "Show Pawdesk",
        click: () => {
          if (window.isVisible()) {
            window.hide();
          } else {
            window.show();
            window.focus();
          }
        }
      },
      {
        label: "Quit Pawdesk",
        role: "quit"
      }
    ]);

    tray.setContextMenu(menu);
  };

  tray.on("click", () => {
    if (window.isVisible()) {
      window.hide();
    } else {
      window.show();
      window.focus();
    }
    syncMenu();
  });

  window.on("show", syncMenu);
  window.on("hide", syncMenu);
  syncMenu();

  return tray;
}
