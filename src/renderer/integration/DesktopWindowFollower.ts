import type { DesktopTarget, ForegroundWindowSnapshot } from "../../main/desktop/types";
import { getPawdeskApi } from "../platform/pawdeskApi";
import { DesktopIntegrationClient } from "./DesktopIntegrationClient";

export type DesktopSurface =
  | "top"
  | "left-edge"
  | "right-edge"
  | "desktop-left"
  | "desktop-center"
  | "desktop-right"
  | "taskbar-bottom"
  | "taskbar-left"
  | "taskbar-right";
export type DesktopPinnedTarget = {
  target: ForegroundWindowSnapshot;
  surface: DesktopSurface;
};

type DesktopWindowFollowerOptions = {
  enabled: () => boolean;
  roamEnabled: () => boolean;
  onTargetChanged: (target: ForegroundWindowSnapshot | null, meta: { surface: DesktopSurface }) => void;
  onTraversalStart: (meta: { deltaX: number; deltaY: number }) => void;
  onTraversalProgress: (meta: { progress: number; deltaX: number; deltaY: number }) => void;
  onTraversalEnd: () => void;
};

const OVERLAY_WIDTH = 420;
const OVERLAY_HEIGHT = 320;
const TRANSITION_DURATION_MS = 420;

export class DesktopWindowFollower {
  private readonly desktopIntegration = new DesktopIntegrationClient();
  private intervalId: number | null = null;
  private lastSignature: string | null = null;
  private lastRoamAt = 0;
  private currentTargetTitle: string | null = null;
  private currentOverlayPosition: { x: number; y: number } | null = null;
  private transitionToken = 0;
  private perchBias = 0.5;
  private currentSurface: DesktopSurface = "top";
  private pinnedTarget: DesktopPinnedTarget | null = null;
  private pinnedUntil = 0;

  constructor(private readonly options: DesktopWindowFollowerOptions) {}

  async mount(): Promise<void> {
    const capabilities = await this.desktopIntegration.getCapabilities();
    if ((capabilities.platform !== "win32" && capabilities.platform !== "darwin") || !capabilities.canInspectForegroundWindow) {
      return;
    }

    const sync = async () => {
      if (!this.options.enabled()) {
        this.lastSignature = null;
        this.currentTargetTitle = null;
        this.currentSurface = "top";
        this.options.onTargetChanged(null, { surface: "top" });
        return;
      }

      const [foregroundWindow, targets] = await Promise.all([
        this.desktopIntegration.getForegroundWindow(),
        this.desktopIntegration.listTargets()
      ]);
      const pinnedTarget = this.getPinnedTarget();
      if (pinnedTarget) {
        const signature = JSON.stringify(pinnedTarget);
        if (signature !== this.lastSignature) {
          this.lastSignature = signature;
          this.currentSurface = pinnedTarget.surface;
          this.options.onTargetChanged(pinnedTarget.target, { surface: pinnedTarget.surface });
          await this.alignOverlayToForegroundWindow(pinnedTarget.target);
        }
        return;
      }

      const selectedTarget = this.pickTarget(foregroundWindow, targets);
      const signature = JSON.stringify(selectedTarget);
      if (signature === this.lastSignature) {
        return;
      }

      this.lastSignature = signature;
      this.currentSurface = this.resolveSurface();
      this.options.onTargetChanged(selectedTarget, { surface: this.currentSurface });
      await this.alignOverlayToForegroundWindow(selectedTarget);
    };

    await sync();
    this.intervalId = window.setInterval(() => {
      void sync();
    }, 1500);
  }

  pinTarget(target: ForegroundWindowSnapshot, surface: DesktopSurface, durationMs = 15000): void {
    this.pinnedTarget = { target, surface };
    this.pinnedUntil = Date.now() + durationMs;
    this.lastSignature = null;
  }

  private async alignOverlayToForegroundWindow(target: ForegroundWindowSnapshot): Promise<void> {
    if (!target.bounds) {
      return;
    }

    const destination = this.getOverlayPosition(target);
    if (!this.currentOverlayPosition) {
      this.currentOverlayPosition = destination;
      await getPawdeskApi().setWindowPosition(destination);
      return;
    }

    const deltaX = destination.x - this.currentOverlayPosition.x;
    const deltaY = destination.y - this.currentOverlayPosition.y;
    await this.animateOverlayPosition(this.currentOverlayPosition, destination, deltaX, deltaY);
    this.currentOverlayPosition = destination;
  }

  private pickTarget(
    foregroundWindow: ForegroundWindowSnapshot,
    targets: DesktopTarget[]
  ): ForegroundWindowSnapshot {
    const windowTargets = targets.filter((target) => target.kind === "application-window" && target.isInteractive);
    if (!this.options.roamEnabled() || windowTargets.length < 2 || !foregroundWindow.bounds) {
      this.currentTargetTitle = foregroundWindow.title;
      return foregroundWindow;
    }

    const now = Date.now();
    if (!this.currentTargetTitle || now - this.lastRoamAt > 7000) {
      const anchorBounds = foregroundWindow.bounds;
      const nextTarget = [...windowTargets]
        .sort((left, right) => this.distanceFromBounds(anchorBounds, left) - this.distanceFromBounds(anchorBounds, right))
        .find((target) => target.title !== this.currentTargetTitle)
        ?? windowTargets[0];

      this.currentTargetTitle = nextTarget.title;
      this.lastRoamAt = now;
      this.perchBias = this.perchBias < 0.5 ? 0.78 : 0.22;
      return {
        title: nextTarget.title,
        processName: null,
        bounds: nextTarget.bounds
      };
    }

    const current = windowTargets.find((target) => target.title === this.currentTargetTitle);
    if (current) {
      return {
        title: current.title,
        processName: null,
        bounds: current.bounds
      };
    }

    this.currentTargetTitle = foregroundWindow.title;
    this.perchBias = 0.5;
    return foregroundWindow;
  }

  private getOverlayPosition(target: ForegroundWindowSnapshot): { x: number; y: number } {
    if (!target.bounds) {
      return this.currentOverlayPosition ?? { x: 0, y: 0 };
    }

    const perchX = target.bounds.x + target.bounds.width * this.perchBias;
    if (this.currentSurface === "left-edge" || this.currentSurface === "taskbar-left") {
      return {
        x: Math.round(target.bounds.x - OVERLAY_WIDTH + 104),
        y: Math.round(target.bounds.y - OVERLAY_HEIGHT + Math.min(160, target.bounds.height * 0.42))
      };
    }

    if (this.currentSurface === "right-edge" || this.currentSurface === "taskbar-right") {
      return {
        x: Math.round(target.bounds.x + target.bounds.width - 104),
        y: Math.round(target.bounds.y - OVERLAY_HEIGHT + Math.min(160, target.bounds.height * 0.42))
      };
    }

    return {
      x: Math.round(perchX - OVERLAY_WIDTH / 2),
      y: Math.round(target.bounds.y - OVERLAY_HEIGHT + 48)
    };
  }

  private async animateOverlayPosition(
    from: { x: number; y: number },
    to: { x: number; y: number },
    deltaX: number,
    deltaY: number
  ): Promise<void> {
    const token = ++this.transitionToken;
    const start = performance.now();
    this.options.onTraversalStart({ deltaX, deltaY });

    await new Promise<void>((resolve) => {
      const step = () => {
        if (token !== this.transitionToken) {
          this.options.onTraversalEnd();
          resolve();
          return;
        }

        const elapsed = performance.now() - start;
        const progress = Math.min(1, elapsed / TRANSITION_DURATION_MS);
        const eased = 1 - (1 - progress) * (1 - progress);
        const position = {
          x: Math.round(from.x + (to.x - from.x) * eased),
          y: Math.round(from.y + (to.y - from.y) * eased)
        };

        this.options.onTraversalProgress({ progress, deltaX, deltaY });
        void getPawdeskApi().setWindowPosition(position);

        if (progress >= 1) {
          this.options.onTraversalEnd();
          resolve();
          return;
        }

        window.requestAnimationFrame(step);
      };

      window.requestAnimationFrame(step);
    });
  }

  private distanceFromBounds(origin: DesktopTarget["bounds"], target: DesktopTarget): number {
    const originCenterX = origin.x + origin.width / 2;
    const originCenterY = origin.y + origin.height / 2;
    const targetCenterX = target.bounds.x + target.bounds.width / 2;
    const targetCenterY = target.bounds.y + target.bounds.height / 2;
    return Math.hypot(originCenterX - targetCenterX, originCenterY - targetCenterY);
  }

  private resolveSurface(): DesktopSurface {
    if (this.perchBias <= 0.3) {
      return "left-edge";
    }

    if (this.perchBias >= 0.7) {
      return "right-edge";
    }

    return "top";
  }

  private getPinnedTarget(): DesktopPinnedTarget | null {
    if (!this.pinnedTarget) {
      return null;
    }

    if (Date.now() > this.pinnedUntil) {
      this.pinnedTarget = null;
      return null;
    }

    return this.pinnedTarget;
  }
}
