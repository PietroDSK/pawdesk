import { FallbackDesktopProvider } from "./providers/fallback.js";
import { MacOSDesktopProvider } from "./providers/macos.js";
import { WindowsDesktopProvider } from "./providers/windows.js";
import type {
  DesktopCapabilities,
  DesktopIntegrationProvider,
  DesktopTarget,
  ForegroundWindowSnapshot
} from "./types.js";

function createProvider(): DesktopIntegrationProvider {
  if (process.platform === "win32") {
    return new WindowsDesktopProvider();
  }

  if (process.platform === "darwin") {
    return new MacOSDesktopProvider();
  }

  return new FallbackDesktopProvider(process.platform);
}

export class DesktopIntegrationService {
  private readonly provider = createProvider();

  async getCapabilities(): Promise<DesktopCapabilities> {
    return this.provider.getCapabilities();
  }

  async listDesktopTargets(): Promise<DesktopTarget[]> {
    return this.provider.listDesktopTargets();
  }

  async getForegroundWindow(): Promise<ForegroundWindowSnapshot> {
    return this.provider.getForegroundWindow();
  }
}
