import * as THREE from "three";
import { bindMultiTouchAction } from "../input/TouchControls.js";

export class YouthRidesController {
  constructor(game) {
    this.game = game;
    this.activeRide = null;
    this.previousPose = null;
    this.declinedRideId = null;
    this.declinedUntil = -Infinity;
    this.cheerPulse = 0;
    this.hiddenNpc = null;
    this.ui = null;
    this._pos = new THREE.Vector3();
    this._quat = new THREE.Quaternion();
    this._fwd = new THREE.Vector3();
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
    promptEl.id = "youth-ride-prompt";
    promptEl.hidden = true;
    promptEl.innerHTML = `
      <div class="youth-ride-prompt-head">
        <span class="youth-ride-icon" data-ride-icon aria-hidden="true">🎠</span>
        <div>
          <strong data-ride-title>Trò chơi Thiếu nhi</strong>
          <p data-ride-desc>Lên tham gia trò chơi bên trong Trung tâm Thanh Thiếu Nhi Huế.</p>
        </div>
      </div>
      <div class="youth-ride-actions">
        <button type="button" class="youth-ride-btn youth-ride-btn-primary" data-ride-action="board">Lên chơi [G]</button>
        <button type="button" class="youth-ride-btn youth-ride-btn-ghost" data-ride-action="dismiss">Để sau</button>
      </div>
    `;

    const activePanel = document.createElement("section");
    activePanel.id = "youth-ride-panel";
    activePanel.hidden = true;
    activePanel.setAttribute("aria-live", "polite");
    activePanel.innerHTML = `
      <div class="youth-ride-panel-head">
        <span class="youth-ride-icon" data-active-icon aria-hidden="true">🎠</span>
        <div>
          <span class="youth-ride-kicker">Trung tâm Thanh Thiếu Nhi Huế</span>
          <strong data-active-title>Trò chơi Thiếu nhi</strong>
        </div>
      </div>
      <p class="youth-ride-panel-sub" data-active-desc>Nhún vui hoặc reo hò cùng trò chơi.</p>
      <div class="youth-ride-actions">
        <button type="button" class="youth-ride-btn youth-ride-btn-primary" data-ride-action="cheer">Vui chơi / Nhún mạnh [Space]</button>
        <button type="button" class="youth-ride-btn youth-ride-btn-ghost" data-ride-action="exit">Xuống trò chơi [Esc]</button>
      </div>
    `;

    host.append(promptEl, activePanel);

    const boardBtn = promptEl.querySelector('[data-ride-action="board"]');
    const dismissBtn = promptEl.querySelector('[data-ride-action="dismiss"]');
    const cheerBtn = activePanel.querySelector('[data-ride-action="cheer"]');
    const exitBtn = activePanel.querySelector('[data-ride-action="exit"]');

    bindMultiTouchAction(boardBtn, () => this.enterRide());
    bindMultiTouchAction(dismissBtn, () => this.dismissPrompt());
    bindMultiTouchAction(cheerBtn, () => this.triggerCheer());
    bindMultiTouchAction(exitBtn, () => this.exitRide());

    this.ui = {
      promptEl,
      activePanel,
      promptIcon: promptEl.querySelector("[data-ride-icon]"),
      promptTitle: promptEl.querySelector("[data-ride-title]"),
      promptDesc: promptEl.querySelector("[data-ride-desc]"),
      boardBtn,
      activeIcon: activePanel.querySelector("[data-active-icon]"),
      activeTitle: activePanel.querySelector("[data-active-title]"),
      activeDesc: activePanel.querySelector("[data-active-desc]"),
      cheerBtn,
    };
  }

  isActive() {
    return Boolean(this.activeRide);
  }

  reset() {
    if (this.activeRide) {
      this.exitRide({ silent: true });
    }
    this.declinedRideId = null;
    this.declinedUntil = -Infinity;
    this.previousPose = null;
    this.cheerPulse = 0;
    if (this.hiddenNpc) {
      this.hiddenNpc.visible = true;
      this.hiddenNpc = null;
    }
    if (typeof document !== "undefined") {
      delete document.body.dataset.youthRide;
    }
    this.refreshUi();
  }

  findNearbyRide() {
    if (
      this.activeRide ||
      this.game.riverActivities?.isActive?.() ||
      this.game.cafeLounge?.isActive?.() ||
      this.game.snackStalls?.isActive?.() ||
      this.game.binoculars?.isActive?.()
    ) {
      return null;
    }
    const rides = this.game.world?.youthPlayground?.interactiveRides;
    if (!Array.isArray(rides) || !rides.length) return null;
    const p = this.game.bike?.position;
    if (!p) return null;

    let best = null;
    let bestDist = Infinity;
    for (const ride of rides) {
      if (!ride?.seatAnchor) continue;
      const stand = ride.getStandWorld?.();
      let dStand = Infinity;
      let refY = p.y ?? 0.22;
      if (stand && Number.isFinite(stand.x) && Number.isFinite(stand.z)) {
        dStand = Math.hypot(stand.x - p.x, stand.z - p.z);
        if (Number.isFinite(stand.y)) refY = stand.y;
      }
      ride.seatAnchor.getWorldPosition(this._pos);
      const dSeat = Math.hypot(this._pos.x - p.x, this._pos.z - p.z);
      const d = Math.min(dStand, dSeat);
      const maxDist = Number.isFinite(ride.maxDist) ? ride.maxDist : 4.0;
      const dy = Math.abs(refY - (p.y ?? 0));
      if (d <= maxDist && dy <= 2.6 && d < bestDist) {
        bestDist = d;
        best = ride;
      }
    }
    return best;
  }

  dismissPrompt() {
    const ride = this.findNearbyRide();
    if (ride) {
      this.declinedRideId = ride.id;
      this.declinedUntil = (this.game.elapsed || 0) + 5;
    }
    this.refreshUi();
  }

  handleKeyG() {
    if (
      this.game.riverActivities?.isActive?.() ||
      this.game.cafeLounge?.isActive?.() ||
      this.game.snackStalls?.isActive?.() ||
      this.game.binoculars?.isActive?.()
    ) {
      return false;
    }
    if (this.activeRide) {
      return this.exitRide();
    }
    const ride = this.findNearbyRide();
    if (ride) {
      return this.enterRide(ride);
    }
    return false;
  }

  handleSpaceAction() {
    if (!this.activeRide) return false;
    return this.triggerCheer();
  }

  handleEscape() {
    if (!this.activeRide) return false;
    return this.exitRide();
  }

  triggerCheer() {
    if (!this.activeRide) return false;
    this.cheerPulse = 1.0;
    this.game.onYouthRideReward?.(this.activeRide.id);
    return true;
  }

  syncPlayerToRide(initial = false) {
    const ride = this.activeRide;
    const bike = this.game.bike;
    if (!ride?.seatAnchor || !bike) return;

    ride.seatAnchor.getWorldPosition(this._pos);
    ride.seatAnchor.getWorldQuaternion(this._quat).normalize();

    if (
      !Number.isFinite(this._pos.x) ||
      !Number.isFinite(this._pos.y) ||
      !Number.isFinite(this._pos.z)
    ) {
      return;
    }

    bike.position.copy(this._pos);
    bike.rotation.order = "YXZ";
    bike.quaternion.copy(this._quat);

    if (ride.lockCameraYaw) {
      if (initial) {
        const stand = ride.getStandWorld?.();
        let viewYaw = ride.getExitHeadingWorld?.() ?? bike.motion.heading ?? 0;
        if (stand) {
          const dx = this._pos.x - stand.x;
          const dz = this._pos.z - stand.z;
          if (Math.hypot(dx, dz) > 0.25) {
            viewYaw = Math.atan2(dx, dz);
          } else {
            this._fwd.set(0, 0, 1).applyQuaternion(this._quat);
            if (Math.hypot(this._fwd.x, this._fwd.z) > 1e-3) {
              viewYaw = Math.atan2(this._fwd.x, this._fwd.z);
            }
          }
        }
        bike.motion.heading = viewYaw;
        this.game.cameraYaw = viewYaw;
      }
    } else {
      this._fwd.set(0, 0, 1).applyQuaternion(this._quat);
      const horizLen = Math.hypot(this._fwd.x, this._fwd.z);
      if (horizLen > 1e-3) {
        const yaw = Math.atan2(this._fwd.x, this._fwd.z);
        bike.motion.heading = yaw;
        if (initial) {
          this.game.cameraYaw = yaw;
        }
      }
    }
  }

  enterRide(ride = null) {
    if (
      this.game.riverActivities?.isActive?.() ||
      this.game.cafeLounge?.isActive?.() ||
      this.game.snackStalls?.isActive?.() ||
      this.game.binoculars?.isActive?.()
    ) {
      return false;
    }
    const target = ride || this.findNearbyRide();
    if (!target?.seatAnchor) return false;

    const bike = this.game.bike;
    this.previousPose = {
      x: bike.position.x,
      y: bike.position.y,
      z: bike.position.z,
      heading: bike.motion.heading,
    };

    if (this.hiddenNpc) {
      this.hiddenNpc.visible = true;
      this.hiddenNpc = null;
    }
    if (target.npcToHide) {
      this.hiddenNpc = target.npcToHide;
      this.hiddenNpc.visible = false;
    }

    this.activeRide = target;
    this.declinedRideId = null;
    this.declinedUntil = -Infinity;
    this.cheerPulse = 0.75;
    this.game.auto = false;

    this.game.world?.youthPlayground?.campusGroup?.updateMatrixWorld?.(true);

    bike.motion.speed = 0;
    bike.motion.lean = 0;
    bike.setActivityStance("ride", {
      rideState: {
        type: target.type,
        standing: Boolean(target.standPose),
        cheer: this.cheerPulse,
      },
    });
    this.syncPlayerToRide(true);

    if (this.game.input) {
      this.game.input.reset?.();
      this.game.input.drag.yaw = 0;
      this.game.input.recenterRequested = true;
    }

    void this.game.audio?.tryUnlock?.();

    if (typeof document !== "undefined") {
      document.body.dataset.youthRide = "active";
    }
    this.game.syncMode?.();
    this.game.updateHud?.();
    this.refreshUi();
    return true;
  }

  resolveSafeExitPose(ride) {
    const world = this.game.world;
    const stand = ride?.getStandWorld?.();
    const exitHeading =
      ride?.getExitHeadingWorld?.() ??
      this.previousPose?.heading ??
      this.game.bike?.motion?.heading ??
      0;

    const canWalk = (x, z, y) => {
      if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
      if (!world?.canRide) return true;
      return world.canRide(x, z, y) !== false;
    };

    const hasWalkClearance = (x, z, y, pad = 0.55) =>
      canWalk(x, z, y) &&
      canWalk(x + pad, z, y) &&
      canWalk(x - pad, z, y) &&
      canWalk(x, z + pad, y) &&
      canWalk(x, z - pad, y);

    if (stand) {
      const sy = world?.groundAt?.(stand.x, stand.z, stand.y ?? 0.22) ?? stand.y ?? 0.22;
      if (hasWalkClearance(stand.x, stand.z, sy)) {
        return { x: stand.x, y: sy, z: stand.z, heading: exitHeading };
      }
      for (const radius of [0.8, 1.5, 2.3, 3.2]) {
        for (let i = 0; i < 8; i++) {
          const ang = (i * Math.PI) / 4;
          const cx = stand.x + Math.cos(ang) * radius;
          const cz = stand.z + Math.sin(ang) * radius;
          const cy = world?.groundAt?.(cx, cz, sy) ?? sy;
          if (hasWalkClearance(cx, cz, cy)) {
            return { x: cx, y: cy, z: cz, heading: exitHeading };
          }
        }
      }
      if (canWalk(stand.x, stand.z, sy)) {
        return { x: stand.x, y: sy, z: stand.z, heading: exitHeading };
      }
    }

    if (
      this.previousPose &&
      hasWalkClearance(this.previousPose.x, this.previousPose.z, this.previousPose.y)
    ) {
      const py =
        world?.groundAt?.(
          this.previousPose.x,
          this.previousPose.z,
          this.previousPose.y,
        ) ??
        this.previousPose.y ??
        0.22;
      return {
        x: this.previousPose.x,
        y: py,
        z: this.previousPose.z,
        heading: exitHeading,
      };
    }

    const bikePos = this.game.bike?.position;
    const fx = stand?.x ?? bikePos?.x ?? 0;
    const fz = stand?.z ?? bikePos?.z ?? 0;
    const fy = world?.groundAt?.(fx, fz, 0.22) ?? 0.22;
    const unstuck = world?.resolveUnstuck?.(fx, fz, fy);
    if (unstuck && canWalk(unstuck.x, unstuck.z, fy)) {
      return {
        x: unstuck.x,
        y: world?.groundAt?.(unstuck.x, unstuck.z, fy) ?? fy,
        z: unstuck.z,
        heading: exitHeading,
      };
    }
    return {
      x: fx,
      y: fy,
      z: fz,
      heading: exitHeading,
    };
  }

  exitRide({ silent = false } = {}) {
    if (!this.activeRide) return false;
    const ride = this.activeRide;
    this.activeRide = null;
    this.cheerPulse = 0;

    if (this.hiddenNpc) {
      this.hiddenNpc.visible = true;
      this.hiddenNpc = null;
    }

    const bike = this.game.bike;
    const safePose = this.resolveSafeExitPose(ride);

    bike.setActivityStance(null);
    bike.rotation.order = "YXZ";
    bike.rotation.set(0, safePose.heading, 0);
    bike.position.set(safePose.x, safePose.y, safePose.z);
    bike.motion.heading = safePose.heading;
    bike.motion.speed = 0;
    bike.motion.lean = 0;

    this.game.cameraYaw = safePose.heading;
    if (this.game.input) {
      this.game.input.reset?.();
      this.game.input.recenterRequested = true;
    }

    if (!silent) {
      this.declinedRideId = ride.id;
      this.declinedUntil = (this.game.elapsed || 0) + 3.5;
    }
    if (typeof document !== "undefined") {
      delete document.body.dataset.youthRide;
    }
    if (!silent) {
      this.game.syncMode?.();
      this.game.updateHud?.();
      this.game.onYouthRideReward?.(ride.id);
    }
    this.refreshUi();
    return true;
  }

  stepPhysics(dt) {
    if (!this.activeRide) return false;
    this.cheerPulse = Math.max(0, this.cheerPulse - Math.max(0, dt) * 0.75);
    this.syncPlayerToRide(false);
    this.game.bike.update(dt, 0, 0, true, {
      poseOnly: true,
      stance: "ride",
      rideState: {
        type: this.activeRide.type,
        standing: Boolean(this.activeRide.standPose),
        cheer: this.cheerPulse,
      },
    });
    return true;
  }

  update(_dt = 0.016, _elapsed = this.game.elapsed || 0) {
    if (this.activeRide) {
      this.syncPlayerToRide(false);
    }
    this.refreshUi();
  }

  refreshUi() {
    if (!this.ui) return;
    const {
      promptEl,
      activePanel,
      promptIcon,
      promptTitle,
      promptDesc,
      activeIcon,
      activeTitle,
      activeDesc,
    } = this.ui;

    if (this.activeRide) {
      promptEl.hidden = true;
      activePanel.hidden = false;
      activeIcon.textContent = this.activeRide.icon || "🎡";
      activeTitle.textContent = this.activeRide.title || "Trò chơi Thiếu nhi";
      activeDesc.textContent =
        this.activeRide.subtitle ||
        "Đang vui chơi cùng trẻ em tại Trung tâm Thanh Thiếu Nhi Huế.";
      return;
    }

    activePanel.hidden = true;
    const ride = this.findNearbyRide();
    const now = this.game.elapsed || 0;
    const suppressed =
      ride && this.declinedRideId === ride.id && now < this.declinedUntil;
    if (ride && !suppressed) {
      promptIcon.textContent = ride.icon || "🎡";
      promptTitle.textContent = ride.title || "Trò chơi Thiếu nhi";
      promptDesc.textContent =
        ride.subtitle ||
        "Lên tham gia trò chơi ngay trong Trung tâm Thanh Thiếu Nhi Huế.";
      promptEl.hidden = false;
    } else {
      promptEl.hidden = true;
    }
  }
}
