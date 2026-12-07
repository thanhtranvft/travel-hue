import { anySegmentWithin, nearestPoint, polyHits } from "../shared/geography/geometry.js";
import { roadWidth, isFootway, isTruongTienSpan } from "./roadProfile.js";
export function roadsidePoint(a, b, distance, offset, direction = 1) {
  const length = Math.hypot(b.x - a.x, b.z - a.z) || 1,
    dx = (b.x - a.x) / length,
    dz = (b.z - a.z) / length;
  return {
    x: a.x + dx * distance - dz * offset * direction,
    z: a.z + dz * distance + dx * offset * direction,
  };
}
const bounds = new WeakMap();

function roadBox(road) {
  let box = bounds.get(road);
  if (!box) {
    let minX = Infinity,
      maxX = -Infinity,
      minZ = Infinity,
      maxZ = -Infinity;
    for (let i = 0; i < road.points.length; i++) {
      const p = road.points[i];
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    box = { minX, maxX, minZ, maxZ };
    bounds.set(road, box);
  }
  return box;
}

function minLineDistSq(point, line) {
  const px = point.x;
  const pz = point.z;
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1];
    const b = line[i];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const lenSq = dx * dx + dz * dz || 1;
    let t = ((px - a.x) * dx + (pz - a.z) * dz) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const ex = a.x + t * dx - px;
    const ez = a.z + t * dz - pz;
    const dSq = ex * ex + ez * ez;
    if (dSq < best) best = dSq;
  }
  return best;
}

export function onOtherCarriageway(point, road, roads, margin = 0, ignoreRoadIds = null) {
  return roads.some((other) => {
    if (
      other.id === road.id ||
      isFootway(other) ||
      ignoreRoadIds?.has?.(other.id)
    )
      return false;
    const box = roadBox(other);
    const radius = roadWidth(other) / 2 + margin;
    if (
      point.x < box.minX - radius ||
      point.x > box.maxX + radius ||
      point.z < box.minZ - radius ||
      point.z > box.maxZ + radius
    )
      return false;
    return anySegmentWithin(point, other.points, radius);
  });
}

export function carriagewayWithin(point, roads, clearance, ignoreRoadIds = null) {
  if (!roads?.length) return false;
  for (let i = 0; i < roads.length; i++) {
    const road = roads[i];
    if (isFootway(road) || ignoreRoadIds?.has?.(road.id)) continue;
    const reach = roadWidth(road) / 2 + clearance;
    if (reach <= 0) continue;
    const box = roadBox(road);
    if (
      point.x < box.minX - reach ||
      point.x > box.maxX + reach ||
      point.z < box.minZ - reach ||
      point.z > box.maxZ + reach
    ) {
      continue;
    }
    if (anySegmentWithin(point, road.points, reach)) return true;
  }
  return false;
}

export function carriagewayClearance(point, roads, ignoreRoadIds = null) {
  if (!roads?.length) return Infinity;
  let minClr = Infinity;
  for (let i = 0; i < roads.length; i++) {
    const road = roads[i];
    if (isFootway(road) || ignoreRoadIds?.has?.(road.id)) continue;
    const box = roadBox(road);
    const half = roadWidth(road) / 2;
    const reach = half + Math.max(0, minClr);
    if (
      point.x < box.minX - reach ||
      point.x > box.maxX + reach ||
      point.z < box.minZ - reach ||
      point.z > box.maxZ + reach
    ) {
      continue;
    }
    const clr = Math.sqrt(minLineDistSq(point, road.points)) - half;
    if (clr < minClr) minClr = clr;
  }
  return minClr;
}

function ringArea2(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    a += p.x * q.z - q.x * p.z;
  }
  return Math.abs(a);
}

export function insetRingClearOfRoads(
  ring,
  roads,
  minClearance = 2.2,
  options = {},
) {
  if (!ring || ring.length < 3 || !roads?.length) return ring;
  const { ignoreRoadIds = null, centerHint = null, sampleStep = 4.0, passes = 6 } =
    options;
  const activeRoads = roads.filter(
    (r) => !isFootway(r) && !ignoreRoadIds?.has?.(r.id),
  );
  if (!activeRoads.length) return ring;

  const wasClosed =
    ring.length > 3 &&
    Math.hypot(ring[0].x - ring.at(-1).x, ring[0].z - ring.at(-1).z) < 0.05;
  const open = (wasClosed ? ring.slice(0, -1) : ring).map((p) => ({
    x: p.x,
    z: p.z,
  }));
  if (open.length < 3) return ring;

  const center =
    centerHint ||
    open.reduce(
      (acc, p) => ({ x: acc.x + p.x / open.length, z: acc.z + p.z / open.length }),
      { x: 0, z: 0 },
    );

  // Subdivide only edges that pass near a carriageway so curved roads trace cleanly
  const work = [];
  for (let i = 0; i < open.length; i++) {
    const a = open[i];
    const b = open[(i + 1) % open.length];
    work.push({ x: a.x, z: a.z });
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (
      len > sampleStep &&
      segmentHitsCarriageway(a, b, activeRoads, minClearance + 2.5, 2.0)
    ) {
      const steps = Math.ceil(len / sampleStep);
      for (let k = 1; k < steps; k++) {
        const t = k / steps;
        work.push({
          x: a.x + (b.x - a.x) * t,
          z: a.z + (b.z - a.z) * t,
        });
      }
    }
  }

  const origArea = ringArea2(open);
  for (let pass = 0; pass < passes; pass++) {
    let moved = false;
    for (const p of work) {
      for (const road of activeRoads) {
        const box = roadBox(road);
        const half = roadWidth(road) / 2;
        const targetDist = half + minClearance + 0.06;
        if (
          p.x < box.minX - targetDist ||
          p.x > box.maxX + targetDist ||
          p.z < box.minZ - targetDist ||
          p.z > box.maxZ + targetDist
        ) {
          continue;
        }
        const hit = nearestPoint(p, road.points);
        if (hit.distance >= targetDist) continue;
        const dx = p.x - hit.x;
        const dz = p.z - hit.z;
        const toCenterX = center.x - hit.x;
        const toCenterZ = center.z - hit.z;
        let nx, nz;
        if (hit.distance > 0.12 && dx * toCenterX + dz * toCenterZ >= 0) {
          nx = dx / hit.distance;
          nz = dz / hit.distance;
        } else {
          const hitC = nearestPoint(center, road.points);
          const cdx = center.x - hitC.x;
          const cdz = center.z - hitC.z;
          const clen = Math.hypot(cdx, cdz);
          if (clen > 0.05) {
            nx = cdx / clen;
            nz = cdz / clen;
          } else {
            const pLen = Math.hypot(center.x - p.x, center.z - p.z) || 1;
            nx = (center.x - p.x) / pLen;
            nz = (center.z - p.z) / pLen;
          }
        }
        p.x = hit.x + nx * targetDist;
        p.z = hit.z + nz * targetDist;
        moved = true;
      }
    }
    if (!moved) break;
  }

  // Deduplicate tiny adjacent vertices
  const cleaned = [];
  for (const p of work) {
    const prev = cleaned.at(-1);
    if (!prev || Math.hypot(p.x - prev.x, p.z - prev.z) > 0.25) {
      cleaned.push(p);
    }
  }
  if (
    cleaned.length > 3 &&
    Math.hypot(cleaned[0].x - cleaned.at(-1).x, cleaned[0].z - cleaned.at(-1).z) <
      0.25
  ) {
    cleaned.pop();
  }
  if (cleaned.length < 3 || (origArea > 1 && ringArea2(cleaned) < origArea * 0.25)) {
    return ring;
  }
  if (wasClosed) cleaned.push({ ...cleaned[0] });
  return cleaned;
}

export function segmentHitsCarriageway(a, b, roads, margin = 0.65, step = 1.0) {
  if (!roads?.length) return false;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz);
  const count = Math.max(2, Math.ceil(len / step));
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const pt = { x: a.x + dx * t, z: a.z + dz * t };
    if (onOtherCarriageway(pt, { id: null }, roads, margin)) {
      return true;
    }
  }
  return false;
}

export function filterSegmentsClearOfRoads(
  segments,
  roads,
  margin = 0.65,
  sampleStep = 0.5,
  minSpanLength = 0.35,
) {
  if (!roads?.length) return segments;
  const dummyRoad = { id: null };
  const result = [];
  for (const seg of segments) {
    const { a, b, ...rest } = seg;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (len < minSpanLength) continue;
    const steps = Math.max(2, Math.ceil(len / sampleStep));
    const at = (t) => ({ x: a.x + dx * t, z: a.z + dz * t });
    const safeSample = new Array(steps + 1);
    for (let i = 0; i <= steps; i++) {
      safeSample[i] = !onOtherCarriageway(at(i / steps), dummyRoad, roads, margin);
    }
    let startIdx = null;
    for (let i = 0; i < steps; i++) {
      const intervalSafe = safeSample[i] && safeSample[i + 1];
      if (intervalSafe && startIdx === null) {
        startIdx = i;
      } else if (!intervalSafe && startIdx !== null) {
        const spanLen = ((i - startIdx) / steps) * len;
        if (spanLen >= minSpanLength) {
          result.push({ ...rest, a: at(startIdx / steps), b: at(i / steps) });
        }
        startIdx = null;
      }
    }
    if (startIdx !== null) {
      const spanLen = ((steps - startIdx) / steps) * len;
      if (spanLen >= minSpanLength) {
        result.push({ ...rest, a: at(startIdx / steps), b: at(1) });
      }
    }
  }
  return result;
}

const BOARDWALK_AND_PIER_IDS = new Set([
  683633953,
  1167513733,
  1167513732,
  1473289702,
  1493443035,
  1493443034,
  1493443036,
]);

const NON_STREET_HIGHWAYS = new Set([
  "footway",
  "path",
  "pedestrian",
  "steps",
  "cycleway",
  "track",
  "bridleway",
  "corridor",
  "construction",
  "proposed",
]);

const streetSampleCache = new WeakMap();

export function isStreetRespawnRoad(road, { allowService = false } = {}) {
  if (!road?.points || road.points.length < 2) return false;
  const hw = road.tags?.highway;
  if (!hw || isFootway(road) || NON_STREET_HIGHWAYS.has(hw)) return false;
  if (!allowService && hw === "service") return false;
  if (BOARDWALK_AND_PIER_IDS.has(road.id)) return false;
  if (
    road.tags?.bridge === "yes" ||
    isTruongTienSpan(road) ||
    road.tags?.name === "Cầu Phú Xuân"
  ) {
    return false;
  }
  return true;
}

function getEligibleRespawnRoads(roads) {
  if (!Array.isArray(roads) || roads.length === 0) return [];
  const publicStreets = roads.filter((r) => isStreetRespawnRoad(r, { allowService: false }));
  if (publicStreets.length > 0) return publicStreets;
  return roads.filter((r) => isStreetRespawnRoad(r, { allowService: true }));
}

function sampleStreetRoadPoints(roads, sampleSpacing = 22) {
  if (!Array.isArray(roads) || roads.length === 0) return [];
  let cached = streetSampleCache.get(roads);
  if (cached && cached.spacing === sampleSpacing) return cached.points;
  const eligible = getEligibleRespawnRoads(roads);
  const points = [];
  for (const road of eligible) {
    const pts = road.points;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      if (len < 1) continue;
      const heading = Math.atan2(dx, dz);
      const steps = Math.max(2, Math.ceil(len / sampleSpacing));
      for (let k = 1; k < steps; k++) {
        const t = k / steps;
        points.push({
          x: a.x + dx * t,
          z: a.z + dz * t,
          heading,
        });
      }
      if (len <= sampleSpacing * 0.6 && len >= 3) {
        points.push({
          x: (a.x + b.x) * 0.5,
          z: (a.z + b.z) * 0.5,
          heading,
        });
      }
    }
  }
  cached = { spacing: sampleSpacing, points };
  streetSampleCache.set(roads, cached);
  return points;
}

export function isStreetRespawnPointSafe(
  pt,
  {
    roads = null,
    riverRings = null,
    contains = null,
    groundAt = null,
    canStand = null,
    riverBuffer = 5.0,
    minY = null,
    maxY = null,
  } = {},
) {
  if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.z)) return false;
  if (typeof contains === "function" && !contains(pt.x, pt.z)) return false;
  if (
    Array.isArray(riverRings) &&
    riverRings.some((ring) => polyHits(pt, ring, riverBuffer))
  ) {
    return false;
  }
  const hasRoads = Array.isArray(roads) && roads.length > 0;
  if (hasRoads) {
    const eligible = getEligibleRespawnRoads(roads);
    if (eligible.length === 0) return false;
    let best = { distance: Infinity, road: null };
    for (const road of eligible) {
      const box = roadBox(road);
      const reach = roadWidth(road) / 2;
      if (
        pt.x < box.minX - reach ||
        pt.x > box.maxX + reach ||
        pt.z < box.minZ - reach ||
        pt.z > box.maxZ + reach
      ) {
        continue;
      }
      const hit = nearestPoint(pt, road.points);
      if (hit.distance < best.distance) {
        best = { ...hit, road };
      }
    }
    if (!best.road) return false;
    const maxOffset = Math.max(0.35, roadWidth(best.road) / 2 - 0.9);
    if (best.distance > maxOffset) return false;
  }

  const gy = typeof groundAt === "function" ? groundAt(pt.x, pt.z) : 0.25;
  const effMinY = Number.isFinite(minY) ? minY : hasRoads ? 0.1 : -0.5;
  const effMaxY = Number.isFinite(maxY) ? maxY : hasRoads ? 1.25 : 1.35;
  if (!Number.isFinite(gy) || gy < effMinY || gy > effMaxY) return false;

  if (typeof canStand === "function") {
    if (!canStand(pt.x, pt.z, gy)) return false;
    const offsets = [
      [0.45, 0],
      [-0.45, 0],
      [0, 0.45],
      [0, -0.45],
    ];
    for (let i = 0; i < offsets.length; i++) {
      const [dx, dz] = offsets[i];
      if (!canStand(pt.x + dx, pt.z + dz, gy)) return false;
    }
  }
  return true;
}

export function resolveStreetRespawnPoint({
  x = 0,
  z = 0,
  heading = 0,
  roads = null,
  riverRings = null,
  contains = null,
  groundAt = null,
  canStand = null,
  extraAnchors = [],
  sampleSpacing = 22,
} = {}) {
  const px = Number.isFinite(x) ? x : 0;
  const pz = Number.isFinite(z) ? z : 0;
  const safeHeading = Number.isFinite(heading) ? heading : 0;

  const anchors = [];
  if (Array.isArray(extraAnchors)) {
    for (const pt of extraAnchors) {
      if (pt && Number.isFinite(pt.x) && Number.isFinite(pt.z)) {
        anchors.push({
          x: pt.x,
          z: pt.z,
          heading: Number.isFinite(pt.heading) ? pt.heading : safeHeading,
        });
      }
    }
  }

  const roadSamples = sampleStreetRoadPoints(roads, sampleSpacing);
  const rawCandidates = [...anchors, ...roadSamples];
  rawCandidates.sort((a, b) => {
    const da = (a.x - px) ** 2 + (a.z - pz) ** 2;
    const db = (b.x - px) ** 2 + (b.z - pz) ** 2;
    return da - db;
  });

  const checkOpts = { roads, riverRings, contains, groundAt, canStand };
  for (let i = 0; i < rawCandidates.length; i++) {
    const candidate = rawCandidates[i];
    if (isStreetRespawnPointSafe(candidate, checkOpts)) {
      const gy = typeof groundAt === "function" ? groundAt(candidate.x, candidate.z) : 0.25;
      return {
        x: candidate.x,
        z: candidate.z,
        y: Number.isFinite(gy) ? gy : 0.25,
        heading: Number.isFinite(candidate.heading) ? candidate.heading : safeHeading,
      };
    }
  }

  const fallback = anchors[0] || { x: px, z: pz, heading: safeHeading };
  const gy = typeof groundAt === "function" ? groundAt(fallback.x, fallback.z) : 0.25;
  return {
    x: fallback.x,
    z: fallback.z,
    y: Number.isFinite(gy) ? gy : 0.25,
    heading: Number.isFinite(fallback.heading) ? fallback.heading : safeHeading,
  };
}
