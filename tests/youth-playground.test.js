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

  // Hero building & all requested amusement rides exist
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
  assert.equal(playground.rockingFish.length, 9);
  assert.equal(playground.rollerCoasters[0].cars.length, 4);
  assert.equal(playground.carTracks[0].cars.length, 4);
  assert.ok(playground.carousels.length >= 9);
  assert.equal(playground.carousels[0].horses.length, 8);
  assert.ok(playground.ferrisWheels.length >= 2);
  assert.ok(
    playground.playingChildren.length >= 80,
    `Expected >= 80 playing children, got ${playground.playingChildren.length}`,
  );

  // Main entrance is open (does not collide with fence segments)
  assert.equal(hitsCampusWall(playground.entrance, playground.segments), false);

  // Courtyard path, central amusement walkway & rear promenade are rideable; rides, hall & pond block riding
  const courtyardWalk = playground.toWorld(-4.85, 8.0);
  assert.equal(playground.canRide(courtyardWalk.x, courtyardWalk.z), true);
  assert.equal(playground.groundAt(courtyardWalk.x, courtyardWalk.z, 0.2), 0.22);
  assert.equal(playground.blocksGrass(courtyardWalk.x, courtyardWalk.z), true);
  assert.equal(playground.blocksTree(courtyardWalk.x, courtyardWalk.z), true);

  const centralCrossWalk = playground.toWorld(11.2, 79.8);
  assert.equal(playground.canRide(centralCrossWalk.x, centralCrossWalk.z), true);

  const frontChairSwingCenter = playground.toWorld(13.5, 8.8);
  assert.equal(playground.canRide(frontChairSwingCenter.x, frontChairSwingCenter.z), false);
  const frontCarouselCenter = playground.toWorld(-38.5, 15.0);
  assert.equal(playground.canRide(frontCarouselCenter.x, frontCarouselCenter.z), false);
  const frontFerrisCenter = playground.toWorld(24.5, 19.8);
  assert.equal(playground.canRide(frontFerrisCenter.x, frontFerrisCenter.z), false);

  const pondCenter = playground.toWorld(-4.85, 20.5);
  assert.equal(playground.canRide(pondCenter.x, pondCenter.z), false);
  const hallCenter = playground.toWorld(-4.85, 48.0);
  assert.equal(playground.canRide(hallCenter.x, hallCenter.z), false);
  const animalCenter = playground.toWorld(-4.5, 73.0);
  assert.equal(playground.canRide(animalCenter.x, animalCenter.z), false);
  const globeCenter = playground.toWorld(6.5, 73.5);
  assert.equal(playground.canRide(globeCenter.x, globeCenter.z), false);
  const ferrisCenter = playground.toWorld(2.0, 86.5);
  assert.equal(playground.canRide(ferrisCenter.x, ferrisCenter.z), false);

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
