import { BrowserWindow, screen } from "electron";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { getWindowPosition, setWindowPosition } from "./store.js";

const currentDir = dirname(fileURLToPath(import.meta.url));

export function createMainWindow(): BrowserWindow {
  const display = screen.getPrimaryDisplay();
  const width = 420;
  const height = 320;
  const savedPosition = getWindowPosition();

  const window = new BrowserWindow({
    width,
    height,
    x: savedPosition?.x ?? display.workArea.width - width - 32,
    y: savedPosition?.y ?? display.workArea.height - height - 48,
    transparent: true,
    frame: false,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    hasShadow: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    webPreferences: {
      preload: join(currentDir, "../preload/preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  window.setAlwaysOnTop(true, "floating");
  window.on("moved", () => {
    const [x, y] = window.getPosition();
    setWindowPosition({ x, y });
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    void window.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    void window.loadFile(join(currentDir, "../renderer/index.html"));
  }

  return window;
}
