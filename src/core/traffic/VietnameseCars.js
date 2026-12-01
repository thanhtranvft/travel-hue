import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { mat } from "../shared/architecture/shared.js";

export const CAR_MODEL_IDS = [
  "vf2",
  "vf3",
  "vf5-taxi",
  "kia-seltos",
  "toyota-vios",
];

export const VIETNAMESE_CAR_PALETTES = {
  vf2: [
    "#f5c524", // Sunny Yellow
    "#cf2a22", // Crimson Red
    "#7fd1c3", // Pastel Mint
    "#f2f1eb", // Ivory White
    "#4b97d6", // Sky Blue
    "#eb7528", // Sunset Orange
  ],
  vf3: [
    "#f2f4f6", // Pearl White
    "#f4c92d", // Summer Yellow
    "#8cd2bc", // Urban Mint
    "#747c84", // Zenith Grey
    "#5596ca", // Sky Blue
    "#c92c2c", // Ruby Red
    "#77966b", // Sage Green
  ],
  "vf5-taxi": [
    "#0fd4c6", // Xanh SM Signature Cyan
    "#18dfd0", // Bright Aqua Xanh SM
    "#06b8ab", // Deep Cyan Xanh SM
    "#f2f4f6", // White Xanh SM / Taxi
    "#f4c82d", // Classic Yellow Taxi Accent
  ],
  "kia-seltos": [
    "#b82228", // Fiery Red
    "#f1f4f7", // Glacial White
    "#5c646d", // Steel Grey
    "#20252b", // Aurora Black
    "#254f7c", // Imperial Blue
    "#d06a2c", // Copper Orange
  ],
  "toyota-vios": [
    "#555a60", // Metallic Dark Grey
    "#f2f4f6", // Pearl White
    "#1d2126", // Attitude Black
    "#b8c0c8", // Silver Metallic
    "#c7b495", // Champagne Beige
    "#a8262a", // Crimson Red
  ],
};

const _texCache = new Map();
const _geoCache = new Map();
const _matCache = new Map();

function cachedMat(key, factory) {
  if (!_matCache.has(key)) {
    _matCache.set(key, factory());
  }
  return _matCache.get(key);
}

function getSharedMaterials() {
  return {
    tire: cachedMat("tire", () => mat("#1c2024", 0.88, 0.04)),
    steelRim: cachedMat("steelRim", () => mat("#cfd6dc", 0.36, 0.68)),
    darkRim: cachedMat("darkRim", () => mat("#272b30", 0.42, 0.55)),
    alloyRim: cachedMat("alloyRim", () => mat("#dce2e8", 0.22, 0.85)),
    cladding: cachedMat("cladding", () => mat("#24282d", 0.82, 0.08)),
    glossBlack: cachedMat("glossBlack", () => mat("#15181c", 0.24, 0.32)),
    chrome: cachedMat("chrome", () => mat("#e4e9ee", 0.16, 0.9)),
    glass: cachedMat(
      "glass",
      () =>
        new THREE.MeshStandardMaterial({
          color: "#223745",
          roughness: 0.12,
          metalness: 0.55,
        }),
    ),
    headlight: cachedMat(
      "headlight",
      () =>
        new THREE.MeshStandardMaterial({
          color: "#fff8df",
          emissive: "#ffebb5",
          emissiveIntensity: 0.42,
          roughness: 0.16,
          metalness: 0.1,
        }),
    ),
    ledDrl: cachedMat(
      "ledDrl",
      () =>
        new THREE.MeshStandardMaterial({
          color: "#f4fbff",
          emissive: "#d8f4ff",
          emissiveIntensity: 0.6,
          roughness: 0.15,
        }),
    ),
    taillight: cachedMat(
      "taillight",
      () =>
        new THREE.MeshStandardMaterial({
          color: "#d12727",
          emissive: "#7c1111",
          emissiveIntensity: 0.35,
          roughness: 0.25,
          metalness: 0.15,
        }),
    ),
    silverSkid: cachedMat("silverSkid", () => mat("#b8c0c7", 0.38, 0.62)),
    roofRail: cachedMat("roofRail", () => mat("#c9d0d6", 0.32, 0.72)),
  };
}

function getPaintMat(color, gloss = 0.28, metal = 0.38) {
  return cachedMat(`paint:${color}:${gloss}:${metal}`, () =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: gloss,
      metalness: metal,
    }),
  );
}

function getCanvasTexture(key, width, height, draw) {
  if (_texCache.has(key)) return _texCache.get(key);
  if (typeof document === "undefined") {
    _texCache.set(key, null);
    return null;
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  _texCache.set(key, tex);
  return tex;
}

function getPlateMaterial(text = "75A-368.86", dark = false) {
  const key = `plate:${text}:${dark}`;
  return cachedMat(key, () => {
    const tex = getCanvasTexture(key, 192, 56, (ctx, w, h) => {
      ctx.fillStyle = dark ? "#181c20" : "#f4f6f8";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = dark ? "#4b525a" : "#222830";
      ctx.lineWidth = 4;
      ctx.strokeRect(3, 3, w - 6, h - 6);
      ctx.fillStyle = dark ? "#f5f8fb" : "#161a1f";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "bold 26px 'Be Vietnam Pro', Arial, sans-serif";
      ctx.fillText(text, w / 2, h / 2 + 1);
    });
    return new THREE.MeshStandardMaterial({
      color: tex ? "#ffffff" : dark ? "#181c20" : "#f4f6f8",
      map: tex,
      roughness: 0.4,
      metalness: 0.1,
    });
  });
}

function getTaxiRoofMaterial() {
  return cachedMat("taxi-roof-sign", () => {
    const tex = getCanvasTexture("taxi-roof-sign", 256, 80, (ctx, w, h) => {
      ctx.fillStyle = "#f9fbfc";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#04b5a7";
      ctx.fillRect(0, 0, w, 12);
      ctx.fillRect(0, h - 12, w, 12);
      ctx.fillStyle = "#06887e";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "900 32px 'Be Vietnam Pro', Arial, sans-serif";
      ctx.fillText("TAXI XANH", w / 2, h / 2 + 1);
    });
    return new THREE.MeshStandardMaterial({
      color: tex ? "#ffffff" : "#f8fbfb",
      map: tex,
      emissive: "#8ff5ea",
      emissiveIntensity: 0.32,
      roughness: 0.35,
    });
  });
}

function getTaxiDoorMaterial(bodyColor) {
  const key = `taxi-door:${bodyColor}`;
  return cachedMat(key, () => {
    const tex = getCanvasTexture(key, 256, 72, (ctx, w, h) => {
      ctx.fillStyle = bodyColor;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, h - 10, w, 4);
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "900 28px 'Be Vietnam Pro', Arial, sans-serif";
      ctx.fillText("XANH SM", w / 2, h / 2 - 4);
    });
    return new THREE.MeshStandardMaterial({
      color: tex ? "#ffffff" : bodyColor,
      map: tex,
      roughness: 0.32,
      metalness: 0.2,
    });
  });
}

function getGrilleTexture(kind) {
  return cachedMat(`grille:${kind}`, () => {
    const tex = getCanvasTexture(`grille:${kind}`, 256, 96, (ctx, w, h) => {
      ctx.fillStyle = "#171a1e";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = kind === "tiger" ? "#2e343c" : "#262a30";
      for (let y = 8; y < h - 8; y += 12) {
        const shift = (y / 12) % 2 ? 8 : 0;
        for (let x = 8 + shift; x < w - 8; x += 16) {
          ctx.fillRect(x, y, 8, 6);
        }
      }
      if (kind === "tiger") {
        ctx.strokeStyle = "#d5dce3";
        ctx.lineWidth = 5;
        ctx.strokeRect(4, 4, w - 8, h - 8);
      }
    });
    return new THREE.MeshStandardMaterial({
      color: tex ? "#ffffff" : "#1a1e22",
      map: tex,
      roughness: 0.55,
      metalness: 0.25,
    });
  });
}

function extrudedProfile(key, pts, width, bevel = 0.04) {
  const cacheKey = `ext:${key}:${width}:${bevel}`;
  if (_geoCache.has(cacheKey)) return _geoCache.get(cacheKey);
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    shape.lineTo(pts[i][0], pts[i][1]);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.05, width - bevel * 2),
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 6,
  });
  // Center along Z then rotate -PI/2 around Y so Shape X -> +Z (forward), Shape Y -> +Y (up), Extrude depth -> X width
  geo.translate(0, 0, -(width - bevel * 2) / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  _geoCache.set(cacheKey, geo);
  return geo;
}

function boxGeo(w, h, d) {
  const key = `box:${w.toFixed(3)}:${h.toFixed(3)}:${d.toFixed(3)}`;
  if (!_geoCache.has(key)) _geoCache.set(key, new THREE.BoxGeometry(w, h, d));
  return _geoCache.get(key);
}

function cylGeo(rt, rb, h, seg = 14) {
  const key = `cyl:${rt.toFixed(3)}:${rb.toFixed(3)}:${h.toFixed(3)}:${seg}`;
  if (!_geoCache.has(key)) {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg);
    g.rotateZ(Math.PI / 2);
    _geoCache.set(key, g);
  }
  return _geoCache.get(key);
}

function cylZGeo(rt, rb, h, seg = 14) {
  const key = `cylZ:${rt.toFixed(3)}:${rb.toFixed(3)}:${h.toFixed(3)}:${seg}`;
  if (!_geoCache.has(key)) {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg);
    g.rotateX(Math.PI / 2);
    _geoCache.set(key, g);
  }
  return _geoCache.get(key);
}

function addPart(group, geo, material, pos, rot) {
  const mesh = new THREE.Mesh(geo, material);
  if (pos) mesh.position.set(pos[0], pos[1], pos[2]);
  if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function addWheels(group, mats, { halfTrack, wheelZ, wheelR, width = 0.2, style = "alloy" }) {
  const tireGeo = cylGeo(wheelR, wheelR, width, 16);
  const rimGeo = cylGeo(wheelR * 0.62, wheelR * 0.62, width + 0.02, 14);
  const hubGeo = cylGeo(wheelR * 0.22, wheelR * 0.22, width + 0.04, 10);
  const rimMat =
    style === "black"
      ? mats.darkRim
      : style === "steel"
        ? mats.steelRim
        : mats.alloyRim;
  const spokeMat = style === "alloy" ? mats.darkRim : mats.chrome;

  for (const sx of [-1, 1]) {
    for (const wz of wheelZ) {
      addPart(group, tireGeo, mats.tire, [sx * halfTrack, wheelR, wz]);
      addPart(group, rimGeo, rimMat, [sx * halfTrack, wheelR, wz]);
      addPart(group, hubGeo, spokeMat, [sx * halfTrack, wheelR, wz]);
    }
  }
}

function addWheelArches(group, mats, { halfTrack, wheelZ, archR, archThick = 0.08 }) {
  for (const sx of [-1, 1]) {
    for (const wz of wheelZ) {
      const arch = addPart(
        group,
        boxGeo(0.11, archR * 0.55, archR * 2.15),
        mats.cladding,
        [sx * (halfTrack + 0.01), archR * 1.05, wz],
      );
      arch.scale.set(1, 1, 1);
      addPart(
        group,
        boxGeo(0.12, archThick, archR * 1.45),
        mats.cladding,
        [sx * (halfTrack + 0.015), archR * 1.38, wz],
      );
    }
  }
}

function addVinFastVBar(group, mats, { width, y, z, led = false, barH = 0.055 }) {
  const matWing = led ? mats.ledDrl : mats.chrome;
  const halfSpan = width * 0.42;
  // Horizontal wings slightly angled down toward center V
  for (const sx of [-1, 1]) {
    addPart(
      group,
      boxGeo(halfSpan, barH, 0.045),
      matWing,
      [sx * (halfSpan * 0.5 + 0.07), y + 0.02, z],
      [0, 0, sx * 0.04],
    );
    // Center V arms
    addPart(
      group,
      boxGeo(0.13, barH * 0.95, 0.05),
      mats.chrome,
      [sx * 0.05, y - 0.01, z + 0.01],
      [0, 0, sx * 0.72],
    );
  }
}

function addMirrorsAndHandles(group, mats, { halfW, mirrorY, mirrorZ, handleY, handleZs, mirrorMat }) {
  for (const sx of [-1, 1]) {
    addPart(
      group,
      boxGeo(0.16, 0.1, 0.17),
      mirrorMat,
      [sx * (halfW + 0.07), mirrorY, mirrorZ],
    );
    for (const hz of handleZs) {
      addPart(
        group,
        boxGeo(0.04, 0.045, 0.16),
        mats.glossBlack,
        [sx * (halfW + 0.01), handleY, hz],
      );
    }
  }
}

function buildVF2(color, plateText) {
  const g = new THREE.Group();
  g.name = "car-vinfast-vf2";
  const mats = getSharedMaterials();
  const paint = getPaintMat(color, 0.26, 0.36);

  // Compact rounded micro-EV body (length ~2.96m, width 1.54m, height 1.58m)
  const lowerGeo = extrudedProfile(
    "vf2-lower",
    [
      [-1.44, 0.24],
      [1.36, 0.22],
      [1.46, 0.46],
      [1.38, 0.88],
      [0.86, 0.98],
      [-1.34, 0.98],
      [-1.46, 0.56],
    ],
    1.54,
    0.045,
  );
  addPart(g, lowerGeo, paint);

  const cabinGeo = extrudedProfile(
    "vf2-cabin",
    [
      [-1.28, 0.94],
      [0.84, 0.94],
      [0.36, 1.56],
      [-1.02, 1.56],
      [-1.28, 1.24],
    ],
    1.38,
    0.04,
  );
  addPart(g, cabinGeo, paint);

  // Front & rear windshields + 2-door side glass
  addPart(g, boxGeo(1.16, 0.46, 0.06), mats.glass, [0, 1.26, 0.62], [-0.56, 0, 0]);
  addPart(g, boxGeo(1.12, 0.42, 0.06), mats.glass, [0, 1.25, -1.16], [0.42, 0, 0]);
  addPart(g, boxGeo(1.41, 0.42, 1.32), mats.glass, [0, 1.24, -0.32]);
  // Black B-pillar divider between door & rear quarter glass
  addPart(g, boxGeo(1.43, 0.48, 0.1), mats.glossBlack, [0, 1.25, -0.36]);

  // Matte-black front & rear lower bumper fascia
  addPart(g, boxGeo(1.42, 0.28, 0.12), mats.cladding, [0, 0.37, 1.44]);
  addPart(g, boxGeo(1.38, 0.24, 0.12), mats.cladding, [0, 0.36, -1.43]);

  // Signature VF2 round black-bezel circular LED headlights + chrome V-bar
  const bezelGeo = cylZGeo(0.115, 0.115, 0.08, 14);
  const lampGeo = cylZGeo(0.075, 0.075, 0.09, 12);
  for (const sx of [-1, 1]) {
    addPart(g, bezelGeo, mats.glossBlack, [sx * 0.52, 0.75, 1.43]);
    addPart(g, lampGeo, mats.headlight, [sx * 0.52, 0.75, 1.44]);
    addPart(g, boxGeo(0.18, 0.18, 0.06), mats.taillight, [sx * 0.54, 0.76, -1.45]);
  }
  addVinFastVBar(g, mats, { width: 0.94, y: 0.77, z: 1.46, led: false, barH: 0.045 });

  // VF2 front & rear plates
  addPart(g, boxGeo(0.42, 0.12, 0.02), getPlateMaterial("VF 2", true), [0, 0.39, 1.51]);
  addPart(g, boxGeo(0.42, 0.12, 0.02), getPlateMaterial(plateText, false), [0, 0.42, -1.5]);

  addMirrorsAndHandles(g, mats, {
    halfW: 0.76,
    mirrorY: 0.98,
    mirrorZ: 0.48,
    handleY: 0.84,
    handleZs: [-0.22],
    mirrorMat: mats.glossBlack,
  });
  addWheels(g, mats, {
    halfTrack: 0.71,
    wheelZ: [-0.94, 0.94],
    wheelR: 0.27,
    width: 0.18,
    style: "black",
  });
  return g;
}

function buildVF3(color, plateText, index = 0) {
  const g = new THREE.Group();
  g.name = "car-vinfast-vf3";
  const mats = getSharedMaterials();
  const paint = getPaintMat(color, 0.28, 0.32);

  // Boxy mini-SUV lower body (length ~3.18m, width 1.66m, height 1.62m)
  const lowerGeo = extrudedProfile(
    "vf3-lower",
    [
      [-1.54, 0.28],
      [1.54, 0.28],
      [1.58, 0.58],
      [1.52, 0.96],
      [0.92, 1.02],
      [-1.52, 1.02],
      [-1.58, 0.62],
    ],
    1.62,
    0.035,
  );
  addPart(g, lowerGeo, paint);

  // Upright boxy cabin with signature chunky body-color C-pillar bridge
  const cabinGeo = extrudedProfile(
    "vf3-cabin",
    [
      [-1.44, 0.98],
      [0.9, 0.98],
      [0.54, 1.6],
      [-1.34, 1.6],
      [-1.44, 1.32],
    ],
    1.46,
    0.035,
  );
  addPart(g, cabinGeo, paint);

  // Upright windshield, rear window & boxy side windows
  addPart(g, boxGeo(1.26, 0.48, 0.06), mats.glass, [0, 1.29, 0.73], [-0.38, 0, 0]);
  addPart(g, boxGeo(1.24, 0.44, 0.06), mats.glass, [0, 1.3, -1.4], [0.22, 0, 0]);
  addPart(g, boxGeo(1.49, 0.44, 1.56), mats.glass, [0, 1.29, -0.26]);
  // Signature VF3 chunky body-color C-pillar wrap + black B-pillar
  addPart(g, boxGeo(1.52, 0.56, 0.36), paint, [0, 1.32, -1.24]);
  addPart(g, boxGeo(1.51, 0.48, 0.14), mats.glossBlack, [0, 1.3, -0.34]);

  // Rugged matte-black bumpers, lower side rockers, and squared wheel-arch cladding
  addPart(g, boxGeo(1.66, 0.28, 0.16), mats.cladding, [0, 0.38, 1.56]);
  addPart(g, boxGeo(1.66, 0.28, 0.16), mats.cladding, [0, 0.38, -1.55]);
  addPart(g, boxGeo(1.66, 0.14, 2.55), mats.cladding, [0, 0.31, 0]);
  addWheelArches(g, mats, { halfTrack: 0.77, wheelZ: [-1.04, 1.02], archR: 0.31, archThick: 0.09 });

  // Signature VF3 wide gloss-black grille band with rectangular dual headlights + chrome V-wing
  addPart(g, boxGeo(1.46, 0.26, 0.08), mats.glossBlack, [0, 0.78, 1.54]);
  for (const sx of [-1, 1]) {
    addPart(g, boxGeo(0.28, 0.18, 0.06), mats.headlight, [sx * 0.55, 0.78, 1.56]);
    addPart(g, boxGeo(0.22, 0.22, 0.06), mats.taillight, [sx * 0.62, 0.78, -1.55]);
  }
  addVinFastVBar(g, mats, { width: 1.18, y: 0.79, z: 1.57, led: false, barH: 0.048 });
  addPart(g, boxGeo(0.44, 0.12, 0.02), getPlateMaterial("VF 3", true), [0, 0.39, 1.65]);
  addPart(g, boxGeo(0.44, 0.12, 0.02), getPlateMaterial(plateText, false), [0, 0.42, -1.64]);

  addMirrorsAndHandles(g, mats, {
    halfW: 0.81,
    mirrorY: 1.04,
    mirrorZ: 0.62,
    handleY: 0.86,
    handleZs: [-0.28],
    mirrorMat: mats.cladding,
  });
  addWheels(g, mats, {
    halfTrack: 0.76,
    wheelZ: [-1.04, 1.02],
    wheelR: 0.3,
    width: 0.2,
    style: index % 2 === 0 ? "steel" : "black",
  });
  return g;
}

function buildVF5Taxi(color, plateText) {
  const g = new THREE.Group();
  g.name = "car-vinfast-vf5-taxi";
  const mats = getSharedMaterials();
  const paint = getPaintMat(color, 0.22, 0.35);

  // Sporty VF5 urban crossover (length ~3.96m, width 1.72m, height 1.58m)
  const lowerGeo = extrudedProfile(
    "vf5-lower",
    [
      [-1.92, 0.28],
      [1.82, 0.26],
      [1.96, 0.5],
      [1.88, 0.86],
      [0.98, 0.98],
      [-1.82, 1.02],
      [-1.96, 0.62],
    ],
    1.7,
    0.045,
  );
  addPart(g, lowerGeo, paint);

  const cabinGeo = extrudedProfile(
    "vf5-cabin",
    [
      [-1.72, 0.96],
      [0.96, 0.96],
      [0.34, 1.54],
      [-1.48, 1.54],
      [-1.76, 1.18],
    ],
    1.46,
    0.04,
  );
  addPart(g, cabinGeo, paint);

  // Raked windshield, rear hatch glass, black pillars & side greenhouse
  addPart(g, boxGeo(1.24, 0.48, 0.06), mats.glass, [0, 1.25, 0.64], [-0.72, 0, 0]);
  addPart(g, boxGeo(1.2, 0.42, 0.06), mats.glass, [0, 1.26, -1.6], [0.58, 0, 0]);
  addPart(g, boxGeo(1.49, 0.4, 1.82), mats.glass, [0, 1.25, -0.42]);
  // Signature floating C-pillar black slash & B-pillar
  addPart(g, boxGeo(1.51, 0.46, 0.14), mats.glossBlack, [0, 1.26, -0.35]);
  addPart(g, boxGeo(1.51, 0.24, 0.24), mats.glossBlack, [0, 1.38, -1.42], [0.45, 0, 0]);
  // Rear spoiler lip
  addPart(g, boxGeo(1.36, 0.08, 0.22), paint, [0, 1.54, -1.56]);

  // Black lower bumper, wheel-arch cladding & rocker skirts
  addPart(g, boxGeo(1.66, 0.26, 0.16), mats.cladding, [0, 0.37, 1.92]);
  addPart(g, boxGeo(1.66, 0.26, 0.16), mats.cladding, [0, 0.37, -1.91]);
  addPart(g, boxGeo(1.72, 0.12, 3.1), mats.cladding, [0, 0.3, 0]);
  addWheelArches(g, mats, { halfTrack: 0.79, wheelZ: [-1.24, 1.24], archR: 0.3, archThick: 0.075 });

  // Signature VF5 full-width glowing white V-wing DRL strip + low recessed bumper headlights
  addVinFastVBar(g, mats, { width: 1.48, y: 0.87, z: 1.92, led: true, barH: 0.042 });
  for (const sx of [-1, 1]) {
    addPart(g, boxGeo(0.28, 0.16, 0.08), mats.glossBlack, [sx * 0.62, 0.56, 1.92]);
    addPart(g, boxGeo(0.2, 0.1, 0.06), mats.headlight, [sx * 0.62, 0.56, 1.95]);
  }
  // Rear connected V taillight
  addVinFastVBar(g, mats, { width: 1.4, y: 0.92, z: -1.93, led: false, barH: 0.045 });
  for (const sx of [-1, 1]) {
    addPart(g, boxGeo(0.32, 0.12, 0.06), mats.taillight, [sx * 0.58, 0.92, -1.94]);
  }

  // Xanh SM Taxi Roof Light Box + Side Door Taxi Branding + Yellow Taxi Plate
  const taxiMat = getTaxiRoofMaterial();
  addPart(g, boxGeo(0.56, 0.18, 0.28), taxiMat, [0, 1.64, -0.35]);
  const doorDecalMat = getTaxiDoorMaterial(color);
  for (const sx of [-1, 1]) {
    addPart(g, boxGeo(0.025, 0.26, 0.92), doorDecalMat, [sx * 0.855, 0.66, 0.08]);
  }
  addPart(g, boxGeo(0.46, 0.12, 0.02), getPlateMaterial("75E-008.68", true), [0, 0.42, 2.0]);
  addPart(g, boxGeo(0.46, 0.12, 0.02), getPlateMaterial(plateText, false), [0, 0.44, -1.99]);

  addMirrorsAndHandles(g, mats, {
    halfW: 0.84,
    mirrorY: 1.0,
    mirrorZ: 0.56,
    handleY: 0.84,
    handleZs: [-0.52, 0.2],
    mirrorMat: paint,
  });
  addWheels(g, mats, {
    halfTrack: 0.78,
    wheelZ: [-1.24, 1.24],
    wheelR: 0.3,
    width: 0.2,
    style: "black",
  });
  return g;
}

function buildKiaSeltos(color, plateText, twoToneRoof = false) {
  const g = new THREE.Group();
  g.name = "car-kia-seltos";
  const mats = getSharedMaterials();
  const paint = getPaintMat(color, 0.24, 0.42);
  const roofPaint = twoToneRoof ? mats.glossBlack : paint;

  // Muscular compact SUV (length ~4.36m, width 1.80m, height 1.64m)
  const lowerGeo = extrudedProfile(
    "seltos-lower",
    [
      [-2.12, 0.3],
      [2.02, 0.28],
      [2.16, 0.54],
      [2.1, 0.96],
      [1.02, 1.04],
      [-2.04, 1.06],
      [-2.16, 0.66],
    ],
    1.78,
    0.045,
  );
  addPart(g, lowerGeo, paint);

  const cabinGeo = extrudedProfile(
    "seltos-cabin",
    [
      [-1.92, 1.0],
      [1.0, 1.0],
      [0.36, 1.6],
      [-1.68, 1.6],
      [-1.94, 1.24],
    ],
    1.54,
    0.04,
  );
  addPart(g, cabinGeo, roofPaint);

  // Windshield, rear glass, floating roof black pillars
  addPart(g, boxGeo(1.32, 0.48, 0.06), mats.glass, [0, 1.32, 0.68], [-0.7, 0, 0]);
  addPart(g, boxGeo(1.28, 0.44, 0.06), mats.glass, [0, 1.33, -1.78], [0.55, 0, 0]);
  addPart(g, boxGeo(1.57, 0.42, 2.1), mats.glass, [0, 1.32, -0.45]);
  addPart(g, boxGeo(1.59, 0.48, 0.14), mats.glossBlack, [0, 1.33, -0.35]);
  // Silver roof rails
  for (const sx of [-1, 1]) {
    addPart(g, boxGeo(0.07, 0.06, 1.7), mats.roofRail, [sx * 0.62, 1.63, -0.65]);
  }

  // Wide Tiger-Nose black mesh grille + bright chrome upper & lower U-surround
  addPart(g, boxGeo(1.18, 0.34, 0.08), getGrilleTexture("tiger"), [0, 0.74, 2.13]);
  addPart(g, boxGeo(1.26, 0.045, 0.09), mats.chrome, [0, 0.91, 2.14]);
  addPart(g, boxGeo(1.14, 0.045, 0.09), mats.chrome, [0, 0.57, 2.14]);
  // Split LED Star-map headlights + lower vertical fog curtains
  for (const sx of [-1, 1]) {
    addPart(g, boxGeo(0.32, 0.15, 0.07), mats.headlight, [sx * 0.68, 0.85, 2.13]);
    addPart(g, boxGeo(0.36, 0.04, 0.08), mats.ledDrl, [sx * 0.62, 0.77, 2.14]);
    addPart(g, boxGeo(0.14, 0.22, 0.06), mats.glossBlack, [sx * 0.74, 0.52, 2.13]);
    addPart(g, boxGeo(0.36, 0.14, 0.06), mats.taillight, [sx * 0.64, 0.94, -2.13]);
  }
  // Connected rear LED light bar
  addPart(g, boxGeo(1.24, 0.06, 0.05), mats.taillight, [0, 0.95, -2.13]);

  // Rugged black bumpers + signature silver skid plates + wheel-arch cladding
  addPart(g, boxGeo(1.74, 0.24, 0.16), mats.cladding, [0, 0.38, 2.12]);
  addPart(g, boxGeo(1.06, 0.14, 0.18), mats.silverSkid, [0, 0.34, 2.13]);
  addPart(g, boxGeo(1.74, 0.24, 0.16), mats.cladding, [0, 0.38, -2.11]);
  addPart(g, boxGeo(1.06, 0.14, 0.18), mats.silverSkid, [0, 0.34, -2.12]);
  addPart(g, boxGeo(1.8, 0.13, 3.4), mats.cladding, [0, 0.32, 0]);
  addWheelArches(g, mats, { halfTrack: 0.84, wheelZ: [-1.34, 1.36], archR: 0.34, archThick: 0.08 });

  addPart(g, boxGeo(0.46, 0.12, 0.02), getPlateMaterial("SELTOS", false), [0, 0.49, 2.21]);
  addPart(g, boxGeo(0.46, 0.12, 0.02), getPlateMaterial(plateText, false), [0, 0.56, -2.2]);

  addMirrorsAndHandles(g, mats, {
    halfW: 0.88,
    mirrorY: 1.06,
    mirrorZ: 0.56,
    handleY: 0.89,
    handleZs: [-0.58, 0.24],
    mirrorMat: paint,
  });
  addWheels(g, mats, {
    halfTrack: 0.83,
    wheelZ: [-1.34, 1.36],
    wheelR: 0.34,
    width: 0.22,
    style: "alloy",
  });
  return g;
}

function buildToyotaVios(color, plateText) {
  const g = new THREE.Group();
  g.name = "car-toyota-vios";
  const mats = getSharedMaterials();
  const paint = getPaintMat(color, 0.22, 0.45);

  // Classic 3-box sedan silhouette (length ~4.42m, width 1.73m, height 1.48m)
  const lowerGeo = extrudedProfile(
    "vios-lower",
    [
      [-2.14, 0.26],
      [2.06, 0.24],
      [2.2, 0.44],
      [2.12, 0.78],
      [1.06, 0.92],
      [-1.56, 0.94],
      [-2.1, 0.9],
      [-2.2, 0.54],
    ],
    1.72,
    0.04,
  );
  addPart(g, lowerGeo, paint);

  // Sloped 3-box cabin greenhouse (shorter at rear for distinct trunk deck)
  const cabinGeo = extrudedProfile(
    "vios-cabin",
    [
      [-1.5, 0.9],
      [1.04, 0.9],
      [0.34, 1.46],
      [-0.9, 1.46],
      [-1.5, 0.96],
    ],
    1.46,
    0.04,
  );
  addPart(g, cabinGeo, paint);

  // Sloped windshield, sloped rear window & sleek sedan side windows
  addPart(g, boxGeo(1.24, 0.48, 0.06), mats.glass, [0, 1.19, 0.69], [-0.82, 0, 0]);
  addPart(g, boxGeo(1.22, 0.48, 0.06), mats.glass, [0, 1.19, -1.2], [0.82, 0, 0]);
  addPart(g, boxGeo(1.49, 0.38, 1.84), mats.glass, [0, 1.2, -0.25]);
  addPart(g, boxGeo(1.51, 0.44, 0.12), mats.glossBlack, [0, 1.2, -0.25]);

  // Signature Vios wide trapezoidal gloss-black lower bumper grille + upper chrome/dark bar
  addPart(g, boxGeo(1.46, 0.36, 0.09), mats.glossBlack, [0, 0.44, 2.15]);
  addPart(g, boxGeo(1.08, 0.24, 0.1), getGrilleTexture("vios"), [0, 0.42, 2.16]);
  addPart(g, boxGeo(0.92, 0.06, 0.07), mats.chrome, [0, 0.76, 2.16]);
  // Swept-back angular LED headlights & fog bezels
  for (const sx of [-1, 1]) {
    addPart(g, boxGeo(0.36, 0.12, 0.07), mats.headlight, [sx * 0.64, 0.74, 2.14], [0, sx * -0.14, 0]);
    addPart(g, boxGeo(0.16, 0.1, 0.06), mats.glossBlack, [sx * 0.68, 0.41, 2.17]);
    addPart(g, boxGeo(0.36, 0.13, 0.06), mats.taillight, [sx * 0.62, 0.82, -2.17]);
  }
  addPart(g, boxGeo(1.06, 0.04, 0.05), mats.chrome, [0, 0.84, -2.17]);

  addPart(g, boxGeo(0.46, 0.12, 0.02), getPlateMaterial("VIOS", true), [0, 0.45, 2.22]);
  addPart(g, boxGeo(0.46, 0.12, 0.02), getPlateMaterial(plateText, false), [0, 0.56, -2.2]);

  addMirrorsAndHandles(g, mats, {
    halfW: 0.84,
    mirrorY: 0.96,
    mirrorZ: 0.56,
    handleY: 0.8,
    handleZs: [-0.52, 0.24],
    mirrorMat: paint,
  });
  // Chrome handles accent on Vios
  for (const sx of [-1, 1]) {
    for (const hz of [-0.52, 0.24]) {
      addPart(g, boxGeo(0.045, 0.045, 0.16), mats.chrome, [sx * 0.86, 0.8, hz]);
    }
  }
  addWheels(g, mats, {
    halfTrack: 0.79,
    wheelZ: [-1.3, 1.34],
    wheelR: 0.29,
    width: 0.2,
    style: "alloy",
  });
  return g;
}

export function resolveCarSpec(colorOrOptions, fallbackIndex = 0) {
  if (typeof colorOrOptions === "string") {
    const idx = Math.abs(
      colorOrOptions.split("").reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7),
    );
    const model = CAR_MODEL_IDS[idx % CAR_MODEL_IDS.length];
    return {
      model,
      color: model === "vf5-taxi" ? VIETNAMESE_CAR_PALETTES["vf5-taxi"][0] : colorOrOptions,
      index: idx,
      plateText: `75A-${String(120 + (idx % 850)).padStart(3, "0")}.${String(10 + (idx % 89)).padStart(2, "0")}`,
      twoToneRoof: idx % 2 === 0,
    };
  }
  const opts = colorOrOptions || {};
  const index = Number.isFinite(opts.index) ? opts.index : fallbackIndex;
  const absIndex = Math.abs(index);
  const model = CAR_MODEL_IDS.includes(opts.model)
    ? opts.model
    : CAR_MODEL_IDS[absIndex % CAR_MODEL_IDS.length];
  const palette = VIETNAMESE_CAR_PALETTES[model];
  const modelCycle = CAR_MODEL_IDS.includes(opts.model)
    ? absIndex
    : Math.floor(absIndex / CAR_MODEL_IDS.length);
  const color = opts.color || palette[modelCycle % palette.length];
  const plateText =
    opts.plateText ||
    `75A-${String(148 + (absIndex * 37) % 830).padStart(3, "0")}.${String(12 + (absIndex * 19) % 87).padStart(2, "0")}`;
  return {
    model,
    color,
    index,
    plateText,
    twoToneRoof: opts.twoToneRoof ?? modelCycle % 2 === 0,
  };
}

function mergeCarPartsByMaterial(group) {
  const byMaterial = new Map();
  const children = [...group.children];
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (!child?.isMesh || !child.geometry || Array.isArray(child.material)) continue;
    let list = byMaterial.get(child.material);
    if (!list) {
      list = [];
      byMaterial.set(child.material, list);
    }
    list.push(child);
  }
  for (const [material, meshes] of byMaterial.entries()) {
    if (meshes.length < 2) continue;
    let commonAttrs = null;
    for (let i = 0; i < meshes.length; i++) {
      const keys = Object.keys(meshes[i].geometry.attributes);
      if (commonAttrs === null) {
        commonAttrs = new Set(keys);
      } else {
        for (const k of commonAttrs) {
          if (!keys.includes(k)) commonAttrs.delete(k);
        }
      }
    }
    if (!commonAttrs || !commonAttrs.has("position")) continue;
    const geos = [];
    let valid = true;
    for (let i = 0; i < meshes.length; i++) {
      const m = meshes[i];
      m.updateMatrix();
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      for (const attr of Object.keys(g.attributes)) {
        if (!commonAttrs.has(attr)) g.deleteAttribute(attr);
      }
      g.applyMatrix4(m.matrix);
      geos.push(g);
    }
    const merged = geos.length > 0 ? mergeGeometries(geos, false) : null;
    for (let i = 0; i < geos.length; i++) geos[i].dispose();
    if (!merged) {
      valid = false;
    }
    if (!valid) continue;
    merged.computeBoundingSphere();
    const first = meshes[0];
    const combined = new THREE.Mesh(merged, material);
    combined.castShadow = first.castShadow;
    combined.receiveShadow = first.receiveShadow;
    group.add(combined);
    for (let i = 0; i < meshes.length; i++) {
      group.remove(meshes[i]);
    }
  }
}

export function createVietnameseCar(colorOrOptions, fallbackIndex = 0) {
  const spec = resolveCarSpec(colorOrOptions, fallbackIndex);
  let group;
  switch (spec.model) {
    case "vf2":
      group = buildVF2(spec.color, spec.plateText);
      break;
    case "vf3":
      group = buildVF3(spec.color, spec.plateText, spec.index);
      break;
    case "vf5-taxi":
      group = buildVF5Taxi(spec.color, spec.plateText);
      break;
    case "kia-seltos":
      group = buildKiaSeltos(spec.color, spec.plateText, spec.twoToneRoof);
      break;
    case "toyota-vios":
    default:
      group = buildToyotaVios(spec.color, spec.plateText);
      break;
  }
  mergeCarPartsByMaterial(group);
  group.userData.carModel = spec.model;
  group.userData.carColor = spec.color;
  return group;
}
