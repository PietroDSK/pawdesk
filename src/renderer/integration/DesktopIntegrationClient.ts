import { getPawdeskApi } from "../platform/pawdeskApi";
import type {
  DesktopCapabilities,
  DesktopTarget,
  ForegroundWindowSnapshot
} from "../../main/desktop/types";

export class DesktopIntegrationClient {
  private cachedTargets: DesktopTarget[] | null = null;
  private cachedTargetsAt = 0;

  async getCapabilities(): Promise<DesktopCapabilities> {
    return getPawdeskApi().getDesktopCapabilities();
  }

  async listTargets(options?: { forceRefresh?: boolean }): Promise<DesktopTarget[]> {
    const now = Date.now();
    if (!options?.forceRefresh && this.cachedTargets && now - this.cachedTargetsAt < 250) {
      return this.cachedTargets;
    }

    const targets = await getPawdeskApi().listDesktopTargets();
    this.cachedTargets = targets;
    this.cachedTargetsAt = now;
    return targets;
  }

  async getForegroundWindow(): Promise<ForegroundWindowSnapshot> {
    return getPawdeskApi().getForegroundWindow();
  }
}
