export type DesktopTargetKind = "desktop-icon" | "application-window" | "taskbar" | "unknown";
export type DesktopAccessStatus = "granted" | "denied" | "unavailable" | "unknown";

export type DesktopTarget = {
  id: string;
  kind: DesktopTargetKind;
  title: string;
  processName?: string | null;
  className?: string | null;
  bounds: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  isInteractive: boolean;
};

export type DesktopCapabilities = {
  platform: NodeJS.Platform | "browser";
  provider: string;
  canListDesktopTargets: boolean;
  canInspectForegroundWindow: boolean;
  canTrackWindowBounds: boolean;
  requiresNativeBridge: boolean;
  accessStatus: DesktopAccessStatus;
  accessHint?: string | null;
};

export type ForegroundWindowSnapshot = {
  title: string | null;
  processName: string | null;
  kind?: DesktopTargetKind;
  className?: string | null;
  bounds: DesktopTarget["bounds"] | null;
};

export interface DesktopIntegrationProvider {
  getCapabilities(): Promise<DesktopCapabilities>;
  listDesktopTargets(): Promise<DesktopTarget[]>;
  getForegroundWindow(): Promise<ForegroundWindowSnapshot>;
}
