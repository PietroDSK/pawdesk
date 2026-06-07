import type { Game } from "../game/Game";
import type { FocusSessionSnapshot, SessionPhase } from "../game/FocusSession";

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

export class SettingsPanel {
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
        <p class="panel-note">Drag the cat. In browser preview it moves inside the room. In Electron it moves the window.</p>
      </div>
    `;

    const content = panel.querySelector(".panel-content");
    const toggle = panel.querySelector(".panel-toggle");
    const timerLabel = panel.querySelector('[data-role="timer-label"]');
    const timerValue = panel.querySelector('[data-role="timer-value"]');
    const timerStatus = panel.querySelector('[data-role="timer-status"]');
    const timerMeta = panel.querySelector('[data-role="timer-meta"]');
    const focus = this.game.getFocusSession();
    panel.classList.toggle("is-collapsed", this.game.isPanelCollapsed());
    if (toggle) {
      const expanded = !this.game.isPanelCollapsed();
      toggle.textContent = expanded ? "Hide" : "Show";
      toggle.setAttribute("aria-expanded", String(expanded));
    }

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

    panel.addEventListener("click", (event) => {
      const target = event.target;
      if (!(target instanceof HTMLButtonElement)) {
        return;
      }

      const action = target.dataset.action;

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
          const minutes = Number(target.dataset.minutes);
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
        default:
          break;
      }
    });

    this.root.append(panel);

    if (!content) {
      return;
    }
  }
}
