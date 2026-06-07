export type SaveData = {
  xp: number;
  level: number;
  coins: number;
  totalFocusSeconds: number;
  sessionsCompleted: number;
  unlockedAccessories: string[];
  equippedAccessoryId: string | null;
  focusDurationSeconds: number;
  shortBreakDurationSeconds: number;
  longBreakDurationSeconds: number;
  completedPomodoros: number;
  panelCollapsed: boolean;
};

export type WindowPosition = {
  x: number;
  y: number;
};
