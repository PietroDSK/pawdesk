import type { PersistedState } from "./types";

export class Progression {
  private xp: number;
  private level: number;
  private coins: number;
  private totalFocusSeconds: number;
  private sessionsCompleted: number;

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
  }

  snapshot(): Pick<PersistedState, "xp" | "level" | "coins" | "totalFocusSeconds" | "sessionsCompleted"> {
    return {
      xp: this.xp,
      level: this.level,
      coins: this.coins,
      totalFocusSeconds: this.totalFocusSeconds,
      sessionsCompleted: this.sessionsCompleted
    };
  }
}
