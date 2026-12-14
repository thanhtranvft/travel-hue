import { polyHits, lineHits } from "../shared/geography/geometry.js";
import { buildQuocHocMonsterSpawns } from "../../modules/areas/quoc-hoc/model/monsterZones.js";
import { regionContains } from "../../modules/areas/AreaModel.js";
import { isFootway, roadWidth } from "../world/roadProfile.js";
import { carriagewayClearance, carriagewayWithin } from "../world/streetPlacement.js";
import { BOSS_ARCHETYPE_KINDS, BOSS_LEVEL_TIERS } from "./monstersCatalog.js";

function polygonCenter(poly) {
  if (!Array.isArray(poly) || poly.length === 0) return null;
  let sx = 0;
  let sz = 0;
  let n = 0;
  for (const pt of poly) {
    if (Number.isFinite(pt?.x) && Number.isFinite(pt?.z)) {
      sx += pt.x;
      sz += pt.z;
      n++;
    }
  }
  return n > 0 ? { x: sx / n, z: sz / n } : null;
}

const SPAWN_GRID_CELL = 64;

function indexSpawnItems(items, getBounds) {
  const grid = new Map();
  if (!Array.isArray(items) || items.length === 0) return grid;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const b = getBounds(item);
    if (!b) continue;
    const gx0 = Math.floor(b.minX / SPAWN_GRID_CELL);
    const gx1 = Math.floor(b.maxX / SPAWN_GRID_CELL);
    const gz0 = Math.floor(b.minZ / SPAWN_GRID_CELL);
    const gz1 = Math.floor(b.maxZ / SPAWN_GRID_CELL);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const key = `${gx},${gz}`;
        let cell = grid.get(key);
        if (!cell) {
          cell = [];
          grid.set(key, cell);
        }
        cell.push(item);
      }
    }
  }
  return grid;
}

function pointsBounds(pts, pad = 0) {
  if (!Array.isArray(pts) || pts.length === 0) return null;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const pt = pts[i];
    if (!pt) continue;
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.z < minZ) minZ = pt.z;
    if (pt.z > maxZ) maxZ = pt.z;
  }
  if (!Number.isFinite(minX)) return null;
  return { minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad };
}

function getAreaSpawnSpatial(area) {
  if (!area) return null;
  const sig = `${area.combatBarriers?.length || 0}:${area.combatBuildings?.length || 0}:${area.roads?.length || 0}:${area.riverRings?.length || 0}`;
  if (area._spawnSpatial && area._spawnSpatial.sig === sig) {
    return area._spawnSpatial;
  }
  const barrierGrid = indexSpawnItems(area.combatBarriers, (r) => pointsBounds(r, 4));
  const buildingGrid = indexSpawnItems(area.combatBuildings, (r) => pointsBounds(r, 4));
  const roadGrid = indexSpawnItems(area.roads, (road) => {
    if (!road?.points?.length || isFootway(road)) return null;
    return pointsBounds(road.points, roadWidth(road) * 0.5 + 5);
  });
  const riverGrid = indexSpawnItems(area.riverRings, (r) => pointsBounds(r, 5));
  area._spawnSpatial = { sig, barrierGrid, buildingGrid, roadGrid, riverGrid };
  return area._spawnSpatial;
}

export function isSafeMonsterPoint(
  area,
  x,
  z,
  {
    isBoss = false,
    roadClearance = isBoss ? 3.2 : 2.1,
    buildingClearance = isBoss ? 2.6 : 1.7,
    barrierClearance = isBoss ? 2.0 : 1.3,
    riverClearance = isBoss ? 3.0 : 2.0,
    spawnClearance = isBoss ? 26 : 16,
    edgeClearance = isBoss ? 8 : 5,
    groundAt = null,
    extraCanPlace = null,
    _skipRoadClearance = false,
    _skipRiverClearance = false,
  } = {},
) {
  if (!area || !Number.isFinite(x) || !Number.isFinite(z)) return false;
  if (spawnClearance > 0) {
    const scSq = spawnClearance * spawnClearance;
    const sp = area.spawn;
    if (sp && Number.isFinite(sp.x) && Number.isFinite(sp.z)) {
      const dx = x - sp.x;
      const dz = z - sp.z;
      if (dx * dx + dz * dz < scSq) return false;
    }
    const slots = area.spawnSlots;
    if (Array.isArray(slots)) {
      for (let i = 0; i < slots.length; i++) {
        const s = slots[i];
        if (!s || !Number.isFinite(s.x) || !Number.isFinite(s.z)) continue;
        const dx = x - s.x;
        const dz = z - s.z;
        if (dx * dx + dz * dz < scSq) return false;
      }
    }
  }
  if (!regionContains(area.region, x, z)) return false;
  if (edgeClearance > 0) {
    if (
      !regionContains(area.region, x + edgeClearance, z) ||
      !regionContains(area.region, x - edgeClearance, z) ||
      !regionContains(area.region, x, z + edgeClearance) ||
      !regionContains(area.region, x, z - edgeClearance)
    ) {
      return false;
    }
  }

  const pt = { x, z };
  const spatial = getAreaSpawnSpatial(area);
  const cellKey = `${Math.floor(x / SPAWN_GRID_CELL)},${Math.floor(z / SPAWN_GRID_CELL)}`;

  const barriers = spatial.barrierGrid.get(cellKey);
  if (barriers) {
    for (let i = 0; i < barriers.length; i++) {
      if (lineHits(pt, barriers[i], barrierClearance)) return false;
    }
  }

  const buildings = spatial.buildingGrid.get(cellKey);
  if (buildings) {
    for (let i = 0; i < buildings.length; i++) {
      if (polyHits(pt, buildings[i], buildingClearance)) return false;
    }
  }

  if (!_skipRoadClearance) {
    const roads = spatial.roadGrid.get(cellKey);
    if (roads && roads.length > 0 && carriagewayWithin(pt, roads, roadClearance)) {
      return false;
    }
  }

  if (!_skipRiverClearance) {
    const riverRings = spatial.riverGrid.get(cellKey);
    if (riverRings) {
      for (let i = 0; i < riverRings.length; i++) {
        if (polyHits(pt, riverRings[i], riverClearance)) return false;
      }
    }
  }

  const y = typeof groundAt === "function" ? groundAt(x, z) : 0.25;
  if (!Number.isFinite(y) || y > 0.95 || y < -0.5) return false;
  if (typeof extraCanPlace === "function" && !extraCanPlace(x, z, y)) {
    return false;
  }
  return true;
}

function collectCandidateSpots(area) {
  const candidates = [];
  const seen = new Set();
  const push = (x, z, priority, zoneTag) => {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    const rx = Math.round(x * 2) / 2;
    const rz = Math.round(z * 2) / 2;
    const key = `${rx}:${rz}`;
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push({
      x: Number(x.toFixed(2)),
      z: Number(z.toFixed(2)),
      priority,
      zoneTag,
    });
  };

  // 1. Parks & lawns
  for (const park of area.combatParks || []) {
    const center = polygonCenter(park);
    if (center) {
      push(center.x, center.z, 100, "park");
      for (const pt of park) {
        push((center.x + pt.x) * 0.5, (center.z + pt.z) * 0.5, 92, "park");
      }
    }
  }

  // 2. Footways, pedestrian plazas, riverside paths
  const roads = Array.isArray(area.roads) ? area.roads : [];
  for (const road of roads) {
    if (!isFootway(road) || !Array.isArray(road.points)) continue;
    for (let i = 0; i < road.points.length; i++) {
      const p = road.points[i];
      push(p.x, p.z, 84, "footway");
    }
  }

  // 3. Open courtyards & park/campus lawns around landmarks
  for (const lm of area.landmarks || []) {
    if (!Number.isFinite(lm?.x) || !Number.isFinite(lm?.z)) continue;
    push(lm.x, lm.z, 78, lm.id || "landmark");
    for (const r of [12, 22, 34, 46, 58, 72]) {
      for (let k = 0; k < 8; k++) {
        const ang = (k * Math.PI) / 4;
        push(
          lm.x + Math.cos(ang) * r,
          lm.z + Math.sin(ang) * r,
          r <= 34 ? 80 : 75,
          lm.id || "landmark",
        );
      }
    }
  }

  // 4. Sidewalk shoulders along wide roads
  for (const road of roads) {
    if (isFootway(road) || !Array.isArray(road.points) || road.points.length < 2) {
      continue;
    }
    const offset = roadWidth(road) / 2 + 2.8;
    for (let i = 0; i < road.points.length - 1; i++) {
      const a = road.points[i];
      const b = road.points[i + 1];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      if (len < 1) continue;
      const nx = -(b.z - a.z) / len;
      const nz = (b.x - a.x) / len;
      const mx = (a.x + b.x) * 0.5;
      const mz = (a.z + b.z) * 0.5;
      push(mx + nx * offset, mz + nz * offset, 64, "sidewalk");
      push(mx - nx * offset, mz - nz * offset, 64, "sidewalk");
    }
  }

  // 5. Dense region-wide grid fill so 50 Bosses & herd clusters always have ample safe grounds
  const bounds = area.region?.bounds;
  if (
    bounds &&
    Number.isFinite(bounds.minX) &&
    Number.isFinite(bounds.maxX) &&
    Number.isFinite(bounds.minZ) &&
    Number.isFinite(bounds.maxZ)
  ) {
    const step = 10;
    for (let x = Math.ceil(bounds.minX / step) * step; x <= bounds.maxX; x += step) {
      for (let z = Math.ceil(bounds.minZ / step) * step; z <= bounds.maxZ; z += step) {
        if (!regionContains(area.region, x, z)) continue;
        push(x, z, 52, "grounds");
      }
    }
  }

  return candidates;
}

function makePackSmalls(levelsAndKinds) {
  return levelsAndKinds.map(([kind, level]) => ({ kind, level }));
}

const AREA_ZONE_PLANS = {
  "truong-tien": [
    {
      tag: "pack-wooden-walk",
      label: "Bầy Quái Công viên Bờ Nam & Cầu Gỗ Lim",
      landmarkIds: ["wooden-walk"],
      useParks: true,
      radius: 210,
      smalls: makePackSmalls([
        ["wild-cat", 3], ["black-cat", 4], ["wild-dog", 5], ["black-dog", 5], ["wolf", 6],
        ["wild-cat", 4], ["black-cat", 6], ["wild-dog", 6], ["black-dog", 7], ["wolf", 8],
      ]),
    },
    {
      tag: "pack-truong-tien",
      label: "Bầy Quái Công viên Cầu Trường Tiền",
      landmarkIds: ["truong-tien"],
      useParks: true,
      radius: 230,
      smalls: makePackSmalls([
        ["black-cat", 9], ["wild-dog", 10], ["black-dog", 11], ["wolf", 12], ["young-buffalo", 13],
        ["wild-cat", 10], ["black-cat", 11], ["wild-dog", 12], ["wolf", 13], ["young-buffalo", 14],
      ]),
      boss: { kind: "boss-crocodile", level: 10 },
    },
    {
      tag: "pack-phu-xuan",
      label: "Bầy Quái Công viên Bờ Bắc & Cầu Phú Xuân",
      landmarkIds: ["phu-xuan"],
      useParks: true,
      radius: 260,
      smalls: makePackSmalls([
        ["black-dog", 15], ["wolf", 16], ["young-buffalo", 17], ["black-cat", 16], ["wolf", 18],
        ["black-dog", 16], ["wolf", 18], ["young-buffalo", 19], ["wild-dog", 17], ["young-buffalo", 20],
      ]),
      boss: { kind: "boss-dong-ba", level: 20 },
    },
    {
      tag: "zone-riverside-north",
      label: "Đôi Bờ Sông Hương · Khu Boss Cao Cấp",
      landmarkIds: ["truong-tien", "wooden-walk", "phu-xuan"],
      useParks: true,
      radius: 420,
      smalls: [],
    },
  ],
  "nguyen-chi-dieu": [
    {
      tag: "school-nguyen-chi-dieu",
      label: "Bầy Quái Trường THCS Nguyễn Chí Diểu",
      landmarkIds: ["nguyen-chi-dieu"],
      radius: 200,
      smalls: makePackSmalls([
        ["wild-cat", 4], ["black-cat", 5], ["wild-dog", 6], ["black-dog", 7], ["wolf", 8],
        ["wild-cat", 5], ["black-cat", 6], ["wild-dog", 7], ["black-dog", 8], ["wolf", 9],
      ]),
    },
    {
      tag: "school-cao-thang",
      label: "Bầy Quái Trường THPT Cao Thắng",
      landmarkIds: ["cao-thang"],
      radius: 210,
      smalls: makePackSmalls([
        ["black-cat", 10], ["wild-dog", 11], ["black-dog", 12], ["wolf", 13], ["young-buffalo", 14],
        ["black-cat", 11], ["wild-dog", 12], ["black-dog", 13], ["wolf", 14], ["young-buffalo", 15],
      ]),
      boss: { kind: "boss-market-king", level: 10 },
    },
    {
      tag: "courtyard-vincom",
      label: "Bầy Quái Sân tòa nhà Vincom Plaza Huế",
      landmarkIds: ["vincom-hue"],
      radius: 245,
      smalls: makePackSmalls([
        ["black-dog", 15], ["wolf", 16], ["young-buffalo", 17], ["black-cat", 17], ["wolf", 18],
        ["black-dog", 16], ["wolf", 18], ["young-buffalo", 19], ["wild-dog", 17], ["young-buffalo", 20],
      ]),
      boss: { kind: "boss-ngu-binh", level: 20 },
    },
    {
      tag: "zone-central-hue",
      label: "Khu Trung Tâm · Bãi Săn Boss",
      landmarkIds: ["nguyen-chi-dieu", "cao-thang", "vincom-hue"],
      useParks: true,
      radius: 420,
      smalls: [],
    },
  ],
  "quang-trung": [
    {
      tag: "school-quang-trung",
      label: "Bầy Quái Trường Tiểu học Quang Trung",
      landmarkIds: ["quang-trung"],
      radius: 200,
      smalls: makePackSmalls([
        ["wild-cat", 5], ["black-cat", 6], ["wild-dog", 7], ["black-dog", 8], ["wolf", 9],
        ["wild-cat", 6], ["black-cat", 7], ["wild-dog", 8], ["black-dog", 9], ["wolf", 10],
      ]),
    },
    {
      tag: "courtyard-hospital-rhm",
      label: "Bầy Quái Sân Bệnh viện Răng Hàm Mặt",
      landmarkIds: ["benh-vien-rhm-hue"],
      radius: 210,
      smalls: makePackSmalls([
        ["black-cat", 11], ["wild-dog", 12], ["black-dog", 13], ["wolf", 14], ["young-buffalo", 15],
        ["black-cat", 12], ["wild-dog", 13], ["black-dog", 14], ["wolf", 15], ["young-buffalo", 16],
      ]),
      boss: { kind: "boss-blacksmith", level: 10 },
    },
    {
      tag: "church-cuu-the",
      label: "Bầy Quái Khuôn viên Nhà thờ Dòng Chúa Cứu Thế",
      landmarkIds: ["nha-tho-dong-chua-cuu-the"],
      radius: 170,
      smalls: makePackSmalls([
        ["wild-dog", 15], ["black-cat", 16], ["black-dog", 17], ["wolf", 18], ["young-buffalo", 19],
        ["wild-dog", 16], ["black-cat", 17], ["black-dog", 18], ["wolf", 19], ["young-buffalo", 20],
      ]),
      boss: { kind: "boss-dinosaur", level: 20 },
    },
    {
      tag: "zone-quang-trung-grounds",
      label: "Khu Quang Trung · Bãi Săn Boss",
      landmarkIds: ["quang-trung", "benh-vien-rhm-hue", "nha-tho-dong-chua-cuu-the"],
      useParks: true,
      radius: 420,
      smalls: [],
    },
  ],
};

function resolveZoneAnchors(area, zone) {
  const anchors = [];
  const landmarks = Array.isArray(area.landmarks) ? area.landmarks : [];
  for (const lid of zone.landmarkIds || []) {
    const lm = landmarks.find((l) => l.id === lid);
    if (lm && Number.isFinite(lm.x) && Number.isFinite(lm.z)) {
      anchors.push({ x: lm.x, z: lm.z });
    }
  }
  if (zone.useParks) {
    for (const park of area.combatParks || []) {
      const center = polygonCenter(park);
      if (center) anchors.push(center);
    }
  }
  if (anchors.length === 0 && area.spawn) {
    anchors.push({ x: area.spawn.x, z: area.spawn.z });
  }
  return anchors;
}

function minDistanceToAnchors(x, z, anchors) {
  let best = Infinity;
  for (const a of anchors) {
    const d = Math.hypot(x - a.x, z - a.z);
    if (d < best) best = d;
  }
  return best;
}

function buildFullBossDeck(zonePlan = null) {
  const perTierCount = 5;
  const deck = [];
  const usageCount = new Map(BOSS_ARCHETYPE_KINDS.map((k) => [k, 0]));
  const anchoredByTier = new Map(BOSS_LEVEL_TIERS.map((tier) => [tier, []]));

  for (const zone of zonePlan || []) {
    if (zone?.boss?.kind && Number.isFinite(zone?.boss?.level)) {
      const list = anchoredByTier.get(zone.boss.level);
      if (list && !list.includes(zone.boss.kind)) {
        list.push(zone.boss.kind);
        usageCount.set(zone.boss.kind, (usageCount.get(zone.boss.kind) || 0) + 1);
      }
    }
  }

  for (let tierIdx = 0; tierIdx < BOSS_LEVEL_TIERS.length; tierIdx++) {
    const tier = BOSS_LEVEL_TIERS[tierIdx];
    const picked = [...(anchoredByTier.get(tier) || [])];
    while (picked.length < perTierCount) {
      const candidates = BOSS_ARCHETYPE_KINDS
        .filter((k) => !picked.includes(k))
        .map((k, idx) => ({
          k,
          count: usageCount.get(k) || 0,
          tie: (idx + tierIdx * 5) % BOSS_ARCHETYPE_KINDS.length,
        }))
        .sort((a, b) => a.count - b.count || a.tie - b.tie);
      if (candidates.length === 0) break;
      const chosen = candidates[0].k;
      picked.push(chosen);
      usageCount.set(chosen, (usageCount.get(chosen) || 0) + 1);
    }
    for (const kind of picked) {
      deck.push({ kind, level: tier });
    }
  }
  return deck;
}

export function buildRegionMonsterSpawns(
  area,
  { groundAt = null, extraCanPlace = null } = {},
) {
  if (!area?.region) return [];
  if (area.id === "quoc-hoc") return buildQuocHocMonsterSpawns(area, { groundAt, extraCanPlace }, isSafeMonsterPoint);
  const areaId = area.id || "quoc-hoc";
  const zonePlan = AREA_ZONE_PLANS[areaId] || null;
  const fullBossDeck = buildFullBossDeck(zonePlan);
  const bossQuota = fullBossDeck.length; // 50 bosses (5 per tier Lv.10..100)
  const smallQuota = zonePlan
    ? zonePlan.reduce((sum, z) => sum + (z.smalls?.length || 0), 0)
    : 30;

  const rawCandidates = collectCandidateSpots(area);
  const spawn = area.spawn || { x: 0, z: 0 };

  const bossPool = [];
  for (const c of rawCandidates) {
    if (
      isSafeMonsterPoint(area, c.x, c.z, {
        isBoss: true,
        groundAt,
        extraCanPlace,
      })
    ) {
      const clr = carriagewayClearance({ x: c.x, z: c.z }, area.roads || []);
      const distSpawn = Math.hypot(c.x - spawn.x, c.z - spawn.z);
      const distScore = distSpawn >= 45 && distSpawn <= 520 ? 24 : 8;
      bossPool.push({
        ...c,
        score: c.priority + Math.min(35, clr * 1.4) + distScore,
      });
    }
  }
  bossPool.sort((a, b) => b.score - a.score);

  const smallPool = [];
  for (const c of rawCandidates) {
    if (
      isSafeMonsterPoint(area, c.x, c.z, {
        isBoss: false,
        groundAt,
        extraCanPlace,
      })
    ) {
      const distSpawn = Math.hypot(c.x - spawn.x, c.z - spawn.z);
      const nearBonus = distSpawn >= 20 && distSpawn <= 115 ? 18 : 0;
      smallPool.push({ ...c, distSpawn, score: c.priority + nearBonus });
    }
  }
  smallPool.sort((a, b) => b.score - a.score);

  const selected = [];
  const usedBosses = [];
  const smallUsed = [];

  const pickNearestToZone = (pool, anchors, maxRadius, excludeList, minSpacing, minBossSpacing = 0) => {
    let bestCand = null;
    let bestRank = Infinity;
    for (const c of pool) {
      if (excludeList.some((m) => Math.hypot(m.x - c.x, m.z - c.z) < minSpacing)) {
        continue;
      }
      if (
        minBossSpacing > 0 &&
        usedBosses.some((b) => Math.hypot(b.x - c.x, b.z - c.z) < minBossSpacing)
      ) {
        continue;
      }
      const d = minDistanceToAnchors(c.x, c.z, anchors);
      if (d > maxRadius) continue;
      const rank = d - c.priority * 0.25;
      if (rank < bestRank) {
        bestRank = rank;
        bestCand = c;
      }
    }
    return bestCand;
  };

  // Track which deck entries were placed in landmark-specific anchor slots
  const remainingBossSpecs = [...fullBossDeck];
  const consumeBossSpec = (kind, level) => {
    const idx = remainingBossSpecs.findIndex((b) => b.kind === kind && b.level === level);
    if (idx >= 0) {
      remainingBossSpecs.splice(idx, 1);
    }
  };

  if (zonePlan) {
    // 1. Place anchor-featured Bosses near their signature landmarks first
    for (const zone of zonePlan) {
      if (!zone.boss || usedBosses.length >= bossQuota) continue;
      const anchors = resolveZoneAnchors(area, zone);
      const bossSpec = zone.boss;
      const cand =
        pickNearestToZone(bossPool, anchors, zone.radius * 1.45, usedBosses, 45) ||
        pickNearestToZone(bossPool, anchors, 420, usedBosses, 25) ||
        pickNearestToZone(bossPool, anchors, Infinity, usedBosses, 16);
      if (!cand) continue;
      const y = typeof groundAt === "function" ? groundAt(cand.x, cand.z) : 0.25;
      const mob = {
        id: `${areaId}-${bossSpec.kind}-lv${bossSpec.level}-${usedBosses.length + 1}`,
        kind: bossSpec.kind,
        level: bossSpec.level,
        x: cand.x,
        y: Number.isFinite(y) ? y : 0.25,
        z: cand.z,
        heading: ((usedBosses.length * 1.7) % (Math.PI * 2)) - Math.PI,
        zoneTag: zone.tag || cand.zoneTag,
        zoneLabel: zone.label || null,
      };
      usedBosses.push(mob);
      selected.push(mob);
      consumeBossSpec(bossSpec.kind, bossSpec.level);
    }
  }

  // 2. Fill remaining Bosses from the 50-boss deck (5 per tier Lv.10..100) using well-spaced spots
  const generalBossZone = (zonePlan || []).find((z) => !z.smalls?.length) || null;
  for (const bossSpec of remainingBossSpecs) {
    if (usedBosses.length >= bossQuota) break;
    let cand = null;
    for (const spacing of [26, 18, 14, 11]) {
      let best = null;
      let bestMinDist = -Infinity;
      for (let i = 0; i < bossPool.length; i++) {
        const c = bossPool[i];
        let minD = Infinity;
        for (let bIdx = 0; bIdx < usedBosses.length; bIdx++) {
          const d = Math.hypot(usedBosses[bIdx].x - c.x, usedBosses[bIdx].z - c.z);
          if (d < minD) minD = d;
        }
        if (minD < spacing) continue;
        const score = minD + c.priority * 0.12;
        if (score > bestMinDist) {
          bestMinDist = score;
          best = c;
        }
      }
      if (best) {
        cand = best;
        break;
      }
    }
    if (!cand) continue;
    const y = typeof groundAt === "function" ? groundAt(cand.x, cand.z) : 0.25;
    const nearestLm = (area.landmarks || [])
      .map((lm) => ({ lm, d: Math.hypot((lm.x || 0) - cand.x, (lm.z || 0) - cand.z) }))
      .sort((a, b) => a.d - b.d)[0]?.lm;
    const mob = {
      id: `${areaId}-${bossSpec.kind}-lv${bossSpec.level}-${usedBosses.length + 1}`,
      kind: bossSpec.kind,
      level: bossSpec.level,
      x: cand.x,
      y: Number.isFinite(y) ? y : 0.25,
      z: cand.z,
      heading: ((usedBosses.length * 1.7) % (Math.PI * 2)) - Math.PI,
      zoneTag: generalBossZone?.tag || "boss-grounds",
      zoneLabel: nearestLm?.title ? `Gần ${nearestLm.title}` : (generalBossZone?.label || area.title || null),
    };
    usedBosses.push(mob);
    selected.push(mob);
  }

  // 3. Place small monster packs (~10 monsters clustered around each pack anchor)
  if (zonePlan) {
    let packNumber = 0;
    for (const zone of zonePlan) {
      if (!zone.smalls || zone.smalls.length === 0) continue;
      packNumber++;
      const packId = `${areaId}-pack-${packNumber}`;
      const anchors = resolveZoneAnchors(area, zone);
      const packAnchor =
        pickNearestToZone(smallPool, anchors, zone.radius, smallUsed, 12, 12) ||
        pickNearestToZone(smallPool, anchors, Infinity, smallUsed, 8, 8) ||
        anchors[0];
      if (!packAnchor) continue;
      const nearbySpots = smallPool
        .map((c) => ({ c, d: Math.hypot(c.x - packAnchor.x, c.z - packAnchor.z) }))
        .filter((e) => e.d <= 24);

      // Build dense micro-offsets around packAnchor so all 10 packmates stay in a compact herd
      const microSpots = [];
      for (let r = 3.5; r <= 20; r += 3.2) {
        for (let a = 0; a < 8; a++) {
          const ang = (a * Math.PI) / 4 + packNumber * 0.3;
          const px = Number((packAnchor.x + Math.cos(ang) * r).toFixed(2));
          const pz = Number((packAnchor.z + Math.sin(ang) * r).toFixed(2));
          if (
            isSafeMonsterPoint(area, px, pz, {
              isBoss: false,
              groundAt,
              extraCanPlace,
            })
          ) {
            microSpots.push({
              c: { x: px, z: pz, zoneTag: zone.tag },
              d: Math.hypot(px - packAnchor.x, pz - packAnchor.z),
            });
          }
        }
      }
      const packCandidates = [...nearbySpots, ...microSpots]
        .sort((a, b) => a.d - b.d)
        .map((e) => e.c);

      for (const specItem of zone.smalls) {
        if (smallUsed.length >= smallQuota) break;
        let chosen = null;
        for (const minSelf of [3.2, 2.2, 1.5]) {
          chosen = packCandidates.find(
            (c) =>
              !smallUsed.some((m) => Math.hypot(m.x - c.x, m.z - c.z) < minSelf) &&
              !usedBosses.some((b) => Math.hypot(b.x - c.x, b.z - c.z) < 7),
          );
          if (chosen) break;
        }
        if (!chosen) continue;
        const idx = smallUsed.length;
        const y = typeof groundAt === "function" ? groundAt(chosen.x, chosen.z) : 0.25;
        const mob = {
          id: `${areaId}-${specItem.kind}-${idx + 1}`,
          kind: specItem.kind,
          level: specItem.level,
          x: chosen.x,
          y: Number.isFinite(y) ? y : 0.25,
          z: chosen.z,
          heading: ((idx * 2.1) % (Math.PI * 2)) - Math.PI,
          zoneTag: zone.tag || chosen.zoneTag,
          zoneLabel: zone.label || null,
          packId,
        };
        smallUsed.push(mob);
        selected.push(mob);
      }
    }
  }

  // Fallback fill for remaining small quota in 10-monster packs if an unknown region uses default
  const smallKinds = ["wild-cat", "black-cat", "wild-dog", "black-dog", "wolf", "young-buffalo"];
  if (smallUsed.length < smallQuota) {
    let fallbackPackIdx = 0;
    while (smallUsed.length < smallQuota && fallbackPackIdx < 6) {
      fallbackPackIdx++;
      const packAnchor = smallPool.find(
        (c) =>
          !usedBosses.some((b) => Math.hypot(b.x - c.x, b.z - c.z) < 12) &&
          !smallUsed.some((m) => Math.hypot(m.x - c.x, m.z - c.z) < 20),
      ) || smallPool[0];
      if (!packAnchor) break;
      const packId = `${areaId}-fallback-pack-${fallbackPackIdx}`;
      const need = Math.min(10, smallQuota - smallUsed.length);
      const localSpots = [];
      for (let r = 0; r <= 18; r += 3.2) {
        const count = r === 0 ? 1 : 8;
        for (let k = 0; k < count; k++) {
          const ang = (k * Math.PI * 2) / count;
          const px = Number((packAnchor.x + Math.cos(ang) * r).toFixed(2));
          const pz = Number((packAnchor.z + Math.sin(ang) * r).toFixed(2));
          if (isSafeMonsterPoint(area, px, pz, { isBoss: false, groundAt, extraCanPlace })) {
            localSpots.push({ x: px, z: pz });
          }
        }
      }
      let placed = 0;
      for (const sp of localSpots) {
        if (placed >= need) break;
        if (smallUsed.some((m) => Math.hypot(m.x - sp.x, m.z - sp.z) < 2.2)) continue;
        if (usedBosses.some((b) => Math.hypot(b.x - sp.x, b.z - sp.z) < 7)) continue;
        const idx = smallUsed.length;
        const kind = smallKinds[idx % smallKinds.length];
        const tierLevel = Math.min(20, 2 + Math.floor((idx / Math.max(1, smallQuota)) * 18));
        const y = typeof groundAt === "function" ? groundAt(sp.x, sp.z) : 0.25;
        const mob = {
          id: `${areaId}-${kind}-${idx + 1}`,
          kind,
          level: tierLevel,
          x: sp.x,
          y: Number.isFinite(y) ? y : 0.25,
          z: sp.z,
          heading: ((idx * 2.1) % (Math.PI * 2)) - Math.PI,
          zoneTag: packId,
          packId,
        };
        smallUsed.push(mob);
        selected.push(mob);
        placed++;
      }
      if (placed === 0) break;
    }
  }

  return selected;
}

