import { joinLines, project } from "../src/core/shared/geography/geometry.js";
import { resolveSiteAnchor } from "../src/core/shared/geography/siteAnchors.js";
import sitesData from "../src/data/world/sites.json" with { type: "json" };

const QUOC_HOC_EXTRA_LANDMARKS = [
  {
    id: "nghenh-luong-dinh",
    title: "Nghênh Lương Đình",
    ...project({ lat: 16.46479800528459, lon: 107.58139831689907 }),
    radius: 110,
  },
  {
    id: "phu-van-lau",
    title: "Phu Văn Lâu",
    ...project({ lat: 16.465502914711085, lon: 107.58089252961778 }),
    radius: 110,
  },
  {
    id: "ky-dai",
    title: "Kỳ Đài Huế",
    ...project({ lat: 16.46632905717507, lon: 107.58027070092146 }),
    radius: 120,
  },
  { id: "firefly-park", title: "Công viên Cây Đom Đóm", x: 635, z: -565, radius: 165 },
  { id: "fountain-park", title: "Công viên Đài Phun Nước", x: 690, z: -690, radius: 165 },
  { id: "phu-xuan-park-walk", title: "Vườn hoa & Đường dạo Cầu Phú Xuân", x: 805, z: -795, radius: 170 },
  { id: "ben-trang-cafe", title: "Bến Trăng Café & Bar", x: 265, z: -415, radius: 160 },
  { id: "museum-parking", title: "Bãi đỗ xe Bảo tàng Hồ Chí Minh", x: 280, z: -395, radius: 160 },
  { id: "cay-si-cafe", title: "Quán Café Cây Si", x: 260, z: -435, radius: 160 },
];

export function buildAreaRecord(area, data) {
  const pointsOf = (feature) =>
    (feature?.geometry || [])
      .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon))
      .map(project);
  const elements = data?.elements || [];
  const byId = new Map(elements.map((e) => [e.id, e]));
  const roads = elements
    .filter(
      (f) =>
        f.type === "way" &&
        f.tags?.highway &&
        f.geometry?.length > 1 &&
        !["steps", "construction", "proposed"].includes(f.tags.highway),
    )
    .map((f) => ({ ...f, points: pointsOf(f) }));
  const riverFeature = elements.find((f) => f.id === 2393612);
  const riverRings = riverFeature
    ? riverFeature.type === "way"
      ? [pointsOf(riverFeature)]
      : joinLines(
          (riverFeature.members || [])
            .filter((m) => m.role === "outer" && m.geometry)
            .map(pointsOf),
        )
    : [];

  const landmarks = [];
  const seenIds = new Set();
  for (const site of sitesData.sites || []) {
    const feature = byId.get(site.osm);
    if (!feature) continue;
    const rings =
      feature.type === "way"
        ? [pointsOf(feature)]
        : feature.type === "relation"
          ? joinLines(
              (feature.members || [])
                .filter((m) => m.geometry)
                .map(pointsOf),
            )
          : [];
    const anchor = resolveSiteAnchor(feature, rings, elements, []);
    const pt = anchor?.point;
    if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.z)) continue;
    const isArea = anchor?.confidence === "area-only";
    landmarks.push({
      id: site.id,
      title: site.title,
      x: Number(pt.x.toFixed(2)),
      z: Number(pt.z.toFixed(2)),
      radius: isArea ? 155 : 120,
    });
    seenIds.add(site.id);
  }

  if (area.id === "quoc-hoc") {
    for (const extra of QUOC_HOC_EXTRA_LANDMARKS) {
      if (seenIds.has(extra.id)) continue;
      landmarks.push({ ...extra });
      seenIds.add(extra.id);
    }
  }

  const youthSite = landmarks.find((l) => l.id === "youth-center");
  const youthCenter = youthSite
    ? { x: youthSite.x, z: youthSite.z }
    : area.id === "quoc-hoc"
      ? { x: 449, z: -311 }
      : null;

  const combatBuildings=elements.filter(f=>f.tags?.building && f.geometry?.length>2).map(pointsOf);
  const combatBarriers=elements.filter(f=>['wall','fence','railing'].includes(f.tags?.barrier)&&f.geometry?.length>1).map(pointsOf);
  const combatParks=elements.filter(f=>f.tags?.leisure==='park'&&f.geometry?.length>2).map(pointsOf);
  return { ...area, region: data.region, roads, riverRings, landmarks, youthCenter, combatBuildings, combatBarriers, combatParks };
}

export function buildAreasMap(catalog, osmById) {
  const areas = new Map();
  for (const area of catalog.areas.items.filter(
    (a) => a.enabled !== false && a.disabled !== true,
  )) {
    if (!/^[a-z0-9-]+$/.test(area.id)) throw new Error("Invalid area id");
    const data = osmById instanceof Map ? osmById.get(area.id) : osmById?.[area.id];
    if (!data) continue;
    areas.set(area.id, buildAreaRecord(area, data));
  }
  return areas;
}
