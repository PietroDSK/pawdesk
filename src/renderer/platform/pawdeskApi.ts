import type { SaveData } from "../../main/types";

type PawdeskApi = {
  loadSave: () => Promise<SaveData>;
  updateSave: (save: SaveData) => Promise<SaveData>;
  moveWindow: (delta: { x: number; y: number }) => Promise<void>;
  toggleWindowVisibility: () => Promise<boolean>;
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
  panelCollapsed: false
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
    async moveWindow() {
      return undefined;
    },
    async toggleWindowVisibility() {
      return true;
    }
  };
}

export function getDefaultSaveData(): SaveData {
  return defaultSave;
}

export function getPawdeskApi(): PawdeskApi {
  return window.pawdesk ?? createBrowserFallback();
}

export function isElectronRuntime(): boolean {
  return typeof window.pawdesk !== "undefined";
}
