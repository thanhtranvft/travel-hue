import * as THREE from "three";
import { bindMultiTouchAction } from "../input/TouchControls.js";

export const BINOCULARS_RENTAL_DURATION_SEC = 60;
export const BINOCULARS_ZOOM_MIN = 2.0;
export const BINOCULARS_ZOOM_MAX = 6.0;
export const BINOCULARS_DEFAULT_ZOOM = 2.5;
export const BINOCULARS_DEFAULT_FOV = 57;

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function pointToSegmentDistSq2D(px, pz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-6) {
    return (px - ax) * (px - ax) + (pz - az) * (pz - az);
  }
  const t = clamp(((px - ax) * vx + (pz - az) * vz) / lenSq, 0, 1);
  const cx = ax + vx * t;
  const cz = az + vz * t;
  return (px - cx) * (px - cx) + (pz - cz) * (pz - cz);
}

function formatTimer(seconds) {
  const s = Math.max(0, Math.ceil(Number(seconds) || 0));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

export class BinocularsController {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.previousPose = null;
    this.previousCameraFov = BINOCULARS_DEFAULT_FOV;
    this.declinedUntil = -Infinity;
    this.panYaw = 0;
    this.pitch = 0.01;
    this.opticalZoom = BINOCULARS_DEFAULT_ZOOM;
    this.timeLeft = 0;
    this.turnSpottedCount = 0;
    this.totalSpottedCount = 0;
    this.lockProgress = 0;
    this.lockSpotId = null;
    this.bannerText = "";
    this.bannerUntil = -Infinity;

    this._dragPointerId = null;
    this._dragLastX = 0;
    this._dragLastY = 0;
    this._boundSurface = null;
    this._rayDir = new THREE.Vector3();
    this._toSpot = new THREE.Vector3();
    this._lookTarget = new THREE.Vector3();
    this.ui = null;

    this._onPointerDown = (e) => {
      if (!this.active) return;
      if (
        this._dragPointerId !== null ||
        (e.pointerType === "mouse" && e.button !== 0) ||
        !Number.isFinite(e.clientX) ||
        !Number.isFinite(e.clientY)
      ) {
        return;
      }
      e.preventDefault();
      this._dragPointerId = e.pointerId ?? 0;
      this._dragLastX = e.clientX;
      this._dragLastY = e.clientY;
      try {
        this._boundSurface?.setPointerCapture?.(e.pointerId);
      } catch {}
    };

    this._onPointerMove = (e) => {
      if (!this.active || (e.pointerId ?? 0) !== this._dragPointerId) return;
      if (!Number.isFinite(e.clientX) || !Number.isFinite(e.clientY)) return;
      e.preventDefault();
      const dx = e.clientX - this._dragLastX;
      const dy = e.clientY - this._dragLastY;
      this._dragLastX = e.clientX;
      this._dragLastY = e.clientY;
      const sens = 0.0034 / Math.max(1, this.opticalZoom * 0.62);
      // Dragging right pans view right (East); dragging up tilts view up:
      this.panBy(-dx * sens, -dy * sens * 0.72);
    };

    this._onPointerUp = (e) => {
      if ((e.pointerId ?? 0) === this._dragPointerId) {
        this._dragPointerId = null;
      }
    };

    this._onWheel = (e) => {
      if (!this.active) return;
      e.preventDefault();
      const step = e.deltaY < 0 ? 0.55 : -0.55;
      this.setOpticalZoom(this.opticalZoom + step);
    };

    if (
      typeof document !== "undefined" &&
      typeof document.querySelector === "function"
    ) {
      this.mountUi();
    }
  }

  mountUi() {
    const host = document.querySelector(".hud") || document.body;
    if (!host) return;

    const promptEl = document.createElement("aside");
    promptEl.id = "binoculars-prompt";
    promptEl.hidden = true;
    promptEl.innerHTML = `
      <div class="binoculars-prompt-head">
        <span class="binoculars-prompt-icon" aria-hidden="true">🔭</span>
        <div>
          <strong>NPC Cho thuê ống nhòm · Ven sông Hương</strong>
          <p>Thuê ống nhòm 1 phút ngắm bờ Bắc Bến Me, tìm cặp đôi hôn nhau để nhận +100 EXP.</p>
        </div>
      </div>
      <div class="binoculars-actions">
        <button type="button" class="bino-btn bino-btn-primary" data-bino-action="rent">Thuê ống nhòm [G]</button>
        <button type="button" class="bino-btn bino-btn-ghost" data-bino-action="dismiss">Để sau</button>
      </div>
    `;

    const overlayEl = document.createElement("section");
    overlayEl.id = "binoculars-overlay";
    overlayEl.hidden = true;
    overlayEl.setAttribute("aria-live", "polite");
    overlayEl.innerHTML = `
      <div class="binoculars-vignette" aria-hidden="true"></div>
      <div class="binoculars-reticle" data-bino-reticle>
        <svg viewBox="0 0 80 80" aria-hidden="true">
          <circle class="binoculars-reticle-track" cx="40" cy="40" r="36"></circle>
          <circle class="binoculars-reticle-progress" data-bino-progress cx="40" cy="40" r="36"></circle>
        </svg>
        <span class="binoculars-crosshair-h"></span>
        <span class="binoculars-crosshair-v"></span>
        <span class="binoculars-crosshair-dot"></span>
        <span class="binoculars-lock-caption" data-bino-lock-caption hidden>💕 Đang lấy nét...</span>
      </div>
      <header class="binoculars-topbar">
        <div class="binoculars-meta">
          <span class="binoculars-zone" data-bino-zone>Bến Me · Trung tâm</span>
          <span class="binoculars-timer" data-bino-timer>⏱ 01:00</span>
          <span class="binoculars-count" data-bino-count>💕 Đã thấy: 0</span>
        </div>
        <div class="binoculars-top-actions">
          <button type="button" class="bino-btn bino-btn-primary binoculars-renew-btn" data-bino-action="renew" hidden>Thuê tiếp 1 phút</button>
          <button type="button" class="bino-btn bino-btn-ghost" data-bino-action="exit">Trả ống nhòm [Esc]</button>
        </div>
      </header>
      <div class="binoculars-banner" data-bino-banner hidden></div>
      <footer class="binoculars-bottom-bar">
        <span class="binoculars-hint">Rê màn hình / phím mũi tên để lia dọc Bến Me · Cuộn hoặc bấm nút để phóng to</span>
        <div class="binoculars-zoom-controls">
          <button type="button" class="bino-btn bino-btn-zoom" data-bino-zoom-step="-0.5" aria-label="Thu nhỏ">−</button>
          <button type="button" class="bino-btn bino-btn-zoom" data-bino-zoom-preset="2">2×</button>
          <button type="button" class="bino-btn bino-btn-zoom" data-bino-zoom-preset="4">4×</button>
          <button type="button" class="bino-btn bino-btn-zoom" data-bino-zoom-preset="6">6×</button>
          <span class="binoculars-zoom-label" data-bino-zoom-label>2.5×</span>
          <button type="button" class="bino-btn bino-btn-zoom" data-bino-zoom-step="0.5" aria-label="Phóng to">+</button>
        </div>
      </footer>
    `;

    host.append(promptEl, overlayEl);

    bindMultiTouchAction(
      promptEl.querySelector('[data-bino-action="rent"]'),
      () => this.enter(),
    );
    bindMultiTouchAction(
      promptEl.querySelector('[data-bino-action="dismiss"]'),
      () => this.dismissPrompt(),
    );
    bindMultiTouchAction(
      overlayEl.querySelector('[data-bino-action="exit"]'),
      () => this.exit(),
    );
    bindMultiTouchAction(
      overlayEl.querySelector('[data-bino-action="renew"]'),
      () => this.renewRental(),
    );

    overlayEl.querySelectorAll("[data-bino-zoom-step]").forEach((btn) => {
      bindMultiTouchAction(btn, () => {
        const step = Number(btn.getAttribute("data-bino-zoom-step")) || 0;
        this.setOpticalZoom(this.opticalZoom + step);
      });
    });
    overlayEl.querySelectorAll("[data-bino-zoom-preset]").forEach((btn) => {
      bindMultiTouchAction(btn, () => {
        const val = Number(btn.getAttribute("data-bino-zoom-preset")) || BINOCULARS_DEFAULT_ZOOM;
        this.setOpticalZoom(val);
      });
    });

    this.ui = {
      promptEl,
      overlayEl,
      reticleEl: overlayEl.querySelector("[data-bino-reticle]"),
      progressCircle: overlayEl.querySelector("[data-bino-progress]"),
      lockCaption: overlayEl.querySelector("[data-bino-lock-caption]"),
      zoneEl: overlayEl.querySelector("[data-bino-zone]"),
      timerEl: overlayEl.querySelector("[data-bino-timer]"),
      countEl: overlayEl.querySelector("[data-bino-count]"),
      renewBtn: overlayEl.querySelector('[data-bino-action="renew"]'),
      bannerEl: overlayEl.querySelector("[data-bino-banner]"),
      zoomLabelEl: overlayEl.querySelector("[data-bino-zoom-label]"),
      presetButtons: Array.from(overlayEl.querySelectorAll("[data-bino-zoom-preset]")),
    };
  }

  getVista() {
    return this.game?.world?.benMeVista || null;
  }

  isActive() {
    return Boolean(this.active);
  }

  hasOtherActivityActive() {
    const g = this.game;
    return Boolean(
      g?.riverActivities?.isActive?.() ||
        g?.cafeLounge?.isActive?.() ||
        g?.snackStalls?.isActive?.() ||
        g?.youthRides?.isActive?.(),
    );
  }

  isNearNpc(maxDist = 5.6) {
    if (this.active || this.hasOtherActivityActive()) return false;
    const vista = this.getVista();
    const stand = vista?.standWorld;
    const p = this.game?.bike?.position;
    if (!stand || !p) return false;
    const d = Math.hypot(stand.x - p.x, stand.z - p.z);
    const dy = Math.abs((stand.y ?? 0.14) - (p.y ?? 0.14));
    return d <= maxDist && dy <= 2.4;
  }

  dismissPrompt() {
    this.declinedUntil = (this.game?.elapsed || 0) + 5;
    this.refreshUi();
  }

  handleKeyG() {
    if (this.hasOtherActivityActive()) return false;
    if (this.active) {
      return this.exit();
    }
    if (this.isNearNpc()) {
      return this.enter();
    }
    return false;
  }

  handleEscape() {
    if (!this.active) return false;
    return this.exit();
  }

  panBy(dYaw = 0, dPitch = 0) {
    const vista = this.getVista();
    const panLimit = vista?.panLimit ?? 0.64;
    const pitchMin = vista?.pitchMin ?? -0.1;
    const pitchMax = vista?.pitchMax ?? 0.16;
    if (Number.isFinite(dYaw)) {
      this.panYaw = clamp(this.panYaw + dYaw, -panLimit, panLimit);
    }
    if (Number.isFinite(dPitch)) {
      this.pitch = clamp(this.pitch + dPitch, pitchMin, pitchMax);
    }
  }

  setOpticalZoom(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return this.opticalZoom;
    this.opticalZoom = clamp(Math.round(num * 10) / 10, BINOCULARS_ZOOM_MIN, BINOCULARS_ZOOM_MAX);
    this.refreshUi();
    return this.opticalZoom;
  }

  _bindSurfaceEvents() {
    if (typeof document === "undefined") return;
    const surface =
      this.game?.renderer?.domElement || document.querySelector("#game");
    if (!surface || surface === this._boundSurface) return;
    this._unbindSurfaceEvents();
    surface.addEventListener("pointerdown", this._onPointerDown);
    surface.addEventListener("pointermove", this._onPointerMove);
    surface.addEventListener("pointerup", this._onPointerUp);
    surface.addEventListener("pointercancel", this._onPointerUp);
    surface.addEventListener("wheel", this._onWheel, { passive: false });
    this._boundSurface = surface;
  }

  _unbindSurfaceEvents() {
    const surface = this._boundSurface;
    if (!surface) return;
    surface.removeEventListener("pointerdown", this._onPointerDown);
    surface.removeEventListener("pointermove", this._onPointerMove);
    surface.removeEventListener("pointerup", this._onPointerUp);
    surface.removeEventListener("pointercancel", this._onPointerUp);
    surface.removeEventListener("wheel", this._onWheel);
    this._boundSurface = null;
    this._dragPointerId = null;
  }

  enter() {
    if (this.active || this.hasOtherActivityActive()) return false;
    const vista = this.getVista();
    if (!vista?.viewOrigin) return false;

    const bike = this.game.bike;
    if (!bike) return false;

    this.previousPose = {
      x: bike.position.x,
      y: bike.position.y,
      z: bike.position.z,
      heading: bike.motion?.heading || 0,
    };
    this.previousCameraFov = Number.isFinite(this.game.camera?.fov)
      ? this.game.camera.fov
      : BINOCULARS_DEFAULT_FOV;

    this.active = true;
    this.declinedUntil = -Infinity;
    this.panYaw = 0;
    this.pitch = 0.01;
    this.opticalZoom = BINOCULARS_DEFAULT_ZOOM;
    this.timeLeft = BINOCULARS_RENTAL_DURATION_SEC;
    this.turnSpottedCount = 0;
    this.lockProgress = 0;
    this.lockSpotId = null;
    this.bannerText = "🔭 Nhìn dọc bờ Bắc Bến Me · Tìm cặp đôi hôn nhau có trái tim (+100 EXP)!";
    this.bannerUntil = (this.game.elapsed || 0) + 4.2;

    this.game.auto = false;
    if (bike.motion) {
      bike.motion.speed = 0;
      bike.motion.lean = 0;
    }
    bike.visible = false;

    // Position logical player right at the kiosk observation stand facing the river
    const stand = vista.standWorld || vista.viewOrigin;
    bike.position.set(stand.x, stand.y ?? 0.14, stand.z);
    if (bike.motion) {
      bike.motion.heading = vista.panCenterYaw ?? 0;
    }

    if (this.game.input) {
      this.game.input.reset?.();
    }

    vista.startRentalTurn?.(BINOCULARS_RENTAL_DURATION_SEC);
    this._bindSurfaceEvents();

    if (typeof document !== "undefined") {
      document.body.dataset.binoculars = "active";
    }
    void this.game.audio?.tryUnlock?.();
    this.game.syncMode?.();
    this.game.updateHud?.();
    this.refreshUi();
    return true;
  }

  renewRental() {
    if (!this.active) return false;
    const vista = this.getVista();
    this.timeLeft = BINOCULARS_RENTAL_DURATION_SEC;
    this.turnSpottedCount = 0;
    this.lockProgress = 0;
    this.lockSpotId = null;
    this.bannerText = "🔭 Đã gia hạn thêm 1 phút ngắm Bến Me!";
    this.bannerUntil = (this.game.elapsed || 0) + 3.2;
    vista?.startRentalTurn?.(BINOCULARS_RENTAL_DURATION_SEC);
    this.refreshUi();
    return true;
  }

  resolveSafeExitPose() {
    const vista = this.getVista();
    const world = this.game?.world;
    const exitWorld = vista?.exitWorld;
    const canWalk = (x, z, y) => {
      if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
      if (!world?.canRide) return true;
      return world.canRide(x, z, y) !== false;
    };

    if (
      this.previousPose &&
      canWalk(this.previousPose.x, this.previousPose.z, this.previousPose.y)
    ) {
      return {
        x: this.previousPose.x,
        y:
          world?.groundAt?.(
            this.previousPose.x,
            this.previousPose.z,
            this.previousPose.y,
          ) ?? this.previousPose.y,
        z: this.previousPose.z,
        heading: this.previousPose.heading ?? exitWorld?.heading ?? 0,
      };
    }

    if (exitWorld && canWalk(exitWorld.x, exitWorld.z, exitWorld.y)) {
      return {
        x: exitWorld.x,
        y: world?.groundAt?.(exitWorld.x, exitWorld.z, exitWorld.y) ?? exitWorld.y,
        z: exitWorld.z,
        heading: exitWorld.heading ?? 0,
      };
    }

    return {
      x: exitWorld?.x ?? this.previousPose?.x ?? 0,
      y: exitWorld?.y ?? this.previousPose?.y ?? 0.14,
      z: exitWorld?.z ?? this.previousPose?.z ?? 0,
      heading: this.previousPose?.heading ?? 0,
    };
  }

  exit({ silent = false } = {}) {
    if (!this.active) return false;
    this.active = false;
    this._unbindSurfaceEvents();

    const bike = this.game?.bike;
    if (bike) {
      bike.visible = true;
      const safePose = this.resolveSafeExitPose();
      bike.position.set(safePose.x, safePose.y, safePose.z);
      bike.rotation.order = "YXZ";
      bike.rotation.set(0, safePose.heading, 0);
      if (bike.motion) {
        bike.motion.heading = safePose.heading;
        bike.motion.speed = 0;
        bike.motion.lean = 0;
      }
      this.game.cameraYaw = safePose.heading;
    }

    if (this.game?.camera) {
      this.game.camera.fov = this.previousCameraFov || BINOCULARS_DEFAULT_FOV;
      this.game.camera.updateProjectionMatrix?.();
    }

    if (this.game?.input) {
      this.game.input.reset?.();
      this.game.input.drag.yaw = 0;
      this.game.input.recenterRequested = true;
    }

    if (typeof document !== "undefined") {
      delete document.body.dataset.binoculars;
    }

    if (!silent) {
      this.declinedUntil = (this.game?.elapsed || 0) + 3.0;
      this.game?.syncMode?.();
      this.game?.updateHud?.();
    }
    this.lockProgress = 0;
    this.lockSpotId = null;
    this.refreshUi();
    return true;
  }

  reset() {
    if (this.active) {
      this.exit({ silent: true });
    }
    this._unbindSurfaceEvents();
    this.previousPose = null;
    this.declinedUntil = -Infinity;
    this.timeLeft = 0;
    this.turnSpottedCount = 0;
    this.lockProgress = 0;
    this.lockSpotId = null;
    this.bannerText = "";
    this.bannerUntil = -Infinity;
    if (this.game?.bike) {
      this.game.bike.visible = true;
    }
    if (typeof document !== "undefined") {
      delete document.body.dataset.binoculars;
    }
    this.refreshUi();
  }

  stepPhysics(dt) {
    if (!this.active) return false;
    const bike = this.game?.bike;
    if (bike?.motion) {
      bike.motion.speed = 0;
      bike.motion.lean = 0;
    }
    bike?.update?.(dt, 0, 0, true, { poseOnly: true });
    return true;
  }

  computeViewRay(out = this._rayDir) {
    const vista = this.getVista();
    const worldYaw = (vista?.panCenterYaw ?? 0) + this.panYaw;
    const cosPitch = Math.cos(this.pitch);
    out.set(
      Math.sin(worldYaw) * cosPitch,
      Math.sin(this.pitch),
      Math.cos(worldYaw) * cosPitch,
    );
    return out.normalize();
  }

  _hasTreeTrunkClearance(spot, vista) {
    if (!vista?.viewOrigin || !Array.isArray(vista.occluders)) return true;
    const ax = vista.viewOrigin.x;
    const az = vista.viewOrigin.z;
    const bx = spot.wx;
    const bz = spot.wz;
    for (let i = 0; i < vista.occluders.length; i++) {
      const occ = vista.occluders[i];
      if (occ.kind !== "tree") continue;
      const distSq = pointToSegmentDistSq2D(occ.x, occ.z, ax, az, bx, bz);
      if (distSq < occ.radius * occ.radius * 0.72) {
        return false;
      }
    }
    return true;
  }

  _evaluateTargetLock(dt) {
    const vista = this.getVista();
    if (!vista || this.timeLeft <= 0) {
      this.lockSpotId = null;
      this.lockProgress = 0;
      return;
    }

    const origin = vista.viewOrigin;
    const activeSpots = vista.getActiveKissSpots?.() || [];
    const ray = this.computeViewRay();
    const maxAngleRad = clamp(0.052 / Math.sqrt(this.opticalZoom * 0.45), 0.024, 0.056);

    let bestSpot = null;
    let bestAngle = maxAngleRad;

    for (let i = 0; i < activeSpots.length; i++) {
      const spot = activeSpots[i];
      if (!spot?.isKissing || !spot.focusWorld) continue;
      this._toSpot
        .set(
          spot.focusWorld.x - origin.x,
          spot.focusWorld.y - origin.y,
          spot.focusWorld.z - origin.z,
        )
        .normalize();
      const dot = clamp(ray.dot(this._toSpot), -1, 1);
      const ang = Math.acos(dot);
      if (ang < bestAngle && this._hasTreeTrunkClearance(spot, vista)) {
        bestAngle = ang;
        bestSpot = spot;
      }
    }

    if (bestSpot) {
      if (this.lockSpotId !== bestSpot.id) {
        this.lockSpotId = bestSpot.id;
        this.lockProgress = 0;
      }
      // Faster lock-on when player zooms in with higher optical magnification
      const lockTimeSec = clamp(0.72 - (this.opticalZoom - 2) * 0.09, 0.34, 0.68);
      this.lockProgress = Math.min(1, this.lockProgress + Math.max(0.01, dt) / lockTimeSec);
      if (this.lockProgress >= 1) {
        const claimed = vista.claimKissSpot?.(bestSpot.id);
        this.lockSpotId = null;
        this.lockProgress = 0;
        if (claimed) {
          this.turnSpottedCount += 1;
          this.totalSpottedCount += 1;
          this.bannerText = `💕 Đã tìm thấy cặp đôi hôn nhau tại ${bestSpot.coverLabel || "Bến Me"}! +100 EXP`;
          this.bannerUntil = (this.game.elapsed || 0) + 4.0;
          this.game.onBinocularsSpotReward?.(bestSpot.id, bestSpot.coverType);
        }
      }
    } else {
      this.lockSpotId = null;
      this.lockProgress = Math.max(0, this.lockProgress - Math.max(0.01, dt) * 2.4);
    }
  }

  getSectorLabel() {
    if (this.panYaw > 0.34) return "Bến Me · Đoạn Tây";
    if (this.panYaw > 0.08) return "Bến Me · Bãi cỏ & Lùm cây";
    if (this.panYaw > -0.18) return "Bến Me · Bờ Bắc Sông Hương";
    if (this.panYaw > -0.44) return "Bến Me · Nghênh Lương Đình · Kỳ Đài";
    return "Bến Me · Đoạn Đông";
  }

  update(dt = 0.016, _elapsed = this.game?.elapsed || 0) {
    if (this.active) {
      const safeDt = Math.min(0.1, Math.max(0, Number(dt) || 0));
      const keys = this.game?.input?.keys;
      if (keys) {
        const yawInput =
          (keys.has("d") || keys.has("arrowright") ? 1 : 0) -
          (keys.has("a") || keys.has("arrowleft") ? 1 : 0);
        const pitchInput =
          (keys.has("w") || keys.has("arrowup") ? 1 : 0) -
          (keys.has("s") || keys.has("arrowdown") ? 1 : 0);
        const keySpeed = (0.55 / Math.max(1, this.opticalZoom * 0.52)) * safeDt;
        if (yawInput !== 0 || pitchInput !== 0) {
          this.panBy(-yawInput * keySpeed, pitchInput * keySpeed * 0.55);
        }
      }

      if (this.timeLeft > 0) {
        this.timeLeft = Math.max(0, this.timeLeft - safeDt);
        // Ensure at least one active kissing opportunity stays alive inside the 1-minute window
        const vista = this.getVista();
        if (this.turnSpottedCount === 0 && vista?.ensureActiveKissOpportunity) {
          vista.ensureActiveKissOpportunity(undefined, Math.min(8, this.timeLeft));
        }
        this._evaluateTargetLock(safeDt);
      } else {
        this.lockSpotId = null;
        this.lockProgress = 0;
      }
    }
    this.refreshUi();
  }

  updateCamera(dt = 0.016) {
    if (!this.active) return false;
    const vista = this.getVista();
    const cam = this.game?.camera;
    if (!vista?.viewOrigin || !cam) return false;

    const origin = vista.viewOrigin;
    cam.position.set(origin.x, origin.y, origin.z);
    const ray = this.computeViewRay();
    this._lookTarget.set(
      origin.x + ray.x * 120,
      origin.y + ray.y * 120,
      origin.z + ray.z * 120,
    );
    const targetFov = BINOCULARS_DEFAULT_FOV / this.opticalZoom;
    if (Math.abs((cam.fov || BINOCULARS_DEFAULT_FOV) - targetFov) > 0.03) {
      const alpha = 1 - Math.exp(-12 * Math.max(0.001, dt));
      cam.fov = (cam.fov || BINOCULARS_DEFAULT_FOV) + (targetFov - (cam.fov || BINOCULARS_DEFAULT_FOV)) * alpha;
      cam.updateProjectionMatrix?.();
    }
    cam.lookAt(this._lookTarget);
    return true;
  }

  refreshUi() {
    if (!this.ui) return;
    const {
      promptEl,
      overlayEl,
      reticleEl,
      progressCircle,
      lockCaption,
      zoneEl,
      timerEl,
      countEl,
      renewBtn,
      bannerEl,
      zoomLabelEl,
      presetButtons,
    } = this.ui;

    const now = this.game?.elapsed || 0;

    if (this.active) {
      promptEl.hidden = true;
      overlayEl.hidden = false;
      zoneEl.textContent = this.getSectorLabel();
      const ended = this.timeLeft <= 0;
      timerEl.textContent = ended ? "⏱ Hết lượt 1 phút" : `⏱ ${formatTimer(this.timeLeft)}`;
      timerEl.classList.toggle("is-ended", ended);
      renewBtn.hidden = !ended;
      countEl.textContent = `💕 Đã thấy: ${this.turnSpottedCount}`;
      zoomLabelEl.textContent = `${this.opticalZoom.toFixed(1)}×`;
      presetButtons.forEach((btn) => {
        const p = Number(btn.getAttribute("data-bino-zoom-preset"));
        btn.classList.toggle("active", Math.abs(p - this.opticalZoom) < 0.25);
      });

      const isLocking = Boolean(this.lockSpotId && this.lockProgress > 0.02);
      reticleEl.classList.toggle("is-locking", isLocking);
      lockCaption.hidden = !isLocking;
      if (progressCircle) {
        const circumference = 226.19;
        progressCircle.style.strokeDashoffset = String(
          circumference * (1 - clamp(this.lockProgress, 0, 1)),
        );
      }

      if (this.bannerText && now <= this.bannerUntil) {
        bannerEl.textContent = this.bannerText;
        bannerEl.hidden = false;
      } else {
        bannerEl.hidden = true;
      }
      return;
    }

    overlayEl.hidden = true;
    const showPrompt = this.isNearNpc() && now >= this.declinedUntil;
    promptEl.hidden = !showPrompt;
  }
}
