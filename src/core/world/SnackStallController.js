import { SNACK_ITEMS } from "./SnackVendors.js";
import { bindMultiTouchAction } from "../input/TouchControls.js";

export class SnackStallController {
  constructor(game) {
    this.game = game;
    this.activeSnack = null;
    this.previousPose = null;
    this.previousTransportMode = "foot";
    this.declinedStallId = null;
    this.declinedUntil = -Infinity;
    this.bitePulse = 0;
    this.enjoyCount = 0;
    this.nextAutoSoundAt = 0;
    this.ui = null;
    if (typeof document !== "undefined" && typeof document.querySelector === "function") {
      this.mountUi();
    }
  }

  mountUi() {
    const host = document.querySelector(".hud") || document.body;
    if (!host) return;

    const promptEl = document.createElement("aside");
    promptEl.id = "snack-stall-prompt";
    promptEl.hidden = true;
    promptEl.innerHTML = `
      <div class="snack-prompt-head">
        <span class="snack-prompt-icon" data-snack-icon aria-hidden="true">🥛</span>
        <div>
          <strong data-snack-title>Quầy Sữa Chua Cố Đô</strong>
          <p data-snack-desc>Thưởng thức đặc sản giải nhiệt bên bờ sông Hương.</p>
        </div>
      </div>
      <div class="snack-prompt-actions">
        <button type="button" class="snack-btn snack-btn-primary" data-snack-action="buy">Mua & thưởng thức [G]</button>
        <button type="button" class="snack-btn snack-btn-ghost" data-snack-action="dismiss">Để sau</button>
      </div>
    `;

    const enjoyPanel = document.createElement("section");
    enjoyPanel.id = "snack-enjoy-panel";
    enjoyPanel.hidden = true;
    enjoyPanel.setAttribute("aria-live", "polite");
    enjoyPanel.innerHTML = `
      <div class="snack-enjoy-head">
        <span class="snack-enjoy-badge" data-enjoy-icon aria-hidden="true">🥛</span>
        <div>
          <span class="snack-enjoy-kicker" data-enjoy-stall>Quầy Sữa Chua Cố Đô</span>
          <strong data-enjoy-title>Sữa chua Huế</strong>
        </div>
      </div>
      <p class="snack-enjoy-desc" data-enjoy-desc>Sữa chua sánh mịn, nếp cẩm & trái cây mát lạnh.</p>
      <div class="snack-enjoy-actions">
        <button type="button" class="snack-btn snack-btn-primary" data-snack-action="bite">Thưởng thức thêm [Space]</button>
        <button type="button" class="snack-btn snack-btn-ghost" data-snack-action="finish">Xong [Esc]</button>
      </div>
    `;

    host.append(promptEl, enjoyPanel);

    const buyBtn = promptEl.querySelector('[data-snack-action="buy"]');
    const dismissBtn = promptEl.querySelector('[data-snack-action="dismiss"]');
    const biteBtn = enjoyPanel.querySelector('[data-snack-action="bite"]');
    const finishBtn = enjoyPanel.querySelector('[data-snack-action="finish"]');

    bindMultiTouchAction(buyBtn, () => this.buyNearbySnack());
    bindMultiTouchAction(dismissBtn, () => this.dismissPrompt());
    bindMultiTouchAction(biteBtn, () => this.triggerBite());
    bindMultiTouchAction(finishBtn, () => this.exitSnack());

    this.ui = {
      promptEl,
      enjoyPanel,
      promptIcon: promptEl.querySelector("[data-snack-icon]"),
      promptTitle: promptEl.querySelector("[data-snack-title]"),
      promptDesc: promptEl.querySelector("[data-snack-desc]"),
      buyBtn,
      enjoyIcon: enjoyPanel.querySelector("[data-enjoy-icon]"),
      enjoyStall: enjoyPanel.querySelector("[data-enjoy-stall]"),
      enjoyTitle: enjoyPanel.querySelector("[data-enjoy-title]"),
      enjoyDesc: enjoyPanel.querySelector("[data-enjoy-desc]"),
      biteBtn,
    };
  }

  isActive() {
    return Boolean(this.activeSnack);
  }

  reset() {
    if (this.activeSnack) {
      this.exitSnack({ silent: true });
    }
    this.declinedStallId = null;
    this.declinedUntil = -Infinity;
    this.previousPose = null;
    this.bitePulse = 0;
    this.enjoyCount = 0;
    this.nextAutoSoundAt = 0;
    if (typeof document !== "undefined") {
      delete document.body.dataset.snackStall;
    }
    this.refreshUi();
  }

  getStallStandPose(spot) {
    return {
      x: Number.isFinite(spot.standX)
        ? spot.standX
        : spot.standPose?.x ?? spot.x,
      y: spot.standY ?? spot.standPose?.y ?? spot.y,
      z: Number.isFinite(spot.standZ)
        ? spot.standZ
        : spot.standPose?.z ?? spot.z,
      heading: Number.isFinite(spot.heading)
        ? spot.heading
        : spot.standPose?.heading,
    };
  }

  findNearbyStall(maxDist = 4.2) {
    if (
      this.activeSnack ||
      this.game.riverActivities?.isActive?.() ||
      this.game.cafeLounge?.isActive?.() ||
      this.game.youthRides?.isActive?.() ||
      this.game.binoculars?.isActive?.()
    ) {
      return null;
    }
    const spots =
      this.game.world?.snackSpots || this.game.world?.snackStalls;
    if (!Array.isArray(spots) || !spots.length) return null;
    const p = this.game.bike?.position;
    if (!p) return null;
    let best = null;
    let bestDist = maxDist;
    for (const spot of spots) {
      const stand = this.getStallStandPose(spot);
      const d = Math.min(
        Math.hypot(stand.x - p.x, stand.z - p.z),
        Math.hypot(spot.x - p.x, spot.z - p.z),
      );
      const dy = Math.abs((spot.y ?? 0) - (p.y ?? 0));
      if (d <= bestDist && dy <= 1.65) {
        bestDist = d;
        best = spot;
      }
    }
    return best;
  }

  dismissPrompt() {
    const spot = this.findNearbyStall();
    if (spot) {
      this.declinedStallId = spot.id;
      this.declinedUntil = (this.game.elapsed || 0) + 5;
    }
    this.refreshUi();
  }

  handleKeyG() {
    return this.handleKeyAction();
  }

  handleKeyAction() {
    if (
      this.game.riverActivities?.isActive?.() ||
      this.game.cafeLounge?.isActive?.() ||
      this.game.youthRides?.isActive?.() ||
      this.game.binoculars?.isActive?.()
    ) {
      return false;
    }
    if (this.activeSnack) {
      return this.exitSnack();
    }
    const spot = this.findNearbyStall();
    if (spot) {
      return this.buyNearbySnack(spot);
    }
    return false;
  }

  handleSpaceAction() {
    if (!this.activeSnack) return false;
    return this.triggerBite();
  }

  handleEscape() {
    if (!this.activeSnack) return false;
    return this.exitSnack();
  }

  buyNearbySnack(spot = null) {
    if (
      this.game.riverActivities?.isActive?.() ||
      this.game.cafeLounge?.isActive?.() ||
      this.game.youthRides?.isActive?.() ||
      this.game.binoculars?.isActive?.()
    ) {
      return false;
    }
    const target = spot || this.findNearbyStall();
    if (!target) return false;

    const bike = this.game.bike;
    this.previousTransportMode = bike.transportMode || "foot";
    this.previousPose = {
      x: bike.position.x,
      y: bike.position.y,
      z: bike.position.z,
      heading: bike.motion.heading,
    };

    const spec = SNACK_ITEMS[target.kind] || SNACK_ITEMS.yogurt;
    this.activeSnack = {
      ...target,
      spec,
    };
    this.declinedStallId = null;
    this.declinedUntil = -Infinity;
    this.bitePulse = 0.6;
    this.enjoyCount = 1;
    this.nextAutoSoundAt = (this.game.elapsed || 0) + 2.4;
    this.game.auto = false;

    const stand = this.getStallStandPose(target);
    const standX = stand.x;
    const standZ = stand.z;
    const standY =
      this.game.world?.groundAt?.(standX, standZ, stand.y) ??
      stand.y ??
      0.21;
    const heading = Number.isFinite(stand.heading)
      ? stand.heading
      : bike.motion.heading;

    if (bike.transportMode !== "foot") {
      bike.setTransportMode("foot");
    }
    bike.position.set(standX, standY, standZ);
    bike.motion.heading = heading;
    bike.motion.speed = 0;
    bike.motion.lean = 0;
    bike.rotation.set(0, heading, 0);
    bike.setActivityStance("snack", {
      snackState: { kind: spec.id, bitePulse: this.bitePulse },
    });

    this.game.cameraYaw = heading;
    if (this.game.input) {
      this.game.input.reset?.();
      this.game.input.recenterRequested = true;
    }

    void this.game.audio?.tryUnlock?.();
    this.game.audio?.playSnackAction?.(spec.id, true);
    this.game.audio?.playSnackPurchase?.(spec.id);

    if (typeof document !== "undefined") {
      document.body.dataset.snackStall = "active";
    }
    this.game.syncMode?.();
    this.game.updateHud?.();
    this.refreshUi();
    return true;
  }

  triggerBite() {
    if (!this.activeSnack) return false;
    this.bitePulse += 1.25;
    this.enjoyCount += 1;
    this.nextAutoSoundAt = (this.game.elapsed || 0) + 2.4;
    const bike = this.game.bike;
    bike.setActivityStance("snack", {
      snackState: { kind: this.activeSnack.kind, bitePulse: this.bitePulse },
    });
    this.game.audio?.playSnackAction?.(this.activeSnack.kind, false);
    this.game.audio?.playSnackEnjoy?.(this.activeSnack.kind);
    return true;
  }

  exitSnack({ silent = false } = {}) {
    if (!this.activeSnack) return false;
    const snack = this.activeSnack;
    this.activeSnack = null;

    const bike = this.game.bike;
    const world = this.game.world;
    const stand = this.getStallStandPose(snack);
    const rp = snack.returnPose ||
      this.previousPose || {
        x: stand.x,
        y: stand.y,
        z: stand.z,
        heading: stand.heading ?? bike.motion.heading,
      };
    const safeY =
      world?.groundAt?.(rp.x, rp.z, rp.y ?? snack.y) ?? rp.y ?? snack.y ?? 0.21;
    const heading = Number.isFinite(rp.heading) ? rp.heading : bike.motion.heading;

    if (this.previousTransportMode && bike.transportMode !== this.previousTransportMode) {
      bike.setTransportMode(this.previousTransportMode);
    }
    bike.setActivityStance(null);
    bike.position.set(rp.x, safeY, rp.z);
    bike.motion.heading = heading;
    bike.motion.speed = 0;
    bike.motion.lean = 0;
    bike.rotation.set(0, heading, 0);

    this.game.cameraYaw = heading;
    if (this.game.input) {
      this.game.input.reset?.();
      this.game.input.recenterRequested = true;
    }

    if (!silent) {
      this.declinedStallId = snack.id;
      this.declinedUntil = (this.game.elapsed || 0) + 4;
    }
    if (typeof document !== "undefined") {
      delete document.body.dataset.snackStall;
    }
    if (!silent) {
      this.game.syncMode?.();
      this.game.updateHud?.();
    }
    this.refreshUi();
    return true;
  }

  stepPhysics(dt) {
    if (!this.activeSnack) return false;
    const bike = this.game.bike;
    const s = this.activeSnack;
    const stand = this.getStallStandPose(s);
    const standX = stand.x;
    const standZ = stand.z;
    const standY = stand.y ?? bike.position.y;
    const heading = Number.isFinite(stand.heading)
      ? stand.heading
      : bike.motion.heading;
    bike.position.set(standX, standY, standZ);
    bike.motion.heading = heading;
    bike.motion.speed = 0;
    bike.motion.lean = 0;
    bike.rotation.set(0, heading, 0);
    bike.update(dt, 0, 0, true, {
      poseOnly: true,
      stance: "snack",
      snackState: { kind: s.kind, bitePulse: this.bitePulse },
    });
    return true;
  }

  update(_dt = 0.016, elapsed = this.game.elapsed || 0) {
    if (this.activeSnack && elapsed >= this.nextAutoSoundAt) {
      this.nextAutoSoundAt = elapsed + 2.55;
      this.game.audio?.playSnackAction?.(this.activeSnack.kind, false);
      this.game.audio?.playSnackEnjoy?.(this.activeSnack.kind);
    }
    this.refreshUi();
  }

  refreshUi() {
    if (!this.ui) return;
    const {
      promptEl,
      enjoyPanel,
      promptIcon,
      promptTitle,
      promptDesc,
      buyBtn,
      enjoyIcon,
      enjoyStall,
      enjoyTitle,
      enjoyDesc,
      biteBtn,
    } = this.ui;

    if (this.activeSnack) {
      promptEl.hidden = true;
      enjoyPanel.hidden = false;
      const spec = this.activeSnack.spec || SNACK_ITEMS[this.activeSnack.kind] || SNACK_ITEMS.yogurt;
      enjoyIcon.textContent = spec.icon;
      enjoyStall.textContent = spec.stallTitle;
      enjoyTitle.textContent = spec.title;
      enjoyDesc.textContent = spec.tagline;
      biteBtn.textContent = spec.biteActionLabel;
      return;
    }

    enjoyPanel.hidden = true;
    const spot = this.findNearbyStall();
    const now = this.game.elapsed || 0;
    const suppressed =
      spot && this.declinedStallId === spot.id && now < this.declinedUntil;
    if (spot && !suppressed) {
      const spec = SNACK_ITEMS[spot.kind] || SNACK_ITEMS.yogurt;
      promptIcon.textContent = spec.icon;
      promptTitle.textContent = spot.stallTitle || spec.stallTitle;
      promptDesc.textContent = spec.tagline;
      buyBtn.textContent = `Mua · ${spec.actionVerb} [G]`;
      promptEl.hidden = false;
    } else {
      promptEl.hidden = true;
    }
  }
}
