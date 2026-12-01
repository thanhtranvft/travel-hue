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

test("MobileCars tightens visibility and camera-obstacle cutoffs on mobile", async () => {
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
  testCar.mesh.position.set(130, 0, 0);
  traffic.mobileCars.update({ x: 0, z: 0 });
  assert.equal(testCar.mesh.visible, false, "Mobile hides cars past 115m");
  assert.equal(testCar.cameraMeshes.length, 0);

  testCar.mesh.position.set(45, 0, 0);
  traffic.mobileCars.update({ x: 0, z: 0 });
  assert.equal(testCar.mesh.visible, true, "Mobile shows nearby cars within 115m");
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

test("Mobile shaders and grass use lightweight configurations on mobile", () => {
  const mobileSky = createPoeticSky({ mobile: true });
  assert.match(mobileSky.material.fragmentShader, /fbm2/);
  mobileSky.dispose();

  const mobileWater = riverMaterial({ mobile: true });
  assert.equal(mobileWater.isMeshStandardMaterial, true);
  assert.equal(mobileWater.isMeshPhysicalMaterial, undefined);
  assert.equal(mobileWater.side, THREE.FrontSide);
  mobileWater.dispose();

  const mobileQ = renderQuality({ coarse: true, width: 390, dpr: 3 });
  assert.ok(mobileQ.grassSamples <= 4000);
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
