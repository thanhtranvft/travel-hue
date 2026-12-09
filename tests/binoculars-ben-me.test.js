import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import * as THREE from "three";
import { createBenMeVista } from "../src/modules/areas/quoc-hoc/view/BenMeVista.js";
import {
  BINOCULARS_DEFAULT_ZOOM,
  BINOCULARS_RENTAL_COST_COINS,
  BINOCULARS_ZOOM_MAX,
  BinocularsController,
} from "../src/core/world/BinocularsController.js";
import { computeBinocularsKissExp } from "../src/core/progression/progressionCatalog.js";
import { BINOCULARS_LAUGH_URL } from "../src/core/audio/CityAudio.js";
import { Room } from "../server/Room.js";
import { MemoryAccountStore } from "../server/progression/AccountStore.js";
import { PROTOCOL_VERSION } from "../src/core/network/protocol.js";
import { createWorkerAreasMap } from "../worker/areasData.js";

function createMockBiaPark() {
  const heading = 0.54;
  const center = { x: 480.44, z: -498.06 };
  const cosY = Math.cos(heading);
  const sinY = Math.sin(heading);
  return {
    toWorld: (lx, lz) => ({
      x: center.x + lx * cosY + lz * sinY,
      z: center.z - lx * sinY + lz * cosY,
    }),
  };
}

function createFakeWorld(biaPark) {
  return {
    scene: new THREE.Scene(),
    riverRings: [],
    region: { id: "quoc-hoc" },
    biaPark,
    groundAt: (_x, _z, refY = 0.14) => refY,
    canRide: (x, z) => (biaPark?.canRide ? biaPark.canRide(x, z) : true),
  };
}

test("BenMeVista builds south-bank NPC kiosk and expanded Bến Me families, swimmers, and couple spots", () => {
  const biaPark = createMockBiaPark();
  const world = createFakeWorld(biaPark);
  const vista = createBenMeVista(world, biaPark, { rng: () => 0.42 });

  assert.ok(vista);
  assert.ok(vista.standWorld);
  assert.ok(vista.viewOrigin);
  assert.ok(vista.exitWorld);

  // Kiosk collider blocks standing directly inside tripod pedestal (<0.95m) and leaves exit walkable
  assert.equal(vista.canRide(vista.standWorld.x, vista.standWorld.z), false);
  assert.notEqual(vista.canRide(vista.exitWorld.x, vista.exitWorld.z), false);

  // Expanded opposite riverbank Bến Me actors & kissing spots across all 3 cover types
  assert.ok(vista.swimmers.length >= 10);
  assert.ok(vista.families.length >= 12);
  assert.ok(vista.kissingSpots.length >= 20);

  const coverTypes = new Set(vista.kissingSpots.map((s) => s.coverType));
  assert.ok(coverTypes.has("grass"));
  assert.ok(coverTypes.has("behind-bush"));
  assert.ok(coverTypes.has("behind-tree"));

  // Active kissing couples display 3D heart particles, while idle couples keep hearts hidden
  vista.startRentalTurn(60);
  vista.update(1.2);
  const active = vista.getActiveKissSpots();
  const inactive = vista.kissingSpots.find((s) => !s.isKissing);
  assert.ok(active.length >= 6);
  assert.equal(active[0].heartGroup.visible, true);
  assert.ok(active[0].hearts.length >= 6);
  assert.ok(inactive);
  assert.equal(inactive.heartGroup.visible, false);
});

test("Binoculars laugh WAV recording exists and has a valid RIFF/WAVE header", async () => {
  const bytes = await readFile(new URL(BINOCULARS_LAUGH_URL));
  assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
  assert.equal(bytes.toString("ascii", 8, 12), "WAVE");
  assert.ok(bytes.length > 1000);
  assert.ok(decodeURIComponent(BINOCULARS_LAUGH_URL).includes("2026-12-08 20-42-41"));
});

test("computeBinocularsKissExp scales smoothly from 100 to 500 EXP with character level", () => {
  assert.equal(computeBinocularsKissExp(1), 100);
  assert.equal(computeBinocularsKissExp(2), 125);
  assert.equal(computeBinocularsKissExp(5), 200);
  assert.equal(computeBinocularsKissExp(9), 300);
  assert.equal(computeBinocularsKissExp(17), 500);
  assert.equal(computeBinocularsKissExp(40), 500);
});

test("BinocularsController charges 100 Xu per turn, defaults to 8x (max 12x), plays laugh sound on click, and scales EXP by level", () => {
  const biaPark = createMockBiaPark();
  const vista = createBenMeVista(createFakeWorld(biaPark), biaPark, {
    rng: () => 0.35,
  });

  let coins = 50;
  let level = 5;
  let laughCount = 0;
  const awarded = [];

  const fakeGame = {
    elapsed: 10,
    sessionActive: true,
    isLoadingRegion: false,
    onlinePending: false,
    auto: true,
    cameraYaw: 0.2,
    camera: new THREE.PerspectiveCamera(57, 1.6, 0.2, 1600),
    input: {
      keys: new Set(),
      drag: { yaw: 0, pitch: 0.38 },
      reset() {},
    },
    audio: {
      tryUnlock() {},
      playBinocularsLaugh() {
        laughCount += 1;
        return true;
      },
    },
    bike: {
      visible: true,
      transportMode: "foot",
      stance: "walk",
      position: new THREE.Vector3(
        vista.standWorld.x + 1.2,
        0.14,
        vista.standWorld.z + 1.2,
      ),
      rotation: new THREE.Euler(0, 0, 0, "YXZ"),
      motion: { heading: 0, speed: 3, lean: 0 },
      setActivityStance(s) {
        this.stance = s || "walk";
      },
      update() {},
    },
    world: {
      region: { id: "quoc-hoc" },
      benMeVista: vista,
      groundAt: () => 0.14,
      canRide: (x, z) => vista.canRide(x, z) !== false,
    },
    syncMode() {},
    updateHud() {},
    getActiveCharacterLevel: () => level,
    getActiveCharacterCoins: () => coins,
    trySpendBinocularsRentalCoins: (cost) => {
      if (coins < cost) return { ok: false, coins, required: cost };
      coins -= cost;
      return { ok: true, coins, spent: cost };
    },
    onBinocularsSpotReward(spotId, spotKind, rewardExp) {
      awarded.push({ spotId, spotKind, rewardExp });
    },
  };

  const ctrl = new BinocularsController(fakeGame);
  assert.equal(ctrl.isNearNpc(), true);

  // Insufficient Xu (< 100) prevents entering
  assert.equal(ctrl.enter(), false);
  assert.equal(ctrl.isActive(), false);
  assert.equal(coins, 50);

  // With 250 Xu, entering deducts 100 Xu and sets default zoom +8 (max +12)
  coins = 250;
  assert.equal(ctrl.enter(), true);
  assert.equal(coins, 150);
  assert.equal(ctrl.isActive(), true);
  assert.equal(BINOCULARS_DEFAULT_ZOOM, 8);
  assert.equal(BINOCULARS_ZOOM_MAX, 12);
  assert.equal(ctrl.opticalZoom, 8);
  assert.equal(fakeGame.bike.visible, false);
  assert.equal(fakeGame.auto, false);
  assert.equal(ctrl.timeLeft, 60);

  // Panning far past limits stays clamped strictly to Bến Me opposite riverbank corridor
  ctrl.panBy(5.0, 2.5);
  assert.equal(ctrl.panYaw, vista.panLimit);
  assert.equal(ctrl.pitch, vista.pitchMax);
  ctrl.panBy(-12.0, -5.0);
  assert.equal(ctrl.panYaw, -vista.panLimit);
  assert.equal(ctrl.pitch, vista.pitchMin);

  // Optical zoom clamps within 2.0x .. 12.0x
  ctrl.setOpticalZoom(18);
  assert.equal(ctrl.opticalZoom, 12);
  ctrl.setOpticalZoom(1);
  assert.equal(ctrl.opticalZoom, 2);
  ctrl.setOpticalZoom(8);

  // Aim directly at an unobstructed active kissing spot
  const active = vista.ensureActiveKissOpportunity(0, 20);
  let targetSpot = active.find((s) => s.coverType !== "behind-tree");
  if (!targetSpot) {
    targetSpot = vista.kissingSpots.find((s) => s.coverType === "grass");
    targetSpot.isKissing = true;
    targetSpot.kissEndsAt = 50;
  }
  const dx = targetSpot.focusWorld.x - vista.viewOrigin.x;
  const dy = targetSpot.focusWorld.y - vista.viewOrigin.y;
  const dz = targetSpot.focusWorld.z - vista.viewOrigin.z;
  const targetYaw = Math.atan2(dx, dz);
  const horiz = Math.hypot(dx, dz);
  const targetPitch = Math.atan2(dy, horiz);

  const deltaPan = Math.atan2(
    Math.sin(targetYaw - vista.panCenterYaw),
    Math.cos(targetYaw - vista.panCenterYaw),
  );
  ctrl.panYaw = deltaPan;
  ctrl.pitch = targetPitch;

  // Simply aiming without clicking spots the target in the reticle, without auto-claiming
  for (let i = 0; i < 6; i++) {
    fakeGame.elapsed += 0.1;
    vista.update(fakeGame.elapsed);
    ctrl.update(0.1, fakeGame.elapsed);
    ctrl.updateCamera(0.1);
  }
  assert.equal(ctrl.spottedSpotId, targetSpot.id);
  assert.equal(awarded.length, 0);
  assert.equal(laughCount, 0);

  // Clicking on the spotted couple triggers the laugh WAV & awards level-scaled EXP (Lv.5 = 200 EXP)
  assert.equal(ctrl.clickTarget(), true);
  assert.equal(laughCount, 1);
  assert.equal(awarded.length, 1);
  assert.equal(awarded[0].spotId, targetSpot.id);
  assert.equal(awarded[0].rewardExp, 200);
  assert.equal(ctrl.turnSpottedCount, 1);

  // Renewing rental deducts another 100 Xu, then rejects if < 100 Xu
  assert.equal(ctrl.renewRental(), true);
  assert.equal(coins, 50);
  assert.equal(ctrl.renewRental(), false);
  assert.equal(coins, 50);

  // Guaranteed kissing opportunity persists across a 60s turn
  for (let sec = 12; sec <= 60; sec += 4) {
    fakeGame.elapsed += 4;
    vista.update(fakeGame.elapsed);
    ctrl.update(0.1, fakeGame.elapsed);
    assert.ok(
      vista.getActiveKissSpots().length >= 1,
      `Expected >=1 kissing couple active at elapsed=${fakeGame.elapsed}`,
    );
  }

  assert.equal(ctrl.exit(), true);
  assert.equal(ctrl.isActive(), false);
  assert.equal(fakeGame.bike.visible, true);
  assert.equal(fakeGame.camera.fov, 57);
  assert.equal(BINOCULARS_RENTAL_COST_COINS, 100);
});

test("Binoculars reticle follows mouse cursor and only direct clicks on kissing couples award EXP and laugh sound", () => {
  const biaPark = createMockBiaPark();
  const vista = createBenMeVista(createFakeWorld(biaPark), biaPark, {
    rng: () => 0.48,
  });

  let coins = 200;
  let laughCount = 0;
  const awarded = [];
  const fakeSurface = {
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 600 }),
  };

  const fakeGame = {
    elapsed: 1,
    camera: new THREE.PerspectiveCamera(57, 1000 / 600, 0.2, 1600),
    renderer: { domElement: fakeSurface },
    input: { keys: new Set(), drag: { yaw: 0, pitch: 0.38 }, reset() {} },
    audio: {
      tryUnlock() {},
      playBinocularsLaugh() {
        laughCount += 1;
        return true;
      },
    },
    bike: {
      visible: true,
      position: new THREE.Vector3(vista.standWorld.x + 1.0, 0.14, vista.standWorld.z + 1.0),
      rotation: new THREE.Euler(0, 0, 0, "YXZ"),
      motion: { heading: 0, speed: 0, lean: 0 },
      update() {},
    },
    world: {
      region: { id: "quoc-hoc" },
      benMeVista: vista,
      groundAt: () => 0.14,
      canRide: (x, z) => vista.canRide(x, z) !== false,
    },
    getActiveCharacterLevel: () => 9,
    getActiveCharacterCoins: () => coins,
    trySpendBinocularsRentalCoins: (cost) => {
      coins -= cost;
      return { ok: true, coins, spent: cost };
    },
    onBinocularsSpotReward(spotId, spotKind, rewardExp) {
      awarded.push({ spotId, spotKind, rewardExp });
    },
  };

  const ctrl = new BinocularsController(fakeGame);
  const reticleClasses = new Set();
  ctrl.ui = {
    promptEl: { hidden: false },
    overlayEl: { hidden: true },
    reticleEl: {
      style: { left: "", top: "" },
      classList: {
        toggle(name, force) {
          if (force) reticleClasses.add(name);
          else reticleClasses.delete(name);
        },
        remove(name) {
          reticleClasses.delete(name);
        },
      },
    },
    progressCircle: { style: { strokeDashoffset: "" } },
    lockCaption: { textContent: "", hidden: true },
    zoneEl: { textContent: "" },
    timerEl: { textContent: "", classList: { toggle() {} } },
    countEl: { textContent: "" },
    renewBtn: { hidden: true },
    bannerEl: { textContent: "", hidden: true },
    zoomLabelEl: { textContent: "" },
    presetButtons: [],
  };

  assert.equal(ctrl.enter(), true);
  ctrl._boundSurface = fakeSurface;

  const targetSpot = vista.kissingSpots.find((s) => s.coverType === "grass");
  targetSpot.isKissing = true;
  targetSpot.kissEndsAt = 50;

  // Center camera on targetSpot so it is right in the middle of the viewport
  const dx = targetSpot.focusWorld.x - vista.viewOrigin.x;
  const dy = targetSpot.focusWorld.y - vista.viewOrigin.y;
  const dz = targetSpot.focusWorld.z - vista.viewOrigin.z;
  const targetYaw = Math.atan2(dx, dz);
  ctrl.panYaw = Math.atan2(
    Math.sin(targetYaw - vista.panCenterYaw),
    Math.cos(targetYaw - vista.panCenterYaw),
  );
  ctrl.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  ctrl.updateCamera(10);
  fakeGame.camera.updateMatrixWorld(true);

  const proj = targetSpot.focusWorld.clone().project(fakeGame.camera);
  const spotScreenX = (proj.x * 0.5 + 0.5) * 1000;
  const spotScreenY = (-proj.y * 0.5 + 0.5) * 600;

  // 1. Moving mouse into empty sky corner moves reticle there without false spot lock or EXP
  ctrl._onWindowPointerMove({ pointerType: "mouse", clientX: 80, clientY: 90, target: fakeSurface });
  assert.equal(ctrl.cursorX, 80);
  assert.equal(ctrl.cursorY, 90);
  assert.equal(ctrl.ui.reticleEl.style.left, "80px");
  assert.equal(ctrl.ui.reticleEl.style.top, "90px");
  assert.equal(reticleClasses.has("is-locking"), false);

  // 2. Clicking empty space must NOT fall back to claiming the center target
  assert.equal(ctrl.handleViewportClick(80, 90), false);
  assert.equal(awarded.length, 0);
  assert.equal(laughCount, 0);

  // 3. Moving mouse onto the active kissing couple locks the reticle without claiming EXP/sound yet
  ctrl._onWindowPointerMove({
    pointerType: "mouse",
    clientX: spotScreenX,
    clientY: spotScreenY,
    target: fakeSurface,
  });
  assert.equal(ctrl.ui.reticleEl.style.left, `${spotScreenX}px`);
  assert.equal(ctrl.ui.reticleEl.style.top, `${spotScreenY}px`);
  assert.equal(ctrl.spottedSpotId, targetSpot.id);
  assert.equal(reticleClasses.has("is-locking"), true);
  assert.equal(awarded.length, 0);
  assert.equal(laughCount, 0);

  // 4. Clicking directly on the kissing couple awards Lv.9 EXP (+300) and plays Ê Ê laugh sound
  assert.equal(ctrl.handleViewportClick(spotScreenX, spotScreenY), true);
  assert.equal(laughCount, 1);
  assert.equal(awarded.length, 1);
  assert.equal(awarded[0].spotId, targetSpot.id);
  assert.equal(awarded[0].rewardExp, 300);

  // 5. Clicking again immediately after claiming returns false (already spotted)
  assert.equal(ctrl.handleViewportClick(spotScreenX, spotScreenY), false);
  assert.equal(laughCount, 1);
  assert.equal(awarded.length, 1);
});

test("Server Room.binocularsRent charges 100 Xu and Room.binocularsReward awards 100-500 level-scaled EXP", async () => {
  const store = new MemoryAccountStore({ pepper: "test-pepper" });
  const created = await store.createGuestAccount({
    name: "Thính Giả Huế",
    selectedAvatar: "boy",
  });
  const areas = createWorkerAreasMap();
  let now = 10_000;
  const room = new Room(areas, {
    now: () => now,
    accountStore: store,
  });
  const msgs = [];
  const joined = room.join(
    {
      version: PROTOCOL_VERSION,
      name: "Thính Giả Huế",
      region: "quoc-hoc",
      avatar: "boy",
      accountSessionToken: created.sessionToken,
    },
    (m) => msgs.push(m),
    { accountData: created },
  );
  const player = joined.player;
  assert.ok(player);

  // Move player to Bia Quoc Hoc / Firefly south shore deck junction
  player.x = 532;
  player.z = -504;

  // Rejects rental with < 100 Xu and rejects reward without active rental
  player.accountCoins = 40;
  assert.equal(room.binocularsRent(player), false);
  assert.equal(room.binocularsReward(player, "grass-center", "grass"), false);

  // Renting deducts 100 Xu and syncs inventory
  player.accountCoins = 250;
  assert.equal(room.binocularsRent(player), true);
  assert.equal(player.accountCoins, 150);
  const rentAcks = msgs.filter((m) => m.type === "binoculars_rent_ack");
  assert.equal(rentAcks.length, 2);
  assert.equal(rentAcks[0].ok, false);
  assert.equal(rentAcks[0].error, "INSUFFICIENT_COINS");
  assert.equal(rentAcks[1].ok, true);
  assert.equal(rentAcks[1].coins, 150);
  assert.equal(rentAcks[1].spent, 100);

  // Lv.1 spot reward = +100 EXP -> levels player to Lv.2
  assert.equal(room.binocularsReward(player, "grass-center", "grass"), true);
  let progMsgs = msgs.filter((m) => m.type === "progression");
  assert.equal(progMsgs.length, 1);
  assert.equal(progMsgs[0].gainedExp, 100);
  assert.equal(progMsgs[0].source, "binoculars");
  assert.equal(player.accountLevel, 2);

  // Re-claiming same spot within cooldown or spamming immediately is blocked
  now += 500;
  assert.equal(room.binocularsReward(player, "grass-center", "grass"), false);
  now += 5000;
  assert.equal(room.binocularsReward(player, "grass-center", "grass"), false);

  // Different spot at Lv.2 after global cooldown awards +125 EXP
  assert.equal(
    room.binocularsReward(player, "behind-tree-center", "behind-tree"),
    true,
  );
  progMsgs = msgs.filter((m) => m.type === "progression");
  assert.equal(progMsgs.length, 2);
  assert.equal(progMsgs[1].gainedExp, 125);
  assert.equal(progMsgs[1].source, "binoculars");

  // High-level character (Lv.20) hits capped +500 EXP
  now += 10000;
  player.accountLevel = 20;
  assert.equal(room.binocularsReward(player, "grass-east", "grass"), true);
  progMsgs = msgs.filter((m) => m.type === "progression");
  assert.equal(progMsgs[2].gainedExp, 500);

  // Reject when player is far away or in another region
  now += 10000;
  player.x = 2000;
  assert.equal(room.binocularsReward(player, "bush-west", "behind-bush"), false);

  player.x = 532;
  player.region = "truong-tien";
  assert.equal(room.binocularsReward(player, "bush-west", "behind-bush"), false);
});
