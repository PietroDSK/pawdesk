import type { PersistedState } from "./types";

export type ProgressionSnapshot = Pick<
  PersistedState,
  "xp" | "level" | "coins" | "totalFocusSeconds" | "sessionsCompleted"
>;

export class Progression {
  private xp: number;
  private level: number;
  private coins: number;
  private totalFocusSeconds: number;
  private sessionsCompleted: number;
  private listeners = new Set<(snapshot: ProgressionSnapshot) => void>();

  constructor(save: PersistedState) {
    this.xp = save.xp;
    this.level = save.level;
    this.coins = save.coins;
    this.totalFocusSeconds = save.totalFocusSeconds;
    this.sessionsCompleted = save.sessionsCompleted;
  }

  rewardFocusSession(durationSeconds: number): void {
    this.totalFocusSeconds += durationSeconds;
    this.sessionsCompleted += 1;
    this.coins += 15;
    this.xp += 25;

    while (this.xp >= this.level * 100) {
      this.xp -= this.level * 100;
      this.level += 1;
      this.coins += 25;
    }

    this.emit();
  }

  spendCoins(amount: number): boolean {
    if (amount <= 0 || this.coins < amount) {
      return false;
    }

    this.coins -= amount;
    this.emit();
    return true;
  }

  subscribe(listener: (snapshot: ProgressionSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.snapshot());
    return () => this.listeners.delete(listener);
  }

  snapshot(): ProgressionSnapshot {
    return {
      xp: this.xp,
      level: this.level,
      coins: this.coins,
      totalFocusSeconds: this.totalFocusSeconds,
      sessionsCompleted: this.sessionsCompleted
    };
  }

  private emit(): void {
    const snapshot = this.snapshot();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}
