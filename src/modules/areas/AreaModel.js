import { enabledAreas, areaIsEnabled } from "../../app/catalog.js";
import siteCatalog from "../../data/world/sites.json" with { type: "json" };
import {
  principalCenter,
  resolveSiteAnchor,
} from "../../core/shared/geography/siteAnchors.js";
import {
  project,
  joinLines,
  nearestPoint,
  insideBoxed,
} from "../../core/shared/geography/geometry.js";
import { ensureAreaViewModules } from "./areaViewModules.js";

const loaders = {
  "quoc-hoc": () =>
    import("./quoc-hoc/index.js").then((module) => module.loadModel()),
  "south-bank": () =>
    import("./south-bank/index.js").then((module) => module.loadModel()),
  "truong-tien": () =>
    import("./truong-tien/index.js").then((module) => module.loadModel()),
  "north-bank": () =>
    import("./north-bank/index.js").then((module) => module.loadModel()),
  "imperial-city": () =>
    import("./imperial-city/index.js").then((module) => module.loadModel()),
  "nguyen-chi-dieu": () =>
    import("./nguyen-chi-dieu/index.js").then((module) => module.loadModel()),
  "quang-trung": () =>
    import("./quang-trung/index.js").then((module) => module.loadModel()),
};
export const geoDistricts = enabledAreas;
export let features = [],
  roads = [],
  mainRoads = [],
  river = [],
  sites = [],
  mappedSignals = [],
  corridorCrossings = [],
  attribution = {},
  currentRegion = null;

let featureById = new Map();
const preparedRegions = new Map();
const pendingRegions = new Map();

export const byId = (id) => featureById.get(id);
export const pointsOf = (feature) =>
  (feature?.geometry || [])
    .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon))
    .map(project);
export function ringsOf(feature) {
  if (!feature) return [];
  return feature.type === "way"
    ? [pointsOf(feature)]
    : joinLines(
        (feature.members || [])
          .filter((m) => m.role === "outer" && m.geometry)
          .map(pointsOf),
      );
}
export const centroid = (feature) =>
  feature.type === "node"
    ? project(feature)
    : principalCenter(ringsOf(feature));
export const boardwalkWayIds = [1167513732, 1167513733, 683633953];
export const intersection = {
  ...project({ lat: 16.4639209, lon: 107.5866524 }),
  lat: 16.4639209,
  lon: 107.5866524,
  sourceWay: 39420686,
};
export const leLoiTruongTienJunction = {
  x: 1338.200907058125,
  z: -1210.5944864450046,
};
const regionPathCache = new WeakMap();
export function regionContains(region, x, z) {
  if (!region) return true;
  let cached = regionPathCache.get(region);
  if (!cached) {
    const raw = Array.isArray(region.path) ? region.path : [];
    const len = raw.length;
    const xs = new Float64Array(len);
    const zs = new Float64Array(len);
    for (let i = 0; i < len; i++) {
      xs[i] = raw[i][0];
      zs[i] = raw[i][1];
    }
    const r = Number(region.radius) || 0;
    cached = { len, xs, zs, r, rSq: r * r };
    regionPathCache.set(region, cached);
  }
  const { len, xs, zs, r, rSq } = cached;
  if (len > 0) {
    for (let i = 1; i < len; i++) {
      const ax = xs[i - 1];
      const az = zs[i - 1];
      const bx = xs[i];
      const bz = zs[i];
      const minX = (ax < bx ? ax : bx) - r;
      const maxX = (ax > bx ? ax : bx) + r;
      if (x < minX || x > maxX) continue;
      const minZ = (az < bz ? az : bz) - r;
      const maxZ = (az > bz ? az : bz) + r;
      if (z < minZ || z > maxZ) continue;
      const dx = bx - ax;
      const dz = bz - az;
      const lenSq = dx * dx + dz * dz || 1;
      let t = ((x - ax) * dx + (z - az) * dz) / lenSq;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      const ex = ax + t * dx - x;
      const ez = az + t * dz - z;
      if (ex * ex + ez * ez <= rSq) return true;
    }
  }
  if (Array.isArray(region.extensions) && region.extensions.length > 0) {
    const p = { x, z };
    for (let i = 0; i < region.extensions.length; i++) {
      if (insideBoxed(p, region.extensions[i])) return true;
    }
  }
  return false;
}

function applyPreparedRegion(snapshot) {
  features = snapshot.features;
  featureById = snapshot.featureById;
  currentRegion = snapshot.currentRegion;
  attribution = snapshot.attribution;
  roads = snapshot.roads;
  mainRoads = snapshot.mainRoads;
  river = snapshot.river;
  sites = snapshot.sites;
  mappedSignals = snapshot.mappedSignals;
  corridorCrossings = snapshot.corridorCrossings;
  return currentRegion;
}

export async function loadGeography(id) {
  if (!loaders[id] || !areaIsEnabled(id))
    throw new Error(`Khu vực chưa được bật: ${id}`);
  if (preparedRegions.has(id)) {
    await ensureAreaViewModules(id);
    return applyPreparedRegion(preparedRegions.get(id));
  }
  if (pendingRegions.has(id)) {
    const [snapshot] = await Promise.all([
      pendingRegions.get(id),
      ensureAreaViewModules(id),
    ]);
    return applyPreparedRegion(snapshot);
  }
  const buildPromise = (async () => {
    const [{ default: data }] = await Promise.all([
      loaders[id](),
      ensureAreaViewModules(id),
    ]);
    const nextFeatures = data.elements;
    const nextFeatureById = new Map();
    for (const f of nextFeatures) nextFeatureById.set(f.id, f);
    const findById = (fid) => nextFeatureById.get(fid);
    const nextRoads = nextFeatures
      .filter(
        (f) =>
          f.type === "way" &&
          f.tags?.highway &&
          f.geometry?.length > 1 &&
          !["steps", "construction", "proposed"].includes(f.tags.highway),
      )
      .map((f) => ({ ...f, points: pointsOf(f) }));
    const nextMainRoads = nextRoads.filter((r) =>
      [
        "Lê Lợi",
        "Hà Nội",
        "Trần Hưng Đạo",
        "Cầu Phú Xuân",
        "Cầu Trường Tiền",
        "Lê Duẩn",
        "Đống Đa",
        "Lý Thường Kiệt",
        "Hùng Vương",
        "Bùng binh Hùng Vương",
        "Lê Quý Đôn",
        "Nguyễn Huệ",
        "Nguyễn Khuyến",
      ].includes(r.tags.name),
    );
    const riverFeature = findById(2393612);
    const nextRiver = riverFeature ? ringsOf(riverFeature) : [];
    const leLoi = nextRoads.filter((r) => r.tags.name === "Lê Lợi");
    const dongDa = nextRoads.filter((r) => r.tags.name === "Đống Đa");
    const nguyenHue = nextRoads.filter((r) => r.tags.name === "Nguyễn Huệ");
    const frontageRoads = leLoi.length
      ? leLoi
      : dongDa.length
        ? dongDa
        : nguyenHue.length
          ? nguyenHue
          : nextMainRoads;
    const nextSites = siteCatalog.sites.flatMap((site) => {
      const feature = findById(site.osm);
      if (!feature) return [];
      const center = centroid(feature),
        anchor = resolveSiteAnchor(
          feature,
          ringsOf(feature),
          data.entrances,
          ["school", "government", "hospital"].includes(site.kind)
            ? frontageRoads.map((r) => r.points)
            : [],
        );
      return [
        {
          ...site,
          feature,
          center,
          sign: anchor.point,
          anchor,
          source: `https://www.openstreetmap.org/${feature.type}/${feature.id}`,
          anchorSource: `https://www.openstreetmap.org/${anchor.sourceType}/${anchor.sourceId}`,
        },
      ];
    });
    const nextMappedSignals = data.entrances
      .filter((e) => e.type === "node" && e.tags?.highway === "traffic_signals")
      .map((n) => ({ ...project(n), osm: n.id }));
    const findCrossings = (mains, names) =>
      names.flatMap((name) => {
        for (const road of nextRoads.filter((r) => r.tags.name === name))
          for (const point of road.points)
            for (const main of mains)
              if (
                main.points.some(
                  (p) => Math.hypot(p.x - point.x, p.z - point.z) < 0.1,
                )
              )
                return [
                  {
                    name,
                    point,
                    roadId: road.id,
                    mainId: main.id,
                    heading: nearestPoint(point, main.points).heading,
                  },
                ];
        return [];
      });
    const nextCorridorCrossings = [
      ...findCrossings(leLoi, ["Phan Bội Châu", "Nguyễn Trường Tộ", "Lê Lai", "Hà Nội"]),
      ...findCrossings(dongDa, ["Lý Thường Kiệt", "Bùng binh Hùng Vương"]),
      ...findCrossings(nguyenHue, ["Nguyễn Khuyến"]),
    ];
    const snapshot = {
      features: nextFeatures,
      featureById: nextFeatureById,
      currentRegion: data.region,
      attribution: { source: data.source, retrievedAt: data.retrievedAt },
      roads: nextRoads,
      mainRoads: nextMainRoads,
      river: nextRiver,
      sites: nextSites,
      mappedSignals: nextMappedSignals,
      corridorCrossings: nextCorridorCrossings,
    };
    preparedRegions.set(id, snapshot);
    pendingRegions.delete(id);
    return snapshot;
  })().catch((err) => {
    pendingRegions.delete(id);
    throw err;
  });
  pendingRegions.set(id, buildPromise);
  const snapshot = await buildPromise;
  return applyPreparedRegion(snapshot);
}
