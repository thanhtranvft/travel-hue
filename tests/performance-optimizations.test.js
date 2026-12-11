import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import * as THREE from "three";
import { optimizeMobileStaticScene } from "../src/core/rendering/MobileStaticScene.js";
import { renderQuality } from "../src/core/rendering/renderQuality.js";
import { CombatFx } from "../src/core/world/CombatFx.js";
import { GeographicWorld } from "../src/core/world/GeographicWorld.js";
import { GeographicTraffic } from "../src/core/traffic/GeographicTraffic.js";
import {
  createManicuredLawnTexture,
  createParkGraniteTexture,
  createIronwoodPlankTexture,
  createBrickCementWalkTexture,
} from "../src/core/world/turfTextures.js";

test("MobileStaticScene batches tiles with typed Float32Arrays, freezes transforms, and preserves emissive/dynamic meshes", () => {
  const scene = new THREE.Scene();

  const m1 = new THREE.Mesh(
    new THREE.BoxGeometry(2, 2, 2),
    new THREE.MeshStandardMaterial({ color: "#b84038", roughness: 0.7 }),
  );
  m1.position.set(10, 1, 10);
  m1.castShadow = true;
  m1.receiveShadow = true;

  const m2 = new THREE.Mesh(
    new THREE.BoxGeometry(2, 2, 2),
    new THREE.MeshStandardMaterial({ color: "#3d7a47", roughness: 0.7 }),
  );
  m2.position.set(14, 1, 12);
  m2.castShadow = true;
  m2.receiveShadow = true;

  const glowing = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: "#ffdd88", emissive: "#ffaa22", emissiveIntensity: 0.8 }),
  );
  glowing.position.set(12, 3, 12);

  const dynGroup = new THREE.Group();
  dynGroup.userData.dynamicAnimated = true;
  const d1 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: "#e5e5e5" }));
  const d2 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: "#cccccc" }));
  d2.position.set(1.5, 0, 0);
  dynGroup.add(d1, d2);

  scene.add(m1, m2, glowing, dynGroup);

  const world = {
    scene,
    quality: { mobile: false, shadows: true },
    cameraObstacles: [m1, m2],
  };

  optimizeMobileStaticScene(world);

  assert.equal(world.mobileStaticTiles.length, 1);
  const tileMesh = world.mobileStaticTiles[0].mesh;
  assert.equal(tileMesh.matrixAutoUpdate, false);
  assert.ok(tileMesh.geometry.attributes.position.array instanceof Float32Array);
  assert.ok(tileMesh.geometry.attributes.normal.array instanceof Float32Array);
  assert.ok(tileMesh.geometry.attributes.color.array instanceof Float32Array);
  assert.equal(tileMesh.castShadow, true);
  assert.equal(tileMesh.receiveShadow, true);
  assert.equal(glowing.parent, scene, "emissive mesh must not be merged");
  assert.equal(dynGroup.children.length, 1, "local children merged inside dynamicAnimated group");
  assert.equal(dynGroup.children[0].matrixAutoUpdate, false);
  assert.equal(world.cameraObstacles.includes(tileMesh), true);
  assert.equal(world.cameraObstacles.includes(m1), false);
});

test("turfTextures caches CanvasTextures cleanly across repeated material calls", () => {
  const prevDoc = globalThis.document;
  let canvasCreates = 0;
  globalThis.document = {
    createElement(tag) {
      if (tag !== "canvas") return {};
      canvasCreates++;
      const ctx = {
        fillStyle: "",
        strokeStyle: "",
        lineWidth: 1,
        fillRect() {},
        strokeRect() {},
        beginPath() {},
        moveTo() {},
        lineTo() {},
        stroke() {},
      };
      return {
        width: 0,
        height: 0,
        getContext: () => ctx,
      };
    },
  };
  try {
    const lawnA = createManicuredLawnTexture(10, 8, { striped: true, rich: true });
    const lawnB = createManicuredLawnTexture(10, 8, { striped: true, rich: true });
    assert.strictEqual(lawnA, lawnB);

    const granA = createParkGraniteTexture(10, 10);
    const granB = createParkGraniteTexture(10, 10);
    assert.strictEqual(granA, granB);

    const woodA = createIronwoodPlankTexture(1, 2, { mobile: false, rich: true });
    const woodB = createIronwoodPlankTexture(1, 2, { mobile: false, rich: true });
    assert.strictEqual(woodA, woodB);

    const brickA = createBrickCementWalkTexture(1, 3, { mobile: false });
    const brickB = createBrickCementWalkTexture(1, 3, { mobile: false });
    assert.strictEqual(brickA, brickB);

    assert.equal(canvasCreates, 4, "each unique procedural texture draws its canvas only once");
  } finally {
    globalThis.document = prevDoc;
  }
});

test("CombatFx skips canvas/text allocation for whitespace calls and reuses pooled text sprite slots", () => {
  const prevDoc = globalThis.document;
  let canvasCreates = 0;
  globalThis.document = {
    createElement() {
      canvasCreates++;
      return {
        width: 0,
        height: 0,
        getContext: () => ({
          font: "",
          textAlign: "",
          lineWidth: 0,
          strokeStyle: "",
          fillStyle: "",
          clearRect() {},
          strokeText() {},
          fillText() {},
        }),
      };
    },
  };
  try {
    const scene = new THREE.Scene();
    const fx = new CombatFx(scene);

    fx.punch({ x: 1, y: 0, z: 1 }, 0, 2.4, { combo: 1, weaponKind: "brush", isSkill: false });
    fx.impact({ x: 2, y: 0.5, z: 2 }, true, 3, { weaponKind: "bow", isSkill: true });
    assert.equal(canvasCreates, 0, "punch and impact must not allocate CanvasTexture for blank strings");

    const shown = fx.show("-120", { x: 0, y: 0, z: 0 }, "#ff9988");
    assert.ok(shown.text, "real floating text attaches text sprite");
    assert.equal(shown.ghost.visible, false);
    assert.equal(canvasCreates, 1);

    // Cycle full pool of 14 items back to the same slot and verify canvas/sprite reuse
    for (let i = 0; i < fx.items.length - 1; i++) {
      fx.show(" ", { x: i, y: 0, z: 0 });
    }
    const reused = fx.show("-250", { x: 0, y: 0, z: 0 }, "#ffe39c");
    assert.strictEqual(reused, shown);
    assert.ok(reused.text);
    assert.equal(canvasCreates, 1, "reusing pooled item updates existing CanvasTexture instead of allocating a new canvas");
  } finally {
    globalThis.document = prevDoc;
  }
});

test("GeographicWorld spatial grids, zero-GC groundAt, and desktop subsystem distance culling work accurately", () => {
  const fakeWorld = Object.assign(Object.create(GeographicWorld.prototype), {
    roadGrid: new Map(),
    buildingPolygons: [
      {
        minX: 10,
        maxX: 20,
        minZ: 10,
        maxZ: 20,
        points: [
          { x: 10, z: 10 },
          { x: 20, z: 10 },
          { x: 20, z: 20 },
          { x: 10, z: 20 },
        ],
      },
      {
        minX: 500,
        maxX: 520,
        minZ: 500,
        maxZ: 520,
        points: [
          { x: 500, z: 500 },
          { x: 520, z: 500 },
          { x: 520, z: 520 },
          { x: 500, z: 520 },
        ],
      },
    ],
    cameraObstacles: [],
    boardwalkRails: [{ a: { x: 5, z: 5, y: 1 }, b: { x: 15, z: 5, y: 1 } }],
    quality: { mobile: false },
    roadHeight: (road, i) => road.heights[i],
  });

  const nearBuildings = fakeWorld.getBuildingsNear(15, 15);
  assert.equal(nearBuildings.length, 1);
  assert.equal(fakeWorld.getBuildingsNear(900, 900).length, 0);

  assert.equal(fakeWorld.nearBoardwalkRails(10, 6).length, 1);
  assert.equal(fakeWorld.nearBoardwalkRails(800, 800).length, 0);

  const farMesh = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 4));
  farMesh.position.set(600, 2, 600);
  const nearMesh = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 4));
  nearMesh.position.set(12, 2, 12);
  fakeWorld.cameraObstacles = [nearMesh, farMesh];
  const obsOut = [];
  fakeWorld.getCameraObstaclesNear(10, 2, 10, 8, obsOut);
  assert.deepEqual(obsOut, [nearMesh]);

  const roadA = { id: 1, tags: { highway: "residential" }, points: [{ x: 0, z: 0 }, { x: 20, z: 0 }], heights: [0.3, 0.3] };
  const roadB = { id: 2, tags: { highway: "residential" }, points: [{ x: 0, z: 0 }, { x: 20, z: 0 }], heights: [5.5, 5.5] };
  fakeWorld.roadGrid.set("0,0", [
    { a: roadA.points[0], b: roadA.points[1], index: 1, road: roadA },
    { a: roadB.points[0], b: roadB.points[1], index: 1, road: roadB },
  ]);
  assert.equal(fakeWorld.groundAt(10, 0, 5.2), 5.5);
  assert.equal(fakeWorld.groundAt(10, 0, 0.2), 0.3);

  const farSub = {
    animatedObjects: [farMesh],
    update() {},
  };
  assert.equal(fakeWorld._shouldUpdateSubsystem("farSub", farSub, { x: 0, z: 0 }), true, "first call initializes subsystem");
  assert.equal(fakeWorld._shouldUpdateSubsystem("farSub", farSub, { x: 0, z: 0 }), false, "culls unseen distant landmark > 260m away on desktop");
  assert.equal(fakeWorld._shouldUpdateSubsystem("farSub", farSub, { x: 580, z: 580 }), true, "updates landmark when player approaches");
});

test("GeographicWorld preserves full desktop PoeticSky and clearcoat MeshPhysicalMaterial river visuals", () => {
  const source = fs.readFileSync(path.resolve("src/core/world/GeographicWorld.js"), "utf8");
  assert.match(source, /createPoeticSky\(\{\s*radius:\s*2300,\s*mobile:\s*isMobile/);
  assert.match(source, /riverMaterial\(\{\s*mobile:\s*isMobile\s*\}\)/);
  const desktopQuality = renderQuality({ coarse: false, width: 1440, dpr: 2 });
  assert.equal(desktopQuality.shadows, true);
  assert.equal(desktopQuality.mobile, false);
  assert.ok(desktopQuality.maxSubsteps >= 4 && desktopQuality.maxSubsteps <= 6);
});

test("GeographicTraffic polyline track sampling matches segment points without CurvePath allocation overhead", () => {
  const fakeTraffic = Object.create(GeographicTraffic.prototype);
  fakeTraffic.world = { groundAt: () => 0.25 };
  const mesh = new THREE.Group();
  const track = {
    xs: new Float64Array([0, 10]),
    ys: new Float64Array([0.5, 1.5]),
    zs: new Float64Array([0, 0]),
    cumArcs: new Float64Array([0, Math.hypot(10, 1, 0)]),
    txs: new Float32Array([1]),
    tzs: new Float32Array([0]),
    segCount: 1,
    totalLength: Math.hypot(10, 1, 0),
  };
  const actor = {
    type: "car",
    lane: 0,
    direction: 1,
    progress: 0.5,
    road: { isBridgeRoute: true },
    track,
    mesh,
  };
  fakeTraffic.place(actor);
  assert.ok(Math.abs(actor.mesh.position.x - 5) < 1e-4);
  assert.ok(Math.abs(actor.mesh.position.y - 1) < 1e-4);
});
