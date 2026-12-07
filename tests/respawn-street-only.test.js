import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { buildAreasMap } from "../server/areas.js";
import { Room } from "../server/Room.js";
import { nearestPoint, polyHits } from "../src/core/shared/geography/geometry.js";
import { isFootway, roadWidth } from "../src/core/world/roadProfile.js";
import {
  isStreetRespawnPointSafe,
  isStreetRespawnRoad,
  resolveStreetRespawnPoint,
} from "../src/core/world/streetPlacement.js";
import { CombatStatsController } from "../src/core/world/CombatStatsController.js";

function loadAllEnabledAreas() {
  const root = process.cwd();
  const catalog = JSON.parse(
    fs.readFileSync(path.join(root, "src/data/app-config.json"), "utf8"),
  );
  const osmById = new Map();
  for (const area of catalog.areas.items) {
    if (area.enabled === false || area.disabled === true) continue;
    const osmPath = path.join(root, `src/modules/areas/${area.id}/model/osm.json`);
    if (fs.existsSync(osmPath)) {
      osmById.set(area.id, JSON.parse(fs.readFileSync(osmPath, "utf8")));
    }
  }
  return buildAreasMap(catalog, osmById);
}

test("Room.respawnPlayerSafely moves KO players out of lakes, fountains, rivers, and landmarks onto streets across all regions", () => {
  const areas = loadAllEnabledAreas();
  const room = new Room(areas, { now: () => 50_000 });

  for (const [regionId, area] of areas.entries()) {
    const sampler = room.createRoadSampler(regionId);
    const hazardPoints = [
      area.spawn,
      ...(area.landmarks || []),
      { x: 690, z: -690 }, // Fountain Park basin in quoc-hoc
      { x: 635, z: -565 }, // Firefly Park riverside
      { x: 805, z: -795 }, // Phu Xuan park walk
      { x: 1012.97, z: -1029.19 }, // Cau Go Lim wooden walk
      ...(area.riverRings || []).map((ring) => ring[Math.floor(ring.length / 2)]).filter(Boolean),
    ].filter((pt) => pt && Number.isFinite(pt.x) && Number.isFinite(pt.z));

    for (const pt of hazardPoints) {
      const player = {
        id: `p-${regionId}`,
        region: regionId,
        x: pt.x,
        y: 0.02,
        z: pt.z,
        heading: 0,
        avatar: "boy",
        hp: 0,
        maxHp: 500,
        koUntil: 55_000,
        koKind: "pve",
        send: () => {},
      };
      const out = room.respawnPlayerSafely(player, 55_000);
      assert.ok(out, `${regionId}: expected respawn output`);

      // Never inside riverRings (with 5m riverbank buffer)
      assert.equal(
        area.riverRings.some((ring) => polyHits({ x: out.x, z: out.z }, ring, 5.0)),
        false,
        `${regionId}: respawn (${out.x}, ${out.z}) from (${pt.x}, ${pt.z}) landed near river`,
      );

      // Never inside Fountain Park central basin or west/east pools
      if (regionId === "quoc-hoc") {
        assert.ok(
          Math.hypot(out.x - 690, out.z - -690) > 25,
          `quoc-hoc: respawn (${out.x}, ${out.z}) stayed too close to Fountain Park basin`,
        );
      }

      // Must sit strictly on an eligible drivable street road at land height
      let best = { distance: Infinity, road: null };
      for (const road of area.roads) {
        if (!isStreetRespawnRoad(road)) continue;
        const hit = nearestPoint({ x: out.x, z: out.z }, road.points);
        if (hit.distance < best.distance) best = { ...hit, road };
      }
      assert.ok(best.road, `${regionId}: expected eligible street road near respawn`);
      assert.equal(isFootway(best.road), false, `${regionId}: respawn must not be on footway`);
      const maxOffset = Math.max(0.35, roadWidth(best.road) / 2 - 0.85);
      assert.ok(
        best.distance <= maxOffset,
        `${regionId}: respawn (${out.x}, ${out.z}) dist ${best.distance.toFixed(2)} > ${maxOffset.toFixed(2)}`,
      );
      const gy = sampler.groundAt(out.x, out.z);
      assert.ok(gy >= 0.1 && gy <= 1.25, `${regionId}: expected street groundY (${gy}) in [0.1, 1.25]`);
    }
  }
});

test("CombatStatsController.respawnLocally ignores park/lake landmarks and snaps Solo player onto a safe street", () => {
  const areas = loadAllEnabledAreas();
  const quocHoc = areas.get("quoc-hoc");
  let posed = null;
  let now = 20_000;

  const mockWorld = {
    region: quocHoc.region,
    roads: quocHoc.roads,
    riverRings: quocHoc.riverRings,
    // Deliberately include lake/fountain/riverfront landmarks that used to trap respawnLocally
    landmarks: new Map([
      ["fountain-park", { position: { x: 690, z: -690 } }],
      ["firefly-park", { position: { x: 635, z: -565 } }],
      ["wooden-walk", { position: { x: 1012.97, z: -1029.19 } }],
    ]),
    groundAt: () => 0.25,
    canRide: (x, z) => {
      // Simulate FountainPark basin & river being unrideable or tricky
      if (quocHoc.riverRings.some((ring) => polyHits({ x, z }, ring, 1.0))) return false;
      if (Math.hypot(x - 690, z - -690) < 20) return false;
      return true;
    },
  };

  const mockGame = {
    online: null,
    world: mockWorld,
    district: {
      id: "quoc-hoc",
      region: quocHoc.region,
      spawn: quocHoc.spawn,
      spawnSlots: quocHoc.spawnSlots,
    },
    bike: {
      avatarId: "thay-do",
      position: { x: 690, z: -690 }, // KO right inside Fountain Park lake
      motion: { speed: 0, heading: 0, resetJump() {} },
    },
    combat: { state: { cancel() {} }, bufferedAttackUntil: 0 },
    setPose(x, z, heading, y) {
      posed = { x, z, heading, y };
      return true;
    },
  };

  const ctrl = new CombatStatsController(mockGame, { now: () => now });
  ctrl.syncProfile({ level: 2, selectedAvatar: "thay-do" });
  ctrl.applyDamage({ rawDamage: 99999, allowCrit: false });
  assert.equal(ctrl.isKoActive(now), true);

  now += 6000;
  ctrl.update(0.05, 6);
  assert.equal(ctrl.isKoActive(now), false);
  assert.ok(posed, "Expected setPose to be called on solo respawn");
  assert.ok(
    isStreetRespawnPointSafe(posed, {
      roads: quocHoc.roads,
      riverRings: quocHoc.riverRings,
      groundAt: () => 0.25,
    }),
    `Expected solo respawn (${posed.x}, ${posed.z}) to be strictly on a safe land street`,
  );
  assert.ok(
    Math.hypot(posed.x - 690, posed.z - -690) > 25,
    "Solo respawn must escape the Fountain Park basin onto the outer street",
  );
  assert.ok(Number.isFinite(posed.y) && posed.y >= 0.1, "Expected street elevation y passed to setPose");
});

test("resolveStreetRespawnPoint rejects bridges and footways when public streets exist", () => {
  const footway = {
    id: 1,
    tags: { highway: "footway" },
    points: [{ x: 0, z: 0 }, { x: 100, z: 0 }],
  };
  const bridge = {
    id: 2,
    tags: { highway: "secondary", bridge: "yes" },
    points: [{ x: 10, z: 0 }, { x: 10, z: 100 }],
  };
  const street = {
    id: 3,
    tags: { highway: "secondary", name: "Lê Lợi" },
    points: [{ x: 40, z: -40 }, { x: 40, z: 40 }],
  };

  assert.equal(isStreetRespawnRoad(footway), false);
  assert.equal(isStreetRespawnRoad(bridge), false);
  assert.equal(isStreetRespawnRoad(street), true);

  const chosen = resolveStreetRespawnPoint({
    x: 5,
    z: 5,
    roads: [footway, bridge, street],
    groundAt: () => 0.25,
  });
  assert.ok(Math.abs(chosen.x - 40) < 0.01, `Expected street x=40, got ${chosen.x}`);
});
