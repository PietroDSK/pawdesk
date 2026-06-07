import { Application, Assets, Container, Graphics, Sprite, Text } from "pixi.js";
import { Pet } from "./Pet";
import { PetMovement } from "./PetMovement";
import { PetStateMachine } from "./PetStateMachine";
import type { AccessorySystem } from "./AccessorySystem";
import type { FocusSession } from "./FocusSession";
import type { Progression } from "./Progression";
import { getPawdeskApi, isElectronRuntime } from "../platform/pawdeskApi";

const ROOM_ASSET = "/cats/CatItems/Rooms/Room1.png";
const BED_ASSET = "/cats/CatItems/Beds/CatBedBlue.png";

type GameOptions = {
  root: HTMLElement;
  progression: Progression;
  accessorySystem: AccessorySystem;
  focusSession: FocusSession;
  uiState: {
    panelCollapsed: boolean;
  };
  onPersist: () => Promise<void>;
};

export class Game {
  private readonly root: HTMLElement;
  private readonly progression: Progression;
  private readonly accessorySystem: AccessorySystem;
  private readonly focusSession: FocusSession;
  private readonly uiState: { panelCollapsed: boolean };
  private readonly onPersist: () => Promise<void>;
  private readonly app = new Application();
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
  private pointerDragLast: { x: number; y: number } | null = null;
  private petDragOffset: { x: number; y: number } | null = null;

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
    this.uiLayer.addChild(this.bubbleBg, this.bubble);

    await this.mountEnvironment();
    await this.pet.load();

    this.pet.setPosition(240, 226);
    this.pet.setAccessory(this.accessorySystem.snapshot().equippedAccessoryId);
    this.redrawBubble();
    this.setupState();
    this.setupTicker();
    this.setupDrag();
  }

  getFocusSession(): FocusSession {
    return this.focusSession;
  }

  getProgression(): Progression {
    return this.progression;
  }

  isPanelCollapsed(): boolean {
    return this.uiState.panelCollapsed;
  }

  setPanelCollapsed(panelCollapsed: boolean): void {
    this.uiState.panelCollapsed = panelCollapsed;
    void this.onPersist();
  }

  persistUiState(): void {
    void this.onPersist();
  }

  private async mountEnvironment(): Promise<void> {
    const [roomTexture, bedTexture] = await Promise.all([
      Assets.load(ROOM_ASSET),
      Assets.load(BED_ASSET)
    ]);

    const room = new Sprite(roomTexture);
    room.anchor.set(0.5, 0.5);
    room.position.set(210, 200);
    room.scale.set(0.7);
    room.alpha = 0.96;

    const bed = new Sprite(bedTexture);
    bed.anchor.set(0.5, 0.5);
    bed.position.set(160, 222);
    bed.scale.set(1.3);

    const shadow = new Graphics();
    shadow.ellipse(240, 258, 104, 18).fill({ color: 0x080808, alpha: 0.18 });

    this.backgroundLayer.addChild(room, bed, shadow);
  }

  private setupState(): void {
    this.stateMachine.subscribe((state) => {
      this.pet.draw(state);
      this.bubble.text = state === "focus" ? "Deep work mode" : state === "sleep" ? "Break time" : "Click and drag me";
      this.redrawBubble();
    });

    this.focusSession.subscribe((snapshot) => {
      if (snapshot.currentPhase === "focus") {
        this.stateMachine.set(snapshot.isRunning ? "focus" : "idle");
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

      if (state === "focus") {
        return;
      }

      if (idleTicks % 240 === 0) {
        this.stateMachine.set(state === "sleep" ? "idle" : "sleep");
      } else if (idleTicks % 120 === 0) {
        this.stateMachine.set("walk");
      } else if (idleTicks % 60 === 0) {
        this.stateMachine.set("idle");
      }

      if (state === "walk") {
        const next = this.movement.update(this.pet.container.x, 90, 330);
        this.pet.setPosition(next, this.pet.container.y);
        this.pet.setFacing(this.movement.facing());
      }
    });
  }

  private setupDrag(): void {
    this.app.canvas.addEventListener("pointerdown", (event) => {
      const rect = this.app.canvas.getBoundingClientRect();
      const localX = event.clientX - rect.left;
      const localY = event.clientY - rect.top;

      this.pointerDragLast = { x: event.screenX, y: event.screenY };
      this.petDragOffset = {
        x: localX - this.pet.container.x,
        y: localY - this.pet.container.y
      };
      this.stateMachine.set("happy");
      window.setTimeout(() => this.stateMachine.set(this.focusSession.isRunning() ? "focus" : "idle"), 600);
    });

    window.addEventListener("pointermove", (event) => {
      if (!this.pointerDragLast) {
        return;
      }

      const delta = {
        x: event.screenX - this.pointerDragLast.x,
        y: event.screenY - this.pointerDragLast.y
      };

      this.pointerDragLast = { x: event.screenX, y: event.screenY };
      if (isElectronRuntime()) {
        void getPawdeskApi().moveWindow(delta);
      } else if (this.petDragOffset) {
        const rect = this.app.canvas.getBoundingClientRect();
        const nextX = event.clientX - rect.left - this.petDragOffset.x;
        const nextY = event.clientY - rect.top - this.petDragOffset.y;
        this.pet.setPosition(
          Math.max(120, Math.min(320, nextX)),
          Math.max(170, Math.min(250, nextY))
        );
      }
    });

    window.addEventListener("pointerup", () => {
      this.pointerDragLast = null;
      this.petDragOffset = null;
    });
  }

  private redrawBubble(): void {
    this.bubble.x = 150;
    this.bubble.y = 56;
    this.bubbleBg.clear();
    this.bubbleBg.roundRect(136, 44, 180, 44, 18).fill({ color: 0x1b1b1b, alpha: 0.72 });
  }
}
