export type PetState =
  | "idle"
  | "walk"
  | "sleep"
  | "happy"
  | "focus"
  | "jump"
  | "surprised"
  | "excited"
  | "carryLeft"
  | "carryCenter"
  | "carryRight"
  | "tickle"
  | "crying"
  | "dance";

export class PetStateMachine {
  private state: PetState = "idle";
  private listeners = new Set<(state: PetState) => void>();

  set(next: PetState): void {
    if (this.state === next) {
      return;
    }
    this.state = next;
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  get(): PetState {
    return this.state;
  }

  subscribe(listener: (state: PetState) => void): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }
}
