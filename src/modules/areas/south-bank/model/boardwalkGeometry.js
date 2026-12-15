import { nearestPoint } from "../../../../core/shared/geography/geometry.js";
import { BOARDWALK_Y } from "../../../../core/world/roadSurface.js";

export const LATERAL_BRIDGE_IDS = [1473289702, 1493443035, 1493443034, 1493443036];

// Seamless riverside extension from east end of OSM 683633953 ([1082.6, -1099.7]),
// continuing along the south riverbank edge cleanly underneath Cầu Tràng Tiền (s ~ 358)
// into Công viên 3 Tháng 2 waterfront.
export const BOARDWALK_EXTENSION_POINTS = [
  { x: 1093.0, z: -1109.5 },
  { x: 1140.0, z: -1152.0 },
  { x: 1195.0, z: -1202.0 },
  { x: 1242.0, z: -1245.5 },
  { x: 1255.0, z: -1264.0 },
  { x: 1264.5, z: -1275.5 },
  { x: 1275.0, z: -1286.5 },
  { x: 1296.0, z: -1305.5 },
  { x: 1320.0, z: -1328.0 },
  { x: 1344.0, z: -1350.0 },
];

// Lateral wooden connecting bridges linking extended Cầu Gỗ Lim to the south-bank promenade
export const UNDER_BRIDGE_LATERAL_BRIDGES = [
  {
    id: "ext-lat-diem-phung-thi",
    points: [
      { x: 1195.0, z: -1202.0 },
      { x: 1210.5, z: -1188.0 },
    ],
  },
  {
    id: "ext-lat-truong-tien-west",
    points: [
      { x: 1255.0, z: -1264.0 },
      { x: 1269.5, z: -1251.5 },
    ],
  },
  {
    id: "ext-lat-truong-tien-east",
    points: [
      { x: 1283.5, z: -1294.0 },
      { x: 1297.0, z: -1280.5 },
    ],
  },
  {
    id: "ext-lat-cong-vien-32",
    points: [
      { x: 1320.0, z: -1328.0 },
      { x: 1334.0, z: -1314.5 },
    ],
  },
];

export function lateralBridgeHeight(road, index, mainPoints) {
  if (!road?.points?.length || !mainPoints?.length) return 0.26;
  const pts = road.points;
  const d0 = nearestPoint(pts[0], mainPoints).distance;
  const d1 = nearestPoint(pts.at(-1), mainPoints).distance;
  const startAtBoardwalk = d0 <= d1;
  let total = 0;
  let dist = 0;
  for (let i = 1; i < pts.length; i++) {
    const seg = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    total += seg;
    if (i <= index) dist += seg;
  }
  const t = dist / (total || 1);
  const ratio = startAtBoardwalk ? 1 - t : t;
  return 0.26 + (BOARDWALK_Y - 0.26) * ratio;
}

export function stitchMainBoardwalk(roads) {
  const segA = roads.find((r) => r.id === 683633953);
  const segB = roads.find((r) => r.id === 1167513733);
  const segC = roads.find((r) => r.id === 1167513732);
  if (!segA || !segB || !segC) return [];
  const extEastToWest = BOARDWALK_EXTENSION_POINTS.slice().reverse();
  return [
    ...extEastToWest,
    ...segA.points,
    ...segB.points.slice(1),
    ...segC.points.slice(1),
  ].map((p) => ({ x: p.x, z: p.z, y: BOARDWALK_Y }));
}
