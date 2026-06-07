import type {
  DesktopCapabilities,
  DesktopIntegrationProvider,
  DesktopTarget,
  ForegroundWindowSnapshot
} from "../types.js";

export class FallbackDesktopProvider implements DesktopIntegrationProvider {
  constructor(private readonly platform: NodeJS.Platform) {}

  async getCapabilities(): Promise<DesktopCapabilities> {
    return {
      platform: this.platform,
      provider: "fallback",
      canListDesktopTargets: false,
      canInspectForegroundWindow: false,
      canTrackWindowBounds: false,
      requiresNativeBridge: true,
      accessStatus: "unavailable",
      accessHint: "Desktop integration is only implemented for Windows and macOS."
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
