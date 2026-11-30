import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import dongDaCampuses from "../data/campuses.json" with { type: "json" };
import {
  getById,
  getCentroid,
  getPointsOf,
} from "../../../../core/shared/geography/activeGeography.js";
import {
  inside,
  nearestPoint,
} from "../../../../core/shared/geography/geometry.js";
import { box, mat } from "../../../../core/shared/architecture/shared.js";
import { createManicuredLawnMaterial } from "../../../../core/world/turfTextures.js";
import { CampusStudents } from "../../../../core/world/CampusStudents.js";
import { insetRingClearOfRoads } from "../../../../core/world/streetPlacement.js";

function createCanvasTexture(width, height, draw, repeatX = 1, repeatY = 1) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  return tex;
}

function createCreamClassroomWallTexture() {
  return createCanvasTexture(512, 512, (ctx, w, h) => {
    // Pale cream-yellow Hue school facade stucco matching photo
    ctx.fillStyle = "#f2e59f";
    ctx.fillRect(0, 0, w, h);

    // Subtle stone plinth
    ctx.fillStyle = "#918a7f";
    ctx.fillRect(0, h - 54, w, 54);
    ctx.fillStyle = "#faf6e8";
    ctx.fillRect(0, h - 58, w, 8);

    // Three floor horizontal cream fascia bands
    for (const bandY of [0, 152, 304]) {
      ctx.fillStyle = "#faf6e8";
      ctx.fillRect(0, bandY, w, 14);
    }

    // 3 stories of green-framed classroom windows matching photo
    for (const floorY of [32, 184, 336]) {
      for (const wx of [34, 198, 362]) {
        ctx.fillStyle = "#faf6e8";
        ctx.fillRect(wx - 6, floorY - 6, 118, 108);
        ctx.fillStyle = "#2d6a3e";
        ctx.fillRect(wx, floorY, 106, 96);
        ctx.fillStyle = "#234f31";
        ctx.fillRect(wx + 8, floorY + 8, 90, 80);
        // Window mullions & white vertical louver ribs
        ctx.fillStyle = "#6fa37b";
        ctx.fillRect(wx + 51, floorY + 6, 4, 84);
        ctx.fillRect(wx + 6, floorY + 46, 94, 4);
      }
    }
  });
}

function createTerracottaRoofTexture() {
  return createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = "#b8452e";
      ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 24) {
        ctx.fillStyle = "#ca5239";
        ctx.fillRect(x + 2, 0, 11, h);
        ctx.fillStyle = "#8e301d";
        ctx.fillRect(x + 17, 0, 5, h);
      }
      for (let y = 0; y < h; y += 22) {
        ctx.fillStyle = "rgba(65,18,10,0.25)";
        ctx.fillRect(0, y, w, 3);
      }
    },
    4,
    2,
  );
}

function createSchoolyardBrickStripeTexture() {
  const tex = createCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      // Base mortar / joint tone
      ctx.fillStyle = "#8a7e78";
      ctx.fillRect(0, 0, w, h);

      // Pattern from photo: 2 columns dusty terracotta-rose pavers, 1 column pale sage-grey pavers
      const stripeTypes = ["rose", "rose", "grey", "rose", "rose", "grey"];
      const cols = stripeTypes.length;
      const rows = 10;
      const rosePalette = ["#b87d79", "#c18782", "#ae736f", "#bc827e", "#b47975"];
      const greyPalette = ["#cfd3cc", "#d7dbd4", "#c5cac2", "#d2d6cf", "#cbd0c8"];
      const gap = 3;

      for (let c = 0; c < cols; c++) {
        const x0 = Math.round((c * w) / cols);
        const x1 = Math.round(((c + 1) * w) / cols);
        const bw = x1 - x0 - gap;
        const type = stripeTypes[c];
        const palette = type === "rose" ? rosePalette : greyPalette;
        // Stagger second rose column by half a brick for realistic interlocking bond
        const staggerPx = c % 3 === 1 ? Math.round(h / (rows * 2)) : 0;

        for (let r = -1; r <= rows; r++) {
          const wrappedRow = ((r % rows) + rows) % rows;
          const y0 = Math.round((r * h) / rows) + staggerPx;
          const y1 = Math.round(((r + 1) * h) / rows) + staggerPx;
          const bh = y1 - y0 - gap;

          const seed = (c * 37 + wrappedRow * 73) & 255;
          ctx.fillStyle = palette[seed % palette.length];
          ctx.fillRect(x0 + 1, y0 + 1, bw, bh);

          // Subtle top/left chamfer highlight so individual bricks read cleanly
          ctx.fillStyle =
            type === "rose"
              ? "rgba(245, 218, 214, 0.18)"
              : "rgba(255, 255, 255, 0.24)";
          ctx.fillRect(x0 + 1, y0 + 1, bw, 2);
          ctx.fillRect(x0 + 1, y0 + 1, 2, bh);

          // Subtle bottom/right chamfer shadow
          ctx.fillStyle = "rgba(65, 52, 48, 0.16)";
          ctx.fillRect(x0 + 1, y0 + bh - 1, bw, 2);
        }
      }

      // Fine weathered concrete / dust speckle
      for (let i = 0; i < 1200; i++) {
        const sx = (i * 197 + 13) % w;
        const sy = (i * 331 + 29) % h;
        ctx.fillStyle =
          i % 2 === 0 ? "rgba(70, 62, 58, 0.08)" : "rgba(248, 244, 238, 0.08)";
        ctx.fillRect(sx, sy, 2, 2);
      }
    },
    1,
    1,
  );
  if (tex) tex.anisotropy = 8;
  return tex;
}

function createVietnamFlagTexture() {
  return createCanvasTexture(512, 340, (ctx, w, h) => {
    ctx.fillStyle = "#da251d";
    ctx.fillRect(0, 0, w, h);
    const cx = w / 2;
    const cy = h / 2;
    const outerR = h * 0.31;
    const innerR = outerR * 0.382;
    ctx.fillStyle = "#ffde00";
    ctx.beginPath?.();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo?.(x, y);
      else ctx.lineTo?.(x, y);
    }
    ctx.closePath?.();
    ctx.fill?.();
  });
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

function orientedBounds(points) {
  let maxLen = 0;
  let angle = 0;
  for (let i = 1; i < points.length; i++) {
    const dx = points[i].x - points[i - 1].x;
    const dz = points[i].z - points[i - 1].z;
    const len = Math.hypot(dx, dz);
    if (len > maxLen) {
      maxLen = len;
      angle = Math.atan2(-dz, dx);
    }
  }
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  let minU = Infinity,
    maxU = -Infinity,
    minV = Infinity,
    maxV = -Infinity;
  for (const p of points) {
    const u = p.x * cos - p.z * sin;
    const v = p.x * sin + p.z * cos;
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }
  const cu = (minU + maxU) / 2;
  const cv = (minV + maxV) / 2;
  return {
    cx: cu * cos + cv * sin,
    cz: -cu * sin + cv * cos,
    length: maxU - minU,
    depth: maxV - minV,
    yaw: angle,
  };
}

function createHipRoofMesh(length, depth, ridgeHeight, material) {
  const hl = length / 2;
  const hd = depth / 2;
  const inset = Math.min(hl * 0.65, hd * 0.9);
  const rx = Math.max(0.4, hl - inset);
  const positions = [
    -hl, 0, hd, hl, 0, hd, rx, ridgeHeight, 0,
    -hl, 0, hd, rx, ridgeHeight, 0, -rx, ridgeHeight, 0,
    hl, 0, -hd, -hl, 0, -hd, -rx, ridgeHeight, 0,
    hl, 0, -hd, -rx, ridgeHeight, 0, rx, ridgeHeight, 0,
    -hl, 0, -hd, -hl, 0, hd, -rx, ridgeHeight, 0,
    hl, 0, hd, hl, 0, -hd, rx, ridgeHeight, 0,
  ];
  const uvs = [];
  for (let i = 0; i < positions.length; i += 3) {
    uvs.push(positions[i] / 6, positions[i + 2] / 6);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

function createCircularPlanter(outerR, height = 0.44) {
  const g = new THREE.Group();
  const wallT = 0.24;
  const innerR = Math.max(0.45, outerR - wallT);
  const profile = [
    new THREE.Vector2(innerR, 0.02),
    new THREE.Vector2(outerR, 0.02),
    new THREE.Vector2(outerR, height - 0.08),
    new THREE.Vector2(outerR + 0.07, height - 0.08),
    new THREE.Vector2(outerR + 0.07, height),
    new THREE.Vector2(innerR - 0.04, height),
    new THREE.Vector2(innerR - 0.04, height - 0.14),
    new THREE.Vector2(innerR, height - 0.16),
  ];
  const stoneRing = new THREE.Mesh(
    new THREE.LatheGeometry(profile, 28),
    mat("#e5dfd2", 0.82),
  );
  stoneRing.castShadow = stoneRing.receiveShadow = true;

  const soilDisk = new THREE.Mesh(
    new THREE.CylinderGeometry(innerR - 0.02, innerR - 0.02, height - 0.16, 22),
    mat("#3e6a32", 0.92),
  );
  soilDisk.position.y = (height - 0.16) / 2 + 0.02;
  soilDisk.receiveShadow = true;

  g.add(stoneRing, soilDisk);
  return g;
}

function createGiantHeritageTree(x, y, z) {
  const g = new THREE.Group();
  g.name = "nguyen-chi-dieu-giant-tree";
  g.position.set(x, y, z);

  const barkMat = mat("#5b4634", 0.92);

  // Sculptural flared root buttresses & gnarled limbs using smooth CatmullRomCurve3 tubes
  const buildLimb = (pts, rStart, rEnd, tubularSegs = 12) => {
    const curve = new THREE.CatmullRomCurve3(
      pts.map(([px, py, pz]) => new THREE.Vector3(px, py, pz)),
    );
    const geo = new THREE.TubeGeometry(curve, tubularSegs, rStart, 9, false);
    // Taper radius along the curve
    const pos = geo.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const ringIdx = Math.floor(i / 10);
      const t = Math.min(1, ringIdx / tubularSegs);
      const center = curve.getPointAt(t);
      v.fromBufferAttribute(pos, i).sub(center);
      const scale = (rStart * (1 - t) + rEnd * t) / Math.max(0.01, rStart);
      v.multiplyScalar(scale).add(center);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, barkMat);
    mesh.castShadow = mesh.receiveShadow = true;
    g.add(mesh);
  };

  // Main trunk rising upward and branching
  buildLimb(
    [
      [0, 0.15, 0],
      [0.05, 1.4, 0.05],
      [0.2, 2.8, 0.0],
      [0.45, 4.4, -0.15],
      [0.35, 6.4, -0.2],
      [0.1, 8.6, 0.1],
    ],
    0.72,
    0.22,
    14,
  );

  // Iconic dramatic low horizontal limb sweeping leftward over the courtyard (matching reference photo)
  buildLimb(
    [
      [-0.1, 1.65, 0.0],
      [-1.5, 2.05, 0.18],
      [-3.3, 2.28, 0.25],
      [-5.2, 2.48, 0.12],
      [-6.8, 2.85, -0.15],
      [-7.9, 3.45, -0.35],
    ],
    0.42,
    0.11,
    14,
  );
  buildLimb(
    [
      [-4.1, 2.35, 0.2],
      [-5.3, 3.3, 1.2],
      [-6.4, 4.4, 1.8],
    ],
    0.18,
    0.07,
    8,
  );

  // Sweeping upper-left fork limb
  buildLimb(
    [
      [0.15, 2.9, -0.05],
      [-1.3, 4.3, -0.45],
      [-2.8, 5.7, -0.8],
      [-4.1, 7.2, -0.4],
    ],
    0.3,
    0.09,
    10,
  );

  // Sweeping rightward canopy limb
  buildLimb(
    [
      [0.3, 3.2, 0.05],
      [1.8, 4.1, 0.45],
      [3.6, 5.0, 0.7],
      [5.3, 6.2, 0.3],
    ],
    0.34,
    0.09,
    10,
  );

  // Back-crown limb for balanced 360-degree lush foliage
  buildLimb(
    [
      [0.25, 3.4, -0.1],
      [0.5, 4.9, -1.8],
      [0.9, 6.4, -3.4],
    ],
    0.26,
    0.08,
    8,
  );

  // Root buttress flares hugging the circular planter soil
  for (let r = 0; r < 5; r++) {
    const a = (r * Math.PI * 2) / 5 + 0.2;
    buildLimb(
      [
        [Math.cos(a) * 0.25, 1.0, Math.sin(a) * 0.25],
        [Math.cos(a) * 0.85, 0.38, Math.sin(a) * 0.85],
        [Math.cos(a) * 1.45, 0.16, Math.sin(a) * 1.45],
      ],
      0.22,
      0.08,
      6,
    );
  }

  // Lush layered bright-to-deep emerald canopy domes ("tán sum suê")
  const foliageGreens = ["#39752e", "#4b8c38", "#61a646", "#74b852"];
  const canopyClusters = [
    [0.2, 8.9, 0.1, 3.3, 0.56],
    [-2.5, 7.6, -0.4, 2.75, 0.54],
    [2.7, 7.1, 0.5, 2.65, 0.55],
    [0.6, 6.9, -2.9, 2.55, 0.56],
    [0.2, 7.4, 2.5, 2.45, 0.54],
    [-5.2, 5.4, 0.4, 2.45, 0.52],
    [-7.3, 4.4, -0.2, 2.15, 0.52],
    [-5.9, 4.9, 1.8, 1.9, 0.52],
    [4.9, 6.4, 0.3, 2.25, 0.54],
    [1.8, 9.6, -0.8, 2.35, 0.55],
    [-1.4, 9.4, 1.1, 2.25, 0.54],
    [-3.8, 6.6, -1.9, 2.1, 0.54],
  ];
  canopyClusters.forEach(([cx, cy, cz, r, sy], i) => {
    const foliage = new THREE.Mesh(
      new THREE.DodecahedronGeometry(r, 1),
      mat(foliageGreens[i % foliageGreens.length], 0.88),
    );
    foliage.position.set(cx, cy, cz);
    foliage.scale.set(1.26, sy, 1.2);
    foliage.castShadow = foliage.receiveShadow = true;
    g.add(foliage);
  });

  return g;
}

function createCompactCourtyardTree(x, y, z, scale = 0.82, seed = 1) {
  const g = new THREE.Group();
  g.name = "nguyen-chi-dieu-courtyard-tree";
  g.position.set(x, y, z);
  g.rotation.y = seed * 1.618;
  const trunkMat = mat("#64513d", 0.9);
  const trunkH = 2.65 * scale;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16 * scale, 0.25 * scale, trunkH, 7),
    trunkMat,
  );
  trunk.position.y = trunkH / 2;
  trunk.castShadow = trunk.receiveShadow = true;
  g.add(trunk);

  for (let b = 0; b < 3; b++) {
    const a = (b * Math.PI * 2) / 3 + 0.35;
    const branch = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07 * scale, 0.12 * scale, 1.7 * scale, 6),
      trunkMat,
    );
    branch.position.set(
      Math.cos(a) * 0.52 * scale,
      trunkH + 0.38 * scale,
      Math.sin(a) * 0.52 * scale,
    );
    branch.rotation.z = -Math.cos(a) * 0.52;
    branch.rotation.x = Math.sin(a) * 0.52;
    g.add(branch);
  }

  const greens = ["#346b2c", "#427e36", "#539242", "#629f4d"];
  const crowns = [
    [0, trunkH + 1.65 * scale, 0, 1.95 * scale, 0.62],
    [1.2 * scale, trunkH + 1.25 * scale, 0.7 * scale, 1.38 * scale, 0.58],
    [-1.18 * scale, trunkH + 1.28 * scale, 0.65 * scale, 1.42 * scale, 0.58],
    [0.2 * scale, trunkH + 1.2 * scale, -1.2 * scale, 1.35 * scale, 0.6],
  ];
  crowns.forEach(([cx, cy, cz, r, sy], i) => {
    const c = new THREE.Mesh(
      new THREE.DodecahedronGeometry(r, 1),
      mat(greens[i % greens.length], 0.86),
    );
    c.position.set(cx, cy, cz);
    c.scale.set(1.18, sy, 1.16);
    c.castShadow = c.receiveShadow = true;
    g.add(c);
  });
  return g;
}

function createBasketballHoop(x, y, z, yaw = 0) {
  const g = new THREE.Group();
  g.name = "nguyen-chi-dieu-basketball-hoop";
  g.position.set(x, y, z);
  g.rotation.y = yaw;

  const teal = mat("#1f7ea6", 0.45, 0.55);
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(0.65, 0.22, 0.65),
    mat("#cfd4d8", 0.82),
  );
  plinth.position.y = 0.11;
  const mast = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.25, 0.16), teal);
  mast.position.set(0, 1.72, 0);
  mast.castShadow = true;
  const boom = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.82), teal);
  boom.position.set(0, 3.18, 0.42);
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(1.55, 1.02, 0.06),
    mat("#f7f9fa", 0.48),
  );
  board.position.set(0, 3.28, 0.85);
  board.castShadow = true;
  const targetBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.54, 0.42, 0.02),
    mat("#1f7ea6", 0.5),
  );
  targetBox.position.set(0, 3.16, 0.885);
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.024, 8, 16),
    mat("#d9542b", 0.4, 0.6),
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.set(0, 2.98, 1.14);

  g.add(plinth, mast, boom, board, targetBox, rim);
  return g;
}

function createFlagpole(x, y, z, flagTex) {
  const group = new THREE.Group();
  group.name = "nguyen-chi-dieu-flagpole";
  group.position.set(x, y, z);

  const baseMat = mat("#e3ddd0", 0.78);
  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.52, 0.28, 12),
    baseMat,
  );
  plinth.position.y = 0.14;
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.34, 0.24, 12),
    baseMat,
  );
  collar.position.y = 0.38;

  const poleH = 11.4;
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.085, poleH, 10),
    mat("#d9dfe2", 0.24, 0.85),
  );
  pole.position.y = poleH / 2 + 0.32;
  pole.castShadow = true;

  const finial = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 10, 8),
    mat("#e5b842", 0.25, 0.82),
  );
  finial.position.y = poleH + 0.36;
  group.add(plinth, collar, pole, finial);

  const flagW = 2.55;
  const flagH = 1.68;
  const flagGeo = new THREE.PlaneGeometry(flagW, flagH, 16, 8);
  flagGeo.translate(flagW / 2, 0, 0);
  const basePos = new Float32Array(flagGeo.attributes.position.array);
  const flagMesh = new THREE.Mesh(
    flagGeo,
    new THREE.MeshStandardMaterial({
      color: "#ffffff",
      map: flagTex,
      roughness: 0.62,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
  );
  flagMesh.position.set(0.05, poleH - 0.8, 0);
  flagMesh.castShadow = true;
  flagMesh.userData.basePos = basePos;
  group.add(flagMesh);

  return { group, flagMesh };
}

function createBench(x, y, z, yaw = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = yaw;
  for (const sx of [-0.6, 0.6]) {
    g.add(box([0.14, 0.4, 0.42], "#d2cbc0", [sx, 0.2, 0]));
  }
  g.add(
    box([1.6, 0.09, 0.44], "#c2baa9", [0, 0.43, 0.02]),
    box([1.6, 0.36, 0.08], "#c2baa9", [0, 0.66, -0.17]),
  );
  return g;
}

export class NguyenChiDieuCampus {
  constructor(world, site, gatePlacement) {
    this.world = world;
    this.site = site;
    const cfg = dongDaCampuses["nguyen-chi-dieu"];
    this.campusRings = [insetRingClearOfRoads(cfg.ring, world?.renderRoads, 5.2)];
    this.buildingIds = cfg.buildings || [732304130, 732304131, 1416873568];
    this.gate = { x: gatePlacement.x, z: gatePlacement.z };
    this.facingGateYaw = gatePlacement.heading;
    this.fwdVec = {
      x: -Math.sin(this.facingGateYaw),
      z: -Math.cos(this.facingGateYaw),
    };
    this.rightVec = { x: -this.fwdVec.z, z: this.fwdVec.x };

    this.group = new THREE.Group();
    this.group.name = "nguyen-chi-dieu-campus";
    this.flags = [];
    this.animatedObjects = [];
    this.campusBuildingPolygons = [];
    this.obstacles = [];

    this.buildCourtyard();
    this.buildBuildings();
    this.buildGreenery();
    this.buildStudents();

    world.scene.add(this.group);
  }

  toWorld(side, fwd) {
    return {
      x: this.gate.x + side * this.rightVec.x + fwd * this.fwdVec.x,
      z: this.gate.z + side * this.rightVec.z + fwd * this.fwdVec.z,
    };
  }

  toLocal(wx, wz) {
    const dx = wx - this.gate.x;
    const dz = wz - this.gate.z;
    return {
      side: dx * this.rightVec.x + dz * this.rightVec.z,
      fwd: dx * this.fwdVec.x + dz * this.fwdVec.z,
    };
  }

  inCampus(wx, wz) {
    return this.campusRings.some((r) => inside({ x: wx, z: wz }, r));
  }

  buildCourtyard() {
    const yardTex = createSchoolyardBrickStripeTexture();
    const flagTex = createVietnamFlagTexture();
    const tileMeters = 1.92;

    const yardMat = new THREE.MeshStandardMaterial({
      color: yardTex ? "#ffffff" : "#b87d79",
      map: yardTex,
      roughness: 0.86,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const lawnMat = createManicuredLawnMaterial(6, 6, {
      striped: false,
      rich: true,
    });

    const yardGeo = polygonGeometry(this.campusRings[0], 0.14);
    if (yardGeo.attributes.uv && yardGeo.attributes.position) {
      const uv = yardGeo.attributes.uv;
      const pos = yardGeo.attributes.position;
      for (let i = 0; i < uv.count; i++) {
        const { side, fwd } = this.toLocal(pos.getX(i), pos.getZ(i));
        uv.setXY(i, side / tileMeters, -fwd / tileMeters);
      }
      uv.needsUpdate = true;
    }
    const yardMesh = new THREE.Mesh(yardGeo, yardMat);
    yardMesh.position.y = 0.16;
    yardMesh.receiveShadow = true;
    this.group.add(yardMesh);

    const yard = new THREE.Group();
    yard.position.set(this.gate.x, 0, this.gate.z);
    yard.rotation.y = this.facingGateYaw;

    // Wide entry plaza drive connecting Đống Đa gate into spacious front schoolyard
    const entryGeo = new THREE.BoxGeometry(11.0, 0.05, 22);
    if (entryGeo.attributes.uv && entryGeo.attributes.position) {
      const uv = entryGeo.attributes.uv;
      const pos = entryGeo.attributes.position;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, pos.getX(i) / tileMeters, (pos.getZ(i) - 10) / tileMeters);
      }
      uv.needsUpdate = true;
    }
    const entryDrive = new THREE.Mesh(entryGeo, yardMat);
    entryDrive.position.set(0, 0.295, -10);
    entryDrive.receiveShadow = true;
    yard.add(entryDrive);

    // Clear paved walkway passing between the 3-story main building and horizontally rotated Computer Practice Lab to the rear campus
    const rearPassageMat = mat("#d9d2c4", 0.84);
    const rearWalkway = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 0.04, 30.0),
      rearPassageMat,
    );
    rearWalkway.name = "nguyen-chi-dieu-rear-walkway";
    rearWalkway.position.set(7.25, 0.3, -37.0);
    rearWalkway.receiveShadow = true;
    yard.add(rearWalkway);
    for (const kerbSide of [5.08, 9.42]) {
      const kerb = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.08, 16.5),
        mat("#ede7da", 0.78),
      );
      kerb.position.set(kerbSide, 0.33, -35.0);
      kerb.receiveShadow = true;
      yard.add(kerb);
    }

    // Side garden beds flanking gate interior
    for (const [lx, lz, w, d] of [
      [-13.5, -2.5, 8.0, 2.8],
      [10.5, -2.5, 6.5, 2.8],
    ]) {
      const bed = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), lawnMat);
      bed.position.set(lx, 0.29, lz);
      bed.receiveShadow = true;
      yard.add(bed);
    }

    // Ceremonial flagpole centered in front of the 3-story main building portico
    const fp = createFlagpole(-10.1, 0.3, -22.8, flagTex);
    yard.add(fp.group);
    this.flags.push(fp.flagMesh);
    this.animatedObjects.push(fp.flagMesh);
    this.obstacles.push({ side: -10.1, fwd: 22.8, radius: 1.15 });

    // Outdoor courtyard basketball hoop in the mid-rear sports area behind the Computer Lab
    yard.add(createBasketballHoop(19.5, 0.3, -56.0, -Math.PI / 2));
    this.obstacles.push({ side: 19.5, fwd: 56.0, radius: 1.05 });

    // Courtyard stone benches along front & rear edge zones
    const benchSpecs = [
      [-24.2, 8.5, Math.PI * 0.5],
      [-24.2, 21.5, Math.PI * 0.5],
      [1.8, 52.0, Math.PI * 0.5],
      [21.6, 68.0, -Math.PI * 0.5],
      [-12.2, 101.0, Math.PI * 0.5],
      [-12.2, 113.0, Math.PI * 0.5],
      [11.6, 101.0, -Math.PI * 0.5],
      [11.6, 113.0, -Math.PI * 0.5],
    ];
    for (const [bx, bf, yaw] of benchSpecs) {
      yard.add(createBench(bx, 0.3, -bf, yaw));
      this.obstacles.push({ side: bx, fwd: bf, radius: 1.1 });
    }

    this.group.add(yard);
  }

  buildMainThreeStoryBuilding(wallMat, roofMat, trimMat) {
    // Detailed 3-story centerpiece classroom block forming the back-left base of the front U courtyard, leaving a wide walkway on its right
    const minSide = -24.5;
    const maxSide = 4.3;
    const minFwd = 29.5;
    const maxFwd = 40.5;
    const centerSide = (minSide + maxSide) / 2; // -10.1
    const totalW = maxSide - minSide; // 28.8
    const coreMinFwd = 31.5;
    const coreDepth = maxFwd - coreMinFwd; // 9.0
    const coreCenterFwd = (coreMinFwd + maxFwd) / 2; // 36.0
    const floorH = 3.55;
    const wallH = floorH * 3; // 10.65m (3 stories)

    this.campusBuildingPolygons.push([
      this.toWorld(minSide, minFwd),
      this.toWorld(maxSide, minFwd),
      this.toWorld(maxSide, maxFwd),
      this.toWorld(minSide, maxFwd),
    ]);

    const bldg = new THREE.Group();
    bldg.name = "nguyen-chi-dieu-main-building";
    bldg.position.set(this.gate.x, 0.28, this.gate.z);
    bldg.rotation.y = this.facingGateYaw;

    const creamWallMat = mat("#f2e59f", 0.78);
    const plinthMat = mat("#8f887d", 0.86);
    const doorWoodMat = mat("#265934", 0.62);
    const louverMat = mat("#3b7c4d", 0.7);
    const darkGlassMat = mat("#2d5a68", 0.22, 0.25);
    const warmInteriorMat = mat("#efe3b8", 0.78);
    const brassMat = mat("#e3bf5b", 0.3, 0.78);
    const accentRedMat = mat("#a82c24", 0.68);

    const trimGeos = [];
    const creamGeos = [];
    const greenGeos = [];
    const louverGeos = [];
    const glassGeos = [];
    const interiorGeos = [];
    const brassGeos = [];
    const plinthGeos = [];

    const pushBox = (arr, w, h, d, x, y, z) => {
      const g = new THREE.BoxGeometry(w, h, d);
      g.translate(x, y, z);
      arr.push(g);
    };

    // Classroom rear core + side walls
    const coreMesh = new THREE.Mesh(
      new THREE.BoxGeometry(totalW, wallH, coreDepth),
      wallMat,
    );
    coreMesh.position.set(centerSide, wallH / 2, -coreCenterFwd);
    coreMesh.castShadow = coreMesh.receiveShadow = true;
    bldg.add(coreMesh);
    this.world.cameraObstacles.push(coreMesh);

    // Full-footprint plinth & projecting 3-story open corridor floor slabs
    pushBox(plinthGeos, totalW + 0.3, 0.36, maxFwd - minFwd + 0.2, centerSide, 0.18, -(minFwd + maxFwd) / 2);
    for (let floor = 0; floor < 3; floor++) {
      const fy = floor * floorH;
      if (floor > 0) {
        pushBox(trimGeos, totalW + 0.25, 0.24, 2.25, centerSide, fy + 0.04, -(minFwd + 1.0));
      } else {
        pushBox(plinthGeos, totalW + 0.25, 0.16, 2.2, centerSide, 0.08, -(minFwd + 1.0));
      }
      // Horizontal wall fascia band across front corridor interior + soffit ceiling trim
      pushBox(trimGeos, totalW + 0.3, 0.22, 0.26, centerSide, fy + floorH - 0.1, -coreMinFwd);
    }
    // Top roof cornice eave
    pushBox(trimGeos, totalW + 0.6, 0.34, maxFwd - minFwd + 0.55, centerSide, wallH - 0.08, -(minFwd + maxFwd) / 2);

    // 6 architectural colonnade pillars along open front corridor + railings on floors 2 & 3
    const bayCount = 5;
    const bayW = totalW / bayCount; // 5.76m
    const pillarFwd = minFwd + 0.25;
    for (let i = 0; i <= bayCount; i++) {
      const sx = minSide + i * bayW;
      pushBox(trimGeos, 0.42, wallH, 0.42, sx, wallH / 2, -pillarFwd);
      pushBox(plinthGeos, 0.5, 0.48, 0.5, sx, 0.24, -pillarFwd);
    }
    for (let floor = 1; floor < 3; floor++) {
      const fy = floor * floorH + 0.14;
      for (let i = 0; i < bayCount; i++) {
        const bayCx = minSide + (i + 0.5) * bayW;
        pushBox(trimGeos, bayW - 0.4, 0.14, 0.18, bayCx, fy + 0.07, -pillarFwd);
        pushBox(trimGeos, bayW - 0.4, 0.1, 0.16, bayCx, fy + 0.96, -pillarFwd);
        for (let b = -5; b <= 5; b++) {
          pushBox(creamGeos, 0.08, 0.78, 0.08, bayCx + b * 0.46, fy + 0.52, -pillarFwd);
        }
      }
    }

    // Crisp recessed classroom doors, brass handles, transom vents & 3-sash classroom windows across all 5 bays × 3 floors
    const wallFrontZ = -coreMinFwd + 0.05;
    for (let floor = 0; floor < 3; floor++) {
      const fy = floor * floorH;
      for (let i = 0; i < bayCount; i++) {
        const bayCx = minSide + (i + 0.5) * bayW;
        const isCenterLobby = i === 2;

        if (floor === 0 && isCenterLobby) {
          const doorX = bayCx;
          pushBox(trimGeos, 2.02, 2.6, 0.16, doorX, fy + 1.34, wallFrontZ);
          pushBox(greenGeos, 1.76, 2.4, 0.18, doorX, fy + 1.24, wallFrontZ + 0.02);
          pushBox(interiorGeos, 1.48, 1.05, 0.04, doorX, fy + 1.72, wallFrontZ + 0.08);
          pushBox(glassGeos, 0.66, 1.15, 0.18, doorX - 0.42, fy + 1.65, wallFrontZ + 0.05);
          pushBox(glassGeos, 0.66, 1.15, 0.18, doorX + 0.42, fy + 1.65, wallFrontZ + 0.05);
          pushBox(trimGeos, 0.07, 2.38, 0.2, doorX, fy + 1.24, wallFrontZ + 0.05);
          pushBox(brassGeos, 0.05, 0.24, 0.08, doorX - 0.12, fy + 1.08, wallFrontZ + 0.15);
          pushBox(brassGeos, 0.05, 0.24, 0.08, doorX + 0.12, fy + 1.08, wallFrontZ + 0.15);
          for (const sideSign of [-1, 1]) {
            const winX = bayCx + sideSign * 1.85;
            pushBox(trimGeos, 1.26, 1.74, 0.14, winX, fy + 1.62, wallFrontZ);
            pushBox(interiorGeos, 1.02, 1.44, 0.04, winX, fy + 1.62, wallFrontZ + 0.06);
            pushBox(glassGeos, 1.02, 1.44, 0.12, winX, fy + 1.62, wallFrontZ + 0.03);
            pushBox(louverGeos, 0.07, 1.46, 0.16, winX, fy + 1.62, wallFrontZ + 0.05);
          }
        } else {
          const doorLeftSide = i % 2 === 0;
          const doorX = bayCx + (doorLeftSide ? -1.55 : 1.55);
          const winX = bayCx + (doorLeftSide ? 1.0 : -1.0);

          pushBox(trimGeos, 1.38, 2.58, 0.14, doorX, fy + 1.32, wallFrontZ);
          pushBox(greenGeos, 1.14, 2.38, 0.16, doorX, fy + 1.22, wallFrontZ + 0.02);
          pushBox(interiorGeos, 0.84, 0.72, 0.04, doorX, fy + 1.9, wallFrontZ + 0.07);
          pushBox(glassGeos, 0.84, 0.78, 0.15, doorX, fy + 1.88, wallFrontZ + 0.05);
          pushBox(louverGeos, 0.84, 0.92, 0.16, doorX, fy + 0.86, wallFrontZ + 0.05);
          pushBox(brassGeos, 0.05, 0.18, 0.07, doorX + (doorLeftSide ? 0.4 : -0.4), fy + 1.08, wallFrontZ + 0.14);
          pushBox(brassGeos, 0.56, 0.18, 0.05, doorX, fy + 2.74, wallFrontZ + 0.04);

          pushBox(trimGeos, 2.42, 1.74, 0.16, winX, fy + 1.62, wallFrontZ);
          pushBox(trimGeos, 2.54, 0.12, 0.26, winX, fy + 0.76, wallFrontZ + 0.06);
          pushBox(interiorGeos, 2.14, 1.44, 0.04, winX, fy + 1.62, wallFrontZ + 0.06);
          pushBox(glassGeos, 2.14, 1.44, 0.13, winX, fy + 1.62, wallFrontZ + 0.04);
          pushBox(louverGeos, 0.07, 1.46, 0.18, winX - 0.36, fy + 1.62, wallFrontZ + 0.06);
          pushBox(louverGeos, 0.07, 1.46, 0.18, winX + 0.36, fy + 1.62, wallFrontZ + 0.06);
          pushBox(louverGeos, 2.16, 0.07, 0.18, winX, fy + 1.62, wallFrontZ + 0.06);
          pushBox(louverGeos, 2.16, 0.07, 0.18, winX, fy + 2.02, wallFrontZ + 0.06);
        }
      }
    }

    // Central projecting portico & stepped granite front stairs facing courtyard
    const porticoSide = centerSide; // -10.1
    const porticoFrontFwd = minFwd - 2.1; // 27.4
    pushBox(plinthGeos, 8.8, 0.14, 2.8, porticoSide, 0.07, -(minFwd - 1.05));
    pushBox(plinthGeos, 8.2, 0.14, 2.1, porticoSide, 0.21, -(minFwd - 0.75));
    pushBox(plinthGeos, 7.6, 0.14, 1.4, porticoSide, 0.35, -(minFwd - 0.45));
    for (const px of [porticoSide - 3.4, porticoSide + 3.4]) {
      pushBox(trimGeos, 0.54, wallH, 0.54, px, wallH / 2, -porticoFrontFwd);
    }
    pushBox(trimGeos, 7.8, 0.34, 2.4, porticoSide, floorH, -(minFwd - 1.05));
    pushBox(trimGeos, 7.8, 0.34, 2.4, porticoSide, floorH * 2, -(minFwd - 1.05));
    pushBox(trimGeos, 8.0, 0.5, 2.6, porticoSide, wallH - 0.12, -(minFwd - 1.05));

    // Merge geometry batches into minimal draw calls
    const batches = [
      [trimGeos, trimMat, true],
      [creamGeos, creamWallMat, true],
      [greenGeos, doorWoodMat, true],
      [louverGeos, louverMat, false],
      [glassGeos, darkGlassMat, false],
      [interiorGeos, warmInteriorMat, false],
      [brassGeos, brassMat, false],
      [plinthGeos, plinthMat, true],
    ];
    for (const [geos, m, castShadow] of batches) {
      if (!geos.length) continue;
      const merged = mergeGeometries(geos);
      const mesh = new THREE.Mesh(merged, m);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      bldg.add(mesh);
      geos.forEach((g) => g.dispose());
    }

    // Central terracotta hip roof + front portico gable roof
    const mainRoof = createHipRoofMesh(totalW + 1.4, maxFwd - minFwd + 1.4, 3.1, roofMat);
    mainRoof.position.set(centerSide, wallH, -(minFwd + maxFwd) / 2);
    bldg.add(mainRoof);

    const porticoRoof = createHipRoofMesh(8.4, 3.2, 1.55, roofMat);
    porticoRoof.position.set(porticoSide, wallH, -(minFwd - 0.9));
    bldg.add(porticoRoof);

    // School header plaque mounted prominently on 2nd-floor portico fascia
    const plaqueTex = createCanvasTexture(768, 156, (ctx, w, h) => {
      ctx.fillStyle = "#bc1e1e";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#f7df78";
      ctx.lineWidth = 7;
      ctx.strokeRect(7, 7, w - 14, h - 14);
      ctx.fillStyle = "#ffe55e";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "bold 38px 'Be Vietnam Pro', Arial, sans-serif";
      ctx.fillText("TRƯỜNG THCS NGUYỄN CHÍ DIỂU", w / 2, h * 0.38);
      ctx.fillStyle = "#fff7cf";
      ctx.font = "600 26px 'Be Vietnam Pro', Arial, sans-serif";
      ctx.fillText("DẠY TỐT · HỌC TỐT", w / 2, h * 0.74);
    });
    const plaqueFrame = new THREE.Mesh(
      new THREE.BoxGeometry(6.6, 1.38, 0.14),
      accentRedMat,
    );
    plaqueFrame.position.set(porticoSide, floorH + 0.45, -(porticoFrontFwd - 0.25));
    const mottoBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(6.4, 1.28),
      new THREE.MeshStandardMaterial({
        color: "#ffffff",
        map: plaqueTex,
        roughness: 0.48,
      }),
    );
    mottoBoard.position.set(porticoSide, floorH + 0.45, -(porticoFrontFwd - 0.34));
    bldg.add(plaqueFrame, mottoBoard);

    this.group.add(bldg);
  }

  buildTwoStorySideWing(
    wallMat,
    roofMat,
    trimMat,
    { name, minSide, maxSide, minFwd, maxFwd, faceSign = 1, bayCount = 4 },
  ) {
    // 2-story colonnaded classroom wing oriented parallel to the side edge, facing inward (+side when faceSign=1, -side when faceSign=-1)
    const centerSide = (minSide + maxSide) / 2;
    const centerFwd = (minFwd + maxFwd) / 2;
    const length = maxFwd - minFwd;
    const depth = maxSide - minSide;
    const coreDepth = Math.max(5.8, depth - 2.0);
    const floorH = 3.55;
    const wallH = floorH * 2; // 7.1m (2 stories)

    this.campusBuildingPolygons.push([
      this.toWorld(minSide, minFwd),
      this.toWorld(maxSide, minFwd),
      this.toWorld(maxSide, maxFwd),
      this.toWorld(minSide, maxFwd),
    ]);

    const worldCenter = this.toWorld(centerSide, centerFwd);
    const wing = new THREE.Group();
    wing.name = name;
    wing.position.set(worldCenter.x, 0.28, worldCenter.z);
    wing.rotation.y = this.facingGateYaw + (faceSign >= 0 ? Math.PI / 2 : -Math.PI / 2);

    const creamWallMat = mat("#f2e59f", 0.78);
    const plinthMat = mat("#8f887d", 0.86);
    const doorWoodMat = mat("#265934", 0.62);
    const louverMat = mat("#3b7c4d", 0.7);
    const darkGlassMat = mat("#2d5a68", 0.22, 0.25);
    const warmInteriorMat = mat("#efe3b8", 0.78);
    const brassMat = mat("#e3bf5b", 0.3, 0.78);

    const trimGeos = [];
    const creamGeos = [];
    const greenGeos = [];
    const louverGeos = [];
    const glassGeos = [];
    const interiorGeos = [];
    const brassGeos = [];
    const plinthGeos = [];

    const pushBox = (arr, w, h, d, x, y, z) => {
      const g = new THREE.BoxGeometry(w, h, d);
      g.translate(x, y, z);
      arr.push(g);
    };

    const coreZ = -(depth - coreDepth) / 2;
    const coreMesh = new THREE.Mesh(
      new THREE.BoxGeometry(length, wallH, coreDepth),
      wallMat,
    );
    coreMesh.position.set(0, wallH / 2, coreZ);
    coreMesh.castShadow = coreMesh.receiveShadow = true;
    wing.add(coreMesh);
    this.world.cameraObstacles.push(coreMesh);

    const frontZ = depth / 2;
    const wallFrontZ = coreZ + coreDepth / 2 + 0.05;
    pushBox(plinthGeos, length + 0.3, 0.34, depth + 0.2, 0, 0.17, 0);
    pushBox(plinthGeos, length + 0.25, 0.16, 2.1, 0, 0.08, frontZ - 1.0);
    pushBox(trimGeos, length + 0.25, 0.24, 2.2, 0, floorH + 0.04, frontZ - 1.0);
    pushBox(trimGeos, length + 0.25, 0.22, 0.24, 0, floorH - 0.1, wallFrontZ - 0.05);
    pushBox(trimGeos, length + 0.25, 0.22, 0.24, 0, wallH - 0.1, wallFrontZ - 0.05);
    pushBox(trimGeos, length + 0.55, 0.32, depth + 0.5, 0, wallH - 0.08, 0);

    const bayW = length / bayCount;
    const pillarZ = frontZ - 0.25;
    for (let i = 0; i <= bayCount; i++) {
      const sx = -length / 2 + i * bayW;
      pushBox(trimGeos, 0.4, wallH, 0.4, sx, wallH / 2, pillarZ);
      pushBox(plinthGeos, 0.48, 0.46, 0.48, sx, 0.23, pillarZ);
    }
    const balY = floorH + 0.14;
    for (let i = 0; i < bayCount; i++) {
      const bayCx = -length / 2 + (i + 0.5) * bayW;
      pushBox(trimGeos, bayW - 0.4, 0.14, 0.18, bayCx, balY + 0.07, pillarZ);
      pushBox(trimGeos, bayW - 0.4, 0.1, 0.16, bayCx, balY + 0.96, pillarZ);
      for (let b = -4; b <= 4; b++) {
        pushBox(creamGeos, 0.08, 0.78, 0.08, bayCx + b * 0.42, balY + 0.52, pillarZ);
      }
    }

    for (let floor = 0; floor < 2; floor++) {
      const fy = floor * floorH;
      for (let i = 0; i < bayCount; i++) {
        const bayCx = -length / 2 + (i + 0.5) * bayW;
        const doorLeft = i % 2 === 0;
        const doorX = bayCx + (doorLeft ? -1.32 : 1.32);
        const winX = bayCx + (doorLeft ? 0.86 : -0.86);

        pushBox(trimGeos, 1.36, 2.55, 0.14, doorX, fy + 1.31, wallFrontZ);
        pushBox(greenGeos, 1.12, 2.35, 0.16, doorX, fy + 1.21, wallFrontZ + 0.02);
        pushBox(interiorGeos, 0.82, 0.7, 0.04, doorX, fy + 1.88, wallFrontZ + 0.07);
        pushBox(glassGeos, 0.82, 0.76, 0.15, doorX, fy + 1.86, wallFrontZ + 0.05);
        pushBox(louverGeos, 0.82, 0.9, 0.16, doorX, fy + 0.85, wallFrontZ + 0.05);
        pushBox(brassGeos, 0.05, 0.18, 0.07, doorX + (doorLeft ? 0.38 : -0.38), fy + 1.08, wallFrontZ + 0.14);

        pushBox(trimGeos, 2.24, 1.72, 0.16, winX, fy + 1.62, wallFrontZ);
        pushBox(trimGeos, 2.36, 0.12, 0.26, winX, fy + 0.76, wallFrontZ + 0.06);
        pushBox(interiorGeos, 1.96, 1.42, 0.04, winX, fy + 1.62, wallFrontZ + 0.06);
        pushBox(glassGeos, 1.96, 1.42, 0.13, winX, fy + 1.62, wallFrontZ + 0.04);
        pushBox(louverGeos, 0.07, 1.44, 0.18, winX - 0.34, fy + 1.62, wallFrontZ + 0.06);
        pushBox(louverGeos, 0.07, 1.44, 0.18, winX + 0.34, fy + 1.62, wallFrontZ + 0.06);
        pushBox(louverGeos, 1.98, 0.07, 0.18, winX, fy + 1.62, wallFrontZ + 0.06);
        pushBox(louverGeos, 1.98, 0.07, 0.18, winX, fy + 2.0, wallFrontZ + 0.06);
      }
    }

    pushBox(plinthGeos, 4.4, 0.14, 1.0, 0, 0.07, frontZ + 0.35);
    pushBox(plinthGeos, 3.8, 0.14, 0.6, 0, 0.21, frontZ + 0.15);

    for (const [geos, m, castShadow] of [
      [trimGeos, trimMat, true],
      [creamGeos, creamWallMat, true],
      [greenGeos, doorWoodMat, true],
      [louverGeos, louverMat, false],
      [glassGeos, darkGlassMat, false],
      [interiorGeos, warmInteriorMat, false],
      [brassGeos, brassMat, false],
      [plinthGeos, plinthMat, true],
    ]) {
      if (!geos.length) continue;
      const mesh = new THREE.Mesh(mergeGeometries(geos), m);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      wing.add(mesh);
      geos.forEach((g) => g.dispose());
    }

    const wingRoof = createHipRoofMesh(length + 1.2, depth + 1.2, 2.4, roofMat);
    wingRoof.position.set(0, wallH, 0);
    wing.add(wingRoof);

    this.group.add(wing);
  }

  buildStaffParkingShed() {
    // Covered staff motorcycle & bicycle parking shed on the RIGHT front wing when entering the gate
    const minSide = 15.8;
    const maxSide = 22.4;
    const minFwd = 5.2;
    const maxFwd = 16.2;
    const centerSide = (minSide + maxSide) / 2; // 19.1
    const centerFwd = (minFwd + maxFwd) / 2; // 10.7
    const length = maxFwd - minFwd; // 11.0m
    const depth = maxSide - minSide; // 6.6m

    this.campusBuildingPolygons.push([
      this.toWorld(minSide, minFwd),
      this.toWorld(maxSide, minFwd),
      this.toWorld(maxSide, maxFwd),
      this.toWorld(minSide, maxFwd),
    ]);

    const worldCenter = this.toWorld(centerSide, centerFwd);
    const shed = new THREE.Group();
    shed.name = "nguyen-chi-dieu-staff-parking";
    shed.position.set(worldCenter.x, 0.28, worldCenter.z);
    shed.rotation.y = this.facingGateYaw - Math.PI / 2;

    const padMat = mat("#c5c9cc", 0.88);
    const lowWallMat = mat("#f2e59f", 0.8);
    const steelMat = mat("#2b5e82", 0.42, 0.55);
    const roofSheetMat = mat("#1d6f96", 0.48, 0.35);
    const lineMat = mat("#f6f7f8", 0.65);

    const pad = new THREE.Mesh(new THREE.BoxGeometry(length, 0.1, depth), padMat);
    pad.position.set(0, 0.05, 0);
    pad.receiveShadow = true;
    shed.add(pad);

    const rearWall = new THREE.Mesh(new THREE.BoxGeometry(length, 1.35, 0.24), lowWallMat);
    rearWall.position.set(0, 0.68, -depth / 2 + 0.14);
    rearWall.castShadow = rearWall.receiveShadow = true;
    shed.add(rearWall);
    this.world.cameraObstacles.push(rearWall);

    for (const sx of [-length / 2 + 0.14, length / 2 - 0.14]) {
      const endWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.35, depth - 0.3), lowWallMat);
      endWall.position.set(sx, 0.68, 0);
      endWall.castShadow = endWall.receiveShadow = true;
      shed.add(endWall);
    }

    const postHFront = 3.05;
    const postHRear = 2.65;
    for (let i = 0; i <= 4; i++) {
      const px = -length / 2 + 0.3 + (i * (length - 0.6)) / 4;
      const fp = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, postHFront, 8), steelMat);
      fp.position.set(px, postHFront / 2, depth / 2 - 0.28);
      fp.castShadow = true;
      const rp = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, postHRear, 8), steelMat);
      rp.position.set(px, postHRear / 2, -depth / 2 + 0.28);
      rp.castShadow = true;
      shed.add(fp, rp);
    }

    const roofPitch = Math.atan2(postHFront - postHRear, depth - 0.56);
    const roofMesh = new THREE.Mesh(
      new THREE.BoxGeometry(length + 0.8, 0.12, depth + 0.9),
      roofSheetMat,
    );
    roofMesh.position.set(0, (postHFront + postHRear) / 2 + 0.06, 0);
    roofMesh.rotation.x = roofPitch;
    roofMesh.castShadow = roofMesh.receiveShadow = true;
    shed.add(roofMesh);

    for (let i = -2; i <= 2; i++) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.015, depth - 1.4), lineMat);
      stripe.position.set(i * 1.95, 0.108, -0.2);
      shed.add(stripe);
    }

    const bikeColors = ["#1c4e80", "#8e2d2d", "#2c6b49", "#4f565d", "#b57428"];
    const wheelMat = mat("#23272b", 0.72);
    const metalMat = mat("#c8d0d6", 0.35, 0.7);
    for (let i = 0; i < 6; i++) {
      const vx = -4.25 + i * 1.7;
      const isScooter = i < 4;
      const veh = new THREE.Group();
      veh.position.set(vx, 0.1, -0.35);
      veh.rotation.y = 0.18;
      for (const wz of [-0.48, 0.48]) {
        const tire = new THREE.Mesh(
          new THREE.TorusGeometry(isScooter ? 0.24 : 0.3, 0.055, 7, 14),
          wheelMat,
        );
        tire.rotation.y = Math.PI / 2;
        tire.position.set(0, isScooter ? 0.28 : 0.32, wz);
        veh.add(tire);
      }
      const bodyColor = mat(bikeColors[i % bikeColors.length], 0.45, 0.3);
      if (isScooter) {
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 1.05), bodyColor);
        body.position.set(0, 0.56, -0.04);
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.58), mat("#242424", 0.7));
        seat.position.set(0, 0.78, -0.15);
        const stem = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.58, 0.14), bodyColor);
        stem.position.set(0, 0.78, 0.38);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.08), metalMat);
        bar.position.set(0, 1.08, 0.38);
        veh.add(body, seat, stem, bar);
      } else {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.88), bodyColor);
        frame.position.set(0, 0.56, 0);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.05, 0.06), metalMat);
        bar.position.set(0, 0.92, 0.36);
        const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.07, 0.26), mat("#242424", 0.7));
        saddle.position.set(0, 0.86, -0.2);
        veh.add(frame, bar, saddle);
      }
      shed.add(veh);
    }

    const signTex = createCanvasTexture(640, 112, (ctx, w, h) => {
      ctx.fillStyle = "#124c78";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#f2d66b";
      ctx.lineWidth = 6;
      ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.fillStyle = "#fff8dc";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "bold 36px 'Be Vietnam Pro', Arial, sans-serif";
      ctx.fillText("NHÀ GIỮ XE CÁN BỘ - GIÁO VIÊN", w / 2, h / 2);
    });
    const signBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 0.9),
      new THREE.MeshStandardMaterial({ color: "#ffffff", map: signTex, roughness: 0.48 }),
    );
    signBoard.position.set(0, postHFront - 0.18, depth / 2 + 0.04);
    shed.add(signBoard);

    this.group.add(shed);
  }

  buildComputerPracticeLab(wallMat, roofMat, trimMat) {
    // Computer Practice Lab rotated horizontally (long axis along side, facing -fwd toward front courtyard) beside the 3-story main building, leaving a wide walkway between them
    const minSide = 10.2;
    const maxSide = 22.6;
    const minFwd = 28.5;
    const maxFwd = 37.5;
    const centerSide = (minSide + maxSide) / 2; // 16.4
    const centerFwd = (minFwd + maxFwd) / 2; // 33.0
    const length = maxSide - minSide; // 12.4m
    const depth = maxFwd - minFwd; // 9.0m
    const wallH = 5.4;

    this.campusBuildingPolygons.push([
      this.toWorld(minSide, minFwd),
      this.toWorld(maxSide, minFwd),
      this.toWorld(maxSide, maxFwd),
      this.toWorld(minSide, maxFwd),
    ]);

    const worldCenter = this.toWorld(centerSide, centerFwd);
    const lab = new THREE.Group();
    lab.name = "nguyen-chi-dieu-computer-lab";
    lab.position.set(worldCenter.x, 0.28, worldCenter.z);
    // Child +Z faces -fwd (toward front gate & courtyard)
    lab.rotation.y = this.facingGateYaw;

    const creamWallMat = mat("#f2e59f", 0.78);
    const plinthMat = mat("#8f887d", 0.86);
    const doorWoodMat = mat("#265934", 0.62);
    const louverMat = mat("#3b7c4d", 0.7);
    const darkGlassMat = mat("#234e63", 0.2, 0.28);
    const warmInteriorMat = mat("#e8eef4", 0.72);
    const accentRedMat = mat("#a82c24", 0.68);

    const trimGeos = [];
    const creamGeos = [];
    const greenGeos = [];
    const louverGeos = [];
    const glassGeos = [];
    const interiorGeos = [];
    const plinthGeos = [];

    const pushBox = (arr, w, h, d, x, y, z) => {
      const g = new THREE.BoxGeometry(w, h, d);
      g.translate(x, y, z);
      arr.push(g);
    };

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(length, wallH, depth),
      wallMat,
    );
    body.position.set(0, wallH / 2, 0);
    body.castShadow = body.receiveShadow = true;
    lab.add(body);
    this.world.cameraObstacles.push(body);

    const frontZ = depth / 2; // +4.5
    pushBox(plinthGeos, length + 0.35, 0.38, depth + 0.35, 0, 0.19, 0);
    pushBox(trimGeos, length + 0.55, 0.3, depth + 0.55, 0, wallH - 0.08, 0);
    pushBox(trimGeos, length + 0.28, 0.2, 0.22, 0, 3.3, frontZ);

    // 4 architectural pilasters dividing the front facade into 3 symmetrical lab bays
    const bayCount = 3;
    const bayW = length / bayCount; // 4.13m
    for (let i = 0; i <= bayCount; i++) {
      const px = -length / 2 + i * bayW;
      pushBox(trimGeos, 0.42, wallH, 0.32, px, wallH / 2, frontZ + 0.05);
      pushBox(plinthGeos, 0.52, 0.46, 0.42, px, 0.23, frontZ + 0.05);
    }

    for (let i = 0; i < bayCount; i++) {
      const bayCx = -length / 2 + (i + 0.5) * bayW;
      // High clerestory transom windows for bright computer lab ventilation
      pushBox(trimGeos, 2.9, 1.12, 0.16, bayCx, 4.22, frontZ + 0.04);
      pushBox(interiorGeos, 2.58, 0.88, 0.04, bayCx, 4.22, frontZ + 0.1);
      pushBox(glassGeos, 2.58, 0.88, 0.12, bayCx, 4.22, frontZ + 0.07);
      pushBox(louverGeos, 0.08, 0.9, 0.16, bayCx - 0.62, 4.22, frontZ + 0.09);
      pushBox(louverGeos, 0.08, 0.9, 0.16, bayCx + 0.62, 4.22, frontZ + 0.09);

      if (i === 1) {
        // Center double entrance doors
        pushBox(trimGeos, 2.38, 2.68, 0.18, bayCx, 1.38, frontZ + 0.04);
        pushBox(greenGeos, 2.1, 2.48, 0.2, bayCx, 1.28, frontZ + 0.06);
        pushBox(glassGeos, 0.86, 1.15, 0.22, bayCx - 0.48, 1.68, frontZ + 0.08);
        pushBox(glassGeos, 0.86, 1.15, 0.22, bayCx + 0.48, 1.68, frontZ + 0.08);
        pushBox(trimGeos, 0.08, 2.46, 0.24, bayCx, 1.28, frontZ + 0.08);
      } else {
        // Wide glazed lab windows on outer bays
        pushBox(trimGeos, 2.78, 1.56, 0.16, bayCx, 1.85, frontZ + 0.04);
        pushBox(trimGeos, 2.9, 0.12, 0.24, bayCx, 1.06, frontZ + 0.08);
        pushBox(interiorGeos, 2.46, 1.28, 0.04, bayCx, 1.85, frontZ + 0.1);
        pushBox(glassGeos, 2.46, 1.28, 0.12, bayCx, 1.85, frontZ + 0.07);
        pushBox(louverGeos, 0.08, 1.3, 0.16, bayCx - 0.42, 1.85, frontZ + 0.09);
        pushBox(louverGeos, 0.08, 1.3, 0.16, bayCx + 0.42, 1.85, frontZ + 0.09);
      }
    }

    // Front entry porch canopy & granite steps facing front courtyard
    pushBox(plinthGeos, 5.8, 0.16, 1.5, 0, 0.08, frontZ + 0.75);
    pushBox(plinthGeos, 5.2, 0.16, 0.95, 0, 0.24, frontZ + 0.48);
    pushBox(trimGeos, 5.8, 0.26, 1.65, 0, 3.12, frontZ + 0.82);
    pushBox(creamGeos, 0.24, 3.0, 0.24, -2.55, 1.54, frontZ + 1.42);
    pushBox(creamGeos, 0.24, 3.0, 0.24, 2.55, 1.54, frontZ + 1.42);

    for (const [geos, m, castShadow] of [
      [trimGeos, trimMat, true],
      [creamGeos, creamWallMat, true],
      [greenGeos, doorWoodMat, true],
      [louverGeos, louverMat, false],
      [glassGeos, darkGlassMat, false],
      [interiorGeos, warmInteriorMat, false],
      [plinthGeos, plinthMat, true],
    ]) {
      if (!geos.length) continue;
      const mesh = new THREE.Mesh(mergeGeometries(geos), m);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      lab.add(mesh);
      geos.forEach((g) => g.dispose());
    }

    const labRoof = createHipRoofMesh(length + 1.2, depth + 1.2, 2.25, roofMat);
    labRoof.position.set(0, wallH, 0);
    lab.add(labRoof);

    // Prominent signboard above porch: "PHÒNG THỰC HÀNH MÁY TÍNH"
    const labSignTex = createCanvasTexture(768, 136, (ctx, w, h) => {
      ctx.fillStyle = "#b82222";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#f7df78";
      ctx.lineWidth = 7;
      ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.fillStyle = "#ffe55e";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "bold 40px 'Be Vietnam Pro', Arial, sans-serif";
      ctx.fillText("PHÒNG THỰC HÀNH MÁY TÍNH", w / 2, h / 2);
    });
    const labFrame = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.96, 0.14), accentRedMat);
    labFrame.position.set(0, 3.58, frontZ + 1.58);
    const labBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(5.4, 0.86),
      new THREE.MeshStandardMaterial({ color: "#ffffff", map: labSignTex, roughness: 0.48 }),
    );
    labBoard.position.set(0, 3.58, frontZ + 1.67);
    lab.add(labFrame, labBoard);

    this.group.add(lab);
  }

  buildBuildings() {
    const wallTex = createCreamClassroomWallTexture();
    const roofTex = createTerracottaRoofTexture();

    const wallMat = new THREE.MeshStandardMaterial({
      color: wallTex ? "#ffffff" : "#f2e59f",
      map: wallTex,
      roughness: 0.76,
      metalness: 0.04,
    });
    const roofMat = new THREE.MeshStandardMaterial({
      color: roofTex ? "#ffffff" : "#b8452e",
      map: roofTex,
      roughness: 0.68,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });
    const trimMat = mat("#faf6e8", 0.72);

    // Front U-courtyard buildings: 2-story left wing, right staff parking shed, centerpiece 3-story block, and horizontally rotated Computer Practice Lab with a clear walkway between them
    this.buildTwoStorySideWing(wallMat, roofMat, trimMat, {
      name: "nguyen-chi-dieu-left-building",
      minSide: -35.6,
      maxSide: -26.4,
      minFwd: 5.5,
      maxFwd: 25.5,
      faceSign: 1,
      bayCount: 4,
    });
    this.buildStaffParkingShed();
    this.buildMainThreeStoryBuilding(wallMat, roofMat, trimMat);
    this.buildComputerPracticeLab(wallMat, roofMat, trimMat);

    // Rear campus: 2 additional 2-story classroom blocks flanking a spacious rear courtyard
    this.buildTwoStorySideWing(wallMat, roofMat, trimMat, {
      name: "nguyen-chi-dieu-rear-left-building",
      minSide: -23.0,
      maxSide: -14.2,
      minFwd: 95.0,
      maxFwd: 119.0,
      faceSign: 1,
      bayCount: 5,
    });
    this.buildTwoStorySideWing(wallMat, roofMat, trimMat, {
      name: "nguyen-chi-dieu-rear-right-building",
      minSide: 13.6,
      maxSide: 22.4,
      minFwd: 95.0,
      maxFwd: 119.0,
      faceSign: -1,
      bayCount: 5,
    });
  }

  buildGreenery() {
    // 2 large heritage trees flanking LEFT & RIGHT sides of the front courtyard + 1 large heritage tree in the wide rear courtyard
    const heroTreeSpecs = [
      {
        tag: "left",
        side: -21.0,
        fwd: 14.5,
        yaw: this.facingGateYaw + Math.PI,
      },
      {
        tag: "right",
        side: 10.2,
        fwd: 14.5,
        yaw: this.facingGateYaw,
      },
      {
        tag: "rear",
        side: -0.3,
        fwd: 112.0,
        yaw: this.facingGateYaw + Math.PI * 0.25,
      },
    ];
    for (const spec of heroTreeSpecs) {
      const worldPos = this.toWorld(spec.side, spec.fwd);
      const planter = createCircularPlanter(2.2, 0.44);
      planter.name = `nguyen-chi-dieu-hero-planter-${spec.tag}`;
      planter.position.set(worldPos.x, 0.3, worldPos.z);
      this.group.add(planter);

      const tree = createGiantHeritageTree(worldPos.x, 0.3, worldPos.z);
      tree.name = `nguyen-chi-dieu-giant-tree-${spec.tag}`;
      tree.rotation.y = spec.yaw;
      this.group.add(tree);
      this.obstacles.push({ side: spec.side, fwd: spec.fwd, radius: 2.45 });
    }

    // Companion trees along the mid-rear passage and far-rear lawn
    const secondarySpecs = [
      [17.5, 76.0, 0.8],
      [15.5, 131.5, 0.82],
      [-7.5, 131.5, 0.82],
    ];

    secondarySpecs.forEach(([side, fwd, scale], idx) => {
      const w = this.toWorld(side, fwd);
      if (!this.inCampus(w.x, w.z)) return;
      if (
        heroTreeSpecs.some(
          (spec) => Math.hypot(side - spec.side, fwd - spec.fwd) < 8.5,
        )
      ) {
        return;
      }
      const hitsBuilding = this.campusBuildingPolygons.some(
        (poly) =>
          inside(w, poly) || nearestPoint(w, poly).distance < 2.9,
      );
      if (hitsBuilding) return;

      const planter = createCircularPlanter(1.12, 0.4);
      planter.name = `nguyen-chi-dieu-tree-planter-${idx + 1}`;
      planter.position.set(w.x, 0.3, w.z);
      this.group.add(planter);
      this.obstacles.push({ side, fwd, radius: 1.25 });

      this.group.add(createCompactCourtyardTree(w.x, 0.3, w.z, scale, idx + 1));
    });
  }

  buildStudents() {
    const isWalkSafe = (side, fwd) => {
      const w = this.toWorld(side, fwd);
      if (!this.inCampus(w.x, w.z)) return false;
      if (
        this.campusBuildingPolygons.some(
          (poly) => inside(w, poly) || nearestPoint(w, poly).distance < 1.2,
        )
      ) {
        return false;
      }
      return !this.obstacles.some(
        (o) => Math.hypot(side - o.side, fwd - o.fwd) < o.radius + 0.35,
      );
    };

    const walkers = [
      { gender: "girl", points: [[-1.6, 3.0], [-1.6, 23.0]], speed: 1.26, offset: 0.1 },
      { gender: "boy", points: [[1.8, 24.0], [1.8, 3.5]], speed: 1.34, offset: 0.45 },
      { gender: "girl", points: [[-20.0, 26.2], [4.0, 26.2]], speed: 1.22, offset: 0.25 },
      { gender: "boy", points: [[-24.2, 6.0], [-24.2, 24.5]], speed: 1.28, offset: 0.5 },
      { gender: "boy", points: [[7.25, 22.0], [7.25, 52.0]], speed: 1.3, offset: 0.2 },
      { gender: "girl", points: [[10.0, 54.0], [10.0, 88.0]], speed: 1.26, offset: 0.55 },
      { gender: "boy", points: [[-10.5, 96.0], [10.0, 96.0]], speed: 1.28, offset: 0.4 },
      { gender: "girl", points: [[9.5, 124.5], [-9.5, 124.5]], speed: 1.24, offset: 0.65 },
    ].filter((w) => w.points.every(([s, f]) => isWalkSafe(s, f)));

    const chatSpots = [
      { side: -1.8, fwd: 10.6, members: ["girl", "girl", "boy"], radius: 0.72 },
      { side: 2.2, fwd: 17.8, members: ["boy", "girl", "boy"], radius: 0.8 },
      { side: -15.5, fwd: 23.5, members: ["girl", "boy"], radius: 0.72 },
      { side: 12.0, fwd: 66.0, members: ["boy", "girl", "boy"], radius: 0.82 },
      { side: -7.5, fwd: 103.5, members: ["girl", "boy", "girl"], radius: 0.82 },
      { side: 6.8, fwd: 122.0, members: ["boy", "girl"], radius: 0.75 },
    ].filter((c) => isWalkSafe(c.side, c.fwd));

    // Middle-school friend groups seated around the 2 front side tree planters & the large rear courtyard tree planter
    const ringSpots = [
      {
        side: -21.0,
        fwd: 14.5,
        ringRadius: 2.18,
        members: ["boy", "girl", "boy", "girl", "boy", "girl", "boy", "girl"],
        activities: [
          "seated-book",
          "seated-book",
          "seated",
          "seated-book",
          "seated",
          "seated-book",
          "seated-book",
          "seated",
        ],
        facing: "outward",
        angleStart: -Math.PI * 0.9,
        angleSpan: Math.PI * 1.8,
        seatYOffset: 0.04,
      },
      {
        side: 10.2,
        fwd: 14.5,
        ringRadius: 2.18,
        members: ["girl", "boy", "girl", "boy", "girl", "boy", "girl", "boy"],
        activities: [
          "seated-book",
          "seated",
          "seated-book",
          "seated",
          "seated-book",
          "seated-book",
          "seated",
          "seated-book",
        ],
        facing: "outward",
        angleStart: -Math.PI * 0.85,
        angleSpan: Math.PI * 1.75,
        seatYOffset: 0.04,
      },
      {
        side: -0.3,
        fwd: 112.0,
        ringRadius: 2.18,
        members: ["boy", "girl", "boy", "girl", "boy", "girl", "boy", "girl"],
        activities: [
          "seated-book",
          "seated",
          "seated-book",
          "seated-book",
          "seated",
          "seated-book",
          "seated",
          "seated-book",
        ],
        facing: "outward",
        angleStart: -Math.PI * 0.92,
        angleSpan: Math.PI * 1.84,
        seatYOffset: 0.04,
      },
    ];

    this.students = new CampusStudents({
      parent: this.group,
      toWorld: (side, fwd) => this.toWorld(side, fwd),
      groundAt: () => 0.3,
      schoolLevel: "middle-school",
      walkers,
      chatSpots,
      ringSpots,
    });
    this.animatedObjects.push(...this.students.animatedObjects);
  }

  groundAt(wx, wz, referenceY) {
    if (!this.inCampus(wx, wz)) return null;
    if (Number.isFinite(referenceY) && referenceY > 1.8) return null;
    return 0.3;
  }

  canRide(wx, wz) {
    if (!this.inCampus(wx, wz)) return null;
    if (this.campusBuildingPolygons.some((poly) => inside({ x: wx, z: wz }, poly))) {
      return false;
    }
    const { side, fwd } = this.toLocal(wx, wz);
    if (
      this.obstacles.some(
        (o) => Math.hypot(side - o.side, fwd - o.fwd) < o.radius,
      )
    ) {
      return false;
    }
    return true;
  }

  blocksGrass(wx, wz) {
    return this.inCampus(wx, wz);
  }

  blocksTree(wx, wz) {
    return this.inCampus(wx, wz);
  }

  update(time, playerPos = null) {
    for (const flag of this.flags) {
      const pos = flag.geometry.attributes.position;
      const base = flag.userData.basePos;
      if (!pos || !base) continue;
      for (let i = 0; i < pos.count; i++) {
        const bx = base[i * 3];
        const by = base[i * 3 + 1];
        const u = Math.min(1, Math.max(0, bx / 2.55));
        const wave =
          Math.sin(u * 4.5 - time * 3.8) * 0.18 * u +
          Math.sin(u * 8.0 - time * 5.6 + by * 0.6) * 0.06 * u;
        const droop = -0.14 * u * u + Math.sin(time * 2.1 + u * 2) * 0.03 * u;
        pos.setZ(i, base[i * 3 + 2] + wave);
        pos.setY(i, by + droop);
      }
      pos.needsUpdate = true;
      flag.geometry.computeVertexNormals();
    }
    this.students?.update(time, playerPos);
  }
}
