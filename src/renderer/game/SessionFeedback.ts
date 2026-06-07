import type { FocusSession, FocusSessionSnapshot } from "./FocusSession";
import { getPawdeskApi } from "../platform/pawdeskApi";

type SessionFeedbackOptions = {
  focusSession: FocusSession;
  isSoundEnabled: () => boolean;
  isNotificationsEnabled: () => boolean;
};

export class SessionFeedback {
  private previousSnapshot: FocusSessionSnapshot | null = null;
  private audioContext: AudioContext | null = null;

  constructor(private readonly options: SessionFeedbackOptions) {}

  mount(): void {
    this.options.focusSession.subscribe((snapshot) => {
      const previous = this.previousSnapshot;
      this.previousSnapshot = snapshot;

      if (!previous || previous.currentPhase === snapshot.currentPhase) {
        return;
      }

      if (this.options.isSoundEnabled()) {
        this.playCue(snapshot.currentPhase);
      }

      if (this.options.isNotificationsEnabled()) {
        void this.sendNotification(snapshot);
      }
    });
  }

  private async sendNotification(snapshot: FocusSessionSnapshot): Promise<void> {
    const payload = snapshot.currentPhase === "focus"
      ? {
          title: "Break complete",
          body: "Your cat is ready for the next focus block."
        }
      : {
          title: "Focus complete",
          body: snapshot.currentPhase === "longBreak"
            ? "Strong sprint. Time for a long break."
            : "Nice work. Time for a short break."
        };

    await getPawdeskApi().notify(payload);
  }

  private playCue(nextPhase: FocusSessionSnapshot["currentPhase"]): void {
    const AudioContextCtor =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) {
      return;
    }

    this.audioContext ??= new AudioContextCtor();
    const context = this.audioContext;
    const now = context.currentTime;
    const pattern = nextPhase === "focus" ? [523.25, 659.25] : [659.25, 523.25];

    for (const [index, frequency] of pattern.entries()) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "triangle";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, now + index * 0.18);
      gain.gain.exponentialRampToValueAtTime(0.08, now + index * 0.18 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + index * 0.18 + 0.16);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(now + index * 0.18);
      oscillator.stop(now + index * 0.18 + 0.18);
    }
  }
}
