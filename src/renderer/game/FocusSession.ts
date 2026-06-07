export type SessionPhase = "focus" | "shortBreak" | "longBreak";

export type FocusSessionSnapshot = {
  completedPomodoros: number;
  currentPhase: SessionPhase;
  currentDurationSeconds: number;
  remainingSeconds: number;
  isRunning: boolean;
  focusDurationSeconds: number;
  shortBreakDurationSeconds: number;
  longBreakDurationSeconds: number;
};

type FocusSessionOptions = {
  focusDurationSeconds: number;
  shortBreakDurationSeconds: number;
  longBreakDurationSeconds: number;
  completedPomodoros: number;
  onFocusComplete: (durationSeconds: number, completedPomodoros: number) => void;
};

export class FocusSession {
  private readonly onFocusComplete: (durationSeconds: number, completedPomodoros: number) => void;
  private focusDurationSeconds: number;
  private shortBreakDurationSeconds: number;
  private longBreakDurationSeconds: number;
  private completedPomodoros: number;
  private currentPhase: SessionPhase = "focus";
  private currentDurationSeconds: number;
  private remainingSeconds: number;
  private timerId: number | null = null;
  private listeners = new Set<(snapshot: FocusSessionSnapshot) => void>();

  constructor(options: FocusSessionOptions) {
    this.focusDurationSeconds = options.focusDurationSeconds;
    this.shortBreakDurationSeconds = options.shortBreakDurationSeconds;
    this.longBreakDurationSeconds = options.longBreakDurationSeconds;
    this.completedPomodoros = options.completedPomodoros;
    this.onFocusComplete = options.onFocusComplete;
    this.currentDurationSeconds = options.focusDurationSeconds;
    this.remainingSeconds = options.focusDurationSeconds;
  }

  subscribe(listener: (snapshot: FocusSessionSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.snapshot());
    return () => this.listeners.delete(listener);
  }

  start(): void {
    if (this.timerId !== null) {
      return;
    }

    this.timerId = window.setInterval(() => {
      this.remainingSeconds -= 1;

      if (this.remainingSeconds <= 0) {
        this.completeCurrentPhase();
        return;
      }

      this.emit();
    }, 1000);

    this.emit();
  }

  stop(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }

    this.emit();
  }

  reset(): void {
    this.stop();
    this.currentPhase = "focus";
    this.currentDurationSeconds = this.focusDurationSeconds;
    this.remainingSeconds = this.focusDurationSeconds;
    this.emit();
  }

  setFocusDurationSeconds(durationSeconds: number): void {
    this.focusDurationSeconds = durationSeconds;
    if (this.currentPhase === "focus") {
      this.currentDurationSeconds = durationSeconds;
      this.remainingSeconds = durationSeconds;
      this.stop();
    }
    this.emit();
  }

  getFocusDurationSeconds(): number {
    return this.focusDurationSeconds;
  }

  getShortBreakDurationSeconds(): number {
    return this.shortBreakDurationSeconds;
  }

  getLongBreakDurationSeconds(): number {
    return this.longBreakDurationSeconds;
  }

  getCompletedPomodoros(): number {
    return this.completedPomodoros;
  }

  getCurrentPhase(): SessionPhase {
    return this.currentPhase;
  }

  getCurrentDurationSeconds(): number {
    return this.currentDurationSeconds;
  }

  getRemainingSeconds(): number {
    return this.remainingSeconds;
  }

  isRunning(): boolean {
    return this.timerId !== null;
  }

  private completeCurrentPhase(): void {
    this.stop();

    if (this.currentPhase === "focus") {
      this.completedPomodoros += 1;
      this.onFocusComplete(this.focusDurationSeconds, this.completedPomodoros);

      const nextPhase: SessionPhase = this.completedPomodoros % 4 === 0 ? "longBreak" : "shortBreak";
      const nextDuration = nextPhase === "longBreak" ? this.longBreakDurationSeconds : this.shortBreakDurationSeconds;
      this.currentPhase = nextPhase;
      this.currentDurationSeconds = nextDuration;
      this.remainingSeconds = nextDuration;
      this.emit();
      return;
    }

    this.currentPhase = "focus";
    this.currentDurationSeconds = this.focusDurationSeconds;
    this.remainingSeconds = this.focusDurationSeconds;
    this.emit();
  }

  private snapshot(): FocusSessionSnapshot {
    return {
      completedPomodoros: this.completedPomodoros,
      currentPhase: this.currentPhase,
      currentDurationSeconds: this.currentDurationSeconds,
      remainingSeconds: this.remainingSeconds,
      isRunning: this.isRunning(),
      focusDurationSeconds: this.focusDurationSeconds,
      shortBreakDurationSeconds: this.shortBreakDurationSeconds,
      longBreakDurationSeconds: this.longBreakDurationSeconds
    };
  }

  private emit(): void {
    const snapshot = this.snapshot();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}
