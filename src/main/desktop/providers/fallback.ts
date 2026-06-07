import type {
  DesktopCapabilities,
  DesktopIntegrationProvider,
  DesktopTarget,
  ForegroundWindowSnapshot
} from "../types.js";

export class FallbackDesktopProvider implements DesktopIntegrationProvider {
  constructor(private readonly platform: NodeJS.Platform) {}

  getCapabilities(): DesktopCapabilities {
    return {
      platform: this.platform,
      provider: "fallback",
      canListDesktopTargets: false,
      canInspectForegroundWindow: false,
      canTrackWindowBounds: false,
      requiresNativeBridge: true
    };
  }

  async listDesktopTargets(): Promise<DesktopTarget[]> {
    return [];
  }

  async getForegroundWindow(): Promise<ForegroundWindowSnapshot> {
    return {
      title: null,
      processName: null,
      bounds: null
    };
  }
}
