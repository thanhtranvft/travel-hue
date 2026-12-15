import {
  TRUONG_TIEN_WALK_LIFT,
  truongTienElevation,
} from "../../../../core/world/roadSurface.js";

export const TRUONG_TIEN_SPANS = 6;
export const TRUONG_TIEN_ARCH_COUNT = 12;
export const TRUONG_TIEN_PIER_COUNT = 5;
export const TRUONG_TIEN_TRUSS_START_S = 12;
export const TRUONG_TIEN_TRUSS_END_S = 397;
export const TRUONG_TIEN_ROAD_HALF = 6.8;
export const TRUONG_TIEN_TRUSS_HALF = 7.18;
export const TRUONG_TIEN_WALK_INNER = 7.42;
export const TRUONG_TIEN_WALK_OUTER = 9.65;
export const TRUONG_TIEN_BALCONY_OUTER = 11.05;

export const BALCONY_HALF_LEN = 4.6;

export function truongTienMetrics(road) {
  if (!road?.points?.length) return null;
  const a = road.points[0];
  const b = road.points[road.points.length - 1];
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const length = Math.hypot(dx, dz) || 1;
  const tx = dx / length;
  const tz = dz / length;
  const nx = -tz;
  const nz = tx;
  const spanLen =
    (TRUONG_TIEN_TRUSS_END_S - TRUONG_TIEN_TRUSS_START_S) / TRUONG_TIEN_SPANS;
  const pierStations = [];
  for (let i = 1; i <= TRUONG_TIEN_PIER_COUNT; i++) {
    pierStations.push(TRUONG_TIEN_TRUSS_START_S + i * spanLen);
  }
  return { a, b, dx, dz, length, tx, tz, nx, nz, spanLen, pierStations };
}

export function truongTienDeckQuery(road, x, z) {
  const m = truongTienMetrics(road);
  if (!m) return { onBridge: false };
  const rx = x - m.a.x;
  const rz = z - m.a.z;
  const along = rx * m.tx + rz * m.tz;
  const t = Math.max(0, Math.min(1, along / m.length));
  const pMid = road.points.length > 2 ? road.points[1] : null;
  const midLat = pMid
    ? (pMid.x - m.a.x) * m.nx + (pMid.z - m.a.z) * m.nz
    : 0;
  const latShift = 4 * t * (1 - t) * midLat;
  const lat = rx * m.nx + rz * m.nz - latShift;
  const absLat = Math.abs(lat);
  if (along < -1.5 || along > m.length + 1.5 || absLat > 12.2) {
    return { onBridge: false };
  }
  const baseY = truongTienElevation(t);
  const inTrussZone =
    along >= TRUONG_TIEN_TRUSS_START_S && along <= TRUONG_TIEN_TRUSS_END_S;

  if (!inTrussZone) {
    const allowed = absLat <= 9.6;
    const isSidewalk = absLat >= TRUONG_TIEN_WALK_INNER - 0.1;
    return {
      onBridge: true,
      allowed,
      deckY:
        baseY + (isSidewalk ? TRUONG_TIEN_WALK_LIFT + 0.008 : 0.018),
      along,
      lat,
    };
  }

  // Inside 6-span truss corridor: separate roadway vs 2 outer walkways + 5 balcony pairs
  if (absLat <= TRUONG_TIEN_ROAD_HALF - 0.12) {
    return { onBridge: true, allowed: true, deckY: baseY + 0.018, along, lat };
  }
  // Physical barrier along the left/right steel truss lines
  if (absLat < TRUONG_TIEN_WALK_INNER - 0.05) {
    return { onBridge: true, allowed: false, deckY: baseY + 0.018, along, lat };
  }
  const nearPier = m.pierStations.find(
    (ps) => Math.abs(along - ps) <= BALCONY_HALF_LEN,
  );
  let outerLimit = TRUONG_TIEN_WALK_OUTER - 0.16;
  if (nearPier !== undefined) {
    const taper = Math.max(
      0,
      1 - Math.abs(along - nearPier) / BALCONY_HALF_LEN,
    );
    const balconyExtend = Math.min(1, taper * 2.2);
    outerLimit =
      TRUONG_TIEN_WALK_OUTER -
      0.16 +
      (TRUONG_TIEN_BALCONY_OUTER - TRUONG_TIEN_WALK_OUTER) * balconyExtend;
  }
  const allowed = absLat <= outerLimit;
  return {
    onBridge: true,
    allowed,
    deckY: baseY + TRUONG_TIEN_WALK_LIFT + 0.008,
    along,
    lat,
  };
}
