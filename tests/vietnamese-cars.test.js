import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {
  CAR_MODEL_IDS,
  VIETNAMESE_CAR_PALETTES,
  createVietnameseCar,
  resolveCarSpec,
} from "../src/core/traffic/VietnameseCars.js";
import { TrafficSystem, car } from "../src/core/traffic/TrafficSystem.js";
import { loadMobileCars } from "../src/core/traffic/MobileCars.js";
import { GeographicTraffic } from "../src/core/traffic/GeographicTraffic.js";
import { loadGeography } from "../src/modules/areas/AreaModel.js";

test("createVietnameseCar builds all 5 models grounded at y=0 with diverse colors", () => {
  const modelsSeen = new Set();
  const colorsByModel = new Map();

  for (let i = 0; i < 25; i++) {
    const group = createVietnameseCar({ index: i });
    const model = group.userData.carModel;
    const color = group.userData.carColor;
    assert.ok(CAR_MODEL_IDS.includes(model), `Unexpected car model: ${model}`);
    assert.ok(color, "Expected carColor metadata");
    modelsSeen.add(model);
    if (!colorsByModel.has(model)) colorsByModel.set(model, new Set());
    colorsByModel.get(model).add(color);

    group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(group);
    const size = box.getSize(new THREE.Vector3());
    assert.ok(
      box.min.y >= -0.02 && box.min.y <= 0.05,
      `${model} min.y should rest on ground, got ${box.min.y}`,
    );
    assert.ok(size.x >= 1.4 && size.x <= 2.1, `${model} width out of range: ${size.x}`);
    assert.ok(size.z >= 2.8 && size.z <= 4.7, `${model} length out of range: ${size.z}`);
    assert.ok(size.y >= 1.3 && size.y <= 1.9, `${model} height out of range: ${size.y}`);
  }

  assert.equal(modelsSeen.size, 5, "Expected all 5 Vietnamese car models");
  for (const model of CAR_MODEL_IDS) {
    assert.ok(
      colorsByModel.get(model).size >= 4,
      `Expected >= 4 colors for ${model}, got ${colorsByModel.get(model).size}`,
    );
    assert.ok(
      VIETNAMESE_CAR_PALETTES[model].length >= 5,
      `Expected rich palette for ${model}`,
    );
  }
});

test("VF2 round headlights keep consistent geometry across multiple instantiations", () => {
  const vf2a = createVietnameseCar({ model: "vf2", color: "#f5c524" });
  const vf2b = createVietnameseCar({ model: "vf2", color: "#cf2a22" });
  const boxA = new THREE.Box3().setFromObject(vf2a).getSize(new THREE.Vector3());
  const boxB = new THREE.Box3().setFromObject(vf2b).getSize(new THREE.Vector3());
  assert.ok(Math.abs(boxA.z - boxB.z) < 0.01);
  assert.ok(Math.abs(boxA.x - boxB.x) < 0.01);
  assert.equal(vf2a.name, "car-vinfast-vf2");
});

test("TrafficSystem, loadDetailedCars, and loadMobileCars retain Vietnamese cars", async () => {
  const scene = new THREE.Scene();
  const world = {
    disposed: false,
    region: { path: [[0, 0]] },
    groundAt: () => 0,
  };
  const traffic = new TrafficSystem(scene, world);
  const carActors = traffic.actors.filter((a) => a.type === "car");
  assert.ok(carActors.length >= 10);

  const models = new Set(carActors.map((a) => a.mesh.userData.carModel));
  assert.equal(models.size, 5, "TrafficSystem should spawn all 5 models");

  await traffic.loadDetailedCars();
  for (const actor of carActors) {
    assert.ok(actor.cameraMeshes.length > 0, "loadDetailedCars should populate cameraMeshes");
    assert.ok(
      actor.mesh.children.every((c) => c.visible !== false),
      "loadDetailedCars must not hide procedural Vietnamese car parts",
    );
  }

  await loadMobileCars(traffic);
  assert.ok(traffic.mobileCars, "loadMobileCars should attach mobileCars controller");
  traffic.mobileCars.update({ x: 0, z: 0 });
  const nearby = carActors.find(
    (a) => a.mesh.position.x ** 2 + a.mesh.position.z ** 2 < 70 ** 2,
  );
  if (nearby) {
    assert.equal(nearby.mesh.visible, true);
    assert.ok(nearby.cameraMeshes.length > 0);
  }
});

test("GeographicTraffic spawns all 5 Vietnamese car models with diverse colors", async () => {
  await loadGeography("quoc-hoc");
  const scene = new THREE.Scene();
  const world = {
    disposed: false,
    region: { path: [[0, 0]] },
    groundAt: (_x, _z, y = 0) => y || 0,
    roadHeight: () => 0.32,
  };
  const geoTraffic = new GeographicTraffic(scene, world);
  const carActors = geoTraffic.actors.filter((a) => a.type === "car");
  assert.ok(carActors.length >= 20);

  const models = new Set(carActors.map((a) => a.mesh.userData.carModel));
  const colors = new Set(carActors.map((a) => a.mesh.userData.carColor));
  assert.equal(models.size, 5, "GeographicTraffic should include VF2, VF3, Taxi VF5, Seltos, Vios");
  assert.ok(colors.size >= 10, `Expected >= 10 distinct car colors, got ${colors.size}`);

  const taxiSpec = resolveCarSpec({ model: "vf5-taxi", index: 0 });
  assert.equal(taxiSpec.color, "#0fd4c6");
  const directCar = car({ model: "kia-seltos", color: "#b82228" });
  assert.equal(directCar.userData.carModel, "kia-seltos");
});
