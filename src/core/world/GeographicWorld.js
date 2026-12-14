import * as THREE from "three";
import { CaHueBoats } from "./CaHueBoats.js";
import { AmbientSwanBoats } from "./AmbientSwanBoats.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  loadSharedModel,
  markSharedResource,
} from "../shared/resources/sceneResources.js";
import {
  getFeatures,
  getRoads,
  getMainRoads,
  getRiver,
  getSites,
  getPointsOf,
  getRingsOf,
  getCentroid,
  getById,
  getBoardwalkWayIds,
  getMappedSignals,
  getCorridorCrossings,
} from "../shared/geography/activeGeography.js";
import { intersection } from "../shared/geography/map.js";
import { inside, nearestPoint, nearestSegmentPoint, project } from "../shared/geography/geometry.js";
import { appendTrailPoint, renderAreaMap } from "./minimap.js";
import { addStreetDetails } from "./StreetDetails.js";
import { addIntersectionDirectionSigns } from "./IntersectionSigns.js";
import { onOtherCarriageway, roadsidePoint } from "./streetPlacement.js";
import { isFootway, roadWidth } from "./roadProfile.js";
import {
  BOARDWALK_Y,
  roadSurfaceHeight,
  TRUONG_TIEN_ID,
  TRUONG_TIEN_SIDEWALK_IDS,
} from "./roadSurface.js";
import {
  railSegments,
  hitsRail,
} from "../../modules/areas/south-bank/view/BoardwalkRails.js";
import { LivingGrass, riverMaterial } from "./LivingLandscape.js";
import {
  createPoeticSky,
  POETIC_BG_COLOR,
  POETIC_HORIZON_COLOR,
} from "./PoeticSky.js";
import { placeTrafficSignal } from "./TrafficSignalPlacement.js";
import { PedestrianLife } from "./PedestrianLife.js";
import { routeTrafficSign, civicPlaqueBoard, mountSignPanel } from "./TrafficBoard.js";
import { buildingFrontage } from "./BuildingFrontage.js";
import {
  createCampusWalls,
  hitsCampusWall,
} from "../shared/architecture/CampusWalls.js";
import { PropertyEnclosures } from "./PropertyEnclosures.js";
import { campusWallIndex, nearbyWalls } from "./CampusWallIndex.js";
import { regionContains } from "../../modules/areas/AreaModel.js";
import { getAreaViewModules } from "../../modules/areas/areaViewModules.js";
export { roadWidth } from "./roadProfile.js";
import {
  applyWorldPlanarUVs,
  createManicuredLawnMaterial,
} from "./turfTextures.js";
import { surfaceTexture } from "./surfaceTextures.js";
import { box, mat } from "../shared/architecture/shared.js";
import { beam } from "../shared/architecture/architecture.js";
import {
  corridorStyles,
  siteForBuilding,
  decorateCorridorBuilding,
} from "../shared/architecture/CorridorArchitecture.js";

const CUSTOM_LANDMARK_BUILDING_IDS = new Set([
  732304130,
  732304131,
  1416873568,
  732304133,
  732304134,
  732304135,
  732304136,
  732304137,
  732304138,
  749331141,
  732320417,
  732309927,
  1172894102,
  1174028275,
  1174028276,
  1174028274,
  239566031,
  239972926,
  354775345,
  240252008,
  1210477658,
  942532232,
  942532233,
  942532235,
]);

const QUOC_HOC_SUPPRESSED_ROAD_IDS = new Set([
  656794242,
  1473477097,
  1473477098,
]);

const YOUTH_CENTER_LEGACY_SHED_IDS = new Set([695775618, 695775619]);

const QUANG_TRUNG_SUPPRESSED_ROAD_IDS = new Set([
  1416699224,
  1572355191,
  895576841,
]);

const SKIPPED_BOARD_SITE_IDS = new Set([
  "truong-tien",
  "quoc-hoc",
  "vincom-hue",
  "benh-vien-rhm-hue",
  "nha-tho-dong-chua-cuu-the",
  "youth-center",
  "ubnd",
  "ho-chi-minh-museum",
  "hue-cit",
  "hospital",
]);

function nextPaintFrame() {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => setTimeout(resolve, 0));
    } else {
      setTimeout(resolve, 0);
    }
  });
}

function isQuangTrungEastPrecinctBuilding(center, quangTrungCampuses) {
  const gate = quangTrungCampuses?.["quang-trung"]?.gate;
  const h = quangTrungCampuses?.gateHeading;
  if (!gate || !Number.isFinite(h)) return false;
  const fx = -Math.sin(h);
  const fz = -Math.cos(h);
  const rx = -fz;
  const rz = fx;
  const dx = center.x - gate.x;
  const dz = center.z - gate.z;
  const side = dx * rx + dz * rz;
  const fwd = dx * fx + dz * fz;
  return side >= 37.5 && side <= 212.5 && fwd >= -2.5 && fwd <= 68.0;
}

export function ribbon(points, width, height = 0.23) {
  const vertices = [],
    indices = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i],
      before = points[Math.max(0, i - 1)],
      after = points[Math.min(points.length - 1, i + 1)],
      dx = after.x - before.x,
      dz = after.z - before.z,
      length = Math.hypot(dx, dz) || 1,
      nx = ((-dz / length) * width) / 2,
      nz = ((dx / length) * width) / 2,
      y = typeof height === "function" ? height(i) : height;
    vertices.push(p.x + nx, y, p.z + nz, p.x - nx, y, p.z - nz);
    if (i) {
      const a = (i - 1) * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(vertices, 3),
  );
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
function polygonGeometry(points, height = 0) {
  const shape = new THREE.Shape(
    points.map((p) => new THREE.Vector2(p.x, -p.z)),
  );
  const g = height
    ? new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false })
    : new THREE.ShapeGeometry(shape);
  g.rotateX(-Math.PI / 2);
  return g;
}
function board(title, subtitle, compact = false) {
  const width = compact ? 512 : 1024;
  const height = compact ? 128 : 256;
  const s = compact ? 0.5 : 1;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#143c35";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = "#dfc78c";
  ctx.lineWidth = 9 * s;
  ctx.strokeRect(12 * s, 12 * s, 1000 * s, 232 * s);
  ctx.textAlign = "center";
  ctx.fillStyle = "#fff0ce";
  let size = 64 * s;
  const minSize = 22 * s;
  do {
    ctx.font = `bold ${size--}px sans-serif`;
  } while (ctx.measureText(title).width > 960 * s && size > minSize);
  ctx.fillText(title, width / 2, 115 * s);
  ctx.font = `${32 * s}px sans-serif`;
  ctx.fillStyle = "#c9ddcd";
  ctx.fillText(subtitle, width / 2, 182 * s);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = compact ? 2 : 4;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(7, 1.75),
    new THREE.MeshStandardMaterial({
      map: texture,
      side: THREE.DoubleSide,
      roughness: 0.9,
    }),
  );
  return mountSignPanel(mesh, 3, [-2.7, 2.7], "#4e5c50");
}
let cachedFacadeTexture = null;
function facade() {
  if (cachedFacadeTexture) return cachedFacadeTexture;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#e2d9bf";
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = "#ada38d";
  ctx.fillRect(0, 232, 256, 6);
  for (const x of [24, 152]) {
    ctx.fillStyle = "#eee8d5";
    ctx.fillRect(x - 5, 40, 85, 151);
    ctx.fillStyle = "#52706d";
    ctx.fillRect(x, 47, 75, 130);
    ctx.strokeStyle = "#acbaa6";
    ctx.lineWidth = 3;
    ctx.strokeRect(x, 47, 75, 130);
    ctx.beginPath();
    ctx.moveTo(x + 37, 47);
    ctx.lineTo(x + 37, 177);
    ctx.moveTo(x, 89);
    ctx.lineTo(x + 75, 89);
    ctx.stroke();
    ctx.fillStyle = "#c4b59a";
    ctx.fillRect(x - 8, 182, 91, 9);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.repeat.set(0.16, 0.26);
  markSharedResource(texture);
  cachedFacadeTexture = texture;
  return texture;
}
export class GeographicWorld {
  constructor(scene) {
    this.scene = scene;
    this.landmarks = new Map();
    this.cameraObstacles = [];
    this.treePositions = [];
    this.buildingPolygons = [];
    this.areaLabels = [];
    this.cafeSpots = [];
    this.venues = getFeatures()
      .filter(
        (f) =>
          f.type === "node" && ["restaurant", "cafe"].includes(f.tags?.amenity),
      )
      .map((f) => ({
        id: `osm-${f.id}`,
        title: f.tags.name || "Quán ăn",
        ...getCentroid(f),
      }));
    this.roadSegments = [];
    this.roadGrid = new Map();
    this.trail = [];
    this.staticMapCache = {};
    this.bounds = { minX: -350, maxX: 1700, minZ: -1900, maxZ: 200 };
    this._segHit = { x: 0, z: 0, t: 0, distance: 0, dx: 0, dz: 0 };
  }
  build() {
    const ctx = this._prepareBuildContext();
    this._buildTerrainAndWater(ctx);
    this._buildParksAndRoads(ctx);
    this._buildGenericBuildings(ctx);
    this._buildSitesAndLandmarks(ctx);
    this._buildSignalsAndGreenery(ctx);
    this._buildDetailsAndLighting(ctx);
  }
  async buildAsync(onProgress) {
    onProgress?.("Chuẩn bị bản đồ Huế…", 10);
    const ctx = this._prepareBuildContext();
    if (this.disposed) return false;
    await nextPaintFrame();

    onProgress?.("Dựng mặt đất & sông Hương…", 24);
    this._buildTerrainAndWater(ctx);
    if (this.disposed) return false;
    await nextPaintFrame();

    onProgress?.("Dựng đường phố & công viên…", 42);
    this._buildParksAndRoads(ctx);
    if (this.disposed) return false;
    await nextPaintFrame();

    onProgress?.("Dựng kiến trúc khu vực…", 58);
    this._buildGenericBuildings(ctx);
    if (this.disposed) return false;
    await nextPaintFrame();

    onProgress?.("Dựng địa danh & trường học…", 74);
    this._buildSitesAndLandmarks(ctx);
    if (this.disposed) return false;
    await nextPaintFrame();

    onProgress?.("Bố trí cây xanh & tường rào…", 88);
    this._buildSignalsAndGreenery(ctx);
    if (this.disposed) return false;
    await nextPaintFrame();

    onProgress?.("Hoàn thiện cảnh quan & ánh sáng…", 95);
    this._buildDetailsAndLighting(ctx);
    return !this.disposed;
  }
  _prepareBuildContext() {
    const regionId = this.region?.id || "quoc-hoc";
    const mods = getAreaViewModules(regionId);
    this._areaMods = mods;
    const activeFeatures = getFeatures();
    const activeRoads = getRoads();
    const activeMainRoads = getMainRoads();
    const activeRiver = getRiver();
    const activeSites = getSites();
    const activeBoardwalkWayIds = getBoardwalkWayIds();
    const activeMappedSignals = getMappedSignals();
    const activeCorridorCrossings = getCorridorCrossings();

    this.trail = [];
    this.staticMapCache = {};
    this.cafeSpots = [];
    if (this.region) this.bounds = { ...this.region.bounds };
    this.loadedFeatureCount = activeFeatures.length;
    this.venues = activeFeatures
      .filter(
        (f) =>
          f.type === "node" && ["restaurant", "cafe"].includes(f.tags?.amenity),
      )
      .map((f) => ({
        id: `osm-${f.id}`,
        title: f.tags.name || "Quán ăn",
        ...getCentroid(f),
      }));

    const quocHocSite = activeSites.find((s) => s.id === "quoc-hoc");
    let quocHocClosest = null;
    if (quocHocSite) {
      quocHocClosest = activeMainRoads
        .map((r) => nearestPoint(quocHocSite.sign, r.points))
        .sort((a, b) => a.distance - b.distance)[0];
    }
    const quocHocHeading =
      quocHocSite && quocHocClosest
        ? Math.atan2(
            quocHocClosest.x - quocHocSite.sign.x,
            quocHocClosest.z - quocHocSite.sign.z,
          )
        : 0;
    const qhCos = Math.cos(quocHocHeading);
    const qhSin = Math.sin(quocHocHeading);
    const isInsideBespokePark = (p) => {
      if (
        this.region?.id === "quang-trung" &&
        isQuangTrungEastPrecinctBuilding(p, mods.quangTrungCampuses)
      ) {
        return true;
      }
      if (!quocHocSite) return false;
      const dx = p.x - quocHocSite.center.x;
      const dz = p.z - quocHocSite.center.z;
      const lx = dx * qhCos - dz * qhSin;
      const lz = dx * qhSin + dz * qhCos;
      return lx >= -74 && lx <= 538 && lz >= -62 && lz <= 40.5;
    };
    const addMerged = (geometries, color) => {
      if (!geometries.length) return;
      const geometry = mergeGeometries(geometries),
        mesh = new THREE.Mesh(geometry, mat(color));
      mesh.material.side = THREE.DoubleSide;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      this.scene.add(mesh);
      geometries.forEach((g) => g.dispose());
    };
    return {
      mods,
      scene: this.scene,
      activeFeatures,
      activeRoads,
      activeMainRoads,
      activeRiver,
      activeSites,
      activeBoardwalkWayIds,
      activeMappedSignals,
      activeCorridorCrossings,
      isInsideBespokePark,
      addMerged,
    };
  }
  _buildTerrainAndWater(ctx) {
    const { scene, activeRiver } = ctx;
    const isMobile = Boolean(this.quality?.mobile);
    scene.background = new THREE.Color(POETIC_BG_COLOR);
    scene.fog = new THREE.Fog(POETIC_HORIZON_COLOR, 520, 2000);
    this.poeticSky = createPoeticSky({
      radius: 2300,
      mobile: isMobile,
    });
    scene.add(this.poeticSky.mesh);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(6500, 6500),
      createManicuredLawnMaterial(360, 360, { striped: false, rich: true }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.1;
    ground.receiveShadow = Boolean(this.quality?.shadows);
    ground.matrixAutoUpdate = false;
    ground.updateMatrix();
    scene.add(ground);
    const waterMaterial = riverMaterial({ mobile: isMobile });
    this.waterMaterial = waterMaterial;
    this.riverRings = activeRiver;
    for (const ring of activeRiver) {
      const water = new THREE.Mesh(polygonGeometry(ring), waterMaterial);
      water.position.y = 0.02;
      water.matrixAutoUpdate = false;
      water.updateMatrix();
      scene.add(water);
    }
  }
  _buildParksAndRoads(ctx) {
    const {
      mods,
      scene,
      activeFeatures,
      activeRoads,
      activeBoardwalkWayIds,
      isInsideBespokePark,
      addMerged,
    } = ctx;
    const boardwalkMod = mods.BoardwalkView;
    const lateralBridgeIds = boardwalkMod?.LATERAL_BRIDGE_IDS || [];

    this.parkPolygons = [];
    const parkGeos = [];
    const parkBorderGeos = [];
    for (const feature of activeFeatures.filter(
      (f) =>
        f.type === "way" &&
        f.geometry?.length > 3 &&
        (f.tags?.leisure === "park" || f.tags?.landuse === "grass"),
    )) {
      const pts = getPointsOf(feature);
      const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
      const cz = pts.reduce((s, p) => s + p.z, 0) / pts.length;
      if (isInsideBespokePark({ x: cx, z: cz }) || pts.some(isInsideBespokePark)) {
        continue;
      }
      this.parkPolygons.push({
        points: pts,
        minX: Math.min(...pts.map((p) => p.x)),
        maxX: Math.max(...pts.map((p) => p.x)),
        minZ: Math.min(...pts.map((p) => p.z)),
        maxZ: Math.max(...pts.map((p) => p.z)),
      });
      parkGeos.push(applyWorldPlanarUVs(polygonGeometry(pts), 14));
      if (pts.length >= 3) {
        parkBorderGeos.push(ribbon([...pts, pts[0]], 0.55, 0.12));
      }
    }
    if (parkGeos.length) {
      const mergedParks = new THREE.Mesh(
        mergeGeometries(parkGeos),
        createManicuredLawnMaterial(1, 1, { striped: true, rich: true }),
      );
      mergedParks.position.y = 0.08;
      mergedParks.receiveShadow = true;
      mergedParks.matrixAutoUpdate = false;
      mergedParks.updateMatrix();
      scene.add(mergedParks);
      parkGeos.forEach((g) => g.dispose());
    }
    if (parkBorderGeos.length) {
      const borderMesh = new THREE.Mesh(
        mergeGeometries(parkBorderGeos),
        mat("#366d29", 0.88),
      );
      borderMesh.receiveShadow = true;
      borderMesh.matrixAutoUpdate = false;
      borderMesh.updateMatrix();
      scene.add(borderMesh);
      parkBorderGeos.forEach((g) => g.dispose());
    }
    this.renderRoads = activeRoads.filter(
      (r) =>
        !(this.region?.id === "quang-trung" && QUANG_TRUNG_SUPPRESSED_ROAD_IDS.has(r.id)) &&
        !QUOC_HOC_SUPPRESSED_ROAD_IDS.has(r.id) &&
        r.points.some(
          (p) =>
            p.x >= this.bounds.minX &&
            p.x <= this.bounds.maxX &&
            p.z >= this.bounds.minZ &&
            p.z <= this.bounds.maxZ,
        ),
    );
    this.boardwalkMainPoints = boardwalkMod?.stitchMainBoardwalk
      ? boardwalkMod.stitchMainBoardwalk(activeRoads)
      : [];
    const customSurfaceIds = new Set([
      ...activeBoardwalkWayIds,
      ...lateralBridgeIds,
      TRUONG_TIEN_ID,
      ...TRUONG_TIEN_SIDEWALK_IDS,
      39420686,
      39419121,
      39453301,
      1167997489,
      1167997491,
    ]);
    const paved = [],
      walkways = [],
      sidewalks = [];
    for (const road of this.renderRoads) {
      const width = roadWidth(road),
        foot = ["footway", "path", "pedestrian"].includes(road.tags.highway);
      const height = (i) => this.roadHeight(road, i);
      const insideBespokeFootway =
        foot &&
        road.points.length >= 2 &&
        road.points.filter(isInsideBespokePark).length >= road.points.length / 2;
      if (
        !insideBespokeFootway &&
        !customSurfaceIds.has(road.id) &&
        road.tags.name !== "Cầu Phú Xuân"
      ) {
        (foot ? walkways : paved).push(ribbon(road.points, width, height));
      }
      if (
        !foot &&
        !road.tags.bridge &&
        !customSurfaceIds.has(road.id) &&
        road.tags.name !== "Cầu Phú Xuân"
      )
        sidewalks.push(
          ribbon(
            road.points,
            width +
              (road.tags?.name === "Đống Đa"
                ? 11
                : this.region?.id === "nguyen-chi-dieu"
                  ? 6
                  : 4),
            0.16,
          ),
        );
      for (let i = 1; i < road.points.length; i++)
        this.roadSegments.push({
          a: road.points[i - 1],
          b: road.points[i],
          width,
          road,
        });
    }
    for (const road of this.renderRoads)
      for (let i = 1; i < road.points.length; i++) {
        const a = road.points[i - 1],
          b = road.points[i],
          width = roadWidth(road) + 6,
          segment = { a, b, road, index: i };
        for (
          let x = Math.floor((Math.min(a.x, b.x) - width) / 64);
          x <= Math.floor((Math.max(a.x, b.x) + width) / 64);
          x++
        )
          for (
            let z = Math.floor((Math.min(a.z, b.z) - width) / 64);
            z <= Math.floor((Math.max(a.z, b.z) + width) / 64);
            z++
          ) {
            const key = `${x},${z}`;
            if (!this.roadGrid.has(key)) this.roadGrid.set(key, []);
            this.roadGrid.get(key).push(segment);
          }
      }
    addMerged(sidewalks, "#c9c1ad");
    addMerged(paved, "#414749");
    addMerged(walkways, "#b4a78b");
    this.truongTienRoad = activeRoads.find((r) => r.id === TRUONG_TIEN_ID) || null;
    mods.BridgeView?.addTruongTienBridge?.(this, this.truongTienRoad);
    mods.addPhuXuanBridge?.(this, activeRoads);
  }
  _buildGenericBuildings(ctx) {
    const {
      mods,
      scene,
      activeFeatures,
      activeMainRoads,
      activeSites,
      addMerged,
    } = ctx;
    const dongDaCustomIds = mods.DongDaCorridor?.DONG_DA_CUSTOM_BUILDING_IDS;
    const buildingGroups = [[], [], []],
      roofGroups = [];
    let rendered = 0;
    for (const feature of activeFeatures.filter(
      (f) => f.type === "way" && f.tags?.building && f.geometry?.length > 3,
    )) {
      const points = getPointsOf(feature),
        center = getCentroid(feature);
      if (
        center.x < this.bounds.minX ||
        center.x > this.bounds.maxX ||
        center.z < this.bounds.minZ ||
        center.z > this.bounds.maxZ
      )
        continue;
      if (
        !activeMainRoads.some(
          (r) => nearestPoint(center, r.points).distance < 135,
        )
      )
        continue;
      if (
        activeSites.some(
          (s) =>
            ["ngo-mon", "ky-dai"].includes(s.id) &&
            Math.hypot(s.center.x - center.x, s.center.z - center.z) < 30,
        )
      )
        continue;
      if (
        this.region?.id === "quang-trung" &&
        isQuangTrungEastPrecinctBuilding(center, mods.quangTrungCampuses)
      )
        continue;
      if (YOUTH_CENTER_LEGACY_SHED_IDS.has(feature.id))
        continue;
      if (
        this.region?.id === "nguyen-chi-dieu" &&
        dongDaCustomIds?.has(feature.id)
      ) {
        rendered++;
        continue;
      }
      if (CUSTOM_LANDMARK_BUILDING_IDS.has(feature.id)) {
        if (this.region?.id === "nguyen-chi-dieu" && feature.id === 732304130) {
          rendered++;
          continue;
        }
        this.buildingPolygons.push({
          points,
          minX: Math.min(...points.map((p) => p.x)),
          maxX: Math.max(...points.map((p) => p.x)),
          minZ: Math.min(...points.map((p) => p.z)),
          maxZ: Math.max(...points.map((p) => p.z)),
        });
        rendered++;
        continue;
      }
      const height =
        Number.parseFloat(feature.tags.height) ||
        Number(feature.tags["building:levels"] || 2) * 3.2;
      const institution = siteForBuilding(feature, points, activeSites, getRingsOf);
      if (institution) {
        const style = corridorStyles[institution.id];
        if (
          style &&
          ![
            "quoc-hoc-school",
            "hai-ba-trung",
            "nguyen-chi-dieu",
            "cao-thang",
            "vincom-hue",
            "youth-center",
            "ubnd",
            "ho-chi-minh-museum",
            "hue-cit",
          ].includes(institution.id)
        ) {
          const body = new THREE.Mesh(
            polygonGeometry(points, Math.min(45, height)),
            mat(style.wall),
          );
          body.position.y = 0.23;
          body.castShadow = body.receiveShadow = true;
          scene.add(
            body,
            decorateCorridorBuilding(
              points,
              Math.min(45, height),
              style,
              activeMainRoads.filter((r) =>
                ["Lê Lợi", "Đống Đa"].includes(r.tags.name),
              ),
            ),
          );
          this.cameraObstacles.push(body);
        }
        this.buildingPolygons.push({
          points,
          minX: Math.min(...points.map((p) => p.x)),
          maxX: Math.max(...points.map((p) => p.x)),
          minZ: Math.min(...points.map((p) => p.z)),
          maxZ: Math.max(...points.map((p) => p.z)),
        });
        rendered++;
        continue;
      }
      const geometry = polygonGeometry(points, Math.min(45, height));
      geometry.translate(0, 0.23, 0);
      const flat = geometry.index ? geometry.toNonIndexed() : geometry;
      for (const group of flat.groups) {
        const part = new THREE.BufferGeometry();
        for (const name of ["position", "normal", "uv"]) {
          const attr = flat.attributes[name];
          part.setAttribute(
            name,
            new THREE.BufferAttribute(
              attr.array.slice(
                group.start * attr.itemSize,
                (group.start + group.count) * attr.itemSize,
              ),
              attr.itemSize,
            ),
          );
        }
        (group.materialIndex === 1
          ? buildingGroups[feature.id % 3]
          : roofGroups
        ).push(part);
      }
      this.buildingPolygons.push({
        points,
        minX: Math.min(...points.map((p) => p.x)),
        maxX: Math.max(...points.map((p) => p.x)),
        minZ: Math.min(...points.map((p) => p.z)),
        maxZ: Math.max(...points.map((p) => p.z)),
      });
      rendered++;
    }
    const walls = facade();
    buildingGroups.forEach((geometries, i) => {
      if (!geometries.length) return;
      const material = mat(["#fff8e7", "#e3d2b0", "#cda285"][i]);
      material.map = walls;
      const mesh = new THREE.Mesh(mergeGeometries(geometries), material);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      scene.add(mesh);
      this.cameraObstacles.push(mesh);
      geometries.forEach((g) => g.dispose());
    });
    addMerged(roofGroups, "#927760");
    this.buildingCount = rendered;
  }
  _buildSitesAndLandmarks(ctx) {
    const { mods, scene, activeMainRoads, activeSites } = ctx;
    this.schoolGates = [];
    this.campusWallSegments = [];
    for (const site of activeSites) {
      if (site.kind === "school" && mods.createSchoolGate) {
        const gate = mods.createSchoolGate(site);
        if (gate) {
          gate.object.position.set(gate.placement.x, 0.17, gate.placement.z);
          gate.object.rotation.y = gate.placement.heading;
          scene.add(gate.object);
          this.schoolGates.push({ id: site.id, ...gate.placement });
          const extraGates = [];
          if (site.id === "quang-trung") {
            const h = gate.placement.heading;
            const fx = -Math.sin(h);
            const fz = -Math.cos(h);
            const rx = -fz;
            const rz = fx;
            extraGates.push({
              x: gate.placement.x + 37.2 * rx + 58.5 * fx,
              z: gate.placement.z + 37.2 * rz + 58.5 * fz,
              gap: 5.4,
            });
          }
          const walls = createCampusWalls(
            site,
            gate.placement,
            extraGates,
            this.renderRoads,
          );
          if (walls) {
            scene.add(walls.object);
            this.cameraObstacles.push(...walls.object.children);
            this.campusWallSegments.push(...walls.segments);
          }
          if (site.id === "quoc-hoc-school" && mods.QuocHocSchoolCampus) {
            this.quocHocCampus = new mods.QuocHocSchoolCampus(
              this,
              site,
              gate.placement,
            );
          } else if (site.id === "hai-ba-trung" && mods.HaiBaTrungSchoolCampus) {
            this.haiBaTrungCampus = new mods.HaiBaTrungSchoolCampus(
              this,
              site,
              gate.placement,
            );
          } else if (site.id === "nguyen-chi-dieu" && mods.NguyenChiDieuCampus) {
            this.nguyenChiDieuCampus = new mods.NguyenChiDieuCampus(
              this,
              site,
              gate.placement,
            );
          } else if (site.id === "cao-thang" && mods.CaoThangCampus) {
            this.caoThangCampus = new mods.CaoThangCampus(
              this,
              site,
              gate.placement,
            );
          } else if (site.id === "quang-trung" && mods.QuangTrungCampus) {
            this.quangTrungCampus = new mods.QuangTrungCampus(
              this,
              site,
              gate.placement,
            );
          }
        }
      }
      if (site.id === "vincom-hue" && mods.VincomPlazaHue) {
        this.vincomPlaza = new mods.VincomPlazaHue(this, site);
      } else if (site.id === "benh-vien-rhm-hue" && mods.BenhVienRhmHue) {
        this.benhVienRhmHue = new mods.BenhVienRhmHue(this, site);
      } else if (site.id === "nha-tho-dong-chua-cuu-the" && mods.DongChuaCuuTheChurch) {
        this.dongChuaCuuTheChurch = new mods.DongChuaCuuTheChurch(this, site);
      }
      if (
        !["bridge", "boardwalk", "school", "youth", "commercial"].includes(site.kind) &&
        !["benh-vien-rhm-hue", "ubnd", "ho-chi-minh-museum", "hue-cit", "hospital"].includes(site.id)
      ) {
        const frontage = buildingFrontage(site.sign, this.renderRoads);
        if (frontage) {
          const post = civicPlaqueBoard(site.title, site.address, 1.5);
          post.position.set(
            frontage.x,
            this.groundAt(frontage.x, frontage.z),
            frontage.z,
          );
          post.rotation.y = frontage.heading;
          scene.add(post);
        }
      }
      const isArea = site.anchor.kind === "area-label";
      const closest = activeMainRoads
        .map((r) => nearestPoint(site.sign, r.points))
        .sort((a, b) => a.distance - b.distance)[0];
      const siteHeading = closest
        ? Math.atan2(closest.x - site.sign.x, closest.z - site.sign.z)
        : 0;
      const skipBoard =
        site.kind === "school" ||
        site.kind === "station" ||
        SKIPPED_BOARD_SITE_IDS.has(site.id);
      if (!skipBoard) {
        const sign = board(
          site.title,
          isArea ? `${site.address} · khuôn viên` : site.address,
          false,
        );
        sign.position.set(site.sign.x, 0.23, site.sign.z);
        sign.rotation.y = siteHeading;
        if (isArea) {
          sign.children.slice(1).forEach((child) => (child.visible = false));
          const height =
            Number.parseFloat(site.feature.tags?.height) ||
            Number(site.feature.tags?.["building:levels"] || 3) * 3.2;
          sign.position.y = Math.min(45, height) + 2;
          sign.scale.setScalar(1.7);
          this.areaLabels.push(sign);
        }
        scene.add(sign);
      }
      const module = mods.landmarks?.find((m) => m.id === site.id);
      this.landmarks.set(site.id, {
        id: site.id,
        title: site.title,
        position: site.sign,
        radius: isArea ? 100 : site.id === "quoc-hoc" ? 55 : site.id === "vincom-hue" ? 68 : 48,
        description:
          site.id === "quoc-hoc" && module?.description
            ? `${site.address}. ${module.description}`
            : site.id === "nguyen-chi-dieu"
              ? `${site.address} · Ngôi trường THCS khang trang bên đường Đống Đa với hàng rào trắng, bảng HLC và sân trường rợp bóng cây xanh.`
              : site.id === "cao-thang"
                ? `${site.address} · Trường THPT Cao Thắng nằm cạnh Trường THCS Nguyễn Chí Diểu với sân trường rộng rãi và các dãy phòng học mái ngói đỏ.`
                : site.id === "vincom-hue"
                  ? `${site.address} · Tổ hợp trung tâm thương mại Vincom Plaza Huế & khách sạn Meliá Vinpearl cao 39 tầng ngay vòng xoay Ngã 6 Hùng Vương.`
                  : site.id === "quang-trung"
                    ? `${site.address} · Trường Tiểu học Quang Trung với các dãy phòng học xanh trắng, sân cờ, sân khấu lễ hội và sân thể thao rợp bóng cây.`
                    : site.id === "benh-vien-rhm-hue"
                      ? `${site.address} · Bệnh viện Răng Hàm Mặt Huế ngay trên trục đường Nguyễn Huệ.`
                      : site.id === "nha-tho-dong-chua-cuu-the"
                        ? `${site.address} · Quần thể Tu viện Dòng Chúa Cứu Thế, Vương cung Thánh đường Đức Mẹ Hằng Cứu Giúp và Tượng Chúa Giêsu dang tay tại Ngã 3 Nguyễn Huệ × Nguyễn Khuyến.`
                        : site.id === "youth-center"
                          ? `${site.address} · Trung tâm Hoạt động Thanh Thiếu Nhi tỉnh Thừa Thiên Huế với khuôn viên công viên giải trí rộng rãi gồm tàu lượn siêu tốc, đường lái xe ôtô mini, cá lắc bập bênh, cầu trượt liên hoàn, xích đu và đu quay.`
                          : site.id === "ubnd"
                            ? `${site.address} · Trụ sở Ủy ban Nhân dân Thành phố Huế uy nghi đối diện Công viên Đài Phun Nước bên trục đường Lê Lợi.`
                            : site.id === "ho-chi-minh-museum"
                              ? `${site.address} · Bảo tàng Hồ Chí Minh Thừa Thiên Huế với khối nhà mái ngói đỏ hai tầng đặc trưng, tiền sảnh đài sen và hàng cau vua uy nghi bên đường Lê Lợi.`
                              : site.id === "hue-cit"
                                ? `${site.address} · Trung tâm Công nghệ Thông tin Thành phố Huế (HueCIT) với kiến trúc mái cánh chim, sảnh vòm chữ V đặc trưng và sân lát đá.`
                                : site.id === "hospital"
                                  ? `${site.address} · Bệnh viện Trung ương Huế với Trung tâm Tim mạch mặt kính cong và khuôn viên cổng sau thông thoáng nối trục đường Lê Lợi tới Cầu Phú Xuân.`
                                  : `${site.address}. ${isArea ? "Nhãn khuôn viên; chưa xác định cổng từ dữ liệu OSM." : site.anchor.kind === "mapped-entrance" ? "Cổng được OSM ghi nhận." : "Điểm địa danh OSM."} Nguồn: ${site.anchor.sourceType}/${site.anchor.sourceId}. Kiến trúc vẫn là dựng ước lượng.`,
      });
      if (module && site.id !== "truong-tien") {
        const object = module.create();
        object.position.set(
          site.center.x,
          site.id === "quoc-hoc" ? 1.55 : 0.23,
          site.center.z,
        );
        object.rotation.y = siteHeading;
        scene.add(object);
        if (site.id === "quoc-hoc") {
          const haiBaTrungSite = activeSites.find((s) => s.id === "hai-ba-trung");
          const ubndSite = activeSites.find((s) => s.id === "ubnd");
          this.biaPark = mods.createBiaQuocHocPark?.(this, site, siteHeading) || null;
          this.fireflyPark = mods.createFireflyTreePark
            ? mods.createFireflyTreePark(this, site, siteHeading, {
                haiBaTrung: haiBaTrungSite
                  ? {
                      ...haiBaTrungSite,
                      sign:
                        this.schoolGates.find((g) => g.id === "hai-ba-trung") ||
                        haiBaTrungSite.sign,
                    }
                  : null,
              })
            : null;
          this.fountainPark = mods.createFountainPark
            ? mods.createFountainPark(this, site, siteHeading, {
                ubnd: ubndSite,
              })
            : null;
          this.phuXuanParkWalk = mods.createPhuXuanParkWalk
            ? mods.createPhuXuanParkWalk(this, site, siteHeading)
            : null;
          if (!activeSites.some((s) => s.id === "ky-dai")) {
            this.northBankVista = mods.createNorthBankVista
              ? mods.createNorthBankVista(this, this.biaPark)
              : null;
            if (this.northBankVista) {
              if (!this.landmarks.has("nghenh-luong-dinh")) {
                this.landmarks.set("nghenh-luong-dinh", {
                  id: "nghenh-luong-dinh",
                  title: "Nghênh Lương Đình",
                  position: this.northBankVista.nghenhLuongDinhPos,
                  radius: 45,
                  description:
                    "Đình hóng mát của triều Nguyễn ngay bờ Bắc sông Hương đối diện Bia Quốc Học, gắn với bến thuyền ngự và trục thần đạo Kinh thành Huế.",
                });
              }
              if (!this.landmarks.has("phu-van-lau")) {
                this.landmarks.set("phu-van-lau", {
                  id: "phu-van-lau",
                  title: "Phu Văn Lâu",
                  position: this.northBankVista.phuVanLauPos,
                  radius: 48,
                  description:
                    "Lầu hai tầng mái ngói hoàng lưu ly bờ Bắc sông Hương, nơi niêm yết chiếu chỉ và bảng vàng triều Nguyễn.",
                });
              }
              if (!this.landmarks.has("ky-dai")) {
                this.landmarks.set("ky-dai", {
                  id: "ky-dai",
                  title: "Kỳ Đài Huế",
                  position: this.northBankVista.kyDaiPos,
                  radius: 65,
                  description:
                    "Kỳ Đài ba tầng uy nghi cùng cột cờ Tổ quốc tung bay trên trục thần đạo bờ Bắc sông Hương, nhìn rõ từ công viên Bia Quốc Học.",
                });
              }
            }
          }
          this.benMeVista =
            !activeSites.some((s) => s.id === "ky-dai") && mods.createBenMeVista
              ? mods.createBenMeVista(this, this.biaPark)
              : null;
          this.riversideParks = [
            this.biaPark,
            this.fireflyPark,
            this.fountainPark,
            this.phuXuanParkWalk,
            this.benMeVista,
          ].filter(Boolean);
          this.snackSpots = [
            ...(this.fireflyPark?.snackSpots || []),
            ...(this.fountainPark?.snackSpots || []),
          ];
          this.quocHocPark = {
            groundAt: (wx, wz, referenceY) => {
              for (const park of this.riversideParks) {
                const y = park.groundAt(wx, wz, referenceY);
                if (y !== null && y !== undefined) return y;
              }
              return null;
            },
            canRide: (wx, wz) => {
              for (const park of this.riversideParks) {
                const ride = park.canRide(wx, wz);
                if (ride !== null && ride !== undefined) return ride;
              }
              return null;
            },
            blocksGrass: (wx, wz) =>
              this.riversideParks.some((park) => park.blocksGrass(wx, wz)),
            blocksTree: (wx, wz) =>
              this.riversideParks.some((park) => park.blocksTree(wx, wz)),
            hitsTree: (wx, wz) =>
              this.riversideParks.some((park) => park.hitsTree?.(wx, wz)),
          };
          if (haiBaTrungSite && this.fireflyPark?.treeCenterLocal && this.biaPark) {
            const c = this.biaPark.toWorld(
              this.fireflyPark.treeCenterLocal.lx,
              this.fireflyPark.treeCenterLocal.lz,
            );
            this.landmarks.set("firefly-park", {
              id: "firefly-park",
              title: "Công viên Cây Đom Đóm",
              position: c,
              radius: 42,
              description:
                "Đối diện cổng Trường Hai Bà Trưng · Cây đa ước nguyện với hàng trăm dải lụa đỏ và đèn đom đóm lung linh bên bờ sông Hương.",
            });
          }
          if (ubndSite && this.fountainPark?.fountainCenterLocal && this.biaPark) {
            const f = this.biaPark.toWorld(
              this.fountainPark.fountainCenterLocal.lx,
              this.fountainPark.fountainCenterLocal.lz,
            );
            this.landmarks.set("fountain-park", {
              id: "fountain-park",
              title: "Công viên Đài Phun Nước",
              position: f,
              radius: 45,
              description:
                "Đối diện UBND Thành phố Huế · Quảng trường đài phun nước trung tâm, thảm hoa cúc vàng và hàng cọ ven sông Hương.",
            });
          }
          if (this.phuXuanParkWalk?.circleCenterLocal && this.biaPark) {
            const pw = this.biaPark.toWorld(
              this.phuXuanParkWalk.circleCenterLocal.lx,
              this.phuXuanParkWalk.circleCenterLocal.lz,
            );
            this.landmarks.set("phu-xuan-park-walk", {
              id: "phu-xuan-park-walk",
              title: "Vườn hoa & Đường dạo Cầu Phú Xuân",
              position: pw,
              radius: 42,
              description:
                "Hệ thống đường đi bộ nhỏ nối liền từ Công viên Đài Phun Nước qua các thảm cỏ xanh mướt tới chân Cầu Phú Xuân và Cầu Gỗ Lim.",
            });
          }
          this.cameraObstacles.push(object);
        }
      }
    }
    if (this.region?.id === "quang-trung" && mods.QuangTrungEastPrecinct) {
      this.quangTrungEastPrecinct = new mods.QuangTrungEastPrecinct(this);
    }
    if (this.region?.id === "nguyen-chi-dieu" && mods.DongDaCorridor?.DongDaCorridor) {
      this.dongDaCorridor = new mods.DongDaCorridor.DongDaCorridor(this);
    }
    const ubndSite = activeSites.find((s) => s.id === "ubnd");
    this.ubndPalace =
      ubndSite && mods.UbndHuePalace ? new mods.UbndHuePalace(this, ubndSite) : null;
    this.youthPlayground =
      getById(695775607) && mods.YouthPlayground ? new mods.YouthPlayground(this) : null;
    const museumSite = activeSites.find((s) => s.id === "ho-chi-minh-museum");
    this.hoChiMinhMuseum =
      museumSite && mods.HoChiMinhMuseum ? new mods.HoChiMinhMuseum(this, museumSite) : null;
    this.benTrangCafe =
      (this.biaPark || this.region?.id === "quoc-hoc") && mods.BenTrangCafe
        ? new mods.BenTrangCafe(this)
        : null;
    if (this.benTrangCafe) {
      this.landmarks.set("ben-trang-cafe", {
        id: "ben-trang-cafe",
        title: "Bến Trăng Café & Bar",
        position: this.benTrangCafe.entrance,
        radius: 34,
        description:
          "5 Lê Lợi · Quán cà phê & nghệ thuật bờ tường đá rêu phong, cầu thang xoắn trắng và vườn sân thượng bên bờ sông Hương.",
      });
    }
    this.museumParkingCafe =
      (this.biaPark || this.region?.id === "quoc-hoc") && mods.MuseumParkingAndCaySiCafe
        ? new mods.MuseumParkingAndCaySiCafe(this)
        : null;
    if (this.museumParkingCafe) {
      this.landmarks.set("museum-parking", {
        id: "museum-parking",
        title: "Bãi đỗ xe Bảo tàng Hồ Chí Minh",
        position: this.museumParkingCafe.parkingEntrance,
        radius: 32,
        description:
          "Khu vực bãi đỗ xe máy có mái che và bãi đỗ ô tô rộng rãi ngay cạnh Bảo tàng Hồ Chí Minh, rợp bóng hàng phượng vĩ bên đường Lê Lợi.",
      });
      this.landmarks.set("cay-si-cafe", {
        id: "cay-si-cafe",
        title: "Quán Café Cây Si",
        position: this.museumParkingCafe.cafeEntrance,
        radius: 36,
        description:
          "Quán cà phê sân vườn Huế nằm gần bờ sông Hương, cạnh bên Bến Trăng Café, nép mình dưới gốc cây si cổ thụ rễ buông và những tán phượng vĩ đỏ rực.",
      });
    }
    const citSite = activeSites.find((s) => s.id === "hue-cit");
    this.hueCit =
      citSite && mods.HueCITBuilding ? new mods.HueCITBuilding(this, citSite) : null;
    const hospSite = activeSites.find((s) => s.id === "hospital");
    this.hueHospital =
      hospSite && mods.HueCentralHospital
        ? new mods.HueCentralHospital(this, hospSite)
        : null;
    this.allGateClearances = [
      ...(this.schoolGates || []).map((g) => ({ x: g.x, z: g.z, radius: 14.5 })),
    ];
    if (this.benhVienRhmHue?.entrance) {
      this.allGateClearances.push({
        x: this.benhVienRhmHue.entrance.x,
        z: this.benhVienRhmHue.entrance.z,
        radius: 15.0,
      });
    }
    if (this.quangTrungCampus) {
      this.allGateClearances.push(
        { ...this.quangTrungCampus.toWorld(37.2, 58.5), radius: 14.5 },
        { ...this.quangTrungCampus.toWorld(50.25, 1.5), radius: 14.5 },
        { ...this.quangTrungCampus.toWorld(39.0, 58.5), radius: 14.5 },
      );
    }
    if (this.quangTrungEastPrecinct) {
      this.allGateClearances.push({
        ...this.quangTrungEastPrecinct.toWorld(85.5, 1.0),
        radius: 14.5,
      });
    }
    if (this.dongDaCorridor && mods.DongDaCorridor?.dongDaToWorld) {
      const toW = mods.DongDaCorridor.dongDaToWorld;
      this.allGateClearances.push(
        { ...toW(126.0, 11.4), radius: 14.5 },
        { ...toW(197.0, 11.4), radius: 14.5 },
        { ...toW(35.0, -22.0), radius: 15.0 },
      );
    }
    if (this.dongChuaCuuTheChurch?.secondaryGates) {
      for (const g of this.dongChuaCuuTheChurch.secondaryGates) {
        this.allGateClearances.push({ x: g.x, z: g.z, radius: 16.0 });
      }
    }
    if (this.youthPlayground?.entrance) {
      this.allGateClearances.push({
        x: this.youthPlayground.entrance.x,
        z: this.youthPlayground.entrance.z,
        radius: 16.5,
      });
    }
    if (this.ubndPalace?.entrance) {
      this.allGateClearances.push({
        x: this.ubndPalace.entrance.x,
        z: this.ubndPalace.entrance.z,
        radius: 16.0,
      });
    }
    if (this.hoChiMinhMuseum?.gates) {
      for (const g of this.hoChiMinhMuseum.gates) {
        this.allGateClearances.push({ x: g.x, z: g.z, radius: 15.0 });
      }
    }
    if (this.benTrangCafe?.entrance) {
      this.allGateClearances.push({
        x: this.benTrangCafe.entrance.x,
        z: this.benTrangCafe.entrance.z,
        radius: 14.0,
      });
    }
    if (this.museumParkingCafe?.parkingEntrance) {
      this.allGateClearances.push(
        {
          x: this.museumParkingCafe.parkingEntrance.x,
          z: this.museumParkingCafe.parkingEntrance.z,
          radius: 14.0,
        },
        {
          x: this.museumParkingCafe.cafeEntrance.x,
          z: this.museumParkingCafe.cafeEntrance.z,
          radius: 13.5,
        },
      );
    }
    if (this.hueCit?.entrance) {
      this.allGateClearances.push({
        x: this.hueCit.entrance.x,
        z: this.hueCit.entrance.z,
        radius: 15.0,
      });
    }
    if (this.hueHospital?.gates) {
      for (const g of this.hueHospital.gates) {
        this.allGateClearances.push({ x: g.x, z: g.z, radius: 15.0 });
      }
    }
  }
  _buildSignalsAndGreenery(ctx) {
    const {
      mods,
      scene,
      activeFeatures,
      activeRoads,
      activeMainRoads,
      activeRiver,
      activeMappedSignals,
      activeCorridorCrossings,
    } = ctx;
    this.routeSignPlacements = [];
    this.trafficSignalPositions = [];
    for (const source of activeMappedSignals)
      for (const signal of placeTrafficSignal(source, this.renderRoads)) {
        if (
          this.trafficSignalPositions.some(
            (p) => Math.hypot(p.x - signal.x, p.z - signal.z) < 3,
          )
        )
          continue;
        const group = new THREE.Group();
        group.add(
          box([0.15, 4, 0.15], "#3d4943", [0, 2, 0]),
          box([0.5, 1.35, 0.35], "#26302b", [0, 4.2, 0]),
        );
        for (let i = 0; i < 3; i++) {
          const light = new THREE.Mesh(
            new THREE.CircleGeometry(0.12, 12),
            new THREE.MeshBasicMaterial({
              color: ["#be4f43", "#d9b255", "#5ca16a"][i],
            }),
          );
          light.position.set(0, 4.6 - i * 0.4, 0.19);
          group.add(light);
        }
        group.position.set(
          signal.x,
          this.groundAt(signal.x, signal.z),
          signal.z,
        );
        group.rotation.y = signal.heading + Math.PI;
        scene.add(group);
        this.trafficSignalPositions.push(signal);
      }
    // Decorative trees on avenue sides; individual tree GPS is not surveyed.
    for (const road of activeMainRoads.filter((r) =>
      ["Lê Lợi", "Đống Đa", "Nguyễn Huệ"].includes(r.tags.name),
    ))
      for (let i = 1; i < road.points.length; i++) {
        let a = road.points[i - 1],
          b = road.points[i];
        if (a.x > b.x) [a, b] = [b, a];
        const dx = b.x - a.x,
          dz = b.z - a.z,
          length = Math.hypot(dx, dz);
        for (let d = 12; d < length; d += 28) {
          const offset = roadWidth(road) / 2 + 10,
            p = {
              x: a.x + (dx * d) / length + (dz / length) * offset,
              z: a.z + (dz * d) / length - (dx / length) * offset,
            };
          if (this.isTreePositionSafe(p)) this.treePositions.push(p);
        }
      }
    // Decorative greenery follows mapped public paths; individual tree GPS is not surveyed.
    for (const road of this.renderRoads.filter(
      (r) => r.tags.highway === "footway",
    ))
      for (let i = 1; i < road.points.length; i++) {
        const a = road.points[i - 1],
          b = road.points[i],
          length = Math.hypot(a.x - b.x, a.z - b.z);
        for (let d = 8; d < length; d += 25) {
          for (const side of [-1, 1]) {
            const p = roadsidePoint(a, b, d, 3.0, side);
            if (this.isTreePositionSafe(p)) {
              this.treePositions.push(p);
              break;
            }
          }
        }
      }
    this.propertyEnclosures = new PropertyEnclosures(this);
    if (this.dongDaCorridor?.wallSegments?.length) {
      this.campusWallSegments.push(
        ...this.dongDaCorridor.wallSegments.map((s) => ({
          ...s,
          schoolId: s.schoolId || "dong-da-corridor",
        })),
      );
    }
    this.campusWallGrid = campusWallIndex(this.campusWallSegments);
    const filterCampusTrees = () => {
      this.treePositions = this.treePositions.filter((p) =>
        this.isTreePositionSafe(p),
      );
    };
    filterCampusTrees();
    this.treePositions = this.treePositions.slice(0, 95);
    this.projectPoint = project;
    this.riverRings = activeRiver;
    if (
      mods.TruongTienSurroundings &&
      (this.truongTienRoad || getById(239566031) || getById(39421601))
    ) {
      this.truongTienSurroundings = new mods.TruongTienSurroundings(
        this,
        activeFeatures,
      );
    }
    for (const crossing of activeCorridorCrossings) {
      const road = activeRoads.find((r) => r.id === crossing.mainId);
      if (!road || road.points.length < 2) continue;
      const hit = nearestPoint(crossing.point, road.points);
      const a = road.points[hit.index - 1];
      const b = road.points[hit.index];
      if (!a || !b) continue;
      const segLen = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const hitAlong = hit.t * segLen;
      const sampleRoad = (signedOffset) => {
        let idx = hit.index;
        let along = hitAlong + signedOffset;
        while (along < 0 && idx > 1) {
          idx--;
          const p0 = road.points[idx - 1];
          const p1 = road.points[idx];
          along += Math.hypot(p1.x - p0.x, p1.z - p0.z);
        }
        while (idx < road.points.length - 1) {
          const p0 = road.points[idx - 1];
          const p1 = road.points[idx];
          const curLen = Math.hypot(p1.x - p0.x, p1.z - p0.z);
          if (along <= curLen) break;
          along -= curLen;
          idx++;
        }
        const p0 = road.points[idx - 1];
        const p1 = road.points[idx];
        const curLen = Math.hypot(p1.x - p0.x, p1.z - p0.z) || 1;
        const clampedAlong = Math.max(0, Math.min(curLen, along));
        return {
          a: p0,
          b: p1,
          along: clampedAlong,
          dx: (p1.x - p0.x) / curLen,
          dz: (p1.z - p0.z) / curLen,
        };
      };
      for (const direction of road.tags.oneway === "yes" ? [1] : [1, -1]) {
        let placed = false;
        for (const alongDist of [18, 14, 22, 10, 26]) {
          if (placed) break;
          const seg = sampleRoad(-alongDist * direction);
          for (const offset of [
            roadWidth(road) / 2 + 1.65,
            roadWidth(road) / 2 + 1.95,
            roadWidth(road) / 2 + 1.3,
          ]) {
            const cand = roadsidePoint(seg.a, seg.b, seg.along, offset, direction);
            if (
              cand.x < this.bounds.minX + 2 ||
              cand.x > this.bounds.maxX - 2 ||
              cand.z < this.bounds.minZ + 2 ||
              cand.z > this.bounds.maxZ - 2
            ) {
              continue;
            }
            if (this.riverRings?.some((r) => inside(cand, r))) continue;
            if (onOtherCarriageway(cand, { id: null }, this.renderRoads, 1.35)) {
              continue;
            }
            if (
              this.campusWallSegments?.length &&
              hitsCampusWall(cand, this.nearbyWalls ? this.nearbyWalls(cand.x, cand.z) : this.campusWallSegments, 1.05)
            ) {
              continue;
            }
            if (
              this.trafficSignalPositions?.some(
                (s) => Math.hypot(s.x - cand.x, s.z - cand.z) < 2.8,
              ) ||
              this.routeSignPlacements.some(
                (s) => Math.hypot(s.x - cand.x, s.z - cand.z) < 5,
              )
            ) {
              continue;
            }
            const sign = routeTrafficSign({
              variant: "direction-warning",
              title: `GIAO LỘ · ${crossing.name.toUpperCase()}`,
              subtitle: `ĐƯỜNG ${(road.tags?.name || "Lê Lợi").toUpperCase()}`,
              warning: "junction",
            });
            sign.position.set(cand.x, 0.32, cand.z);
            sign.rotation.y = Math.atan2(-seg.dx * direction, -seg.dz * direction);
            scene.add(sign);
            this.routeSignPlacements.push({
              x: cand.x,
              z: cand.z,
              heading: Math.atan2(seg.dx * direction, seg.dz * direction),
              roadId: road.id,
              roadName: road.tags?.name || "Lê Lợi",
              direction,
              variant: "direction-warning",
            });
            placed = true;
            break;
          }
        }
      }
    }
    ctx.filterCampusTrees = filterCampusTrees;
  }
  _buildDetailsAndLighting(ctx) {
    const {
      mods,
      scene,
      activeFeatures,
      activeRoads,
      activeBoardwalkWayIds,
      filterCampusTrees,
    } = ctx;
    const boardwalkMod = mods.BoardwalkView;
    addStreetDetails(this, activeFeatures);
    addIntersectionDirectionSigns(this);
    filterCampusTrees();
    const boardwalkView = boardwalkMod?.addLimWoodBoardwalk
      ? boardwalkMod.addLimWoodBoardwalk(this, activeRoads)
      : null;
    const lateralJunctions = boardwalkView?.lateralJunctions || [];
    const bayMouthOpenings = boardwalkView?.bayMouthOpenings || [];
    const rampMouthOpenings = boardwalkView?.rampMouthOpenings || [];
    const isRailOpening = (mx, mz) =>
      lateralJunctions.some((j) => Math.hypot(mx - j.x, mz - j.z) < 2.1) ||
      rampMouthOpenings.some((r) => Math.hypot(mx - r.x, mz - r.z) < r.halfOpening) ||
      bayMouthOpenings.some(
        (b) => Math.hypot(mx - b.x, mz - b.z) < b.halfOpening,
      );
    this.boardwalkRails = [];
    for (const road of this.renderRoads.filter((r) =>
      activeBoardwalkWayIds.includes(r.id),
    )) {
      const segments = railSegments(road, roadWidth(road), (i) =>
        this.roadHeight(road, i),
      ).filter(({ a, b }) => {
        const mx = (a.x + b.x) / 2;
        const mz = (a.z + b.z) / 2;
        return !isRailOpening(mx, mz);
      });
      this.boardwalkRails.push(...segments);
    }
    if (boardwalkView) {
      const extRoad = {
        points: [
          { x: 1082.6392924302818, z: -1099.6975024450662 },
          ...(boardwalkMod?.BOARDWALK_EXTENSION_POINTS || []),
        ],
      };
      const extSegments = railSegments(extRoad, 4.2, () => BOARDWALK_Y).filter(
        ({ a, b }) => {
          const mx = (a.x + b.x) / 2;
          const mz = (a.z + b.z) / 2;
          return !isRailOpening(mx, mz);
        },
      );
      this.boardwalkRails.push(...extSegments);
      if (boardwalkView.bayRailSegments?.length) {
        this.boardwalkRails.push(...boardwalkView.bayRailSegments);
      }
      if (boardwalkView.rampRailSegments?.length) {
        this.boardwalkRails.push(...boardwalkView.rampRailSegments);
      }
      if (!this.landmarks.has("cau-go-lim") && boardwalkView.mainPoints?.length) {
        const midPt =
          boardwalkView.mainPoints[
            Math.floor(boardwalkView.mainPoints.length * 0.45)
          ] || boardwalkView.mainPoints[0];
        this.landmarks.set("cau-go-lim", {
          id: "cau-go-lim",
          title: "Cầu đi bộ Gỗ Lim",
          position: { x: midPt.x, z: midPt.z },
          radius: 65,
          description:
            "Cầu đi bộ lát gỗ lim ven sông Hương với các sàn vọng cảnh bán nguyệt, bồn hoa giấy và đường dạo lát gỗ nối liền từ Công viên Bia Quốc Học.",
        });
      }
    }
    this.station =
      getById(175063593) && mods.HueStation ? new mods.HueStation(this) : null;
    if (
      ["quoc-hoc", "south-bank", "truong-tien"].includes(this.region?.id) ||
      this.biaPark ||
      this.phuXuanBridge ||
      this.truongTienBridge
    ) {
      this.caHueBoats = new CaHueBoats(this);
      this.ambientSwanBoats = new AmbientSwanBoats(this, 10);
    }
    this.buildTreeGrid();
    this.grass = new LivingGrass(this);
    this.pedestrianLife = new PedestrianLife(this);
    scene.add(new THREE.HemisphereLight("#bfe6ff", "#5c8d45", 2.08));
    this.sun = new THREE.DirectionalLight(
      this.region?.id === "truong-tien" ? "#ffebd0" : "#fff1d5",
      this.region?.id === "truong-tien" ? 3.2 : 3,
    );
    this.sun.castShadow = Boolean(this.quality?.shadows);
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, {
      left: -34,
      right: 34,
      top: 34,
      bottom: -34,
      near: 40,
      far: 300,
    });
    this.sun.shadow.bias = -0.00018;
    this.sun.shadow.normalBias = 0.012;
    this.sun.shadow.radius = 0.75;
    this.sun.position.set(-70, 160, 70);
    scene.add(this.sun, this.sun.target);
    this._ensureBuildingGrid();
    this._ensureRailGrid();
    this._built = true;
  }
  roadHeight(road, index) {
    const boardwalkMod = this._areaMods?.BoardwalkView;
    if (
      boardwalkMod?.LATERAL_BRIDGE_IDS?.includes(road.id) &&
      this.boardwalkMainPoints?.length
    ) {
      return boardwalkMod.lateralBridgeHeight(
        road,
        index,
        this.boardwalkMainPoints,
      );
    }
    return roadSurfaceHeight(road, index);
  }
  nearestRoad(x, z) {
    const cell = this.roadGrid?.get(`${Math.floor(x / 64)},${Math.floor(z / 64)}`);
    if (!cell?.length) return { distance: Infinity };
    const tmp = (this._segHit ??= { x: 0, z: 0, t: 0, distance: 0, dx: 0, dz: 0 });
    let bestSeg = null;
    let bestDist = Infinity;
    let bestX = 0;
    let bestZ = 0;
    let bestT = 0;
    let bestDx = 0;
    let bestDz = 0;
    for (let i = 0; i < cell.length; i++) {
      const segment = cell[i];
      nearestSegmentPoint(x, z, segment.a, segment.b, tmp);
      if (tmp.distance < bestDist) {
        bestDist = tmp.distance;
        bestX = tmp.x;
        bestZ = tmp.z;
        bestT = tmp.t;
        bestDx = tmp.dx;
        bestDz = tmp.dz;
        bestSeg = segment;
      }
    }
    if (!bestSeg) return { distance: Infinity };
    return {
      x: bestX,
      z: bestZ,
      distance: bestDist,
      index: bestSeg.index,
      t: bestT,
      heading: Math.atan2(bestDx, bestDz),
      road: bestSeg.road,
    };
  }
  groundAt(x, z, referenceY) {
    const campusY =
      this.quocHocCampus?.groundAt(x, z, referenceY) ??
      this.haiBaTrungCampus?.groundAt(x, z, referenceY) ??
      this.nguyenChiDieuCampus?.groundAt(x, z, referenceY) ??
      this.caoThangCampus?.groundAt(x, z, referenceY) ??
      this.vincomPlaza?.groundAt(x, z, referenceY) ??
      this.quangTrungCampus?.groundAt(x, z, referenceY) ??
      this.quangTrungEastPrecinct?.groundAt(x, z, referenceY) ??
      this.benhVienRhmHue?.groundAt(x, z, referenceY) ??
      this.dongChuaCuuTheChurch?.groundAt(x, z, referenceY) ??
      this.youthPlayground?.groundAt(x, z, referenceY) ??
      this.ubndPalace?.groundAt(x, z, referenceY) ??
      this.hoChiMinhMuseum?.groundAt(x, z, referenceY) ??
      this.benTrangCafe?.groundAt(x, z, referenceY) ??
      this.museumParkingCafe?.groundAt(x, z, referenceY) ??
      this.hueCit?.groundAt(x, z, referenceY) ??
      this.hueHospital?.groundAt(x, z, referenceY) ??
      this.dongDaCorridor?.groundAt(x, z, referenceY);
    if (campusY !== null && campusY !== undefined) return campusY;
    if (Number.isFinite(referenceY) && referenceY < 2.2) {
      const lowBwY = this.boardwalkView?.groundAt?.(x, z, referenceY);
      if (lowBwY !== null && lowBwY !== undefined) return lowBwY;
      const lowSurrY = this.truongTienSurroundings?.groundAt?.(x, z, referenceY);
      if (lowSurrY !== null && lowSurrY !== undefined) return lowSurrY;
    }
    const bridgeMod = this._areaMods?.BridgeView;
    if (this.truongTienRoad && bridgeMod?.truongTienDeckQuery) {
      const q = bridgeMod.truongTienDeckQuery(this.truongTienRoad, x, z);
      if (
        q.onBridge &&
        (q.allowed || !Number.isFinite(referenceY)) &&
        (!Number.isFinite(referenceY) ||
          referenceY >= 0.28 ||
          q.deckY < 1.85 ||
          Math.abs(q.deckY - referenceY) < 1.8)
      ) {
        return q.deckY;
      }
    }
    const boardwalkY = this.boardwalkView?.groundAt?.(x, z, referenceY);
    if (boardwalkY !== null && boardwalkY !== undefined) return boardwalkY;
    const surrY = this.truongTienSurroundings?.groundAt?.(x, z, referenceY);
    if (surrY !== null && surrY !== undefined) return surrY;
    const parkY = this.quocHocPark?.groundAt(x, z, referenceY);
    if (
      parkY !== null &&
      parkY !== undefined &&
      (!Number.isFinite(referenceY) || referenceY < 1.8)
    ) {
      return parkY;
    }
    const lateralBridgeIds = this._areaMods?.BoardwalkView?.LATERAL_BRIDGE_IDS || [];
    const cell = this.roadGrid?.get(`${Math.floor(x / 64)},${Math.floor(z / 64)}`);
    if (!cell?.length) return 0.23;
    const tmp = (this._segHit ??= { x: 0, z: 0, t: 0, distance: 0, dx: 0, dz: 0 });
    const hasRef = Number.isFinite(referenceY);
    const hideBoardwalkApproaches = Boolean(this.boardwalkView) && (!hasRef || referenceY < 2.2);
    let bestY = null;
    let bestAbsDiff = Infinity;
    let bestDist = Infinity;
    for (let i = 0; i < cell.length; i++) {
      const segment = cell[i];
      const road = segment.road;
      if (road.id === TRUONG_TIEN_ID || TRUONG_TIEN_SIDEWALK_IDS.has(road.id)) {
        continue;
      }
      if (
        hideBoardwalkApproaches &&
        (road.id === 683633953 ||
          road.id === 1167513733 ||
          road.id === 1167513732 ||
          lateralBridgeIds.includes(road.id))
      ) {
        continue;
      }
      nearestSegmentPoint(x, z, segment.a, segment.b, tmp);
      if (tmp.distance > roadWidth(road) / 2 + 0.6) continue;
      const y =
        this.roadHeight(road, segment.index - 1) * (1 - tmp.t) +
        this.roadHeight(road, segment.index) * tmp.t;
      if (hasRef) {
        const absDiff = Math.abs(y - referenceY);
        if (absDiff < bestAbsDiff || (absDiff === bestAbsDiff && tmp.distance < bestDist)) {
          bestAbsDiff = absDiff;
          bestDist = tmp.distance;
          bestY = y;
        }
      } else if (bestY === null || y < bestY || (y === bestY && tmp.distance < bestDist)) {
        bestDist = tmp.distance;
        bestY = y;
      }
    }
    return bestY === null ? 0.23 : bestY;
  }
  _ensureBuildingGrid() {
    const list = this.buildingPolygons;
    if (!list?.length) return null;
    if (
      this._buildingGrid &&
      this._buildingGridSource === list &&
      this._buildingGridLen === list.length
    ) {
      return this._buildingGrid;
    }
    const grid = new Map();
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      const x0 = Math.floor(b.minX / 64);
      const x1 = Math.floor(b.maxX / 64);
      const z0 = Math.floor(b.minZ / 64);
      const z1 = Math.floor(b.maxZ / 64);
      for (let gx = x0; gx <= x1; gx++) {
        for (let gz = z0; gz <= z1; gz++) {
          const key = `${gx},${gz}`;
          let bucket = grid.get(key);
          if (!bucket) {
            bucket = [];
            grid.set(key, bucket);
          }
          bucket.push(b);
        }
      }
    }
    this._buildingGrid = grid;
    this._buildingGridSource = list;
    this._buildingGridLen = list.length;
    return grid;
  }
  getBuildingsNear(x, z) {
    const grid = this._ensureBuildingGrid();
    if (!grid) return [];
    return grid.get(`${Math.floor(x / 64)},${Math.floor(z / 64)}`) || [];
  }
  _ensureRailGrid() {
    const list = this.boardwalkRails;
    if (!list?.length) return null;
    if (
      this._railGrid &&
      this._railGridSource === list &&
      this._railGridLen === list.length
    ) {
      return this._railGrid;
    }
    const grid = new Map();
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      const x0 = Math.floor((Math.min(s.a.x, s.b.x) - 1) / 32);
      const x1 = Math.floor((Math.max(s.a.x, s.b.x) + 1) / 32);
      const z0 = Math.floor((Math.min(s.a.z, s.b.z) - 1) / 32);
      const z1 = Math.floor((Math.max(s.a.z, s.b.z) + 1) / 32);
      for (let gx = x0; gx <= x1; gx++) {
        for (let gz = z0; gz <= z1; gz++) {
          const key = `${gx},${gz}`;
          let bucket = grid.get(key);
          if (!bucket) {
            bucket = [];
            grid.set(key, bucket);
          }
          bucket.push(s);
        }
      }
    }
    this._railGrid = grid;
    this._railGridSource = list;
    this._railGridLen = list.length;
    return grid;
  }
  nearBoardwalkRails(x, z) {
    const grid = this._ensureRailGrid();
    if (!grid) return [];
    return grid.get(`${Math.floor(x / 32)},${Math.floor(z / 32)}`) || [];
  }
  _ensureCameraObstacleGrid() {
    const list = this.cameraObstacles;
    if (!list?.length) return null;
    if (
      this._camGrid &&
      this._camGridSource === list &&
      this._camGridLen === list.length
    ) {
      return this._camGrid;
    }
    const grid = new Map();
    const global = [];
    const box = new THREE.Box3();
    for (let i = 0; i < list.length; i++) {
      const obj = list[i];
      if (!obj) continue;
      obj.updateWorldMatrix?.(true, false);
      box.setFromObject(obj);
      if (box.isEmpty()) {
        global.push(obj);
        continue;
      }
      const entry = {
        obj,
        minX: box.min.x,
        maxX: box.max.x,
        minY: box.min.y,
        maxY: box.max.y,
        minZ: box.min.z,
        maxZ: box.max.z,
        _stamp: 0,
      };
      const x0 = Math.floor(box.min.x / 64);
      const x1 = Math.floor(box.max.x / 64);
      const z0 = Math.floor(box.min.z / 64);
      const z1 = Math.floor(box.max.z / 64);
      for (let gx = x0; gx <= x1; gx++) {
        for (let gz = z0; gz <= z1; gz++) {
          const key = `${gx},${gz}`;
          let bucket = grid.get(key);
          if (!bucket) {
            bucket = [];
            grid.set(key, bucket);
          }
          bucket.push(entry);
        }
      }
    }
    this._camGrid = { grid, global };
    this._camGridSource = list;
    this._camGridLen = list.length;
    return this._camGrid;
  }
  getCameraObstaclesNear(cx, cy, cz, maxDist, out) {
    const data = this._ensureCameraObstacleGrid();
    if (!data) return out;
    const reach = maxDist + 4;
    const stamp = (this._camStamp = (this._camStamp || 0) + 1);
    const x0 = Math.floor((cx - reach) / 64);
    const x1 = Math.floor((cx + reach) / 64);
    const z0 = Math.floor((cz - reach) / 64);
    const z1 = Math.floor((cz + reach) / 64);
    for (let gx = x0; gx <= x1; gx++) {
      for (let gz = z0; gz <= z1; gz++) {
        const bucket = data.grid.get(`${gx},${gz}`);
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const e = bucket[i];
          if (e._stamp === stamp) continue;
          e._stamp = stamp;
          if (!e.obj.visible) continue;
          if (
            cx + reach < e.minX ||
            cx - reach > e.maxX ||
            cz + reach < e.minZ ||
            cz - reach > e.maxZ ||
            cy + reach < e.minY ||
            cy - reach > e.maxY
          ) {
            continue;
          }
          out.push(e.obj);
        }
      }
    }
    for (let i = 0; i < data.global.length; i++) {
      const obj = data.global[i];
      if (obj.visible) out.push(obj);
    }
    return out;
  }
  isTreePositionSafe(p, roadMargin = 2.6, footwayMargin = 0.8) {
    if (
      p.x < this.bounds.minX ||
      p.x > this.bounds.maxX ||
      p.z < this.bounds.minZ ||
      p.z > this.bounds.maxZ
    )
      return false;
    if (this.riverRings?.some((r) => inside(p, r))) return false;
    if (
      this.getBuildingsNear(p.x, p.z).some(
        (b) =>
          p.x >= b.minX &&
          p.x <= b.maxX &&
          p.z >= b.minZ &&
          p.z <= b.maxZ &&
          inside(p, b.points),
      )
    )
      return false;
    if (this.schoolGates?.some((g) => Math.hypot(p.x - g.x, p.z - g.z) < 14.5))
      return false;
    if (
      this.allGateClearances?.some(
        (g) => Math.hypot(p.x - g.x, p.z - g.z) < (g.radius || 14.5),
      )
    )
      return false;
    if (
      this.benhVienRhmHue?.entrance &&
      Math.hypot(p.x - this.benhVienRhmHue.entrance.x, p.z - this.benhVienRhmHue.entrance.z) < 14.5
    )
      return false;
    if (
      this.quocHocPark?.blocksTree(p.x, p.z) ||
      this.quocHocCampus?.blocksTree(p.x, p.z) ||
      this.haiBaTrungCampus?.blocksTree(p.x, p.z) ||
      this.nguyenChiDieuCampus?.blocksTree(p.x, p.z) ||
      this.caoThangCampus?.blocksTree(p.x, p.z) ||
      this.vincomPlaza?.blocksTree(p.x, p.z) ||
      this.quangTrungCampus?.blocksTree(p.x, p.z) ||
      this.quangTrungEastPrecinct?.blocksTree(p.x, p.z) ||
      this.benhVienRhmHue?.blocksTree(p.x, p.z) ||
      this.dongChuaCuuTheChurch?.blocksTree(p.x, p.z) ||
      this.youthPlayground?.blocksTree(p.x, p.z) ||
      this.ubndPalace?.blocksTree(p.x, p.z) ||
      this.hoChiMinhMuseum?.blocksTree(p.x, p.z) ||
      this.benTrangCafe?.blocksTree(p.x, p.z) ||
      this.museumParkingCafe?.blocksTree(p.x, p.z) ||
      this.hueCit?.blocksTree(p.x, p.z) ||
      this.hueHospital?.blocksTree(p.x, p.z) ||
      this.truongTienSurroundings?.blocksTree(p.x, p.z) ||
      this.dongDaCorridor?.blocksTree(p.x, p.z)
    )
      return false;
    if (
      this.campusWallSegments?.length &&
      hitsCampusWall(
        p,
        this.nearCampusWalls ? this.nearCampusWalls(p.x, p.z) : this.campusWallSegments,
        2.25,
      )
    )
      return false;
    const gx = Math.floor(p.x / 64);
    const gz = Math.floor(p.z / 64);
    for (let ox = -1; ox <= 1; ox++) {
      for (let oz = -1; oz <= 1; oz++) {
        for (const seg of this.roadGrid.get(`${gx + ox},${gz + oz}`) || []) {
          const hit = nearestPoint(p, [seg.a, seg.b]);
          const clearance =
            roadWidth(seg.road) / 2 +
            (isFootway(seg.road) ? footwayMargin : roadMargin);
          if (hit.distance < clearance) return false;
        }
      }
    }
    return true;
  }
  buildTreeGrid() {
    this.treeGrid = new Map();
    for (const p of this.treePositions) {
      const x0 = Math.floor((p.x - 1) / 32);
      const x1 = Math.floor((p.x + 1) / 32);
      const z0 = Math.floor((p.z - 1) / 32);
      const z1 = Math.floor((p.z + 1) / 32);
      for (let gx = x0; gx <= x1; gx++) {
        for (let gz = z0; gz <= z1; gz++) {
          const key = `${gx},${gz}`;
          if (!this.treeGrid.has(key)) this.treeGrid.set(key, []);
          this.treeGrid.get(key).push(p);
        }
      }
    }
  }
  hitsTree(x, z, referenceY) {
    if (Number.isFinite(referenceY) && referenceY >= 2.2) return false;
    if (
      (!Number.isFinite(referenceY) || referenceY < 1.8) &&
      this.quocHocPark?.hitsTree?.(x, z)
    ) {
      return true;
    }
    const list = this.treeGrid
      ? this.treeGrid.get(`${Math.floor(x / 32)},${Math.floor(z / 32)}`)
      : this.treePositions;
    if (!list?.length) return false;
    return list.some((p) => (x - p.x) ** 2 + (z - p.z) ** 2 < 0.75 ** 2);
  }
  campusStudents() {
    if (this._built && this._campusStudentsCache) {
      return this._campusStudentsCache;
    }
    const list = [
      this.quocHocCampus,
      this.haiBaTrungCampus,
      this.nguyenChiDieuCampus,
      this.caoThangCampus,
      this.quangTrungCampus,
      this.dongDaCorridor?.uniStudents
        ? { students: this.dongDaCorridor.uniStudents }
        : null,
    ].flatMap((campus) => campus?.students?.students || []);
    if (this._built) {
      this._campusStudentsCache = list;
    }
    return list;
  }
  getVendorPoints() {
    if (this._built && this._vendorPointsCache) {
      return this._vendorPointsCache;
    }
    const points = [
      ...(this.quangTrungCampus?.vendorPoints || []),
      ...(this.boardwalkView?.vendorPoints || []),
      ...(this.truongTienSurroundings?.vendorPoints || []),
      ...(this.snackSpots || []).map((spot) => ({
        id: `snack-vendor-${spot.id}`,
        title: spot.stallTitle || spot.title,
        vendorType: "snack-vendor",
        dialogue: "Mại dô, mại dô!",
        x: spot.x,
        y: spot.y,
        z: spot.z,
        callDistance: 10.5,
        rearmDistance: 17,
      })),
    ];
    if (this._built) {
      this._vendorPointsCache = points;
    }
    return points;
  }
  nearCampusWalls(x, z) {
    return this.campusWallGrid
      ? nearbyWalls(this.campusWallGrid, x, z)
      : this.campusWallSegments || [];
  }
  riverSurfaceAt(x, z, time = 0) {
    return 0.03 + Math.sin(time * 1.6 + x * 0.08 + z * 0.08) * 0.04;
  }
  getCaHueBoats() {
    return this.caHueBoats?.getAudioSources() || [];
  }
  _getRiverBoxes(activeRiver) {
    if (!activeRiver?.length) return [];
    if (
      this._riverBoxesSource === activeRiver &&
      this._riverBoxesLen === activeRiver.length &&
      this._riverBoxes
    ) {
      return this._riverBoxes;
    }
    const boxes = new Array(activeRiver.length);
    for (let i = 0; i < activeRiver.length; i++) {
      const ring = activeRiver[i];
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      if (ring?.length) {
        for (let j = 0; j < ring.length; j++) {
          const pt = ring[j];
          const px = pt.x;
          const pz = pt.z;
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (pz < minZ) minZ = pz;
          if (pz > maxZ) maxZ = pz;
        }
      }
      boxes[i] = { minX, maxX, minZ, maxZ };
    }
    this._riverBoxesSource = activeRiver;
    this._riverBoxesLen = activeRiver.length;
    this._riverBoxes = boxes;
    return boxes;
  }
  _isInRiver(x, z, activeRiver = this.riverRings || getRiver()) {
    if (!activeRiver?.length) return false;
    const boxes = this._getRiverBoxes(activeRiver);
    for (let i = 0; i < activeRiver.length; i++) {
      const b = boxes[i];
      if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) continue;
      if (inside({ x, z }, activeRiver[i])) return true;
    }
    return false;
  }
  hitsBridgePier(x, z, pad = 2.0) {
    const piers = [
      ...(this.phuXuanBridge?.piers || []),
      ...(this.truongTienBridge?.piers || []),
    ];
    for (const p of piers) {
      const dx = x - p.x;
      const dz = z - p.z;
      const alongN = Math.abs(dx * p.nx + dz * p.nz);
      const alongT = Math.abs(dx * p.tx + dz * p.tz);
      if (alongN < p.halfLen + pad && alongT < p.halfWidth + pad) return true;
    }
    return false;
  }
  canBoat(x, z, activeBoatIndex = -1) {
    if (!regionContains(this.region, x, z)) return false;
    if (
      x < this.bounds.minX ||
      x > this.bounds.maxX ||
      z < this.bounds.minZ ||
      z > this.bounds.maxZ
    ) {
      return false;
    }
    const activeRiver = this.riverRings || getRiver();
    if (!activeRiver?.length) return false;
    const buf = 2.2;
    if (
      !this._isInRiver(x, z, activeRiver) ||
      !this._isInRiver(x + buf, z, activeRiver) ||
      !this._isInRiver(x - buf, z, activeRiver) ||
      !this._isInRiver(x, z + buf, activeRiver) ||
      !this._isInRiver(x, z - buf, activeRiver)
    ) {
      return false;
    }
    if (this.biaPark?.isWaterBlocked?.(x, z, 2.0)) return false;
    if (this.fireflyPark?.isWaterBlocked?.(x, z, 2.0)) return false;
    if (this.phuXuanParkWalk?.isWaterBlocked?.(x, z, 2.0)) return false;
    if (this.fountainPark?.pedalDock?.isDockBlocked?.(x, z, activeBoatIndex)) {
      return false;
    }
    if (this.fireflyPark?.dragonDock?.isDockBlocked?.(x, z, activeBoatIndex === -2)) {
      return false;
    }
    if (this.boardwalkView?.mainPoints?.length) {
      const hit = nearestPoint({ x, z }, this.boardwalkView.mainPoints);
      if (hit.distance < (this.boardwalkView.halfWidth || 2.1) + 2.2) {
        return false;
      }
    }
    if (this.hitsBridgePier(x, z, 2.0)) return false;
    if (this.caHueBoats?.hitsBoat(x, z, 2.8)) return false;
    if (this.ambientSwanBoats?.hitsBoat(x, z, 1.8)) return false;
    if (
      this.truongTienBridge?.mooredBoats?.some(
        (b) => Math.hypot(x - b.x, z - b.z) < 5.6,
      )
    ) {
      return false;
    }
    return true;
  }
  canCruiseAt(x, z) {
    if (!regionContains(this.region, x, z)) return false;
    if (
      x < this.bounds.minX ||
      x > this.bounds.maxX ||
      z < this.bounds.minZ ||
      z > this.bounds.maxZ
    ) {
      return false;
    }
    const activeRiver = this.riverRings || getRiver();
    if (!activeRiver?.length) return false;
    const buf = 2.8;
    if (
      !this._isInRiver(x, z, activeRiver) ||
      !this._isInRiver(x + buf, z, activeRiver) ||
      !this._isInRiver(x - buf, z, activeRiver) ||
      !this._isInRiver(x, z + buf, activeRiver) ||
      !this._isInRiver(x, z - buf, activeRiver)
    ) {
      return false;
    }
    if (this.biaPark?.isWaterBlocked?.(x, z, 2.8)) return false;
    if (this.fireflyPark?.isWaterBlocked?.(x, z, 2.8)) return false;
    if (this.phuXuanParkWalk?.isWaterBlocked?.(x, z, 2.8)) return false;
    if (this.fountainPark?.pedalDock?.isDockBlocked?.(x, z, -1)) return false;
    if (this.fireflyPark?.dragonDock?.isDockBlocked?.(x, z, true)) return false;
    if (this.boardwalkView?.mainPoints?.length) {
      const hit = nearestPoint({ x, z }, this.boardwalkView.mainPoints);
      if (hit.distance < (this.boardwalkView.halfWidth || 2.1) + 3.0) {
        return false;
      }
    }
    if (this.hitsBridgePier(x, z, 3.2)) return false;
    if (
      this.truongTienBridge?.mooredBoats?.some(
        (b) => Math.hypot(x - b.x, z - b.z) < 7.0,
      )
    ) {
      return false;
    }
    return true;
  }
  canRide(x, z, referenceY) {
    if (this.station?.blocks(x, z)) return false;
    if (!regionContains(this.region, x, z)) return false;
    if (
      x < this.bounds.minX ||
      x > this.bounds.maxX ||
      z < this.bounds.minZ ||
      z > this.bounds.maxZ
    )
      return false;
    if (hitsCampusWall({ x, z }, this.nearCampusWalls(x, z))) return false;
    const nearRails = this.nearBoardwalkRails(x, z);
    if (
      nearRails.length &&
      hitsRail(
        { x, z, y: this.groundAt(x, z, referenceY) },
        nearRails,
      )
    )
      return false;
    const vincomRide = this.vincomPlaza?.canRide(x, z);
    if (vincomRide === false) return false;
    const hospRide = this.benhVienRhmHue?.canRide(x, z);
    if (hospRide === false) return false;
    const churchRide = this.dongChuaCuuTheChurch?.canRide(x, z);
    if (churchRide === false) return false;
    const eastRide = this.quangTrungEastPrecinct?.canRide(x, z);
    if (eastRide === false) return false;
    const surrRide = this.truongTienSurroundings?.canRide(x, z, referenceY);
    if (surrRide === false) return false;
    const ddRide = this.dongDaCorridor?.canRide(x, z, referenceY);
    if (ddRide === false) return false;
    const youthRide = this.youthPlayground?.canRide(x, z);
    if (youthRide === false) return false;
    const ubndRide = this.ubndPalace?.canRide(x, z);
    if (ubndRide === false) return false;
    const museumRide = this.hoChiMinhMuseum?.canRide(x, z);
    if (museumRide === false) return false;
    const benTrangRide = this.benTrangCafe?.canRide(x, z);
    if (benTrangRide === false) return false;
    const parkingCafeRide = this.museumParkingCafe?.canRide(x, z);
    if (parkingCafeRide === false) return false;
    const hueCitRide = this.hueCit?.canRide(x, z);
    if (hueCitRide === false) return false;
    const hueHospitalRide = this.hueHospital?.canRide(x, z);
    if (hueHospitalRide === false) return false;
    const inRiver = this._isInRiver(x, z);
    let treeChecked = false;
    let treeHit = false;
    const hitsAnyTree = () => {
      if (!treeChecked) {
        treeChecked = true;
        treeHit = Boolean(this.hitsTree(x, z, referenceY));
      }
      return treeHit;
    };
    if (this.boardwalkView && (!Number.isFinite(referenceY) || referenceY < 2.2)) {
      const bw = this.boardwalkView.queryDeck(x, z);
      if (bw.onBoardwalk) {
        if (bw.insideDeck && !hitsAnyTree()) return true;
        if (inRiver) return false;
      }
    }
    if (hitsAnyTree()) return false;
    if (surrRide === true) return true;
    const parkRide =
      Number.isFinite(referenceY) && referenceY >= 1.8
        ? null
        : this.quocHocPark?.canRide(x, z);
    if (parkRide !== null && parkRide !== undefined) return parkRide;
    const campusRide =
      this.quocHocCampus?.canRide(x, z) ??
      this.haiBaTrungCampus?.canRide(x, z) ??
      this.nguyenChiDieuCampus?.canRide(x, z) ??
      this.caoThangCampus?.canRide(x, z) ??
      this.quangTrungCampus?.canRide(x, z);
    if (campusRide === false) return false;
    if (eastRide === true) return true;
    if (ddRide === true) return true;
    if (
      youthRide === true ||
      ubndRide === true ||
      museumRide === true ||
      benTrangRide === true ||
      parkingCafeRide === true ||
      hueCitRide === true ||
      hueHospitalRide === true
    ) {
      return true;
    }
    if (campusRide === true) {
      const blockedByBuilding = this.getBuildingsNear(x, z).some(
        (b) =>
          x > b.minX &&
          x < b.maxX &&
          z > b.minZ &&
          z < b.maxZ &&
          inside({ x, z }, b.points),
      );
      if (!blockedByBuilding) return true;
    }
    const bridgeMod = this._areaMods?.BridgeView;
    if (this.truongTienRoad && bridgeMod?.truongTienDeckQuery) {
      const q = bridgeMod.truongTienDeckQuery(this.truongTienRoad, x, z);
      if (
        q.onBridge &&
        (!Number.isFinite(referenceY) ||
          referenceY >= 0.28 ||
          q.deckY < 1.85 ||
          Math.abs(q.deckY - referenceY) < 1.8)
      ) {
        if (q.allowed) return true;
        if (inRiver) return false;
      }
    }
    const hit = this.nearestRoad(x, z);
    if (inRiver) {
      if (
        hit.road &&
        (hit.road.tags?.bridge === "yes" ||
          hit.road.tags?.name === "Cầu Phú Xuân") &&
        hit.distance <= roadWidth(hit.road) / 2 + 0.4
      ) {
        return true;
      }
      return false;
    }
    if (hit.road && hit.distance < roadWidth(hit.road) / 2 + 1.2) return true;
    return !this.getBuildingsNear(x, z).some(
      (b) =>
        x > b.minX &&
        x < b.maxX &&
        z > b.minZ &&
        z < b.maxZ &&
        inside({ x, z }, b.points),
    );
  }
  resolveUnstuck(x, z, referenceY, out = null) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    if (this.canRide(x, z, referenceY)) {
      if (out) {
        out.x = x;
        out.z = z;
        return out;
      }
      return { x, z };
    }
    const yp = this.youthPlayground?.resolveUnstuck?.(x, z, 0.45, out);
    if (yp && this.canRide(yp.x, yp.z, referenceY)) return yp;
    const radii = [0.4, 0.85, 1.4, 2.1, 3.0, 4.2];
    for (let rIdx = 0; rIdx < radii.length; rIdx++) {
      const r = radii[rIdx];
      for (let aIdx = 0; aIdx < 12; aIdx++) {
        const a = (aIdx * Math.PI) / 6;
        const cx = x + Math.cos(a) * r;
        const cz = z + Math.sin(a) * r;
        if (this.canRide(cx, cz, referenceY)) {
          if (out) {
            out.x = cx;
            out.z = cz;
            return out;
          }
          return { x: cx, z: cz };
        }
      }
    }
    return null;
  }
  canPlaceCharm(x, z) {
    if (!regionContains(this.region, x, z)) return false;
    if (
      x < this.bounds.minX ||
      x > this.bounds.maxX ||
      z < this.bounds.minZ ||
      z > this.bounds.maxZ
    ) {
      return false;
    }
    const y = this.groundAt(x, z);
    if (!this.canRide(x, z, y)) return false;

    const bridgeMod = this._areaMods?.BridgeView;
    if (this.truongTienRoad && bridgeMod?.truongTienDeckQuery) {
      const q = bridgeMod.truongTienDeckQuery(this.truongTienRoad, x, z);
      if (q.onBridge) {
        if (!q.allowed) return false;
        const absLat = Math.abs(q.lat);
        const onRoadway = absLat <= bridgeMod.TRUONG_TIEN_ROAD_HALF - 0.65;
        const onWalkway =
          absLat >= bridgeMod.TRUONG_TIEN_WALK_INNER + 0.25 &&
          absLat <= bridgeMod.TRUONG_TIEN_WALK_OUTER - 0.45;
        return onRoadway || onWalkway;
      }
    }

    if (this.boardwalkView) {
      const bw = this.boardwalkView.queryDeck(x, z);
      if (bw.onBoardwalk) {
        return Boolean(bw.insideSafeMargin);
      }
    }

    const inRiver = this._isInRiver(x, z);
    const hit = this.nearestRoad(x, z);
    if (inRiver) {
      return Boolean(
        hit.road &&
          (hit.road.tags?.name === "Cầu Phú Xuân" ||
            hit.road.tags?.bridge === "yes") &&
          hit.distance <= Math.max(0.5, roadWidth(hit.road) / 2 - 0.6),
      );
    }

    return Boolean(
      hit.road &&
        hit.distance <= Math.max(0.45, roadWidth(hit.road) / 2 - 0.45),
    );
  }
  _shouldUpdateSubsystem(key, sub, position) {
    if (!sub || typeof sub.update !== "function") return false;
    if (!position) return true;
    this._subBounds ??= new Map();
    let bounds = this._subBounds.get(key);
    if (!bounds) {
      const objs = sub.animatedObjects;
      if (objs?.length) {
        const box = new THREE.Box3();
        let any = false;
        for (let i = 0; i < objs.length; i++) {
          const obj = objs[i];
          if (!obj) continue;
          obj.updateWorldMatrix?.(true, false);
          box.expandByObject(obj);
          any = true;
        }
        if (any && !box.isEmpty()) {
          const cx = (box.min.x + box.max.x) * 0.5;
          const cz = (box.min.z + box.max.z) * 0.5;
          const halfDiag = Math.hypot(
            (box.max.x - box.min.x) * 0.5,
            (box.max.z - box.min.z) * 0.5,
          );
          const pad = this.quality?.mobile ? 175 : 260;
          const r = halfDiag + pad;
          bounds = { cx, cz, cullDistSq: r * r, initialized: false };
        }
      }
      if (!bounds) {
        bounds = { always: true };
      }
      this._subBounds.set(key, bounds);
    }
    if (bounds.always) return true;
    if (!bounds.initialized) {
      bounds.initialized = true;
      return true;
    }
    const dx = position.x - bounds.cx;
    const dz = position.z - bounds.cz;
    return dx * dx + dz * dz <= bounds.cullDistSq;
  }
  update(time, position) {
    if (this.waterMaterial) this.waterMaterial.userData.time.value = time;
    this.poeticSky?.update?.(time, position);
    if (this._shouldUpdateSubsystem("truongTienBridge", this.truongTienBridge, position))
      this.truongTienBridge.update(time);
    this.caHueBoats?.update?.(time, position);
    this.ambientSwanBoats?.update?.(time, position);
    this.biaPark?.update?.(time, position);
    this.fireflyPark?.update?.(time, position);
    this.fountainPark?.update?.(time, position);
    this.phuXuanParkWalk?.update?.(time, position);
    this.benMeVista?.update?.(time, position);
    if (
      this.northBankVista &&
      (this.region?.id === "quoc-hoc" ||
        this._shouldUpdateSubsystem("northBankVista", this.northBankVista, position))
    ) {
      this.northBankVista.update(time);
    }
    if (this._shouldUpdateSubsystem("youthPlayground", this.youthPlayground, position))
      this.youthPlayground.update(time);
    if (this._shouldUpdateSubsystem("ubndPalace", this.ubndPalace, position))
      this.ubndPalace.update(time);
    if (this._shouldUpdateSubsystem("hoChiMinhMuseum", this.hoChiMinhMuseum, position))
      this.hoChiMinhMuseum.update(time);
    if (this._shouldUpdateSubsystem("benTrangCafe", this.benTrangCafe, position))
      this.benTrangCafe.update(time);
    if (this._shouldUpdateSubsystem("museumParkingCafe", this.museumParkingCafe, position))
      this.museumParkingCafe.update(time);
    if (this._shouldUpdateSubsystem("hueCit", this.hueCit, position))
      this.hueCit.update(time);
    if (this._shouldUpdateSubsystem("hueHospital", this.hueHospital, position))
      this.hueHospital.update(time);
    if (this._shouldUpdateSubsystem("propertyEnclosures", this.propertyEnclosures, position))
      this.propertyEnclosures.update(time);
    if (this._shouldUpdateSubsystem("quocHocCampus", this.quocHocCampus, position))
      this.quocHocCampus.update(time, position);
    if (this._shouldUpdateSubsystem("haiBaTrungCampus", this.haiBaTrungCampus, position))
      this.haiBaTrungCampus.update(time, position);
    if (this._shouldUpdateSubsystem("nguyenChiDieuCampus", this.nguyenChiDieuCampus, position))
      this.nguyenChiDieuCampus.update(time, position);
    if (this._shouldUpdateSubsystem("caoThangCampus", this.caoThangCampus, position))
      this.caoThangCampus.update(time, position);
    if (this._shouldUpdateSubsystem("quangTrungCampus", this.quangTrungCampus, position))
      this.quangTrungCampus.update(time, position);
    if (this._shouldUpdateSubsystem("quangTrungEastPrecinct", this.quangTrungEastPrecinct, position))
      this.quangTrungEastPrecinct.update(time, position);
    if (this._shouldUpdateSubsystem("boardwalkView", this.boardwalkView, position))
      this.boardwalkView.update(time);
    if (this._shouldUpdateSubsystem("truongTienSurroundings", this.truongTienSurroundings, position))
      this.truongTienSurroundings.update(time);
    if (this._shouldUpdateSubsystem("dongDaCorridor", this.dongDaCorridor, position))
      this.dongDaCorridor.update(time, position);
    if (position) {
      this.grass?.update(position);
      this.pedestrianLife?.update(time, position);
      if (this.sun?.castShadow) {
        const lastSun = this._lastSunPos;
        if (
          !lastSun ||
          (position.x - lastSun.x) ** 2 + (position.z - lastSun.z) ** 2 >= 4.0
        ) {
          this._lastSunPos = { x: position.x, z: position.z };
          this.sun.position.set(position.x - 70, 160, position.z + 70);
          this.sun.target.position.set(position.x, 0, position.z);
          this.sun.target.updateMatrixWorld();
        }
      }
      const labels = (this._allLabels ??= [
        ...(this.areaLabels || []),
        ...(this.buildingLabels || []),
      ]);
      for (let i = 0; i < labels.length; i++) {
        const label = labels[i];
        const vis = label.position.distanceToSquared(position) < 12100;
        label.visible = vis;
        if (vis) {
          label.rotation.y = Math.atan2(
            position.x - label.position.x,
            position.z - label.position.z,
          );
        }
      }
    }
  }
  async loadDetailedTrees() {
    const gltf = await loadSharedModel(
      new URL("../../assets/models/trees_v4.glb", import.meta.url).href,
    );
    if (this.disposed) return;
    const template =
        gltf.scene.getObjectByName("Tree_CoastLiveOak_V4") || gltf.scene,
      bounds = new THREE.Box3().setFromObject(template),
      height = bounds.max.y - bounds.min.y || 1,
      castShadow = Boolean(this.quality?.shadows);
    let shrubGeo = null;
    let shrubMatA = null;
    let shrubMatB = null;
    for (const [i, p] of this.treePositions.entries()) {
      if (i % 7 === 0) continue;
      const tree = template.clone(true),
        scale = (i % 5 === 0 ? 3 : 6 + (i % 6)) / height;
      tree.scale.setScalar(scale);
      tree.position.set(p.x, -bounds.min.y * scale, p.z);
      tree.rotation.y = i * 2.4;
      if (castShadow && i % 2 === 0) {
        tree.traverse((o) => {
          if (o.isMesh) o.castShadow = true;
        });
      }
      this.scene.add(tree);
      const shrubPos = { x: p.x + 1.6, z: p.z + 1.5 };
      if (
        i % 3 === 0 &&
        (!this.isTreePositionSafe || this.isTreePositionSafe(shrubPos, 2.5, 0.8))
      ) {
        shrubGeo ||= new THREE.SphereGeometry(1.1, 10, 7);
        shrubMatA ||= mat("#527f46");
        shrubMatB ||= mat("#8d9d53");
        const shrub = new THREE.Mesh(shrubGeo, i % 2 ? shrubMatA : shrubMatB);
        shrub.scale.set(1, 0.65, 1);
        shrub.position.set(shrubPos.x, 0.65, shrubPos.z);
        this.scene.add(shrub);
      }
    }
  }
  drawMap(ctx, bike, districts, selected, actors, options = {}) {
    if (bike?.position) {
      appendTrailPoint(this.trail, bike.position.x, bike.position.z);
    }
    renderAreaMap(ctx, {
      regionId: this.region?.id,
      bounds: this.bounds,
      riverRings: this.riverRings || getRiver(),
      roads: this.renderRoads || getRoads(),
      mainRoads: getMainRoads(),
      district: districts.find((d) => d.id === selected),
      landmarks: this.landmarks,
      bike,
      trail: this.trail,
      remotePlayers: options.remotePlayers || [],
      charms: options.charms || [],
      expOrbs: options.expOrbs || [],
      monsters: options.monsters || [],
      npcs: options.npcs || [],
      staticCache: this.staticMapCache,
    });
  }
}
