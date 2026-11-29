import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { loadGeography, geoDistricts } from "../src/modules/areas/AreaModel.js";
import { GeographicWorld } from "../src/core/world/GeographicWorld.js";
import { TouringBike } from "../src/core/vehicle/TouringBike.js";
import { SnackStallController } from "../src/core/world/SnackStallController.js";
import { SNACK_ITEMS } from "../src/core/world/SnackVendors.js";

function withMockDocument(fn) {
  const prev = globalThis.document;
  const noop = () => {};
  const createCtx = () => ({
    fillStyle: "",
    strokeStyle: "",
    font: "",
    textAlign: "left",
    textBaseline: "alphabetic",
    lineWidth: 1,
    globalAlpha: 1,
    lineCap: "butt",
    lineJoin: "miter",
    shadowColor: "",
    shadowBlur: 0,
    save: noop,
    restore: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    ellipse: noop,
    rect: noop,
    roundRect: noop,
    quadraticCurveTo: noop,
    bezierCurveTo: noop,
    fill: noop,
    stroke: noop,
    clip: noop,
    fillRect: noop,
    strokeRect: noop,
    clearRect: noop,
    fillText: noop,
    strokeText: noop,
    translate: noop,
    rotate: noop,
    scale: noop,
    setLineDash: noop,
    drawImage: noop,
    measureText: (txt = "") => ({ width: String(txt).length * 8 }),
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
    createPattern: () => ({}),
    getImageData: () => ({ data: new Uint8ClampedArray(16) }),
    putImageData: noop,
  });
  globalThis.document = {
    body: { dataset: {} },
    addEventListener: noop,
    createElement(tag) {
      if (tag === "canvas") {
        return { width: 256, height: 256, getContext: createCtx };
      }
      return { style: {}, append: noop, setAttribute: noop, dataset: {} };
    },
  };
  try {
    return fn();
  } finally {
    if (prev === undefined) delete globalThis.document;
    else globalThis.document = prev;
  }
}

test("quoc-hoc world registers all 3 riverside snack stalls with clear stand and return poses", async () => {
  await loadGeography("quoc-hoc");
  withMockDocument(() => {
    const world = new GeographicWorld(new THREE.Scene());
    world.region = geoDistricts.find((d) => d.id === "quoc-hoc");
    world.build();

    assert.equal(world.snackStalls.length, 3, "Expected drink, yogurt, and candy stalls");
    const ids = new Set(world.snackStalls.map((s) => s.id));
    assert.deepEqual([...ids].sort(), ["firefly-drink", "fountain-candy", "fountain-yogurt"]);
    const kinds = new Set(world.snackStalls.map((s) => s.kind));
    assert.deepEqual([...kinds].sort(), ["candy", "drink", "yogurt"]);

    for (const stall of world.snackStalls) {
      assert.equal(
        world.canRide(stall.x, stall.z, stall.y),
        false,
        `Stall cart center for ${stall.id} should block riding`,
      );
      assert.equal(
        world.canRide(stall.standPose.x, stall.standPose.z, stall.standPose.y),
        true,
        `Stand pose for ${stall.id} must be cleanly reachable on promenade`,
      );
      assert.equal(
        world.canRide(stall.returnPose.x, stall.returnPose.z, stall.returnPose.y),
        true,
        `Return pose for ${stall.id} must be cleanly rideable`,
      );
      const gy = world.groundAt(stall.standPose.x, stall.standPose.z, stall.standPose.y);
      assert.ok(Math.abs(gy - 0.256) < 0.04, `Promenade surface expected near 0.256m, got ${gy}`);
    }
  });
});

test("Snack rig aligns spoon/straw/candy tip near character mouth across human & animal avatars", () => {
  const bike = new TouringBike();
  for (const avatarId of ["boy", "ao-dai-woman", "dog", "cat"]) {
    bike.setAvatar(avatarId);
    bike.setTransportMode("foot");
    for (const item of ["yogurt", "drink", "candy"]) {
      bike.setActivityStance("snack", {
        snackState: { item, phase: Math.PI * 0.5 },
      });
      bike.updateMatrixWorld(true);

      const char = bike.rig.character;
      assert.ok(char.snackProps?.group?.visible, `${avatarId} snackProps visible`);
      assert.ok(char.snackProps.items[item].visible, `${avatarId} item ${item} visible`);

      const tipWorld = new THREE.Vector3();
      char.snackProps.mouthTip.getWorldPosition(tipWorld);

      const mouthLocal =
        char.kind === "animal"
          ? new THREE.Vector3(0, 0.03, 0.23)
          : avatarId === "ao-dai-woman"
            ? new THREE.Vector3(0, 0.135 * 0.88, 0.225 * 0.88)
            : new THREE.Vector3(0, 0.135, 0.225);
      const mouthWorld = char.headPivot.localToWorld(mouthLocal.clone());
      const dist = tipWorld.distanceTo(mouthWorld);
      assert.ok(
        dist <= 0.18,
        `${avatarId}/${item} snack tip should reach close to mouth (got ${dist.toFixed(3)}m)`,
      );
    }
  }
});

test("SnackStallController buy -> enjoy -> extra bite/sip -> exit lifecycle", () => {
  const bike = new TouringBike();
  bike.setTransportMode("bike");
  const stall = {
    ...SNACK_ITEMS.drink,
    id: "firefly-drink",
    kind: "drink",
    x: 10,
    y: 0.256,
    z: -5,
    heading: Math.PI,
    standPose: { x: 10, y: 0.256, z: -6.5, heading: 0.2 },
    returnPose: { x: 10, y: 0.256, z: -7.1, heading: 0.5 },
  };
  bike.position.set(10, 0.256, -6.2);

  let purchaseKind = null;
  let enjoyCountSfx = 0;
  const mockGame = {
    elapsed: 1,
    auto: true,
    bike,
    cameraYaw: 0,
    world: {
      snackStalls: [stall],
      groundAt: () => 0.256,
    },
    input: { reset() {}, drag: { yaw: 0 } },
    audio: {
      tryUnlock: async () => true,
      playSnackPurchase: (kind) => {
        purchaseKind = kind;
      },
      playSnackEnjoy: () => {
        enjoyCountSfx += 1;
      },
    },
    syncMode() {},
    updateHud() {},
  };

  const controller = new SnackStallController(mockGame);
  const nearby = controller.findNearbyStall();
  assert.equal(nearby?.id, "firefly-drink");

  assert.equal(controller.handleKeyG(), true);
  assert.equal(controller.isActive(), true);
  assert.equal(purchaseKind, "drink");
  assert.equal(bike.transportMode, "foot");
  assert.equal(bike.stance, "snack");
  assert.equal(controller.enjoyCount, 1);

  assert.equal(controller.handleSpaceAction(), true);
  assert.equal(controller.enjoyCount, 2);
  assert.equal(enjoyCountSfx, 1);

  controller.stepPhysics(0.1);
  assert.equal(bike.stance, "snack");

  assert.equal(controller.handleEscape(), true);
  assert.equal(controller.isActive(), false);
  assert.equal(bike.transportMode, "bike");
  assert.equal(bike.stance, "bike");
  assert.equal(bike.position.z, -7.1);
});
