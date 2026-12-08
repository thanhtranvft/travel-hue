import { HUE_POEMS, pickHuePoemIndex } from "../../data/world/hue-poems.js";
import { bindMultiTouchAction } from "../input/TouchControls.js";

const REVEAL_CHARS_PER_SEC = 10.5;
const LINGER_AFTER_REVEAL_SEC = 2.6;
const FADE_OUT_SEC = 3.6;

export class CafeLounge {
  constructor(game) {
    this.game = game;
    this.activeSeat = null;
    this.previousPose = null;
    this.declinedSeatId = null;
    this.declinedUntil = -Infinity;
    this.poemIndex = 0;
    this.revealedChars = 0;
    this.lastRenderedCount = -1;
    this.lastRenderedPoemId = null;
    this.poetryPhase = "idle";
    this.lingerElapsed = 0;
    this.fadeElapsed = 0;
    this.poetryOpacity = 1;
    this.audioDuration = null;
    this.audioEnded = false;
    this.poemSessionId = 0;
    this.lineEls = [];
    this.lineCharCounts = [];
    this.ui = null;
    if (typeof document !== "undefined") {
      this.mountUi();
    }
  }

  mountUi() {
    const host = document.querySelector(".hud") || document.body;
    if (!host) return;

    const seatPrompt = document.createElement("aside");
    seatPrompt.id = "cafe-seat-prompt";
    seatPrompt.hidden = true;
    seatPrompt.innerHTML = `
      <div class="cafe-prompt-head">
        <span class="cafe-prompt-icon" aria-hidden="true">☕</span>
        <div>
          <strong data-cafe-prompt-title>Quán Cà phê Huế</strong>
          <p data-cafe-prompt-desc>Ngồi xuống nhâm nhi cà phê, nghe nhạc quán và thưởng thức thơ Huế.</p>
        </div>
      </div>
      <div class="cafe-prompt-actions">
        <button type="button" class="cafe-btn cafe-btn-primary" data-cafe-action="sit">Ngồi uống cà phê [G]</button>
        <button type="button" class="cafe-btn cafe-btn-ghost" data-cafe-action="dismiss">Để sau</button>
      </div>
    `;

    const poetryPanel = document.createElement("section");
    poetryPanel.id = "cafe-poetry-panel";
    poetryPanel.hidden = true;
    poetryPanel.dataset.phase = "idle";
    poetryPanel.setAttribute("aria-live", "polite");
    poetryPanel.innerHTML = `
      <div class="cafe-poetry-stage" data-poetry-stage>
        <div class="cafe-poetry-head">
          <span class="cafe-poetry-kicker" data-cafe-venue>Quán Cà phê Huế</span>
          <strong data-poem-title>Phin Cà Phê Bên Dòng Hương Giang</strong>
        </div>
        <p class="cafe-poetry-sub" data-poem-subtitle></p>
        <div class="cafe-poetry-body" data-poem-body></div>
      </div>
      <div class="cafe-poetry-actions">
        <button type="button" class="cafe-btn cafe-btn-subtle" data-cafe-action="replay">Nghe lại</button>
        <button type="button" class="cafe-btn cafe-btn-primary" data-cafe-action="next-poem">Đổi bài thơ</button>
        <button type="button" class="cafe-btn cafe-btn-ghost" data-cafe-action="stand">Đứng dậy [Esc]</button>
      </div>
    `;

    host.append(seatPrompt, poetryPanel);

    const sitBtn = seatPrompt.querySelector('[data-cafe-action="sit"]');
    const dismissBtn = seatPrompt.querySelector('[data-cafe-action="dismiss"]');
    const replayBtn = poetryPanel.querySelector('[data-cafe-action="replay"]');
    const nextPoemBtn = poetryPanel.querySelector('[data-cafe-action="next-poem"]');
    const standBtn = poetryPanel.querySelector('[data-cafe-action="stand"]');

    bindMultiTouchAction(sitBtn, () => this.enterSeat());
    bindMultiTouchAction(dismissBtn, () => this.dismissPrompt());
    bindMultiTouchAction(replayBtn, () => this.replayPoem());
    bindMultiTouchAction(nextPoemBtn, () => this.cyclePoem());
    bindMultiTouchAction(standBtn, () => this.exitSeat());

    this.ui = {
      seatPrompt,
      poetryPanel,
      poetryStage: poetryPanel.querySelector("[data-poetry-stage]"),
      promptTitle: seatPrompt.querySelector("[data-cafe-prompt-title]"),
      promptDesc: seatPrompt.querySelector("[data-cafe-prompt-desc]"),
      venueEl: poetryPanel.querySelector("[data-cafe-venue]"),
      poemTitle: poetryPanel.querySelector("[data-poem-title]"),
      poemSubtitle: poetryPanel.querySelector("[data-poem-subtitle]"),
      poemBody: poetryPanel.querySelector("[data-poem-body]"),
    };
  }

  isActive() {
    return Boolean(this.activeSeat);
  }

  reset() {
    if (this.activeSeat) {
      this.exitSeat({ silent: true });
    }
    this.poemSessionId = (this.poemSessionId || 0) + 1;
    this.game.audio?.stopPoemVerse?.();
    this.declinedSeatId = null;
    this.declinedUntil = -Infinity;
    this.previousPose = null;
    this.revealedChars = 0;
    this.lastRenderedCount = -1;
    this.lastRenderedPoemId = null;
    this.poetryPhase = "idle";
    this.lingerElapsed = 0;
    this.fadeElapsed = 0;
    this.poetryOpacity = 1;
    this.audioDuration = null;
    this.audioEnded = false;
    this.lineEls = [];
    this.lineCharCounts = [];
    if (typeof document !== "undefined") {
      delete document.body.dataset.cafeLounge;
    }
    this.refreshUi();
  }

  findNearbySeat(maxDist = 3.8) {
    if (
      this.activeSeat ||
      this.game.riverActivities?.isActive?.() ||
      this.game.youthRides?.isActive?.() ||
      this.game.binoculars?.isActive?.()
    ) return null;
    const spots = this.game.world?.cafeSpots;
    if (!Array.isArray(spots) || !spots.length) return null;
    const p = this.game.bike?.position;
    if (!p) return null;
    let best = null;
    let bestDist = maxDist;
    for (const spot of spots) {
      const d = Math.hypot(spot.x - p.x, spot.z - p.z);
      const dy = Math.abs((spot.y ?? 0) - (p.y ?? 0));
      if (d <= bestDist && dy <= 1.65) {
        bestDist = d;
        best = spot;
      }
    }
    return best;
  }

  dismissPrompt() {
    const spot = this.findNearbySeat();
    if (spot) {
      this.declinedSeatId = spot.id;
      this.declinedUntil = (this.game.elapsed || 0) + 5;
    }
    this.refreshUi();
  }

  handleKeyG() {
    if (
      this.game.riverActivities?.isActive?.() ||
      this.game.youthRides?.isActive?.() ||
      this.game.binoculars?.isActive?.()
    ) return false;
    if (this.activeSeat) {
      return this.exitSeat();
    }
    const spot = this.findNearbySeat();
    if (spot) {
      return this.enterSeat(spot);
    }
    return false;
  }

  handleEscape() {
    if (!this.activeSeat) return false;
    return this.exitSeat();
  }

  startPoemPlayback() {
    this.poemSessionId = (this.poemSessionId || 0) + 1;
    const sessionId = this.poemSessionId;
    this.revealedChars = 0;
    this.lastRenderedCount = -1;
    this.lastRenderedPoemId = null;
    this.poetryPhase = "revealing";
    this.lingerElapsed = 0;
    this.fadeElapsed = 0;
    this.poetryOpacity = 1;
    this.audioDuration = null;
    this.audioEnded = false;
    this.lineEls = [];
    this.lineCharCounts = [];

    const poem = this.getActivePoem();
    if (poem && this.activeSeat) {
      void this.game.audio?.playPoemVerse?.(poem, {
        onLoaded: (duration) => {
          if (
            this.poemSessionId === sessionId &&
            this.activeSeat &&
            Number.isFinite(duration) &&
            duration > 0
          ) {
            this.audioDuration = duration;
          }
        },
        onEnded: () => {
          if (this.poemSessionId === sessionId && this.activeSeat) {
            this.audioEnded = true;
          }
        },
      });
      if (HUE_POEMS.length > 1) {
        const nextPoem = HUE_POEMS[(this.poemIndex + 1) % HUE_POEMS.length];
        this.game.audio?.prefetchPoem?.(nextPoem);
      }
    }
  }

  enterSeat(spot = null) {
    if (
      this.game.riverActivities?.isActive?.() ||
      this.game.youthRides?.isActive?.() ||
      this.game.binoculars?.isActive?.()
    ) return false;
    const target = spot || this.findNearbySeat();
    if (!target) return false;

    const bike = this.game.bike;
    this.previousPose = {
      x: bike.position.x,
      y: bike.position.y,
      z: bike.position.z,
      heading: bike.motion.heading,
    };
    this.activeSeat = target;
    this.declinedSeatId = null;
    this.declinedUntil = -Infinity;
    this.game.auto = false;

    bike.position.set(target.x, target.y, target.z);
    bike.motion.heading = target.heading;
    bike.motion.speed = 0;
    bike.motion.lean = 0;
    bike.rotation.set(0, target.heading, 0);
    bike.setActivityStance("cafe");

    this.game.cameraYaw = target.heading;
    if (this.game.input) {
      this.game.input.reset?.();
      this.game.input.recenterRequested = true;
    }

    void this.game.audio?.tryUnlock?.();
    this.game.audio?.setCafeMode?.(true, target);

    this.poemIndex = pickHuePoemIndex(
      target.venueId || target.title || target.id,
      this.poemIndex,
    );
    this.startPoemPlayback();

    if (typeof document !== "undefined") {
      document.body.dataset.cafeLounge = "active";
    }
    this.game.syncMode?.();
    this.game.updateHud?.();
    this.refreshUi();
    return true;
  }

  exitSeat({ silent = false } = {}) {
    if (!this.activeSeat) return false;
    const seat = this.activeSeat;
    this.activeSeat = null;
    this.poemSessionId = (this.poemSessionId || 0) + 1;
    this.poetryPhase = "idle";
    this.poetryOpacity = 1;

    this.game.audio?.stopPoemVerse?.();
    this.game.audio?.setCafeMode?.(false);

    const bike = this.game.bike;
    const world = this.game.world;
    const rp = seat.returnPose || this.previousPose || {
      x: seat.x + Math.sin(seat.heading) * 1.1,
      y: seat.y,
      z: seat.z + Math.cos(seat.heading) * 1.1,
      heading: seat.heading,
    };
    const safeY =
      world?.groundAt?.(rp.x, rp.z, rp.y ?? seat.y) ?? rp.y ?? seat.y ?? 0.3;
    const heading = Number.isFinite(rp.heading) ? rp.heading : seat.heading;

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
      this.declinedSeatId = seat.id;
      this.declinedUntil = (this.game.elapsed || 0) + 4;
    }
    if (typeof document !== "undefined") {
      delete document.body.dataset.cafeLounge;
    }
    if (!silent) {
      this.game.syncMode?.();
      this.game.updateHud?.();
    }
    this.refreshUi();
    return true;
  }

  replayPoem() {
    if (!this.activeSeat || !HUE_POEMS.length) return false;
    this.startPoemPlayback();
    this.refreshUi();
    return true;
  }

  cyclePoem() {
    if (!HUE_POEMS.length) return;
    this.poemIndex = (this.poemIndex + 1) % HUE_POEMS.length;
    this.startPoemPlayback();
    this.refreshUi();
  }

  getActivePoem() {
    return HUE_POEMS[this.poemIndex % HUE_POEMS.length] || HUE_POEMS[0];
  }

  stepPhysics(dt) {
    if (!this.activeSeat) return false;
    const bike = this.game.bike;
    const seat = this.activeSeat;
    bike.position.set(seat.x, seat.y, seat.z);
    bike.motion.heading = seat.heading;
    bike.motion.speed = 0;
    bike.motion.lean = 0;
    bike.rotation.set(0, seat.heading, 0);
    bike.update(dt, 0, 0, true, { poseOnly: true, stance: "cafe" });
    return true;
  }

  advancePoetry(dt) {
    if (!this.activeSeat) return;
    const poem = this.getActivePoem();
    if (!poem) return;
    const safeDt = Math.max(0, dt);
    const totalChars = poem.verses.reduce((sum, line) => sum + line.length, 0);
    if (!this.poetryPhase || this.poetryPhase === "idle") {
      this.poetryPhase = "revealing";
      this.poetryOpacity = 1;
    }

    if (this.poetryPhase === "revealing") {
      let rate = REVEAL_CHARS_PER_SEC;
      if (this.audioDuration && this.audioDuration > 6 && this.revealedChars >= 6) {
        const remainingChars = Math.max(0, totalChars - this.revealedChars);
        const approxElapsed = this.revealedChars / REVEAL_CHARS_PER_SEC;
        const targetRevealEnd = Math.max(approxElapsed + 1.4, this.audioDuration * 0.88);
        rate = Math.max(
          8.0,
          Math.min(13.5, remainingChars / Math.max(1.2, targetRevealEnd - approxElapsed)),
        );
      }
      if (this.revealedChars < totalChars) {
        this.revealedChars = Math.min(totalChars, this.revealedChars + safeDt * rate);
      }
      this.poetryOpacity = 1;
      if (this.revealedChars >= totalChars) {
        this.poetryPhase = "lingering";
        this.lingerElapsed = 0;
      }
      return;
    }

    if (this.poetryPhase === "lingering") {
      this.lingerElapsed = (this.lingerElapsed || 0) + safeDt;
      const waitSec =
        this.audioDuration && !this.audioEnded ? 6.5 : LINGER_AFTER_REVEAL_SEC;
      if (this.lingerElapsed >= waitSec) {
        this.poetryPhase = "fading";
        this.fadeElapsed = 0;
      }
      return;
    }

    if (this.poetryPhase === "fading") {
      this.fadeElapsed = (this.fadeElapsed || 0) + safeDt;
      const p = Math.min(1, this.fadeElapsed / FADE_OUT_SEC);
      const eased = p * p * (3 - 2 * p);
      this.poetryOpacity = Math.max(0, Number((1 - eased).toFixed(3)));
      if (p >= 1) {
        this.poetryPhase = "faded";
        this.poetryOpacity = 0;
      }
    }
  }

  update(dt = 0.016) {
    if (this.activeSeat) {
      this.advancePoetry(dt);
    } else {
      const approaching = this.findNearbySeat(24);
      if (approaching && approaching.id !== this.lastPrefetchedSeatId) {
        this.lastPrefetchedSeatId = approaching.id;
        const idx = pickHuePoemIndex(
          approaching.venueId || approaching.title || approaching.id,
          this.poemIndex,
        );
        const predicted = HUE_POEMS[idx];
        if (predicted) {
          this.game.audio?.prefetchPoem?.(predicted);
        }
      }
    }
    this.refreshUi();
  }

  refreshUi() {
    if (!this.ui) return;
    const {
      seatPrompt,
      poetryPanel,
      promptTitle,
      promptDesc,
      venueEl,
      poemTitle,
      poemSubtitle,
      poemBody,
    } = this.ui;

    if (this.activeSeat) {
      seatPrompt.hidden = true;
      poetryPanel.hidden = false;
      const phase = this.poetryPhase || "revealing";
      const opacity = Number.isFinite(this.poetryOpacity) ? this.poetryOpacity : 1;
      poetryPanel.dataset.phase = phase;
      poetryPanel.style?.setProperty?.("--cafe-poem-opacity", String(opacity));
      const blurPx =
        phase === "fading" || phase === "faded"
          ? ((1 - opacity) * 5.5).toFixed(2)
          : "0";
      poetryPanel.style?.setProperty?.("--cafe-poem-blur", `${blurPx}px`);

      const poem = this.getActivePoem();
      const charCount = Math.floor(this.revealedChars);
      if (
        poem &&
        (poem.id !== this.lastRenderedPoemId || charCount !== this.lastRenderedCount)
      ) {
        const isNewPoem =
          poem.id !== this.lastRenderedPoemId || charCount < this.lastRenderedCount;
        this.lastRenderedPoemId = poem.id;
        this.lastRenderedCount = charCount;

        if (isNewPoem) {
          venueEl.textContent = `☕ ${this.activeSeat.title || "Quán Cà phê Huế"}`;
          poemTitle.textContent = poem.title;
          poemSubtitle.textContent = poem.subtitle || "";
          poemBody.replaceChildren();
          this.lineEls = [];
          this.lineCharCounts = [];
        }

        let offset = 0;
        const breaks = new Set(poem.stanzaBreakAfter || [3]);
        for (let i = 0; i < poem.verses.length; i++) {
          const line = poem.verses[i];
          const revealedInLine = Math.max(0, Math.min(line.length, charCount - offset));
          offset += line.length;
          if (revealedInLine === 0 && i > 0) break;

          let p = this.lineEls[i];
          if (!p) {
            p = document.createElement("p");
            p.className = "cafe-poetry-verse";
            if (breaks.has(i - 1)) {
              p.dataset.stanzaBreak = "true";
            }
            poemBody.append(p);
            this.lineEls[i] = p;
            this.lineCharCounts[i] = 0;
          }

          const already = this.lineCharCounts[i] || 0;
          if (revealedInLine > already) {
            const frag = document.createDocumentFragment();
            for (let k = already; k < revealedInLine; k++) {
              const span = document.createElement("span");
              span.className = "cafe-verse-char";
              span.textContent = line[k];
              frag.append(span);
            }
            p.append(frag);
            this.lineCharCounts[i] = revealedInLine;
          }
          if (revealedInLine < line.length) break;
        }
      }
      return;
    }

    poetryPanel.hidden = true;
    poetryPanel.dataset.phase = "idle";
    const spot = this.findNearbySeat();
    const now = this.game.elapsed || 0;
    const suppressed =
      spot && this.declinedSeatId === spot.id && now < this.declinedUntil;
    if (spot && !suppressed) {
      promptTitle.textContent = spot.title || "Quán Cà phê Huế";
      promptDesc.textContent =
        "Ngồi tại ghế thưởng thức cà phê, nhạc quán êm dịu và thơ xứ Huế.";
      seatPrompt.hidden = false;
    } else {
      seatPrompt.hidden = true;
    }
  }
}
