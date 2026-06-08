import { Application, Assets, Container, Graphics, Sprite, Text } from "pixi.js";
import { Pet } from "./Pet";
import { PetMovement } from "./PetMovement";
import { PetStateMachine } from "./PetStateMachine";
import { ACCESSORY_CATALOG, type AccessorySystem } from "./AccessorySystem";
import type { FocusSession } from "./FocusSession";
import type { Progression } from "./Progression";
import type { DesktopTarget, ForegroundWindowSnapshot } from "../../main/desktop/types";
import { DesktopIntegrationClient } from "../integration/DesktopIntegrationClient";
import type { DesktopPinnedTarget, DesktopSurface } from "../integration/DesktopWindowFollower";
import { getPawdeskApi, isElectronRuntime } from "../platform/pawdeskApi";

const assetPath = (path: string) => new URL(path, window.location.href).toString();
const ROOM_ASSET = assetPath("cats/CatItems/Rooms/Room1.png");
const BED_ASSET = assetPath("cats/CatItems/Beds/CatBedBlue.png");

type GameOptions = {
  root: HTMLElement;
  progression: Progression;
  accessorySystem: AccessorySystem;
  focusSession: FocusSession;
  uiState: {
    panelCollapsed: boolean;
    soundEnabled: boolean;
    notificationsEnabled: boolean;
    followActiveWindowEnabled: boolean;
    roamVisibleWindowsEnabled: boolean;
  };
  onPersist: () => Promise<void>;
};

export class Game {
  private readonly root: HTMLElement;
  private readonly progression: Progression;
  private readonly accessorySystem: AccessorySystem;
  private readonly focusSession: FocusSession;
  private readonly uiState: {
    panelCollapsed: boolean;
    soundEnabled: boolean;
    notificationsEnabled: boolean;
    followActiveWindowEnabled: boolean;
    roamVisibleWindowsEnabled: boolean;
  };
  private readonly onPersist: () => Promise<void>;
  private readonly app = new Application();
  private readonly desktopIntegration = new DesktopIntegrationClient();
  private readonly pet = new Pet();
  private readonly movement = new PetMovement();
  private readonly stateMachine = new PetStateMachine();
  private readonly scene = new Container();
  private readonly backgroundLayer = new Container();
  private readonly petLayer = new Container();
  private readonly uiLayer = new Container();
  private readonly bubble = new Text({
    text: "Ready to focus",
    style: {
      fill: "#fff8ec",
      fontFamily: "Georgia",
      fontSize: 16
    }
  });
  private readonly bubbleBg = new Graphics();
  private readonly dropPreview = new Graphics();
  private pointerDragLast: { x: number; y: number } | null = null;
  private petDragOffset: { x: number; y: number } | null = null;
  private activePointerId: number | null = null;
  private isMousePassthroughEnabled = false;
  private walkBounds = { minX: 42, maxX: 378 };
  private activeDesktopTarget: ForegroundWindowSnapshot | null = null;
  private scriptedStateTimeouts: number[] = [];
  private traversalProgress: number | null = null;
  private traversalDeltaX = 0;
  private traversalDeltaY = 0;
  private basePetY = 248;
  private desktopSurface: DesktopSurface = "top";
  private desktopFollowerControls: { pinTarget: (target: ForegroundWindowSnapshot, surface: DesktopSurface, durationMs?: number) => void } | null = null;
  private hoveredDropTarget: DesktopPinnedTarget | null = null;
  private dragHoverLookupScheduled = false;
  private latestDragScreenPoint: { x: number; y: number } | null = null;

  constructor(options: GameOptions) {
    this.root = options.root;
    this.progression = options.progression;
    this.accessorySystem = options.accessorySystem;
    this.focusSession = options.focusSession;
    this.uiState = options.uiState;
    this.onPersist = options.onPersist;
  }

  async mount(): Promise<void> {
    await this.app.init({
      width: 420,
      height: 320,
      backgroundAlpha: 0,
      antialias: true
    });

    this.root.append(this.app.canvas);
    this.app.stage.addChild(this.scene);
    this.scene.addChild(this.backgroundLayer, this.petLayer, this.uiLayer);
    this.petLayer.addChild(this.pet.container);
    this.uiLayer.addChild(this.dropPreview, this.bubbleBg, this.bubble);

    await this.mountEnvironment();
    await this.pet.load();

    this.pet.setPosition(286, this.basePetY);
    this.pet.setAccessory(this.accessorySystem.snapshot().equippedAccessoryId);
    this.redrawBubble();
    this.setupState();
    this.setupTicker();
    this.setupDrag();
    this.setupDesktopInteraction();
  }

  getFocusSession(): FocusSession {
    return this.focusSession;
  }

  getProgression(): Progression {
    return this.progression;
  }

  getAccessorySystem(): AccessorySystem {
    return this.accessorySystem;
  }

  attachDesktopFollowerControls(controls: { pinTarget: (target: ForegroundWindowSnapshot, surface: DesktopSurface, durationMs?: number) => void }): void {
    this.desktopFollowerControls = controls;
  }

  isPanelCollapsed(): boolean {
    return this.uiState.panelCollapsed;
  }

  isSoundEnabled(): boolean {
    return this.uiState.soundEnabled;
  }

  isNotificationsEnabled(): boolean {
    return this.uiState.notificationsEnabled;
  }

  isFollowActiveWindowEnabled(): boolean {
    return this.uiState.followActiveWindowEnabled;
  }

  isRoamVisibleWindowsEnabled(): boolean {
    return this.uiState.roamVisibleWindowsEnabled;
  }

  setPanelCollapsed(panelCollapsed: boolean): void {
    this.uiState.panelCollapsed = panelCollapsed;
    void this.onPersist();
  }

  setSoundEnabled(soundEnabled: boolean): void {
    this.uiState.soundEnabled = soundEnabled;
    void this.onPersist();
  }

  setNotificationsEnabled(notificationsEnabled: boolean): void {
    this.uiState.notificationsEnabled = notificationsEnabled;
    void this.onPersist();
  }

  setFollowActiveWindowEnabled(followActiveWindowEnabled: boolean): void {
    this.uiState.followActiveWindowEnabled = followActiveWindowEnabled;
    if (!followActiveWindowEnabled) {
      this.uiState.roamVisibleWindowsEnabled = false;
      this.setDesktopTarget(null);
    }
    void this.onPersist();
  }

  setRoamVisibleWindowsEnabled(roamVisibleWindowsEnabled: boolean): void {
    this.uiState.roamVisibleWindowsEnabled = roamVisibleWindowsEnabled;
    if (roamVisibleWindowsEnabled) {
      this.uiState.followActiveWindowEnabled = true;
    }
    void this.onPersist();
  }

  persistUiState(): void {
    void this.onPersist();
  }

  purchaseAccessory(accessoryId: string): boolean {
    const accessory = ACCESSORY_CATALOG.find((item) => item.id === accessoryId);
    if (!accessory || this.accessorySystem.isUnlocked(accessoryId)) {
      return false;
    }

    if (!this.progression.spendCoins(accessory.cost)) {
      return false;
    }

    this.accessorySystem.unlock(accessoryId);
    this.equipAccessory(accessoryId);
    return true;
  }

  equipAccessory(accessoryId: string | null): void {
    this.accessorySystem.equip(accessoryId);
    this.pet.setAccessory(this.accessorySystem.snapshot().equippedAccessoryId);
    void this.onPersist();
  }

  setDesktopTarget(target: ForegroundWindowSnapshot | null, surface: DesktopSurface = "top"): void {
    this.activeDesktopTarget = target;
    this.desktopSurface = surface;

    if (!target?.bounds) {
      this.walkBounds = { minX: 42, maxX: 378 };
      this.basePetY = 248;
      this.pet.setPosition(
        Math.max(this.walkBounds.minX, Math.min(this.walkBounds.maxX, this.pet.container.x || 286)),
        this.basePetY
      );
      this.bubble.text = this.getBubbleText(this.stateMachine.get());
      this.redrawBubble();
      return;
    }

    const normalizedWidth = Math.max(180, Math.min(420, target.bounds.width));
    const half = normalizedWidth / 2;
    if (target.kind === "desktop-icon") {
      if (surface === "desktop-left") {
        this.walkBounds = {
          minX: 34,
          maxX: 150
        };
      } else if (surface === "desktop-right") {
        this.walkBounds = {
          minX: 270,
          maxX: 386
        };
      } else {
        this.walkBounds = {
          minX: 136,
          maxX: 284
        };
      }
      this.basePetY = 244;
    } else if (target.kind === "taskbar") {
      if (surface === "taskbar-left") {
        this.walkBounds = {
          minX: 58,
          maxX: 142
        };
        this.basePetY = 238;
      } else if (surface === "taskbar-right") {
        this.walkBounds = {
          minX: 278,
          maxX: 362
        };
        this.basePetY = 238;
      } else {
        this.walkBounds = {
          minX: 54,
          maxX: 366
        };
        this.basePetY = 258;
      }
    } else if (surface === "left-edge") {
      this.walkBounds = {
        minX: 58,
        maxX: Math.min(168, Math.round(96 + Math.min(72, normalizedWidth * 0.18)))
      };
      this.basePetY = 238;
    } else if (surface === "right-edge") {
      this.walkBounds = {
        minX: Math.max(252, Math.round(324 - Math.min(72, normalizedWidth * 0.18))),
        maxX: 362
      };
      this.basePetY = 238;
    } else {
      this.walkBounds = {
        minX: Math.max(54, Math.round(210 - half + 20)),
        maxX: Math.min(366, Math.round(210 + half - 20))
      };
      this.basePetY = 226;
    }
    this.pet.setPosition(
      Math.max(this.walkBounds.minX, Math.min(this.walkBounds.maxX, this.pet.container.x)),
      this.basePetY
    );
    this.bubble.text = this.getBubbleText(this.stateMachine.get());
    this.redrawBubble();
  }

  beginDesktopTraversal(deltaX: number, deltaY: number): void {
    if (!this.uiState.followActiveWindowEnabled || this.focusSession.isRunning() || this.stateMachine.get() === "sleep") {
      return;
    }

    for (const timeoutId of this.scriptedStateTimeouts) {
      window.clearTimeout(timeoutId);
    }
    this.scriptedStateTimeouts = [];
    this.traversalProgress = 0;
    this.traversalDeltaX = deltaX;
    this.traversalDeltaY = deltaY;
    this.stateMachine.set("surprised");
  }

  updateDesktopTraversal(progress: number): void {
    if (this.traversalProgress === null) {
      return;
    }

    this.traversalProgress = progress;

    if (progress > 0.12 && progress < 0.72) {
      this.stateMachine.set("jump");
    } else if (progress >= 0.72 && progress < 0.95) {
      this.stateMachine.set("excited");
    }
  }

  endDesktopTraversal(): void {
    if (this.traversalProgress === null) {
      return;
    }

    this.traversalProgress = null;
    this.traversalDeltaX = 0;
    this.traversalDeltaY = 0;
    this.pet.setPosition(this.pet.container.x, this.basePetY);

    if (!this.focusSession.isRunning()) {
      this.stateMachine.set("walk");
    }
  }

  private async mountEnvironment(): Promise<void> {
    const [roomTexture, bedTexture] = await Promise.all([
      Assets.load(ROOM_ASSET),
      Assets.load(BED_ASSET)
    ]);

    const room = new Sprite(roomTexture);
    room.anchor.set(0.5, 0.5);
    room.position.set(112, 212);
    room.scale.set(0.56);
    room.alpha = 0.84;

    const bed = new Sprite(bedTexture);
    bed.anchor.set(0.5, 0.5);
    bed.position.set(110, 250);
    bed.scale.set(1.05);

    const floorShadow = new Graphics();
    floorShadow.ellipse(246, 276, 156, 24).fill({ color: 0x080808, alpha: 0.14 });

    this.backgroundLayer.addChild(room, bed, floorShadow);
  }

  private setupState(): void {
    this.stateMachine.subscribe((state) => {
      this.pet.draw(state);
      this.bubble.text = this.getBubbleText(state);
      this.redrawBubble();
    });

    this.focusSession.subscribe((snapshot) => {
      if (snapshot.currentPhase === "focus") {
        this.stateMachine.set(snapshot.isRunning ? "focus" : "walk");
        return;
      }

      this.stateMachine.set(snapshot.isRunning ? "sleep" : "happy");
    });
  }

  private setupTicker(): void {
    let idleTicks = 0;

    this.app.ticker.add(() => {
      idleTicks += 1;
      const state = this.stateMachine.get();

      if (this.traversalProgress !== null) {
        const arc = Math.sin(this.traversalProgress * Math.PI);
        const horizontalDrift = Math.max(-22, Math.min(22, this.traversalDeltaX * 0.035 * (1 - Math.abs(0.5 - this.traversalProgress))));
        const verticalLift = arc * (32 + Math.min(38, Math.abs(this.traversalDeltaY) * 0.08 + Math.abs(this.traversalDeltaX) * 0.03));
        this.pet.setFacing(this.traversalDeltaX >= 0 ? 1 : -1);
        this.pet.setPosition(
          Math.max(this.walkBounds.minX, Math.min(this.walkBounds.maxX, 210 + horizontalDrift)),
          this.basePetY - verticalLift
        );
        return;
      }

      if (
        state !== "focus"
        && state !== "jump"
        && state !== "surprised"
        && state !== "excited"
        && state !== "carryLeft"
        && state !== "carryCenter"
        && state !== "carryRight"
        && state !== "tickle"
        && state !== "crying"
        && state !== "dance"
      ) {
        if (idleTicks % 240 === 0) {
          this.stateMachine.set(state === "sleep" ? "idle" : "sleep");
        } else if (idleTicks % 120 === 0) {
          this.stateMachine.set("walk");
        } else if (idleTicks % 60 === 0) {
          this.stateMachine.set("idle");
        }

        if (state === "walk") {
          const next = this.movement.update(this.pet.container.x, this.walkBounds.minX, this.walkBounds.maxX);
          this.pet.setPosition(next, this.pet.container.y);
          this.pet.setFacing(this.movement.facing());
        }
      }
    });
  }

  private setupDrag(): void {
    this.app.canvas.addEventListener("pointerdown", (event) => {
      const rect = this.app.canvas.getBoundingClientRect();
      const localX = event.clientX - rect.left;
      const localY = event.clientY - rect.top;

      if (!this.isPointerOverPet(event)) {
        return;
      }

      this.activePointerId = event.pointerId;
      this.app.canvas.setPointerCapture(event.pointerId);
      this.pointerDragLast = { x: event.screenX, y: event.screenY };
      this.petDragOffset = {
        x: localX - this.pet.container.x,
        y: localY - this.pet.container.y
      };
      this.clearScriptedStateTimeouts();
      this.clearDropPreview();
      void this.setMousePassthrough(false);
      this.stateMachine.set("tickle");
      this.scriptedStateTimeouts.push(window.setTimeout(() => {
        if (this.pointerDragLast) {
          this.stateMachine.set("carryCenter");
        }
      }, 140));
    });

    this.app.canvas.addEventListener("pointermove", (event) => {
      if (!this.pointerDragLast || this.activePointerId !== event.pointerId) {
        return;
      }

      const delta = {
        x: event.screenX - this.pointerDragLast.x,
        y: event.screenY - this.pointerDragLast.y
      };

      this.pointerDragLast = { x: event.screenX, y: event.screenY };
      this.latestDragScreenPoint = { x: event.screenX, y: event.screenY };
      this.updateCarryState(delta.x);
      if (isElectronRuntime()) {
        void this.updateDragHoverState(event.screenX, event.screenY);
      }

      if (this.petDragOffset) {
        const rect = this.app.canvas.getBoundingClientRect();
        const nextX = event.clientX - rect.left - this.petDragOffset.x;
        const nextY = event.clientY - rect.top - this.petDragOffset.y;
        this.pet.setPosition(
          Math.max(48, Math.min(372, nextX)),
          Math.max(108, Math.min(278, nextY))
        );
      }
    });

    const endDrag = (event: PointerEvent) => {
      if (this.activePointerId !== event.pointerId) {
        return;
      }

      if (this.app.canvas.hasPointerCapture(event.pointerId)) {
        this.app.canvas.releasePointerCapture(event.pointerId);
      }

      this.activePointerId = null;
      this.pointerDragLast = null;
      this.petDragOffset = null;
      this.latestDragScreenPoint = null;
      void this.handleDesktopDrop(event.screenX, event.screenY);
    };

    this.app.canvas.addEventListener("pointerup", endDrag);
    this.app.canvas.addEventListener("pointercancel", endDrag);
  }

  private setupDesktopInteraction(): void {
    if (!isElectronRuntime()) {
      return;
    }

    window.addEventListener("mousemove", (event) => {
      if (this.pointerDragLast) {
        void this.setMousePassthrough(false);
        return;
      }

      const shouldCapture = this.isPointerOverInteractiveUi(event) || this.isPointerOverPet(event);
      void this.setMousePassthrough(!shouldCapture);
    });

    window.addEventListener("mouseleave", () => {
      void this.setMousePassthrough(true);
    });

    window.addEventListener("blur", () => {
      if (!this.pointerDragLast) {
        void this.setMousePassthrough(true);
      }
    });
  }

  private isPointerOverInteractiveUi(event: MouseEvent): boolean {
    const panel = this.root.querySelector(".control-panel");
    const badge = this.root.querySelector(".runtime-badge");

    return [panel, badge].some((element) => {
      if (!(element instanceof HTMLElement)) {
        return false;
      }

      const rect = element.getBoundingClientRect();
      return event.clientX >= rect.left
        && event.clientX <= rect.right
        && event.clientY >= rect.top
        && event.clientY <= rect.bottom;
    });
  }

  private isPointerOverPet(event: MouseEvent): boolean {
    const rect = this.app.canvas.getBoundingClientRect();
    const localX = event.clientX - rect.left;
    const localY = event.clientY - rect.top;
    const centerX = this.pet.container.x;
    const centerY = this.pet.container.y - 30;
    const radiusX = 48;
    const radiusY = 60;
    const normalized =
      ((localX - centerX) ** 2) / (radiusX ** 2)
      + ((localY - centerY) ** 2) / (radiusY ** 2);

    return normalized <= 1;
  }

  private async setMousePassthrough(enabled: boolean): Promise<void> {
    if (this.isMousePassthroughEnabled === enabled) {
      return;
    }

    this.isMousePassthroughEnabled = enabled;
    await getPawdeskApi().setMousePassthrough(enabled);
  }

  private redrawBubble(): void {
    this.bubble.x = 120;
    this.bubble.y = 56;
    this.bubbleBg.clear();
    this.bubbleBg.roundRect(108, 44, 220, 44, 18).fill({ color: 0x1b1b1b, alpha: 0.72 });
  }

  private getBubbleText(state: ReturnType<PetStateMachine["get"]>): string {
    if (this.activeDesktopTarget?.title && this.uiState.followActiveWindowEnabled && (state === "walk" || state === "idle")) {
      if (this.activeDesktopTarget.kind === "desktop-icon") {
        const slotLabel = this.desktopSurface === "desktop-left"
          ? "desktop left"
          : this.desktopSurface === "desktop-right"
            ? "desktop right"
            : "desktop center";
        return `On ${slotLabel}`;
      }

      if (this.activeDesktopTarget.kind === "taskbar") {
        if (this.activeDesktopTarget.title === "Dock") {
          if (this.desktopSurface === "taskbar-left") {
            return "On Dock left";
          }

          if (this.desktopSurface === "taskbar-right") {
            return "On Dock right";
          }

          return "On Dock";
        }

        return "On taskbar";
      }

      const surfaceLabel = this.desktopSurface === "top"
        ? "top"
        : this.desktopSurface === "left-edge"
          ? "left edge"
          : "right edge";
      return `On ${surfaceLabel}: ${this.activeDesktopTarget.title}`;
    }

    return state === "focus" ? "Deep work mode" : state === "sleep" ? "Break time" : "Click and drag me";
  }

  private clearScriptedStateTimeouts(): void {
    for (const timeoutId of this.scriptedStateTimeouts) {
      window.clearTimeout(timeoutId);
    }
    this.scriptedStateTimeouts = [];
  }

  private async handleDesktopDrop(screenX: number, screenY: number): Promise<void> {
    const hoveredTarget = this.hoveredDropTarget;
    this.clearDropPreview();
    if (!isElectronRuntime() || this.focusSession.isRunning()) {
      if (!this.focusSession.isRunning()) {
        this.stateMachine.set("idle");
      }
      return;
    }

    const pinned = hoveredTarget ?? (() => {
      const target = this.findDropTargetCandidate(screenX, screenY);
      return target ? target : null;
    })();

    if (!pinned) {
      this.playDropReaction("crying", "idle", 520);
      return;
    }

    this.setDesktopTarget(pinned.target, pinned.surface);
    this.desktopFollowerControls?.pinTarget(pinned.target, pinned.surface, 18000);
    this.playDropReaction("dance", "walk", 760);
  }

  private findDropTarget(targets: DesktopTarget[], screenX: number, screenY: number): DesktopTarget | null {
    const matches = targets
      .filter((target) =>
        (target.kind === "application-window" || target.kind === "taskbar" || target.kind === "desktop-icon")
        && screenX >= target.bounds.x
        && screenX <= target.bounds.x + target.bounds.width
        && screenY >= target.bounds.y
        && screenY <= target.bounds.y + target.bounds.height
      )
      .sort((left, right) => {
        const leftArea = left.bounds.width * left.bounds.height;
        const rightArea = right.bounds.width * right.bounds.height;
        return leftArea - rightArea;
      });

    return matches[0] ?? null;
  }

  private findDropTargetCandidate(screenX: number, screenY: number): DesktopPinnedTarget | null {
    if (!this.latestDragScreenPoint) {
      return null;
    }

    return this.hoveredDropTarget ?? null;
  }

  private toPinnedTarget(target: DesktopTarget, screenX: number, screenY: number): DesktopPinnedTarget {
    const relativeX = (screenX - target.bounds.x) / Math.max(1, target.bounds.width);
    const relativeY = (screenY - target.bounds.y) / Math.max(1, target.bounds.height);
    let surface: DesktopSurface = "top";

    if (target.kind === "taskbar") {
      if (target.className?.includes("left")) {
        surface = "taskbar-left";
      } else if (target.className?.includes("right")) {
        surface = "taskbar-right";
      } else {
        surface = "taskbar-bottom";
      }
    } else if (target.kind === "desktop-icon") {
      if (relativeX < 0.33) {
        surface = "desktop-left";
      } else if (relativeX > 0.66) {
        surface = "desktop-right";
      } else {
        surface = "desktop-center";
      }
    } else if (relativeX <= 0.24) {
      surface = "left-edge";
    } else if (relativeX >= 0.76) {
      surface = "right-edge";
    } else if (relativeY > 0.26) {
      surface = relativeX < 0.5 ? "left-edge" : "right-edge";
    }

    return {
      target: {
        title: target.kind === "taskbar" ? (target.title || "Taskbar") : target.title,
        processName: target.processName ?? null,
        kind: target.kind,
        className: target.className ?? null,
        bounds: target.bounds
      },
      surface
    };
  }

  private playDropReaction(active: "dance" | "crying", settle: "walk" | "idle", durationMs: number): void {
    this.clearScriptedStateTimeouts();
    this.stateMachine.set(active);
    this.scriptedStateTimeouts.push(window.setTimeout(() => {
      if (!this.focusSession.isRunning()) {
        this.stateMachine.set(settle);
      }
    }, durationMs));
  }

  private updateCarryState(deltaX: number): void {
    if (!this.pointerDragLast) {
      return;
    }

    if (Math.abs(deltaX) < 8) {
      this.stateMachine.set("carryCenter");
      return;
    }

    this.stateMachine.set(deltaX < 0 ? "carryLeft" : "carryRight");
  }

  private async updateDragHoverState(screenX: number, screenY: number): Promise<void> {
    this.latestDragScreenPoint = { x: screenX, y: screenY };
    if (this.dragHoverLookupScheduled) {
      return;
    }

    this.dragHoverLookupScheduled = true;
    window.setTimeout(async () => {
      this.dragHoverLookupScheduled = false;
      if (!this.latestDragScreenPoint) {
        return;
      }

      const targets = await this.desktopIntegration.listTargets();
      const target = this.findDropTarget(targets, this.latestDragScreenPoint.x, this.latestDragScreenPoint.y);
      if (!target) {
        this.hoveredDropTarget = null;
        this.clearDropPreview();
        return;
      }

      const pinned = this.toPinnedTarget(target, this.latestDragScreenPoint.x, this.latestDragScreenPoint.y);
      this.hoveredDropTarget = pinned;
      this.drawDropPreview(pinned);
    }, 90);
  }

  private drawDropPreview(pinned: DesktopPinnedTarget): void {
    if (!pinned.target.bounds) {
      this.clearDropPreview();
      return;
    }

    const bounds = this.getPreviewBounds(pinned);
    this.dropPreview.clear();
    this.dropPreview.roundRect(bounds.x, bounds.y, bounds.width, bounds.height, 14);
    this.dropPreview.fill({ color: 0xd38e54, alpha: 0.18 });
    this.dropPreview.stroke({ color: 0xffd6a8, width: 2, alpha: 0.95 });
  }

  private clearDropPreview(): void {
    this.hoveredDropTarget = null;
    this.dropPreview.clear();
  }

  private getPreviewBounds(pinned: DesktopPinnedTarget): { x: number; y: number; width: number; height: number } {
    const bounds = pinned.target.bounds;
    const normalizedWidth = bounds ? Math.max(88, Math.min(320, Math.round(bounds.width * 0.72))) : 220;
    const normalizedHeight = bounds ? Math.max(54, Math.min(170, Math.round(bounds.height * 0.42))) : 90;

    if (pinned.target.kind === "desktop-icon") {
      if (pinned.surface === "desktop-left") {
        return {
          x: 28,
          y: 208,
          width: 118,
          height: 74
        };
      }

      if (pinned.surface === "desktop-right") {
        return {
          x: 274,
          y: 208,
          width: 118,
          height: 74
        };
      }

      return {
        x: 132,
        y: 206,
        width: 156,
        height: 76
      };
    }

    if (pinned.target.kind === "taskbar") {
      if (pinned.surface === "taskbar-left") {
        return {
          x: 42,
          y: 120,
          width: 74,
          height: 142
        };
      }

      if (pinned.surface === "taskbar-right") {
        return {
          x: 304,
          y: 120,
          width: 74,
          height: 142
        };
      }

      return {
        x: 48,
        y: 254,
        width: 324,
        height: 36
      };
    }

    if (pinned.surface === "left-edge") {
      return {
        x: 44,
        y: Math.max(94, Math.min(172, 210 - Math.round(normalizedHeight / 2))),
        width: Math.max(72, Math.min(110, Math.round(normalizedWidth * 0.34))),
        height: normalizedHeight
      };
    }

    if (pinned.surface === "right-edge") {
      return {
        x: 420 - Math.max(72, Math.min(110, Math.round(normalizedWidth * 0.34))) - 44,
        y: Math.max(94, Math.min(172, 210 - Math.round(normalizedHeight / 2))),
        width: Math.max(72, Math.min(110, Math.round(normalizedWidth * 0.34))),
        height: normalizedHeight
      };
    }

    return {
      x: Math.max(46, Math.round(210 - normalizedWidth / 2)),
      y: 162,
      width: normalizedWidth,
      height: Math.max(42, Math.min(64, Math.round(normalizedHeight * 0.38)))
    };
  }
}
