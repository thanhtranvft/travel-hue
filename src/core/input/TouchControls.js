import { stickInput, stickVector } from "./touchMath.js";

export function bindMultiTouchAction(button, handler, now = () => Date.now()) {
  if (!button || typeof handler !== "function") return;
  let activePointerId = null;
  let lastDownAt = -Infinity;
  let lastUpAt = -Infinity;
  let pressTimer = null;

  const setPressed = (pressed) => {
    button.classList?.toggle?.("is-pressed", pressed);
    if (pressTimer) {
      clearTimeout(pressTimer);
      pressTimer = null;
    }
    if (pressed) {
      pressTimer = setTimeout(() => {
        button.classList?.remove?.("is-pressed");
        pressTimer = null;
      }, 220);
    }
  };

  button.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (button.disabled || button.getAttribute?.("aria-disabled") === "true")
      return;
    e.preventDefault();
    e.stopPropagation();
    activePointerId = e.pointerId ?? 0;
    lastDownAt = now();
    setPressed(true);
    handler(e);
  });

  const clearPointer = (e) => {
    setPressed(false);
    if (activePointerId !== null && (e.pointerId ?? 0) === activePointerId) {
      activePointerId = null;
      lastUpAt = now();
    }
  };
  button.addEventListener("pointerup", clearPointer);
  button.addEventListener("pointercancel", clearPointer);
  button.addEventListener("pointerleave", () => setPressed(false));

  button.addEventListener("click", (e) => {
    e.stopPropagation();
    const t = now();
    if (activePointerId !== null || t - lastDownAt < 400 || t - lastUpAt < 120)
      return;
    handler(e);
  });
}

export const CAMERA_ZOOM_MIN = 0.52;
export const CAMERA_ZOOM_MAX = 2.55;

export function clampCameraZoom(value) {
  if (!Number.isFinite(value)) return 1;
  return Math.max(CAMERA_ZOOM_MIN, Math.min(CAMERA_ZOOM_MAX, value));
}

export function stepCameraZoom(currentZoom, deltaY, deltaMode = 0) {
  const base = clampCameraZoom(Number.isFinite(currentZoom) ? currentZoom : 1);
  if (!Number.isFinite(deltaY) || deltaY === 0) return base;
  const modeScale = deltaMode === 1 ? 16 : deltaMode === 2 ? 240 : 1;
  const normDelta = Math.max(-360, Math.min(360, deltaY * modeScale));
  return clampCameraZoom(base * Math.exp(normDelta * 0.0014));
}

export class TouchControls {
  constructor(drag) {
    this.drag = drag;
    if (this.drag && !Number.isFinite(this.drag.zoom)) {
      this.drag.zoom = 1;
    }
    this.throttle = 0;
    this.steer = 0;
    this.power = 0;
    this.angle = 0;
    this.dirX = 0;
    this.dirY = 0;
    this.braking = false;
    this.moveId = null;
    this.cameraId = null;
    this.brakeId = null;
    this.onCanvasTap = null;
    this._camDownX = 0;
    this._camDownY = 0;
    this._camDownAt = 0;
    this.stick = document.querySelector("#move-stick");
    this.thumb = document.querySelector("#stick-thumb");
    const brake = document.querySelector("#touch-brake");
    if (this.stick) {
      this.stick.addEventListener("pointerdown", (e) => {
        if (
          (this.moveId !== null && !e.isPrimary) ||
          (e.pointerType === "mouse" && e.button !== 0)
        )
          return;
        const bounds = this.stick.getBoundingClientRect();
        if (!(bounds.width > 0)) return;
        e.preventDefault();
        if (typeof window !== "undefined") window.focus?.();
        this.moveId = e.pointerId;
        try {
          this.stick.setPointerCapture(e.pointerId);
        } catch {}
        this.center = {
          x: bounds.left + bounds.width / 2,
          y: bounds.top + bounds.height / 2,
        };
        this.radius = bounds.width * 0.34;
        this.stick.classList.add("engaged");
        this.move(e);
      });
      this.stick.addEventListener("pointermove", (e) => {
        if (e.pointerId !== this.moveId) return;
        e.preventDefault();
        this.move(e);
      });
      for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
        this.stick.addEventListener(event, (e) => {
          if (e.pointerId === this.moveId) {
            this.moveId = null;
            this.throttle = this.steer = this.power = this.angle = this.dirX = this.dirY = 0;
            if (this.thumb?.style) this.thumb.style.transform = "translate(0px,0px)";
            this.stick.classList.remove("engaged");
          }
        });
    }
    this.bindCamera(document.querySelector("#game"));
    if (brake) {
      brake.addEventListener("pointerdown", (e) => {
        if (this.brakeId !== null) return;
        e.preventDefault();
        this.brakeId = e.pointerId;
        this.braking = true;
        try {
          brake.setPointerCapture(e.pointerId);
        } catch {}
        brake.classList.add("engaged");
      });
      for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
        brake.addEventListener(event, (e) => {
          if (e.pointerId === this.brakeId) {
            this.brakeId = null;
            this.braking = false;
            brake.classList.remove("engaged");
          }
        });
    }
    for (const surface of [
      this.stick,
      brake,
      document.querySelector("#game"),
    ])
      surface?.addEventListener("contextmenu", (e) => e.preventDefault());
  }
  move(event) {
    if (
      !(this.radius > 0) ||
      !Number.isFinite(event.clientX) ||
      !Number.isFinite(event.clientY)
    )
      return;
    const dx = event.clientX - this.center.x;
    const dy = event.clientY - this.center.y;
    const value = stickInput(dx, dy, this.radius);
    const vec = stickVector(dx, dy, this.radius);
    this.throttle = value.throttle;
    this.steer = value.steer;
    this.power = vec.power;
    this.angle = vec.angle;
    this.dirX = vec.dirX;
    this.dirY = vec.dirY;
    if (this.thumb?.style)
      this.thumb.style.transform = `translate(${vec.x}px,${vec.y}px)`;
  }
  bindCamera(surface) {
    if (!surface || surface.__hueCameraBound) return;
    surface.__hueCameraBound = true;
    if (
      typeof surface.getAttribute === "function" &&
      surface.getAttribute("tabindex") === null
    ) {
      surface.setAttribute("tabindex", "-1");
    } else if (typeof surface.tabIndex !== "number") {
      surface.tabIndex = -1;
    }
    surface.addEventListener(
      "wheel",
      (e) => {
        const modalOpen = document.querySelector(
          '#capture-modal:not([hidden]), #skill-panel-modal:not([hidden]), #stats-panel-modal:not([hidden]), #inventory-shop-modal:not([hidden]), #boss-directory-modal:not([hidden]), #game-settings-modal:not([hidden]), #session-entry:not([hidden]), .session-overlay:not([hidden])',
        );
        if (modalOpen) return;
        if (
          e.target?.closest?.(
            "#map-panel, .hud-panel, [role=\"dialog\"], .modal, input, select, textarea",
          )
        ) {
          return;
        }
        e.preventDefault();
        this.drag.zoom = stepCameraZoom(this.drag.zoom, e.deltaY, e.deltaMode);
      },
      { passive: false },
    );
    surface.addEventListener("pointerdown", (e) => {
      if (
        this.cameraId !== null ||
        (e.pointerType === "mouse" && e.button !== 0) ||
        !Number.isFinite(e.clientX) ||
        !Number.isFinite(e.clientY)
      )
        return;
      e.preventDefault();
      if (
        typeof surface.getAttribute === "function" &&
        surface.getAttribute("tabindex") === null
      ) {
        surface.setAttribute("tabindex", "-1");
      }
      surface.focus?.({ preventScroll: true });
      if (typeof window !== "undefined") window.focus?.();
      this.cameraId = e.pointerId;
      this._camDownX = e.clientX;
      this._camDownY = e.clientY;
      this._camDownAt = Date.now();
      this._camPointerType = e.pointerType || "mouse";
      try {
        surface.setPointerCapture(e.pointerId);
      } catch {}
      this.drag.active = true;
      this.drag.x = e.clientX;
      this.drag.y = e.clientY;
      surface.classList.add("engaged");
    });
    surface.addEventListener("pointermove", (e) => {
      if (
        e.pointerId !== this.cameraId ||
        !Number.isFinite(e.clientX) ||
        !Number.isFinite(e.clientY)
      )
        return;
      e.preventDefault();
      const nextYaw = this.drag.yaw - (e.clientX - this.drag.x) * 0.005;
      if (Number.isFinite(nextYaw))
        this.drag.yaw = Math.atan2(Math.sin(nextYaw), Math.cos(nextYaw));
      const nextPitch = this.drag.pitch + (e.clientY - this.drag.y) * 0.0035;
      if (Number.isFinite(nextPitch))
        this.drag.pitch = Math.max(0.12, Math.min(1.05, nextPitch));
      this.drag.x = e.clientX;
      this.drag.y = e.clientY;
    });
    for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
      surface.addEventListener(event, (e) => {
        if (e.pointerId === this.cameraId) {
          const isTap =
            event === "pointerup" &&
            this._camPointerType === "mouse" &&
            e.button === 0 &&
            Math.hypot(e.clientX - this._camDownX, e.clientY - this._camDownY) < 7 &&
            Date.now() - this._camDownAt < 280;
          this.cameraId = null;
          this.drag.active = false;
          surface.classList.remove("engaged");
          if (isTap && typeof this.onCanvasTap === "function") {
            this.onCanvasTap(e);
          }
        }
      });
  }
  rebindGameCanvas(canvas) {
    this.reset();
    this.bindCamera(canvas);
    canvas?.addEventListener("contextmenu", (e) => e.preventDefault());
  }
  reset() {
    this.moveId = this.cameraId = this.brakeId = null;
    this.throttle = this.steer = this.power = this.angle = this.dirX = this.dirY = 0;
    this.braking = false;
    this.drag.active = false;
    if (this.thumb?.style) this.thumb.style.transform = "translate(0px,0px)";
    document
      .querySelectorAll(".touch-controls .engaged, #game.engaged")
      .forEach((e) => e.classList.remove("engaged"));
  }
}
