import { regionContains } from "../modules/areas/AreaModel.js";
import { updateMobileStaticScene } from "../core/rendering/MobileStaticScene.js";
import { GameView } from "./GameView.js";
import { AreaPresenter } from "../modules/areas/AreaPresenter.js";
import { createAreaView } from "../modules/areas/AreaView.js";
import * as THREE from "three";
import { InputController } from "../core/input/InputController.js";
import { bindMultiTouchAction } from "../core/input/TouchControls.js";
import { TouringBike } from "../core/vehicle/TouringBike.js";
import { geoDistricts as districts } from "../modules/areas/AreaModel.js";
import { damp, wrapAngle } from "../core/vehicle/BicycleMotion.js";
import { CityAudio } from "../core/audio/CityAudio.js";
import patrolConfig from "../data/world/police-patrols.json" with { type: "json" };
import collisionDialogue from "../data/audio/collision-dialogue.json" with { type: "json" };
import { renderQuality } from "../core/rendering/renderQuality.js";
import { VendorCalls } from "../core/world/VendorCalls.js";
import { CharmController } from "../core/world/CharmController.js";
import { ExpOrbController } from "../core/world/ExpOrbController.js";
import { SkillController } from "../core/world/SkillController.js";
import { CombatStatsController } from "../core/world/CombatStatsController.js";
import { CombatController } from '../core/world/CombatController.js';
import { AutoCombatController } from '../core/world/AutoCombatController.js';
import { AutoNavigateController } from '../core/world/AutoNavigateController.js';
import { MonsterController } from "../core/world/MonsterController.js";
import { NpcMerchantController } from "../core/world/NpcMerchantController.js";
import { PvpController } from "../core/world/PvpController.js";
import { SpeedAuraEffect } from "../core/world/CharmSceneFX.js";
import { ChurchBellController } from "../core/audio/ChurchBellController.js";
import { sourcePan } from "../core/audio/spatial.js";
import { GameModeController } from "../modules/game-modes/GameModeController.js";
import { RiverActivities } from "../core/world/RiverActivities.js";
import { CafeLounge } from "../core/world/CafeLounge.js";
import { SnackStallController } from "../core/world/SnackStallController.js";
import { YouthRidesController } from "../core/world/YouthRidesController.js";
import { BinocularsController } from "../core/world/BinocularsController.js";
import { HUE_POEMS } from "../data/world/hue-poems.js";
import { AVATAR_CATALOG } from "../core/network/protocol.js";
import {
  applyExpGain,
  BINOCULARS_RENTAL_COST_COINS,
  computeBinocularsKissExp,
  getLevelTitle,
} from "../core/progression/progressionCatalog.js";
const getDistrict = (id) => districts.find((d) => d.id === id);

export class GamePresenter {
  static async create(canvas, { audio, onProgress } = {}) {
    const quality = renderQuality({
        coarse: matchMedia("(pointer:coarse)").matches,
        width: innerWidth,
        dpr: devicePixelRatio,
      }),
      area = await createAreaView(quality, { onProgress });
    return new this(canvas, { ...area, quality, audio });
  }
  constructor(canvas, setup) {
    this.quality = setup.quality;
    this.audio = setup.audio || new CityAudio();
    this.scene = setup.scene;
    this.camera = new THREE.PerspectiveCamera(
      57,
      innerWidth / innerHeight,
      0.35,
      3200,
    );
    this.renderer = this.createRenderer(canvas);
    this.contextLost = false;
    this.contextRestoreTimer = null;
    this.onContextLost = (e) => {
      e.preventDefault();
      this.contextLost = true;
      this.input?.reset();
      if (!this.isLoadingRegion) {
        const loading = document.querySelector("#scene-loading");
        if (loading) {
          const label = loading.querySelector("[data-loading-text]");
          if (label) label.textContent = "Đang khôi phục màn hình 3D…";
          else loading.textContent = "Đang khôi phục màn hình 3D…";
          loading.hidden = false;
        }
      }
      clearTimeout(this.contextRestoreTimer);
      this.contextRestoreTimer = setTimeout(() => {
        if (this.contextLost) this.recoverWebGL();
      }, 1500);
    };
    this.onContextRestored = () => {
      clearTimeout(this.contextRestoreTimer);
      this.contextLost = false;
      if (!this.isLoadingRegion) {
        const loading = document.querySelector("#scene-loading");
        if (loading) loading.hidden = true;
      }
      this.resize();
    };
    this.bindContextEvents(canvas);
    this.input = new InputController(canvas);
    this.world = setup.world;
    this.traffic = setup.traffic;
    this.audio.venues = this.world.venues;
    this.bike = new TouringBike();
    this.scene.add(this.bike);
    this.collisionCooldown = 0;
    this.stun = 0;
    this.crashCount = 0;
    this.noticeTime = 0;
    this.areaPresenter = new AreaPresenter(this);
    this.impact = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.85, 0.035, 6, 32),
      new THREE.MeshBasicMaterial({ color: "#ffb55d", transparent: true }),
    );
    ring.rotation.x = Math.PI / 2;
    this.impact.add(ring);
    const sparkGeometry = new THREE.OctahedronGeometry(0.075);
    const sparkMaterial = new THREE.MeshBasicMaterial({
      color: "#ffe1a0",
      transparent: true,
    });
    for (let i = 0; i < 8; i++) {
      const spark = new THREE.Mesh(sparkGeometry, sparkMaterial);
      spark.position.set(
        Math.cos((i * Math.PI) / 4) * 0.8,
        0.4,
        Math.sin((i * Math.PI) / 4) * 0.8,
      );
      this.impact.add(spark);
    }
    this.impact.visible = false;
    this.scene.add(this.impact);
    this.clock = new THREE.Clock();
    this.accumulator = 0;
    this.auto = false;
    this.elapsed = 0;
    this.cameraYaw = 0;
    this.cameraZoom = 1;
    this.look = new THREE.Vector3();
    this.desired = new THREE.Vector3();
    this.cameraTarget = new THREE.Vector3();
    this.ray = new THREE.Raycaster();
    this.rayDirection = new THREE.Vector3();
    this.view = new GameView();
    this.map = this.view.map;
    this.hud = this.view.hud;
    this.boundaryHint = document.createElement("div");
    this.boundaryHint.id = "region-boundary-hint";
    this.boundaryHint.hidden = true;
    this.boundaryHint.textContent =
      "Đã tới ranh giới khu vực. Chọn khu khác để tiếp tục.";
    document.querySelector("#app").append(this.boundaryHint);
    const toastHost =
      document.querySelector("#hud-top-center") ||
      document.querySelector("#app");
    this.patrolNotice = document.createElement("aside");
    this.patrolNotice.id = "patrol-toast";
    this.patrolNotice.hidden = true;
    this.patrolNotice.setAttribute("role", "status");
    this.patrolNotice.textContent = `Cảnh sát: “${patrolConfig.dialogue}”`;
    toastHost.append(this.patrolNotice);
    this.vendorCalls = new VendorCalls();
    this.vendorNoticeUntil = -Infinity;
    this.vendorNotice = document.createElement("aside");
    this.vendorNotice.id = "vendor-toast";
    this.vendorNotice.hidden = true;
    this.vendorNotice.setAttribute("role", "status");
    toastHost.append(this.vendorNotice);
    this.churchBell = new ChurchBellController();
    this.churchBellNoticeUntil = -Infinity;
    this.churchBellNotice = document.createElement("aside");
    this.churchBellNotice.id = "church-bell-toast";
    this.churchBellNotice.hidden = true;
    this.churchBellNotice.setAttribute("role", "status");
    this.churchBellNotice.textContent =
      "🔔 Tiếng chuông Nhà thờ Dòng Chúa Cứu Thế đang ngân vang…";
    toastHost.append(this.churchBellNotice);
    this.expNoticeUntil = -Infinity;
    this.expNotice = document.createElement("aside");
    this.expNotice.id = "exp-toast";
    this.expNotice.hidden = true;
    this.expNotice.setAttribute("role", "status");
    this.levelUpNoticeUntil = -Infinity;
    this.levelUpNotice = document.createElement("aside");
    this.levelUpNotice.id = "level-up-toast";
    this.levelUpNotice.hidden = true;
    this.levelUpNotice.setAttribute("role", "status");
    toastHost.append(this.expNotice, this.levelUpNotice);
    this.gameMode = new GameModeController(this);
    this.charms = new CharmController(this);
    this.expOrbs = new ExpOrbController(this);
    this.skills = new SkillController(this);
    this.skillFx = this.skills.fx;
    this.combatStats = new CombatStatsController(this);
    this.combat = new CombatController(this);
    this.autoCombat = new AutoCombatController(this);
    this.autoNavigate = new AutoNavigateController(this);
    this.monsters = new MonsterController(this);
    this.npcMerchants = new NpcMerchantController(this);
    this.pvp = new PvpController(this);
    this.visitedLandmarks = new Set();
    this.pendingLandmarks = new Set();
    this._lastYouthRewardAt = 0;
    this.onLocalProgression = null;
    this.onLocalLootDrop = null;
    this.onLocalInventoryChanged = null;
    this.onOpenInventoryShop = null;
    this.speedAura = new SpeedAuraEffect();
    this.speedAura.attachTo(this.bike);
    this.riverActivities = new RiverActivities(this);
    this.cafeLounge = new CafeLounge(this);
    this.snackStalls = new SnackStallController(this);
    this.youthRides = new YouthRidesController(this);
    this.binoculars = new BinocularsController(this);
    this._lastBinocularsRewardAt = 0;
    this._slideOut = { x: 0, z: 0 };
    this._unstuckOut = { x: 0, z: 0 };
    this.collisionToast = document.querySelector("#collision-toast");
    this.collisionMessage = document.querySelector("#collision-message");
    this._collisionToastHidden = this.collisionToast ? this.collisionToast.hidden : true;
    this._frameCount = 0;
    this._nextAmbientTick = 0;
    const jumpButton=document.querySelector("#touch-jump");
    if(jumpButton)bindMultiTouchAction(jumpButton,()=>this.jump());
    this.travelTo(this.world.region.id);
    this.prewarmSceneShaders();
    addEventListener("resize", () => this.resize());
    const bgPromises = [this.bike.loadDetailedModel()];
    if (setup.assetsPromise) bgPromises.push(setup.assetsPromise);
    this.ready = Promise.allSettled(bgPromises).then((results) => {
      let failed = Boolean(setup.assetFailures);
      for (const r of results) {
        if (r.status === "rejected") failed = true;
        else if (Array.isArray(r.value)) {
          if (r.value.some((sub) => sub.status === "rejected")) failed = true;
        }
      }
      if (failed) {
        const notice = document.querySelector("#asset-notice");
        if (notice) notice.hidden = false;
      }
    });
    if (!this.isLoadingRegion) {
      const loading = document.querySelector("#scene-loading");
      if (loading) loading.hidden = true;
    }
    this.audio?.schedulePoemBackgroundPreload?.(HUE_POEMS, {
      delayMs: 2500,
    });
    addEventListener("keydown", (e) => {
      if (
        this.sessionActive === false ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        document.querySelector(
          "#capture-modal:not([hidden]), #skill-panel-modal:not([hidden]), #stats-panel-modal:not([hidden]), #inventory-shop-modal:not([hidden]), #boss-directory-modal:not([hidden]), #pvp-challenge-modal:not([hidden]), #game-settings-modal:not([hidden]), .session-overlay:not([hidden])",
        ) ||
        e.target.closest?.('input,select,textarea,[contenteditable="true"]')
      )
        return;
      if (e.repeat) return;
      const key = e.key.toLowerCase();
      if (key === "m") {
        const toggleBtn = document.querySelector("#map-toggle");
        if (toggleBtn) toggleBtn.click();
        else {
          const mapPanel = document.querySelector("#map-panel");
          if (mapPanel) {
            mapPanel.hidden = !mapPanel.hidden;
            if (!mapPanel.hidden) this.drawMap();
          }
        }
      }
      if (e.code === "Backspace") {
        e.preventDefault();
        this.reset();
      }
      if (e.code === "KeyQ" || key === "q") {
        if (this.useSkill("slot1")) e.preventDefault();
      }
      if (e.code === "KeyE" || key === "e") {
        if (this.useSkill("slot2")) e.preventDefault();
      }
      if (e.code === "KeyR" || key === "r") {
        if (this.useSkill("slot3")) e.preventDefault();
      }
      if (e.code === "KeyF" || key === "f") {
        if (this.useSkill("slot4")) e.preventDefault();
      }
      if (e.code === "KeyV" || key === "v") {
        if (this.useSkill("slot5")) e.preventDefault();
      }
      if (key === "p" || e.code === "KeyP") {
        if (this.openInventoryShop()) {
          e.preventDefault();
          e.stopImmediatePropagation?.();
        }
      }
      if (key === "i" || e.code === "KeyI") {
        if (this.autoCombat) {
          this.autoCombat.toggle();
          e.preventDefault();
        }
      }
      if (key === "g" || e.code === "KeyG") {
        if (
          this.binoculars?.handleKeyG?.() ||
          this.npcMerchants?.handleKeyG?.() ||
          this.youthRides?.handleKeyG?.() ||
          this.cafeLounge?.handleKeyG?.() ||
          this.snackStalls?.handleKeyAction?.() ||
          this.riverActivities?.handleKeyG?.() ||
          this.pvp?.handleKeyAction?.()
        ) {
          e.preventDefault();
        }
      }
      if (e.code === "Space" || key === " ") {
        if (
          this.binoculars?.handleSpaceAction?.() ||
          this.youthRides?.handleSpaceAction?.() ||
          this.snackStalls?.handleSpaceAction?.() ||
          this.riverActivities?.handleSpaceAction?.() ||
          this.jump()
        ) {
          e.preventDefault();
        }
      }
      if (key === "escape") {
        this.binoculars?.handleEscape?.() ||
          this.youthRides?.handleEscape?.() ||
          this.cafeLounge?.handleEscape?.() ||
          this.snackStalls?.handleEscape?.() ||
          this.riverActivities?.handleEscape?.() ||
          this.pvp?.handleEscape?.();
      }
      if (key === "1") this.useQuickSlot(0);
      if (key === "2") this.useQuickSlot(1);
      if (key === "3") this.useQuickSlot(2);
      if (key === "4") this.useQuickSlot(3);
    });
  }
  createRenderer(canvas) {
    const configs = [
      { canvas, antialias: true, powerPreference: "high-performance" },
      { canvas, antialias: false, powerPreference: "high-performance" },
      {
        canvas,
        antialias: false,
        powerPreference: "default",
        failIfMajorPerformanceCaveat: false,
      },
      { canvas, antialias: false, failIfMajorPerformanceCaveat: false },
    ];
    let renderer = null;
    let lastError = null;
    for (const opts of configs) {
      try {
        const candidate = new THREE.WebGLRenderer(opts);
        const gl = candidate.getContext?.();
        if (gl && typeof gl.isContextLost === "function" && gl.isContextLost()) {
          candidate.dispose?.();
          continue;
        }
        renderer = candidate;
        break;
      } catch (err) {
        lastError = err;
      }
    }
    if (!renderer) {
      const webglErr = new Error(
        lastError?.message || "WebGL 3D context could not be initialized.",
      );
      webglErr.code = "WEBGL_UNAVAILABLE";
      throw webglErr;
    }
    const dpr =
      typeof window !== "undefined" &&
      Number.isFinite(window.devicePixelRatio) &&
      window.devicePixelRatio > 0
        ? window.devicePixelRatio
        : this.quality?.pixelRatio || 1;
    const maxPixelRatio = Math.min(1.5, this.quality?.pixelRatio || 1.5);
    renderer.setPixelRatio(Math.min(Math.max(1, dpr), maxPixelRatio));
    if (innerWidth > 0 && innerHeight > 0) {
      renderer.setSize(innerWidth, innerHeight);
    }
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    if (renderer.shadowMap) {
      renderer.shadowMap.enabled = Boolean(this.quality?.shadows);
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = Boolean(this.quality?.shadows);
    }
    return renderer;
  }
  bindContextEvents(canvas) {
    if (this._boundCanvas === canvas) return;
    if (this._boundCanvas) {
      this._boundCanvas.removeEventListener(
        "webglcontextlost",
        this.onContextLost,
      );
      this._boundCanvas.removeEventListener(
        "webglcontextrestored",
        this.onContextRestored,
      );
    }
    this._boundCanvas = canvas;
    canvas.addEventListener("webglcontextlost", this.onContextLost);
    canvas.addEventListener("webglcontextrestored", this.onContextRestored);
  }
  recoverWebGL() {
    clearTimeout(this.contextRestoreTimer);
    const oldCanvas =
      this.renderer?.domElement || document.querySelector("#game");
    if (!oldCanvas || !oldCanvas.parentNode) return;
    const newCanvas = document.createElement("canvas");
    newCanvas.id = "game";
    newCanvas.tabIndex = -1;
    oldCanvas.replaceWith(newCanvas);
    try {
      this.renderer?.setAnimationLoop(null);
      this.renderer?.dispose();
    } catch {}
    try {
      this.renderer = this.createRenderer(newCanvas);
      this.bindContextEvents(newCanvas);
      this.input?.rebindGameCanvas?.(newCanvas);
      this.contextLost = false;
      this.resize();
      if (!this.isLoadingRegion) {
        const loading = document.querySelector("#scene-loading");
        if (loading) loading.hidden = true;
        this.start();
      }
      window.dispatchEvent(
        new CustomEvent("hue-webgl-recovered", { detail: { canvas: newCanvas } }),
      );
    } catch {
      this.contextLost = true;
    }
  }
  getCaptureCanvas() {
    return this.renderer?.domElement || document.querySelector("#game") || null;
  }
  renderSnapshotFrame() {
    if (!this.renderer || this.contextLost) return false;
    try {
      this.renderer.render(this.scene, this.camera);
      return true;
    } catch {
      return false;
    }
  }
  travelTo(id) {
    this.autoNavigate?.stop?.("travel");
    this.combat?.reset();
    if (this.isLoadingRegion) {
      this.pendingRegion = id;
      return this.regionLoadPromise;
    }
    if (this.world.region?.id !== id) return this.changeRegion(id);
    const district = getDistrict(id);
    if (!district) return;
    this.district = district;
    if (this.online) {
      this.onlineResetRequested = true;
      this.online.awaitingRegion = true;
    }
    this.auto = false;
    this.completed = false;
    this.input.reset();
    this.input.drag.yaw = 0;
    this.collisionCooldown = 2;
    this.stun = 0;
    this.noticeTime = 0;
    this.impact.visible = false;
    this.boundaryHint.hidden = true;
    this.churchBell?.reset();
    if (this.churchBellNotice) this.churchBellNotice.hidden = true;
    this.churchBellNoticeUntil = -Infinity;
    const toast = this.collisionToast || document.querySelector("#collision-toast");
    if (toast) toast.hidden = true;
    this._collisionToastHidden = true;
    this.riverActivities?.reset?.();
    this.cafeLounge?.reset?.();
    this.snackStalls?.reset?.();
    this.youthRides?.reset?.();
    this.binoculars?.reset?.();
    this.pvp?.reset?.();
    this.skills?.resetSessionBuffs?.({ keepRage: true });
    this.view?.resetLandmarkNotice?.();
    const { x, z, heading } = district.spawn;
    this.bike.reset(x, z, heading);
    this.bike.position.y = this.world.groundAt(x, z);
    this.traffic.clearSpawn(this.bike.position);
    this.curve = new THREE.CurvePath();
    for (let i = 1; i < district.path.length; i++)
      this.curve.add(
        new THREE.LineCurve3(
          new THREE.Vector3(
            district.path[i - 1][0],
            0,
            district.path[i - 1][1],
          ),
          new THREE.Vector3(district.path[i][0], 0, district.path[i][1]),
        ),
      );
    this.routeLength = this.curve.getLength();
    this.routeU = 0;
    let nearest = Infinity;
    for (let i = 0; i <= 100; i++) {
      const p = this.curve.getPointAt(i / 100),
        d = Math.hypot(p.x - x, p.z - z);
      if (d < nearest) {
        nearest = d;
        this.routeU = i / 100;
      }
    }
    this.cameraYaw = heading;
    this.camera.position.set(
      x - Math.sin(heading) * 5.6,
      3,
      z - Math.cos(heading) * 5.6,
    );
    this.look.set(x + Math.sin(heading) * 2, 1.3, z + Math.cos(heading) * 2);
    this.camera.lookAt(this.look);
    document
      .querySelectorAll("[data-district]")
      .forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.district === id)),
      );
    if (Array.isArray(this.world.trail)) this.world.trail = [];
    this.charms?.onRegionChanged?.();
    this.expOrbs?.onRegionChanged?.();
    this.monsters?.onRegionChanged?.();
    this.npcMerchants?.onRegionChanged?.();
    this.audio?.setYouthParkMode?.(
      Boolean(this.world?.youthPlayground?.isPlayerInside?.(x, z)),
    );
    this.syncMode();
    this.updateHud();
    this.drawMap();
  }
  useCharm(tier) {
    if (this.sessionActive === false || this.isLoadingRegion) return false;
    const used = this.charms?.useCharm?.(tier);
    if (used) this.updateHud();
    return Boolean(used);
  }
  useQuickSlot(slotIndex) {
    if (this.sessionActive === false || this.isLoadingRegion) return false;
    const used = this.charms?.useQuickSlot?.(slotIndex);
    this.updateHud();
    return Boolean(used);
  }
  useQuickItem(itemId, opts = {}) {
    if (this.sessionActive === false || this.isLoadingRegion) return false;
    const used = this.charms?.useQuickItem?.(itemId, opts);
    this.updateHud();
    return Boolean(used);
  }
  openInventoryShop(opts = {}) {
    if (this.sessionActive === false || this.isLoadingRegion) return false;
    this.input?.reset?.();
    this.onOpenInventoryShop?.(opts);
    return true;
  }
  handleLocalLootDrop(mob, drops) {
    if (!Array.isArray(drops) || drops.length === 0) return;
    this.onLocalLootDrop?.(mob, drops);
  }
  navigateToBoss(bossOrId) {
    return Boolean(this.autoNavigate?.startToBoss?.(bossOrId));
  }
  useSkill(slot) {
    if(this.combat?.state.action)return false;
    if (
      this.sessionActive === false ||
      this.isLoadingRegion ||
      this.combatStats?.isKoActive?.()
    ) {
      return false;
    }
    this.autoNavigate?.stop?.("skill");
    const used = Boolean(this.skills?.useSkill?.(slot));
    this.updateHud();
    return used;
  }
  setPose(x, z, heading = 0, y = null) {
    this.combat?.reset();
    if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
    const refY = Number.isFinite(y) ? y : this.bike.position.y;
    const groundY = this.world.groundAt(x, z, refY);
    if (!this.world.canRide(x, z, groundY)) return false;
    const h = Number.isFinite(heading) ? heading : this.bike.motion.heading;
    this.bike.reset(x, z, h);
    this.bike.position.y = groundY;
    this.cameraYaw = h;
    this.input.drag.yaw = 0;
    this.input.recenterRequested = true;
    this.camera.position.set(
      x - Math.sin(h) * 5.6,
      groundY + 3,
      z - Math.cos(h) * 5.6,
    );
    this.look.set(
      x + Math.sin(h) * 2,
      groundY + 1.3,
      z + Math.cos(h) * 2,
    );
    this.camera.lookAt(this.look);
    this.updateHud();
    this.drawMap();
    return true;
  }
  changeRegion(id) {
    return this.areaPresenter.changeRegion(id);
  }
  reset() {
    this.travelTo(this.district.id);
  }
  syncMode() {
    this.view.syncMode(this);
  }
  setAvatar(avatarId) {
    if (this.pvp?.isInDuel?.()) return this.bike.avatarId;
    const previous=this.bike.avatarId;
    const chosen = this.bike.setAvatar(avatarId);
    if(previous!==chosen && this.combat){this.combat.reset();this.combat.buff=null;}
    this.skills?.resetSessionBuffs?.({ keepRage: true });
    this.combatStats?.setAvatar?.(chosen);
    this.charms?.setActiveAvatar?.(chosen);
    this.syncMode();
    return chosen;
  }
  toggleTransportMode() {
    if (
      this.riverActivities?.mode === "boating" ||
      this.riverActivities?.mode === "cruise"
    ) {
      return this.bike.transportMode;
    }
    if (this.riverActivities?.mode === "fishing") {
      this.riverActivities.exitFishing();
    }
    if (this.cafeLounge?.isActive?.()) {
      this.cafeLounge.exitSeat();
    }
    if (this.snackStalls?.isActive?.()) {
      this.snackStalls.exitSnack();
    }
    if (this.youthRides?.isActive?.()) {
      this.youthRides.exitRide();
    }
    if (this.binoculars?.isActive?.()) {
      this.binoculars.exit();
    }
    const next = this.bike.toggleTransportMode();
    this.syncMode();
    this.updateHud();
    return next;
  }
  prewarmSceneShaders() {
    try {
      const p = this.renderer?.compileAsync?.(this.scene, this.camera);
      if (p && typeof p.catch === "function") p.catch(() => {});
    } catch {
      // Ignore if renderer does not support async shader pre-compilation
    }
  }
  start() {
    this.renderer.setAnimationLoop(() => this.frame());
  }
  jump() {
    if(this.autoCombat?.enabled || this.combat?.state.action)return false;
    if(this.bike.transportMode !== "foot" || this.sessionActive === false || this.isLoadingRegion || this.stun > 0 || this.combatStats?.isKoActive?.() || this.riverActivities?.isActive?.() || this.cafeLounge?.isActive?.() || this.snackStalls?.isActive?.() || this.youthRides?.isActive?.() || this.binoculars?.isActive?.() || (this.online && !this.online.canMove))return false;
    this.auto=false;
    this.autoNavigate?.stop?.("jump");
    const cdSec = 1.05 * (this.skills?.getJumpCooldownMultiplier?.() || 1);
    const jumped = Boolean(this.bike.jump(cdSec));
    if (jumped) this.skills?.onPlayerJump?.();
    return jumped;
  }
  step(dt) {
    if (this.sessionActive === false) return;
    this.collisionCooldown = Math.max(0, this.collisionCooldown - dt);
    this.stun = Math.max(0, this.stun - dt);
    this.noticeTime = Math.max(0, this.noticeTime - dt);
    if (this.noticeTime === 0 && !this._collisionToastHidden) {
      this._collisionToastHidden = true;
      const toast = this.collisionToast || document.querySelector("#collision-toast");
      if (toast) toast.hidden = true;
    }
    if (!this._inFrameLoop) {
      this.traffic.step(dt, this.bike);
    }
    if (
      (this.online && !this.online.disposed && !this.online.canMove) ||
      this.onlinePending
    ) {
      this.bike.motion.speed = 0;
      return;
    }
    const autoCombatInput = this.autoCombat?.step(dt);
    if (autoCombatInput && this.autoNavigate?.active) {
      this.autoNavigate.stop("auto-combat");
    }
    const autoNavigateInput = !autoCombatInput ? this.autoNavigate?.step(dt) : null;
    if(this.combat?.step(dt))return;
    let throttle = this.input.throttle,
      steer = this.input.steer,
      brake = this.bike.transportMode === "foot" ? false : this.input.brake,
      sprint = this.input.sprint;
    const touchVec = this.input.touchVector;
    if (touchVec?.active) {
      const viewYaw =
        (Number.isFinite(this.cameraYaw)
          ? this.cameraYaw
          : this.bike.motion.heading) +
        (Number.isFinite(this.input.drag.yaw) ? this.input.drag.yaw : 0);
      const desiredHeading = wrapAngle(viewYaw - touchVec.angle);
      const delta = wrapAngle(desiredHeading - this.bike.motion.heading);
      const absDelta = Math.abs(delta);
      const onBike = this.bike.transportMode === "bike";

      if (absDelta < 0.04) {
        steer = 0;
      } else {
        steer = THREE.MathUtils.clamp(delta / (onBike ? 0.55 : 0.42), -1, 1);
      }
      const turnThrottleFactor =
        absDelta > 1.75
          ? onBike
            ? 0.45
            : 0.35
          : absDelta > 0.9
            ? 0.72
            : 1;
      throttle = touchVec.power * turnThrottleFactor;
      sprint = sprint && absDelta < 1.1;
    }
    if (autoCombatInput) {
      ({ throttle, steer, brake, sprint } = autoCombatInput);
    } else if (autoNavigateInput) {
      ({ throttle, steer, brake, sprint } = autoNavigateInput);
    }
    if (
      !Number.isFinite(this.bike.position.x) ||
      !Number.isFinite(this.bike.position.z) ||
      !Number.isFinite(this.bike.motion.heading)
    ) {
      const spawn = this.district?.spawn || { x: 0, z: 0, heading: 0 };
      this.bike.reset(spawn.x, spawn.z, spawn.heading);
      this.bike.position.y = this.world.groundAt(spawn.x, spawn.z);
    }
    const oldX = this.bike.position.x,
      oldZ = this.bike.position.z;
    if (this.stun > 0 || this.combatStats?.isKoActive?.()) {
      throttle = 0;
      steer = 0;
      brake = true;
    }
    const speedMultiplier =
      (this.charms?.speedMultiplier || 1) *
      (this.gameMode?.speedMultiplier || 1) *
      (this.skills?.speedMultiplier || 1) *
      (this.combatStats?.getMoveSpeedMultiplier?.() || 1);
    if (
      this.binoculars?.stepPhysics?.(dt) ||
      this.youthRides?.stepPhysics?.(dt) ||
      this.cafeLounge?.stepPhysics?.(dt) ||
      this.snackStalls?.stepPhysics?.(dt) ||
      this.riverActivities?.stepPhysics?.(dt, {
        throttle,
        steer,
        brake,
        sprint,
        speedMultiplier,
      })
    ) {
      return;
    }
    let curX = oldX,
      curZ = oldZ;
    if (
      !this.world.canRide(curX, curZ, this.bike.position.y) &&
      this.world.resolveUnstuck?.(
        curX,
        curZ,
        this.bike.position.y,
        this._unstuckOut,
      )
    ) {
      curX = this._unstuckOut.x;
      curZ = this._unstuckOut.z;
      this.bike.position.x = curX;
      this.bike.position.z = curZ;
    }
    this.bike.update(dt, throttle, steer, brake, {
      sprint,
      speedMultiplier,
      turnGripBonus: Boolean(this.skills?.turnGripBonus),
    });
    const nextX = this.bike.position.x,
      nextZ = this.bike.position.z;
    if (
      !Number.isFinite(nextX) ||
      !Number.isFinite(nextZ) ||
      !this.world.canRide(nextX, nextZ, this.bike.position.y)
    ) {
      let slid = false;
      if (
        Number.isFinite(nextX) &&
        Number.isFinite(nextZ) &&
        this.world.youthPlayground?.slidePosition?.(
          curX,
          curZ,
          nextX,
          nextZ,
          this._slideOut,
        ) &&
        this.world.canRide(
          this._slideOut.x,
          this._slideOut.z,
          this.bike.position.y,
        )
      ) {
        this.bike.position.x = this._slideOut.x;
        this.bike.position.z = this._slideOut.z;
        this.bike.motion.speed *= 0.96;
        slid = true;
      } else if (Number.isFinite(nextX) && Number.isFinite(nextZ)) {
        const dx = nextX - curX;
        const dz = nextZ - curZ;
        const stepDist = Math.hypot(dx, dz);
        const curY = this.bike.position.y;
        const axisXOk = this.world.canRide(nextX, curZ, curY);
        const axisZOk = this.world.canRide(curX, nextZ, curY);
        let bestX = curX;
        let bestZ = curZ;
        let bestMove = 0;
        let bestScale = 0.92;

        if (axisXOk && Math.abs(dx) > bestMove) {
          bestX = nextX;
          bestZ = curZ;
          bestMove = Math.abs(dx);
        }
        if (axisZOk && Math.abs(dz) > bestMove) {
          bestX = curX;
          bestZ = nextZ;
          bestMove = Math.abs(dz);
        }

        // Fallback to angular tangent slide for rotated Hue walls (~45 deg) and circular trees
        if (stepDist > 1e-4 && bestMove < stepDist * 0.55) {
          const moveAngle = Math.atan2(dx, dz);
          const offsets = [0.38, -0.38, 0.72, -0.72, 1.06, -1.06, 1.36, -1.36];
          for (let i = 0; i < offsets.length; i++) {
            const off = offsets[i];
            const slideScale = Math.max(0.45, Math.cos(off) * 0.92);
            const moveLen = stepDist * slideScale;
            if (moveLen <= bestMove) continue;
            const candAngle = moveAngle + off;
            const cx = curX + Math.sin(candAngle) * moveLen;
            const cz = curZ + Math.cos(candAngle) * moveLen;
            if (this.world.canRide(cx, cz, curY)) {
              bestX = cx;
              bestZ = cz;
              bestMove = moveLen;
              bestScale = Math.max(0.75, slideScale);
              break;
            }
          }
        }

        if (bestMove > 1e-5) {
          this.bike.position.x = bestX;
          this.bike.position.z = bestZ;
          this.bike.motion.speed *= bestScale;
          slid = true;
        }
      }

      if (!slid) {
        if (
          Number.isFinite(nextX) &&
          Number.isFinite(nextZ) &&
          !regionContains(this.world.region, nextX, nextZ)
        ) {
          this.boundaryHint.hidden = false;
          this.boundaryHintUntil = this.elapsed + 2;
        }
        this.bike.position.x = curX;
        this.bike.position.z = curZ;
        this.bike.motion.speed = 0;
      }
    }
    const targetY = this.world.groundAt(
      this.bike.position.x,
      this.bike.position.z,
      this.bike.position.y,
    );
    if (Number.isFinite(targetY)) {
      this.bike.position.y = damp(this.bike.position.y, targetY, 15, dt);
    }
    if (this.collisionCooldown === 0) {
      const actor = this.traffic.contact({ x: curX, z: curZ }, this.bike);
      if (actor && Math.abs(this.bike.motion.speed) + actor.speed > 0.5) {
        const actorType = actor?.type || "pedestrian";
        if (actorType === "pedestrian" && this.skills?.isPedestrianBumpImmune?.()) {
          actor.pause = 1.1;
          this.collisionCooldown = 1.2;
        } else if (this.skills?.isTrafficStunImmune?.()) {
          actor.pause = 1.4;
          this.collisionCooldown = 1.5;
        } else if (this.skills?.tryConsumeShield?.(actor)) {
          // Shield absorbed the hit
        } else if (!this.gameMode?.handleTrafficContact?.(actor, curX, curZ)) {
          this.crash(actor, curX, curZ);
        }
      }
    }
    if (this.stun > 0) this.bike.rotation.z += Math.sin(this.stun * 8) * 0.28;
  }
  crash(actor, oldX, oldZ) {
    const safeX = Number.isFinite(oldX) ? oldX : this.bike.position.x;
    const safeZ = Number.isFinite(oldZ) ? oldZ : this.bike.position.z;
    this.bike.position.x = safeX;
    this.bike.position.z = safeZ;
    this.bike.motion.speed = 0;
    this.auto = false;
    this.completed = false;
    this.syncMode();
    this.collisionCooldown = 3;
    this.stun = Math.max(0.2, 1 * (this.skills?.getStunDurationMultiplier?.() || 1));
    this.noticeTime = 4;
    this.crashCount++;
    if (actor) actor.pause = 1.4;
    this.impact.position.copy(this.bike.position);
    this.impact.position.y += 0.12;
    this.impact.visible = true;
    const actorType = actor?.type || "pedestrian";
    const label =
      actorType === "truck"
        ? "xe tải"
        : actorType === "car"
          ? "ô tô"
          : actorType === "scooter"
            ? "xe máy"
            : actorType === "bicycle"
              ? "xe đạp"
              : "người đi bộ";
    let lostHp = 0;
    if (actorType !== "player") {
      if (this.online?.canMove) {
        lostHp = this.combatStats?.previewTrafficCollisionDamage?.(actorType) || 0;
        this.online.sendTrafficCrash?.(actorType);
      } else {
        const trafficHit = this.combatStats?.applyTrafficCollisionDamage?.(actorType);
        if (trafficHit && !trafficHit.ignored && trafficHit.damage > 0) {
          lostHp = trafficHit.damage;
          this.bike.combatHitUntil = Date.now() + 260;
          this.combat?.fx?.show?.(`-${lostHp} HP`, this.bike.position, "#ff8f7a");
        }
      }
    }
    const actorHeading = Number.isFinite(actor?.heading)
      ? actor.heading
      : this.bike.motion.heading;
    const headOn = Math.cos(this.bike.motion.heading - actorHeading) < -0.4;
    const msgEl = this.collisionMessage || document.querySelector("#collision-message");
    if (msgEl) {
      const baseMsg =
        (actor?.isPolice
          ? patrolConfig.dialogue
          : actor?.isStudent
            ? `${collisionDialogue.student || "Cẩn thận bạn ơi!"} Bạn vừa va chạm với học sinh trong sân trường!`
            : actorType === "player"
              ? `Bạn vừa va chạm với ${actor?.name || "người chơi khác"}. Hãy giảm tốc và quan sát khi đi cùng nhau!`
              : collisionDialogue[actorType]) ||
        `${headOn ? "Bạn đã đi đối đầu và va chạm với" : "Bạn vừa va chạm với"} ${label}. Hãy cẩn thận hơn, đi bên phải, giảm tốc và quan sát phía trước!`;
      msgEl.textContent = lostHp > 0 ? `${baseMsg} (-${lostHp} HP)` : baseMsg;
    }
    const toast = this.collisionToast || document.querySelector("#collision-toast");
    if (toast) toast.hidden = false;
    this._collisionToastHidden = false;
    this.audio.collision();
    this.audio.speakCollision(
      actor?.isPolice ? "police" : actor?.isStudent ? "student" : actorType,
    );
    this.updateHud?.();
  }
  frame() {
    const rawDt = this.clock.getDelta();
    if (this.contextLost) return;
    this._frameCount++;
    if (
      this._frameCount % 30 === 0 &&
      this.renderer.getContext?.()?.isContextLost?.()
    ) {
      this.onContextLost?.({ preventDefault() {} });
      window.dispatchEvent(new CustomEvent("hue-webgl-lost"));
      return;
    }
    const dt = Number.isFinite(rawDt) ? Math.min(Math.max(rawDt, 0), 0.1) : 0.016;
    this.elapsed += dt;
    this.accumulator += dt;
    const fixed = 1 / this.quality.physicsHz;
    let steps = 0;
    this._inFrameLoop = true;
    while (this.accumulator >= fixed && steps++ < this.quality.maxSubsteps) {
      this.step(fixed);
      this.accumulator -= fixed;
    }
    this._inFrameLoop = false;
    if (steps > this.quality.maxSubsteps) this.accumulator = 0;
    if (this.sessionActive !== false) {
      this.traffic.step(dt, this.bike);
    }
    this.world.mobileTrees?.update(this.bike.position);
    this.traffic.mobileCars?.update(this.bike.position);
    this.traffic.desktopCars?.update?.(this.bike.position);
    if (this.elapsed > this.boundaryHintUntil && !this.boundaryHint.hidden) {
      this.boundaryHint.hidden = true;
    }
    this.world.update(this.elapsed, this.bike.position);
    this.online?.update(dt);
    this.charms?.update(dt, this.elapsed);
    this.expOrbs?.update(dt, this.elapsed);
    this.skills?.update?.(dt, this.elapsed);
    this.combatStats?.update?.(dt, this.elapsed);
    this.combat?.update(dt);
    this.monsters?.update?.(dt, this.elapsed);
    this.npcMerchants?.update?.(dt, this.elapsed);
    this.pvp?.update?.(dt, this.elapsed);
    this.gameMode?.update(dt, this.elapsed);
    this.riverActivities?.update?.(dt, this.elapsed);
    this.cafeLounge?.update?.(dt, this.elapsed);
    this.snackStalls?.update?.(dt, this.elapsed);
    this.youthRides?.update?.(dt, this.elapsed);
    this.binoculars?.update?.(dt, this.elapsed);
    const activeBoost = this.charms?.activeBoost;
    this.speedAura?.update(this.elapsed, {
      active: Boolean(activeBoost && this.charms.speedMultiplier > 1),
      tierId: activeBoost?.tier || "10",
      speed: this.bike.motion.speed,
    });
    updateMobileStaticScene(this.world, this.bike.position);
    this.world.mobileCrowd?.update(this.bike.position);
    if (this.impact.visible) {
      const age = 1 - Math.min(1, this.stun);
      this.impact.scale.setScalar(1 + age * 1.4);
      this.impact.children.forEach(
        (mesh) => (mesh.material.opacity = Math.max(0, 1 - age)),
      );
      if (this.stun === 0) this.impact.visible = false;
    }
    this.updateCamera(dt);
    if (this.elapsed >= this._nextAmbientTick) {
      this._nextAmbientTick = this.elapsed + 0.08;
      this.audio.setYouthParkMode?.(
        Boolean(
          this.world.youthPlayground?.isPlayerInside?.(
            this.bike.position.x,
            this.bike.position.z,
          ),
        ),
      );
      this.audio.update(
        this.bike,
        this.traffic.actors,
        this.cameraYaw +
          (Number.isFinite(this.input.drag.yaw) ? this.input.drag.yaw : 0),
        this.world.getCaHueBoats?.(),
      );
      const patrol = this.traffic.patrolWarning?.(this.bike);
      if (patrol) {
        this.audio.speakPatrolWarning();
        this.patrolNotice.hidden = false;
        this.patrolNoticeUntil = this.elapsed + 4;
      }
      if (this.elapsed > this.patrolNoticeUntil && !this.patrolNotice.hidden) {
        this.patrolNotice.hidden = true;
      }
      const vendors =
        this.world.getVendorPoints?.() || this.world.quangTrungCampus?.vendorPoints;
      if (
        vendors?.length &&
        !this.snackStalls?.isActive?.() &&
        !this.cafeLounge?.isActive?.() &&
        !this.riverActivities?.isActive?.() &&
        !this.youthRides?.isActive?.() &&
        !this.binoculars?.isActive?.()
      ) {
        const vendor = this.vendorCalls.update(this.elapsed, this.bike, vendors);
        if (vendor) {
          this.audio.speakVendorCall(vendor.vendorType);
          const line =
            collisionDialogue[vendor.vendorType] || vendor.dialogue || "";
          this.vendorNotice.textContent = `${vendor.title}: “${line}”`;
          this.vendorNotice.hidden = false;
          this.vendorNoticeUntil = this.elapsed + 4;
        }
      }
      if (this.elapsed > this.vendorNoticeUntil && !this.vendorNotice.hidden) {
        this.vendorNotice.hidden = true;
      }
      const church = this.world.dongChuaCuuTheChurch;
      const inChurchArea = Boolean(
        church?.isPlayerInArea?.(this.bike.position.x, this.bike.position.z),
      );
      if (this.churchBell?.update(this.elapsed, inChurchArea)) {
        const bellSrc = church.getBellSource?.();
        const heading =
          this.cameraYaw +
          (Number.isFinite(this.input.drag.yaw) ? this.input.drag.yaw : 0);
        const pan = bellSrc
          ? sourcePan(
              bellSrc.x - this.bike.position.x,
              bellSrc.z - this.bike.position.z,
              heading,
            )
          : 0;
        this.audio.playChurchBell?.({ pan });
        this.churchBellNotice.hidden = false;
        this.churchBellNoticeUntil = this.elapsed + 4.8;
      }
      if (this.elapsed > this.churchBellNoticeUntil && !this.churchBellNotice.hidden) {
        this.churchBellNotice.hidden = true;
      }
      if (this.elapsed > this.expNoticeUntil && this.expNotice && !this.expNotice.hidden) {
        this.expNotice.hidden = true;
      }
      if (this.elapsed > this.levelUpNoticeUntil && this.levelUpNotice && !this.levelUpNotice.hidden) {
        this.levelUpNotice.hidden = true;
      }
    }
    if (!this.nextHud || this.elapsed >= this.nextHud) {
      this.updateHud();
      this.nextHud = this.elapsed + 0.1;
    }
    if (!this.nextMapDraw || this.elapsed >= this.nextMapDraw) {
      this.drawMap();
      this.nextMapDraw = this.elapsed + 0.22;
    }
    if (this.renderer.shadowMap?.enabled && (this._frameCount & 1) === 1) {
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.renderer.render(this.scene, this.camera);
  }
  updateCamera(dt) {
    if (this.binoculars?.updateCamera?.(dt)) return;
    if (!Number.isFinite(this.cameraYaw))
      this.cameraYaw = this.bike.motion.heading || 0;
    const recenter = !!this.input.recenterRequested;
    if (recenter) {
      this.cameraYaw = Number.isFinite(this.bike.motion.heading)
        ? this.bike.motion.heading
        : 0;
      this.input.recenterRequested = false;
    }
    const touchVec = !this.auto ? this.input.touchVector : null;
    const onCruise = this.bike.stance === "cruise";
    const onRide = this.bike.stance === "ride";
    const activeYouthRide = onRide ? this.youthRides?.activeRide : null;
    const lockRideYaw = Boolean(activeYouthRide?.lockCameraYaw);
    let followRate = lockRideYaw ? 0 : onCruise ? 4.5 : onRide ? 6.5 : 12;
    let shouldEaseDrag =
      !onCruise &&
      !lockRideYaw &&
      !this.input.drag.active &&
      Math.abs(this.bike.motion.speed) > 0.25;
    if (touchVec?.active) {
      const forwardAlign = Math.cos(touchVec.angle);
      if (forwardAlign > 0.35) {
        followRate = 2.8 + 7.2 * forwardAlign;
      } else if (forwardAlign > -0.25) {
        followRate = 0.85;
        shouldEaseDrag = false;
      } else {
        followRate = 0;
        shouldEaseDrag = false;
      }
    }
    if (followRate > 0) {
      this.cameraYaw +=
        wrapAngle(this.bike.motion.heading - this.cameraYaw) *
        (1 - Math.exp(-followRate * dt));
    }
    if (shouldEaseDrag && Number.isFinite(this.input.drag.yaw)) {
      this.input.drag.yaw = damp(this.input.drag.yaw, 0, 2.8, dt);
      if (Math.abs(this.input.drag.yaw) < 0.002) this.input.drag.yaw = 0;
    }
    const dragYaw = Number.isFinite(this.input.drag.yaw)
      ? this.input.drag.yaw
      : 0;
    const dragPitch = Number.isFinite(this.input.drag.pitch)
      ? this.input.drag.pitch
      : 0.38;
    const targetZoom = Number.isFinite(this.input?.zoom)
      ? Math.max(0.52, Math.min(2.55, this.input.zoom))
      : 1;
    if (recenter || !Number.isFinite(this.cameraZoom)) {
      this.cameraZoom = targetZoom;
    } else {
      this.cameraZoom = damp(this.cameraZoom, targetZoom, 10, dt);
    }
    const zoom = this.cameraZoom;
    const zoomHeightScale = 1 + (zoom - 1) * 0.38;
    const onBike = this.bike.stance === "bike",
      onBoat = this.bike.stance === "boat",
      onFish = this.bike.stance === "fish",
      onCafe = this.bike.stance === "cafe",
      onSnack = this.bike.stance === "snack",
      yaw = this.cameraYaw + dragYaw + (onSnack ? -2.52 : 0),
      speed = Math.abs(this.bike.motion.speed),
      baseDist = onRide ? (activeYouthRide?.cameraDist || 5.4) : onCruise ? 8.2 : onBoat ? 5.6 : onFish ? 4.35 : onCafe ? 4.2 : onSnack ? 2.65 : onBike ? 4.85 : 3.9,
      camHeight = (onRide ? (activeYouthRide?.cameraHeight || 2.15) : onCruise ? 3.2 : onBoat ? 2.35 : onFish ? 2.08 : onCafe ? 1.95 : onSnack ? 1.44 : onBike ? 1.9 : 1.68) * zoomHeightScale,
      lookLift = onRide ? 0.95 : onCruise ? 1.35 : onBoat ? 1.1 : onFish ? 0.68 : onCafe ? 1.0 : onSnack ? 0.96 : onBike ? 1.15 : 0.98,
      distance = (baseDist + speed * 0.07) * zoom,
      p = this.bike.position;
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z))
      return;
    this.desired.set(
      p.x - Math.sin(yaw) * distance,
      p.y + camHeight + (dragPitch - 0.38) * (2.2 + 0.8 * zoom),
      p.z - Math.cos(yaw) * distance,
    );
    this.cameraTarget.set(p.x, p.y + lookLift, p.z);
    this.rayDirection.copy(this.desired).sub(this.cameraTarget);
    const maxDistance = this.rayDirection.length();
    if (maxDistance > 1e-4) {
      this.rayDirection.divideScalar(maxDistance);
      const regionId = this.world?.region?.id || null;
      const lastTarget = (this._lastCamRayTarget ??= new THREE.Vector3());
      const lastDesired = (this._lastCamRayDesired ??= new THREE.Vector3());
      const canReuseRay =
        !recenter &&
        this._camRayValid &&
        this._camRayRegionId === regionId &&
        this._camRayAge < 8 &&
        lastTarget.distanceToSquared(this.cameraTarget) < 0.0025 &&
        lastDesired.distanceToSquared(this.desired) < 0.0025;

      let hitDist = -1;
      if (canReuseRay) {
        this._camRayAge++;
        hitDist = this._lastCamRayHitDist;
      } else {
        this.ray.set(this.cameraTarget, this.rayDirection);
        this.ray.far = maxDistance;
        const nearObstacles = (this._nearCameraObstacles ??= []);
        nearObstacles.length = 0;
        const cx = this.cameraTarget.x,
          cy = this.cameraTarget.y,
          cz = this.cameraTarget.z;
        if (this.world.getCameraObstaclesNear) {
          this.world.getCameraObstaclesNear(cx, cy, cz, maxDistance, nearObstacles);
        } else {
          for (const obj of this.world.cameraObstacles) {
            if (!obj || !obj.visible) continue;
            const geo = obj.geometry;
            if (geo) {
              if (!geo.boundingSphere) geo.computeBoundingSphere();
              const s = geo.boundingSphere;
              if (s) {
                const reach = s.radius + maxDistance + 4;
                const wx = s.center.x + (obj.matrixWorld ? obj.matrixWorld.elements[12] : obj.position.x);
                const wy = s.center.y + (obj.matrixWorld ? obj.matrixWorld.elements[13] : obj.position.y);
                const wz = s.center.z + (obj.matrixWorld ? obj.matrixWorld.elements[14] : obj.position.z);
                const dx = wx - cx,
                  dy = wy - cy,
                  dz = wz - cz;
                if (dx * dx + dy * dy + dz * dz > reach * reach) continue;
              }
            }
            nearObstacles.push(obj);
          }
        }
        for (const obj of this.traffic.cameraObstacles(p)) {
          nearObstacles.push(obj);
        }
        const hit = nearObstacles.length > 0 ? this.ray.intersectObjects(nearObstacles, false)[0] : null;
        hitDist = hit ? hit.distance : -1;
        lastTarget.copy(this.cameraTarget);
        lastDesired.copy(this.desired);
        this._lastCamRayHitDist = hitDist;
        this._camRayRegionId = regionId;
        this._camRayAge = 0;
        this._camRayValid = true;
      }
      if (hitDist >= 0)
        this.desired
          .copy(this.cameraTarget)
          .addScaledVector(
            this.rayDirection,
            Math.max(0.8, hitDist - 0.35),
          );
    }
    if (this.stun > 0)
      this.desired.x += Math.sin(this.elapsed * 46) * this.stun * 0.08;
    const fishPull =
      onFish &&
      (this.bike.fishState?.phase === "reeling" ||
        this.bike.fishState?.phase === "caught")
        ? this.bike.fishState?.pullPulse || 0
        : 0;
    if (fishPull > 0.03) {
      this.desired.x += Math.sin(this.elapsed * 39) * fishPull * 0.032;
      this.desired.y += Math.cos(this.elapsed * 33) * fishPull * 0.02;
    }
    if (
      recenter ||
      !Number.isFinite(this.camera.position.x) ||
      !Number.isFinite(this.camera.position.y) ||
      !Number.isFinite(this.camera.position.z)
    )
      this.camera.position.copy(this.desired);
    else this.camera.position.lerp(this.desired, 1 - Math.exp(-10 * dt));
    const baseLookForward = onCruise ? 2.1 : onFish ? 1.2 : onSnack ? 0.35 : 1.8;
    const lookForward = baseLookForward * Math.min(1, zoom);
    const lookY = onCruise ? 1.28 : onFish ? 0.72 : onSnack ? 0.96 : 1.1;
    this.cameraTarget.set(
      p.x + Math.sin(yaw) * lookForward,
      p.y + lookY,
      p.z + Math.cos(yaw) * lookForward,
    );
    if (
      recenter ||
      !Number.isFinite(this.look.x) ||
      !Number.isFinite(this.look.y) ||
      !Number.isFinite(this.look.z)
    )
      this.look.copy(this.cameraTarget);
    else this.look.lerp(this.cameraTarget, 1 - Math.exp(-12 * dt));
    const boostMult = Math.max(
      this.charms?.speedMultiplier || 1,
      this.skills?.speedMultiplier || 1,
    );
    const speedNorm = Math.min(1, Math.abs(this.bike.motion.speed) / 7);
    const targetFov = 57 + (boostMult > 1 ? (boostMult - 1) * 14 * speedNorm : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.03) {
      this.camera.fov = damp(this.camera.fov, targetFov, 7, dt);
      this.camera.updateProjectionMatrix();
    }
    this.camera.lookAt(this.look);
  }
  updateHud() {
    this.view.updateHud(this);
  }
  drawMap() {
    this.view.drawMap(this);
  }
  resize() {
    if (innerWidth <= 0 || innerHeight <= 0) return;
    const dpr = Number.isFinite(window.devicePixelRatio) && window.devicePixelRatio > 0 ? window.devicePixelRatio : 1;
    this.quality.pixelRatio = Math.min(dpr, this.quality.mobile ? 2 : 1.5);
    this.renderer.setPixelRatio(Math.min(Math.max(1, dpr), 1.5));
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(innerWidth, innerHeight);
  }
  handleProgressionEvent(detail) {
    if (!detail) return;
    if (detail.landmarkId) {
      this.visitedLandmarks.add(detail.landmarkId);
      this.pendingLandmarks.delete(detail.landmarkId);
    }
    const gainedExp = Math.max(0, Math.floor(Number(detail.gainedExp) || 0));
    const gainedCoins = Math.max(0, Math.floor(Number(detail.gainedCoins) || 0));
    if ((gainedExp > 0 || gainedCoins > 0) && this.expNotice) {
      const suffix = detail.label ? ` · ${detail.label}` : "";
      this.expNotice.textContent = `✨ +${gainedExp} EXP · +${gainedCoins} Xu${suffix}`;
      this.expNotice.hidden = false;
      this.expNoticeUntil = (this.elapsed || 0) + 3.2;
    }
    const tm = detail.talentMilestone || null;
    const hasTalentNotice = Boolean(
      tm && (tm.justUnlockedLv10 || (tm.unlocked && tm.totalGainedPoints > 0)),
    );
    if ((detail.levelUp || hasTalentNotice) && this.levelUpNotice) {
      if (detail.levelUp) {
        this.audio?.playLevelUp?.();
      }
      const lvl = Math.max(1, Math.floor(Number(detail.newLevel || tm?.newLevel) || 2));
      const rankTitle = detail.title || getLevelTitle(lvl);
      const unlocks = Array.isArray(detail.newlyUnlockedAvatars)
        ? detail.newlyUnlockedAvatars
            .map((entry) => {
              if (entry && typeof entry === "object") {
                return entry.label || AVATAR_CATALOG.find((a) => a.id === entry.id)?.label || entry.id;
              }
              return AVATAR_CATALOG.find((a) => a.id === entry)?.label || entry;
            })
            .filter(Boolean)
        : [];
      const skillUnlocks = Array.isArray(detail.newlyUnlockedSkills)
        ? detail.newlyUnlockedSkills
            .map((s) => `${s.name} (Lv.${s.unlockLevel})`)
            .filter(Boolean)
        : [];
      const eligibleRanks = Array.isArray(detail.newlyEligibleSkillRanks)
        ? detail.newlyEligibleSkillRanks
            .map((r) => `${r.name} · Bậc ${r.rank}`)
            .filter(Boolean)
        : [];
      this.levelUpNotice.replaceChildren();
      const heading = document.createElement("strong");
      if (detail.levelUp) {
        heading.textContent = `🎉 CHÚC MỪNG LÊN CẤP Lv.${lvl} · ${rankTitle}`;
      } else {
        heading.textContent = `🌟 CỘT MỐC THIÊN PHÚ MỚI!`;
      }
      this.levelUpNotice.append(heading);
      if (tm?.justUnlockedLv10) {
        const unlockTalentLine = document.createElement("span");
        unlockTalentLine.className = "level-up-talent-highlight";
        unlockTalentLine.textContent = `✨ ĐÃ MỞ KHÓA TÍNH NĂNG MỚI: Cây Thiên Phú (Bị động)! Nhận ngay +${tm.gainedLevelPoints || 5} Điểm Thiên Phú`;
        this.levelUpNotice.append(unlockTalentLine);
      } else if (tm?.unlocked && tm.gainedLevelPoints > 0) {
        const talentLvlLine = document.createElement("span");
        talentLvlLine.className = "level-up-talent-highlight";
        const milestoneTag = lvl % 10 === 0 ? `Mốc Lv.${lvl}` : "Lên cấp";
        talentLvlLine.textContent = `🌟 +${tm.gainedLevelPoints} Điểm Thiên Phú (${milestoneTag})`;
        this.levelUpNotice.append(talentLvlLine);
      }
      if (tm?.unlocked && tm.gainedBossPoints > 0) {
        const bossTalentLine = document.createElement("span");
        bossTalentLine.className = "level-up-talent-highlight";
        bossTalentLine.textContent = `👑 Đánh gục ${tm.reachedBossMilestone || tm.newBossKills} Boss: +${tm.gainedBossPoints} Điểm Thiên Phú!`;
        this.levelUpNotice.append(bossTalentLine);
      }
      if (unlocks.length > 0) {
        const unlockLine = document.createElement("span");
        unlockLine.textContent = `Mở khóa nhân vật mới: ${unlocks.join(", ")}`;
        this.levelUpNotice.append(unlockLine);
      }
      if (skillUnlocks.length > 0) {
        const skillLine = document.createElement("span");
        skillLine.textContent = `Mở khóa kỹ năng mới: ${skillUnlocks.join(", ")} · Vào Kỹ năng để trang bị`;
        this.levelUpNotice.append(skillLine);
      }
      if (eligibleRanks.length > 0) {
        const rankLine = document.createElement("span");
        rankLine.textContent = `Đủ cấp nâng bậc (tùy chọn dùng Xu): ${eligibleRanks.slice(0, 3).join(", ")}${eligibleRanks.length > 3 ? "…" : ""}`;
        this.levelUpNotice.append(rankLine);
      }
      if (hasTalentNotice && typeof this.onOpenInventoryShop === "function") {
        const actionBtn = document.createElement("button");
        actionBtn.type = "button";
        actionBtn.className = "level-up-talent-btn";
        actionBtn.textContent = tm?.justUnlockedLv10
          ? "🌟 Khám phá Cây Thiên Phú ngay"
          : "🌟 Cộng Điểm Thiên Phú";
        actionBtn.addEventListener("click", () => {
          if (this.levelUpNotice) this.levelUpNotice.hidden = true;
          this.onOpenInventoryShop?.({ tab: "talents" });
        });
        this.levelUpNotice.append(actionBtn);
      }
      this.levelUpNotice.hidden = false;
      this.levelUpNoticeUntil = (this.elapsed || 0) + (tm?.justUnlockedLv10 ? 7.5 : 5.5);
    }
  }
  handleLocalProgressionGain({
    exp = 0,
    coins = 0,
    source = "activity",
    label = "",
    landmarkId = null,
    bossKillCounted = false,
  } = {}) {
    if (typeof this.onLocalProgression === "function") {
      this.onLocalProgression({ exp, coins, source, label, landmarkId, bossKillCounted });
      return;
    }
    const activeAv = this.bike?.avatarId || this.session?.account?.selectedAvatar || "boy";
    const activeChar = Array.isArray(this.session?.account?.characters)
      ? this.session.account.characters.find((c) => c.avatarId === activeAv) || null
      : null;
    const baseLevel = Math.max(1, Number(activeChar?.level ?? this.session?.account?.level) || 1);
    const baseExp = Math.max(0, Number(activeChar?.exp ?? this.session?.account?.exp) || 0);
    const baseCoins = Math.max(0, Number(activeChar?.coins ?? this.session?.account?.coins) || 0);
    const result = applyExpGain(
      { level: baseLevel, exp: baseExp, coins: baseCoins },
      { expDelta: exp, coinsDelta: coins },
    );
    this.handleProgressionEvent({
      source,
      label,
      landmarkId,
      gainedExp: exp,
      gainedCoins: coins,
      levelUp: result.levelUp,
      previousLevel: result.previousLevel,
      newLevel: result.level,
      title: result.title,
      newlyUnlockedAvatars: result.newlyUnlockedAvatars,
    });
  }
  onLandmarkVisited(lm) {
    if (!lm?.id || this.sessionActive === false) return;
    if (this.visitedLandmarks.has(lm.id) || this.pendingLandmarks.has(lm.id)) {
      return;
    }
    if (this.online) {
      this.pendingLandmarks.add(lm.id);
      this.online.sendVisitLandmark(lm.id);
      return;
    }
    this.visitedLandmarks.add(lm.id);
    const mult = this.skills?.getRewardBonusMultipliers?.("landmark") || {
      expMult: 1,
      coinMult: 1,
    };
    this.handleLocalProgressionGain({
      exp: Math.round(40 * mult.expMult),
      coins: Math.round(10 * mult.coinMult),
      source: "landmark",
      label: lm.title || lm.id,
      landmarkId: lm.id,
    });
    this.skills?.onInteractionReward?.("landmark");
  }
  onYouthRideReward(rideId) {
    if (this.sessionActive === false) return;
    const now = Date.now();
    if (now - this._lastYouthRewardAt < 15000) return;
    this._lastYouthRewardAt = now;
    if (this.online) {
      this.online.sendYouthReward(rideId);
      return;
    }
    const mult = this.skills?.getRewardBonusMultipliers?.("youth_ride") || {
      expMult: 1,
      coinMult: 1,
    };
    this.handleLocalProgressionGain({
      exp: Math.round(15 * mult.expMult),
      coins: Math.round(5 * mult.coinMult),
      source: "youth_ride",
      label: "Trung tâm Thanh Thiếu Nhi",
    });
    this.skills?.onInteractionReward?.("youth_ride");
  }
  getActiveCharacterLevel() {
    if (typeof this.getActiveCharacterSummary === "function") {
      return Math.max(1, Math.floor(Number(this.getActiveCharacterSummary()?.level) || 1));
    }
    const activeAv = this.bike?.avatarId || this.session?.account?.selectedAvatar || "boy";
    const activeChar = Array.isArray(this.session?.account?.characters)
      ? this.session.account.characters.find((c) => c.avatarId === activeAv) || null
      : null;
    return Math.max(1, Math.floor(Number(activeChar?.level ?? this.session?.account?.level) || 1));
  }
  getActiveCharacterCoins() {
    if (typeof this.getActiveCharacterSummary === "function") {
      return Math.max(0, Math.floor(Number(this.getActiveCharacterSummary()?.coins) || 0));
    }
    const activeAv = this.bike?.avatarId || this.session?.account?.selectedAvatar || "boy";
    const activeChar = Array.isArray(this.session?.account?.characters)
      ? this.session.account.characters.find((c) => c.avatarId === activeAv) || null
      : null;
    return Math.max(0, Math.floor(Number(activeChar?.coins ?? this.session?.account?.coins) || 0));
  }
  getBinocularsRewardExp() {
    return computeBinocularsKissExp(this.getActiveCharacterLevel());
  }
  trySpendBinocularsRentalCoins(cost = BINOCULARS_RENTAL_COST_COINS) {
    const safeCost = Math.max(0, Math.floor(Number(cost) || BINOCULARS_RENTAL_COST_COINS));
    const curCoins = this.getActiveCharacterCoins();
    if (curCoins < safeCost) {
      return { ok: false, coins: curCoins, required: safeCost };
    }
    if (this.online) {
      const res =
        typeof this.onLocalSpendCoins === "function"
          ? this.onLocalSpendCoins({
              amount: safeCost,
              source: "binoculars_rent",
              label: "Thuê ống nhòm Bến Me",
            })
          : { ok: true, coins: curCoins - safeCost, spent: safeCost };
      if (!res?.ok) return res;
      this.online.sendBinocularsRent?.();
      return res;
    }
    if (typeof this.onLocalSpendCoins === "function") {
      return this.onLocalSpendCoins({
        amount: safeCost,
        source: "binoculars_rent",
        label: "Thuê ống nhòm Bến Me",
      });
    }
    return { ok: true, coins: curCoins - safeCost, spent: safeCost };
  }
  onBinocularsSpotReward(spotId, spotKind = "grass", _expOverride = null) {
    if (this.sessionActive === false) return;
    const now = Date.now();
    if (now - this._lastBinocularsRewardAt < 350) return;
    this._lastBinocularsRewardAt = now;
    if (this.online) {
      this.online.sendBinocularsReward(spotId, spotKind);
      return;
    }
    const rewardExp = this.getBinocularsRewardExp();
    this.handleLocalProgressionGain({
      exp: rewardExp,
      coins: 0,
      source: "binoculars",
      label: "Ống nhòm Bến Me",
    });
    this.skills?.onInteractionReward?.("binoculars");
  }
}
