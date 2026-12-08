import { wrapAngle } from "../vehicle/BicycleMotion.js";
import { cleanBoatIndex } from "../network/protocol.js";
import { bindMultiTouchAction } from "../input/TouchControls.js";
import { CA_HUE_SONGS } from "./CaHueBoats.js";
import { boatHull, boatHullsOverlap } from "./boatCollision.js";
import { inside } from "../shared/geography/geometry.js";

export const FISH_SPECIES = [
  {
    id: "ca-bong",
    title: "Cá bống sông Hương",
    sizeLabel: "Nhỏ (18cm)",
    rarity: "Thường",
    points: 15,
    weight: 36,
    pullWeight: 0.52,
    targetWidth: 0.31,
    cursorSpeed: 1.0,
    badgeColor: "#9cc5d9",
  },
  {
    id: "ca-diec",
    title: "Cá diếc đồng",
    sizeLabel: "Vừa (24cm)",
    rarity: "Khá phổ biến",
    points: 25,
    weight: 26,
    pullWeight: 0.74,
    targetWidth: 0.27,
    cursorSpeed: 1.2,
    badgeColor: "#a9d6a5",
  },
  {
    id: "ca-ro-phi",
    title: "Cá rô phi sông Hương",
    sizeLabel: "Trung bình (32cm)",
    rarity: "Ít gặp",
    points: 40,
    weight: 19,
    pullWeight: 0.96,
    targetWidth: 0.23,
    cursorSpeed: 1.42,
    badgeColor: "#7ea8be",
  },
  {
    id: "ca-chep",
    title: "Cá chép vàng",
    sizeLabel: "To (44cm)",
    rarity: "Hiếm",
    points: 65,
    weight: 12,
    pullWeight: 1.24,
    targetWidth: 0.19,
    cursorSpeed: 1.66,
    badgeColor: "#f6bd60",
  },
  {
    id: "ca-koi",
    title: "Cá Koi Hoàng Thành",
    sizeLabel: "Rất to (58cm)",
    rarity: "Cực hiếm",
    points: 100,
    weight: 7,
    pullWeight: 1.5,
    targetWidth: 0.16,
    cursorSpeed: 1.9,
    badgeColor: "#f26b4f",
  },
];

function pickRandomSpecies(rng = Math.random) {
  const total = FISH_SPECIES.reduce((acc, s) => acc + s.weight, 0);
  let r = rng() * total;
  for (const spec of FISH_SPECIES) {
    r -= spec.weight;
    if (r <= 0) return spec;
  }
  return FISH_SPECIES[0];
}

export function createFishingGameState() {
  const state = {
    phase: "ready",
    waitTimer: 0,
    biteTimer: 0,
    resultTimer: 0,
    cursor: 0.5,
    cursorDir: 1,
    targetCenter: 0.5,
    targetWidth: 0.28,
    cursorSpeed: 1.15,
    progress: 0,
    pullPulse: 0,
    species: null,
    lastCatch: null,
    lastFeedback: "Nhấn Quăng cần để thả câu xuống sông Hương",
    startCast(rng = Math.random) {
      state.phase = "waiting";
      state.waitTimer = 1.4 + rng() * 2.1;
      state.biteTimer = 0;
      state.resultTimer = 0;
      state.progress = 0;
      state.pullPulse = 0;
      state.cursor = 0.5;
      state.cursorDir = 1;
      state.species = null;
      state.lastFeedback = "Đang thả mồi... Chờ phao động đậy";
      return { action: "cast" };
    },
    step(dt, rng = Math.random) {
      if (!Number.isFinite(dt) || dt <= 0) return {};
      if (state.pullPulse > 0) {
        state.pullPulse = Math.max(0, state.pullPulse - dt * 2.1);
      }
      if (state.phase === "waiting") {
        state.waitTimer -= dt;
        if (state.waitTimer <= 0) {
          const spec = pickRandomSpecies(rng);
          state.species = spec;
          state.phase = "bite";
          state.biteTimer = 3.2;
          state.targetWidth = spec.targetWidth;
          state.cursorSpeed = spec.cursorSpeed;
          state.targetCenter = 0.24 + rng() * 0.52;
          state.cursor = 0.5;
          state.cursorDir = rng() > 0.5 ? 1 : -1;
          state.progress = 0.34;
          state.lastFeedback = "Phao chìm! Nhấn Giật cần ngay!";
          return { bitten: true, species: spec };
        }
      } else if (state.phase === "bite") {
        state.biteTimer -= dt;
        if (state.biteTimer <= 0) {
          state.phase = "escaped";
          state.resultTimer = 2.2;
          state.lastFeedback = "Cá đã nhả mồi mất rồi!";
          return { escaped: true };
        }
      } else if (state.phase === "reeling") {
        state.cursor += state.cursorDir * state.cursorSpeed * dt;
        if (state.cursor >= 1) {
          state.cursor = 1;
          state.cursorDir = -1;
        } else if (state.cursor <= 0) {
          state.cursor = 0;
          state.cursorDir = 1;
        }
        state.progress -= dt * 0.085;
        if (state.progress <= 0) {
          state.progress = 0;
          state.phase = "escaped";
          state.resultTimer = 2.2;
          state.lastFeedback = "Dây câu bị chùng, cá chạy mất!";
          return { escaped: true };
        }
      } else if (state.phase === "caught" || state.phase === "escaped") {
        state.resultTimer -= dt;
        if (state.resultTimer <= 0) {
          state.phase = "ready";
          state.lastFeedback = "Nhấn Quăng cần để tiếp tục câu";
        }
      }
      return {};
    },
    pullReel(rng = Math.random) {
      if (
        state.phase === "ready" ||
        state.phase === "caught" ||
        state.phase === "escaped"
      ) {
        return state.startCast(rng);
      }
      if (state.phase === "waiting") {
        state.lastFeedback = "Chưa có cá cắn câu, ráng chờ thêm chút nữa!";
        return { action: "early" };
      }
      if (state.phase === "bite") {
        state.phase = "reeling";
        state.progress = 0.42;
        state.pullPulse = 1;
        state.lastFeedback = "Đã dính! Canh con trỏ vào vùng xanh để kéo lên!";
        return { action: "hooked", species: state.species };
      }
      if (state.phase === "reeling") {
        const hit =
          Math.abs(state.cursor - state.targetCenter) <=
          state.targetWidth * 0.56;
        if (hit) {
          state.progress = Math.min(1, state.progress + 0.33);
          state.pullPulse = 1;
          if (state.progress >= 1) {
            state.phase = "caught";
            state.lastCatch = state.species;
            state.resultTimer = 2.5;
            state.lastFeedback = `Tuyệt vời! Kéo lên được ${state.species?.title || "cá"}!`;
            return { action: "caught", species: state.species };
          }
          state.targetCenter = 0.22 + rng() * 0.56;
          state.lastFeedback = "Cần cong căng dây! Tiếp tục kéo lên!";
          return { action: "hit", progress: state.progress, species: state.species };
        }
        state.progress = Math.max(0.06, state.progress - 0.14);
        state.pullPulse = 0.35;
        state.lastFeedback = "Trượt nhịp! Canh vào ô xanh lá!";
        return { action: "miss", progress: state.progress, species: state.species };
      }
      return { action: "noop" };
    },
    reset() {
      state.phase = "ready";
      state.waitTimer = 0;
      state.biteTimer = 0;
      state.resultTimer = 0;
      state.progress = 0;
      state.pullPulse = 0;
      state.cursor = 0.5;
      state.cursorDir = 1;
      state.targetCenter = 0.5;
      state.species = null;
      state.lastFeedback = "Nhấn Quăng cần để thả câu xuống sông Hương";
    },
  };
  return state;
}

export class RiverActivities {
  constructor(game) {
    this.game = game;
    this.mode = null; // null | "fishing" | "boating" | "cruise"
    this.activeBoatIndex = -1;
    this.fishing = createFishingGameState();
    this.riverScore = 0;
    this.fishCount = 0;
    this.cruiseDistance = 0;
    this.cruiseTracks = CA_HUE_SONGS.slice(0, 4);
    this.cruiseTrackIdx = 0;
    this.cruiseLoopDist = 0;
    this.pendingPrompt = null; // null | { kind: "fishing" | "boat" | "cruise", availableCount }
    this.declinedKind = null;
    this.declinedUntil = -Infinity;
    this.seatPose = null;
    this.returnLandPose = null;
    this.remoteOccupiedBoats = new Set();
    this.nearReturnDock = false;
    this.toastUntil = -Infinity;
    this.ui = null;
    if (typeof document !== "undefined") {
      this.mountUi();
    }
  }

  isActive() {
    return (
      this.mode === "fishing" ||
      this.mode === "boating" ||
      this.mode === "cruise"
    );
  }

  mountUi() {
    const host = document.querySelector("#app");
    if (!host) return;
    const toastHost = document.querySelector("#hud-top-center") || host;

    const utilityHost = document.querySelector(".utility-buttons");
    const iconHost = document.querySelector("#tc-icon-actions") || utilityHost || toastHost;

    const scoreBadge = document.createElement("button");
    scoreBadge.type = "button";
    scoreBadge.id = "river-score-badge";
    scoreBadge.hidden = true;
    scoreBadge.setAttribute("aria-expanded", "false");
    scoreBadge.setAttribute("aria-label", "Điểm câu cá sông Hương: 0 cá · 0đ sông");
    scoreBadge.title = "0 cá · 0đ sông";
    scoreBadge.innerHTML =
      '<span class="river-badge-icon" aria-hidden="true">🎣</span><span class="river-badge-count" id="river-fish-count">0</span><span id="river-score-text">0 cá · 0đ sông</span>';
    if (iconHost === utilityHost) {
      iconHost.prepend(scoreBadge);
    } else {
      iconHost.append(scoreBadge);
    }

    const rewardToast = document.createElement("aside");
    rewardToast.id = "river-reward-toast";
    rewardToast.hidden = true;
    rewardToast.setAttribute("role", "status");
    toastHost.append(rewardToast);

    const promptEl = document.createElement("section");
    promptEl.id = "river-rental-prompt";
    promptEl.hidden = true;
    promptEl.setAttribute("role", "dialog");
    promptEl.setAttribute("aria-live", "polite");
    promptEl.innerHTML = `
      <div class="river-prompt-head">
        <span class="river-prompt-icon" id="river-prompt-icon">🎣</span>
        <div>
          <strong id="river-prompt-title">Thuê cần câu cá</strong>
          <p id="river-prompt-desc"></p>
        </div>
      </div>
      <div class="river-prompt-actions">
        <button type="button" id="river-accept-btn" class="river-btn river-btn-primary">Đồng ý [G]</button>
        <button type="button" id="river-decline-btn" class="river-btn river-btn-ghost">Để sau</button>
      </div>
    `;
    host.append(promptEl);

    const fishingEl = document.createElement("section");
    fishingEl.id = "fishing-minigame";
    fishingEl.hidden = true;
    fishingEl.innerHTML = `
      <div class="fishing-head">
        <div>
          <span class="fishing-kicker">Bờ sông Bia Quốc Học</span>
          <strong>Câu cá sông Hương</strong>
        </div>
        <button type="button" id="fishing-exit-btn" class="river-btn river-btn-ghost">Đứng dậy [Esc]</button>
      </div>
      <div class="fishing-status-row">
        <span id="fishing-phase-badge" class="fishing-phase-badge">Sẵn sàng</span>
        <span class="fishing-sep" aria-hidden="true">·</span>
        <span id="fishing-species-label" class="fishing-species-label">Chưa có cá</span>
      </div>
      <p id="fishing-feedback" class="fishing-feedback"></p>
      <div class="fishing-meter-group">
        <div class="fishing-bar" aria-label="Thanh canh nhịp kéo cần">
          <div id="fishing-sweetspot" class="fishing-sweetspot"></div>
          <div id="fishing-cursor" class="fishing-cursor"></div>
        </div>
        <div class="fishing-progress-track">
          <div id="fishing-progress-fill" class="fishing-progress-fill"></div>
        </div>
      </div>
      <div class="fishing-actions">
        <button type="button" id="fishing-action-btn" class="river-btn river-btn-primary">Quăng cần [Space]</button>
      </div>
    `;
    host.append(fishingEl);

    const boatEl = document.createElement("section");
    boatEl.id = "boat-controls-bar";
    boatEl.hidden = true;
    boatEl.innerHTML = `
      <div class="boat-bar-info">
        <strong id="boat-bar-title">🦢 Đạp vịt sông Hương</strong>
        <span id="boat-bar-sub">0 / 90m (+15đ)</span>
      </div>
      <div class="boat-bar-actions">
        <button type="button" id="cruise-next-song-btn" class="river-btn river-btn-secondary" hidden>♪ Đổi đoạn Hò</button>
        <button type="button" id="boat-return-dock-btn" class="river-btn river-btn-primary" hidden>Trả thuyền tại bến [G]</button>
        <button type="button" id="boat-quick-exit-btn" class="river-btn river-btn-ghost">Lên bờ nhanh</button>
      </div>
    `;
    host.append(boatEl);

    this.ui = {
      scoreBadge,
      fishCountEl: scoreBadge.querySelector("#river-fish-count"),
      scoreText: scoreBadge.querySelector("#river-score-text"),
      rewardToast,
      promptEl,
      promptIcon: promptEl.querySelector("#river-prompt-icon"),
      promptTitle: promptEl.querySelector("#river-prompt-title"),
      promptDesc: promptEl.querySelector("#river-prompt-desc"),
      acceptBtn: promptEl.querySelector("#river-accept-btn"),
      declineBtn: promptEl.querySelector("#river-decline-btn"),
      fishingEl,
      phaseBadge: fishingEl.querySelector("#fishing-phase-badge"),
      speciesLabel: fishingEl.querySelector("#fishing-species-label"),
      feedback: fishingEl.querySelector("#fishing-feedback"),
      sweetspot: fishingEl.querySelector("#fishing-sweetspot"),
      cursor: fishingEl.querySelector("#fishing-cursor"),
      progressFill: fishingEl.querySelector("#fishing-progress-fill"),
      actionBtn: fishingEl.querySelector("#fishing-action-btn"),
      exitFishingBtn: fishingEl.querySelector("#fishing-exit-btn"),
      boatEl,
      boatTitle: boatEl.querySelector("#boat-bar-title"),
      boatSub: boatEl.querySelector("#boat-bar-sub"),
      cruiseNextSongBtn: boatEl.querySelector("#cruise-next-song-btn"),
      boatReturnBtn: boatEl.querySelector("#boat-return-dock-btn"),
      boatQuickExitBtn: boatEl.querySelector("#boat-quick-exit-btn"),
    };

    let collapseTimer = null;
    scoreBadge.addEventListener("click", () => {
      const expanded = scoreBadge.classList.toggle("is-expanded");
      scoreBadge.setAttribute("aria-expanded", String(expanded));
      if (collapseTimer) clearTimeout(collapseTimer);
      if (expanded) {
        collapseTimer = setTimeout(() => {
          scoreBadge.classList.remove("is-expanded");
          scoreBadge.setAttribute("aria-expanded", "false");
        }, 3200);
      }
    });

    bindMultiTouchAction(this.ui.acceptBtn, () => this.acceptPendingPrompt());
    bindMultiTouchAction(this.ui.declineBtn, () => this.declinePendingPrompt());
    bindMultiTouchAction(this.ui.actionBtn, () => this.handleSpaceAction());
    bindMultiTouchAction(this.ui.exitFishingBtn, () => this.exitFishing());
    bindMultiTouchAction(this.ui.cruiseNextSongBtn, () => this.cycleCruiseSong());
    bindMultiTouchAction(this.ui.boatReturnBtn, () =>
      this.mode === "cruise" ? this.exitCruise() : this.exitBoat(true),
    );
    bindMultiTouchAction(this.ui.boatQuickExitBtn, () =>
      this.mode === "cruise" ? this.exitCruise() : this.exitBoat(false),
    );
  }

  getOccupiedBoatSet() {
    const occupied = new Set(this.remoteOccupiedBoats);
    if (this.mode === "boating" && this.activeBoatIndex >= 0) {
      occupied.add(this.activeBoatIndex);
    }
    return occupied;
  }

  syncDockOccupancy() {
    const fp = this.game.world?.fountainPark;
    if (!fp?.setOccupiedBoats) return;
    fp.setOccupiedBoats(this.getOccupiedBoatSet());
  }

  onServerSnapshot(snapshot, selfId) {
    const occupied = new Set();
    const players = snapshot?.players || [];
    this.remoteCruisePoses = players.filter(p=>p.id !== selfId && p.connected && p.ready && p.region === "quoc-hoc" && p.stance === "cruise").map(p=>boatHull(p));
    if(this.game.world?.caHueBoats) this.game.world.caHueBoats.remoteCruisePoses = this.remoteCruisePoses;
    for (const p of players) {
      if (!p || !p.connected || p.region !== "quoc-hoc") continue;
      if (p.id === selfId) {
        if (Number.isFinite(p.riverScore)) {
          this.riverScore = Math.max(this.riverScore, p.riverScore);
        }
        if (Number.isFinite(p.fishCount)) {
          this.fishCount = Math.max(this.fishCount, p.fishCount);
        }
        if (p.stance === "boat" && this.mode === "boating") {
          const srvIdx = cleanBoatIndex(p.boatIndex, "boat");
          if (srvIdx >= 0 && srvIdx !== this.activeBoatIndex) {
            this.activeBoatIndex = srvIdx;
            this.game.bike.setBoat?.(srvIdx);
          }
        }
      } else if (p.stance === "boat") {
        const idx = cleanBoatIndex(p.boatIndex, "boat");
        if (idx >= 0) occupied.add(idx);
      }
    }
    this.remoteOccupiedBoats = occupied;
    this.syncDockOccupancy();
    this.refreshScoreBadge();
  }

  onServerEvent(event) {
    if (!event || event.event !== "river_reward") return;
    if (Number.isFinite(event.riverScore)) this.riverScore = event.riverScore;
    if (Number.isFinite(event.fishCount)) this.fishCount = event.fishCount;
    this.showRewardToast(
      `+${event.points || 0}đ · ${event.label || "Hoạt động sông Hương"}`,
    );
    this.refreshScoreBadge();
  }

  getCruiseAudioSource() {
    const song =
      this.cruiseTracks[this.cruiseTrackIdx % this.cruiseTracks.length] ||
      CA_HUE_SONGS[0];
    return {
      id: "player-dragon-cruise",
      boatIndex: -1,
      song,
    };
  }

  cycleCruiseSong() {
    if (this.mode !== "cruise") return;
    this.cruiseTrackIdx = (this.cruiseTrackIdx + 1) % this.cruiseTracks.length;
    const src = this.getCruiseAudioSource();
    this.game.audio?.setDragonCruiseMode?.(true, src);
    this.showRewardToast(`♪ Đang hát: ${src.song.title}`);
    this.refreshBoatUi();
  }

  findClosestLoopDistance(x, z) {
    const loop = this.game.world?.caHueBoats?.loop;
    if (!loop?.pts?.length) return 0;
    let bestI = 0;
    let bestD = Infinity;
    for (let i = 0; i < loop.pts.length; i++) {
      const p = loop.pts[i];
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < bestD) {
        bestD = d;
        bestI = i;
      }
    }
    return loop.arc[bestI] || 0;
  }

  isPointOnLand(x, z, isCruise = false) {
    const world = this.game?.world;
    if (!world) return false;
    if (world.region?.id && world.region.id !== "quoc-hoc") return true;
    if (Array.isArray(world.riverRings) && world.riverRings.length > 0) {
      if (!world.riverRings.some((r) => inside({ x, z }, r))) return true;
    }
    const y = this.game?.bike?.position?.y;
    if (typeof world.canRide === "function" && world.canRide(x, z, y) === true) {
      const waterOk = isCruise
        ? (world.canCruiseAt?.(x, z) ?? world.canBoat?.(x, z, -2))
        : world.canBoat?.(x, z, this.activeBoatIndex);
      if (!waterOk) return true;
    }
    return false;
  }

  restoreOnlineBoat(player) {
    if (
      !player ||
      player.region !== "quoc-hoc" ||
      player.stance !== "boat" ||
      !Number.isFinite(player.x) ||
      !Number.isFinite(player.z)
    ) {
      this.reset();
      return false;
    }
    const idx = cleanBoatIndex(player.boatIndex, "boat");
    if (idx < 0 || this.isPointOnLand(player.x, player.z, false)) {
      this.reset();
      return false;
    }
    const dock = this.game.world?.fountainPark?.pedalDock;
    this.mode = "boating";
    this.activeBoatIndex = idx;
    this.returnLandPose = dock?.pierReturnPos
      ? { ...dock.pierReturnPos, heading: this.game.bike.motion.heading }
      : { x: 480, z: -498, y: 0.24, heading: 0 };
    this.game.bike.setActivityStance("boat", { boatIndex: idx });
    this.syncDockOccupancy();
    this.game.syncMode?.();
    this.refreshPanels();
    return true;
  }

  restoreOnlineCruise(player) {
    if (
      !player ||
      player.region !== "quoc-hoc" ||
      player.stance !== "cruise" ||
      !Number.isFinite(player.x) ||
      !Number.isFinite(player.z)
    ) {
      this.reset();
      return false;
    }
    const px = player.x;
    const pz = player.z;
    if (this.isPointOnLand(px, pz, true)) {
      this.reset();
      return false;
    }
    const dock = this.game.world?.fireflyPark?.dragonDock;
    this.mode = "cruise";
    this.activeBoatIndex = -1;
    this.returnLandPose = dock?.pierReturnPos
      ? { ...dock.pierReturnPos, heading: this.game.bike.motion.heading }
      : { x: 570.96, z: -629.48, y: 0.24, heading: 0 };
    const h = Number.isFinite(player.heading)
      ? player.heading
      : dock?.dockWaterPos?.heading || 0;
    this.cruiseLoopDist = this.findClosestLoopDistance(px, pz);
    dock?.setCruiseActive?.(true);
    this.game.bike.setActivityStance("cruise");
    this.game.world?.caHueBoats?.setExternalCruisePose?.({
      x: px,
      z: pz,
      tx: Math.sin(h),
      tz: Math.cos(h),
    });
    this.game.audio?.setDragonCruiseMode?.(true, this.getCruiseAudioSource());
    this.game.syncMode?.();
    this.refreshPanels();
    return true;
  }

  handleServerRejectBoat(pose) {
    if (this.mode !== "boating" && this.mode !== "cruise") return;
    const wasCruise = this.mode === "cruise";
    this.mode = null;
    this.activeBoatIndex = -1;
    if (wasCruise) {
      this.game.world?.fireflyPark?.dragonDock?.setCruiseActive?.(false);
      this.game.world?.caHueBoats?.setExternalCruisePose?.(null);
      this.game.audio?.setDragonCruiseMode?.(false);
    }
    this.game.bike.setActivityStance(null);
    if (Number.isFinite(pose?.x) && Number.isFinite(pose?.z)) {
      this.game.bike.position.set(
        pose.x,
        this.game.world.groundAt(pose.x, pose.z, pose.y),
        pose.z,
      );
    }
    this.syncDockOccupancy();
    this.game.syncMode?.();
    this.refreshPanels();
  }

  findAvailableBoatIndex(nearPos) {
    const dock = this.game.world?.fountainPark?.pedalDock;
    const boats = dock?.boats || [];
    const occupied = this.remoteOccupiedBoats;
    let bestIdx = -1;
    let bestDist = Infinity;
    for (const b of boats) {
      if (occupied.has(b.index)) continue;
      const d = nearPos
        ? Math.hypot(nearPos.x - b.x, nearPos.z - b.z)
        : 0;
      if (d < bestDist) {
        bestDist = d;
        bestIdx = b.index;
      }
    }
    return bestIdx;
  }

  getAvailableBoatCount() {
    const dock = this.game.world?.fountainPark?.pedalDock;
    const total = dock?.boats?.length || 6;
    return Math.max(0, total - this.remoteOccupiedBoats.size);
  }

  detectNearbyRental() {
    if (this.game.binoculars?.isActive?.()) return null;
    const world = this.game.world;
    if (!world || world.region?.id !== "quoc-hoc") return null;
    const pos = this.game.bike.position;

    const fishSpot = world.biaPark?.fishingSpot;
    if (fishSpot) {
      const distVendor = Math.hypot(
        pos.x - fishSpot.vendorPos.x,
        pos.z - fishSpot.vendorPos.z,
      );
      if (
        distVendor <= 5.5 ||
        fishSpot.isNearDeckEdge?.(pos.x, pos.z, 4.2)
      ) {
        return { kind: "fishing" };
      }
    }

    const dragonDock = world.fireflyPark?.dragonDock;
    if (dragonDock) {
      const distVendor = Math.hypot(
        pos.x - dragonDock.vendorPos.x,
        pos.z - dragonDock.vendorPos.z,
      );
      const distPier = Math.hypot(
        pos.x - dragonDock.pierReturnPos.x,
        pos.z - dragonDock.pierReturnPos.z,
      );
      const distBoat = Math.hypot(
        pos.x - dragonDock.dockWaterPos.x,
        pos.z - dragonDock.dockWaterPos.z,
      );
      if (distVendor <= 10.5 || distPier <= 8.5 || distBoat <= 11.5) {
        return { kind: "cruise" };
      }
    }

    const dock = world.fountainPark?.pedalDock;
    if (dock) {
      const distVendor = Math.hypot(
        pos.x - dock.vendorPos.x,
        pos.z - dock.vendorPos.z,
      );
      const distPier = Math.hypot(
        pos.x - dock.pierReturnPos.x,
        pos.z - dock.pierReturnPos.z,
      );
      const nearAnyBoat = dock.boats?.some(
        (b) => Math.hypot(pos.x - b.x, pos.z - b.z) <= 6.8,
      );
      if (distVendor <= 7.2 || distPier <= 5.8 || nearAnyBoat) {
        return {
          kind: "boat",
          availableCount: this.getAvailableBoatCount(),
        };
      }
    }
    return null;
  }

  acceptPendingPrompt() {
    if (!this.pendingPrompt) return false;
    const kind = this.pendingPrompt.kind;
    this.pendingPrompt = null;
    if (kind === "fishing") return this.enterFishing();
    if (kind === "cruise") return this.enterCruise();
    if (kind === "boat") return this.enterBoat();
    return false;
  }

  declinePendingPrompt() {
    if (!this.pendingPrompt) return;
    this.declinedKind = this.pendingPrompt.kind;
    this.declinedUntil = (this.game.elapsed || 0) + 8;
    this.pendingPrompt = null;
    this.refreshPanels();
  }

  enterFishing() {
    const fishSpot = this.game.world?.biaPark?.fishingSpot;
    if (!fishSpot) return false;
    const bike = this.game.bike;
    this.returnLandPose = {
      x: bike.position.x,
      y: bike.position.y,
      z: bike.position.z,
      heading: bike.motion.heading,
    };
    const seat = fishSpot.seatAtWorld(bike.position.x, bike.position.z);
    this.seatPose = seat;
    this.mode = "fishing";
    this.fishing.reset();
    bike.position.set(seat.x, seat.y, seat.z);
    bike.motion.heading = seat.heading;
    bike.rotation.y = seat.heading;
    bike.motion.speed = 0;
    bike.motion.lean = 0;
    bike.setActivityStance("fish", {
      fishState: { phase: this.fishing.phase, speciesId: null, resultTimer: 0 },
    });
    fishSpot.setFishingActive?.(true, seat);
    this.game.audio?.setFishingMode?.(true);
    this.game.cameraYaw = seat.heading;
    this.game.input?.reset?.();
    this.game.syncMode?.();
    this.refreshPanels();
    return true;
  }

  exitFishing() {
    if (this.mode !== "fishing") return false;
    this.mode = null;
    this.fishing.reset();
    this.game.world?.biaPark?.fishingSpot?.setFishingActive?.(false);
    this.game.audio?.setFishingMode?.(false);
    const bike = this.game.bike;
    bike.setActivityStance(null);
    if (this.seatPose) {
      // Step 1.2m back inland on deck from the rim so the player never stays on water edge
      const backX =
        this.seatPose.x - Math.sin(this.seatPose.heading) * 1.3;
      const backZ =
        this.seatPose.z - Math.cos(this.seatPose.heading) * 1.3;
      if (this.game.world?.canRide?.(backX, backZ, this.seatPose.y)) {
        bike.position.set(
          backX,
          this.game.world.groundAt(backX, backZ, this.seatPose.y),
          backZ,
        );
      } else if (this.returnLandPose) {
        bike.position.set(
          this.returnLandPose.x,
          this.returnLandPose.y,
          this.returnLandPose.z,
        );
      }
    }
    this.seatPose = null;
    this.declinedKind = "fishing";
    this.declinedUntil = (this.game.elapsed || 0) + 4;
    this.game.syncMode?.();
    this.refreshPanels();
    return true;
  }

  findSafeBoatSpawn(spec, dock, boatIndex) {
    const world = this.game.world;
    const launchHeading = spec.launchHeading ?? dock.dockWaterPos.heading;
    const candidates = [
      { x: spec.x, z: spec.z, heading: launchHeading },
      {
        x: spec.x + Math.sin(launchHeading) * 1.6,
        z: spec.z + Math.cos(launchHeading) * 1.6,
        heading: launchHeading,
      },
      {
        x: dock.dockWaterPos.x,
        z: dock.dockWaterPos.z,
        heading: dock.dockWaterPos.heading,
      },
    ];
    for (let step = 1; step <= 6; step++) {
      const dist = step * 1.4;
      candidates.push({
        x: dock.dockWaterPos.x + Math.sin(dock.dockWaterPos.heading) * dist,
        z: dock.dockWaterPos.z + Math.cos(dock.dockWaterPos.heading) * dist,
        heading: dock.dockWaterPos.heading,
      });
    }
    for (const c of candidates) {
      if (world?.canBoat?.(c.x, c.z, boatIndex)) return c;
    }
    return {
      x: dock.dockWaterPos.x,
      z: dock.dockWaterPos.z,
      heading: dock.dockWaterPos.heading,
    };
  }

  enterBoat() {
    const dock = this.game.world?.fountainPark?.pedalDock;
    if (!dock) return false;
    const idx = this.findAvailableBoatIndex(this.game.bike.position);
    if (idx < 0) {
      this.showRewardToast("Hiện cả 6 thuyền vịt đều đang có người đạp!");
      return false;
    }
    const spec = dock.boats[idx];
    const spawn = this.findSafeBoatSpawn(spec, dock, idx);
    this.returnLandPose = {
      ...dock.pierReturnPos,
      heading: this.game.bike.motion.heading,
    };
    this.mode = "boating";
    this.activeBoatIndex = idx;
    this.cruiseDistance = 0;
    this.nearReturnDock = false;
    const bike = this.game.bike;
    bike.position.set(
      spawn.x,
      this.game.world.riverSurfaceAt?.(spawn.x, spawn.z, this.game.elapsed || 0) ??
        0.03,
      spawn.z,
    );
    bike.motion.heading = spawn.heading;
    bike.rotation.y = spawn.heading;
    bike.motion.speed = 0;
    bike.motion.lean = 0;
    bike.setActivityStance("boat", { boatIndex: idx });
    this.game.cameraYaw = spawn.heading;
    this.game.input?.reset?.();
    this.syncDockOccupancy();
    this.game.audio?.playBoatBell?.();
    this.game.syncMode?.();
    this.refreshPanels();
    return true;
  }

  exitBoat(requireDockCheck = false) {
    if (this.mode !== "boating") return false;
    if (requireDockCheck && !this.nearReturnDock) return false;
    const dock = this.game.world?.fountainPark?.pedalDock;
    const land = this.findDisembarkPose(dock);
    if (!land) {
      this.showRewardToast("Chưa có chỗ lên bờ an toàn, bạn thử lại một chút nhé!");
      return false;
    }
    this.mode = null;
    this.activeBoatIndex = -1;
    this.nearReturnDock = false;
    const bike = this.game.bike;
    bike.setActivityStance(null);
    if (land) {
      const y = this.game.world?.groundAt?.(land.x, land.z, land.y) ?? land.y ?? 0.22;
      bike.position.set(land.x, y, land.z);
      bike.motion.heading = land.heading;
      bike.rotation.set(0, land.heading, 0);
      bike.motion.lean = 0;
      bike.motion.speed = 0;
    }
    this.game.auto = false;
    this.game.input?.reset?.();
    this.game.cameraYaw = land.heading;
    this.declinedKind = "boat";
    this.declinedUntil = (this.game.elapsed || 0) + 4;
    this.syncDockOccupancy();
    this.game.syncMode?.();
    this.refreshPanels();
    return true;
  }

  findSafeCruiseSpawn(dock) {
    const world = this.game.world;
    const caHue = world?.caHueBoats;
    const base = dock.dockWaterPos;
    const blockers = [
      ...(caHue?.boats || []),
      ...(this.remoteCruisePoses || []),
    ];
    const piers = [
      ...(world?.phuXuanBridge?.piers || []),
      ...(world?.truongTienBridge?.piers || []),
    ];
    const isClear = (cand) => {
      if (!(world?.canCruiseAt?.(cand.x, cand.z) ?? world?.canBoat?.(cand.x, cand.z, -2) ?? true)) {
        return false;
      }
      const hull = boatHull(cand);
      if (blockers.some((other) => boatHullsOverlap(hull, boatHull(other)))) {
        return false;
      }
      for (const pier of piers) {
        if (
          boatHullsOverlap(
            hull,
            boatHull(
              { x: pier.x, z: pier.z, tx: pier.nx, tz: pier.nz },
              pier.halfLen || 10,
              pier.halfWidth || 2.5,
            ),
          )
        ) {
          return false;
        }
      }
      return true;
    };

    const baseDist = caHue?.loop?.total
      ? this.findClosestLoopDistance(base.x, base.z)
      : 0;
    const candidates = [{ ...base, loopDist: (baseDist + 12) % (caHue?.loop?.total || 1) }];
    if (caHue?.loop?.total && typeof caHue.sampleLoop === "function") {
      for (const offset of [0, 12, -12, 24, -24, 36, -36, 48]) {
        const sample = caHue.sampleLoop(baseDist + offset);
        candidates.push({
          x: sample.x,
          z: sample.z,
          y: 0.03,
          heading: Math.atan2(sample.tx, sample.tz),
          loopDist: (baseDist + offset + 12 + caHue.loop.total) % caHue.loop.total,
        });
      }
    }
    for (const c of candidates) {
      if (isClear(c)) return c;
    }
    // Only reject if another online player's cruise boat is occupying every nearby slot
    const remoteOccupied = (this.remoteCruisePoses || []).some((other) =>
      boatHullsOverlap(boatHull(base), boatHull(other)),
    );
    return remoteOccupied ? null : candidates[0];
  }

  enterCruise() {
    const dock = this.game.world?.fireflyPark?.dragonDock;
    if (!dock) return false;
    const spawn = this.findSafeCruiseSpawn(dock);
    if (!spawn) {
      this.showRewardToast("Thuyền trước đang rời bến, bạn chờ một chút nhé!");
      return false;
    }
    this.declinedKind = null;
    this.declinedUntil = 0;
    this.pendingPrompt = null;
    this.returnLandPose = {
      ...dock.pierReturnPos,
      heading: this.game.bike.motion.heading,
    };
    this.mode = "cruise";
    this.activeBoatIndex = -1;
    this.cruiseDistance = 0;
    this.nearReturnDock = false;
    const loopTotal = this.game.world?.caHueBoats?.loop?.total || 1;
    this.cruiseLoopDist =
      Number.isFinite(spawn.loopDist)
        ? spawn.loopDist
        : (this.findClosestLoopDistance(spawn.x, spawn.z) + 12) % loopTotal;

    const bike = this.game.bike;
    bike.position.set(
      spawn.x,
      this.game.world.riverSurfaceAt?.(spawn.x, spawn.z, this.game.elapsed || 0) ??
        0.03,
      spawn.z,
    );
    bike.motion.heading = spawn.heading;
    bike.rotation.set(0, spawn.heading, 0);
    bike.motion.speed = 2.8;
    bike.motion.lean = 0;
    dock.setCruiseActive?.(true);
    bike.setActivityStance("cruise");
    this.game.world?.caHueBoats?.setExternalCruisePose?.({
      x: spawn.x,
      z: spawn.z,
      tx: Math.sin(spawn.heading),
      tz: Math.cos(spawn.heading),
    });
    this.game.cameraYaw = spawn.heading;
    this.game.input?.reset?.();
    void this.game.audio?.tryUnlock?.();
    this.game.audio?.playBoatBell?.();
    this.game.audio?.setDragonCruiseMode?.(true, this.getCruiseAudioSource());
    this.game.syncMode?.();
    this.refreshPanels();
    return true;
  }

  exitCruise() {
    if (this.mode !== "cruise") return false;
    const dock = this.game.world?.fireflyPark?.dragonDock;
    const land = this.findDisembarkPose(dock);
    if (!land) {
      this.showRewardToast("Chưa có chỗ lên bờ an toàn, bạn thử lại một chút nhé!");
      return false;
    }
    this.mode = null;
    this.nearReturnDock = false;
    dock?.setCruiseActive?.(false);
    this.game.world?.caHueBoats?.setExternalCruisePose?.(null);
    this.game.audio?.setDragonCruiseMode?.(false);
    const bike = this.game.bike;
    bike.setActivityStance(null);
    if (land) {
      const y =
        this.game.world?.groundAt?.(land.x, land.z, land.y) ?? land.y ?? 0.22;
      bike.position.set(land.x, y, land.z);
      bike.motion.heading = land.heading;
      bike.rotation.set(0, land.heading, 0);
      bike.motion.lean = 0;
      bike.motion.speed = 0;
    }
    this.game.auto = false;
    this.game.input?.reset?.();
    this.game.cameraYaw = land.heading;
    this.declinedKind = null;
    this.declinedUntil = 0;
    this.pendingPrompt = null;
    this.syncDockOccupancy();
    this.game.syncMode?.();
    this.refreshPanels();
    return true;
  }

  findDisembarkPose(dock) {
    const world = this.game.world;
    const pier = dock?.pierReturnPos || this.returnLandPose;
    const shore = dock?.vendorPos || this.returnLandPose || pier;
    if (!shore || !pier) return null;
    const heading = Math.atan2(shore.x - pier.x, shore.z - pier.z);
    const hx = Math.sin(heading),
      hz = Math.cos(heading);
    // Return to the promenade, with room to walk inland. The old pier point
    // faced back into the river and could strand the rider between railings.
    for (const radius of [1.5, 3, 4.5, 6, 0]) {
      for (let i = 0; i < 12; i++) {
        const angle = heading + (i * Math.PI) / 6;
        const x = shore.x + Math.sin(angle) * radius,
          z = shore.z + Math.cos(angle) * radius;
        const y = world?.groundAt?.(x, z, shore.y) ?? shore.y ?? 0.36;
        if (!Number.isFinite(y)) continue;
        const points = [
          [0, 0],
          [0.4, 0],
          [-0.4, 0],
          [0, 0.4],
          [0, -0.4],
          [hx * 0.8, hz * 0.8],
          [hx * 1.5, hz * 1.5],
        ];
        if (points.every(([dx, dz]) => world?.canRide?.(x + dx, z + dz, y) ?? true))
          return { x, z, y, heading };
      }
    }
    for (const fallback of [
      { x: shore.x + hx * 1.6, z: shore.z + hz * 1.6, refY: shore.y ?? 0.36 },
      { x: shore.x, z: shore.z, refY: shore.y ?? 0.36 },
      { x: pier.x, z: pier.z, refY: pier.y ?? 0.28 },
    ]) {
      const y = world?.groundAt?.(fallback.x, fallback.z, fallback.refY) ?? fallback.refY;
      if (world?.canRide?.(fallback.x, fallback.z, y) !== false) {
        return { x: fallback.x, z: fallback.z, y, heading };
      }
    }
    return {
      x: shore.x,
      z: shore.z,
      y: world?.groundAt?.(shore.x, shore.z, shore.y) ?? shore.y ?? 0.36,
      heading,
    };
  }

  handleKeyG() {
    if (this.game.cafeLounge?.isActive?.() || this.game.binoculars?.isActive?.()) return false;
    if (this.pendingPrompt) {
      return this.acceptPendingPrompt();
    }
    if (!this.mode) {
      const near = this.detectNearbyRental();
      if (near) {
        this.pendingPrompt = near;
        return this.acceptPendingPrompt();
      }
    }
    if (this.mode === "boating" && this.nearReturnDock) {
      return this.exitBoat(true);
    }
    if (this.mode === "cruise" && this.nearReturnDock) {
      return this.exitCruise();
    }
    return false;
  }

  handleSpaceAction() {
    if (this.mode !== "fishing") return false;
    const res = this.fishing.pullReel();
    const pullWeight = (res.species || this.fishing.species)?.pullWeight || 0.9;
    if (res.action === "cast") {
      this.game.audio?.playWaterSplash?.(0.9);
    } else if (res.action === "hooked") {
      this.game.audio?.playReelPull?.(pullWeight, true);
      this.game.audio?.playWaterSplash?.(pullWeight);
    } else if (res.action === "hit") {
      this.game.audio?.playReelPull?.(pullWeight, true);
    } else if (res.action === "miss") {
      this.game.audio?.playReelPull?.(pullWeight * 0.55, false);
    } else if (res.action === "caught") {
      this.game.audio?.playFishCatchFanfare?.(res.species?.id);
      this.awardFishCatch(res.species);
    }
    this.refreshFishingUi();
    return true;
  }

  handleEscape() {
    if (this.mode === "fishing") {
      return this.exitFishing();
    }
    if (this.mode === "cruise") {
      return this.exitCruise();
    }
    if (this.pendingPrompt) {
      this.declinePendingPrompt();
      return true;
    }
    return false;
  }

  awardFishCatch(species) {
    const spec = species || FISH_SPECIES[0];
    this.fishCount += 1;
    this.riverScore += spec.points;
    const isBigFish =
      spec.id === "ca-koi" || spec.id === "ca-chep" || spec.id === "ca-ro-phi";
    this.showRewardToast(
      isBigFish
        ? `CÁ TO! +${spec.points}đ · Kéo được ${spec.title}!`
        : `+${spec.points}đ · Bắt được ${spec.title}!`,
    );
    this.refreshScoreBadge();
    if (this.game.online) {
      this.game.online.sendModeAction("river_reward", {
        kind: "fish_catch",
        speciesId: spec.id,
      });
    } else {
      const expGain = Math.min(50, Math.round(15 + spec.points * 0.4));
      const coinsGain = Math.min(15, Math.max(5, Math.round(spec.points * 0.15)));
      this.game.handleLocalProgressionGain?.({
        exp: expGain,
        coins: coinsGain,
        source: "river_fish",
        label: spec.title,
      });
    }
  }

  awardBoatCruise(label = "Du ngoạn trên sông Hương!") {
    this.riverScore += 15;
    this.showRewardToast(`+15đ · ${label}`);
    this.game.audio?.playBoatBell?.();
    this.refreshScoreBadge();
    if (this.game.online) {
      this.game.online.sendModeAction("river_reward", {
        kind: "boat_cruise",
      });
    } else {
      this.game.handleLocalProgressionGain?.({
        exp: 15,
        coins: 5,
        source: "river_cruise",
        label: "Du ngoạn sông Hương",
      });
    }
  }

  stepPhysics(dt, { throttle = 0, steer = 0, brake = false, speedMultiplier = 1 } = {}) {
    const bike = this.game.bike;
    if (this.mode === "fishing") {
      if (this.seatPose) {
        bike.position.set(this.seatPose.x, this.seatPose.y, this.seatPose.z);
        bike.motion.heading = this.seatPose.heading;
        bike.rotation.y = this.seatPose.heading;
        bike.rotation.z = 0;
      }
      bike.motion.speed = 0;
      const fishState = {
        phase: this.fishing.phase,
        speciesId:
          this.fishing.phase === "caught"
            ? this.fishing.lastCatch?.id || this.fishing.species?.id || null
            : this.fishing.species?.id || null,
        resultTimer: this.fishing.resultTimer || 0,
        pullPulse: this.fishing.pullPulse || 0,
      };
      bike.fishState = fishState;
      bike.update(dt, 0, 0, false, {
        stance: "fish",
        poseOnly: true,
        fishState,
      });
      return true;
    }

    if (this.mode === "boating") {
      if (this.isPointOnLand(bike.position.x, bike.position.z, false)) {
        this.reset();
        return false;
      }
      const world = this.game.world;
      const maxFwd = 6.8 * speedMultiplier;
      const maxRev = -2.2;
      let speed = bike.motion.speed || 0;
      if (brake) {
        const drop = Math.min(Math.abs(speed), 8.0 * dt);
        speed -= Math.sign(speed) * drop;
      } else if (Math.abs(throttle) > 0.05) {
        const target = throttle > 0 ? maxFwd * throttle : Math.abs(maxRev) * throttle;
        const accel = throttle > 0 ? 5.8 * speedMultiplier : 4.2;
        speed += Math.sign(target - speed) * Math.min(Math.abs(target - speed), accel * dt);
      } else {
        const drag = Math.min(Math.abs(speed), 2.4 * dt);
        speed -= Math.sign(speed) * drag;
      }
      speed = Math.max(maxRev, Math.min(maxFwd, speed));

      const turnSign = speed < -0.25 ? -1 : 1;
      const heading = wrapAngle(
        bike.motion.heading + steer * 1.65 * turnSign * dt,
      );
      bike.motion.heading = heading;
      bike.motion.speed = speed;
      bike.motion.steering = steer;
      bike.motion.lean =
        -steer * 0.08 +
        Math.sin((this.game.elapsed || 0) * 2.1 + this.activeBoatIndex) * 0.032;

      const oldX = bike.position.x;
      const oldZ = bike.position.z;
      const nextX = oldX + Math.sin(heading) * speed * dt;
      const nextZ = oldZ + Math.cos(heading) * speed * dt;

      if (world?.canBoat?.(nextX, nextZ, this.activeBoatIndex)) {
        bike.position.x = nextX;
        bike.position.z = nextZ;
      } else if (world?.canBoat?.(nextX, oldZ, this.activeBoatIndex)) {
        bike.position.x = nextX;
        bike.position.z = oldZ;
        bike.motion.speed *= 0.72;
      } else if (world?.canBoat?.(oldX, nextZ, this.activeBoatIndex)) {
        bike.position.x = oldX;
        bike.position.z = nextZ;
        bike.motion.speed *= 0.72;
      } else {
        bike.position.x = oldX;
        bike.position.z = oldZ;
        bike.motion.speed = 0;
      }

      bike.position.y =
        world?.riverSurfaceAt?.(
          bike.position.x,
          bike.position.z,
          this.game.elapsed || 0,
        ) ?? 0.03;
      bike.rotation.y = heading;
      bike.rotation.z = bike.motion.lean;

      bike.update(dt, throttle, steer, brake, {
        stance: "boat",
        boatIndex: this.activeBoatIndex,
        poseOnly: true,
      });

      const moved = Math.hypot(bike.position.x - oldX, bike.position.z - oldZ);
      if (moved > 0 && moved < 2.0) {
        this.cruiseDistance += moved;
        if (this.cruiseDistance >= 90) {
          this.cruiseDistance -= 90;
          this.awardBoatCruise();
        }
      }
      return true;
    }

    if (this.mode === "cruise") {
      if (this.isPointOnLand(bike.position.x, bike.position.z, true)) {
        this.reset();
        return false;
      }
      const world = this.game.world;
      const caHue = world?.caHueBoats;
      const oldX = bike.position.x;
      const oldZ = bike.position.z;
      let heading = bike.motion.heading || 0;
      let hx = Math.sin(heading);
      let hz = Math.cos(heading);

      let targetPose = {
        x: oldX + hx * 18,
        z: oldZ + hz * 18,
        tx: hx,
        tz: hz,
      };
      if (caHue?.loop?.total) {
        for (let iter = 0; iter < 5; iter++) {
          const probe = caHue.sampleLoop(this.cruiseLoopDist + 16);
          const pdx = probe.x - oldX;
          const pdz = probe.z - oldZ;
          const distToProbe = Math.hypot(pdx, pdz);
          const aheadDot = pdx * probe.tx + pdz * probe.tz;
          if (distToProbe < 14 || aheadDot < 9) {
            this.cruiseLoopDist =
              (this.cruiseLoopDist + 5) % caHue.loop.total;
          } else {
            break;
          }
        }
        targetPose = caHue.sampleLoop(this.cruiseLoopDist + 18);
      }

      // Avoid all ambient dragon boats, moored bridge boats, bridge piers, and swan boats
      let avoidOffset = 0;
      let speedScale = 1.0;
      if (caHue?.boats?.length) {
        for (const other of caHue.boats) {
          const dx = other.x - oldX;
          const dz = other.z - oldZ;
          const dist = Math.hypot(dx, dz);
          if (dist > 34) continue;
          const fwd = dx * hx + dz * hz;
          const lat = -dx * hz + dz * hx;
          if (fwd > -6 && fwd < 26 && Math.abs(lat) < 9.0) {
            const awaySign = lat >= 0 ? -1 : 1;
            const urgency = Math.max(0, 1 - dist / 28);
            avoidOffset += awaySign * (6.2 + urgency * 4.2);
            if (fwd > 0 && Math.abs(lat) < 6.4) {
              speedScale = Math.min(speedScale, dist < 15.0 ? 0.16 : 0.62);
            }
          } else if (dist < 16.0) {
            const awaySign = lat >= 0 ? -1 : 1;
            avoidOffset += awaySign * 7.2;
            speedScale = Math.min(speedScale, 0.4);
          }
        }
      }
      for (const moored of world?.truongTienBridge?.mooredBoats || []) {
        const dx = moored.x - oldX;
        const dz = moored.z - oldZ;
        const dist = Math.hypot(dx, dz);
        if (dist > 28) continue;
        const fwd = dx * hx + dz * hz;
        const lat = -dx * hz + dz * hx;
        if (fwd > -4 && fwd < 24 && Math.abs(lat) < 11.5) {
          const awaySign = lat >= 0 ? -1 : 1;
          avoidOffset += awaySign * (8.0 + Math.max(0, 1 - dist / 26) * 4.0);
        } else if (dist < 15.5) {
          const awaySign = lat >= 0 ? -1 : 1;
          avoidOffset += awaySign * 8.5;
        }
      }
      for (const pier of [
        ...(world?.phuXuanBridge?.piers || []),
        ...(world?.truongTienBridge?.piers || []),
      ]) {
        const dx = pier.x - oldX;
        const dz = pier.z - oldZ;
        const dist = Math.hypot(dx, dz);
        if (dist > 32) continue;
        const fwd = dx * hx + dz * hz;
        const lat = -dx * hz + dz * hx;
        const alongT = (oldX - pier.x) * pier.tx + (oldZ - pier.z) * pier.tz;
        if (fwd > -6 && fwd < 28 && Math.abs(lat) < 11.5) {
          const awaySign = lat >= 0 ? -1 : 1;
          avoidOffset += awaySign * 9.5;
        } else if (dist < (pier.halfLen || 10) + 10.5 && Math.abs(alongT) < (pier.halfWidth || 2.5) + 8.5) {
          const awaySign = lat >= 0 ? -1 : 1;
          avoidOffset += awaySign * 9.5;
        }
      }
      for (const sb of world?.ambientSwanBoats?.boats || []) {
        const dx = sb.x - oldX;
        const dz = sb.z - oldZ;
        const dist = Math.hypot(dx, dz);
        if (dist < 16) {
          const lat = -dx * hz + dz * hx;
          avoidOffset += (lat >= 0 ? -1 : 1) * 5.5;
        }
      }
      avoidOffset = Math.max(-12.5, Math.min(12.5, avoidOffset));

      let steerX = targetPose.x + -targetPose.tz * avoidOffset;
      let steerZ = targetPose.z + targetPose.tx * avoidOffset;
      const canAim =
        world?.canCruiseAt?.(steerX, steerZ) ??
        world?.canBoat?.(steerX, steerZ, -2) ??
        true;
      if (!canAim) {
        steerX = targetPose.x;
        steerZ = targetPose.z;
      }

      const desiredHeading = Math.atan2(steerX - oldX, steerZ - oldZ);
      const angleDiff = wrapAngle(desiredHeading - heading);
      const maxTurn = 1.25 * dt;
      heading = wrapAngle(
        heading + Math.max(-maxTurn, Math.min(maxTurn, angleDiff)),
      );
      hx = Math.sin(heading);
      hz = Math.cos(heading);

      const targetSpeed = 3.65 * speedScale;
      const curSpeed = Number.isFinite(bike.motion.speed)
        ? bike.motion.speed
        : targetSpeed;
      const speed =
        curSpeed + (targetSpeed - curSpeed) * (1 - Math.exp(-3.2 * dt));

      const canAt = (px, pz, h = heading) => {
        if (!(world?.canCruiseAt?.(px,pz) ?? world?.canBoat?.(px,pz,-2) ?? true)) return false;
        const hull=boatHull({x:px,z:pz,heading:h});
        if ([...(caHue?.boats || []),...(this.remoteCruisePoses || [])].some(other=>boatHullsOverlap(hull,boatHull(other))))return false;
        for(const pier of [...(world?.phuXuanBridge?.piers||[]),...(world?.truongTienBridge?.piers||[])]){
          if(boatHullsOverlap(hull,boatHull({x:pier.x,z:pier.z,tx:pier.nx,tz:pier.nz},pier.halfLen||10,pier.halfWidth||2.5)))return false;
        }
        return true;
      };
      let chosenX = oldX + hx * speed * dt;
      let chosenZ = oldZ + hz * speed * dt;
      if (!canAt(chosenX, chosenZ)) {
        let found = false;
        for (const offsetRad of [0.28, -0.28, 0.56, -0.56, 0.9, -0.9, 1.3, -1.3]) {
          const testH = wrapAngle(heading + offsetRad);
          const tx = oldX + Math.sin(testH) * speed * dt;
          const tz = oldZ + Math.cos(testH) * speed * dt;
          if (canAt(tx, tz, testH)) {
            heading = testH;
            hx = Math.sin(heading);
            hz = Math.cos(heading);
            chosenX = tx;
            chosenZ = tz;
            found = true;
            break;
          }
        }
        if (!found) {
          chosenX = oldX;
          chosenZ = oldZ;
          heading = bike.motion.heading;
          hx = Math.sin(heading);
          hz = Math.cos(heading);
        }
      }
      bike.position.x = chosenX;
      bike.position.z = chosenZ;

      const tNow = this.game.elapsed || 0;
      bike.position.y =
        world?.riverSurfaceAt?.(bike.position.x, bike.position.z, tNow) ?? 0.03;
      bike.motion.heading = heading;
      bike.motion.speed = chosenX === oldX && chosenZ === oldZ ? 0 : speed;
      bike.motion.steering = Math.max(-1, Math.min(1, angleDiff));
      bike.motion.lean =
        -Math.max(-0.5, Math.min(0.5, angleDiff)) * 0.05 +
        Math.sin(tNow * 1.45) * 0.022;
      bike.rotation.y = heading;
      bike.rotation.z = bike.motion.lean;

      caHue?.setExternalCruisePose?.({
        x: bike.position.x,
        z: bike.position.z,
        tx: hx,
        tz: hz,
      });

      bike.update(dt, 0, 0, false, {
        stance: "cruise",
        poseOnly: true,
      });

      const moved = Math.hypot(bike.position.x - oldX, bike.position.z - oldZ);
      if (moved > 0 && moved < 2.0) {
        this.cruiseDistance += moved;
        if (this.cruiseDistance >= 90) {
          this.cruiseDistance -= 90;
          this.awardBoatCruise("Du ngoạn thuyền rồng Ca Huế!");
        }
      }
      return true;
    }

    return false;
  }

  update(dt, elapsed) {
    if (this.ui?.rewardToast && elapsed > this.toastUntil) {
      this.ui.rewardToast.hidden = true;
    }
    this.syncDockOccupancy();

    if (this.mode === "fishing") {
      const ev = this.fishing.step(dt);
      if (ev.bitten) this.game.audio?.playFishBiteAlert?.();
      if (ev.escaped) this.game.audio?.playWaterSplash?.();
      this.refreshFishingUi();
      return;
    }

    if (this.mode === "boating") {
      const dock = this.game.world?.fountainPark?.pedalDock;
      if (dock) {
        const d = Math.hypot(
          this.game.bike.position.x - dock.pierReturnPos.x,
          this.game.bike.position.z - dock.pierReturnPos.z,
        );
        this.nearReturnDock = d <= 9.5;
      } else {
        this.nearReturnDock = false;
      }
      this.refreshBoatUi();
      return;
    }

    if (this.mode === "cruise") {
      const dock = this.game.world?.fireflyPark?.dragonDock;
      if (dock) {
        const d = Math.hypot(
          this.game.bike.position.x - dock.pierReturnPos.x,
          this.game.bike.position.z - dock.pierReturnPos.z,
        );
        this.nearReturnDock = d <= 13.5;
      } else {
        this.nearReturnDock = false;
      }
      this.refreshBoatUi();
      return;
    }

    const near = this.detectNearbyRental();
    if (this.declinedKind && elapsed >= this.declinedUntil) {
      this.declinedKind = null;
    }
    if (
      near &&
      !(this.declinedKind === near.kind && elapsed < this.declinedUntil)
    ) {
      if (
        !this.pendingPrompt ||
        this.pendingPrompt.kind !== near.kind ||
        this.pendingPrompt.availableCount !== near.availableCount
      ) {
        this.pendingPrompt = near;
        this.refreshPanels();
      }
    } else if (this.pendingPrompt) {
      this.pendingPrompt = null;
      this.refreshPanels();
    }
    this.refreshScoreBadge();
  }

  showRewardToast(text) {
    if (!this.ui?.rewardToast) return;
    this.ui.rewardToast.textContent = text;
    this.ui.rewardToast.hidden = false;
    this.toastUntil = (this.game.elapsed || 0) + 3.8;
  }

  refreshScoreBadge() {
    if (!this.ui?.scoreBadge) return;
    const inQuocHoc = this.game.world?.region?.id === "quoc-hoc";
    this.ui.scoreBadge.hidden = !(inQuocHoc || this.riverScore > 0);
    const summary = `${this.fishCount} cá · ${this.riverScore}đ sông`;
    if (this.ui.scoreText) {
      this.ui.scoreText.textContent = summary;
    }
    if (this.ui.fishCountEl) {
      this.ui.fishCountEl.textContent = String(this.fishCount);
    }
    this.ui.scoreBadge.title = summary;
    this.ui.scoreBadge.setAttribute("aria-label", `Điểm sông Hương: ${summary}`);
    this.ui.scoreBadge.classList.toggle(
      "has-score",
      this.fishCount > 0 || this.riverScore > 0,
    );
  }

  refreshFishingUi() {
    if (!this.ui?.fishingEl) return;
    const f = this.fishing;
    this.ui.fishingEl.hidden = this.mode !== "fishing";
    if (this.mode !== "fishing") return;

    const phaseMap = {
      ready: "Sẵn sàng",
      waiting: "Đang chờ",
      bite: "CÁ CẮN!",
      reeling: "Đang kéo nặng",
      caught: "Trúng lớn!",
      escaped: "Sẩy mất",
    };
    this.ui.fishingEl.dataset.phase = f.phase;
    this.ui.fishingEl.dataset.heavy =
      f.phase === "reeling" || (f.phase === "caught" && f.pullPulse > 0.2)
        ? "true"
        : "false";
    this.ui.phaseBadge.textContent = phaseMap[f.phase] || f.phase;
    this.ui.phaseBadge.dataset.phase = f.phase;
    this.ui.speciesLabel.textContent = f.species
      ? `${f.species.title} · ${f.species.sizeLabel} (+${f.species.points}đ)`
      : "Thả câu bên Bia Quốc Học";
    this.ui.feedback.textContent = f.lastFeedback;

    const leftPct = Math.max(0, (f.targetCenter - f.targetWidth / 2) * 100);
    const widthPct = Math.min(100 - leftPct, f.targetWidth * 100);
    this.ui.sweetspot.style.left = `${leftPct.toFixed(1)}%`;
    this.ui.sweetspot.style.width = `${widthPct.toFixed(1)}%`;
    this.ui.cursor.style.left = `${(f.cursor * 100).toFixed(1)}%`;
    this.ui.progressFill.style.width = `${Math.round(f.progress * 100)}%`;

    if (f.phase === "ready" || f.phase === "caught" || f.phase === "escaped") {
      this.ui.actionBtn.textContent = "Quăng cần [Space]";
    } else if (f.phase === "waiting") {
      this.ui.actionBtn.textContent = "Đang chờ cá cắn câu…";
    } else if (f.phase === "bite") {
      this.ui.actionBtn.textContent = "GIẬT CẦN NGAY! [Space]";
    } else {
      this.ui.actionBtn.textContent = "Kéo nhịp mạnh [Space]";
    }
  }

  refreshBoatUi() {
    if (!this.ui?.boatEl) return;
    const isBoatOrCruise = this.mode === "boating" || this.mode === "cruise";
    this.ui.boatEl.hidden = !isBoatOrCruise;
    if (!isBoatOrCruise) return;
    const remain = Math.round(this.cruiseDistance);
    if (this.mode === "cruise") {
      const song = this.getCruiseAudioSource().song;
      this.ui.boatTitle.textContent = `🐉 Thuyền rồng Ca Huế · ${song.shortTitle}`;
      this.ui.boatSub.textContent = this.nearReturnDock
        ? "Gần bến · Nhấn [G] để cập bến hoặc tiếp tục nghe Hò Đối Đáp"
        : `Tự động du ngoạn (${remain} / 90m · +15đ) · Kéo màn hình để xoay ngắm`;
      if (this.ui.cruiseNextSongBtn) this.ui.cruiseNextSongBtn.hidden = false;
      this.ui.boatReturnBtn.textContent = "Cập bến lên bờ [G]";
      this.ui.boatReturnBtn.hidden = !this.nearReturnDock;
      this.ui.boatQuickExitBtn.textContent = "Lên bờ [Esc]";
      return;
    }
    if (this.ui.cruiseNextSongBtn) this.ui.cruiseNextSongBtn.hidden = true;
    const dock = this.game.world?.fountainPark?.pedalDock;
    const spec = dock?.boats?.[this.activeBoatIndex];
    this.ui.boatTitle.textContent = `🦢 ${spec?.label || "Vịt Sông Hương"} · Đang đạp vịt`;
    this.ui.boatSub.textContent = this.nearReturnDock
      ? `Đã cập bến! Nhấn [G] để trả thuyền`
      : `Hành trình: ${remain} / 90m (+15đ) · WASD để lái`;
    this.ui.boatReturnBtn.textContent = "Trả thuyền tại bến [G]";
    this.ui.boatReturnBtn.hidden = !this.nearReturnDock;
    this.ui.boatQuickExitBtn.textContent = "Lên bờ nhanh";
  }

  refreshPanels() {
    if (typeof document !== "undefined" && document.body?.dataset) {
      document.body.dataset.riverActivity = this.mode || "";
    }
    this.refreshScoreBadge();
    if (!this.ui) return;

    if (this.pendingPrompt && !this.mode) {
      this.ui.promptEl.hidden = false;
      if (this.pendingPrompt.kind === "fishing") {
        this.ui.promptIcon.textContent = "🎣";
        this.ui.promptTitle.textContent = "Thuê cần câu cá bên sông Hương?";
        this.ui.promptDesc.textContent =
          "Ngồi dọc sàn gỗ Bia Quốc Học, câu cá chép, cá koi, cá rô phi, cá diếc, cá bống để tích điểm.";
      } else if (this.pendingPrompt.kind === "cruise") {
        this.ui.promptIcon.textContent = "🐉";
        this.ui.promptTitle.textContent = "Thuê thuyền rồng Ca Huế · Hò Đối Đáp?";
        this.ui.promptDesc.textContent =
          "Thuyền tự động dạo sông Hương cùng du khách, 2 cô gái áo dài tím, vàng và liền anh đội khăn hát Hò Đối Đáp.";
      } else {
        const avail = this.pendingPrompt.availableCount ?? 6;
        this.ui.promptIcon.textContent = "🦢";
        this.ui.promptTitle.textContent = `Thuê xe đạp vịt sông Hương? (${avail}/6 sẵn sàng)`;
        this.ui.promptDesc.textContent =
          "Đạp vịt dạo mát trên sông Hương, thưởng +15đ mỗi 90m và nghe Ca Huế vọng từ xa.";
      }
      this.ui.acceptBtn.disabled =
        this.pendingPrompt.kind === "boat" &&
        (this.pendingPrompt.availableCount ?? 0) <= 0;
    } else {
      this.ui.promptEl.hidden = true;
    }

    this.refreshFishingUi();
    this.refreshBoatUi();
  }

  reset() {
    const wasActive = this.isActive();
    this.mode = null;
    this.remoteCruisePoses = [];
    if (this.game?.world?.caHueBoats) {
      this.game.world.caHueBoats.remoteCruisePoses = [];
    }
    this.activeBoatIndex = -1;
    this.pendingPrompt = null;
    this.seatPose = null;
    this.returnLandPose = null;
    this.nearReturnDock = false;
    this.cruiseDistance = 0;
    this.fishing?.reset?.();
    this.game?.world?.biaPark?.fishingSpot?.setFishingActive?.(false);
    this.game?.world?.fireflyPark?.dragonDock?.setCruiseActive?.(false);
    this.game?.world?.caHueBoats?.setExternalCruisePose?.(null);
    this.game?.audio?.setFishingMode?.(false);
    this.game?.audio?.setDragonCruiseMode?.(false);
    if (wasActive && this.game?.bike) {
      this.game.bike.setActivityStance(null);
      if (typeof this.game.world?.groundAt === "function") {
        const bx = this.game.bike.position.x;
        const bz = this.game.bike.position.z;
        if (Number.isFinite(bx) && Number.isFinite(bz)) {
          this.game.bike.position.y = this.game.world.groundAt(
            bx,
            bz,
            this.game.bike.position.y,
          );
        }
      }
    }
    this.syncDockOccupancy?.();
    this.refreshPanels?.();
  }
}
