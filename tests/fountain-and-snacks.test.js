import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { sites, river, mainRoads } from "../src/core/shared/geography/map.js";
import { nearestPoint } from "../src/core/shared/geography/geometry.js";
import { createBiaQuocHocPark } from "../src/modules/areas/quoc-hoc/view/BiaQuocHocPark.js";
import { createFireflyTreePark } from "../src/modules/areas/quoc-hoc/view/FireflyTreePark.js";
import { createFountainPark } from "../src/modules/areas/quoc-hoc/view/FountainPark.js";
import { schoolGatePlacement } from "../src/modules/areas/quoc-hoc/view/SchoolGates.js";
import { AVATAR_IDS, cleanStance } from "../src/core/network/protocol.js";
import { TouringBike } from "../src/core/vehicle/TouringBike.js";
import { SnackStallController } from "../src/core/world/SnackStallController.js";
import { GeographicWorld } from "../src/core/world/GeographicWorld.js";

function withMockDocument(fn) {
  const prev = globalThis.document;
  globalThis.document = {
    createElement() {
      return {
        width: 0,
        height: 0,
        getContext() {
          return {
            fillStyle: "",
            strokeStyle: "",
            lineWidth: 1,
            font: "",
            textAlign: "",
            textBaseline: "",
            fillRect() {},
            strokeRect() {},
            fillText() {},
            beginPath() {},
            moveTo() {},
            lineTo() {},
            quadraticCurveTo() {},
            closePath() {},
            stroke() {},
            arc() {},
            fill() {},
            createLinearGradient() {
              return { addColorStop() {} };
            },
          };
        },
      };
    },
  };
  try {
    return fn();
  } finally {
    if (prev === undefined) delete globalThis.document;
    else globalThis.document = prev;
  }
}

function buildParks() {
  const biaSite = sites.find((s) => s.id === "quoc-hoc");
  const hbtSite = sites.find((s) => s.id === "hai-ba-trung");
  const ubndSite = sites.find((s) => s.id === "ubnd");
  const hbtGate = schoolGatePlacement(hbtSite);
  const closest = mainRoads
    .map((r) => nearestPoint(biaSite.sign, r.points))
    .sort((a, b) => a.distance - b.distance)[0];
  const heading = Math.atan2(
    closest.x - biaSite.sign.x,
    closest.z - biaSite.sign.z,
  );
  const world = {
    scene: new THREE.Scene(),
    riverRings: river,
    cameraObstacles: [],
  };
  const biaPark = createBiaQuocHocPark(world, biaSite, heading);
  const fireflyPark = createFireflyTreePark(world, biaSite, heading, {
    haiBaTrung: { ...hbtSite, sign: hbtGate },
  });
  const fountainPark = createFountainPark(world, biaSite, heading, {
    ubnd: ubndSite,
  });
  return { biaPark, fireflyPark, fountainPark };
}

test("FountainPark upgrades jets with staggered rise/fall, falling outer-rim droplets, and splash ripples", () => {
  withMockDocument(() => {
    const { fountainPark } = buildParks();
    const jets = fountainPark.group.getObjectByName("fountain-water-jets");
    const droplets = fountainPark.group.getObjectByName("fountain-water-droplets");
    const ripples = fountainPark.group.getObjectByName("fountain-splash-ripples");

    assert.ok(jets?.isInstancedMesh, "fountain-water-jets must exist");
    assert.ok(jets.count >= 65, "upgraded fountain should have multi-ring jets");
    assert.ok(droplets?.isInstancedMesh, "fountain-water-droplets must exist");
    assert.ok(droplets.count >= 340, "outer rim & ballistic arc falling droplets must exist");
    assert.ok(ripples?.isInstancedMesh, "fountain-splash-ripples must exist");

    fountainPark.update(0.35);
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();

    const crownHeights = new Set();
    for (let i = 7; i < 19; i++) {
      jets.getMatrixAt(i, m);
      m.decompose(p, q, s);
      assert.ok(Number.isFinite(s.y) && s.y > 0);
      crownHeights.add(s.y.toFixed(2));
    }
    assert.ok(crownHeights.size > 3, "water jets must rise and fall staggered (not synchronized)");

    const dropletPosBefore = [];
    for (let i = 70; i < 90; i++) {
      droplets.getMatrixAt(i, m);
      m.decompose(p, q, s);
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z));
      dropletPosBefore.push(p.y);
    }

    fountainPark.update(0.95);
    let movedCount = 0;
    for (let i = 70; i < 90; i++) {
      droplets.getMatrixAt(i, m);
      m.decompose(p, q, s);
      assert.ok(Number.isFinite(p.y));
      if (Math.abs(p.y - dropletPosBefore[i - 70]) > 0.02) movedCount++;
    }
    assert.ok(movedCount >= 10, "outer rim water droplets should fall dynamically over time");

    // Parabolic ballistic droplets (indices 212..331) also travel dynamically through the air
    let arcMoved = 0;
    fountainPark.update(0.2);
    const arcBefore = [];
    for (let i = 215; i < 235; i++) {
      droplets.getMatrixAt(i, m);
      m.decompose(p, q, s);
      arcBefore.push(p.y);
    }
    fountainPark.update(0.75);
    for (let i = 215; i < 235; i++) {
      droplets.getMatrixAt(i, m);
      m.decompose(p, q, s);
      if (Math.abs(p.y - arcBefore[i - 215]) > 0.05) arcMoved++;
    }
    assert.ok(arcMoved >= 12, "parabolic outer-ring water droplets should rise and fall");
  });
});

test("Corridor between Dragon Cruise and Pedal Boats features 3 snack stalls and extra crowd groups", () => {
  withMockDocument(() => {
    const { biaPark, fireflyPark, fountainPark } = buildParks();
    const snackSpots = [
      ...(fireflyPark.snackSpots || []),
      ...(fountainPark.snackSpots || []),
    ];
    assert.equal(snackSpots.length, 3);
    assert.deepEqual(
      snackSpots.map((s) => s.kind).sort(),
      ["candy", "drink", "yogurt"],
    );

    for (const spot of snackSpots) {
      assert.ok(spot.localBounds.lx > 155 && spot.localBounds.lx < 289.4);
      const park = spot.localBounds.lx < 218 ? fireflyPark : fountainPark;
      assert.equal(
        park.canRide(spot.standX, spot.standZ),
        true,
        `${spot.id} customer pad must be walkable`,
      );
      assert.equal(
        park.canRide(spot.x, spot.z),
        false,
        `${spot.id} cart body must block riding`,
      );
      const gy = park.groundAt(spot.standX, spot.standZ, 0.21);
      assert.ok(Math.abs(gy - 0.21) < 0.02, `${spot.id} pad height must match 0.21m`);
    }

    // Extra sitting & đá cầu groups in both parks
    assert.ok(fireflyPark.group.getObjectByName("river-slope-dacau-1"));
    assert.ok(fireflyPark.group.getObjectByName("river-lawn-youth-6"));
    assert.ok(fireflyPark.group.getObjectByName("river-lawn-family-7"));
    assert.ok(fountainPark.group.getObjectByName("river-lawn-dacau-west"));
    assert.ok(fountainPark.group.getObjectByName("river-slope-youth-west"));
    assert.ok(fountainPark.group.getObjectByName("river-slope-dacau-east"));

    const slopeDaCau = fireflyPark.group.getObjectByName("river-slope-dacau-1");
    const wp = biaPark.toWorld(slopeDaCau.position.x, slopeDaCau.position.z);
    assert.equal(fireflyPark.canRide(wp.x, wp.z), true);

    const fakeWorld = { snackSpots };
    const vendorPoints = GeographicWorld.prototype.getVendorPoints.call(fakeWorld);
    const snackVendors = vendorPoints.filter((v) => v.vendorType === "snack-vendor");
    assert.equal(snackVendors.length, 3);
    assert.deepEqual(
      snackVendors.map((v) => v.id).sort(),
      ["snack-vendor-keo-keo-river", "snack-vendor-nuoc-uong-river", "snack-vendor-sua-chua-river"],
    );
  });
});

test("All 8 chibi avatars animate eating/drinking with mouth and held snack props, and SnackStallController manages flow", () => {
  assert.equal(cleanStance("snack", 0), "snack");

  for (const avatarId of AVATAR_IDS) {
    for (const kind of ["yogurt", "drink", "candy"]) {
      const bike = new TouringBike({ avatar: avatarId, mode: "foot" });
      bike.setActivityStance("snack", {
        snackState: { kind, bitePulse: 0.6 },
      });
      bike.update(0.05, 0, 0, false);

      assert.equal(bike.stance, "snack");
      assert.equal(bike.rig.character.snackProps.group.visible, true);
      assert.equal(bike.rig.character.snackProps.items[kind].visible, true);
      for (const other of ["yogurt", "drink", "candy"]) {
        if (other !== kind) assert.equal(bike.rig.character.snackProps.items[other].visible, false);
      }
      const mouth = bike.rig.character.root.getObjectByName("chibi-snack-mouth");
      assert.ok(mouth && mouth.visible, `${avatarId} should reveal snack mouth for ${kind}`);
    }
  }

  const { fireflyPark, fountainPark } = withMockDocument(() => buildParks());
  const snackSpots = [
    ...(fireflyPark.snackSpots || []),
    ...(fountainPark.snackSpots || []),
  ];
  const bike = new TouringBike({ avatar: "boy", mode: "bike" });
  let audioCalls = 0;
  const game = {
    bike,
    elapsed: 1,
    auto: false,
    cameraYaw: 0,
    input: { reset() {}, recenterRequested: false },
    world: {
      snackSpots,
      groundAt: (x, z, y) =>
        fireflyPark.groundAt(x, z, y) ?? fountainPark.groundAt(x, z, y) ?? 0.21,
    },
    audio: {
      tryUnlock() {},
      playSnackAction() {
        audioCalls++;
      },
    },
    syncMode() {},
    updateHud() {},
  };
  const ctrl = new SnackStallController(game);
  const yogurtSpot = snackSpots.find((s) => s.kind === "yogurt");
  bike.position.set(yogurtSpot.standX, yogurtSpot.y, yogurtSpot.standZ);

  assert.equal(ctrl.findNearbyStall()?.id, yogurtSpot.id);
  assert.equal(ctrl.handleKeyAction(), true);
  assert.equal(ctrl.isActive(), true);
  assert.equal(bike.stance, "snack");
  assert.equal(ctrl.handleSpaceAction(), true);
  assert.equal(audioCalls, 2);
  assert.equal(ctrl.handleEscape(), true);
  assert.equal(ctrl.isActive(), false);
  assert.equal(bike.transportMode, "bike");
});
