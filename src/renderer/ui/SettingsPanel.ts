import type { Game } from "../game/Game";
import { ACCESSORY_CATALOG } from "../game/AccessorySystem";
import type { FocusSessionSnapshot, SessionPhase } from "../game/FocusSession";
import type { ProgressionSnapshot } from "../game/Progression";
import { DesktopIntegrationClient } from "../integration/DesktopIntegrationClient";
import type { DesktopCapabilities } from "../../main/desktop/types";
import { getPawdeskApi } from "../platform/pawdeskApi";

const FOCUS_PRESETS = [
  { label: "Quick 25", minutes: 25, description: "Classic pomodoro" },
  { label: "Deep 50", minutes: 50, description: "Longer single-task block" },
  { label: "Flow 90", minutes: 90, description: "Maximum deep work block" }
] as const;

function formatDuration(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function getPhaseLabel(phase: SessionPhase): string {
  switch (phase) {
    case "focus":
      return "Focus";
    case "shortBreak":
      return "Short break";
    case "longBreak":
      return "Long break";
  }
}

function formatFocusHours(totalSeconds: number): string {
  return `${(totalSeconds / 3600).toFixed(1)}h`;
}

export class SettingsPanel {
  private readonly desktopIntegration = new DesktopIntegrationClient();

  constructor(
    private readonly root: HTMLElement,
    private readonly game: Game
  ) {}

  mount(): void {
    const panel = document.createElement("aside");
    panel.className = "control-panel";
    panel.innerHTML = `
      <button class="panel-toggle" data-action="toggle-panel" aria-expanded="true">Hide</button>
      <div class="panel-content">
        <div class="panel-title">Pawdesk</div>
        <div class="timer-card">
          <div class="timer-label" data-role="timer-label">Focus timer</div>
          <div class="timer-value" data-role="timer-value">25:00</div>
          <div class="timer-status" data-role="timer-status">Ready for a focus block</div>
          <div class="timer-meta" data-role="timer-meta">Pomodoro 0</div>
        </div>
        <div class="stats-card">
          <div class="stats-header">
            <span>Progress</span>
            <strong data-role="level-value">Lvl 1</strong>
          </div>
          <div class="stats-grid">
            <div class="stat-chip">
              <span>Coins</span>
              <strong data-role="coins-value">0</strong>
            </div>
            <div class="stat-chip">
              <span>XP</span>
              <strong data-role="xp-value">0</strong>
            </div>
            <div class="stat-chip">
              <span>Sessions</span>
              <strong data-role="sessions-value">0</strong>
            </div>
            <div class="stat-chip">
              <span>Focus</span>
              <strong data-role="focus-hours-value">0.0h</strong>
            </div>
          </div>
        </div>
        <div class="preset-list">
          ${FOCUS_PRESETS.map((preset) => `
            <button class="preset-button" data-action="preset" data-minutes="${preset.minutes}">
              <span>${preset.label}</span>
              <small>${preset.description}</small>
            </button>
          `).join("")}
        </div>
        <div class="panel-actions">
          <button data-action="start-focus">Start focus</button>
          <button data-action="stop-focus">Pause</button>
          <button data-action="reset-focus">Reset</button>
        </div>
        <div class="preferences-card">
          <div class="shop-header">
            <span>Feedback</span>
            <small>Focus transition cues</small>
          </div>
          <label class="toggle-row">
            <span>Sound cues</span>
            <input type="checkbox" data-role="sound-toggle" />
          </label>
          <label class="toggle-row">
            <span>Desktop notifications</span>
            <input type="checkbox" data-role="notifications-toggle" />
          </label>
        </div>
        <div class="preferences-card">
          <div class="shop-header">
            <span>Desktop integration</span>
            <small data-role="desktop-provider">Checking runtime</small>
          </div>
          <label class="toggle-row">
            <span>Follow active window</span>
            <input type="checkbox" data-role="follow-window-toggle" />
          </label>
          <label class="toggle-row">
            <span>Roam visible windows</span>
            <input type="checkbox" data-role="roam-windows-toggle" />
          </label>
          <div class="integration-copy" data-role="desktop-capabilities">
            Native desktop inspection is not available in the browser preview.
          </div>
          <div class="integration-copy" data-role="desktop-foreground">
            Foreground window: unavailable
          </div>
          <div class="integration-copy" data-role="desktop-target-count">
            Visible windows: unavailable
          </div>
          <button data-action="refresh-desktop-integration">Refresh desktop state</button>
        </div>
        <div class="shop-card">
          <div class="shop-header">
            <span>Accessories</span>
            <small>Spend coins to unlock</small>
          </div>
          <div class="accessory-list" data-role="accessory-list"></div>
        </div>
        <p class="panel-note">Drag the cat. In browser preview it moves inside the room. In Electron it moves the window.</p>
      </div>
    `;

    const content = panel.querySelector(".panel-content");
    const toggle = panel.querySelector(".panel-toggle");
    const timerLabel = panel.querySelector('[data-role="timer-label"]');
    const timerValue = panel.querySelector('[data-role="timer-value"]');
    const timerStatus = panel.querySelector('[data-role="timer-status"]');
    const timerMeta = panel.querySelector('[data-role="timer-meta"]');
    const levelValue = panel.querySelector('[data-role="level-value"]');
    const coinsValue = panel.querySelector('[data-role="coins-value"]');
    const xpValue = panel.querySelector('[data-role="xp-value"]');
    const sessionsValue = panel.querySelector('[data-role="sessions-value"]');
    const focusHoursValue = panel.querySelector('[data-role="focus-hours-value"]');
    const accessoryList = panel.querySelector('[data-role="accessory-list"]');
    const soundToggle = panel.querySelector('[data-role="sound-toggle"]');
    const notificationsToggle = panel.querySelector('[data-role="notifications-toggle"]');
    const followWindowToggle = panel.querySelector('[data-role="follow-window-toggle"]');
    const roamWindowsToggle = panel.querySelector('[data-role="roam-windows-toggle"]');
    const desktopProvider = panel.querySelector('[data-role="desktop-provider"]');
    const desktopCapabilities = panel.querySelector('[data-role="desktop-capabilities"]');
    const desktopForeground = panel.querySelector('[data-role="desktop-foreground"]');
    const desktopTargetCount = panel.querySelector('[data-role="desktop-target-count"]');
    const refreshDesktopButton = panel.querySelector('[data-action="refresh-desktop-integration"]');
    const focus = this.game.getFocusSession();
    const progression = this.game.getProgression();
    const accessorySystem = this.game.getAccessorySystem();
    panel.classList.toggle("is-collapsed", this.game.isPanelCollapsed());
    if (toggle) {
      const expanded = !this.game.isPanelCollapsed();
      toggle.textContent = expanded ? "Hide" : "Show";
      toggle.setAttribute("aria-expanded", String(expanded));
    }
    if (soundToggle instanceof HTMLInputElement) {
      soundToggle.checked = this.game.isSoundEnabled();
    }
    if (notificationsToggle instanceof HTMLInputElement) {
      notificationsToggle.checked = this.game.isNotificationsEnabled();
    }
    if (followWindowToggle instanceof HTMLInputElement) {
      followWindowToggle.checked = this.game.isFollowActiveWindowEnabled();
    }
    if (roamWindowsToggle instanceof HTMLInputElement) {
      roamWindowsToggle.checked = this.game.isRoamVisibleWindowsEnabled();
    }

    const renderAccessories = () => {
      if (!accessoryList) {
        return;
      }

      const progressionSnapshot = progression.snapshot();
      const accessorySnapshot = accessorySystem.snapshot();
      accessoryList.innerHTML = ACCESSORY_CATALOG.map((item) => {
        const isUnlocked = accessorySystem.isUnlocked(item.id);
        const isEquipped = accessorySnapshot.equippedAccessoryId === item.id;
        const canAfford = progressionSnapshot.coins >= item.cost;
        const status = isEquipped ? "Equipped" : isUnlocked ? "Owned" : `${item.cost} coins`;
        const action = isUnlocked ? "equip-accessory" : "buy-accessory";
        const disabled = !isUnlocked && !canAfford;

        return `
          <button
            class="accessory-button${isEquipped ? " is-equipped" : ""}"
            data-action="${action}"
            data-accessory-id="${item.id}"
            ${disabled ? "disabled" : ""}
          >
            <span class="accessory-icon">${item.icon}</span>
            <span class="accessory-copy">
              <strong>${item.label}</strong>
              <small>${status}</small>
            </span>
          </button>
        `;
      }).join("");
    };

    focus.subscribe((snapshot: FocusSessionSnapshot) => {
      if (timerValue) {
        timerValue.textContent = formatDuration(snapshot.remainingSeconds);
      }

      if (timerLabel) {
        timerLabel.textContent = `${getPhaseLabel(snapshot.currentPhase)} timer`;
      }

      if (timerStatus) {
        const minutes = Math.round(snapshot.currentDurationSeconds / 60);
        if (snapshot.currentPhase === "focus") {
          timerStatus.textContent = snapshot.isRunning
            ? `Running ${minutes} minute focus block`
            : `Ready for a ${minutes} minute focus block`;
        } else {
          timerStatus.textContent = snapshot.isRunning
            ? `Recover for ${minutes} minutes before the next sprint`
            : `Break ready. Start when you want to recover`;
        }
      }

      if (timerMeta) {
        timerMeta.textContent = `Pomodoros done: ${snapshot.completedPomodoros}`;
      }
    });

    progression.subscribe((snapshot: ProgressionSnapshot) => {
      if (levelValue) {
        levelValue.textContent = `Lvl ${snapshot.level}`;
      }

      if (coinsValue) {
        coinsValue.textContent = String(snapshot.coins);
      }

      if (xpValue) {
        xpValue.textContent = String(snapshot.xp);
      }

      if (sessionsValue) {
        sessionsValue.textContent = String(snapshot.sessionsCompleted);
      }

      if (focusHoursValue) {
        focusHoursValue.textContent = formatFocusHours(snapshot.totalFocusSeconds);
      }

      renderAccessories();
    });

    accessorySystem.subscribe(() => {
      renderAccessories();
    });

    const expandPanel = () => {
      panel.classList.remove("is-collapsed");
      this.game.setPanelCollapsed(false);
      if (toggle) {
        toggle.textContent = "Hide";
        toggle.setAttribute("aria-expanded", "true");
      }
    };

    const syncDesktopControlAvailability = (capabilities: DesktopCapabilities) => {
      const integrationReady = capabilities.accessStatus === "granted" && capabilities.canInspectForegroundWindow;

      if (followWindowToggle instanceof HTMLInputElement) {
        followWindowToggle.disabled = !integrationReady;
      }

      if (roamWindowsToggle instanceof HTMLInputElement) {
        roamWindowsToggle.disabled = !integrationReady;
      }

      if (refreshDesktopButton instanceof HTMLButtonElement) {
        refreshDesktopButton.disabled = !integrationReady && capabilities.accessStatus !== "unknown";
      }

      if (!integrationReady) {
        if (this.game.isRoamVisibleWindowsEnabled()) {
          this.game.setRoamVisibleWindowsEnabled(false);
        }

        if (this.game.isFollowActiveWindowEnabled()) {
          this.game.setFollowActiveWindowEnabled(false);
        }

        if (followWindowToggle instanceof HTMLInputElement) {
          followWindowToggle.checked = false;
        }

        if (roamWindowsToggle instanceof HTMLInputElement) {
          roamWindowsToggle.checked = false;
        }
      }
    };

    const refreshDesktopIntegration = async () => {
      const capabilities = await this.desktopIntegration.getCapabilities();
      syncDesktopControlAvailability(capabilities);

      if (desktopProvider) {
        desktopProvider.textContent = capabilities.provider;
      }

      if (desktopCapabilities) {
        const lines = [
          `Platform: ${capabilities.platform}`,
          `Access: ${capabilities.accessStatus}`,
          `List desktop targets: ${capabilities.canListDesktopTargets ? "ready" : "pending native bridge"}`,
          `Inspect foreground window: ${capabilities.canInspectForegroundWindow ? "ready" : "pending native bridge"}`,
          `Track window bounds: ${capabilities.canTrackWindowBounds ? "ready" : "pending native bridge"}`
        ];
        desktopCapabilities.textContent = capabilities.accessHint
          ? `${lines.join(" • ")} • ${capabilities.accessHint}`
          : lines.join(" • ");
      }

      if (capabilities.accessStatus !== "granted" || !capabilities.canInspectForegroundWindow) {
        if (desktopForeground) {
          desktopForeground.textContent = capabilities.accessStatus === "denied"
            ? "Foreground window: unavailable until macOS accessibility access is granted"
            : "Foreground window: unavailable";
        }

        if (desktopTargetCount) {
          desktopTargetCount.textContent = capabilities.accessStatus === "denied"
            ? "Visible windows: unavailable until macOS accessibility access is granted"
            : "Visible windows: unavailable";
        }
        return;
      }

      const [foregroundWindow, targets] = await Promise.all([
        this.desktopIntegration.getForegroundWindow(),
        this.desktopIntegration.listTargets({ forceRefresh: true })
      ]);

      if (desktopForeground) {
        const title = foregroundWindow.title ?? "none";
        const processName = foregroundWindow.processName ? ` (${foregroundWindow.processName})` : "";
        desktopForeground.textContent = `Foreground window: ${title}${processName}`;
      }

      if (desktopTargetCount) {
        desktopTargetCount.textContent = `Visible windows: ${targets.length}`;
      }
    };

    void refreshDesktopIntegration();

    panel.addEventListener("click", (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) {
        return;
      }

      const button = target.closest("button[data-action]");
      if (!(button instanceof HTMLButtonElement)) {
        return;
      }

      const action = button.dataset.action;

      switch (action) {
        case "toggle-panel":
          panel.classList.toggle("is-collapsed");
          this.game.setPanelCollapsed(panel.classList.contains("is-collapsed"));
          if (toggle) {
            const expanded = !panel.classList.contains("is-collapsed");
            toggle.textContent = expanded ? "Hide" : "Show";
            toggle.setAttribute("aria-expanded", String(expanded));
          }
          break;
        case "preset": {
          const minutes = Number(button.dataset.minutes);
          if (Number.isFinite(minutes) && minutes > 0) {
            focus.setFocusDurationSeconds(minutes * 60);
            this.game.persistUiState();
          }
          break;
        }
        case "start-focus":
          focus.start();
          break;
        case "stop-focus":
          focus.stop();
          break;
        case "reset-focus":
          focus.reset();
          break;
        case "buy-accessory": {
          const accessoryId = button.dataset.accessoryId;
          if (accessoryId) {
            this.game.purchaseAccessory(accessoryId);
          }
          break;
        }
        case "equip-accessory": {
          const accessoryId = button.dataset.accessoryId;
          if (accessoryId) {
            const isEquipped = accessorySystem.snapshot().equippedAccessoryId === accessoryId;
            this.game.equipAccessory(isEquipped ? null : accessoryId);
          }
          break;
        }
        case "refresh-desktop-integration":
          void refreshDesktopIntegration();
          break;
        default:
          break;
      }
    });

    panel.addEventListener("change", (event) => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement)) {
        return;
      }

      switch (target.dataset.role) {
        case "sound-toggle":
          this.game.setSoundEnabled(target.checked);
          break;
        case "notifications-toggle":
          this.game.setNotificationsEnabled(target.checked);
          break;
        case "follow-window-toggle":
          this.game.setFollowActiveWindowEnabled(target.checked);
          if (!target.checked && roamWindowsToggle instanceof HTMLInputElement) {
            roamWindowsToggle.checked = false;
          }
          break;
        case "roam-windows-toggle":
          this.game.setRoamVisibleWindowsEnabled(target.checked);
          if (target.checked && followWindowToggle instanceof HTMLInputElement) {
            followWindowToggle.checked = true;
          }
          break;
        default:
          break;
      }
    });

    const disposeOpenSettings = getPawdeskApi().onOpenSettings(() => {
      expandPanel();
      void refreshDesktopIntegration();
    });

    this.root.append(panel);

    if (!content) {
      return;
    }

    window.addEventListener("beforeunload", () => {
      disposeOpenSettings();
    }, { once: true });
  }
}
