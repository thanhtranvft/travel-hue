import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import appConfig from "../src/data/app-config.json" with { type: "json" };
import dongDaCampuses from "../src/modules/areas/nguyen-chi-dieu/data/campuses.json" with { type: "json" };
import {
  loadGeography,
  regionContains,
  corridorCrossings,
  sites,
  roads,
  currentRegion,
} from "../src/modules/areas/AreaModel.js";
import { createSchoolGate } from "../src/modules/areas/quoc-hoc/view/SchoolGates.js";
import {
  createCampusWalls,
  hitsCampusWall,
} from "../src/core/shared/architecture/CampusWalls.js";
import { NguyenChiDieuCampus } from "../src/modules/areas/nguyen-chi-dieu/view/NguyenChiDieuCampus.js";
import { CaoThangCampus } from "../src/modules/areas/nguyen-chi-dieu/view/CaoThangCampus.js";
import { VincomPlazaHue } from "../src/modules/areas/nguyen-chi-dieu/view/VincomPlazaHue.js";
import {
  dongDaToWorld,
  DONG_DA_MEDIAN_MIN_RIGHT,
  DONG_DA_MEDIAN_MAX_RIGHT,
} from "../src/modules/areas/nguyen-chi-dieu/view/DongDaCorridor.js";
import { GeographicTraffic } from "../src/core/traffic/GeographicTraffic.js";
import { GeographicWorld } from "../src/core/world/GeographicWorld.js";
import { roadWidth, isFootway } from "../src/core/world/roadProfile.js";
import { nearestPoint } from "../src/core/shared/geography/geometry.js";
import { CityAudio } from "../src/core/audio/CityAudio.js";

function withMockDocument(fn) {
  const prev = globalThis.document;
  const noop = () => {};
  const drawnTexts = [];
  const gradient = { addColorStop: noop };
  const ctx = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    font: "",
    textAlign: "center",
    textBaseline: "middle",
    fillRect: noop,
    strokeRect: noop,
    roundRect: noop,
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    closePath: noop,
    stroke: noop,
    fill: noop,
    arc: noop,
    fillText: (text) => drawnTexts.push(String(text)),
    save: noop,
    restore: noop,
    scale: noop,
    translate: noop,
    rotate: noop,
    measureText: (t) => ({ width: String(t || "").length * 24 }),
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
  };
  globalThis.document = {
    createElement: () => ({ width: 256, height: 256, getContext: () => ctx }),
  };
  try {
    return fn(drawnTexts);
  } finally {
    globalThis.document = prev;
  }
}

test("Đống Đa / Nguyễn Chí Diểu area loads OSM graph, crossings, 10 online spawn slots, and traffic routes", async () => {
  const areaCfg = appConfig.areas.items.find(
    (d) => d.id === "nguyen-chi-dieu",
  );
  assert.ok(areaCfg && areaCfg.enabled !== false, "nguyen-chi-dieu area enabled");
  assert.equal(areaCfg.spawnSlots.length, 10, "10 online spawn slots exist");

  const region = await loadGeography("nguyen-chi-dieu");
  assert.equal(region.id, "nguyen-chi-dieu");
  assert.ok(regionContains(region, areaCfg.spawn.x, areaCfg.spawn.z));
  for (const [x, z] of region.path) {
    assert.equal(regionContains(region, x, z), true);
  }
  for (const slot of areaCfg.spawnSlots) {
    assert.equal(
      regionContains(region, slot.x, slot.z),
      true,
      "spawn slot stays within active region",
    );
  }

  assert.ok(
    corridorCrossings.some((c) => c.name === "Lý Thường Kiệt"),
    "Đống Đa – Lý Thường Kiệt intersection detected",
  );
  assert.ok(
    corridorCrossings.some((c) => c.name === "Bùng binh Hùng Vương"),
    "Ngã 6 Bùng binh Hùng Vương roundabout crossing detected",
  );

  const trafficScene = new THREE.Scene();
  const trafficWorld = {
    scene: trafficScene,
    groundAt: () => 0.23,
    roadHeight: () => 0.23,
    region: currentRegion,
    bounds: region.bounds,
    roads,
  };
  const traffic = new GeographicTraffic(trafficScene, trafficWorld);
  const roadNames = new Set(traffic.actors.map((a) => a.road?.tags?.name).filter(Boolean));
  assert.ok(
    traffic.actors.length > 0 && roadNames.has("Đống Đa"),
    "Đống Đa traffic spawns vehicles and pedestrians on Đống Đa / Hùng Vương / Lý Thường Kiệt",
  );

  // Check strict 3-lane rules on Đống Đa one-way carriageways:
  // Lane 1 (median side): cars & trucks only
  // Lane 2 (middle): cars & scooters only
  // Lane 3 (sidewalk side): scooters & bicycles only
  const dongDaVehs = traffic.actors.filter(
    (a) => a.type !== "pedestrian" && a.road?.tags?.name === "Đống Đa" && a.road?.tags?.oneway === "yes",
  );
  assert.ok(dongDaVehs.some((a) => a.type === "bicycle"), "bicycles spawn on Đống Đa");
  for (const v of dongDaVehs) {
    assert.ok([1, 2, 3].includes(v.laneIndex), "Đống Đa vehicle assigned to lane 1, 2, or 3");
    if (v.laneIndex === 1) {
      assert.ok(v.type === "car" || v.type === "truck", "lane 1 allows cars & trucks only");
    } else if (v.laneIndex === 2) {
      assert.ok(v.type === "car" || v.type === "scooter", "lane 2 allows cars & motorbikes only");
    } else if (v.laneIndex === 3) {
      assert.ok(v.type === "scooter" || v.type === "bicycle", "lane 3 allows motorbikes & bicycles only");
    }
  }

  // Vehicles distribute across both one-way Đống Đa carriageways and flow smoothly without stalling/jamming
  const byRoad = new Map();
  for (const v of dongDaVehs) {
    byRoad.set(v.road.id, (byRoad.get(v.road.id) || 0) + 1);
  }
  assert.ok(byRoad.size >= 2, "vehicles populate both Đống Đa one-way carriageways");
  for (const cnt of byRoad.values()) {
    assert.ok(cnt >= 6, `each Đống Đa carriageway receives balanced traffic (got ${cnt})`);
  }

  const fakeBike = { position: { x: 0, z: 0 }, motion: { heading: 0 }, speed: 0 };
  for (let step = 0; step < 300; step++) {
    traffic.step(0.1, fakeBike);
  }
  const stalled = dongDaVehs.filter((v) => v.speed <= 0.5).length;
  assert.equal(stalled, 0, "Đống Đa vehicles keep flowing with zero traffic-jam stalls");

  let minSameLaneDist = Infinity;
  for (let i = 0; i < dongDaVehs.length; i++) {
    for (let j = i + 1; j < dongDaVehs.length; j++) {
      const a = dongDaVehs[i];
      const b = dongDaVehs[j];
      if (a.road.id === b.road.id && a.laneIndex === b.laneIndex) {
        const d = Math.hypot(
          a.mesh.position.x - b.mesh.position.x,
          a.mesh.position.z - b.mesh.position.z,
        );
        if (d < minSameLaneDist) minSameLaneDist = d;
      }
    }
  }
  assert.ok(
    minSameLaneDist >= 4.5,
    `same-lane Đống Đa vehicles keep safe spacing (min=${minSameLaneDist.toFixed(2)}m)`,
  );
});

test("Trường THCS Nguyễn Chí Diểu gate, white picket fence + HLC signboard, 3 buildings, flag, and boy/girl students build cleanly", async () => {
  await loadGeography("nguyen-chi-dieu");
  withMockDocument((drawnTexts) => {
    const site = sites.find((s) => s.id === "nguyen-chi-dieu");
    assert.ok(site, "nguyen-chi-dieu site exists");

    const gate = createSchoolGate(site);
    assert.ok(gate, "Nguyễn Chí Diểu gate is built");
    assert.equal(gate.object.name, "nguyen-chi-dieu-gate");
    assert.equal(
      drawnTexts.some((t) => t.toUpperCase().includes("PHÒNG GIÁO DỤC")),
      false,
      "Nguyễn Chí Diểu gate sign omits PHÒNG GIÁO DỤC header",
    );

    gate.object.position.set(gate.placement.x, 0.17, gate.placement.z);
    gate.object.rotation.y = gate.placement.heading;
    gate.object.updateMatrixWorld(true);

    const panel = gate.object.getObjectByName("gate-name-panel");
    assert.ok(panel, "gate has front gate-name-panel");
    const meshes = [];
    gate.object.traverseVisible((o) => {
      if (o.isMesh) meshes.push(o);
    });
    for (const x of [-2.5, -1, 0, 1, 2.5]) {
      for (const y of [-0.3, 0.25]) {
        const target = panel.localToWorld(new THREE.Vector3(x, y, 0.001));
        const origin = gate.object.localToWorld(new THREE.Vector3(x, 3.8, 12));
        const dir = target.clone().sub(origin);
        const ray = new THREE.Raycaster(
          origin,
          dir.clone().normalize(),
          0,
          dir.length() + 0.01,
        );
        const hit = ray.intersectObjects(meshes, false)[0];
        assert.equal(
          hit?.object,
          panel,
          `Nguyễn Chí Diểu gate sign unobstructed at (${x}, ${y})`,
        );
      }
    }

    const walls = createCampusWalls(site, gate.placement);
    assert.ok(walls && walls.segments.length > 0, "campus picket fence built");
    assert.equal(
      hitsCampusWall(gate.placement, walls.segments),
      false,
      "central gate opening stays passable through fence",
    );
    assert.ok(
      walls.object.getObjectByName("hlc-signboard"),
      "blue HLC signboard placed along front fence bay to the right of gate",
    );

    const world = {
      scene: new THREE.Scene(),
      cameraObstacles: [],
    };
    const campus = new NguyenChiDieuCampus(world, site, gate.placement);
    assert.equal(
      campus.campusBuildingPolygons.length,
      6,
      "all 6 Nguyễn Chí Diểu campus buildings (3-story main, 2-story left, right staff parking, horizontally rotated computer lab, 2 rear 2-story wings) are styled",
    );
    const mainBldg = campus.group.getObjectByName("nguyen-chi-dieu-main-building");
    const leftBldg = campus.group.getObjectByName("nguyen-chi-dieu-left-building");
    const staffParking = campus.group.getObjectByName("nguyen-chi-dieu-staff-parking");
    const computerLab = campus.group.getObjectByName("nguyen-chi-dieu-computer-lab");
    const rearLeft = campus.group.getObjectByName("nguyen-chi-dieu-rear-left-building");
    const rearRight = campus.group.getObjectByName("nguyen-chi-dieu-rear-right-building");
    assert.ok(mainBldg, "detailed 3-story centerpiece main school building is built");
    assert.ok(leftBldg, "2-story left wing classroom building is built");
    assert.ok(staffParking, "right-side staff parking shed is built");
    assert.ok(computerLab, "horizontally rotated Computer Practice Lab is built");
    assert.ok(rearLeft && rearRight, "two rear 2-story classroom wings are built");
    assert.ok(
      drawnTexts.some((t) => t.includes("PHÒNG THỰC HÀNH MÁY TÍNH")),
      "Computer Practice Lab signboard reads PHÒNG THỰC HÀNH MÁY TÍNH",
    );
    assert.equal(
      drawnTexts.some((t) => t.includes("TẬP THỂ DỤC HỌC SINH")),
      false,
      "old PE hall signboard is replaced",
    );
    assert.ok(
      Math.abs(computerLab.rotation.y - campus.facingGateYaw) < 0.01,
      "Computer Practice Lab is rotated horizontally facing the front courtyard",
    );

    const leftLocal = campus.toLocal(leftBldg.position.x, leftBldg.position.z);
    const parkingLocal = campus.toLocal(staffParking.position.x, staffParking.position.z);
    const labLocal = campus.toLocal(computerLab.position.x, computerLab.position.z);
    assert.ok(leftLocal.side < -20, "2-story left wing sits on the left of the gate");
    assert.ok(parkingLocal.side > 14, "staff parking sits on the right of the gate");
    assert.ok(labLocal.side > 12 && labLocal.fwd > parkingLocal.fwd, "Computer Practice Lab sits behind staff parking");

    const walkwayPos = campus.toWorld(7.25, 34);
    assert.ok(
      campus.group.getObjectByName("nguyen-chi-dieu-rear-walkway"),
      "paved rear walkway leads between the 3-story main building and Computer Practice Lab",
    );
    assert.equal(
      campus.canRide(walkwayPos.x, walkwayPos.z),
      true,
      "walkway between the two front buildings stays passable into the rear campus",
    );

    const rearYardPos = campus.toWorld(4, 132);
    assert.equal(
      campus.canRide(rearYardPos.x, rearYardPos.z),
      true,
      "expanded deep rear courtyard extends beyond 130m and remains open",
    );

    const leftTree = campus.group.getObjectByName("nguyen-chi-dieu-giant-tree-left");
    const rightTree = campus.group.getObjectByName("nguyen-chi-dieu-giant-tree-right");
    const rearTree = campus.group.getObjectByName("nguyen-chi-dieu-giant-tree-rear");
    assert.ok(
      leftTree &&
        rightTree &&
        rearTree &&
        campus.group.getObjectByName("nguyen-chi-dieu-hero-planter-left") &&
        campus.group.getObjectByName("nguyen-chi-dieu-hero-planter-right") &&
        campus.group.getObjectByName("nguyen-chi-dieu-hero-planter-rear"),
      "two large heritage trees flank the front courtyard and one large heritage tree anchors the wide rear courtyard",
    );
    const leftTreeLocal = campus.toLocal(leftTree.position.x, leftTree.position.z);
    const rightTreeLocal = campus.toLocal(rightTree.position.x, rightTree.position.z);
    assert.ok(leftTreeLocal.side < -14, "left giant tree sits on left side of front courtyard");
    assert.ok(rightTreeLocal.side > 5, "right giant tree sits on right side of front courtyard");

    const centerYardPos = campus.toWorld(-5, 14);
    assert.equal(
      campus.canRide(centerYardPos.x, centerYardPos.z),
      true,
      "center of the front schoolyard remains open and unobstructed",
    );

    let secondaryPlanterCount = 0;
    campus.group.traverse((o) => {
      if (o.name?.startsWith("nguyen-chi-dieu-tree-planter-")) secondaryPlanterCount++;
    });
    assert.equal(
      secondaryPlanterCount,
      3,
      "rear companion trees sit inside circular stone planters",
    );
    assert.ok(
      campus.group.getObjectByName("nguyen-chi-dieu-basketball-hoop"),
      "courtyard basketball hoop is built",
    );
    assert.ok(
      campus.group.getObjectByName("nguyen-chi-dieu-flagpole"),
      "flagpole is present",
    );
    assert.equal(campus.flags.length, 1);

    const flagAttr = campus.flags[0].geometry.attributes.position;
    const zBefore = flagAttr.getZ(flagAttr.count - 1);
    campus.update(1.7);
    const zAfter = flagAttr.getZ(flagAttr.count - 1);
    assert.notEqual(zAfter, zBefore, "flag cloth waves during update");

    const counts = campus.students.getCounts();
    assert.ok(
      counts.boys > 0 && counts.girls > 0,
      "Nguyễn Chí Diểu campus has boy and girl students",
    );
    const sampleStudent = campus.students.students[0];
    assert.equal(sampleStudent.rig.actor.userData.schoolLevel, "middle-school");
    assert.equal(
      sampleStudent.rig.actor.userData.uniform,
      "sky-blue-shirt-blue-trousers-red-scarf",
    );
    assert.ok(sampleStudent.rig.actor.getObjectByName("sky-blue-shirt"));
    assert.ok(sampleStudent.rig.actor.getObjectByName("waist-belt"));
    assert.ok(sampleStudent.rig.actor.getObjectByName("red-scarf"));
    const seatedStudents = campus.students.students.filter(
      (s) => s.activity === "seated" || s.activity === "seated-book",
    );
    assert.ok(
      seatedStudents.length >= 16 &&
        campus.students.students.some((s) => s.activity === "seated-book"),
      "multiple friend groups sit around circular tree planters studying and chatting",
    );

    const entryPos = campus.toWorld(0, 8);
    assert.equal(campus.groundAt(entryPos.x, entryPos.z), 0.3);
    assert.equal(campus.canRide(entryPos.x, entryPos.z), true);

    const outsidePos = campus.toWorld(0, -30);
    assert.equal(campus.groundAt(outsidePos.x, outsidePos.z), null);
    assert.equal(campus.canRide(outsidePos.x, outsidePos.z), null);

    const yardMeshes = [];
    campus.group.traverse((o) => {
      if (o.isMesh && o.material?.map?.repeat) {
        const { x, y } = o.material.map.repeat;
        if (x === 1 && y === 1 && o.material.roughness === 0.86) {
          yardMeshes.push(o);
        }
      }
    });
    assert.equal(yardMeshes.length, 2, "courtyard polygon and entry drive share brick stripe material");
    for (const m of yardMeshes) {
      const uv = m.geometry.attributes.uv;
      assert.ok(uv && uv.count > 0, "courtyard mesh has planar UVs");
      assert.ok(Number.isFinite(uv.getX(0)) && Number.isFinite(uv.getY(0)), "courtyard UVs are finite");
    }
  });
});

test("Trường THPT Cao Thắng gate, fence, 6 buildings, flagpole, and boy/girl students build cleanly", async () => {
  await loadGeography("nguyen-chi-dieu");
  withMockDocument(() => {
    const site = sites.find((s) => s.id === "cao-thang");
    assert.ok(site, "cao-thang site exists");

    const gate = createSchoolGate(site);
    assert.ok(gate, "Cao Thắng gate is built");
    assert.equal(gate.object.name, "cao-thang-gate");

    gate.object.position.set(gate.placement.x, 0.17, gate.placement.z);
    gate.object.rotation.y = gate.placement.heading;
    gate.object.updateMatrixWorld(true);

    const panel = gate.object.getObjectByName("gate-name-panel");
    assert.ok(panel, "gate has front gate-name-panel");
    const meshes = [];
    gate.object.traverseVisible((o) => {
      if (o.isMesh) meshes.push(o);
    });
    for (const x of [-2.4, 0, 2.4]) {
      const target = panel.localToWorld(new THREE.Vector3(x, 0, 0.001));
      const origin = gate.object.localToWorld(new THREE.Vector3(x, 4.0, 12));
      const dir = target.clone().sub(origin);
      const ray = new THREE.Raycaster(
        origin,
        dir.clone().normalize(),
        0,
        dir.length() + 0.01,
      );
      const hit = ray.intersectObjects(meshes, false)[0];
      assert.equal(hit?.object, panel, `Cao Thắng sign unobstructed at ${x}`);
    }

    const walls = createCampusWalls(site, gate.placement);
    assert.ok(walls && walls.segments.length > 0, "Cao Thắng fence built");
    assert.equal(
      hitsCampusWall(gate.placement, walls.segments),
      false,
      "Cao Thắng central gate opening stays passable",
    );

    const world = {
      scene: new THREE.Scene(),
      cameraObstacles: [],
    };
    const campus = new CaoThangCampus(world, site, gate.placement);
    assert.equal(
      campus.campusBuildingPolygons.length,
      6,
      "all 6 OSM buildings inside Cao Thắng campus are styled",
    );
    assert.ok(
      gate.object.getObjectByName("cao-thang-red-banner"),
      "Cao Thắng gate displays top red banner",
    );
    assert.ok(
      campus.group.getObjectByName("cao-thang-flagpole"),
      "Cao Thắng flagpole is present",
    );
    assert.ok(
      campus.group.getObjectByName("cao-thang-ceremony-stage"),
      "Cao Thắng ceremonial red-carpet stage is present",
    );

    const counts = campus.students.getCounts();
    assert.ok(
      counts.boys > 0 && counts.girls > 0,
      "Cao Thắng campus has boy and girl students",
    );

    const yardPos = campus.toWorld(0, 8);
    assert.equal(campus.groundAt(yardPos.x, yardPos.z), 0.3);
    assert.equal(campus.canRide(yardPos.x, yardPos.z), true);
  });
});

test("Vincom Plaza Huế skyscraper and Ngã 6 Bùng binh Hùng Vương roundabout island build cleanly", async () => {
  await loadGeography("nguyen-chi-dieu");
  withMockDocument(() => {
    const site = sites.find((s) => s.id === "vincom-hue");
    assert.ok(site, "vincom-hue site exists");

    const world = {
      scene: new THREE.Scene(),
      cameraObstacles: [],
    };
    const vincom = new VincomPlazaHue(world, site);
    assert.ok(
      vincom.group.getObjectByName("vincom-plaza-sign"),
      "VINCOM PLAZA HUẾ marquee built",
    );
    assert.ok(
      vincom.group.getObjectByName("melia-vinpearl-sign"),
      "MELIÁ VINPEARL sky sign built",
    );
    assert.ok(
      vincom.group.getObjectByName("nga-sau-roundabout-island"),
      "Ngã 6 roundabout garden island built",
    );

    // Building footprint & inner garden island block riding, while outer roundabout ring stays open
    assert.equal(vincom.canRide(site.center.x, site.center.z), false);
    const rb = dongDaCampuses.roundabout.center;
    assert.equal(vincom.canRide(rb.x, rb.z), false);
    assert.notEqual(vincom.canRide(rb.x + 20, rb.z), false);
  });
});

test("Trường Nguyễn Chí Diểu area has sidewalks on both sides, no trees in main roads/sidewalks, tree trunk collision, and student traffic collision alerts", async () => {
  const areaCfg = appConfig.areas.items.find(
    (d) => d.id === "nguyen-chi-dieu",
  );
  const region = await loadGeography("nguyen-chi-dieu");
  withMockDocument(() => {
    const scene = new THREE.Scene();
    const world = new GeographicWorld(scene);
    world.region = region;
    world.quality = { shadows: false, grassSamples: 200 };
    world.build();

    // 1. Both sides of Đống Đa have 3-lane carriageways (roadWidth=10.2) & wide pedestrian sidewalks (>= 5.2m)
    const dongDaWays = world.renderRoads.filter((r) => r.tags?.name === "Đống Đa");
    assert.ok(dongDaWays.length >= 2, "Đống Đa divided carriageways loaded");
    for (const r of dongDaWays) {
      assert.equal(roadWidth(r), 10.2, "one-way Đống Đa lane uses 10.2m 3-lane carriageway width");
    }
    const ncdGate = world.schoolGates.find((g) => g.id === "nguyen-chi-dieu");
    assert.ok(ncdGate, "Nguyễn Chí Diểu gate placement present");
    const gateDistToDongDa = Math.min(
      ...dongDaWays.map((r) => nearestPoint(ncdGate, r.points).distance),
    );
    assert.ok(
      gateDistToDongDa >= 9.5,
      `Trường Nguyễn Chí Diểu fence/gate keeps >= 5m wide sidewalk clearance from 5.1m road edge (dist=${gateDistToDongDa.toFixed(2)})`,
    );
    const dongDaWalkers = world.pedestrianLife.people.filter(
      (p) => p.road?.tags?.name === "Đống Đa",
    );
    assert.ok(
      dongDaWalkers.some((p) => p.side < 0) &&
        dongDaWalkers.some((p) => p.side > 0),
      "PedestrianLife places sidewalk walkers on both left and right sides of Đống Đa",
    );

    // 2. Zero trees inside any main carriageway or blocking sidewalks
    assert.ok(world.treePositions.length > 0, "roadside trees exist");
    for (const p of world.treePositions) {
      for (const r of world.renderRoads) {
        const hit = nearestPoint(p, r.points);
        const minClear = roadWidth(r) / 2 + (isFootway(r) ? 0.79 : 2.59);
        assert.ok(
          hit.distance >= minClear,
          `tree at (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) clear of road ${r.id} (${r.tags?.name || r.tags?.highway}): ${hit.distance.toFixed(2)} >= ${minClear}`,
        );
      }
    }

    // 3. Player cannot ride/walk through trees (street trees + campus trees) while spawn & path remain passable
    const sampleTree = world.treePositions[0];
    assert.equal(
      world.canRide(sampleTree.x, sampleTree.z, 0.23),
      false,
      "street tree trunk blocks player",
    );
    assert.equal(
      world.canRide(areaCfg.spawn.x, areaCfg.spawn.z, 0.32),
      true,
      "area spawn remains passable",
    );
    for (const [px, pz] of region.path) {
      assert.equal(
        world.canRide(px, pz, 0.32),
        true,
        `guided route point (${px}, ${pz}) remains passable`,
      );
    }

    // 4. Every school student acts as a traffic participant and triggers collision + pedestrian audio alert
    const students = world.campusStudents();
    assert.ok(students.length > 0, "campus students registered");
    for (const s of students) {
      assert.equal(s.type, "pedestrian");
      assert.equal(s.isStudent, true);
      assert.ok(Number.isFinite(s.speed), "student speed is finite numeric");
    }

    const traffic = new GeographicTraffic(scene, world);
    const walker = world.nguyenChiDieuCampus.students.students.find(
      (s) => s.kind === "walker",
    );
    const chatStudent = world.nguyenChiDieuCampus.students.students.find(
      (s) => s.kind === "chat",
    );
    assert.ok(walker && chatStudent, "both walker and chat students exist");

    // Ensure students are visible (update with player near gate)
    world.nguyenChiDieuCampus.update(1.0, { x: ncdGate.x, z: ncdGate.z });

    const hitWalker = traffic.contact(
      { x: walker.mesh.position.x - 1, z: walker.mesh.position.z },
      { position: walker.mesh.position.clone() },
    );
    assert.equal(hitWalker, walker, "colliding with campus walker detects student");

    const hitChat = traffic.contact(
      { x: chatStudent.mesh.position.x - 1, z: chatStudent.mesh.position.z },
      { position: chatStudent.mesh.position.clone() },
    );
    assert.equal(hitChat, chatStudent, "colliding with stationary campus student detects student");

    // Pausing a hit walker keeps them stopped during pause duration
    const pausedPos = { x: walker.mesh.position.x, z: walker.mesh.position.z };
    walker.pause = 1.4;
    world.nguyenChiDieuCampus.update(1.1, { x: ncdGate.x, z: ncdGate.z });
    assert.equal(walker.speed, 0, "paused student speed drops to 0");
    assert.equal(walker.mesh.position.x, pausedPos.x);
    assert.equal(walker.mesh.position.z, pausedPos.z);

    // Collision audio triggers pedestrian recording
    const played = [];
    const audio = Object.create(CityAudio.prototype);
    Object.assign(audio, {
      enabled: true,
      ctx: { state: "running" },
      collisionVoice: {
        play: (type) => {
          played.push(type);
          return true;
        },
      },
    });
    assert.equal(audio.speakCollision(hitWalker.type), true);
    assert.deepEqual(played, ["pedestrian"]);
  });
});

test("Đống Đa corridor has Ngã 4 Lý Thường Kiệt traffic signals, wide median with 2 crossings, left Hotel/Cafe, right Miến Lươn/Gahi/2-gate ĐH Khoa học/40 Đống Đa parking", async () => {
  const areaCfg = appConfig.areas.items.find(
    (d) => d.id === "nguyen-chi-dieu",
  );
  const region = await loadGeography("nguyen-chi-dieu");
  withMockDocument(() => {
    const scene = new THREE.Scene();
    const world = new GeographicWorld(scene);
    world.region = region;
    world.quality = { shadows: false, grassSamples: 200 };
    world.build();

    const corridor = world.dongDaCorridor;
    assert.ok(corridor, "DongDaCorridor instantiated for nguyen-chi-dieu");

    // 1. Ngã 4 Đống Đa – Lý Thường Kiệt 4 corner traffic signal poles & signal phase cycling
    assert.ok(
      corridor.group.getObjectByName("nga4-dong-da-ly-thuong-kiet"),
      "Ngã 4 Đống Đa – Lý Thường Kiệt group built",
    );
    for (const sigId of [
      "dd-ltk-sig-festival",
      "dd-ltk-sig-mienluon",
      "dd-ltk-sig-sw",
      "dd-ltk-sig-nw",
    ]) {
      assert.ok(
        corridor.group.getObjectByName(sigId),
        `traffic signal ${sigId} present`,
      );
    }
    assert.equal(corridor.signalControllers.length, 4);
    world.update(1.0, areaCfg.spawn);
    const sig0Green = corridor.signalControllers[0].heads[0][2].color.getHex();
    world.update(7.0, areaCfg.spawn);
    const sig0Red = corridor.signalControllers[0].heads[0][0].color.getHex();
    assert.notEqual(sig0Green, 0x10361e, "phase 0 green lit at t=1s");
    assert.notEqual(sig0Red, 0x3b1210, "phase 0 red lit at t=7s");

    // 2. Narrow median + pedestrian-only gate crossing + left & right street frontages + landmarks
    assert.ok(
      DONG_DA_MEDIAN_MAX_RIGHT - DONG_DA_MEDIAN_MIN_RIGHT <= 1.7,
      "center median narrowed to <= 1.7m",
    );
    for (const objName of [
      "dong-da-wide-median",
      "dong-da-pedestrian-crossing-ncd",
      "dong-da-sidewalk-trees",
      "festival-hue-hotel",
      "festival-laporte-cafe",
      "quan-mien-luon-dong-da",
      "gahi-cafe-36-dong-da",
      "dhkh-hue-rear-campus",
      "dhkh-rear-gate-1",
      "dhkh-rear-gate-2",
      "dong-da-40-parking-bay",
    ]) {
      assert.ok(corridor.group.getObjectByName(objName), `${objName} built`);
    }
    assert.ok(corridor.treeTrunks.length >= 16, "Đống Đa sidewalks lined with avenue trees");
    assert.equal(
      world.canRide(corridor.treeTrunks[0].x, corridor.treeTrunks[0].z, 0.23),
      false,
      "Đống Đa sidewalk tree trunk blocks riding",
    );
    for (const lmId of [
      "festival-hotel",
      "festival-cafe",
      "mien-luon-dong-da",
      "gahi-cafe",
      "dhkh-hue-rear",
      "dong-da-40-parking",
    ]) {
      assert.ok(world.landmarks.has(lmId), `landmark ${lmId} registered`);
    }

    // 3. Wide median blocks crossing everywhere except intersections & exact 2 legal openings
    for (const blockedFwd of [75, 160, 240, 350]) {
      const p = dongDaToWorld(blockedFwd, -6.5);
      assert.equal(
        world.canRide(p.x, p.z, 0.23),
        false,
        `wide median blocks crossing at fwd=${blockedFwd}`,
      );
    }
    for (const openFwd of [5, 125.5, 196.5, 294]) {
      const p = dongDaToWorld(openFwd, -6.5);
      assert.equal(
        world.canRide(p.x, p.z, 0.23),
        true,
        `median opening / intersection allows crossing at fwd=${openFwd}`,
      );
    }

    // 4. Both ĐH Khoa học rear gates allow entry while perimeter wall & 40 Đống Đa parked cars block riding
    for (const gateFwd of [126.0, 197.0]) {
      const threshold = dongDaToWorld(gateFwd, 11.4);
      const insideYard = dongDaToWorld(gateFwd, 16.0);
      assert.equal(
        world.canRide(threshold.x, threshold.z, 0.26),
        true,
        `ĐH Khoa học rear gate at fwd=${gateFwd} threshold passable`,
      );
      assert.equal(
        world.canRide(insideYard.x, insideYard.z, 0.26),
        true,
        `ĐH Khoa học rear gate at fwd=${gateFwd} courtyard passable`,
      );
    }
    const wallPoint = dongDaToWorld(100.0, 11.4);
    assert.equal(
      world.canRide(wallPoint.x, wallPoint.z, 0.23),
      false,
      "ĐH Khoa học perimeter wall blocks riding outside gates",
    );
    const parkedCar = dongDaToWorld(227.5, 10.8);
    assert.equal(
      world.canRide(parkedCar.x, parkedCar.z, 0.27),
      false,
      "parked car at 40 Đống Đa blocks riding",
    );

    // 5. All 10 online spawn slots stay passable
    for (const [i, slot] of areaCfg.spawnSlots.entries()) {
      assert.equal(
        world.canRide(slot.x, slot.z, 0.32),
        true,
        `spawnSlot[${i}] remains passable`,
      );
    }
  });
});


