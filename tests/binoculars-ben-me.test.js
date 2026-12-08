import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { createBenMeVista } from "../src/modules/areas/quoc-hoc/view/BenMeVista.js";
import { BinocularsController } from "../src/core/world/BinocularsController.js";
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

test("BenMeVista builds south-bank NPC kiosk at Bia/Firefly deck junction and rich Bến Me north-bank life", () => {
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

  // Opposite riverbank Bến Me actors & kissing spots across all 3 cover types
  assert.ok(vista.swimmers.length >= 6);
  assert.ok(vista.families.length >= 4);
  assert.ok(vista.kissingSpots.length >= 9);

  const coverTypes = new Set(vista.kissingSpots.map((s) => s.coverType));
  assert.ok(coverTypes.has("grass"));
  assert.ok(coverTypes.has("behind-bush"));
  assert.ok(coverTypes.has("behind-tree"));

  // Active kissing couple displays 3D heart particles
  vista.startRentalTurn(60);
  vista.update(1.2);
  const active = vista.getActiveKissSpots();
  assert.ok(active.length >= 1);
  assert.equal(active[0].heartGroup.visible, true);
  assert.ok(active[0].hearts.length >= 4);
});

test("BinocularsController enters first-person opposite-bank clamped view, locks onto kissing couple for +100 EXP, and restores state on exit", () => {
  const biaPark = createMockBiaPark();
  const vista = createBenMeVista(createFakeWorld(biaPark), biaPark, {
    rng: () => 0.35,
  });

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
    onBinocularsSpotReward(spotId, spotKind) {
      awarded.push({ spotId, spotKind });
    },
  };

  const ctrl = new BinocularsController(fakeGame);
  assert.equal(ctrl.isNearNpc(), true);
  assert.equal(ctrl.enter(), true);
  assert.equal(ctrl.isActive(), true);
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

  // Optical zoom clamps within 2.0x .. 6.0x
  ctrl.setOpticalZoom(9);
  assert.equal(ctrl.opticalZoom, 6);
  ctrl.setOpticalZoom(1);
  assert.equal(ctrl.opticalZoom, 2);

  // Aim directly at an unobstructed active kissing spot (e.g. a grass spot) and step update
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

  for (let i = 0; i < 12; i++) {
    fakeGame.elapsed += 0.1;
    vista.update(fakeGame.elapsed);
    ctrl.update(0.1, fakeGame.elapsed);
    ctrl.updateCamera(0.1);
  }

  assert.ok(awarded.length >= 1);
  assert.equal(awarded[0].spotId, targetSpot.id);
  assert.ok(ctrl.turnSpottedCount >= 1);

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
});

test("Server Room.binocularsReward awards +100 EXP in quoc-hoc near Bia stand and rejects abuse", async () => {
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

  // Different spot after global cooldown succeeds for another +100 EXP
  assert.equal(
    room.binocularsReward(player, "behind-tree-center", "behind-tree"),
    true,
  );
  progMsgs = msgs.filter((m) => m.type === "progression");
  assert.equal(progMsgs.length, 2);
  assert.equal(progMsgs[1].gainedExp, 100);
  assert.equal(progMsgs[1].source, "binoculars");

  // Reject when player is far away or in another region
  now += 10000;
  player.x = 2000;
  assert.equal(room.binocularsReward(player, "bush-west", "behind-bush"), false);

  player.x = 532;
  player.region = "truong-tien";
  assert.equal(room.binocularsReward(player, "bush-west", "behind-bush"), false);
});
