import { AccessorySystem } from "./game/AccessorySystem";
import { FocusSession } from "./game/FocusSession";
import { Game } from "./game/Game";
import { Progression } from "./game/Progression";
import { SaveManager } from "./game/SaveManager";
import { getDefaultSaveData } from "./platform/pawdeskApi";
import { RuntimeBadge } from "./ui/RuntimeBadge";
import { SettingsPanel } from "./ui/SettingsPanel";

export async function bootstrapApp(root: HTMLElement | null): Promise<void> {
  if (!root) {
    throw new Error("App root not found.");
  }

  const saveManager = new SaveManager();
  const save = await saveManager.load();
  const progression = new Progression(save);
  const accessorySystem = new AccessorySystem(save);
  const uiState = {
    panelCollapsed: save.panelCollapsed ?? false
  };
  let focusSession: FocusSession;
  focusSession = new FocusSession({
    focusDurationSeconds: save.focusDurationSeconds ?? getDefaultSaveData().focusDurationSeconds,
    shortBreakDurationSeconds: save.shortBreakDurationSeconds ?? getDefaultSaveData().shortBreakDurationSeconds,
    longBreakDurationSeconds: save.longBreakDurationSeconds ?? getDefaultSaveData().longBreakDurationSeconds,
    completedPomodoros: save.completedPomodoros ?? getDefaultSaveData().completedPomodoros,
    onFocusComplete: (durationSeconds, completedPomodoros) => {
      progression.rewardFocusSession(durationSeconds);
      void saveManager.save({
        ...progression.snapshot(),
        ...accessorySystem.snapshot(),
        focusDurationSeconds: focusSession.getFocusDurationSeconds(),
        shortBreakDurationSeconds: focusSession.getShortBreakDurationSeconds(),
        longBreakDurationSeconds: focusSession.getLongBreakDurationSeconds(),
        completedPomodoros,
        panelCollapsed: uiState.panelCollapsed
      });
    }
  });

  const game = new Game({
    root,
    progression,
    accessorySystem,
    focusSession,
    uiState,
    onPersist: async () => {
      await saveManager.save({
        ...progression.snapshot(),
        ...accessorySystem.snapshot(),
        focusDurationSeconds: focusSession.getFocusDurationSeconds(),
        shortBreakDurationSeconds: focusSession.getShortBreakDurationSeconds(),
        longBreakDurationSeconds: focusSession.getLongBreakDurationSeconds(),
        completedPomodoros: focusSession.getCompletedPomodoros(),
        panelCollapsed: uiState.panelCollapsed
      });
    }
  });

  await game.mount();
  new RuntimeBadge(root).mount();
  new SettingsPanel(root, game).mount();
}
