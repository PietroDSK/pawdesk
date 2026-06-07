import Store from "electron-store";
import type { SaveData, WindowPosition } from "./types.js";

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

export const store = new Store<{ save: SaveData; windowPosition: WindowPosition | null }>({
  defaults: {
    save: defaultSave,
    windowPosition: null
  }
});

export function getSaveData(): SaveData {
  return store.get("save");
}

export function setSaveData(save: SaveData): SaveData {
  store.set("save", save);
  return save;
}

export function getWindowPosition(): WindowPosition | null {
  return store.get("windowPosition");
}

export function setWindowPosition(position: WindowPosition): WindowPosition {
  store.set("windowPosition", position);
  return position;
}
