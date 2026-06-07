import type { PersistedState } from "./types";

export type AccessoryCatalogItem = {
  id: string;
  label: string;
  icon: string;
  cost: number;
};

export const ACCESSORY_CATALOG: AccessoryCatalogItem[] = [
  {
    id: "wizard-hat",
    label: "Wizard Hat",
    icon: "▲",
    cost: 30
  },
  {
    id: "crown",
    label: "Crown",
    icon: "♛",
    cost: 90
  }
];

export class AccessorySystem {
  private unlockedAccessories: string[];
  private equippedAccessoryId: string | null;
  private listeners = new Set<(snapshot: Pick<PersistedState, "unlockedAccessories" | "equippedAccessoryId">) => void>();

  constructor(save: PersistedState) {
    this.unlockedAccessories = [...save.unlockedAccessories];
    this.equippedAccessoryId = save.equippedAccessoryId;
  }

  getCatalog(): AccessoryCatalogItem[] {
    return ACCESSORY_CATALOG;
  }

  isUnlocked(accessoryId: string): boolean {
    return this.unlockedAccessories.includes(accessoryId);
  }

  unlock(accessoryId: string): boolean {
    if (this.isUnlocked(accessoryId)) {
      return false;
    }

    this.unlockedAccessories.push(accessoryId);
    this.emit();
    return true;
  }

  equip(accessoryId: string | null): void {
    if (accessoryId && !this.unlockedAccessories.includes(accessoryId)) {
      return;
    }

    this.equippedAccessoryId = accessoryId;
    this.emit();
  }

  subscribe(listener: (snapshot: Pick<PersistedState, "unlockedAccessories" | "equippedAccessoryId">) => void): () => void {
    this.listeners.add(listener);
    listener(this.snapshot());
    return () => this.listeners.delete(listener);
  }

  snapshot(): Pick<PersistedState, "unlockedAccessories" | "equippedAccessoryId"> {
    return {
      unlockedAccessories: this.unlockedAccessories,
      equippedAccessoryId: this.equippedAccessoryId
    };
  }

  private emit(): void {
    const snapshot = this.snapshot();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}
