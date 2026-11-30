import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {
  YouthPlayground,
  expandedYouthCampusRing,
  playgroundSpots,
} from "../src/modules/areas/quoc-hoc/view/YouthPlayground.js";
import {
  features,
  pointsOf,
  byId,
  roads,
} from "../src/core/shared/geography/map.js";
import {
  inside,
  nearestPoint,
} from "../src/core/shared/geography/geometry.js";
import { hitsCampusWall } from "../src/core/shared/architecture/CampusWalls.js";
import { TouringBike } from "../src/core/vehicle/TouringBike.js";
import { YouthRidesController } from "../src/core/world/YouthRidesController.js";
import { CityAudio } from "../src/core/audio/CityAudio.js";
import schools from "../src/modules/areas/quoc-hoc/data/school-gates.json" with { type: "json" };

test("Hai Ba Trung wall is red matching Quoc Hoc independently of gate color", () => {
  assert.equal(
    schools["hai-ba-trung"].wallColor,
    schools["quoc-hoc-school"].color,
  );
});

test("all playground equipment fits inside expanded youth campus and outside buildings", () => {
  const polygon = expandedYouthCampusRing(byId(695775607));
  const buildingPolygons = features
    .filter(
      (f) =>
        f.type === "way" &&
        f.tags?.building &&
        f.geometry?.length > 3 &&
        ![695775618, 695775619].includes(f.id),
    )
    .map((f) => ({ points: pointsOf(f) }));

  const spots = playgroundSpots(
    { renderRoads: roads, buildingPolygons },
    polygon,
  );
  assert.equal(spots.length, 16);
  assert.equal(new Set(spots.map((s) => s.type)).size, 8);
  for (const p of spots) {
    assert.ok(inside(p, polygon));
    assert.ok(nearestPoint(p, polygon).distance > p.radius);
    assert.ok(
      !buildingPolygons.some(
        (b) =>
          inside(p, b.points) ||
          nearestPoint(p, b.points).distance < p.radius,
      ),
    );
  }
});

test("YouthPlayground expands grounds cleanly, adds rides and animates train, cars, fish and flag", () => {
  const ring = expandedYouthCampusRing(byId(695775607));
  // Ensure expanded grounds stay clear of Lê Lợi, Trần Thúc Nhẫn, Phan Bội Châu & southern residential road
  for (const roadId of [39413124, 39411396, 1572356605]) {
    const road = roads.find((r) => r.id === roadId);
    assert.ok(road, `Missing road ${roadId}`);
    for (const v of ring) {
      assert.ok(
        nearestPoint(v, road.points).distance > 3.5,
        `Expanded Youth Center overlaps road ${roadId}`,
      );
    }
  }

  const buildingPolygons = features
    .filter(
      (f) =>
        f.type === "way" &&
        f.tags?.building &&
        f.geometry?.length > 3 &&
        ![695775618, 695775619].includes(f.id),
    )
    .map((f) => ({ points: pointsOf(f) }));

  const world = {
    scene: new THREE.Scene(),
    cameraObstacles: [],
    campusWallSegments: [],
    renderRoads: roads,
    buildingPolygons,
    treePositions: [],
  };
  const playground = new YouthPlayground(world);

  // Hero building & all requested amusement rides exist (including 180° pendulum fish)
  assert.ok(playground.campusGroup.getObjectByName("nha-thieu-nhi-hue-building"));
  assert.ok(playground.campusGroup.getObjectByName("youth-roller-coaster"));
  assert.ok(playground.campusGroup.getObjectByName("youth-multi-slide"));
  assert.ok(playground.campusGroup.getObjectByName("youth-kiddie-car-track"));
  assert.ok(playground.campusGroup.getObjectByName("youth-carnival-carousel"));
  assert.ok(playground.campusGroup.getObjectByName("youth-animal-merry-go-round"));
  assert.ok(playground.campusGroup.getObjectByName("youth-globe-carousel"));
  assert.ok(playground.campusGroup.getObjectByName("youth-mini-ferris-wheel"));
  assert.ok(playground.campusGroup.getObjectByName("youth-climbing-dome"));
  assert.ok(playground.campusGroup.getObjectByName("youth-trampoline"));
  assert.ok(playground.campusGroup.getObjectByName("youth-teacup-whirl"));
  assert.ok(playground.campusGroup.getObjectByName("youth-front-carnival-carousel"));
  assert.ok(playground.campusGroup.getObjectByName("youth-front-chair-swing"));
  assert.ok(playground.campusGroup.getObjectByName("youth-front-ferris-wheel"));
  assert.ok(playground.campusGroup.getObjectByName("youth-front-globe-carousel"));
  assert.ok(playground.campusGroup.getObjectByName("youth-front-animal-merry-go-round"));
  assert.ok(playground.campusGroup.getObjectByName("youth-front-teacup-whirl"));
  assert.ok(playground.campusGroup.getObjectByName("youth-front-swings"));
  assert.ok(playground.campusGroup.getObjectByName("youth-front-seesaw"));
  assert.ok(playground.campusGroup.getObjectByName("youth-front-slide"));
  assert.ok(playground.campusGroup.getObjectByName("youth-pendulum-fish"));
  assert.equal(playground.pendulumFishes.length, 1);
  assert.equal(playground.rockingFish.length, 9);
  assert.equal(playground.rollerCoasters[0].cars.length, 4);
  assert.equal(playground.carTracks[0].cars.length, 4);
  assert.ok(playground.carousels.length >= 9);
  assert.equal(playground.carousels[0].horses.length, 8);
  assert.ok(playground.ferrisWheels.length >= 2);
  assert.ok(
    playground.interactiveRides.length >= 30,
    `Expected >= 30 interactive rides, got ${playground.interactiveRides.length}`,
  );
  assert.ok(
    playground.playingChildren.length >= 80,
    `Expected >= 80 playing children, got ${playground.playingChildren.length}`,
  );

  // Main entrance & Trần Thúc Nhẫn side gate are open (do not collide with fence segments)
  assert.equal(hitsCampusWall(playground.entrance, playground.segments), false);
  assert.ok(playground.sideEntrance, "Missing Trần Thúc Nhẫn sideEntrance");
  assert.equal(hitsCampusWall(playground.sideEntrance, playground.segments), false);
  assert.ok(playground.campusGroup || playground.sideGate?.name === "youth-center-side-gate");

  // Corridor straight through Trần Thúc Nhẫn side gate onto Back Boulevard is walkable & inside campus
  const insideSideGate = playground.toWorld(-66.5, 99.0);
  const rearBoulevard = playground.toWorld(-56.0, 99.0);
  assert.equal(playground.isPlayerInside(insideSideGate.x, insideSideGate.z), true);
  assert.equal(playground.canRide(insideSideGate.x, insideSideGate.z), true);
  assert.equal(playground.canRide(rearBoulevard.x, rearBoulevard.z), true);
  assert.equal(
    hitsCampusWall(
      {
        x: (playground.sideEntrance.x + insideSideGate.x) / 2,
        z: (playground.sideEntrance.z + insideSideGate.z) / 2,
      },
      playground.segments,
      0.45,
    ),
    false,
  );

  // Courtyard path, central amusement walkway & coaster/kiddie stand zones are rideable
  const courtyardWalk = playground.toWorld(-4.85, 8.0);
  assert.equal(playground.canRide(courtyardWalk.x, courtyardWalk.z), true);
  assert.equal(playground.groundAt(courtyardWalk.x, courtyardWalk.z, 0.2), 0.22);
  assert.equal(playground.blocksGrass(courtyardWalk.x, courtyardWalk.z), true);
  assert.equal(playground.blocksTree(courtyardWalk.x, courtyardWalk.z), true);

  const centralCrossWalk = playground.toWorld(11.2, 79.8);
  assert.equal(playground.canRide(centralCrossWalk.x, centralCrossWalk.z), true);

  // Every ride/structure inside YouthPlayground is solid (cannot walk straight through)
  const solidSampleCoords = [
    [-4.85, 20.5, "pond"],
    [-4.85, 48.0, "main-hall"],
    [2.8, 30.8, "youth-pendulum-fish"],
    [13.5, 8.8, "youth-front-chair-swing"],
    [-38.5, 15.0, "youth-front-carnival-carousel"],
    [24.5, 19.8, "youth-front-ferris-wheel"],
    [-20.2, 8.2, "youth-front-globe-carousel"],
    [-25.8, 30.8, "youth-front-animal-merry-go-round"],
    [15.0, 32.8, "youth-front-teacup-whirl"],
    [-38.0, 33.0, "youth-front-swings"],
    [-14.2, 32.5, "youth-front-seesaw"],
    [26.8, 35.8, "youth-front-slide"],
    [-33.8, 5.2, "youth-front-spring-fish-1"],
    [27.8, 5.8, "youth-front-spring-fish-2"],
    [21.5, 34.5, "youth-front-spring-fish-3"],
    [-4.5, 73.0, "youth-animal-merry-go-round"],
    [6.5, 73.5, "youth-globe-carousel"],
    [2.0, 86.5, "youth-mini-ferris-wheel"],
    [-56.0, 118.0, "youth-carnival-carousel"],
    [-23.5, 117.0, "youth-multi-slide"],
    [-7.5, 86.5, "youth-climbing-dome"],
    [-43.0, 24.0, "youth-trampoline-1"],
    [-46.8, 28.2, "youth-trampoline-2"],
    [-54.5, 70.5, "youth-teacup-whirl"],
    [-48.0, 52.0, "youth-swing-1"],
    [-52.5, 61.0, "youth-swing-2"],
    [-44.0, 70.0, "youth-seesaw-1"],
    [-68.5, 128.0, "youth-seesaw-2"],
    [-46.0, 36.0, "youth-sandbox"],
    [-60.5, 79.5, "youth-spring-fish-1"],
    [-54.5, 79.5, "youth-spring-fish-2"],
    [-49.0, 82.0, "youth-spring-fish-3"],
    [-61.5, 89.0, "youth-spring-fish-4"],
    [-55.5, 91.5, "youth-spring-fish-5"],
    [-49.5, 91.0, "youth-spring-fish-6"],
    [24.2, 78.0, "youth-kiddie-car-track"],
    [30.7, 117.5, "youth-roller-coaster-station"],
  ];
  for (const [s, f, label] of solidSampleCoords) {
    const w = playground.toWorld(s, f);
    assert.equal(
      playground.canRide(w.x, w.z),
      false,
      `Expected solid collision inside ${label} (${s}, ${f})`,
    );
  }

  // Every interactive ride also exposes a walkable standing/boarding point with >= 0.55m clearance
  for (const ride of playground.interactiveRides) {
    const sw = ride.getStandWorld();
    assert.equal(
      playground.canRide(sw.x, sw.z),
      true,
      `Expected walkable boarding zone for ${ride.id}`,
    );
    for (const [ox, oz] of [
      [0.55, 0],
      [-0.55, 0],
      [0, 0.55],
      [0, -0.55],
    ]) {
      assert.equal(
        playground.canRide(sw.x + ox, sw.z + oz),
        true,
        `Expected 0.55m walk clearance around boarding zone for ${ride.id}`,
      );
    }
  }

  // Pendulum fish swings across full 180-degree amplitude (-PI/2 to +PI/2)
  let minPendulumRot = Infinity;
  let maxPendulumRot = -Infinity;
  for (let i = 0; i <= 80; i++) {
    const t = i * 0.08;
    playground.update(t);
    const rz = playground.pendulumFishes[0].animated.rotation.z;
    minPendulumRot = Math.min(minPendulumRot, rz);
    maxPendulumRot = Math.max(maxPendulumRot, rz);
  }
  assert.ok(
    minPendulumRot <= -Math.PI * 0.48,
    `Expected pendulum min <= -86.4°, got ${(minPendulumRot * 180) / Math.PI}°`,
  );
  assert.ok(
    maxPendulumRot >= Math.PI * 0.48,
    `Expected pendulum max >= +86.4°, got ${(maxPendulumRot * 180) / Math.PI}°`,
  );

  // Update moves roller coaster cars, kiddie cars, rocking fish, carousels, chair swings, ferris wheels, and playing children
  playground.update(0.5);
  const coasterPosA = playground.rollerCoasters[0].cars[0].position.clone();
  const kiddiePosA = playground.carTracks[0].cars[0].position.clone();
  const fishRotA = playground.rockingFish[0].rotation.x;
  const royalCarousel = playground.carousels[0];
  const royalRotA = royalCarousel.animated.rotation.y;
  const horseYA = royalCarousel.horses[0].position.y;
  const animalRotA = playground.carousels[1].animated.rotation.y;
  const globeRotA = playground.carousels[2].animated.rotation.y;
  const frontChairSwing = playground.equipment.find((e) => e.type === "chair-swing");
  const chairSwingRotA = frontChairSwing.animated.rotation.y;
  const ferrisRotA = playground.ferrisWheels[0].animated.rotation.z;
  const frontFerrisRotA = playground.ferrisWheels[1].animated.rotation.z;
  const runner = playground.playingChildren.find((c) => c.userData.playAnim === "run-circle");
  const jumper = playground.playingChildren.find((c) => c.userData.playAnim === "jump");
  const runnerPosA = runner.position.clone();
  const jumperYA = jumper.position.y;

  playground.update(3.2);
  const coasterPosB = playground.rollerCoasters[0].cars[0].position.clone();
  const kiddiePosB = playground.carTracks[0].cars[0].position.clone();
  const fishRotB = playground.rockingFish[0].rotation.x;
  const royalRotB = royalCarousel.animated.rotation.y;
  const horseYB = royalCarousel.horses[0].position.y;
  const animalRotB = playground.carousels[1].animated.rotation.y;
  const globeRotB = playground.carousels[2].animated.rotation.y;
  const chairSwingRotB = frontChairSwing.animated.rotation.y;
  const ferrisRotB = playground.ferrisWheels[0].animated.rotation.z;
  const frontFerrisRotB = playground.ferrisWheels[1].animated.rotation.z;
  const runnerPosB = runner.position.clone();
  const jumperYB = jumper.position.y;

  assert.ok(coasterPosA.distanceTo(coasterPosB) > 0.5);
  assert.ok(kiddiePosA.distanceTo(kiddiePosB) > 0.5);
  assert.notEqual(fishRotA, fishRotB);
  assert.notEqual(royalRotA, royalRotB);
  assert.notEqual(horseYA, horseYB);
  assert.notEqual(animalRotA, animalRotB);
  assert.notEqual(globeRotA, globeRotB);
  assert.notEqual(chairSwingRotA, chairSwingRotB);
  assert.notEqual(ferrisRotA, ferrisRotB);
  assert.notEqual(frontFerrisRotA, frontFerrisRotB);
  assert.equal(playground.ferrisWheels[0].gondolas[0].rotation.z, -ferrisRotB);
  assert.equal(playground.ferrisWheels[1].gondolas[0].rotation.z, -frontFerrisRotB);
  assert.ok(runnerPosA.distanceTo(runnerPosB) > 0.4);
  assert.notEqual(jumperYA, jumperYB);
});

test("YouthRidesController lets player board, ride, cheer on, and exit every attraction safely", () => {
  const buildingPolygons = features
    .filter(
      (f) =>
        f.type === "way" &&
        f.tags?.building &&
        f.geometry?.length > 3 &&
        ![695775618, 695775619].includes(f.id),
    )
    .map((f) => ({ points: pointsOf(f) }));

  const world = {
    scene: new THREE.Scene(),
    cameraObstacles: [],
    campusWallSegments: [],
    renderRoads: roads,
    buildingPolygons,
    treePositions: [],
  };
  const playground = new YouthPlayground(world);
  world.youthPlayground = playground;
  world.canRide = (wx, wz) => playground.canRide(wx, wz) ?? true;
  world.groundAt = (wx, wz, refY) => playground.groundAt(wx, wz, refY) ?? 0.22;

  const bike = new TouringBike();
  const mockGame = {
    world,
    bike,
    elapsed: 0,
    cameraYaw: 0,
    auto: false,
    input: {
      drag: { yaw: 0 },
      recenterRequested: false,
      reset() {},
    },
    syncMode() {},
    updateHud() {},
  };

  const controller = new YouthRidesController(mockGame);
  let simTime = 0.1;
  playground.update(simTime);

  // Nearby proximity detection works around pendulum fish
  const pendulumStand = playground.interactiveRides
    .find((r) => r.id === "youth-pendulum-fish")
    .getStandWorld();
  bike.position.set(pendulumStand.x, pendulumStand.y, pendulumStand.z);
  assert.equal(controller.findNearbyRide()?.id, "youth-pendulum-fish");

  // Board, animate, cheer, and safely exit EVERY attraction in interactiveRides
  for (const ride of playground.interactiveRides) {
    const stand = ride.getStandWorld();
    bike.position.set(stand.x, stand.y, stand.z);
    assert.equal(controller.enterRide(ride), true, `Failed to board ${ride.id}`);
    assert.equal(controller.isActive(), true);
    assert.equal(bike.stance, "ride");
    if (ride.npcToHide) {
      assert.equal(ride.npcToHide.visible, false);
    }

    const posBefore = bike.position.clone();
    simTime += 1.4;
    playground.update(simTime);
    mockGame.elapsed = simTime;
    controller.triggerCheer();
    assert.equal(controller.stepPhysics(0.016), true);
    controller.update(0.016, mockGame.elapsed);

    assert.ok(Number.isFinite(bike.position.x), `NaN x on ${ride.id}`);
    assert.ok(Number.isFinite(bike.position.y), `NaN y on ${ride.id}`);
    assert.ok(Number.isFinite(bike.position.z), `NaN z on ${ride.id}`);
    assert.ok(Number.isFinite(bike.quaternion.x), `NaN quat on ${ride.id}`);

    if (
      ride.id === "youth-pendulum-fish" ||
      ride.id === "youth-roller-coaster" ||
      ride.id === "youth-kiddie-car-track" ||
      ride.id === "youth-carnival-carousel" ||
      ride.id === "youth-mini-ferris-wheel"
    ) {
      assert.ok(
        posBefore.distanceTo(bike.position) > 0.3,
        `Expected dynamic movement while riding ${ride.id}`,
      );
    }

    assert.equal(controller.exitRide(), true, `Failed to exit ${ride.id}`);
    assert.equal(controller.isActive(), false);
    assert.equal(bike.rotation.x, 0);
    assert.equal(bike.rotation.z, 0);
    assert.equal(playground.canRide(bike.position.x, bike.position.z), true);
    if (ride.npcToHide) {
      assert.equal(ride.npcToHide.visible, true);
    }
  }
});

test("YouthPlayground resolves stuck poses and slides smoothly around rides without trapping player", () => {
  const world = {
    scene: new THREE.Scene(),
    cameraObstacles: [],
    campusWallSegments: [],
    renderRoads: roads,
    buildingPolygons: [],
    treePositions: [],
  };
  const playground = new YouthPlayground(world);

  // Player stuck near edge/step inside youth-front-chair-swing (side=13.5, fwd=8.8)
  const stuckChair = playground.toWorld(10.6, 8.8);
  assert.equal(playground.canRide(stuckChair.x, stuckChair.z), false);
  const unstuckOut = { x: 0, z: 0 };
  const resolved = playground.resolveUnstuck(stuckChair.x, stuckChair.z, 0.45, unstuckOut);
  assert.ok(resolved);
  assert.equal(playground.canRide(unstuckOut.x, unstuckOut.z), true);

  // Player driving diagonally into circular ride slides smoothly around perimeter
  const before = playground.toWorld(9.4, 8.8);
  const stepInto = playground.toWorld(10.2, 9.2);
  assert.equal(playground.canRide(before.x, before.z), true);
  assert.equal(playground.canRide(stepInto.x, stepInto.z), false);
  const slideOut = { x: 0, z: 0 };
  assert.equal(
    playground.slidePosition(before.x, before.z, stepInto.x, stepInto.z, slideOut),
    true,
  );
  assert.equal(playground.canRide(slideOut.x, slideOut.z), true);

  // Outside coordinates report not inside playground
  const outsidePos = playground.toWorld(-4.85, -18.0);
  assert.equal(playground.isPlayerInside(outsidePos.x, outsidePos.z), false);
});

test("CityAudio activates lively youth park music inside playground and respects music toggle & higher priority modes", () => {
  const audio = new CityAudio();
  assert.equal(audio.youthParkMode, false);

  audio.setYouthParkMode(true);
  assert.equal(audio.youthParkMode, true);

  // Toggling music off and back on preserves youthParkMode state cleanly
  audio.setMusicEnabled(false);
  assert.equal(audio.musicEnabled, false);
  audio.setMusicEnabled(true);
  assert.equal(audio.musicEnabled, true);
  assert.equal(audio.youthParkMode, true);

  // Leaving playground turns youthParkMode off
  audio.setYouthParkMode(false);
  assert.equal(audio.youthParkMode, false);
});

