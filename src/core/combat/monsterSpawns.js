import { inside, nearestPoint } from "../shared/geography/geometry.js";
import { regionContains } from "../../modules/areas/AreaModel.js";
import { isFootway, roadWidth } from "../world/roadProfile.js";
import { carriagewayClearance } from "../world/streetPlacement.js";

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
  } = {},
) {
  if (!area || !Number.isFinite(x) || !Number.isFinite(z)) return false;
  const pt = { x, z };
  if (!regionContains(area.region, x, z)) return false;
  if (edgeClearance > 0) {
    for (const [dx, dz] of [
      [edgeClearance, 0],
      [-edgeClearance, 0],
      [0, edgeClearance],
      [0, -edgeClearance],
    ]) {
      if (!regionContains(area.region, x + dx, z + dz)) return false;
    }
  }

  const roads = Array.isArray(area.roads) ? area.roads : [];
  if (roads.length > 0 && carriagewayClearance(pt, roads) < roadClearance) {
    return false;
  }

  const riverRings = Array.isArray(area.riverRings) ? area.riverRings : [];
  for (const ring of riverRings) {
    if (!Array.isArray(ring) || ring.length < 3) continue;
    if (inside(pt, ring)) return false;
    if (nearestPoint(pt, ring).distance < riverClearance) return false;
  }

  const buildings = Array.isArray(area.combatBuildings)
    ? area.combatBuildings
    : [];
  for (const bld of buildings) {
    if (!Array.isArray(bld) || bld.length < 3) continue;
    if (inside(pt, bld)) return false;
    if (nearestPoint(pt, bld).distance < buildingClearance) return false;
  }

  const barriers = Array.isArray(area.combatBarriers)
    ? area.combatBarriers
    : [];
  for (const bar of barriers) {
    if (!Array.isArray(bar) || bar.length < 2) continue;
    if (nearestPoint(pt, bar).distance < barrierClearance) return false;
  }

  const spawnPoints = [
    area.spawn,
    ...(Array.isArray(area.spawnSlots) ? area.spawnSlots : []),
  ].filter((s) => s && Number.isFinite(s.x) && Number.isFinite(s.z));
  for (const sp of spawnPoints) {
    if (Math.hypot(x - sp.x, z - sp.z) < spawnClearance) return false;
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
  const push = (x, z, priority, zoneTag) => {
    if (Number.isFinite(x) && Number.isFinite(z)) {
      candidates.push({
        x: Number(x.toFixed(2)),
        z: Number(z.toFixed(2)),
        priority,
        zoneTag,
      });
    }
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

  return candidates;
}

const AREA_ZONE_PLANS = {
  "quoc-hoc": [
    {
      tag: "park-museum",
      label: "Công viên & Bảo tàng HCM",
      landmarkIds: ["ho-chi-minh-museum", "hue-cit", "ben-trang-cafe", "museum-parking"],
      radius: 145,
      smalls: [
        { kind: "wild-cat", level: 1 },
        { kind: "black-cat", level: 2 },
        { kind: "wild-dog", level: 3 },
        { kind: "black-dog", level: 4 },
      ],
    },
    {
      tag: "school-quoc-hoc",
      label: "Trường Quốc Học & Thanh thiếu nhi",
      landmarkIds: ["quoc-hoc-school", "youth-center", "quoc-hoc"],
      radius: 155,
      smalls: [
        { kind: "wild-cat", level: 4 },
        { kind: "black-cat", level: 5 },
        { kind: "wild-dog", level: 6 },
        { kind: "black-dog", level: 7 },
        { kind: "wolf", level: 8 },
      ],
      boss: { kind: "boss-tiger", level: 12 },
    },
    {
      tag: "park-ubnd",
      label: "Công viên Đom Đóm & Sân UBND",
      landmarkIds: ["firefly-park", "fountain-park", "ubnd"],
      radius: 175,
      smalls: [
        { kind: "black-cat", level: 7 },
        { kind: "wild-dog", level: 8 },
        { kind: "wolf", level: 9 },
        { kind: "young-buffalo", level: 10 },
      ],
      boss: { kind: "boss-cow", level: 10 },
    },
    {
      tag: "school-hai-ba-trung",
      label: "Khuôn viên Trường Hai Bà Trưng",
      landmarkIds: ["hai-ba-trung"],
      radius: 120,
      smalls: [
        { kind: "wild-cat", level: 10 },
        { kind: "black-cat", level: 11 },
        { kind: "wild-dog", level: 11 },
        { kind: "black-dog", level: 12 },
        { kind: "wolf", level: 13 },
        { kind: "black-dog", level: 14 },
        { kind: "young-buffalo", level: 15 },
      ],
    },
    {
      tag: "park-ky-dai",
      label: "Vườn hoa Phú Xuân, Bệnh viện & Kỳ Đài",
      landmarkIds: ["phu-xuan-park-walk", "hospital", "nghenh-luong-dinh", "phu-van-lau", "ky-dai"],
      radius: 270,
      smalls: [
        { kind: "black-dog", level: 14 },
        { kind: "wolf", level: 16 },
        { kind: "young-buffalo", level: 17 },
        { kind: "black-cat", level: 18 },
      ],
      boss: { kind: "boss-buffalo", level: 16 },
    },
    {
      tag: "scattered-quoc-hoc",
      label: "Quái Rải Rác Khắp Phố Lê Lợi",
      landmarkIds: ["quoc-hoc", "hai-ba-trung", "ubnd", "phu-van-lau"],
      useParks: true,
      spread: true,
      radius: 420,
      smalls: [
        { kind: "wild-cat", level: 3 },
        { kind: "black-cat", level: 5 },
        { kind: "wolf", level: 9 },
        { kind: "young-buffalo", level: 12 },
      ],
    },
  ],
  "truong-tien": [
    {
      tag: "park-wooden-walk",
      label: "Công viên Bờ Nam & Cầu Gỗ Lim",
      landmarkIds: ["wooden-walk"],
      useParks: true,
      radius: 185,
      smalls: [
        { kind: "wild-cat", level: 5 },
        { kind: "black-cat", level: 6 },
        { kind: "wild-dog", level: 7 },
        { kind: "black-dog", level: 8 },
        { kind: "wolf", level: 9 },
      ],
    },
    {
      tag: "park-truong-tien",
      label: "Công viên Cầu Trường Tiền",
      landmarkIds: ["truong-tien"],
      useParks: true,
      radius: 215,
      smalls: [
        { kind: "black-cat", level: 10 },
        { kind: "wild-dog", level: 11 },
        { kind: "black-dog", level: 12 },
        { kind: "wolf", level: 13 },
        { kind: "young-buffalo", level: 14 },
        { kind: "wild-cat", level: 11 },
      ],
      boss: { kind: "boss-tiger", level: 13 },
    },
    {
      tag: "park-phu-xuan",
      label: "Công viên Bờ Bắc & Cầu Phú Xuân",
      landmarkIds: ["phu-xuan"],
      useParks: true,
      radius: 245,
      smalls: [
        { kind: "black-dog", level: 14 },
        { kind: "wolf", level: 15 },
        { kind: "young-buffalo", level: 17 },
        { kind: "black-cat", level: 16 },
        { kind: "wolf", level: 18 },
      ],
      boss: { kind: "boss-lion", level: 16 },
    },
    {
      tag: "scattered-truong-tien",
      label: "Quái Rải Rác Đôi Bờ Sông Hương",
      landmarkIds: ["truong-tien", "wooden-walk", "phu-xuan"],
      useParks: true,
      spread: true,
      radius: 380,
      smalls: [
        { kind: "wild-cat", level: 6 },
        { kind: "black-cat", level: 9 },
        { kind: "black-dog", level: 12 },
        { kind: "young-buffalo", level: 15 },
      ],
    },
  ],
  "nguyen-chi-dieu": [
    {
      tag: "school-nguyen-chi-dieu",
      label: "Trường THCS Nguyễn Chí Diểu",
      landmarkIds: ["nguyen-chi-dieu"],
      radius: 175,
      smalls: [
        { kind: "wild-cat", level: 5 },
        { kind: "black-cat", level: 6 },
        { kind: "wild-dog", level: 7 },
        { kind: "black-dog", level: 8 },
        { kind: "wolf", level: 9 },
      ],
    },
    {
      tag: "school-cao-thang",
      label: "Trường THPT Cao Thắng",
      landmarkIds: ["cao-thang"],
      radius: 185,
      smalls: [
        { kind: "black-cat", level: 10 },
        { kind: "wild-dog", level: 11 },
        { kind: "black-dog", level: 12 },
        { kind: "wolf", level: 13 },
        { kind: "young-buffalo", level: 14 },
        { kind: "wolf", level: 14 },
      ],
      boss: { kind: "boss-lion", level: 15 },
    },
    {
      tag: "courtyard-vincom",
      label: "Sân tòa nhà Vincom Plaza Huế",
      landmarkIds: ["vincom-hue"],
      radius: 230,
      smalls: [
        { kind: "black-dog", level: 15 },
        { kind: "wolf", level: 16 },
        { kind: "young-buffalo", level: 17 },
        { kind: "black-cat", level: 17 },
        { kind: "wolf", level: 19 },
        { kind: "young-buffalo", level: 20 },
      ],
      boss: { kind: "boss-elephant", level: 18 },
    },
    {
      tag: "scattered-nguyen-chi-dieu",
      label: "Quái Rải Rác Khu Trung Tâm",
      landmarkIds: ["nguyen-chi-dieu", "cao-thang", "vincom-hue"],
      useParks: true,
      spread: true,
      radius: 380,
      smalls: [
        { kind: "wild-cat", level: 6 },
        { kind: "black-cat", level: 9 },
        { kind: "wild-dog", level: 11 },
        { kind: "wolf", level: 14 },
        { kind: "young-buffalo", level: 16 },
      ],
    },
  ],
  "quang-trung": [
    {
      tag: "school-quang-trung",
      label: "Trường Tiểu học Quang Trung",
      landmarkIds: ["quang-trung"],
      radius: 175,
      smalls: [
        { kind: "wild-cat", level: 6 },
        { kind: "black-cat", level: 7 },
        { kind: "wild-dog", level: 8 },
        { kind: "black-dog", level: 9 },
        { kind: "wolf", level: 10 },
      ],
    },
    {
      tag: "courtyard-hospital-rhm",
      label: "Sân Bệnh viện Răng Hàm Mặt",
      landmarkIds: ["benh-vien-rhm-hue"],
      radius: 185,
      smalls: [
        { kind: "black-cat", level: 11 },
        { kind: "wild-dog", level: 12 },
        { kind: "black-dog", level: 13 },
        { kind: "wolf", level: 14 },
        { kind: "young-buffalo", level: 15 },
      ],
      boss: { kind: "boss-cow", level: 14 },
    },
    {
      tag: "church-cuu-the",
      label: "Khuôn viên Nhà thờ Dòng Chúa Cứu Thế",
      landmarkIds: ["nha-tho-dong-chua-cuu-the"],
      radius: 145,
      smalls: [
        { kind: "wild-dog", level: 15 },
        { kind: "black-cat", level: 16 },
        { kind: "black-dog", level: 16 },
        { kind: "wolf", level: 17 },
        { kind: "young-buffalo", level: 18 },
        { kind: "wolf", level: 18 },
        { kind: "black-dog", level: 19 },
        { kind: "young-buffalo", level: 20 },
      ],
      boss: { kind: "boss-elephant", level: 20 },
    },
    {
      tag: "scattered-quang-trung",
      label: "Quái Rải Rác Khu Quang Trung",
      landmarkIds: ["quang-trung", "benh-vien-rhm-hue", "nha-tho-dong-chua-cuu-the"],
      useParks: true,
      spread: true,
      radius: 380,
      smalls: [
        { kind: "wild-cat", level: 7 },
        { kind: "black-cat", level: 10 },
        { kind: "black-dog", level: 13 },
        { kind: "wolf", level: 15 },
        { kind: "young-buffalo", level: 17 },
      ],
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

export function buildRegionMonsterSpawns(
  area,
  { groundAt = null, extraCanPlace = null } = {},
) {
  if (!area?.region) return [];
  const areaId = area.id || "quoc-hoc";
  const zonePlan = AREA_ZONE_PLANS[areaId] || null;
  const bossQuota = zonePlan
    ? zonePlan.filter((z) => z.boss).length || 1
    : areaId === "quoc-hoc"
      ? 2
      : 1;
  const smallQuota = zonePlan
    ? zonePlan.reduce((sum, z) => sum + (z.smalls?.length || 0), 0)
    : areaId === "quoc-hoc"
      ? 14
      : 12;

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

  if (zonePlan) {
    // 1. Place themed Bosses near their zone landmarks/parks
    for (const zone of zonePlan) {
      if (!zone.boss || usedBosses.length >= bossQuota) continue;
      const anchors = resolveZoneAnchors(area, zone);
      const bossSpec = zone.boss;
      const cand =
        pickNearestToZone(bossPool, anchors, zone.radius * 1.45, usedBosses, 80) ||
        pickNearestToZone(bossPool, anchors, 420, usedBosses, 65) ||
        pickNearestToZone(bossPool, anchors, Infinity, usedBosses, 45);
      if (!cand) continue;
      const y = typeof groundAt === "function" ? groundAt(cand.x, cand.z) : 0.25;
      const mob = {
        id: `${areaId}-${bossSpec.kind}-${usedBosses.length + 1}`,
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
    }

    // 2. Place tiered Lv.1-10 and Lv.10-20 small monster packs in each landmark/school/church/park zone
    for (const zone of zonePlan) {
      const anchors = resolveZoneAnchors(area, zone);
      const minSpacing = zone.spread ? 18 : 9.5;
      for (const specItem of zone.smalls || []) {
        if (smallUsed.length >= smallQuota) break;
        const cand =
          pickNearestToZone(smallPool, anchors, zone.radius, smallUsed, minSpacing, 13) ||
          pickNearestToZone(smallPool, anchors, zone.radius * 1.45, smallUsed, 6.5, 10) ||
          pickNearestToZone(smallPool, anchors, Infinity, smallUsed, 5.2, 8);
        if (!cand) continue;
        const idx = smallUsed.length;
        const y = typeof groundAt === "function" ? groundAt(cand.x, cand.z) : 0.25;
        const mob = {
          id: `${areaId}-${specItem.kind}-${idx + 1}`,
          kind: specItem.kind,
          level: specItem.level,
          x: cand.x,
          y: Number.isFinite(y) ? y : 0.25,
          z: cand.z,
          heading: ((idx * 2.1) % (Math.PI * 2)) - Math.PI,
          zoneTag: zone.tag || cand.zoneTag,
          zoneLabel: zone.label || null,
        };
        smallUsed.push(mob);
        selected.push(mob);
      }
    }
  }

  // Fallback for Boss if clearance was very tight or unknown areaId
  const bossKinds = ["boss-tiger", "boss-cow", "boss-lion", "boss-buffalo", "boss-elephant"];

  if (usedBosses.length < bossQuota) {
    for (const c of bossPool) {
      if (usedBosses.length >= bossQuota) break;
      if (usedBosses.some((b) => Math.hypot(b.x - c.x, b.z - c.z) < 75)) continue;
      const kind = bossKinds[usedBosses.length % bossKinds.length];
      const y = typeof groundAt === "function" ? groundAt(c.x, c.z) : 0.25;
      const mob = {
        id: `${areaId}-${kind}-${usedBosses.length + 1}`,
        kind,
        level: usedBosses.length === 0 ? 10 : 18,
        x: c.x,
        y: Number.isFinite(y) ? y : 0.25,
        z: c.z,
        heading: ((usedBosses.length * 1.7) % (Math.PI * 2)) - Math.PI,
        zoneTag: c.zoneTag,
      };
      usedBosses.push(mob);
      selected.push(mob);
    }
  }

  if (usedBosses.length < bossQuota) {
    for (const c of rawCandidates) {
      if (usedBosses.length >= bossQuota) break;
      if (
        !isSafeMonsterPoint(area, c.x, c.z, {
          isBoss: true,
          roadClearance: 2.2,
          buildingClearance: 1.8,
          spawnClearance: 20,
          groundAt,
          extraCanPlace,
        })
      ) {
        continue;
      }
      if (usedBosses.some((b) => Math.hypot(b.x - c.x, b.z - c.z) < 55)) continue;
      const kind = bossKinds[usedBosses.length % bossKinds.length];
      const y = typeof groundAt === "function" ? groundAt(c.x, c.z) : 0.25;
      const mob = {
        id: `${areaId}-${kind}-${usedBosses.length + 1}`,
        kind,
        level: 10,
        x: c.x,
        y: Number.isFinite(y) ? y : 0.25,
        z: c.z,
        heading: 0,
        zoneTag: c.zoneTag,
      };
      usedBosses.push(mob);
      selected.push(mob);
    }
  }

  // Fallback fill for remaining small quota if any zone lacked spots
  const fillSmallPool = (minSelfSpacing, minBossSpacing) => {
    for (const c of smallPool) {
      if (smallUsed.length >= smallQuota) break;
      if (usedBosses.some((b) => Math.hypot(b.x - c.x, b.z - c.z) < minBossSpacing)) {
        continue;
      }
      if (smallUsed.some((m) => Math.hypot(m.x - c.x, m.z - c.z) < minSelfSpacing)) {
        continue;
      }
      const idx = smallUsed.length;
      const smallKinds = ["wild-cat", "black-cat", "wild-dog", "black-dog", "wolf", "young-buffalo"];
      const kind = smallKinds[idx % smallKinds.length];
      const tierLevel = Math.min(20, 2 + Math.floor((idx / Math.max(1, smallQuota)) * 16));
      const y = typeof groundAt === "function" ? groundAt(c.x, c.z) : 0.25;
      const mob = {
        id: `${areaId}-${kind}-${idx + 1}`,
        kind,
        level: tierLevel,
        x: c.x,
        y: Number.isFinite(y) ? y : 0.25,
        z: c.z,
        heading: ((idx * 2.1) % (Math.PI * 2)) - Math.PI,
        zoneTag: c.zoneTag,
      };
      smallUsed.push(mob);
      selected.push(mob);
    }
  };

  if (smallUsed.length < smallQuota) fillSmallPool(22, 14);
  if (smallUsed.length < smallQuota) fillSmallPool(10, 10);
  if (smallUsed.length < smallQuota) fillSmallPool(5.5, 8);

  return selected;
}
