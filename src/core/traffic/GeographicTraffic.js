import * as THREE from "three";
import { TrafficSystem } from "./TrafficSystem.js";
import { getMainRoads, getRoads } from "../shared/geography/activeGeography.js";
import { wrapAngle } from "../vehicle/BicycleMotion.js";
import { animateWalker, makePerson, makeSocietyPerson } from "../world/People.js";
import { roadWidth } from "../world/roadProfile.js";
import {
  TRUONG_TIEN_ID,
  TRUONG_TIEN_SIDEWALK_IDS,
  TRUONG_TIEN_WALK_LIFT,
  truongTienElevation,
} from "../world/roadSurface.js";
import { TRUONG_TIEN_NO_CROSS_IDS } from "../world/PedestrianLife.js";
import { box, mat } from "../shared/architecture/shared.js";
import { sweptContact } from "./collision.js";
import { policeScooter } from "./PoliceScooter.js";
import { PatrolWarnings } from "./PatrolWarnings.js";
import patrolConfig from "../../data/world/police-patrols.json" with { type: "json" };

import { car, scooter } from "./TrafficSystem.js";
function truck() {
  const g = new THREE.Group();
  g.add(
    box([2.2, 2.5, 3.8], "#d4d6c8", [0, 1.9, -0.8]),
    box([2.1, 1.8, 1.7], "#4c8491", [0, 1.45, 1.8]),
    box([1.85, 0.65, 0.05], "#324d58", [0, 1.95, 2.67]),
    box([2.2, 0.22, 0.22], "#b5bcb5", [0, 0.65, 2.72]),
  );
  for (const x of [-1.1, 1.1])
    for (const z of [-2, 1.8]) {
      const wheel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.48, 0.48, 0.22, 16),
        mat("#252b2b"),
      );
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, 0.49, z);
      g.add(wheel);
    }
  return g;
}

function bicycle({ color = "#2f6b9a", riderRole = "girl", riderShirt = "#72b4e6", hat = "cap" } = {}) {
  const g = new THREE.Group();
  g.name = "traffic-bicycle";
  const frameMat = mat(color, 0.42, 0.55);
  const darkMat = mat("#23292e", 0.72, 0.25);
  const chromeMat = mat("#c8cfd4", 0.25, 0.85);

  for (const z of [-0.52, 0.54]) {
    const tire = new THREE.Mesh(
      new THREE.TorusGeometry(0.31, 0.032, 8, 18),
      darkMat,
    );
    tire.rotation.y = Math.PI / 2;
    tire.position.set(0, 0.34, z);
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 0.06, 10),
      chromeMat,
    );
    rim.rotation.z = Math.PI / 2;
    rim.position.set(0, 0.34, z);
    g.add(tire, rim);
  }

  g.add(
    box([0.045, 0.48, 0.045], frameMat, [0, 0.61, -0.1]),
    box([0.045, 0.045, 0.62], frameMat, [0, 0.74, 0.14]),
    box([0.045, 0.52, 0.045], chromeMat, [0, 0.68, 0.44]),
    box([0.52, 0.035, 0.04], chromeMat, [0, 0.94, 0.41]),
    box([0.15, 0.06, 0.24], darkMat, [0, 0.88, -0.14]),
    box([0.24, 0.18, 0.2], "#9a7445", [0, 0.76, 0.58]),
  );

  const rider = makePerson({
    role: riderRole,
    shirt: riderShirt,
    pants: "#1d3254",
    hairStyle: riderRole === "woman" || riderRole === "girl" ? "ponytail" : "short",
    hat,
    seated: true,
  });
  rider.position.set(0, 0.32, -0.08);
  rider.scale.multiplyScalar(0.84);
  for (const arm of rider.userData.limbs.arms) {
    arm.rotation.x = -0.82;
  }
  g.add(rider);
  return g;
}

const PHU_XUAN_RAMP_SOUTH = 39420686;
const PHU_XUAN_SPAN = 39419121;
const PHU_XUAN_RAMP_NORTH = 39453301;

export function stitchBridgeRoutes(roads, world) {
  const heightAt = (road, index) =>
    world?.roadHeight ? world.roadHeight(road, index) : 0.32;
  const south = roads.find((r) => r.id === PHU_XUAN_RAMP_SOUTH);
  const span = roads.find((r) => r.id === PHU_XUAN_SPAN);
  const north = roads.find((r) => r.id === PHU_XUAN_RAMP_NORTH);
  const phuXuanIds = new Set([
    PHU_XUAN_RAMP_SOUTH,
    PHU_XUAN_SPAN,
    PHU_XUAN_RAMP_NORTH,
  ]);
  const stitched = [];
  for (const road of roads) {
    if (phuXuanIds.has(road.id)) continue;
    if (road.id === TRUONG_TIEN_ID && road.points.length >= 2) {
      const a = road.points[0];
      const b = road.points[road.points.length - 1];
      const mid = road.points.length > 2 ? road.points[1] : null;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len;
      const nz = dx / len;
      const midLat = mid ? (mid.x - a.x) * nx + (mid.z - a.z) * nz : 0;
      const steps = 24;
      const points = [];
      const heights = [];
      for (let k = 0; k <= steps; k++) {
        const t = k / steps;
        const latShift = 4 * t * (1 - t) * midLat;
        points.push({
          x: a.x + dx * t + nx * latShift,
          z: a.z + dz * t + nz * latShift,
        });
        heights.push(truongTienElevation(t));
      }
      stitched.push({
        ...road,
        isBridgeRoute: true,
        points,
        heights,
      });
    } else if (road.tags.bridge === "yes") {
      stitched.push({
        ...road,
        isBridgeRoute: true,
        heights: road.points.map((_, i) => heightAt(road, i)),
      });
    } else {
      stitched.push(road);
    }
  }
  if (south && span) {
    const southPts = south.points.slice().reverse();
    const southH = south.points.map((_, i) => heightAt(south, i)).reverse();
    const spanPts = span.points.slice(1);
    const spanH = span.points.slice(1).map((_, i) => heightAt(span, i + 1));
    const northPts = north ? north.points.slice(1) : [];
    const northH = north
      ? north.points.slice(1).map((_, i) => heightAt(north, i + 1))
      : [];
    stitched.unshift({
      ...span,
      id: "phu-xuan-corridor",
      tags: {
        ...span.tags,
        name: "Cầu Phú Xuân",
        bridge: "yes",
        lanes: "4",
      },
      isBridgeRoute: true,
      points: [...southPts, ...spanPts, ...northPts],
      heights: [...southH, ...spanH, ...northH],
    });
  } else {
    for (const road of roads) {
      if (!phuXuanIds.has(road.id)) continue;
      stitched.push({
        ...road,
        isBridgeRoute: true,
        heights: road.points.map((_, i) => heightAt(road, i)),
      });
    }
  }
  return stitched;
}

export class GeographicTraffic extends TrafficSystem {
  constructor(scene, world) {
    super(scene, world);
    const scooterSpecs = [
      { color: "#65878a", variant: "tay-ga", riderRole: "woman", riderShirt: "#e6a3b5", hasPassenger: false },
      { color: "#a64d42", variant: "xe-so", riderRole: "man", riderShirt: "#466885", hasPassenger: true, passengerRole: "woman" },
      { color: "#d5ccb8", variant: "tay-ga", riderRole: "woman", riderShirt: "#7aa899", hasPassenger: true, passengerRole: "girl" },
      { color: "#3d556b", variant: "shipper", riderRole: "man", riderShirt: "#2c8a56", boxColor: "#228b54" },
      { color: "#c26c48", variant: "xe-so", riderRole: "man", riderShirt: "#e4dec9", hasPassenger: false },
      { color: "#5e8378", variant: "tay-ga", riderRole: "woman", riderShirt: "#f0c869", hasPassenger: true, passengerRole: "boy" },
    ];
    for (let i = 0; i < 15; i++) {
      this.add(
        "car",
        car({ index: i + 10 }),
        { x: 0, z: 0 },
        0,
        4.5 + (i % 3),
        "x",
        1,
      );
    }
    for (let i = 0; i < 12; i++) {
      this.add(
        "scooter",
        scooter(scooterSpecs[i % scooterSpecs.length]),
        { x: 0, z: 0 },
        0,
        5.5 + (i % 2),
        "x",
        1,
      );
    }
    for (let i = 0; i < 5; i++) {
      this.add("truck", truck(), { x: 0, z: 0 }, 0, 5.2 + (i % 2) * 0.2, "x", 1);
      this.actors.at(-1).radius = 2.1;
    }
    const bicycleSpecs = [
      { color: "#2d6ea3", riderRole: "girl", riderShirt: "#74b7e8", hat: "none" },
      { color: "#b5483d", riderRole: "boy", riderShirt: "#74b7e8", hat: "cap" },
      { color: "#3d8259", riderRole: "woman", riderShirt: "#f0d479", hat: "non-la" },
      { color: "#c28836", riderRole: "girl", riderShirt: "#74b7e8", hat: "none" },
      { color: "#4e6478", riderRole: "man", riderShirt: "#e6e2d3", hat: "cap" },
    ];
    for (let i = 0; i < 10; i++) {
      this.add(
        "bicycle",
        bicycle(bicycleSpecs[i % bicycleSpecs.length]),
        { x: 0, z: 0 },
        0,
        3.5 + (i % 3) * 0.15,
        "x",
        1,
      );
      this.actors.at(-1).radius = 0.5;
    }
    for (let i = 0; i < 38; i++)
      this.add(
        "pedestrian",
        makeSocietyPerson(i),
        { x: 0, z: 0 },
        0,
        0.65 + (i % 4) * 0.14,
        "x",
        1,
      );
    const roads = getRoads(),
      mainRoads = getMainRoads(),
      bounds = this.world?.bounds,
      inBounds = (r) =>
        !bounds ||
        r.points.some(
          (p) =>
            p.x >= bounds.minX &&
            p.x <= bounds.maxX &&
            p.z >= bounds.minZ &&
            p.z <= bounds.maxZ,
        ),
      preferredMain = mainRoads.some((r) => r.tags.name === "Lê Lợi")
        ? "Lê Lợi"
        : "Đống Đa",
      rawVehicleRoadsAll = mainRoads.filter(
        (r) => r.points.length > 2 || r.tags?.junction === "roundabout",
      ),
      scopedVehicleRoads = rawVehicleRoadsAll.filter(inBounds),
      rawVehicleRoads = (
        scopedVehicleRoads.length ? scopedVehicleRoads : rawVehicleRoadsAll
      ).sort(
        (a, b) =>
          (b.tags.name === preferredMain) - (a.tags.name === preferredMain),
      ),
      vehicleRoads = stitchBridgeRoutes(rawVehicleRoads, this.world),
      footpaths = roads.filter(
        (r) =>
          r.tags.highway === "footway" &&
          !TRUONG_TIEN_SIDEWALK_IDS.has(r.id) &&
          !TRUONG_TIEN_NO_CROSS_IDS.has(r.id) &&
          r.id !== 1167513741 &&
          r.points.length > 3 &&
          inBounds(r),
      ),
      pedestrianVehicleRoads = vehicleRoads.filter(
        (r) =>
          r.id !== TRUONG_TIEN_ID &&
          !TRUONG_TIEN_NO_CROSS_IDS.has(r.id),
      );
    this.patrolWarnings = new PatrolWarnings(patrolConfig);
    if (patrolConfig.enabled && vehicleRoads.length) {
      const named = new Map();
      const length = (r) =>
        r.points
          .slice(1)
          .reduce(
            (sum, p, i) =>
              sum + Math.hypot(p.x - r.points[i].x, p.z - r.points[i].z),
            0,
          );
      for (const road of vehicleRoads)
        if (
          !named.has(road.tags.name) ||
          length(road) > length(named.get(road.tags.name))
        )
          named.set(road.tags.name, road);
      const patrolRoads = [...named.values()]
        .filter((r) => length(r) > 40)
        .sort((a, b) => length(b) - length(a))
        .slice(0, patrolConfig.maxPatrolsPerArea);
      patrolRoads.forEach((road, index) => {
        this.add(
          "scooter",
          policeScooter(),
          { x: 0, z: 0 },
          0,
          patrolConfig.speed,
          "x",
          1,
        );
        Object.assign(this.actors.at(-1), {
          isPolice: true,
          patrolRoad: road,
          patrolIndex: index,
          radius: 0.8,
        });
      });
    }
    const bridgeRoads = vehicleRoads.filter((r) => r.isBridgeRoute);
    const preferredRoads = vehicleRoads.filter((r) => r.tags.name === preferredMain);
    const dongDaRoads = vehicleRoads.filter(
      (r) => r.tags?.name === "Đống Đa" && r.tags?.oneway === "yes",
    );
    const dongDaCount = dongDaRoads.length;
    let preferredAssignIdx = 0;
    let fallbackAssignIdx = 0;
    let dongDaCarIdx = 0;
    let dongDaScooterIdx = 0;
    let dongDaPoliceIdx = 0;
    let dongDaBikeAssignIdx = 0;
    let bicycleAssignIdx = 0;

    const trackByRoad = new Map();
    this.actors.forEach((actor, index) => {
      const pedVehiclePool = pedestrianVehicleRoads.length
          ? pedestrianVehicleRoads
          : vehicleRoads,
        pavement =
          actor.type === "pedestrian" &&
          (index % 2 === 0 || !footpaths.length),
        candidates =
          actor.type === "pedestrian" && !pavement
            ? footpaths
            : actor.type === "pedestrian"
              ? pedVehiclePool
              : vehicleRoads;
      let road;
      if (actor.patrolRoad) {
        road = actor.patrolRoad;
      } else if (
        actor.type === "bicycle" &&
        dongDaCount > 0 &&
        bicycleAssignIdx % 5 !== 4
      ) {
        road = dongDaRoads[dongDaBikeAssignIdx % dongDaCount];
        dongDaBikeAssignIdx++;
      } else if (
        actor.type !== "pedestrian" &&
        bridgeRoads.length &&
        index % 4 === 1
      ) {
        road = bridgeRoads[Math.floor(index / 4) % bridgeRoads.length];
      } else if (actor.type !== "pedestrian" && preferredRoads.length && index % 2 === 0) {
        road = preferredRoads[preferredAssignIdx % preferredRoads.length];
        preferredAssignIdx++;
      } else {
        road = candidates[fallbackAssignIdx % candidates.length];
        fallbackAssignIdx++;
      }
      const points = road.points;
      if (actor.type === "bicycle") bicycleAssignIdx++;
      actor.road = road;
      let track = trackByRoad.get(road);
      if (!track) {
        const count = points.length;
        const segCount = Math.max(0, count - 1);
        const xs = new Float64Array(count);
        const ys = new Float64Array(count);
        const zs = new Float64Array(count);
        const cumArcs = new Float64Array(count);
        const txs = new Float32Array(segCount);
        const tzs = new Float32Array(segCount);
        let acc = 0;
        for (let i = 0; i < count; i++) {
          xs[i] = points[i].x;
          ys[i] = road.heights
            ? road.heights[i]
            : this.world.roadHeight(road, i);
          zs[i] = points[i].z;
          if (i > 0) {
            const dx = xs[i] - xs[i - 1];
            const dy = ys[i] - ys[i - 1];
            const dz = zs[i] - zs[i - 1];
            const segLen3 = Math.hypot(dx, dy, dz);
            acc += segLen3;
            cumArcs[i] = acc;
            const hLen = Math.hypot(dx, dz) || 1;
            txs[i - 1] = dx / hLen;
            tzs[i - 1] = dz / hLen;
          }
        }
        track = { xs, ys, zs, cumArcs, txs, tzs, segCount, totalLength: acc || 1 };
        trackByRoad.set(road, track);
      }
      actor.track = track;
      actor.trackLength = track.totalLength;
      actor.direction = road.tags.oneway === "yes" ? 1 : index % 2 ? 1 : -1;

      const isDongDaOneway =
        road.tags?.name === "Đống Đa" && road.tags?.oneway === "yes";

      if (actor.type === "pedestrian") {
        actor.lane = pavement
          ? road.id === TRUONG_TIEN_ID
            ? 8.55
            : isDongDaOneway
              ? roadWidth(road) / 2 + 1.45
              : roadWidth(road) / 2 + 1.1
          : 0;
      } else if (isDongDaOneway) {
        // Đống Đa 3-lane rules (from median outward to sidewalk):
        // Lane 1 (-3.35): cars & trucks only
        // Lane 2 ( 0.00): cars & motorbikes
        // Lane 3 (+3.35): motorbikes & bicycles
        let laneIndex = 2;
        if (actor.type === "truck") {
          laneIndex = 1;
        } else if (actor.type === "car") {
          laneIndex = dongDaCarIdx % 2 === 0 ? 1 : 2;
          dongDaCarIdx++;
        } else if (actor.isPolice) {
          laneIndex = dongDaPoliceIdx % 2 === 0 ? 2 : 3;
          dongDaPoliceIdx++;
        } else if (actor.type === "scooter") {
          laneIndex = dongDaScooterIdx % 2 === 0 ? 2 : 3;
          dongDaScooterIdx++;
        } else if (actor.type === "bicycle") {
          laneIndex = 3;
        }
        actor.laneIndex = laneIndex;
        actor.lane = laneIndex === 1 ? -3.35 : laneIndex === 2 ? 0 : 3.35;
        if (!actor.isPolice) {
          actor.baseSpeed =
            laneIndex === 1
              ? 5.4 + (index % 2) * 0.25
              : laneIndex === 2
                ? 5.9 + (index % 2) * 0.2
                : actor.type === "bicycle"
                  ? 3.6
                  : 4.5;
        }
      } else if (road.isBridgeRoute) {
        actor.lane =
          roadWidth(road) *
          (actor.type === "scooter" ||
          actor.type === "bicycle" ||
          (actor.type === "car" && index % 2 === 1)
            ? 0.355
            : 0.135);
      } else {
        actor.lane =
          actor.type === "bicycle"
            ? roadWidth(road) * 0.38
            : roadWidth(road) * 0.25;
      }
    });

    // Distribute actors evenly within each (road, laneIndex, direction, category) bucket so vehicles don't spawn bunched
    const buckets = new Map();
    for (const actor of this.actors) {
      if (actor.isPolice) continue;
      const key = `${actor.road.id}|${actor.laneIndex || 0}|${actor.direction}|${actor.type === "pedestrian" ? "ped" : "veh"}`;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(actor);
    }
    for (const list of buckets.values()) {
      const count = list.length;
      list.forEach((actor, idx) => {
        actor.progress = (idx + 0.25) / count;
      });
    }
    for (const actor of this.actors) {
      if (actor.isPolice) {
        actor.progress = 0.07 + actor.patrolIndex * 0.5;
      }
      this.place(actor);
    }
  }
  place(actor, { skipGround = false } = {}) {
    const tr = actor.track;
    let px = 0,
      py = 0,
      pz = 0,
      tx = 0,
      tz = 1;
    if (tr && tr.cumArcs) {
      const segCount = tr.segCount;
      if (segCount > 0) {
        const targetS = Math.max(0, Math.min(1, actor.progress)) * tr.totalLength;
        let lo = 0;
        let hi = segCount;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (tr.cumArcs[mid] < targetS) lo = mid + 1;
          else hi = mid;
        }
        const segIdx = Math.max(0, Math.min(segCount - 1, lo - 1));
        const s0 = tr.cumArcs[segIdx];
        const s1 = tr.cumArcs[segIdx + 1];
        const span = s1 - s0;
        const frac = span > 1e-6 ? Math.max(0, Math.min(1, (targetS - s0) / span)) : 0;
        px = tr.xs[segIdx] + (tr.xs[segIdx + 1] - tr.xs[segIdx]) * frac;
        py = tr.ys[segIdx] + (tr.ys[segIdx + 1] - tr.ys[segIdx]) * frac;
        pz = tr.zs[segIdx] + (tr.zs[segIdx + 1] - tr.zs[segIdx]) * frac;
        tx = tr.txs[segIdx];
        tz = tr.tzs[segIdx];
      } else if (tr.xs.length > 0) {
        px = tr.xs[0];
        py = tr.ys[0];
        pz = tr.zs[0];
      }
    } else if (tr?.getPointAt) {
      const p = tr.getPointAt(actor.progress),
        t = tr.getTangentAt(actor.progress),
        hLen = Math.hypot(t.x, t.z) || 1;
      px = p.x;
      py = p.y;
      pz = p.z;
      tx = t.x / hLen;
      tz = t.z / hLen;
    }
    const x = px - tz * actor.lane * actor.direction;
    const z = pz + tx * actor.lane * actor.direction;
    let baseY;
    if (actor.road?.isBridgeRoute || py > 0.45) {
      baseY = py;
    } else if (skipGround && actor._lastBaseY !== undefined) {
      baseY = actor._lastBaseY;
    } else if (
      actor._lastBaseY !== undefined &&
      actor._lastGroundX !== undefined &&
      (x - actor._lastGroundX) ** 2 + (z - actor._lastGroundZ) ** 2 < 0.36
    ) {
      baseY = actor._lastBaseY;
    } else {
      baseY = this.world.groundAt(x, z, py);
      actor._lastBaseY = baseY;
      actor._lastGroundX = x;
      actor._lastGroundZ = z;
    }
    const y =
      baseY +
      (actor.type === "pedestrian" && actor.road?.id === TRUONG_TIEN_ID
        ? TRUONG_TIEN_WALK_LIFT
        : actor.type === "pedestrian" &&
            actor.road?.tags?.name === "Cầu Phú Xuân" &&
            py > 4
          ? 0.16
          : 0);
    actor.mesh.position.set(x, y, z);
    actor.heading = Math.atan2(tx * actor.direction, tz * actor.direction);
    actor.mesh.rotation.y = actor.heading;
    if (!actor.previous) actor.previous = { x, z };
    else {
      actor.previous.x = x;
      actor.previous.z = z;
    }
  }
  step(dt, bike) {
    if (!this.enabled) return;
    this.time += dt;
    this._stepTick = (this._stepTick || 0) + 1;
    const farDistSq = 180 * 180;
    const bx = bike.position.x,
      bz = bike.position.z,
      bHeading = bike.motion.heading,
      bSpeed = bike.motion.speed;

    for (let i = 0; i < this.actors.length; i++) {
      const actor = this.actors[i];
      const oldX = actor.mesh.position.x,
        oldZ = actor.mesh.position.z;
      const dx = bx - oldX,
        dz = bz - oldZ,
        distSq = dx * dx + dz * dz;
      const isFar = actor.mesh.visible === false || distSq > farDistSq;

      let stepDt = dt;
      if (isFar) {
        actor._farDt = (actor._farDt || 0) + dt;
        if ((this._stepTick + i) % 5 !== 0) continue;
        stepDt = actor._farDt;
        actor._farDt = 0;
      } else if (actor._farDt) {
        stepDt += actor._farDt;
        actor._farDt = 0;
      }

      let speed = actor.baseSpeed;
      if (actor.pause > 0) {
        actor.pause -= stepDt;
        speed = 0;
      }
      const aSin = Math.sin(actor.heading),
        aCos = Math.cos(actor.heading);
      const forward = dx * aSin + dz * aCos,
        lateral = Math.abs(dx * aCos - dz * aSin);
      if (
        actor.type !== "pedestrian" &&
        forward > 0 &&
        forward < 9 &&
        lateral < 1.8 &&
        Math.cos(bHeading - actor.heading) > 0.5
      ) {
        speed = forward < 4 ? 0 : Math.min(speed, Math.max(0, bSpeed));
      }
      if (actor.type !== "pedestrian") {
        const desiredGap =
          actor.type === "truck" ? 18 : actor.type === "car" ? 15.5 : 11.5;
        const desiredGapSq = desiredGap * desiredGap + 4;
        const minGap =
          actor.type === "truck" ? 8.5 : actor.type === "car" ? 7.2 : 5.0;
        for (let j = 0; j < this.actors.length; j++) {
          const other = this.actors[j];
          if (other === actor || other.type === "pedestrian") continue;
          if (
            actor.laneIndex &&
            other.laneIndex &&
            actor.road === other.road &&
            actor.laneIndex !== other.laneIndex
          ) {
            continue;
          }
          const odx = other.mesh.position.x - oldX,
            odz = other.mesh.position.z - oldZ;
          if (odx * odx + odz * odz > desiredGapSq) continue;
          if (
            other.track !== actor.track &&
            Math.cos(other.heading - actor.heading) < 0.78
          )
            continue;
          const gap = odx * aSin + odz * aCos,
            lane = Math.abs(odx * aCos - odz * aSin);
          if (gap > 0 && gap < desiredGap && lane < 1.3) {
            const headwayRatio = Math.max(
              0,
              (gap - minGap) / Math.max(1, desiredGap - minGap),
            );
            const targetSpeed =
              gap <= minGap
                ? other.speed > 0.25 && gap > minGap * 0.55
                  ? other.speed * 0.84
                  : 0
                : other.speed * (0.8 + 0.2 * headwayRatio) +
                  (gap - minGap) * 0.35;
            speed = Math.min(speed, Math.max(0, targetSpeed));
          }
        }
      }
      actor.speed = speed;
      const next =
          actor.progress +
          (speed * actor.direction * stepDt) / actor.trackLength,
        wrapped = next < 0 || next > 1;
      actor.progress = (next + 1) % 1;
      this.place(actor, { skipGround: isFar });
      if (!wrapped) {
        actor.previous.x = oldX;
        actor.previous.z = oldZ;
      }
      if (
        actor.type === "pedestrian" &&
        !isFar &&
        actor.mesh.visible !== false &&
        (distSq <= 1764 || ((this._stepTick + i) & 1) === 0)
      ) {
        animateWalker(actor.mesh, this.time * 4 + actor.progress * 10);
      }
    }
  }
  contact(oldPosition, bike) {
    const original = super.contact(oldPosition, bike);
    if (original || !this.enabled) return original;
    const bx = bike.position.x;
    const by = bike.position.y;
    const bz = bike.position.z;
    const people = this.world.pedestrianLife?.people;
    if (people?.length) {
      for (let i = 0; i < people.length; i++) {
        const person = people[i];
        const mp = person.mesh.position;
        if (Math.abs(mp.x - bx) > 4 || Math.abs(mp.z - bz) > 4) continue;
        if (Math.abs(mp.y - by) > 1) continue;
        if (sweptContact(oldPosition, bike.position, mp, mp, 0.75)) {
          return person;
        }
      }
    }
    const campusPeople =
      this.world.campusStudents?.() ||
      (this._campusPeopleFallback ??= [
        this.world.nguyenChiDieuCampus,
        this.world.caoThangCampus,
        this.world.quocHocCampus,
        this.world.haiBaTrungCampus,
        this.world.quangTrungCampus,
      ].flatMap((c) => c?.students?.students || []));
    for (let i = 0; i < campusPeople.length; i++) {
      const student = campusPeople[i];
      const mesh = student.mesh || student.rig?.actor;
      if (!mesh || mesh.visible === false) continue;
      const mp = mesh.position;
      if (Math.abs(mp.x - bx) > 4 || Math.abs(mp.z - bz) > 4) continue;
      if (Math.abs(mp.y - by) > 1.2) continue;
      if (
        sweptContact(
          oldPosition,
          bike.position,
          student.previous || mp,
          mp,
          (student.radius || 0.35) + 0.4,
        )
      ) {
        return student;
      }
    }
    return null;
  }
  patrolWarning(bike) {
    return this.enabled
      ? this.patrolWarnings.update(this.time, bike, this.actors)
      : null;
  }
  clearSpawn(position) {
    for (const actor of this.actors) {
      if (actor.mesh.position.distanceTo(position) > 8) continue;
      actor.progress = (actor.progress + 0.04) % 1;
      this.place(actor);
    }
  }
}
