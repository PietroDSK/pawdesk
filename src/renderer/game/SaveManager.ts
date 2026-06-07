import type { PersistedState } from "./types";
import { getPawdeskApi } from "../platform/pawdeskApi";

export class SaveManager {
  async load(): Promise<PersistedState> {
    return getPawdeskApi().loadSave();
  }

  async save(state: PersistedState): Promise<void> {
    await getPawdeskApi().updateSave(state);
  }
}
