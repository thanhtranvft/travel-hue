import { clampCameraZoom, TouchControls } from "./TouchControls.js";
import { drivingKey } from "./keyboardInput.js";
import { CombatInput } from "./combatInput.js";
export class InputController {
  constructor(canvas) {
    this.keys = new Set();
    this.combat = new CombatInput();
    this.combatSurface = canvas;
    const combatAvailable = () => !document.querySelector(
      '#capture-modal:not([hidden]), #skill-panel-modal:not([hidden]), #stats-panel-modal:not([hidden]), #inventory-shop-modal:not([hidden]), #boss-directory-modal:not([hidden]), #game-settings-modal:not([hidden]), #session-entry:not([hidden])'
    );
    document.querySelector("#app").addEventListener("pointerdown", (event) => {
      if (event.target !== this.combatSurface || !combatAvailable()) return;
      this.combat.request(event, "canvas");
    });
    this.drag = { active: false, x: 0, y: 0, yaw: 0, pitch: 0.38, zoom: 1 };
    addEventListener("keydown", (e) => {
      if (e.target.closest?.('input,select,textarea,[contenteditable="true"]'))
        return;
      if (combatAvailable()) this.combat.request(e, "keyboard");
      const key = drivingKey(e);
      if (!key) return;
      e.preventDefault();
      this.keys.add(key);
    });
    addEventListener("keyup", (e) => {
      const key = drivingKey(e);
      if (key) this.keys.delete(key);
    });
    this.touch = new TouchControls(this.drag);
    addEventListener("blur", () => this.reset());
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this.reset();
    });
    document.querySelector("#app").addEventListener("selectstart", (event) => {
      if (!event.target.closest?.("input,textarea")) event.preventDefault();
    });
    document.querySelector("#app").addEventListener("contextmenu", (event) => {
      if (!event.target.closest?.("input,textarea")) event.preventDefault();
    });
  }
  reset() {
    this.keys.clear();
    this.combat.reset();
    this.touch.reset();
  }
  rebindGameCanvas(canvas) {
    this.reset();
    this.combatSurface = canvas;
    this.touch.rebindGameCanvas(canvas);
  }
  get hasKeyboardInput() {
    return (
      this.keys.has("w") ||
      this.keys.has("arrowup") ||
      this.keys.has("s") ||
      this.keys.has("arrowdown") ||
      this.keys.has("a") ||
      this.keys.has("arrowleft") ||
      this.keys.has("d") ||
      this.keys.has("arrowright")
    );
  }
  get touchVector() {
    return {
      active: this.touch.power > 0 && !this.hasKeyboardInput,
      power: this.touch.power,
      angle: this.touch.angle,
    };
  }
  get throttle() {
    const keyboard =
      (this.keys.has("w") || this.keys.has("arrowup") ? 1 : 0) -
      (this.keys.has("s") || this.keys.has("arrowdown") ? 1 : 0);
    return keyboard || this.touch.throttle;
  }
  get steer() {
    const keyboard =
      (this.keys.has("a") || this.keys.has("arrowleft") ? 1 : 0) -
      (this.keys.has("d") || this.keys.has("arrowright") ? 1 : 0);
    return keyboard || this.touch.steer;
  }
  get brake() {
    return this.keys.has(" ") || this.touch.braking;
  }
  get zoom() {
    return clampCameraZoom(this.drag?.zoom ?? 1);
  }
  setZoom(value) {
    this.drag.zoom = clampCameraZoom(value);
    return this.drag.zoom;
  }
  get sprint() {
    return this.keys.has("shift") || this.touch.power > 0.85;
  }
}

