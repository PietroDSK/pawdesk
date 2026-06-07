import { AccessorySystem } from "./game/AccessorySystem";
import { FocusSession } from "./game/FocusSession";
import { Game } from "./game/Game";
import { Progression } from "./game/Progression";
import { SaveManager } from "./game/SaveManager";
import { SessionFeedback } from "./game/SessionFeedback";
import { DesktopWindowFollower } from "./integration/DesktopWindowFollower";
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
    panelCollapsed: save.panelCollapsed ?? false,
    soundEnabled: save.soundEnabled ?? getDefaultSaveData().soundEnabled,
    notificationsEnabled: save.notificationsEnabled ?? getDefaultSaveData().notificationsEnabled,
    followActiveWindowEnabled: save.followActiveWindowEnabled ?? getDefaultSaveData().followActiveWindowEnabled,
    roamVisibleWindowsEnabled: save.roamVisibleWindowsEnabled ?? getDefaultSaveData().roamVisibleWindowsEnabled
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
        panelCollapsed: uiState.panelCollapsed,
        soundEnabled: uiState.soundEnabled,
        notificationsEnabled: uiState.notificationsEnabled,
        followActiveWindowEnabled: uiState.followActiveWindowEnabled,
        roamVisibleWindowsEnabled: uiState.roamVisibleWindowsEnabled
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
        panelCollapsed: uiState.panelCollapsed,
        soundEnabled: uiState.soundEnabled,
        notificationsEnabled: uiState.notificationsEnabled,
        followActiveWindowEnabled: uiState.followActiveWindowEnabled,
        roamVisibleWindowsEnabled: uiState.roamVisibleWindowsEnabled
      });
    }
  });

  await game.mount();
  const desktopWindowFollower = new DesktopWindowFollower({
    enabled: () => game.isFollowActiveWindowEnabled(),
    roamEnabled: () => game.isRoamVisibleWindowsEnabled(),
    onTargetChanged: (target, meta) => {
      game.setDesktopTarget(target, meta.surface);
    },
    onTraversalStart: ({ deltaX, deltaY }) => {
      game.beginDesktopTraversal(deltaX, deltaY);
    },
    onTraversalProgress: ({ progress }) => {
      game.updateDesktopTraversal(progress);
    },
    onTraversalEnd: () => {
      game.endDesktopTraversal();
    }
  });
  game.attachDesktopFollowerControls({
    pinTarget: (target, surface, durationMs) => {
      desktopWindowFollower.pinTarget(target, surface, durationMs);
    }
  });
  void desktopWindowFollower.mount();
  new SessionFeedback({
    focusSession,
    isSoundEnabled: () => game.isSoundEnabled(),
    isNotificationsEnabled: () => game.isNotificationsEnabled()
  }).mount();
  new RuntimeBadge(root).mount();
  new SettingsPanel(root, game).mount();
}
