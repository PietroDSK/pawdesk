import { isElectronRuntime } from "../platform/pawdeskApi";

export class RuntimeBadge {
  constructor(private readonly root: HTMLElement) {}

  mount(): void {
    const badge = document.createElement("div");
    badge.className = "runtime-badge";
    badge.textContent = isElectronRuntime() ? "Electron runtime" : "Browser preview";
    this.root.append(badge);
  }
}
