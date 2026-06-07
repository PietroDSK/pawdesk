import type { PersistedState } from "./types";

export class AccessorySystem {
  private unlockedAccessories: string[];
  private equippedAccessoryId: string | null;

  constructor(save: PersistedState) {
    this.unlockedAccessories = [...save.unlockedAccessories];
    this.equippedAccessoryId = save.equippedAccessoryId;
  }

  equip(accessoryId: string | null): void {
    if (accessoryId && !this.unlockedAccessories.includes(accessoryId)) {
      this.unlockedAccessories.push(accessoryId);
    }
    this.equippedAccessoryId = accessoryId;
  }

  snapshot(): Pick<PersistedState, "unlockedAccessories" | "equippedAccessoryId"> {
    return {
      unlockedAccessories: this.unlockedAccessories,
      equippedAccessoryId: this.equippedAccessoryId
    };
  }
}
