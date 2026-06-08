import type { SaveData } from "../../main/types";
import type {
  DesktopCapabilities,
  DesktopTarget,
  ForegroundWindowSnapshot
} from "../../main/desktop/types";

type PawdeskApi = {
  loadSave: () => Promise<SaveData>;
  updateSave: (save: SaveData) => Promise<SaveData>;
  getDesktopCapabilities: () => Promise<DesktopCapabilities>;
  listDesktopTargets: () => Promise<DesktopTarget[]>;
  getForegroundWindow: () => Promise<ForegroundWindowSnapshot>;
  moveWindow: (delta: { x: number; y: number }) => Promise<void>;
  setWindowPosition: (position: { x: number; y: number }) => Promise<void>;
  setMousePassthrough: (enabled: boolean) => Promise<void>;
  toggleWindowVisibility: () => Promise<boolean>;
  notify: (payload: { title: string; body: string }) => Promise<void>;
  onOpenSettings: (listener: () => void) => () => void;
};

const defaultSave: SaveData = {
  xp: 0,
  level: 1,
  coins: 0,
  totalFocusSeconds: 0,
  sessionsCompleted: 0,
  unlockedAccessories: [],
  equippedAccessoryId: null,
  focusDurationSeconds: 25 * 60,
  shortBreakDurationSeconds: 5 * 60,
  longBreakDurationSeconds: 15 * 60,
  completedPomodoros: 0,
  panelCollapsed: false,
  soundEnabled: true,
  notificationsEnabled: true,
  followActiveWindowEnabled: false,
  roamVisibleWindowsEnabled: false
};

function createBrowserFallback(): PawdeskApi {
  const storageKey = "pawdesk-save";

  return {
    async loadSave() {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) {
        return defaultSave;
      }

      try {
        return {
          ...defaultSave,
          ...JSON.parse(raw)
        } satisfies SaveData;
      } catch {
        return defaultSave;
      }
    },
    async updateSave(save) {
      window.localStorage.setItem(storageKey, JSON.stringify(save));
      return save;
    },
    async getDesktopCapabilities() {
      return {
        platform: "browser",
        provider: "browser-fallback",
        canListDesktopTargets: false,
        canInspectForegroundWindow: false,
        canTrackWindowBounds: false,
        requiresNativeBridge: false,
        accessStatus: "unavailable",
        accessHint: "Desktop integration is not available in browser preview."
      } satisfies DesktopCapabilities;
    },
    async listDesktopTargets() {
      return [];
    },
    async getForegroundWindow() {
      return {
        title: null,
        processName: null,
        bounds: null
      } satisfies ForegroundWindowSnapshot;
    },
    async moveWindow() {
      return undefined;
    },
    async setWindowPosition() {
      return undefined;
    },
    async setMousePassthrough() {
      return undefined;
    },
    async toggleWindowVisibility() {
      return true;
    },
    async notify(payload) {
      if (!("Notification" in window)) {
        return;
      }

      if (Notification.permission === "default") {
        try {
          await Notification.requestPermission();
        } catch {
          return;
        }
      }

      if (Notification.permission === "granted") {
        new Notification(payload.title, { body: payload.body });
      }
    },
    onOpenSettings() {
      return () => undefined;
    }
  };
}

export function getDefaultSaveData(): SaveData {
  return defaultSave;
}

export function getPawdeskApi(): PawdeskApi {
  return (window.pawdesk as unknown as PawdeskApi | undefined) ?? createBrowserFallback();
}

export function isElectronRuntime(): boolean {
  return typeof window.pawdesk !== "undefined";
}
