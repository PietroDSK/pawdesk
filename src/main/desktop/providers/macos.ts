import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type {
  DesktopCapabilities,
  DesktopIntegrationProvider,
  DesktopTarget,
  ForegroundWindowSnapshot
} from "../types.js";

const execFileAsync = promisify(execFile);

type MacWindow = {
  id: string;
  title: string;
  processName: string | null;
  kind?: DesktopTarget["kind"];
  className?: string | null;
  x: number;
  y: number;
  width: number;
  height: number;
};

async function runJxaJson<T>(script: string): Promise<T> {
  const { stdout } = await execFileAsync("osascript", ["-l", "JavaScript", "-e", script], {
    maxBuffer: 1024 * 1024
  });

  return JSON.parse(stdout.trim()) as T;
}

async function probeMacOSAccess(): Promise<{ accessStatus: DesktopCapabilities["accessStatus"]; accessHint: string | null }> {
  const script = `
    const systemEvents = Application("System Events");
    const finder = Application("Finder");
    try {
      systemEvents.applicationProcesses.whose({ frontmost: true })();
      finder.desktop.window.bounds();
      JSON.stringify({ accessStatus: "granted", accessHint: null });
    } catch (error) {
      JSON.stringify({
        accessStatus: "denied",
        accessHint: "Allow Accessibility access for the app or terminal in System Settings > Privacy & Security > Accessibility."
      });
    }
  `;

  try {
    return await runJxaJson<{ accessStatus: DesktopCapabilities["accessStatus"]; accessHint: string | null }>(script);
  } catch {
    return {
      accessStatus: "unknown",
      accessHint: "Unable to verify macOS accessibility access from this environment."
    };
  }
}

export class MacOSDesktopProvider implements DesktopIntegrationProvider {
  async getCapabilities(): Promise<DesktopCapabilities> {
    const access = await probeMacOSAccess();
    return {
      platform: "darwin",
      provider: "jxa-system-events",
      canListDesktopTargets: access.accessStatus === "granted",
      canInspectForegroundWindow: access.accessStatus === "granted",
      canTrackWindowBounds: false,
      requiresNativeBridge: false,
      accessStatus: access.accessStatus,
      accessHint: access.accessHint
    };
  }

  async listDesktopTargets(): Promise<DesktopTarget[]> {
    const script = `
      const systemEvents = Application("System Events");
      const finder = Application("Finder");
      const currentApp = Application.currentApplication();
      currentApp.includeStandardAdditions = true;
      const processes = systemEvents.applicationProcesses.whose({ backgroundOnly: false })();
      const items = [];

      try {
        const dockOrientation = String(currentApp.doShellScript("defaults read com.apple.dock orientation")).trim();
        const desktopBounds = finder.desktop.window.bounds();
        const left = Number(desktopBounds[0]);
        const top = Number(desktopBounds[1]);
        const right = Number(desktopBounds[2]);
        const bottom = Number(desktopBounds[3]);
        const width = Math.max(0, right - left);
        const height = Math.max(0, bottom - top);

        if (width > 0 && height > 0) {
          items.push({
            id: "macos-desktop",
            title: "Desktop",
            processName: "Finder",
            kind: "desktop-icon",
            className: "FinderDesktopWindow",
            x: left,
            y: top,
            width: width,
            height: height
          });

          items.push({
            id: "macos-dock",
            title: "Dock",
            processName: "Dock",
            kind: "taskbar",
            className: "Dock-" + dockOrientation,
            x: dockOrientation === "left"
              ? left
              : dockOrientation === "right"
                ? right - 96
                : left + Math.round(width * 0.18),
            y: dockOrientation === "bottom"
              ? bottom - 92
              : top + Math.round(height * 0.18),
            width: dockOrientation === "bottom" ? Math.round(width * 0.64) : 88,
            height: dockOrientation === "bottom" ? 84 : Math.round(height * 0.64)
          });
        }
      } catch (error) {}

      for (const process of processes) {
        const processName = process.name();
        let windows = [];
        try {
          windows = process.windows();
        } catch (error) {
          windows = [];
        }

        for (const window of windows) {
          try {
            const position = window.position();
            const size = window.size();
            const title = window.name() || processName;
            if (!position || !size || size[0] < 80 || size[1] < 60) {
              continue;
            }

            items.push({
              id: String(window.id()),
              title: String(title),
              processName: String(processName),
              kind: "application-window",
              className: null,
              x: Number(position[0]),
              y: Number(position[1]),
              width: Number(size[0]),
              height: Number(size[1])
            });
          } catch (error) {}
        }
      }

      JSON.stringify(items);
    `;

    try {
      const items = await runJxaJson<MacWindow[]>(script);
      return items.map((item) => ({
        id: item.id,
        kind: item.kind ?? "application-window",
        title:
          item.kind === "taskbar"
            ? "Dock"
            : item.kind === "desktop-icon"
              ? "Desktop"
              : item.processName
                ? `${item.title} (${item.processName})`
                : item.title,
        processName: item.processName,
        className: item.className ?? null,
        bounds: {
          x: item.x,
          y: item.y,
          width: item.width,
          height: item.height
        },
        isInteractive: true
      }));
    } catch {
      return [];
    }
  }

  async getForegroundWindow(): Promise<ForegroundWindowSnapshot> {
    const script = `
      const systemEvents = Application("System Events");
      const frontmost = systemEvents.applicationProcesses.whose({ frontmost: true })();
      if (!frontmost.length) {
        JSON.stringify({ title: null, processName: null, kind: "application-window", className: null, bounds: null });
      } else {
        const process = frontmost[0];
        let win = null;
        try {
          const windows = process.windows();
          win = windows.length ? windows[0] : null;
        } catch (error) {
          win = null;
        }

        if (!win) {
          JSON.stringify({
            title: null,
            processName: String(process.name()),
            kind: "application-window",
            className: null,
            bounds: null
          });
        } else {
          const position = win.position();
          const size = win.size();
          JSON.stringify({
            title: String(win.name() || process.name()),
            processName: String(process.name()),
            kind: "application-window",
            className: null,
            bounds: {
              x: Number(position[0]),
              y: Number(position[1]),
              width: Number(size[0]),
              height: Number(size[1])
            }
          });
        }
      }
    `;

    try {
      return await runJxaJson<ForegroundWindowSnapshot>(script);
    } catch {
      return {
        title: null,
        processName: null,
        kind: "application-window",
        className: null,
        bounds: null
      };
    }
  }
}
