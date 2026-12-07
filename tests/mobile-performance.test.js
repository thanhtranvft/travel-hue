import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {
  CAR_MODEL_IDS,
  createVietnameseCar,
} from "../src/core/traffic/VietnameseCars.js";
import { TrafficSystem } from "../src/core/traffic/TrafficSystem.js";
import { loadMobileCars } from "../src/core/traffic/MobileCars.js";
import { MobileCrowd } from "../src/core/rendering/MobileCrowd.js";
import { createPoeticSky } from "../src/core/world/PoeticSky.js";
import { riverMaterial, LivingGrass } from "../src/core/world/LivingLandscape.js";
import { renderQuality } from "../src/core/rendering/renderQuality.js";

test("createVietnameseCar merges static per-material parts into <= 16 draw calls", () => {
  for (const model of CAR_MODEL_IDS) {
    const car = createVietnameseCar({ model, index: 1 });
    assert.ok(
      car.children.length <= 16,
      `${model} should keep low draw-call count (<= 16), got ${car.children.length}`,
    );
    assert.ok(car.children.length >= 6, `${model} retains distinct material groups`);
  }
});

test("MobileCars matches web 180m visibility and tightens camera-obstacle cutoffs", async () => {
  const scene = new THREE.Scene();
  const world = {
    disposed: false,
    region: { path: [[0, 0]] },
    groundAt: () => 0,
    quality: renderQuality({ coarse: true, width: 390, dpr: 3 }),
  };
  const traffic = new TrafficSystem(scene, world);
  await loadMobileCars(traffic);

  const testCar = traffic.actors.find((a) => a.type === "car");
  assert.ok(testCar);
  testCar.mesh.position.set(200, 0, 0);
  traffic.mobileCars.update({ x: 0, z: 0 });
  assert.equal(testCar.mesh.visible, false, "Hides cars past 180m");
  assert.equal(testCar.cameraMeshes.length, 0);

  testCar.mesh.position.set(130, 0, 0);
  traffic.mobileCars.update({ x: 0, z: 0 });
  assert.equal(testCar.mesh.visible, true, "Shows cars within 180m matching web");
  assert.equal(testCar.cameraMeshes.length, 0, "Skips camera obstacle check beyond 70m");

  testCar.mesh.position.set(45, 0, 0);
  traffic.mobileCars.update({ x: 0, z: 0 });
  assert.equal(testCar.mesh.visible, true, "Shows nearby cars within 180m");
  assert.ok(testCar.cameraMeshes.length > 0);
});

test("TrafficSystem.cameraObstacles reuses its output array without allocating", () => {
  const scene = new THREE.Scene();
  const world = {
    disposed: false,
    region: { path: [[0, 0]] },
    groundAt: () => 0,
  };
  const traffic = new TrafficSystem(scene, world);
  const first = traffic.cameraObstacles(new THREE.Vector3(0, 0, 0));
  const second = traffic.cameraObstacles(new THREE.Vector3(0, 0, 0));
  assert.strictEqual(first, second);
});

test("Mobile uses web-grade PoeticSky, MeshPhysicalMaterial river water, and lush grass", () => {
  const sky = createPoeticSky({ radius: 2300 });
  assert.match(sky.material.fragmentShader, /fbm3/);
  sky.dispose();

  const water = riverMaterial();
  assert.equal(water.isMeshPhysicalMaterial, true);
  assert.ok(water.clearcoat > 0);
  assert.equal(water.side, THREE.DoubleSide);
  water.dispose();

  const mobileQ = renderQuality({ coarse: true, width: 390, dpr: 3 });
  assert.equal(mobileQ.pixelRatio, 2);
  assert.equal(mobileQ.shadows, false);
  assert.ok(mobileQ.grassSamples >= 8000 && mobileQ.grassSamples < 18000);
  assert.ok(mobileQ.grassSpan >= 130);
  const grass = new LivingGrass({
    scene: new THREE.Scene(),
    quality: mobileQ,
    nearestRoad: () => ({ road: null, distance: Infinity }),
  });
  assert.equal(grass.mesh.receiveShadow, false);
});

test("MobileCrowd avoids redundant instanceMatrix uploads on empty unchanged batches", () => {
  const world = {
    scene: new THREE.Scene(),
    quality: { shadows: false, crowdDistance: 50 },
    pedestrianLife: {
      people: [
        {
          mesh: new THREE.Mesh(
            new THREE.BoxGeometry(0.4, 0.8, 0.4),
            new THREE.MeshStandardMaterial({ color: "#ffaa55" }),
          ),
        },
      ],
    },
  };
  world.pedestrianLife.people[0].mesh.position.set(200, 0, 200);
  const traffic = { actors: [] };
  const crowd = new MobileCrowd(world, traffic);
  const batch = [...crowd.batches.values()][0];
  let uploads = 0;
  Object.defineProperty(batch.mesh.instanceMatrix, "needsUpdate", {
    set(val) {
      if (val) uploads++;
    },
  });
  crowd.update(new THREE.Vector3(0, 0, 0));
  crowd.update(new THREE.Vector3(0, 0, 0));
  assert.equal(uploads, 0);
});

test("MonsterController staggers distant rig builds, shares ring geometries, and creates telegraph visuals lazily", async () => {
  const { MonsterController } = await import("../src/core/world/MonsterController.js");
  const scene = new THREE.Scene();
  const mobs = [];
  for (let i = 0; i < 12; i++) {
    mobs.push({
      id: `mob-${i}`,
      kind: "wild-cat",
      name: "Mèo hoang",
      level: 1,
      x: 40 + i,
      y: 0.25,
      z: 0,
      heading: 0,
      hp: 100,
      maxHp: 100,
      alive: true,
      stance: "idle",
      speed: 0,
    });
  }
  const ctrl = new MonsterController({
    scene,
    online: true,
    quality: { mobile: true },
    bike: { position: { x: 0, y: 0.25, z: 0 } },
    world: { region: { id: "quoc-hoc" } },
  });
  ctrl.onRegionChanged();
  ctrl.applyServerMonsters(mobs);
  ctrl.update(0.016, 1);

  const builtAfterFrame1 = [...ctrl.entries.values()].filter((e) => e.visualsReady).length;
  assert.equal(builtAfterFrame1, 4, "mobile caps distant rig builds to 4 per frame");

  ctrl.update(0.016, 2);
  ctrl.update(0.016, 3);
  const builtAfterFrame3 = [...ctrl.entries.values()].filter((e) => e.visualsReady).length;
  assert.equal(builtAfterFrame3, 12);

  const entries = [...ctrl.entries.values()];
  assert.strictEqual(entries[0].ringGeo, entries[1].ringGeo, "small monsters share ring geometry");
  assert.equal(entries[0].telegraphVis, null, "telegraph visuals stay null until a telegraph is active");
  ctrl.dispose();
});

test("MonsterVisuals disables shadows on small monsters and protects cached materials during disposal", async () => {
  const { createMonsterVisualRig } = await import("../src/core/world/MonsterVisuals.js");
  const { getMonsterSpec } = await import("../src/core/combat/monstersCatalog.js");
  const { disposeOldScene } = await import("../src/core/shared/resources/sceneResources.js");

  const smallRig = createMonsterVisualRig(getMonsterSpec("black-cat"));
  let anySmallShadow = false;
  smallRig.actor.traverse((o) => {
    if (o.isMesh && (o.castShadow || o.receiveShadow)) anySmallShadow = true;
  });
  assert.equal(anySmallShadow, false, "small monsters should not cast or receive shadows");

  let disposedProtected = 0;
  smallRig.actor.traverse((o) => {
    if (o.isMesh && o.material?.color?.getHex?.() === 0x1f222d) {
      const origDispose = o.material.dispose.bind(o.material);
      o.material.dispose = () => {
        disposedProtected++;
        origDispose();
      };
    }
  });
  disposeOldScene(smallRig.actor, new THREE.Group());
  assert.equal(disposedProtected, 0, "shared cached monster materials must survive entry disposal");
});

test("GeographicWorld caches getVendorPoints after build and minimap batches small monster dots", async () => {
  const { GeographicWorld } = await import("../src/core/world/GeographicWorld.js");
  const { renderAreaMap } = await import("../src/core/world/minimap.js");

  const fakeBuiltWorld = {
    _built: true,
    quangTrungCampus: { vendorPoints: [{ id: "v1", x: 0, z: 0 }] },
    snackSpots: [{ id: "s1", title: "Chè", x: 1, y: 0, z: 1 }],
  };
  const first = GeographicWorld.prototype.getVendorPoints.call(fakeBuiltWorld);
  const second = GeographicWorld.prototype.getVendorPoints.call(fakeBuiltWorld);
  assert.strictEqual(first, second, "getVendorPoints should reuse cached array after build");

  let beginPaths = 0;
  let fills = 0;
  const mockCtx = {
    canvas: { width: 240, height: 170 },
    save() {},
    restore() {},
    setTransform() {},
    fillRect() {},
    beginPath() {
      beginPaths++;
    },
    moveTo() {},
    lineTo() {},
    closePath() {},
    arc() {},
    rect() {},
    fill() {
      fills++;
    },
    stroke() {},
    fillText() {},
    translate() {},
    rotate() {},
  };
  renderAreaMap(mockCtx, {
    bounds: { minX: -50, maxX: 50, minZ: -50, maxZ: 50 },
    monsters: Array.from({ length: 40 }, (_, i) => ({ x: i - 20, z: 0, isBoss: false })),
    bike: { position: { x: 0, z: 0 }, motion: { heading: 0 } },
  });
  assert.ok(beginPaths <= 12 && fills <= 6, `expected batched monster drawing, got ${beginPaths} paths / ${fills} fills`);
});

