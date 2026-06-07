import { AnimatedSprite, Assets, Container, Rectangle, Sprite, Text, Texture } from "pixi.js";
import type { PetState } from "./PetStateMachine";

const FRAME_SIZE = 64;
const assetPath = (path: string) => new URL(path, window.location.href).toString();

const STATE_ASSET_MAP: Record<PetState, string> = {
  idle: assetPath("cats/Cats/Sprites/Idle.png"),
  walk: assetPath("cats/Cats/Sprites/Running.png"),
  sleep: assetPath("cats/Cats/Sprites/Sleeping.png"),
  happy: assetPath("cats/Cats/Sprites/Happy.png"),
  focus: assetPath("cats/Cats/Sprites/Chilling.png"),
  jump: assetPath("cats/Cats/Sprites/Jump.png"),
  surprised: assetPath("cats/Cats/Sprites/Surprised.png"),
  excited: assetPath("cats/Cats/Sprites/Excited.png"),
  carryLeft: assetPath("cats/Cats/Sprites/Box1.png"),
  carryCenter: assetPath("cats/Cats/Sprites/Box2.png"),
  carryRight: assetPath("cats/Cats/Sprites/Box3.png"),
  tickle: assetPath("cats/Cats/Sprites/Tickle.png"),
  crying: assetPath("cats/Cats/Sprites/Crying.png"),
  dance: assetPath("cats/Cats/Sprites/Dance.png")
};

const STATE_SPEED_MAP: Record<PetState, number> = {
  idle: 0.12,
  walk: 0.16,
  sleep: 0.08,
  happy: 0.13,
  focus: 0.09,
  jump: 0.2,
  surprised: 0.11,
  excited: 0.18,
  carryLeft: 0.1,
  carryCenter: 0.1,
  carryRight: 0.1,
  tickle: 0.16,
  crying: 0.12,
  dance: 0.18
};

function sliceFrames(texture: Texture): Texture[] {
  const frames: Texture[] = [];
  const totalFrames = Math.floor(texture.width / FRAME_SIZE);

  for (let index = 0; index < totalFrames; index += 1) {
    frames.push(
      new Texture({
        source: texture.source,
        frame: new Rectangle(index * FRAME_SIZE, 0, FRAME_SIZE, FRAME_SIZE)
      })
    );
  }

  return frames;
}

export class Pet {
  readonly container = new Container();
  private readonly sprite = new AnimatedSprite([Texture.WHITE]);
  private readonly accessory = new Text({
    text: "",
    style: {
      fill: "#ffffff",
      fontFamily: "Georgia",
      fontSize: 18
    }
  });
  private readonly shadow = new Sprite(Texture.WHITE);
  private readonly textures = new Map<PetState, Texture[]>();
  private state: PetState | null = null;

  constructor() {
    this.shadow.anchor.set(0.5, 0.5);
    this.shadow.width = 60;
    this.shadow.height = 12;
    this.shadow.tint = 0x000000;
    this.shadow.alpha = 0.18;
    this.shadow.y = 18;

    this.sprite.anchor.set(0.5, 0.65);
    this.sprite.animationSpeed = 0.12;
    this.sprite.scale.set(1.6);

    this.accessory.y = -72;
    this.container.addChild(this.shadow, this.sprite, this.accessory);
  }

  async load(): Promise<void> {
    const uniqueAssets = [...new Set(Object.values(STATE_ASSET_MAP))];
    const loaded = await Promise.all(uniqueAssets.map((asset) => Assets.load(asset)));

    for (const [index, asset] of uniqueAssets.entries()) {
      const texture = loaded[index] as Texture;
      const frames = sliceFrames(texture);

      for (const [state, mappedAsset] of Object.entries(STATE_ASSET_MAP) as [PetState, string][]) {
        if (mappedAsset === asset) {
          this.textures.set(state, frames);
        }
      }
    }

    this.draw("idle");
  }

  draw(state: PetState): void {
    const frames = this.textures.get(state) ?? this.textures.get("idle");
    if (!frames || this.state === state) {
      return;
    }

    this.state = state;
    this.sprite.textures = frames;
    this.sprite.animationSpeed = STATE_SPEED_MAP[state];
    this.sprite.gotoAndPlay(0);
  }

  setPosition(x: number, y: number): void {
    this.container.position.set(x, y);
  }

  setAccessory(label: string | null): void {
    this.accessory.text = label === "wizard-hat" ? "▲" : label === "crown" ? "♛" : "";
    this.accessory.x = -8;
  }

  setFacing(direction: 1 | -1): void {
    this.container.scale.x = direction * Math.max(Math.abs(this.container.scale.x), 1);
  }
}
