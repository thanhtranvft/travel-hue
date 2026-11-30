import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import config from "../data/youth-playground.json" with { type: "json" };
import { byId, pointsOf, roads } from "../../../../core/shared/geography/map.js";
import {
  inside,
  nearestPoint,
} from "../../../../core/shared/geography/geometry.js";
import { schoolGatePlacement } from "./SchoolGates.js";
import { campusWallSegments, hitsCampusWall } from "../../../../core/shared/architecture/CampusWalls.js";
import { box, mat } from "../../../../core/shared/architecture/shared.js";
import { beam } from "../../../../core/shared/architecture/architecture.js";
import {
  filterSegmentsClearOfRoads,
  insetRingClearOfRoads,
  onOtherCarriageway,
} from "../../../../core/world/streetPlacement.js";
import { createManicuredLawnTexture } from "../../../../core/world/turfTextures.js";
import { makePerson, animateWalker } from "../../../../core/world/People.js";

const CHILD_PRESETS = [
  { role: "boy", shirt: "#f0b643", pants: "#334d6e", skin: "#ecc19d", hair: "#261f1b", shorts: true, accessory: "backpack" },
  { role: "girl", shirt: "#f78da7", pants: "#435c88", skin: "#f0c8a8", hair: "#251c18", hairStyle: "pigtails", skirt: true },
  { role: "boy", shirt: "#3e8ed0", pants: "#2b323b", skin: "#e8bb95", hair: "#231c18", shorts: true, hat: "cap", hatColor: "#e6533c" },
  { role: "girl", shirt: "#ffd166", pants: "#c94b72", skin: "#f1c9a8", hair: "#2a1e18", hairStyle: "pigtails", skirt: true, accessory: "backpack" },
  { role: "boy", shirt: "#48b878", pants: "#394856", skin: "#ecc19d", hair: "#221a16", shorts: true },
  { role: "girl", shirt: "#a37de2", pants: "#f2f4f7", skin: "#f0c7a6", hair: "#241b17", hairStyle: "ponytail", skirt: true },
  { role: "boy", shirt: "#ef5d48", pants: "#2c3d4f", skin: "#e5b792", hair: "#1f1815", shorts: true, hat: "cap", hatColor: "#2673b8" },
  { role: "girl", shirt: "#5ec2c6", pants: "#e47292", skin: "#f1c9a8", hair: "#261c17", hairStyle: "pigtails", skirt: true },
];

function createChildNpc({
  index = 0,
  seated = false,
  onMat = false,
  seatTopY = 0,
  armRaise = -0.78,
  scale = 1,
} = {}) {
  const preset = CHILD_PRESETS[Math.abs(index) % CHILD_PRESETS.length];
  const person = makePerson({ ...preset, seated, onMat });
  if (scale !== 1) {
    person.scale.multiplyScalar(scale);
  }
  const { arms = [], legs = [] } = person.userData.limbs || {};
  if (seated) {
    for (const arm of arms) {
      arm.rotation.x = armRaise;
    }
    const holder = new THREE.Group();
    holder.name = `child-rider-${index}`;
    const childScale = person.scale.y || 0.72;
    // Align hip bottom directly on seatTopY
    person.position.y = seatTopY - 0.76 * childScale;
    holder.add(person);
    holder.userData.person = person;
    holder.userData.limbs = person.userData.limbs;
    holder.userData.baseArmX = armRaise;
    holder.userData.baseLegX = legs[0]?.rotation.x || 0;
    return holder;
  }
  person.name = `child-player-${index}`;
  person.userData.person = person;
  person.userData.baseArmX = arms[0]?.rotation.x || 0;
  return person;
}

function createCanvasTex(width, height, draw, repeatX = 1, repeatY = 1) {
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

function createBrickPaverTexture() {
  return createCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = "#c99f5e";
      ctx.fillRect(0, 0, w, h);
      const bw = 32;
      const bh = 16;
      const tones = ["#d4aa68", "#c29656", "#cca261", "#dbb374"];
      for (let r = 0; r < h / bh; r++) {
        const off = (r % 2) * (bw / 2);
        for (let c = -1; c <= w / bw; c++) {
          ctx.fillStyle = tones[(r * 7 + (c + 2) * 3) % tones.length];
          ctx.fillRect(c * bw + off + 1, r * bh + 1, bw - 2, bh - 2);
        }
      }
    },
    18,
    12,
  );
}

function createRedBrickCladdingTexture() {
  return createCanvasTex(
    256,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = "#a34a43";
      ctx.fillRect(0, 0, w, h);
      const tones = ["#ae544c", "#97423b", "#b85d54", "#9e4841"];
      for (let r = 0; r < 8; r++) {
        const off = (r % 2) * 16;
        for (let c = -1; c < 9; c++) {
          ctx.fillStyle = tones[(r * 5 + c + 3) % tones.length];
          ctx.fillRect(c * 32 + off + 1, r * 16 + 1, 30, 14);
        }
      }
    },
    6,
    2,
  );
}

function createGlassMullionTexture() {
  return createCanvasTex(
    256,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = "#22343d";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#37505c";
      for (let c = 0; c < 4; c++) {
        ctx.fillRect(c * 64 + 6, 8, 52, 52);
        ctx.fillRect(c * 64 + 6, 68, 52, 52);
      }
      ctx.strokeStyle = "#e8eef2";
      ctx.lineWidth = 4;
      for (let c = 0; c <= 4; c++) {
        ctx.beginPath();
        ctx.moveTo(c * 64, 0);
        ctx.lineTo(c * 64, h);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(0, 64);
      ctx.lineTo(w, 64);
      ctx.stroke();
    },
    3,
    1,
  );
}

function createBuildingSignTexture() {
  return createCanvasTex(1024, 192, (ctx, w, h) => {
    ctx.fillStyle = "#f2f5f7";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#23889a";
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold 72px 'Be Vietnam Pro', Arial, sans-serif";
    ctx.fillStyle = "#946816";
    ctx.fillText("NHÀ THIẾU NHI HUẾ", w / 2 + 2, h / 2 + 3);
    ctx.fillStyle = "#e2ad28";
    ctx.fillText("NHÀ THIẾU NHI HUẾ", w / 2, h / 2);
  });
}

function createGateSignTexture() {
  return createCanvasTex(1536, 256, (ctx, w, h) => {
    ctx.fillStyle = "#0e5d7a";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#f7d463";
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 76px 'Be Vietnam Pro', Arial, sans-serif";
    ctx.fillText("TRUNG TÂM THANH THIẾU NHI HUẾ", w / 2, h * 0.42);
    ctx.fillStyle = "#ffe382";
    ctx.font = "bold 48px 'Be Vietnam Pro', Arial, sans-serif";
    ctx.fillText("8 LÊ LỢI · KHU VUI CHƠI THIẾU NHI", w / 2, h * 0.78);
  });
}

function createSideGateSignTexture() {
  return createCanvasTex(1280, 224, (ctx, w, h) => {
    ctx.fillStyle = "#166d85";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#ffe066";
    ctx.lineWidth = 9;
    ctx.strokeRect(9, 9, w - 18, h - 18);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 62px 'Be Vietnam Pro', Arial, sans-serif";
    ctx.fillText("CỔNG PHỤ · TRẦN THÚC NHẪN", w / 2, h * 0.4);
    ctx.fillStyle = "#ffe680";
    ctx.font = "bold 40px 'Be Vietnam Pro', Arial, sans-serif";
    ctx.fillText("VÀO KHU VUI CHƠI THIẾU NHI HUẾ", w / 2, h * 0.76);
  });
}

function createVietnamFlagTexture() {
  return createCanvasTex(256, 170, (ctx, w, h) => {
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
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo?.(px, py);
      else ctx.lineTo?.(px, py);
    }
    ctx.closePath?.();
    ctx.fill?.();
  });
}

export function youthCampusFrame(feature = byId(config.campusOSM)) {
  const pts = pointsOf(feature);
  const pA = pts[1]; // SW along Lê Lợi
  const pB = pts[0]; // NE along Lê Lợi
  const dx = pB.x - pA.x;
  const dz = pB.z - pA.z;
  const len = Math.hypot(dx, dz) || 1;
  const uAxis = { x: dx / len, z: dz / len };
  const inAxis = { x: -uAxis.z, z: uAxis.x };
  const origin = { x: (pA.x + pB.x) / 2, z: (pA.z + pB.z) / 2 };
  const ry = Math.atan2(-uAxis.z, uAxis.x);

  const toWorld = (side, fwd) => ({
    x: origin.x + side * uAxis.x + fwd * inAxis.x,
    z: origin.z + side * uAxis.z + fwd * inAxis.z,
  });
  const toLocal = (wx, wz) => {
    const vx = wx - origin.x;
    const vz = wz - origin.z;
    return {
      side: vx * uAxis.x + vz * uAxis.z,
      fwd: vx * inAxis.x + vz * inAxis.z,
    };
  };
  return { origin, uAxis, inAxis, ry, toWorld, toLocal };
}

export function expandedYouthCampusRing(feature = byId(config.campusOSM)) {
  const { toWorld } = youthCampusFrame(feature);
  // Expanded safely up to ~14,500 m2 while keeping clear of Lê Lợi, Trần Thúc Nhẫn, Quốc Học, and southern residential road 1572356605
  const localRing = [
    [-33.5, 0.2],
    [-41.0, 1.8],
    [-47.5, 6.8],
    [-51.0, 14.0],
    [-63.0, 74.0],
    [-69.0, 98.0],
    [-73.5, 114.0],
    [-78.5, 139.0],
    [35.5, 139.0],
    [33.2, 12.0],
    [33.0, 0.2],
    [-33.5, 0.2],
  ];
  return localRing.map(([s, f]) => toWorld(s, f));
}

export function playgroundSpots(world, ring, count = config.equipmentCount) {
  const minX = Math.min(...ring.map((p) => p.x)),
    maxX = Math.max(...ring.map((p) => p.x)),
    minZ = Math.min(...ring.map((p) => p.z)),
    maxZ = Math.max(...ring.map((p) => p.z)),
    radius = config.equipmentRadius,
    result = [];
  let seed = 2401;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 9000 && result.length < count; i++) {
    const p = {
      x: minX + random() * (maxX - minX),
      z: minZ + random() * (maxZ - minZ),
    };
    if (
      !inside(p, ring) ||
      nearestPoint(p, ring).distance < radius + 2 ||
      onOtherCarriageway(p, { id: null }, world.renderRoads, radius)
    )
      continue;
    if (
      world.buildingPolygons.some(
        (b) =>
          inside(p, b.points) ||
          nearestPoint(p, b.points).distance < radius + 2,
      )
    )
      continue;
    if (result.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < radius * 2 + 2.5))
      continue;
    result.push({
      ...p,
      radius,
      type: config.types[result.length % config.types.length],
    });
  }
  return result;
}

function createSwingEquipment() {
  const group = new THREE.Group();
  const post = (x, z) =>
    group.add(box([0.16, 2.9, 0.16], "#2c86b5", [x, 1.45, z]));
  for (const x of [-2.2, 2.2]) for (const z of [-1.0, 1.0]) post(x, z);
  group.add(beam([-2.3, 2.85, 0], [2.3, 2.85, 0], 0.1, "#f29d38"));
  const animated = new THREE.Group();
  animated.position.y = 2.8;
  const riders = [];
  for (const [idx, sx] of [
    [0, -0.95],
    [1, 0.95],
  ]) {
    for (const r of [-0.36, 0.36]) {
      animated.add(beam([sx + r, 0, 0], [sx + r, -1.9, 0], 0.024, "#596b73"));
    }
    animated.add(
      box([0.95, 0.14, 0.48], sx < 0 ? "#ef5d48" : "#f5c23e", [sx, -1.9, 0]),
    );
    const child = createChildNpc({
      index: idx + 1,
      seated: true,
      seatTopY: 0.07,
      armRaise: -1.15,
    });
    child.position.set(sx, -1.9, 0.04);
    child.userData.playAnim = "ride-sway";
    child.userData.phase = idx * 1.4;
    animated.add(child);
    riders.push(child);
  }
  const seatAnchor = new THREE.Group();
  seatAnchor.name = "swing-seat-anchor";
  seatAnchor.position.set(0.95, -1.83, 0.04);
  animated.add(seatAnchor);
  group.add(animated);
  return { group, animated, riders, seatAnchor, npcToHide: riders[1], type: "swings" };
}

function createSeesawEquipment() {
  const group = new THREE.Group();
  group.add(box([0.55, 0.9, 0.75], "#4a8da3", [0, 0.45, 0]));
  const animated = new THREE.Group();
  animated.position.y = 0.92;
  animated.add(box([4.8, 0.16, 0.48], "#f2be42"));
  const riders = [];
  for (const [idx, side] of [
    [0, -1],
    [1, 1],
  ]) {
    animated.add(
      box([0.7, 0.14, 0.74], side < 0 ? "#e65b4a" : "#3a9ad9", [side * 1.9, 0.12, 0]),
      beam([side * 1.6, 0.1, 0], [side * 1.6, 0.58, 0], 0.04, "#3b5660"),
      beam([side * 1.6, 0.58, -0.22], [side * 1.6, 0.58, 0.22], 0.035, "#3b5660"),
    );
    const child = createChildNpc({
      index: idx + 3,
      seated: true,
      seatTopY: 0.19,
      armRaise: -0.95,
    });
    child.position.set(side * 1.92, 0, 0);
    child.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    child.userData.playAnim = "ride-sway";
    child.userData.phase = idx * 1.7;
    animated.add(child);
    riders.push(child);
  }
  const seatAnchor = new THREE.Group();
  seatAnchor.name = "seesaw-seat-anchor";
  seatAnchor.position.set(1.92, 0.19, 0);
  seatAnchor.rotation.y = -Math.PI / 2;
  animated.add(seatAnchor);
  group.add(animated);
  return { group, animated, riders, seatAnchor, npcToHide: riders[1], type: "seesaw" };
}

function createSandboxEquipment() {
  const group = new THREE.Group();
  const sand = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 3.2, 0.22, 24),
    mat("#edd497", 0.95),
  );
  sand.position.y = 0.11;
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(3.2, 0.18, 8, 28),
    mat("#ba7547", 0.78),
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.22;
  group.add(
    sand,
    rim,
    box([0.9, 0.55, 0.9], "#dfba72", [0.8, 0.35, -0.4]),
    box([0.45, 0.4, 0.45], "#dfba72", [0.8, 0.75, -0.4]),
    box([0.5, 0.35, 0.5], "#e65e46", [-0.9, 0.32, 0.6]),
    box([0.6, 0.28, 0.45], "#3b92c9", [-0.2, 0.28, 1.1]),
  );
  const riders = [];
  for (const [idx, sx, sz, yaw] of [
    [0, -0.3, -0.6, 0.7],
    [1, 1.55, 0.55, -2.1],
    [2, -1.55, -0.8, 1.2],
  ]) {
    const child = createChildNpc({ index: idx + 5, onMat: true, scale: 0.92 });
    child.position.set(sx, 0.22, sz);
    child.rotation.y = yaw;
    child.userData.playAnim = "sandbox-dig";
    child.userData.phase = idx * 1.3;
    group.add(child);
    riders.push(child);
  }
  const seatAnchor = new THREE.Group();
  seatAnchor.name = "sandbox-seat-anchor";
  seatAnchor.position.set(-0.2, 0.22, 1.85);
  seatAnchor.rotation.y = Math.PI;
  group.add(seatAnchor);
  return { group, animated: null, riders, seatAnchor, type: "sandbox" };
}

function createHeroRollerCoaster() {
  const group = new THREE.Group();
  group.name = "youth-roller-coaster";

  // Elevated undulating closed oval/figure-loop (44m x 26m, height 2.4m .. 7.8m)
  const pts = [];
  const count = 24;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const x = Math.cos(a) * 19.5 + Math.sin(a * 2) * 2.2;
    const z = Math.sin(a) * 11.8;
    const y =
      2.65 +
      2.55 * (1 - Math.cos(a)) +
      1.35 * Math.sin(a * 2 + 0.4) * Math.max(0, Math.sin(a * 0.5));
    pts.push(new THREE.Vector3(x, y, z));
  }
  const curve = new THREE.CatmullRomCurve3(pts, true, "catmullrom", 0.5);

  // Colored steel twin-rail spine + cross ties
  const centerGeo = new THREE.TubeGeometry(curve, 140, 0.22, 8, true);
  const spineMesh = new THREE.Mesh(centerGeo, mat("#e84b3c", 0.42, 0.45));
  spineMesh.castShadow = true;
  group.add(spineMesh);

  const railOffsets = [-0.45, 0.45];
  const sampleCount = 120;
  const up = new THREE.Vector3(0, 1, 0);
  const tieGeos = [];
  for (const offset of railOffsets) {
    const railPts = [];
    for (let i = 0; i < sampleCount; i++) {
      const t = i / sampleCount;
      const p = curve.getPointAt(t);
      const tan = curve.getTangentAt(t).normalize();
      const side = new THREE.Vector3().crossVectors(up, tan).normalize();
      railPts.push(p.clone().addScaledVector(side, offset).add(new THREE.Vector3(0, 0.24, 0)));
    }
    const rCurve = new THREE.CatmullRomCurve3(railPts, true);
    const rMesh = new THREE.Mesh(
      new THREE.TubeGeometry(rCurve, 120, 0.08, 6, true),
      mat("#f5c736", 0.35, 0.6),
    );
    rMesh.castShadow = true;
    group.add(rMesh);
  }

  const pillarCoords = [];
  for (let i = 0; i < 60; i++) {
    const t = i / 60;
    const p = curve.getPointAt(t);
    const tan = curve.getTangentAt(t).normalize();
    const tie = new THREE.BoxGeometry(1.15, 0.1, 0.14);
    const yaw = Math.atan2(tan.x, tan.z);
    tie.rotateY(yaw);
    tie.translate(p.x, p.y + 0.16, p.z);
    tieGeos.push(tie);

    if (i % 3 === 0) {
      const colH = p.y - 0.1;
      const col = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.18, colH, 8),
        mat(i % 6 === 0 ? "#2484c6" : "#f2a024", 0.48, 0.4),
      );
      col.position.set(p.x, colH / 2, p.z);
      col.castShadow = true;
      group.add(col);
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.36, 0.18, 10),
        mat("#cfd5d8", 0.8),
      );
      base.position.set(p.x, 0.09, p.z);
      group.add(base);
      pillarCoords.push([p.x, p.z]);
    }
  }
  const tieMesh = new THREE.Mesh(mergeGeometries(tieGeos), mat("#d8e0e6", 0.4, 0.55));
  group.add(tieMesh);
  tieGeos.forEach((g) => g.dispose());

  // Boarding Station Pavilion on front straight (a ~ 0 -> x ~ +19.5, z ~ 0)
  const station = new THREE.Group();
  station.position.set(19.5, 0, 0);
  station.add(
    box([3.6, 0.55, 8.6], "#d9d1c2", [0, 0.28, 0]),
    box([0.16, 3.2, 0.16], "#2484c6", [-1.5, 1.8, -3.6]),
    box([0.16, 3.2, 0.16], "#2484c6", [1.5, 1.8, -3.6]),
    box([0.16, 3.2, 0.16], "#2484c6", [-1.5, 1.8, 3.6]),
    box([0.16, 3.2, 0.16], "#2484c6", [1.5, 3.2 * 0.5 + 0.2, 3.6]),
    box([4.2, 0.28, 9.2], "#e8543e", [0, 3.55, 0]),
    box([4.4, 0.14, 9.4], "#fff0c2", [0, 3.74, 0]),
  );
  group.add(station);

  // 4-Car Animated Coaster Train
  const carColors = ["#ff4e38", "#f7be2e", "#27a5d8", "#48bd6e"];
  const cars = carColors.map((col, idx) => {
    const car = new THREE.Group();
    car.name = `coaster-car-${idx}`;
    car.add(
      box([1.1, 0.58, 1.75], col, [0, 0.45, 0]),
      box([0.96, 0.22, 1.2], "#fff4d9", [0, 0.82, -0.15]),
      box([0.92, 0.35, 0.35], "#273742", [0, 0.72, 0.55]),
    );
    if (idx === 0) {
      const nose = new THREE.Mesh(
        new THREE.ConeGeometry(0.55, 0.85, 8),
        mat("#ffd63b", 0.35, 0.35),
      );
      nose.rotation.x = Math.PI / 2;
      nose.position.set(0, 0.46, 1.2);
      car.add(nose);
    }
    group.add(car);
    return car;
  });

  const seatAnchor = new THREE.Group();
  seatAnchor.name = "coaster-seat-anchor";
  seatAnchor.position.set(0, 0.88, -0.15);
  cars[0].add(seatAnchor);

  return { group, curve, cars, seatAnchor, pillarCoords, type: "rollercoaster" };
}

function createHeroSlideTower() {
  const group = new THREE.Group();
  group.name = "youth-multi-slide";

  // Rubberized colorful safety turf pad (16m x 14m)
  group.add(
    box([16.4, 0.1, 14.4], "#509c5a", [0, 0.05, 0]),
    box([12.2, 0.12, 10.2], "#df8354", [0, 0.06, 0]),
  );

  // Main Tower Deck (x: -2.2, z: -1.5) & Secondary Deck (x: +2.6, z: -1.5)
  const posts = [
    [-4.0, -3.2],
    [-0.4, -3.2],
    [-4.0, 0.4],
    [-0.4, 0.4],
    [1.2, -3.0],
    [4.2, -3.0],
    [1.2, 0.2],
    [4.2, 0.2],
  ];
  for (const [px, pz] of posts) {
    const h = px < 0.5 ? 5.2 : 4.2;
    group.add(box([0.22, h, 0.22], "#1f7ab8", [px, h / 2, pz]));
  }
  // Elevated Platforms
  group.add(
    box([4.0, 0.26, 3.8], "#f5b82e", [-2.2, 2.75, -1.4]),
    box([3.4, 0.24, 3.4], "#42b36a", [2.7, 2.1, -1.4]),
    // Connecting arched bridge
    box([1.8, 0.2, 1.8], "#ef6a42", [0.4, 2.42, -1.4]),
  );
  // Bright Turret Roofs
  const roofL = new THREE.Mesh(
    new THREE.ConeGeometry(3.0, 1.9, 4),
    mat("#e84938", 0.55),
  );
  roofL.rotation.y = Math.PI / 4;
  roofL.position.set(-2.2, 6.0, -1.4);
  const roofR = new THREE.Mesh(
    new THREE.ConeGeometry(2.5, 1.6, 4),
    mat("#279bd6", 0.55),
  );
  roofR.rotation.y = Math.PI / 4;
  roofR.position.set(2.7, 4.95, -1.4);
  group.add(roofL, roofR);

  // Climbing Steps at back (-Z)
  for (let i = 0; i < 8; i++) {
    group.add(
      box([1.5, 0.14, 0.38], "#ffcf42", [-2.2, 0.35 + i * 0.33, -5.2 + i * 0.25]),
    );
  }
  group.add(
    beam([-3.05, 0.2, -5.3], [-3.05, 3.2, -3.3], 0.06, "#2c8ac4"),
    beam([-1.35, 0.2, -5.3], [-1.35, 3.2, -3.3], 0.06, "#2c8ac4"),
  );

  // Straight Double-Lane Wave Slide (+Z front from Main Tower)
  const waveSlide = box([2.1, 0.16, 5.4], "#f04e37", [-2.2, 1.48, 2.55]);
  waveSlide.rotation.x = 0.48;
  const sideL = box([0.14, 0.45, 5.4], "#ffd147", [-3.22, 1.66, 2.55]);
  sideL.rotation.x = 0.48;
  const sideR = box([0.14, 0.45, 5.4], "#ffd147", [-1.18, 1.66, 2.55]);
  sideR.rotation.x = 0.48;
  group.add(waveSlide, sideL, sideR);

  // Curved Spiral Tube Slide from Tower 2 (+X / +Z sweep)
  const spiralPts = [
    new THREE.Vector3(2.7, 2.1, 0.2),
    new THREE.Vector3(4.2, 1.75, 1.8),
    new THREE.Vector3(5.2, 1.25, 3.6),
    new THREE.Vector3(3.8, 0.72, 5.1),
    new THREE.Vector3(1.8, 0.38, 4.8),
  ];
  const spiralCurve = new THREE.CatmullRomCurve3(spiralPts);
  const spiralMesh = new THREE.Mesh(
    new THREE.TubeGeometry(spiralCurve, 32, 0.46, 12, false),
    mat("#279dd9", 0.32, 0.1),
  );
  spiralMesh.castShadow = true;
  group.add(spiralMesh);

  // Junior Slide on left flank
  const juniorSlide = box([1.25, 0.14, 3.8], "#f5b82e", [-5.4, 1.1, 0.8]);
  juniorSlide.rotation.z = 0.5;
  juniorSlide.rotation.y = Math.PI / 2;
  group.add(juniorSlide);

  const seatAnchor = new THREE.Group();
  seatAnchor.name = "multi-slide-seat-anchor";
  seatAnchor.position.set(-2.2, 2.86, 0.25);
  group.add(seatAnchor);

  return { group, animated: null, seatAnchor, slideStyle: "tower", type: "slide" };
}

function createSpringFishRider(color, accent, phase) {
  const group = new THREE.Group();
  group.name = "rocking-fish-rider";

  // Rubberized safety disc + base flange
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 1.2, 0.12, 18),
    mat("#3e8f66", 0.82),
  );
  disc.position.y = 0.06;
  const basePlate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.34, 0.1, 12),
    mat("#546269", 0.5, 0.6),
  );
  basePlate.position.y = 0.14;
  group.add(disc, basePlate);

  // Visible helical coil spring rings
  const springMat = mat("#c6cfd4", 0.32, 0.78);
  for (let i = 0; i < 4; i++) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.14, 0.032, 8, 16),
      springMat,
    );
    ring.rotation.x = Math.PI / 2 + 0.12;
    ring.position.y = 0.24 + i * 0.11;
    group.add(ring);
  }

  // Animated sculpted colorful fish body above spring
  const rider = new THREE.Group();
  rider.position.y = 0.66;
  rider.userData.phase = phase;

  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.48, 16, 12),
    mat(color, 0.38, 0.08),
  );
  body.scale.set(0.74, 0.86, 1.48);
  body.position.y = 0.38;
  body.castShadow = true;

  // Tail fin
  const tail = new THREE.Mesh(
    new THREE.ConeGeometry(0.32, 0.48, 4),
    mat(accent, 0.42),
  );
  tail.rotation.x = -Math.PI / 2;
  tail.scale.set(0.35, 1, 1.2);
  tail.position.set(0, 0.42, -0.78);

  // Dorsal fin
  const dorsal = new THREE.Mesh(
    new THREE.ConeGeometry(0.22, 0.36, 4),
    mat(accent, 0.42),
  );
  dorsal.position.set(0, 0.82, -0.05);
  dorsal.rotation.x = -0.35;

  // Eyes & saddle handlebars
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 8, 8),
      mat("#ffffff", 0.2),
    );
    eye.position.set(sx * 0.24, 0.54, 0.48);
    const pupil = new THREE.Mesh(
      new THREE.SphereGeometry(0.04, 6, 6),
      mat("#11171b", 0.2),
    );
    pupil.position.set(sx * 0.28, 0.54, 0.52);
    rider.add(eye, pupil);
  }
  rider.add(
    body,
    tail,
    dorsal,
    box([0.52, 0.12, 0.44], accent, [0, 0.72, 0.05]),
    box([0.56, 0.06, 0.06], "#dce3e6", [0, 0.92, 0.32]),
  );
  const seatAnchor = new THREE.Group();
  seatAnchor.name = "rocking-fish-seat-anchor";
  seatAnchor.position.set(0, 0.78, 0.05);
  rider.add(seatAnchor);
  group.add(rider);
  return { group, rider, seatAnchor };
}

function createHeroKiddieCarTrack() {
  const group = new THREE.Group();
  group.name = "youth-kiddie-car-track";

  // Oval loop: straight length 20m, radius 7.5m -> total ~20m x 36m
  const rx = 7.6;
  const rz = 15.2;
  const trackPts = [];
  const samples = 40;
  for (let i = 0; i < samples; i++) {
    const a = (i / samples) * Math.PI * 2;
    trackPts.push(new THREE.Vector3(Math.cos(a) * rx, 0, Math.sin(a) * rz));
  }
  const curve = new THREE.CatmullRomCurve3(trackPts, true);

  // Pave oval base deck + center manicured lawn island + road ribbon
  const outerDeck = new THREE.Mesh(
    new THREE.CylinderGeometry(10.8, 10.8, 0.1, 36),
    mat("#3e464d", 0.86),
  );
  outerDeck.scale.set(1.0, 1, 1.72);
  outerDeck.position.y = 0.05;
  outerDeck.receiveShadow = true;
  group.add(outerDeck);

  const centerLawn = new THREE.Mesh(
    new THREE.CylinderGeometry(4.8, 4.8, 0.14, 28),
    mat("#4f9948", 0.9),
  );
  centerLawn.scale.set(1.0, 1, 2.35);
  centerLawn.position.y = 0.07;
  group.add(centerLawn);

  // Red & white safety curb blocks + dashed lane stripes along curve
  const curbGeosRed = [];
  const curbGeosWhite = [];
  const dashGeos = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 48; i++) {
    const t = i / 48;
    const p = curve.getPointAt(t);
    const tan = curve.getTangentAt(t).normalize();
    const side = new THREE.Vector3().crossVectors(up, tan).normalize();
    const yaw = Math.atan2(tan.x, tan.z);

    const dash = new THREE.BoxGeometry(0.16, 0.04, 1.2);
    dash.rotateY(yaw);
    dash.translate(p.x, 0.11, p.z);
    dashGeos.push(dash);

    for (const s of [-2.4, 2.4]) {
      const c = new THREE.BoxGeometry(0.32, 0.22, 1.45);
      c.rotateY(yaw);
      c.translate(p.x + side.x * s, 0.16, p.z + side.z * s);
      (i % 2 === 0 ? curbGeosRed : curbGeosWhite).push(c);
    }
  }
  group.add(
    new THREE.Mesh(mergeGeometries(dashGeos), mat("#f5d14b", 0.65)),
    new THREE.Mesh(mergeGeometries(curbGeosRed), mat("#df4b3e", 0.7)),
    new THREE.Mesh(mergeGeometries(curbGeosWhite), mat("#f2f4f5", 0.7)),
  );
  dashGeos.forEach((g) => g.dispose());
  curbGeosRed.forEach((g) => g.dispose());
  curbGeosWhite.forEach((g) => g.dispose());

  // Start / Finish Gantry Gate across West straight (-rx, 0)
  const gantry = new THREE.Group();
  gantry.position.set(-rx, 0, 0);
  gantry.add(
    box([0.24, 3.1, 0.24], "#f4f6f7", [-2.2, 1.55, 0]),
    box([0.24, 3.1, 0.24], "#f4f6f7", [2.2, 1.55, 0]),
    box([4.8, 0.68, 0.3], "#e84938", [0, 3.0, 0]),
    box([4.9, 0.14, 0.36], "#ffd33f", [0, 3.38, 0]),
  );
  group.add(gantry);

  // 4 Animated Kiddie Cars
  const specs = [
    { color: "#f04637", offset: 0.0, speed: 0.055, lane: -0.7 },
    { color: "#2c98df", offset: 0.25, speed: 0.062, lane: 0.7 },
    { color: "#f6be2e", offset: 0.5, speed: 0.052, lane: -0.7 },
    { color: "#4ac173", offset: 0.75, speed: 0.06, lane: 0.7 },
  ];
  const cars = specs.map((spec, idx) => {
    const car = new THREE.Group();
    car.name = `kiddie-car-${idx}`;
    car.userData = { ...spec };
    car.add(
      box([1.15, 0.42, 1.95], spec.color, [0, 0.34, 0]),
      box([0.92, 0.24, 0.72], "#dcebf7", [0, 0.64, 0.12]),
      box([0.95, 0.28, 0.5], "#27333d", [0, 0.56, -0.45]),
      // Headlights
      box([0.18, 0.14, 0.08], "#fff4ab", [-0.36, 0.38, 0.98]),
      box([0.18, 0.14, 0.08], "#fff4ab", [0.36, 0.38, 0.98]),
    );
    const wheelGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.16, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelMat = mat("#23272b", 0.75);
    for (const [wx, wz] of [
      [-0.58, 0.62],
      [0.58, 0.62],
      [-0.58, -0.62],
      [0.58, -0.62],
    ]) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(wx, 0.22, wz);
      car.add(w);
    }
    group.add(car);
    return car;
  });

  const seatAnchor = new THREE.Group();
  seatAnchor.name = "kiddie-car-seat-anchor";
  seatAnchor.position.set(0, 0.42, -0.05);
  cars[0].add(seatAnchor);

  return { group, curve, cars, seatAnchor, type: "kiddie-cars" };
}

function createCarouselFriezeTexture() {
  return createCanvasTex(512, 128, (ctx, w, h) => {
    ctx.fillStyle = "#fff9ec";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#d99b26";
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    // Painted storybook sky & park arch panel
    ctx.fillStyle = "#3f9bd4";
    ctx.beginPath?.();
    ctx.ellipse?.(w * 0.5, h * 0.52, w * 0.36, h * 0.34, 0, 0, Math.PI * 2);
    ctx.fill?.();
    ctx.fillStyle = "#52a85a";
    ctx.fillRect(w * 0.16, h * 0.56, w * 0.68, h * 0.24);
    ctx.fillStyle = "#ffd95e";
    ctx.beginPath?.();
    ctx.arc?.(w * 0.68, h * 0.36, 16, 0, Math.PI * 2);
    ctx.fill?.();
    ctx.strokeStyle = "#e0a52c";
    ctx.lineWidth = 6;
    ctx.strokeRect(w * 0.14, h * 0.16, w * 0.72, h * 0.68);
  });
}

function createCarouselHorse(coatColor, saddleColor, maneColor) {
  const horse = new THREE.Group();
  const coatMat = mat(coatColor, 0.35, 0.08);
  const saddleMat = mat(saddleColor, 0.45, 0.1);
  const maneMat = mat(maneColor, 0.55);
  const hoofMat = mat("#2b2623", 0.65);

  // Barrel torso
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.72, 4, 10), coatMat);
  body.rotation.x = Math.PI / 2;
  body.position.set(0, 0, 0);
  body.castShadow = true;

  // Saddle & blanket
  const blanket = box([0.52, 0.22, 0.48], saddleColor, [0, 0.16, -0.02]);
  const saddle = box([0.42, 0.1, 0.36], "#f7cb45", [0, 0.27, -0.02]);

  // Arched neck & sculpted head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.17, 0.55, 8), coatMat);
  neck.position.set(0, 0.34, 0.44);
  neck.rotation.x = 0.52;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.2, 0.42), coatMat);
  head.position.set(0, 0.56, 0.64);
  head.rotation.x = 0.36;
  const mane = box([0.08, 0.46, 0.12], maneColor, [0, 0.42, 0.36]);
  mane.rotation.x = 0.48;
  for (const sx of [-0.06, 0.06]) {
    horse.add(box([0.05, 0.11, 0.05], coatColor, [sx, 0.68, 0.56]));
  }

  // Flowing tail
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.52, 7), maneMat);
  tail.position.set(0, 0.06, -0.62);
  tail.rotation.x = 0.68;

  // 4 Galloping legs
  for (const sx of [-0.14, 0.14]) {
    const fLeg = box([0.09, 0.44, 0.09], coatColor, [sx, -0.22, 0.38]);
    fLeg.rotation.x = -0.65;
    const rLeg = box([0.09, 0.48, 0.09], coatColor, [sx, -0.28, -0.36]);
    rLeg.rotation.x = 0.52;
    const fHoof = box([0.095, 0.08, 0.11], "#2b2623", [sx, -0.36, 0.52]);
    const rHoof = box([0.095, 0.08, 0.11], "#2b2623", [sx, -0.46, -0.47]);
    horse.add(fLeg, rLeg, fHoof, rHoof);
  }
  horse.add(body, blanket, saddle, neck, head, mane, tail, box([0.06, 0.06, 0.06], "#2b2623", [0, 0.52, 0.85]));
  horse.userData.saddleMat = saddleMat;
  horse.userData.hoofMat = hoofMat;
  return horse;
}

// Upgraded Royal Horse Carousel matching image_3546d95a.png
function createHeroCarousel() {
  const group = new THREE.Group();
  group.name = "youth-carnival-carousel";

  // Raised circular platform + stepped skirt
  const baseStep = new THREE.Mesh(
    new THREE.CylinderGeometry(5.8, 5.95, 0.14, 36),
    mat("#d64b3a", 0.62),
  );
  baseStep.position.y = 0.07;
  const deck = new THREE.Mesh(
    new THREE.CylinderGeometry(5.45, 5.55, 0.18, 36),
    mat("#e5d7b5", 0.58),
  );
  deck.position.y = 0.22;
  deck.receiveShadow = true;
  group.add(baseStep, deck);

  // Yellow perimeter safety fence around carousel (leaving +Z entrance gap + hinged gate leaves)
  const fenceGroup = new THREE.Group();
  const fenceMat = mat("#f3c126", 0.42, 0.18);
  const fenceR = 5.95;
  const gapCenter = Math.PI * 0.5; // +Z side facing park walk
  const gapHalf = 0.36;
  const picketGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.92, 6);
  const picketParts = [];
  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * Math.PI * 2;
    const diff = Math.atan2(Math.sin(a - gapCenter), Math.cos(a - gapCenter));
    if (Math.abs(diff) < gapHalf) continue;
    const px = Math.cos(a) * fenceR;
    const pz = Math.sin(a) * fenceR;
    const pGeo = picketGeo.clone();
    pGeo.translate(px, 0.56, pz);
    picketParts.push(pGeo);
    if (i % 6 === 0) {
      const post = box([0.09, 1.12, 0.09], "#e8b31e", [px, 0.56, pz]);
      fenceGroup.add(post);
    }
  }
  picketGeo.dispose();
  if (picketParts.length) {
    fenceGroup.add(new THREE.Mesh(mergeGeometries(picketParts), fenceMat));
    picketParts.forEach((g) => g.dispose());
  }
  // Top & bottom curved yellow fence rails (skipping entrance gap)
  const arcLen = Math.PI * 2 - gapHalf * 2;
  for (const ry of [0.22, 0.96]) {
    const rail = new THREE.Mesh(
      new THREE.TorusGeometry(fenceR, 0.04, 6, 48, arcLen),
      fenceMat,
    );
    rail.rotation.x = Math.PI / 2;
    rail.rotation.z = -(gapCenter + gapHalf);
    rail.position.y = ry;
    fenceGroup.add(rail);
  }
  // Open hinged entrance gate wings
  for (const sx of [-1, 1]) {
    const ga = gapCenter + sx * gapHalf;
    const gateWing = new THREE.Group();
    gateWing.position.set(Math.cos(ga) * fenceR, 0, Math.sin(ga) * fenceR);
    gateWing.rotation.y = -ga + sx * 0.65;
    gateWing.add(
      box([0.1, 1.15, 0.1], "#e8b31e", [0, 0.58, 0]),
      box([1.15, 0.07, 0.06], "#f3c126", [0, 0.95, sx * 0.55]),
      box([1.15, 0.07, 0.06], "#f3c126", [0, 0.24, sx * 0.55]),
    );
    for (let k = 1; k <= 4; k++) {
      gateWing.add(box([0.04, 0.82, 0.04], "#f3c126", [0, 0.58, sx * k * 0.22]));
    }
    fenceGroup.add(gateWing);
  }
  group.add(fenceGroup);

  // Rotating Royal Carousel Assembly
  const rotor = new THREE.Group();
  const friezeTex = createCarouselFriezeTexture();
  const panelMat = new THREE.MeshStandardMaterial({
    color: friezeTex ? "#ffffff" : "#4ca4d8",
    map: friezeTex,
    roughness: 0.45,
  });

  // Central decorated octagonal column
  const centerCore = new THREE.Mesh(
    new THREE.CylinderGeometry(1.38, 1.48, 4.1, 8),
    mat("#fff7e2", 0.48),
  );
  centerCore.position.y = 2.35;
  rotor.add(centerCore);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI * 2) / 8;
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 2.2), panelMat);
    panel.position.set(Math.sin(a) * 1.4, 2.4, Math.cos(a) * 1.4);
    panel.rotation.y = a;
    rotor.add(panel);
  }
  for (const gy of [0.55, 3.85, 4.35]) {
    const trim = new THREE.Mesh(
      new THREE.TorusGeometry(gy > 4 ? 5.55 : 1.5, 0.09, 8, 24),
      mat("#e6b12e", 0.32, 0.65),
    );
    trim.rotation.x = Math.PI / 2;
    trim.position.y = gy;
    rotor.add(trim);
  }

  // Ornate scalloped canopy frieze + pink underside drapes + painted medallions
  const outerFrieze = new THREE.Mesh(
    new THREE.CylinderGeometry(5.58, 5.58, 0.92, 16, 1, true),
    mat("#fbf6ea", 0.45),
  );
  outerFrieze.position.y = 4.65;
  rotor.add(outerFrieze);

  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI * 2) / 12;
    const ax = Math.sin(a) * 5.6;
    const az = Math.cos(a) * 5.6;
    const medallion = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 0.68), panelMat);
    medallion.position.set(ax, 4.68, az);
    medallion.rotation.y = a;
    rotor.add(medallion);

    // Gold crown crest & finial bulb above each panel
    const crest = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 0.5, 4),
      mat("#eab228", 0.3, 0.7),
    );
    crest.position.set(Math.sin(a) * 5.62, 5.25, Math.cos(a) * 5.62);
    rotor.add(crest);

    // Pink scalloped fabric valance drapes under canopy eaves
    const drape = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 0.95, 0.46, 10, 1, false, 0, Math.PI),
      mat("#ee9ab0", 0.68),
    );
    drape.position.set(Math.sin(a) * 5.45, 3.98, Math.cos(a) * 5.45);
    drape.rotation.y = a;
    drape.scale.set(1.1, 0.45, 0.25);
    rotor.add(drape);
  }

  // White & gold conical canopy roof + Royal Crown Cupola Spire
  const canopy = new THREE.Mesh(
    new THREE.ConeGeometry(5.72, 1.75, 16),
    mat("#fdf8ec", 0.42),
  );
  canopy.position.y = 5.95;
  canopy.castShadow = true;
  const roofBand = new THREE.Mesh(
    new THREE.ConeGeometry(4.4, 1.3, 16),
    mat("#e25546", 0.45),
  );
  roofBand.position.y = 6.18;
  const crownBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.75, 0.92, 0.55, 12),
    mat("#2794b8", 0.36, 0.3),
  );
  crownBase.position.y = 6.82;
  const crownDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.82, 12, 10),
    mat("#d93c34", 0.38, 0.25),
  );
  crownDome.scale.set(1, 1.15, 1);
  crownDome.position.y = 7.42;
  const goldFinial = new THREE.Mesh(
    new THREE.ConeGeometry(0.24, 1.15, 10),
    mat("#f2c134", 0.25, 0.78),
  );
  goldFinial.position.y = 8.45;
  rotor.add(canopy, roofBand, crownBase, crownDome, goldFinial);

  // 8 Brass Poles + Sculpted Galloping Horses + Animated Child Riders
  const horseConfigs = [
    { coat: "#ffffff", saddle: "#e85144", mane: "#f3c133", r: 4.3 },
    { coat: "#f5ebd8", saddle: "#2a9ad6", mane: "#d97b38", r: 3.15 },
    { coat: "#d78f56", saddle: "#ef6292", mane: "#3a251a", r: 4.3 },
    { coat: "#eef3f6", saddle: "#46b872", mane: "#f6c43e", r: 3.15 },
    { coat: "#ffffff", saddle: "#8e62d8", mane: "#ee6b8d", r: 4.3 },
    { coat: "#e6b86a", saddle: "#e0483a", mane: "#ffffff", r: 3.15 },
    { coat: "#f7f3eb", saddle: "#23a8b8", mane: "#e05a3a", r: 4.3 },
    { coat: "#c97448", saddle: "#f5bd2e", mane: "#2a1d17", r: 3.15 },
  ];
  const horses = [];
  const riders = [];
  const brassMat = mat("#e3b233", 0.24, 0.82);

  for (let i = 0; i < horseConfigs.length; i++) {
    const cfg = horseConfigs[i];
    const a = (i * Math.PI * 2) / horseConfigs.length;
    const rx = Math.cos(a) * cfg.r;
    const rz = Math.sin(a) * cfg.r;

    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 4.15, 8),
      brassMat,
    );
    pole.position.set(rx, 2.38, rz);
    rotor.add(pole);

    const horse = createCarouselHorse(cfg.coat, cfg.saddle, cfg.mane);
    const baseY = 1.32 + (i % 2) * 0.16;
    horse.position.set(rx, baseY, rz);
    horse.rotation.y = -a;
    horse.userData.baseY = baseY;
    horse.userData.phase = i * 0.85;

    // 5 children riding on alternating horses
    if (i % 2 === 0 || i === 1) {
      const child = createChildNpc({
        index: i,
        seated: true,
        seatTopY: 0.32,
        armRaise: -1.1,
      });
      child.position.set(0, 0, 0.04);
      child.userData.playAnim = "ride-sway";
      child.userData.phase = i * 0.9;
      horse.add(child);
      riders.push(child);
    }

    if (i === 3) {
      const seatAnchor = new THREE.Group();
      seatAnchor.name = "carousel-horse-seat-anchor";
      seatAnchor.position.set(0, 0.34, 0.02);
      horse.add(seatAnchor);
      rotor.userData.playerSeatAnchor = seatAnchor;
    }

    rotor.add(horse);
    horses.push(horse);
  }
  group.add(rotor);
  return {
    group,
    animated: rotor,
    horses,
    riders,
    seatAnchor: rotor.userData.playerSeatAnchor,
    type: "carousel",
  };
}

// Animal Merry-Go-Round ("Đu quay mâm xoay con thú") matching image_c493cd3f.png
function createAnimalMerryGoRound() {
  const group = new THREE.Group();
  group.name = "youth-animal-merry-go-round";

  const redMat = mat("#df3428", 0.36, 0.32);
  const darkMat = mat("#23282e", 0.65);

  // Ground anchor flange
  const hubBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.28, 0.18, 12),
    mat("#5b656b", 0.5, 0.5),
  );
  hubBase.position.y = 0.09;
  group.add(hubBase);

  const rotor = new THREE.Group();

  // Outer red circular runner ring on grass
  const outerRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.1, 0.048, 8, 32),
    redMat,
  );
  outerRing.rotation.x = Math.PI / 2;
  outerRing.position.y = 0.14;
  rotor.add(outerRing);

  // Central red spindle + domed wire-tube basket crown
  const centerPole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.08, 1.32, 10),
    redMat,
  );
  centerPole.position.y = 0.68;
  rotor.add(centerPole);

  for (const [ry, rr] of [
    [0.58, 0.44],
    [0.92, 0.72],
  ]) {
    const basketRing = new THREE.Mesh(
      new THREE.TorusGeometry(rr, 0.032, 6, 24),
      redMat,
    );
    basketRing.rotation.x = Math.PI / 2;
    basketRing.position.y = ry;
    rotor.add(basketRing);
  }
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6;
    const ribPts = [
      new THREE.Vector3(Math.cos(a) * 0.44, 0.58, Math.sin(a) * 0.44),
      new THREE.Vector3(Math.cos(a) * 0.72, 0.92, Math.sin(a) * 0.72),
      new THREE.Vector3(Math.cos(a) * 0.32, 1.24, Math.sin(a) * 0.32),
      new THREE.Vector3(0, 1.34, 0),
    ];
    const ribCurve = new THREE.CatmullRomCurve3(ribPts);
    rotor.add(
      new THREE.Mesh(new THREE.TubeGeometry(ribCurve, 12, 0.024, 6, false), redMat),
    );
  }

  // 6 Radial arms + Molded animal seats + Child riders
  const animals = [
    { kind: "duck", body: "#f7f9fa", accent: "#f6c428" },
    { kind: "dolphin", body: "#f8cc28", accent: "#e44634" },
    { kind: "seahorse", body: "#f6f8fa", accent: "#f2c12c" },
    { kind: "deer", body: "#f6c92c", accent: "#e8563a" },
    { kind: "puppy", body: "#f7f9fa", accent: "#42a866" },
    { kind: "dolphin", body: "#f8cc28", accent: "#39a87a" },
  ];
  const riders = [];

  for (let i = 0; i < animals.length; i++) {
    const a = (i * Math.PI * 2) / animals.length;
    const rOuter = 2.1;
    const rSeat = 1.92;
    const ox = Math.cos(a) * rOuter;
    const oz = Math.sin(a) * rOuter;
    const sx = Math.cos(a) * rSeat;
    const sz = Math.sin(a) * rSeat;

    // Lower radial strut to ring + upper seat carrier arm
    rotor.add(
      beam([0, 0.16, 0], [ox, 0.14, oz], 0.036, "#df3428"),
      beam([0, 0.42, 0], [ox, 0.42, oz], 0.04, "#df3428"),
      beam([ox, 0.14, oz], [ox, 0.44, oz], 0.034, "#df3428"),
    );

    const seat = new THREE.Group();
    seat.position.set(sx, 0.46, sz);
    seat.rotation.y = -a;

    const spec = animals[i];
    const bodyMat = mat(spec.body, 0.28, 0.06);
    const accMat = mat(spec.accent, 0.34, 0.06);

    // Molded animal body & saddle
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.56, 4, 10), bodyMat);
    torso.rotation.x = Math.PI / 2;
    torso.position.set(0, 0.18, 0);
    torso.castShadow = true;
    const saddle = box([0.42, 0.1, 0.44], spec.accent, [0, 0.34, -0.04]);

    // Head & neck sculpted per animal type
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.4, 8), bodyMat);
    neck.position.set(0, 0.4, 0.34);
    neck.rotation.x = 0.24;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), bodyMat);
    head.position.set(0, 0.58, 0.4);
    seat.add(torso, saddle, neck, head);

    if (spec.kind === "duck") {
      seat.add(
        box([0.16, 0.08, 0.2], "#f49c24", [0, 0.55, 0.58]),
        box([0.3, 0.18, 0.32], spec.accent, [0, 0.22, -0.08]),
      );
    } else if (spec.kind === "dolphin") {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 4), accMat);
      fin.position.set(0, 0.52, 0.18);
      fin.rotation.x = -0.45;
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.36, 4), accMat);
      tail.position.set(0, 0.32, -0.48);
      tail.rotation.x = -0.6;
      seat.add(fin, tail, box([0.14, 0.08, 0.18], spec.body, [0, 0.5, 0.58]));
    } else if (spec.kind === "seahorse") {
      const crest = box([0.07, 0.32, 0.14], "#44b57c", [0, 0.58, 0.2]);
      const curl = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.07, 6, 12, Math.PI * 1.4), bodyMat);
      curl.rotation.y = Math.PI / 2;
      curl.position.set(0, 0.16, -0.44);
      seat.add(crest, curl, box([0.1, 0.08, 0.22], "#f2c12c", [0, 0.56, 0.58]));
    } else if (spec.kind === "deer") {
      for (const ex of [-0.08, 0.08]) {
        seat.add(box([0.05, 0.16, 0.06], spec.body, [ex, 0.78, 0.36]));
      }
    } else {
      for (const ex of [-0.15, 0.15]) {
        seat.add(box([0.07, 0.2, 0.12], spec.accent, [ex, 0.54, 0.36]));
      }
    }

    // Friendly black eyes + black T-handlebar
    for (const ex of [-0.11, 0.11]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), darkMat);
      eye.position.set(ex, 0.62, 0.54);
      seat.add(eye);
    }
    seat.add(
      box([0.05, 0.05, 0.16], "#23282e", [0, 0.62, 0.32]),
      box([0.46, 0.045, 0.045], "#23282e", [0, 0.63, 0.26]),
    );

    // Put children on 4 of the 6 animals
    if (i === 0 || i === 1 || i === 3 || i === 4) {
      const child = createChildNpc({
        index: i + 2,
        seated: true,
        seatTopY: 0.39,
        armRaise: -0.95,
      });
      child.position.set(0, 0, -0.06);
      child.userData.playAnim = "ride-sway";
      child.userData.phase = i * 1.1;
      seat.add(child);
      riders.push(child);
    }

    if (i === 2) {
      const seatAnchor = new THREE.Group();
      seatAnchor.name = "animal-round-seat-anchor";
      seatAnchor.position.set(0, 0.39, -0.06);
      seat.add(seatAnchor);
      rotor.userData.playerSeatAnchor = seatAnchor;
    }

    rotor.add(seat);
  }

  group.add(rotor);
  return {
    group,
    animated: rotor,
    riders,
    seatAnchor: rotor.userData.playerSeatAnchor,
    type: "merry-go-round",
  };
}

// Globe / Cage Merry-Go-Round ("Đu quay quả cầu") matching image_90da3f0d.png
function createGlobeCageCarousel() {
  const group = new THREE.Group();
  group.name = "youth-globe-carousel";

  const redMat = mat("#db3526", 0.38, 0.28);
  const blueMat = mat("#196bc2", 0.35, 0.35);

  // Static 3-legged Y-cross ground anchor base
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const lx = Math.cos(a) * 1.95;
    const lz = Math.sin(a) * 1.95;
    group.add(beam([0, 0.07, 0], [lx, 0.07, lz], 0.055, "#db3526"));
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.04, 10), redMat);
    pad.position.set(lx, 0.02, lz);
    group.add(pad);
  }
  const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.24, 12), mat("#4d565e", 0.45, 0.6));
  spindle.position.y = 0.14;
  group.add(spindle);

  // Rotating red floor turntable + blue spherical dome cage
  const rotor = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.48, 0.08, 28), redMat);
  floor.position.y = 0.28;
  floor.receiveShadow = true;
  const floorRim = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.042, 8, 28), blueMat);
  floorRim.rotation.x = Math.PI / 2;
  floorRim.position.y = 0.28;
  rotor.add(floor, floorRim);

  // 6 Blue Spherical Meridian Ribs curving from deck to upper crown
  const sphereCenterY = 1.56;
  const sphereR = 1.74;
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6;
    const ribPts = [];
    for (let s = 0; s <= 14; s++) {
      const phi = -0.78 + (s / 14) * (Math.PI * 0.5 + 0.78 - 0.32);
      const r = Math.cos(phi) * sphereR;
      const y = sphereCenterY + Math.sin(phi) * sphereR;
      ribPts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
    }
    const curve = new THREE.CatmullRomCurve3(ribPts);
    const ribMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.036, 7, false), blueMat);
    ribMesh.castShadow = true;
    rotor.add(ribMesh);
  }

  // Top blue crown ring & dome cross-bars
  const crownY = sphereCenterY + Math.sin(Math.PI * 0.5 - 0.32) * sphereR;
  const crownR = Math.cos(Math.PI * 0.5 - 0.32) * sphereR;
  const crownRing = new THREE.Mesh(new THREE.TorusGeometry(crownR, 0.036, 8, 28), blueMat);
  crownRing.rotation.x = Math.PI / 2;
  crownRing.position.y = crownY;
  rotor.add(crownRing);

  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const p1 = new THREE.Vector3(Math.cos(a) * crownR, crownY, Math.sin(a) * crownR);
    const p2 = new THREE.Vector3(0, sphereCenterY + sphereR + 0.04, 0);
    const p3 = new THREE.Vector3(-Math.cos(a) * crownR, crownY, -Math.sin(a) * crownR);
    const arch = new THREE.CatmullRomCurve3([p1, p2, p3]);
    rotor.add(new THREE.Mesh(new THREE.TubeGeometry(arch, 12, 0.03, 6, false), blueMat));
  }

  // 2 Opposite curved side guardrail & slatted benches (leaving 2 open entryways at a=0 & a=PI)
  const riders = [];
  for (const sideIdx of [0, 1]) {
    const startA = sideIdx === 0 ? 0.36 : Math.PI + 0.36;
    const arcSpan = Math.PI - 0.72;
    const waist = new THREE.Mesh(
      new THREE.TorusGeometry(1.72, 0.034, 6, 20, arcSpan),
      blueMat,
    );
    waist.rotation.x = Math.PI / 2;
    waist.rotation.z = -startA;
    waist.position.y = 1.38;
    rotor.add(waist);

    // Slatted seat & backrest arcs
    for (const [ry, rr] of [
      [0.68, 1.24],
      [0.68, 1.38],
      [0.68, 1.52],
      [0.92, 1.58],
      [1.14, 1.64],
    ]) {
      const slat = new THREE.Mesh(
        new THREE.TorusGeometry(rr, 0.022, 5, 18, arcSpan * 0.9),
        blueMat,
      );
      slat.rotation.x = Math.PI / 2;
      slat.rotation.z = -(startA + arcSpan * 0.05);
      slat.position.y = ry;
      rotor.add(slat);
    }

    // Place 2 kids on side 0 and 1 kid on side 1 facing inward toward red wheel
    const seatAngles =
      sideIdx === 0
        ? [startA + arcSpan * 0.3, startA + arcSpan * 0.72]
        : [startA + arcSpan * 0.5];
    seatAngles.forEach((sa, k) => {
      const child = createChildNpc({
        index: sideIdx * 3 + k + 1,
        seated: true,
        seatTopY: 0.71,
        armRaise: -1.05,
      });
      child.position.set(Math.cos(sa) * 1.28, 0, Math.sin(sa) * 1.28);
      child.rotation.y = Math.atan2(-Math.cos(sa), -Math.sin(sa));
      child.userData.playAnim = "ride-sway";
      child.userData.phase = sa;
      rotor.add(child);
      riders.push(child);
    });
  }

  // Central red turning post + horizontal red steering wheel
  const centerStem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.92, 10), redMat);
  centerStem.position.y = 0.74;
  const wheelRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.036, 8, 24), redMat);
  wheelRing.rotation.x = Math.PI / 2;
  wheelRing.position.y = 1.18;
  const wheelBar = box([0.82, 0.045, 0.05], "#db3526", [0, 1.18, 0]);
  rotor.add(centerStem, wheelRing, wheelBar);

  const seatAnchor = new THREE.Group();
  seatAnchor.name = "globe-seat-anchor";
  const openSa = Math.PI + 0.36 + (Math.PI - 0.72) * 0.22;
  seatAnchor.position.set(Math.cos(openSa) * 1.28, 0.71, Math.sin(openSa) * 1.28);
  seatAnchor.rotation.y = Math.atan2(-Math.cos(openSa), -Math.sin(openSa));
  rotor.add(seatAnchor);

  group.add(rotor);
  return { group, animated: rotor, riders, seatAnchor, type: "globe-carousel" };
}

// Mini Sun Ferris Wheel ("Đu quay đứng Mặt Trời") for park diversity
function createMiniFerrisWheel() {
  const group = new THREE.Group();
  group.name = "youth-mini-ferris-wheel";

  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 3.3, 0.12, 24),
    mat("#4f9e69", 0.86),
  );
  pad.position.y = 0.06;
  group.add(pad);

  const hubY = 3.25;
  const wheelR = 2.45;
  // Twin A-frame steel supports
  for (const sz of [-0.72, 0.72]) {
    group.add(
      beam([-1.85, 0.12, sz], [0, hubY, sz], 0.09, "#2484c6"),
      beam([1.85, 0.12, sz], [0, hubY, sz], 0.09, "#2484c6"),
    );
  }
  const axle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 1.65, 10),
    mat("#e2a829", 0.35, 0.6),
  );
  axle.rotation.x = Math.PI / 2;
  axle.position.y = hubY;
  group.add(axle);

  const wheel = new THREE.Group();
  wheel.position.y = hubY;

  for (const sz of [-0.46, 0.46]) {
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(wheelR, 0.065, 8, 32),
      mat("#f2b62c", 0.36, 0.45),
    );
    rim.position.z = sz;
    wheel.add(rim);
  }
  // Cheerful sun hub disc
  const sunHub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.55, 1.0, 16),
    mat("#f6c536", 0.35),
  );
  sunHub.rotation.x = Math.PI / 2;
  wheel.add(sunHub);

  const gondolas = [];
  const riders = [];
  const cabinColors = ["#ef5340", "#30a2de", "#f5be2e", "#46b874", "#9164d8", "#f28135"];
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6;
    const gx = Math.cos(a) * wheelR;
    const gy = Math.sin(a) * wheelR;
    for (const sz of [-0.46, 0.46]) {
      wheel.add(beam([0, 0, sz], [gx, gy, sz], 0.036, "#dce3e8"));
    }
    const gondola = new THREE.Group();
    gondola.position.set(gx, gy, 0);
    gondola.add(
      beam([0, 0, -0.44], [0, 0, 0.44], 0.035, "#3a4954"),
      beam([0, 0, -0.35], [0, -0.42, -0.35], 0.025, "#dce3e8"),
      beam([0, 0, 0.35], [0, -0.42, 0.35], 0.025, "#dce3e8"),
      box([0.82, 0.44, 0.78], cabinColors[i], [0, -0.62, 0]),
      box([0.88, 0.08, 0.84], "#fff6db", [0, -0.02, 0]),
    );
    if (i < 4) {
      const child = createChildNpc({
        index: i,
        seated: true,
        seatTopY: -0.48,
        armRaise: -1.45,
      });
      child.rotation.y = Math.PI / 2;
      child.userData.playAnim = "wave";
      child.userData.phase = i * 1.1;
      gondola.add(child);
      riders.push(child);
    }
    if (i === 4) {
      const seatAnchor = new THREE.Group();
      seatAnchor.name = "ferris-seat-anchor";
      seatAnchor.position.set(0, -0.48, 0);
      seatAnchor.rotation.y = Math.PI / 2;
      gondola.add(seatAnchor);
      wheel.userData.playerSeatAnchor = seatAnchor;
    }
    wheel.add(gondola);
    gondolas.push(gondola);
  }
  group.add(wheel);
  return {
    group,
    animated: wheel,
    gondolas,
    riders,
    seatAnchor: wheel.userData.playerSeatAnchor,
    type: "ferris-wheel",
  };
}

// Rainbow Geodesic Climbing Dome ("Vòm leo trèo cầu vồng")
function createClimbingDome() {
  const group = new THREE.Group();
  group.name = "youth-climbing-dome";

  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(2.75, 2.85, 0.1, 24),
    mat("#e88e58", 0.85),
  );
  pad.position.y = 0.05;
  group.add(pad);

  const domeColors = ["#ef4e3d", "#f59d2a", "#f4d034", "#44b36a", "#2c95d6", "#8d5ed4"];
  const domeGeo = new THREE.IcosahedronGeometry(2.25, 1);
  const posAttr = domeGeo.attributes.position;
  const edgeSet = new Set();
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();

  const addStrut = (a, b, idx) => {
    if (a.y < -0.15 && b.y < -0.15) return;
    const ay = Math.max(0.12, a.y + 0.12);
    const by = Math.max(0.12, b.y + 0.12);
    const key = [
      `${a.x.toFixed(2)},${ay.toFixed(2)},${a.z.toFixed(2)}`,
      `${b.x.toFixed(2)},${by.toFixed(2)},${b.z.toFixed(2)}`,
    ]
      .sort()
      .join("|");
    if (edgeSet.has(key)) return;
    edgeSet.add(key);
    group.add(beam([a.x, ay, a.z], [b.x, by, b.z], 0.036, domeColors[idx % domeColors.length]));
  };

  for (let i = 0; i < posAttr.count; i += 3) {
    vA.fromBufferAttribute(posAttr, i);
    vB.fromBufferAttribute(posAttr, i + 1);
    const vC = new THREE.Vector3().fromBufferAttribute(posAttr, i + 2);
    addStrut(vA, vB, i);
    addStrut(vB, vC, i + 1);
    addStrut(vC, vA, i + 2);
  }
  domeGeo.dispose();

  const riders = [];
  // Child perched near top of climbing dome + child climbing side + child cheering
  const climber1 = createChildNpc({ index: 2, seated: true, seatTopY: 0.0, armRaise: -1.6 });
  climber1.position.set(0.35, 1.98, 0.25);
  climber1.userData.playAnim = "wave";
  climber1.userData.phase = 0.4;
  group.add(climber1);
  riders.push(climber1);

  const climber2 = createChildNpc({ index: 5, armRaise: -2.1 });
  climber2.position.set(-1.35, 0.62, 1.05);
  climber2.rotation.y = 0.8;
  climber2.userData.playAnim = "wave";
  climber2.userData.phase = 1.9;
  group.add(climber2);
  riders.push(climber2);

  const seatAnchor = new THREE.Group();
  seatAnchor.name = "dome-seat-anchor";
  seatAnchor.position.set(-0.45, 1.98, -0.25);
  seatAnchor.rotation.y = Math.PI * 0.75;
  group.add(seatAnchor);

  return { group, animated: null, riders, seatAnchor, type: "climbing-dome" };
}

// Bouncing Park Trampoline ("Bạt nhún lò xo")
function createTrampoline(color = "#2d9cdb", childIndex = 0) {
  const group = new THREE.Group();
  group.name = "youth-trampoline";

  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(1.9, 1.95, 0.08, 22),
    mat("#4f9e66", 0.88),
  );
  pad.position.y = 0.04;
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(1.62, 0.16, 8, 24),
    mat(color, 0.45),
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.55;
  const matMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(1.48, 1.48, 0.06, 22),
    mat("#222830", 0.82),
  );
  matMesh.position.y = 0.54;
  group.add(pad, collar, matMesh);

  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6;
    const lx = Math.cos(a) * 1.62;
    const lz = Math.sin(a) * 1.62;
    group.add(
      beam([lx, 0.08, lz], [lx, 0.55, lz], 0.045, "#f3be2e"),
      beam([lx, 0.55, lz], [lx, 1.95, lz], 0.03, color),
    );
  }
  const topRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.62, 0.03, 6, 24),
    mat("#f3be2e", 0.45),
  );
  topRing.rotation.x = Math.PI / 2;
  topRing.position.y = 1.95;
  group.add(topRing);

  const jumper = createChildNpc({ index: childIndex });
  jumper.position.set(0, 0.58, 0);
  jumper.userData.baseY = 0.58;
  jumper.userData.playAnim = "jump";
  jumper.userData.phase = childIndex * 1.3;
  group.add(jumper);

  const seatAnchor = new THREE.Group();
  seatAnchor.name = "trampoline-seat-anchor";
  seatAnchor.position.set(0.42, 0.58, 0.25);
  seatAnchor.userData.baseY = 0.58;
  seatAnchor.userData.phase = childIndex * 1.3 + 0.9;
  group.add(seatAnchor);

  return { group, animated: null, riders: [jumper], seatAnchor, type: "trampoline" };
}

// Spinning Teacup Whirl ("Cốc xoay sắc màu")
function createTeacupWhirl() {
  const group = new THREE.Group();
  group.name = "youth-teacup-whirl";

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(2.0, 2.05, 0.14, 24),
    mat("#f5c842", 0.52),
  );
  base.position.y = 0.07;
  group.add(base);

  const rotor = new THREE.Group();
  const plate = new THREE.Mesh(
    new THREE.CylinderGeometry(1.82, 1.85, 0.08, 24),
    mat("#3db89f", 0.48),
  );
  plate.position.y = 0.18;
  rotor.add(plate);

  const cupColors = ["#ef5846", "#379ce0", "#f4b92e"];
  const riders = [];
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const cx = Math.cos(a) * 1.05;
    const cz = Math.sin(a) * 1.05;
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.42, 0.56, 14),
      mat(cupColors[i], 0.36),
    );
    cup.position.set(cx, 0.5, cz);
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.04, 6, 16),
      mat("#ffffff", 0.4),
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.set(cx, 0.78, cz);
    rotor.add(cup, rim);

    if (i < 2) {
      const child = createChildNpc({
        index: i + 4,
        seated: true,
        seatTopY: 0.46,
        armRaise: -1.15,
      });
      child.position.set(cx, 0, cz);
      child.rotation.y = Math.atan2(-cx, -cz);
      child.userData.playAnim = "wave";
      child.userData.phase = i * 1.4;
      rotor.add(child);
      riders.push(child);
    }
    if (i === 2) {
      const seatAnchor = new THREE.Group();
      seatAnchor.name = "teacup-seat-anchor";
      seatAnchor.position.set(cx, 0.46, cz);
      seatAnchor.rotation.y = Math.atan2(-cx, -cz);
      rotor.add(seatAnchor);
      rotor.userData.playerSeatAnchor = seatAnchor;
    }
  }
  const tablePost = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.06, 0.72, 8),
    mat("#e64f3e", 0.45),
  );
  tablePost.position.y = 0.55;
  const wheel = new THREE.Mesh(
    new THREE.TorusGeometry(0.28, 0.032, 6, 16),
    mat("#f7d44b", 0.35),
  );
  wheel.rotation.x = Math.PI / 2;
  wheel.position.y = 0.92;
  rotor.add(tablePost, wheel);

  group.add(rotor);
  return {
    group,
    animated: rotor,
    riders,
    seatAnchor: rotor.userData.playerSeatAnchor,
    type: "carousel",
  };
}

// Chair Swing Carousel ("Đu quay ghế bay sắc màu") for Front Amusement Plaza
function createChairSwingCarousel() {
  const group = new THREE.Group();
  group.name = "youth-front-chair-swing";

  const baseStep = new THREE.Mesh(
    new THREE.CylinderGeometry(3.05, 3.2, 0.14, 28),
    mat("#e8543e", 0.58),
  );
  baseStep.position.y = 0.07;
  const deck = new THREE.Mesh(
    new THREE.CylinderGeometry(2.72, 2.8, 0.12, 28),
    mat("#fff4db", 0.56),
  );
  deck.position.y = 0.2;
  deck.receiveShadow = true;
  group.add(baseStep, deck);

  // Decorative low safety rail leaving front gap
  const railMat = mat("#f3c126", 0.42, 0.25);
  const rail = new THREE.Mesh(
    new THREE.TorusGeometry(3.12, 0.04, 6, 36, Math.PI * 1.65),
    railMat,
  );
  rail.rotation.x = Math.PI / 2;
  rail.rotation.z = 0.55;
  rail.position.y = 0.72;
  group.add(rail);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI * 2) / 8;
    if (a > 0.0 && a < 0.9) continue;
    group.add(
      box([0.07, 0.72, 0.07], "#2484c6", [
        Math.cos(a) * 3.12,
        0.36,
        Math.sin(a) * 3.12,
      ]),
    );
  }

  // Central striped pillar
  const pillar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.58, 3.35, 16),
    mat("#f2b62c", 0.4, 0.25),
  );
  pillar.position.y = 1.9;
  pillar.castShadow = true;
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.65, 0.55, 0.4, 16),
    mat("#1f7ab8", 0.45),
  );
  collar.position.y = 0.44;
  group.add(pillar, collar);

  // Rotating umbrella canopy + 6 suspended swing chairs
  const rotor = new THREE.Group();
  rotor.position.y = 3.55;

  const canopy = new THREE.Mesh(
    new THREE.ConeGeometry(3.15, 1.15, 12),
    mat("#ef5340", 0.42),
  );
  canopy.position.y = 0.58;
  canopy.castShadow = true;
  const canopyRing = new THREE.Mesh(
    new THREE.TorusGeometry(3.1, 0.07, 8, 28),
    mat("#ffd147", 0.35, 0.4),
  );
  canopyRing.rotation.x = Math.PI / 2;
  canopyRing.position.y = 0.02;
  const spire = new THREE.Mesh(
    new THREE.ConeGeometry(0.22, 0.75, 10),
    mat("#f6c93b", 0.3, 0.65),
  );
  spire.position.y = 1.48;
  rotor.add(canopy, canopyRing, spire);

  const seatColors = ["#ef5340", "#2ea3e0", "#f5c130", "#49b974", "#9c66d6", "#f28538"];
  const chairs = [];
  const riders = [];
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6;
    const arm = new THREE.Group();
    arm.position.set(Math.cos(a) * 2.55, 0, Math.sin(a) * 2.55);
    arm.rotation.y = -a;

    // Angled swing pivot tilted outward during flight
    const hanger = new THREE.Group();
    hanger.rotation.z = 0.24;
    hanger.add(
      beam([0, 0, -0.22], [0, -2.05, -0.22], 0.02, "#dce3e8"),
      beam([0, 0, 0.22], [0, -2.05, 0.22], 0.02, "#dce3e8"),
      box([0.52, 0.1, 0.56], seatColors[i], [0, -2.1, 0]),
      box([0.1, 0.45, 0.54], seatColors[i], [-0.22, -1.85, 0]),
    );
    if (i % 2 === 0 || i === 1) {
      const child = createChildNpc({
        index: i + 1,
        seated: true,
        seatTopY: -2.04,
        armRaise: -1.15,
      });
      child.rotation.y = Math.PI / 2;
      child.userData.playAnim = "ride-sway";
      child.userData.phase = i * 1.15;
      hanger.add(child);
      riders.push(child);
    }
    if (i === 3) {
      const seatAnchor = new THREE.Group();
      seatAnchor.name = "chair-swing-seat-anchor";
      seatAnchor.position.set(0, -2.04, 0);
      seatAnchor.rotation.y = Math.PI / 2;
      hanger.add(seatAnchor);
      rotor.userData.playerSeatAnchor = seatAnchor;
    }
    arm.add(hanger);
    rotor.add(arm);
    chairs.push(hanger);
  }

  group.add(rotor);
  return {
    group,
    animated: rotor,
    chairs,
    riders,
    seatAnchor: rotor.userData.playerSeatAnchor,
    type: "chair-swing",
  };
}

// Compact Park Slide ("Cầu trượt thiếu nhi sắc màu") for Front Courtyard
function createCompactParkSlide() {
  const group = new THREE.Group();
  group.name = "youth-front-slide";

  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 0.1, 4.4),
    mat("#53a25f", 0.86),
  );
  pad.position.y = 0.05;
  pad.receiveShadow = true;
  group.add(pad);

  for (const [px, pz] of [
    [-1.4, -0.8],
    [-1.4, 0.8],
    [-0.1, -0.8],
    [-0.1, 0.8],
  ]) {
    group.add(box([0.14, 2.75, 0.14], "#2282bd", [px, 1.42, pz]));
  }
  const deck = box([1.5, 0.16, 1.8], "#f5be32", [-0.75, 1.68, 0]);
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(1.45, 1.05, 4),
    mat("#ee523e", 0.5),
  );
  roof.rotation.y = Math.PI / 4;
  roof.position.set(-0.75, 3.25, 0);
  roof.castShadow = true;
  group.add(deck, roof);

  // Ladder steps on -X side
  for (let i = 0; i < 5; i++) {
    group.add(
      box([0.26, 0.1, 1.15], "#ffcf42", [-2.25 + i * 0.22, 0.35 + i * 0.31, 0]),
    );
  }
  // Curved cheerful yellow chute down +X side
  const chute = box([2.85, 0.14, 1.05], "#f6bf2e", [1.05, 0.92, 0]);
  chute.rotation.z = -0.52;
  const railF = box([2.85, 0.36, 0.1], "#ef5340", [1.05, 1.08, 0.48]);
  railF.rotation.z = -0.52;
  const railB = box([2.85, 0.36, 0.1], "#ef5340", [1.05, 1.08, -0.48]);
  railB.rotation.z = -0.52;
  group.add(chute, railF, railB);

  const riders = [];
  const topper = createChildNpc({ index: 2 });
  topper.position.set(-0.75, 1.76, 0.15);
  topper.rotation.y = Math.PI / 2;
  topper.userData.baseY = 1.76;
  topper.userData.playAnim = "wave";
  topper.userData.phase = 0.6;
  group.add(topper);
  riders.push(topper);

  const catcher = createChildNpc({ index: 5 });
  catcher.position.set(2.35, 0.1, 0.15);
  catcher.rotation.y = -Math.PI / 2;
  catcher.userData.baseY = 0.1;
  catcher.userData.playAnim = "jump";
  catcher.userData.phase = 1.8;
  group.add(catcher);
  riders.push(catcher);

  const seatAnchor = new THREE.Group();
  seatAnchor.name = "front-slide-seat-anchor";
  seatAnchor.position.set(-0.75, 1.78, 0);
  seatAnchor.rotation.y = Math.PI / 2;
  group.add(seatAnchor);

  return { group, animated: null, riders, seatAnchor, slideStyle: "compact", type: "slide" };
}

// 180-degree Clock-Pendulum Fish ("Cá lắc đồng hồ quả lắc biên độ 180°")
function createPendulumFishRide(phase = 0.25) {
  const group = new THREE.Group();
  group.name = "youth-pendulum-fish";

  // Rubberized circular platform & bright ring pad (8mm+ vertical clearance to avoid z-fighting)
  const basePad = new THREE.Mesh(
    new THREE.CylinderGeometry(2.9, 3.02, 0.14, 28),
    mat("#2484c6", 0.56),
  );
  basePad.position.y = 0.07;
  basePad.receiveShadow = true;
  const deck = new THREE.Mesh(
    new THREE.CylinderGeometry(2.58, 2.66, 0.12, 28),
    mat("#fff2d4", 0.58),
  );
  deck.position.y = 0.16;
  deck.receiveShadow = true;
  group.add(basePad, deck);

  // Perimeter yellow safety rail leaving boarding gap on -Z facing entrance plaza
  const railMat = mat("#f3c126", 0.38, 0.25);
  const gapStart = -Math.PI / 2 + 0.42;
  const rail = new THREE.Mesh(
    new THREE.TorusGeometry(2.94, 0.045, 6, 36, Math.PI * 1.62),
    railMat,
  );
  rail.rotation.x = Math.PI / 2;
  rail.rotation.z = -gapStart;
  rail.position.y = 0.72;
  group.add(rail);
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI * 2) / 10;
    const diff = Math.atan2(Math.sin(a + Math.PI / 2), Math.cos(a + Math.PI / 2));
    if (Math.abs(diff) < 0.45) continue;
    group.add(
      box([0.08, 0.74, 0.08], "#1f7ab8", [Math.cos(a) * 2.94, 0.38, Math.sin(a) * 2.94]),
    );
  }

  // Twin A-frame clock support towers holding high horizontal bearing axle at pivotY = 5.2m
  const pivotY = 5.2;
  for (const sz of [-1.18, 1.18]) {
    group.add(
      beam([-2.35, 0.16, sz], [0, pivotY, sz], 0.1, "#1f7ab8"),
      beam([2.35, 0.16, sz], [0, pivotY, sz], 0.1, "#1f7ab8"),
      box([0.38, 0.24, 0.38], "#f5be2e", [-2.35, 0.22, sz]),
      box([0.38, 0.24, 0.38], "#f5be2e", [2.35, 0.22, sz]),
    );
  }
  const axle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, 2.72, 12),
    mat("#e5b12e", 0.3, 0.68),
  );
  axle.rotation.x = Math.PI / 2;
  axle.position.y = pivotY;
  group.add(axle);

  // Front & Back Clock-Face Medallions emphasizing "Đồng hồ quả lắc" motif
  let minuteHand = null;
  let hourHand = null;
  for (const sideSign of [-1, 1]) {
    const dial = new THREE.Group();
    dial.position.set(0, pivotY, sideSign * 1.38);
    if (sideSign < 0) dial.rotation.y = Math.PI;
    const face = new THREE.Mesh(
      new THREE.CylinderGeometry(0.78, 0.78, 0.12, 24),
      mat("#fffdf7", 0.42),
    );
    face.rotation.x = Math.PI / 2;
    const bezel = new THREE.Mesh(
      new THREE.TorusGeometry(0.78, 0.07, 8, 28),
      mat("#eab228", 0.3, 0.65),
    );
    bezel.position.z = 0.05;
    dial.add(face, bezel);

    for (let h = 0; h < 12; h++) {
      const ha = (h * Math.PI * 2) / 12;
      const tick = box(
        [0.055, h % 3 === 0 ? 0.16 : 0.1, 0.04],
        h % 3 === 0 ? "#d94336" : "#22343d",
        [Math.sin(ha) * 0.6, Math.cos(ha) * 0.6, 0.06],
      );
      tick.rotation.z = -ha;
      dial.add(tick);
    }

    const hPivot = new THREE.Group();
    hPivot.position.z = 0.08;
    hPivot.add(box([0.07, 0.36, 0.03], "#1e2a33", [0, 0.14, 0]));
    const mPivot = new THREE.Group();
    mPivot.position.z = 0.1;
    mPivot.add(box([0.045, 0.54, 0.03], "#e64a3a", [0, 0.22, 0]));
    const centerCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 8, 8),
      mat("#f2b62c", 0.3, 0.7),
    );
    centerCap.position.z = 0.11;
    dial.add(hPivot, mPivot, centerCap);
    group.add(dial);
    if (sideSign === -1) {
      minuteHand = mPivot;
      hourHand = hPivot;
    }
  }

  // Swinging Pendulum Arm & Giant Sculpted Fish Gondola (full -90° to +90° = 180° swing!)
  const pendulum = new THREE.Group();
  pendulum.name = "pendulum-fish-arm";
  pendulum.position.set(0, pivotY, 0);

  const armDrop = 3.58;
  for (const sz of [-0.52, 0.52]) {
    pendulum.add(
      beam([0, 0, sz], [-0.45, -armDrop, sz], 0.055, "#f5be2e"),
      beam([0, 0, sz], [0.45, -armDrop, sz], 0.055, "#f5be2e"),
    );
  }
  pendulum.add(
    beam([0, -1.8, -0.52], [0, -1.8, 0.52], 0.045, "#2799d4"),
  );

  // Giant Coral-Orange & Gold Pendulum Fish Gondola at bottom of pendulum arm
  const fishPod = new THREE.Group();
  fishPod.position.set(0, -armDrop, 0);

  const hullMat = mat("#ff6a2e", 0.36, 0.08);
  const finMat = mat("#ffd147", 0.42, 0.1);
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.88, 18, 14), hullMat);
  body.scale.set(1.62, 0.84, 0.78);
  body.position.set(0, 0.08, 0);
  body.castShadow = true;

  const belly = new THREE.Mesh(
    new THREE.SphereGeometry(0.78, 14, 10),
    mat("#fff4dc", 0.52),
  );
  belly.scale.set(1.52, 0.55, 0.74);
  belly.position.set(0, -0.14, 0);

  // Sculpted Tail Fin (-X), Dorsal Fin (top), Pectoral Fins (±Z), Friendly Eyes (+X head)
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.58, 0.85, 4), finMat);
  tail.rotation.z = Math.PI / 2;
  tail.scale.set(1, 1.1, 0.34);
  tail.position.set(-1.55, 0.12, 0);

  const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.62, 4), finMat);
  dorsal.position.set(-0.18, 0.84, 0);
  dorsal.rotation.z = 0.38;
  dorsal.scale.set(1.25, 1, 0.32);

  for (const sz of [-1, 1]) {
    const pFin = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.5, 4), finMat);
    pFin.rotation.x = sz * 0.95;
    pFin.rotation.z = 0.35;
    pFin.position.set(0.35, -0.1, sz * 0.72);
    fishPod.add(pFin);

    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 10, 8),
      mat("#ffffff", 0.2),
    );
    eye.position.set(1.06, 0.28, sz * 0.38);
    const pupil = new THREE.Mesh(
      new THREE.SphereGeometry(0.068, 8, 8),
      mat("#131a20", 0.2),
    );
    pupil.position.set(1.14, 0.28, sz * 0.42);
    fishPod.add(eye, pupil);
  }

  // Twin Cockpit Saddles & Safety Lap Bar + Brass Clock-Pendulum Counterweight Bob underneath
  const bobStem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 0.48, 8),
    mat("#e5b12e", 0.3, 0.68),
  );
  bobStem.position.set(0, -0.62, 0);
  const bobDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.42, 0.16, 18),
    mat("#f6c536", 0.26, 0.72),
  );
  bobDisc.rotation.x = Math.PI / 2;
  bobDisc.position.set(0, -0.84, 0);

  fishPod.add(
    body,
    belly,
    tail,
    dorsal,
    bobStem,
    bobDisc,
    box([1.22, 0.14, 0.76], "#2799d4", [0, 0.62, 0]),
    box([0.08, 0.08, 0.86], "#f5be2e", [0.64, 0.92, 0]),
    box([0.08, 0.08, 0.86], "#f5be2e", [-0.14, 0.92, 0]),
  );

  // Child rider in rear saddle (-X) + open front saddle (+X) seatAnchor for player!
  const riders = [];
  const child = createChildNpc({
    index: 3,
    seated: true,
    seatTopY: 0.69,
    armRaise: -1.35,
  });
  child.position.set(-0.4, 0, 0);
  child.rotation.y = Math.PI / 2;
  child.userData.playAnim = "wave";
  child.userData.phase = phase + 0.7;
  fishPod.add(child);
  riders.push(child);

  const seatAnchor = new THREE.Group();
  seatAnchor.name = "pendulum-fish-seat-anchor";
  seatAnchor.position.set(0.36, 0.69, 0);
  seatAnchor.rotation.y = Math.PI / 2;
  fishPod.add(seatAnchor);

  pendulum.add(fishPod);
  group.add(pendulum);

  return {
    group,
    animated: pendulum,
    pendulum,
    fishPod,
    minuteHand,
    hourHand,
    riders,
    seatAnchor,
    phase,
    type: "pendulum-fish",
  };
}

function createMotorbikeShelter() {
  const group = new THREE.Group();
  group.name = "motorbike-shelter";
  const steelMat = mat("#64727a", 0.5, 0.6);
  const roof = box([14.2, 0.12, 4.2], "#4c8094", [0, 2.75, 0]);
  roof.rotation.x = 0.12;
  group.add(roof);
  for (const x of [-6.6, -2.2, 2.2, 6.6]) {
    for (const z of [-1.7, 1.7]) {
      const p = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.07, 2.75, 8),
        steelMat,
      );
      p.position.set(x, 1.38, z);
      group.add(p);
    }
  }
  const bikeColors = ["#27343d", "#b5362e", "#e2e6ea", "#2a629a", "#4a5359", "#c74238"];
  for (let i = 0; i < 6; i++) {
    const bx = -5.4 + i * 2.15;
    const bike = new THREE.Group();
    bike.position.set(bx, 0, 0.2);
    bike.rotation.y = (i % 2 ? 0.08 : -0.06);
    bike.add(
      box([0.42, 0.62, 1.45], bikeColors[i], [0, 0.58, 0]),
      box([0.55, 0.08, 0.18], "#273036", [0, 0.96, 0.48]),
    );
    const wGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.12, 10);
    wGeo.rotateZ(Math.PI / 2);
    for (const wz of [-0.52, 0.52]) {
      const w = new THREE.Mesh(wGeo, mat("#1e2326", 0.8));
      w.position.set(0, 0.24, wz);
      bike.add(w);
    }
    group.add(bike);
  }
  return group;
}

function createCourtyardTree(x, z, scale = 1, seed = 1) {
  const g = new THREE.Group();
  g.position.set(x, 0.18, z);
  g.rotation.y = seed * 1.4;
  const trunkH = 3.1 * scale;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18 * scale, 0.32 * scale, trunkH, 7),
    mat("#68533f", 0.9),
  );
  trunk.position.y = trunkH / 2;
  trunk.castShadow = true;
  g.add(trunk);

  const greens = ["#346b2d", "#437f38", "#539243"];
  const puffs = [
    [0, trunkH + 1.9 * scale, 0, 2.0 * scale],
    [1.3 * scale, trunkH + 1.35 * scale, 0.8 * scale, 1.45 * scale],
    [-1.3 * scale, trunkH + 1.4 * scale, -0.7 * scale, 1.5 * scale],
    [0.2 * scale, trunkH + 1.45 * scale, -1.3 * scale, 1.4 * scale],
  ];
  puffs.forEach(([px, py, pz, r], idx) => {
    const m = new THREE.Mesh(
      new THREE.DodecahedronGeometry(r, 1),
      mat(greens[idx % greens.length], 0.86),
    );
    m.position.set(px, py, pz);
    m.scale.set(1.15, 0.68, 1.15);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  });
  return g;
}

function createParkBench(x, z, yaw = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0.2, z);
  g.rotation.y = yaw;
  g.add(
    box([1.8, 0.08, 0.48], "#e48c38", [0, 0.44, 0]),
    box([1.8, 0.36, 0.08], "#2d89bd", [0, 0.72, -0.2]),
    box([0.14, 0.44, 0.44], "#3e4e54", [-0.72, 0.22, 0]),
    box([0.14, 0.44, 0.44], "#3e4e54", [0.72, 0.22, 0]),
  );
  return g;
}

export class YouthPlayground {
  constructor(world) {
    this.world = world;
    const feature = byId(config.campusOSM);
    this.frame = youthCampusFrame(feature);
    this.expandedRing = insetRingClearOfRoads(
      expandedYouthCampusRing(feature),
      world?.renderRoads,
      2.35,
      { centerHint: this.frame.toWorld(0, 65) },
    );

    // Center main entrance directly along Main Building atrium axis (side = -4.85, fwd = 0.2)
    const placedEntrance = schoolGatePlacement({
      feature,
      anchor: { kind: "area-label" },
    });
    const gateTarget = this.frame.toWorld(-4.85, 0.2);
    const gateHit = nearestPoint(gateTarget, this.expandedRing);
    this.entrance = {
      ...placedEntrance,
      x: gateHit.x,
      z: gateHit.z,
      heading: Math.atan2(-this.frame.inAxis.x, -this.frame.inAxis.z),
    };

    // Secondary gate on Trần Thúc Nhẫn street opening straight into Back Main Park Boulevard (fwd ≈ 99)
    const sideGateTarget = this.frame.toWorld(-69.0, 99.0);
    const sideGateHit = nearestPoint(sideGateTarget, this.expandedRing);
    const roadList = world?.renderRoads?.length ? world.renderRoads : roads;
    const tranThucNhan = roadList.find(
      (r) => r.id === 39413124 || r.tags?.name === "Trần Thúc Nhẫn",
    );
    const roadHit = tranThucNhan?.points?.length
      ? nearestPoint(sideGateHit, tranThucNhan.points)
      : null;
    const outX = roadHit
      ? roadHit.x - sideGateHit.x
      : -this.frame.uAxis.x;
    const outZ = roadHit
      ? roadHit.z - sideGateHit.z
      : -this.frame.uAxis.z;
    this.sideEntrance = {
      id: "youth-center-side-gate",
      label: "Cổng phụ Trần Thúc Nhẫn",
      x: sideGateHit.x,
      z: sideGateHit.z,
      gap: 8.4,
      heading: Math.atan2(outX, outZ),
    };

    this.segments = filterSegmentsClearOfRoads(
      campusWallSegments(
        this.expandedRing,
        this.entrance,
        config.entranceWidth,
        [this.sideEntrance],
      ),
      world?.renderRoads,
      2.2,
    );
    this.equipment = [];
    this.animatedObjects = [];
    this.rockingFish = [];
    this.pendulumFishes = [];
    this.carTracks = [];
    this.rollerCoasters = [];
    this.carousels = [];
    this.ferrisWheels = [];
    this.playingChildren = [];
    this.flags = [];
    this.solidZones = [];
    this.interactiveRides = [];

    // Scratch vectors for zero-allocation animations
    this._tmpVecA = new THREE.Vector3();
    this._tmpVecB = new THREE.Vector3();
    this._tmpVecC = new THREE.Vector3();
    this._tmpUp = new THREE.Vector3(0, 1, 0);

    // 1. Expanded Perimeter Fence (turquoise steel pickets over brick plinth)
    this.buildFence(world);

    // 2. Modern Entrance Gate along Lê Lợi & Side Gate along Trần Thúc Nhẫn
    this.buildGate(world);
    this.buildSideGate(world);

    // 3. Root Campus Local Group aligned with Lê Lợi frontage (+X = side, +Z = fwd)
    this.campusGroup = new THREE.Group();
    this.campusGroup.name = "youth-center-campus";
    this.campusGroup.position.set(this.frame.origin.x, 0, this.frame.origin.z);
    this.campusGroup.rotation.y = this.frame.ry;
    world.scene.add(this.campusGroup);

    // 4. Expanded Grounds Paving, Brick Courtyard, Circular Lotus Pond & Crescent Gardens
    this.buildCourtyardAndPaths();

    // 5. Hero Main Building ("NHÀ THIẾU NHI HUẾ" matching photo)
    this.buildMainBuilding();

    // 6. Expanded Children's Amusement Park Zones (Roller Coaster, Slides, Rocking Fish, Kiddie Cars, Royal Horse Carousel, Animal Merry-Go-Round, Globe Cage Carousel, Mini Ferris Wheel, Climbing Dome, Trampolines, Teacup Whirl, Swings, Seesaws, Sandbox & Children Playing)
    this.buildAmusementZones();

    // Register legacy playgroundAreas for grass/tree clearances & tests
    this.spots = playgroundSpots(world, this.expandedRing);
    world.playgroundAreas = this.spots;

    if (world.treePositions) {
      world.treePositions = world.treePositions.filter(
        (p) => !this.blocksTree(p.x, p.z),
      );
    }
  }

  toWorld(side, fwd) {
    return this.frame.toWorld(side, fwd);
  }

  toLocal(wx, wz) {
    return this.frame.toLocal(wx, wz);
  }

  inCampus(wx, wz) {
    return inside({ x: wx, z: wz }, this.expandedRing);
  }

  buildFence(world) {
    const fenceParts = [];
    const plinthParts = [];
    for (const { a, b } of this.segments) {
      const length = Math.hypot(b.x - a.x, b.z - a.z);
      if (length < 0.08) continue;
      const plinth = beam([a.x, 0.25, a.z], [b.x, 0.25, b.z], 0.14, "#b25b4e");
      plinth.updateMatrix();
      plinthParts.push(plinth.geometry.clone().applyMatrix4(plinth.matrix));
      plinth.geometry.dispose();

      for (const height of [0.5, config.fenceHeight]) {
        const part = beam(
          [a.x, height, a.z],
          [b.x, height, b.z],
          0.04,
          config.fenceColor,
        );
        part.updateMatrix();
        fenceParts.push(part.geometry.clone().applyMatrix4(part.matrix));
        part.geometry.dispose();
      }
      for (let d = 0; d <= length; d += 0.85) {
        const t = d / length;
        const part = box(
          [0.06, config.fenceHeight - 0.35, 0.06],
          config.fenceColor,
          [
            a.x + (b.x - a.x) * t,
            0.35 + (config.fenceHeight - 0.35) / 2,
            a.z + (b.z - a.z) * t,
          ],
        );
        part.updateMatrix();
        fenceParts.push(part.geometry.clone().applyMatrix4(part.matrix));
        part.geometry.dispose();
      }
    }
    if (fenceParts.length) {
      const fenceMesh = new THREE.Mesh(
        mergeGeometries(fenceParts),
        mat(config.fenceColor, 0.65, 0.25),
      );
      fenceMesh.castShadow = true;
      world.scene.add(fenceMesh);
      world.cameraObstacles.push(fenceMesh);
      fenceParts.forEach((g) => g.dispose());
    }
    if (plinthParts.length) {
      const plinthMesh = new THREE.Mesh(
        mergeGeometries(plinthParts),
        mat("#b25b4e", 0.85),
      );
      plinthMesh.castShadow = plinthMesh.receiveShadow = true;
      world.scene.add(plinthMesh);
      plinthParts.forEach((g) => g.dispose());
    }
    world.campusWallSegments.push(
      ...this.segments.map((s) => ({ ...s, schoolId: "youth-center" })),
    );
  }

  buildGate(world) {
    this.gate = new THREE.Group();
    this.gate.name = "youth-center-main-gate";
    const halfW = config.entranceWidth / 2;
    for (const side of [-1, 1]) {
      this.gate.add(
        box([0.85, 0.45, 0.85], "#a64c43", [side * halfW, 0.22, 0]),
        box([0.68, 4.6, 0.68], "#f4f6f7", [side * halfW, 2.5, 0]),
        box([0.92, 0.22, 0.92], "#1f7d8c", [side * halfW, 4.9, 0]),
      );
    }
    this.gate.add(
      box([config.entranceWidth + 1.2, 0.34, 0.72], "#1f7d8c", [0, 4.72, 0]),
      box([config.entranceWidth + 1.5, 0.16, 0.92], "#f4f6f7", [0, 5.0, 0]),
      box([config.entranceWidth - 0.8, 0.1, 14], "#cfa668", [0, -0.04, -3]),
    );

    const signTex = createGateSignTexture();
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(8.8, 1.38),
      new THREE.MeshStandardMaterial({
        map: signTex,
        side: THREE.DoubleSide,
        roughness: 0.45,
      }),
    );
    panel.name = "gate-name-panel";
    panel.position.set(0, 4.45, 0.42);
    this.gate.add(panel);

    const backPanel = panel.clone();
    backPanel.position.z = -0.42;
    backPanel.rotation.y = Math.PI;
    this.gate.add(backPanel);

    this.gate.position.set(this.entrance.x, 0.17, this.entrance.z);
    this.gate.rotation.y = this.entrance.heading;
    world.scene.add(this.gate);

    world.entranceClearances = [
      ...(world.entranceClearances || []),
      { ...this.entrance, width: config.entranceWidth },
    ];
  }

  buildSideGate(world) {
    if (!this.sideEntrance) return;
    this.sideGate = new THREE.Group();
    this.sideGate.name = "youth-center-side-gate";
    const gap = this.sideEntrance.gap || 8.4;
    const halfW = gap / 2;
    for (const side of [-1, 1]) {
      this.sideGate.add(
        box([0.78, 0.42, 0.78], "#a64c43", [side * halfW, 0.21, 0]),
        box([0.6, 3.85, 0.6], "#f4f6f7", [side * halfW, 2.1, 0]),
        box([0.82, 0.2, 0.82], "#1f7d8c", [side * halfW, 4.12, 0]),
      );
    }
    this.sideGate.add(
      box([gap + 1.0, 0.3, 0.64], "#1f7d8c", [0, 3.96, 0]),
      box([gap + 1.25, 0.14, 0.84], "#f4f6f7", [0, 4.22, 0]),
      // Paved walkway apron bridging Trần Thúc Nhẫn street directly onto the rear playground boulevard
      box([gap - 0.8, 0.08, 12.2], "#d5cab3", [0, 0.01, 0.6]),
    );

    const signTex = createSideGateSignTexture();
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 1.18),
      new THREE.MeshStandardMaterial({
        map: signTex,
        side: THREE.DoubleSide,
        roughness: 0.45,
      }),
    );
    panel.name = "side-gate-name-panel";
    panel.position.set(0, 3.72, 0.38);
    this.sideGate.add(panel);

    const backPanel = panel.clone();
    backPanel.position.z = -0.38;
    backPanel.rotation.y = Math.PI;
    this.sideGate.add(backPanel);

    this.sideGate.position.set(this.sideEntrance.x, 0.17, this.sideEntrance.z);
    this.sideGate.rotation.y = this.sideEntrance.heading;
    world.scene.add(this.sideGate);

    world.entranceClearances = [
      ...(world.entranceClearances || []),
      { ...this.sideEntrance, width: gap },
    ];
  }

  buildCourtyardAndPaths() {
    const brickTex = createBrickPaverTexture();
    const brickMat = new THREE.MeshStandardMaterial({
      color: brickTex ? "#ffffff" : "#c99f5e",
      map: brickTex,
      roughness: 0.82,
    });
    const lawnTex = createManicuredLawnTexture(14, 14, {
      striped: true,
      rich: true,
    });
    const lawnMat = new THREE.MeshStandardMaterial({
      color: lawnTex ? "#ffffff" : "#559646",
      map: lawnTex,
      roughness: 0.9,
    });
    const walkMat = mat("#d5cab3", 0.84);

    // Full green campus ground pad built from inset perimeter so grounds stay inside the fence
    const localRingPts = this.expandedRing.map((p) => this.toLocal(p.x, p.z));
    if (
      localRingPts.length > 3 &&
      Math.hypot(
        localRingPts[0].side - localRingPts.at(-1).side,
        localRingPts[0].fwd - localRingPts.at(-1).fwd,
      ) < 0.05
    ) {
      localRingPts.pop();
    }
    const campusShape = new THREE.Shape(
      localRingPts.map((p) => new THREE.Vector2(p.side, -p.fwd)),
    );
    const turfGeo = new THREE.ExtrudeGeometry(campusShape, {
      depth: 0.14,
      bevelEnabled: false,
    });
    turfGeo.rotateX(-Math.PI / 2);
    const turfMesh = new THREE.Mesh(turfGeo, lawnMat);
    turfMesh.position.y = 0.02;
    turfMesh.receiveShadow = true;
    this.campusGroup.add(turfMesh);

    // Wide Tan-Brick Front Courtyard matching image_052b7c49.png (side: -35..+27, fwd: 1.5..41.5)
    const frontPlaza = new THREE.Mesh(new THREE.BoxGeometry(62, 0.08, 40), brickMat);
    frontPlaza.position.set(-4.85, 0.18, 21.2);
    frontPlaza.receiveShadow = true;
    this.campusGroup.add(frontPlaza);

    // Circular Brick-Curbed Fountain / Lotus Pond in front of entrance (side: -4.85, fwd: 20.5)
    const fx = -4.85;
    const fz = 20.5;
    const pondOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(6.0, 6.2, 0.44, 36),
      mat("#a85447", 0.8),
    );
    pondOuter.position.set(fx, 0.4, fz);
    pondOuter.castShadow = pondOuter.receiveShadow = true;
    const pondRim = new THREE.Mesh(
      new THREE.TorusGeometry(5.85, 0.24, 8, 36),
      mat("#d9d3c6", 0.72),
    );
    pondRim.rotation.x = Math.PI / 2;
    pondRim.position.set(fx, 0.64, fz);
    const pondWater = new THREE.Mesh(
      new THREE.CylinderGeometry(5.55, 5.55, 0.1, 32),
      new THREE.MeshPhysicalMaterial({
        color: "#2c8279",
        roughness: 0.16,
        clearcoat: 1,
      }),
    );
    pondWater.position.set(fx, 0.48, fz);
    this.campusGroup.add(pondOuter, pondRim, pondWater);

    // Floating lily pads in pond
    for (let i = 0; i < 14; i++) {
      const a = i * 1.9;
      const r = 1.4 + (i % 4) * 0.95;
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.32, 0.03, 10),
        mat("#498e41", 0.78),
      );
      pad.position.set(fx + Math.cos(a) * r, 0.54, fz + Math.sin(a) * r);
      this.campusGroup.add(pad);
    }
    this.solidZones.push({ kind: "circle", side: fx, fwd: fz, radius: 6.4 });

    // Symmetrical Crescent Grass Planters around front pond (matching image_052b7c49.png)
    for (const sx of [-1, 1]) {
      const bed = new THREE.Mesh(
        new THREE.CylinderGeometry(4.6, 4.9, 0.18, 18, 1, false, 0, Math.PI),
        lawnMat,
      );
      bed.position.set(fx + sx * 12.2, 0.24, fz);
      bed.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      bed.receiveShadow = true;
      this.campusGroup.add(bed);
    }

    // Continuous Walkways linking Front Plaza -> East Rides -> Central Courtyard Rides -> Back Coaster & Slide Tower -> West Playgrounds
    const paths = [
      // East promenade past main hall to Kiddie Cars & Coaster
      { s: 27.5, f: 75, w: 6.5, l: 108 },
      // West promenade past auditorium wing to Rocking Fish & Carousel
      { s: -42.5, f: 86, w: 6.5, l: 104 },
      // Central amusement courtyard cross-walkway (west wing up to north-south connector)
      { s: -1.925, f: 79.8, w: 22.95, l: 3.2 },
      // Central amusement courtyard east spur toward Kiddie Cars
      { s: 14.025, f: 79.8, w: 2.35, l: 3.2 },
      // Central courtyard north-south link connecting rear hall exit to Back Boulevard (flush before f=95.75)
      { s: 11.2, f: 79.05, w: 3.2, l: 33.1 },
      // Back main east-west park boulevard connecting all rear attractions
      { s: -18.5, f: 99, w: 103, l: 6.5 },
      // Outer loop behind Coaster & Slide Tower
      { s: -19, f: 135, w: 102, l: 4.5 },
    ];
    for (const p of paths) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(p.w, 0.06, p.l), walkMat);
      m.position.set(p.s, 0.17, p.f);
      m.receiveShadow = true;
      this.campusGroup.add(m);
    }

    // Lush framing courtyard trees on outer flanks (keeping center facade clear!)
    const trees = [
      [-28.5, 11.5, 1.1],
      [-31.5, 25.0, 1.2],
      [21.5, 11.5, 1.15],
      [25.5, 27.5, 1.1],
      [30.5, 42.0, 1.05],
      [-48.0, 44.0, 1.1],
      [-64.5, 105.5, 1.15],
      [31.8, 104.0, 1.1],
      [-36.0, 134.0, 1.05],
      [32.0, 134.0, 1.05],
    ];
    trees.forEach(([tx, tz, sc], idx) => {
      this.campusGroup.add(createCourtyardTree(tx, tz, sc, idx + 1));
      this.solidZones.push({
        kind: "circle",
        side: tx,
        fwd: tz,
        radius: 0.55 * sc,
      });
    });

    // Colorful Park Benches around fountain & amusement promenades (with watching parents)
    const benchSpecs = [
      [-15.5, 12.0, 0.3, true],
      [6.0, 12.0, -0.3, true],
      [-38.5, 97.0, 0, true],
      [-8.0, 97.0, 0, true],
      [22.0, 97.0, 0, false],
      [-40.5, 126.0, Math.PI / 2, true],
    ];
    benchSpecs.forEach(([bx, bz, yaw, hasParent], idx) => {
      const bench = createParkBench(bx, bz, yaw);
      if (hasParent) {
        const roles = ["woman", "man", "elder-woman", "woman", "elder-man"];
        const shirts = ["#e27d8b", "#3e6b89", "#8ca894", "#c996d4", "#869ab0"];
        const parent = makePerson({
          role: roles[idx % roles.length],
          shirt: shirts[idx % shirts.length],
          seated: true,
        });
        parent.position.set(idx % 2 === 0 ? -0.35 : 0.35, -0.05, 0.08);
        bench.add(parent);
      }
      this.campusGroup.add(bench);
      this.solidZones.push({
        kind: "obb",
        side: bx,
        fwd: bz,
        halfS: 0.98,
        halfF: 0.42,
        yaw,
      });
    });
  }

  buildMainBuilding() {
    const cx = -4.85;
    const g = new THREE.Group();
    g.name = "nha-thieu-nhi-hue-building";
    g.position.set(cx, 0.2, 0);

    const brickTex = createRedBrickCladdingTexture();
    const brickMat = new THREE.MeshStandardMaterial({
      color: brickTex ? "#ffffff" : "#a34a43",
      map: brickTex,
      roughness: 0.85,
    });
    const whiteMat = mat("#f4f6f7", 0.72);
    const glassTex = createGlassMullionTexture();
    const glassMat = new THREE.MeshStandardMaterial({
      color: glassTex ? "#ffffff" : "#253944",
      map: glassTex,
      roughness: 0.22,
      metalness: 0.35,
    });
    const roofMat = mat("#9a353a", 0.65);

    // Helper for 2-story flanking wing
    const addWing = (xCenter, width, zCenter, depth) => {
      // Ground brick cladding (y: 0..3.6m) + White upper story (y: 3.6..8.2m)
      const lower = new THREE.Mesh(
        new THREE.BoxGeometry(width, 3.6, depth),
        brickMat,
      );
      lower.position.set(xCenter, 1.8, zCenter);
      lower.castShadow = lower.receiveShadow = true;

      const upper = new THREE.Mesh(
        new THREE.BoxGeometry(width, 4.6, depth),
        whiteMat,
      );
      upper.position.set(xCenter, 5.9, zCenter);
      upper.castShadow = upper.receiveShadow = true;

      // White structural columns along front & back of wing
      for (let i = -2; i <= 2; i++) {
        const px = xCenter + (i * width) / 4.3;
        g.add(
          box([0.45, 8.2, depth + 0.36], "#f5f7f8", [px, 4.1, zCenter]),
        );
      }

      // Ribbon dark glass windows on front face (-Z local facing Lê Lợi)
      const frontWinZ = zCenter - depth / 2 - 0.04;
      for (const wy of [2.1, 5.9]) {
        const win = new THREE.Mesh(
          new THREE.PlaneGeometry(width - 1.6, 1.95),
          glassMat,
        );
        win.position.set(xCenter, wy, frontWinZ);
        win.rotation.y = Math.PI;
        g.add(win);
      }

      // Overhanging white soffit & red hip roof
      g.add(
        lower,
        upper,
        box([width + 1.8, 0.28, depth + 1.8], "#f4f6f7", [xCenter, 8.34, zCenter]),
      );
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(Math.max(width, depth) * 0.72, 2.2, 4),
        roofMat,
      );
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(width / Math.max(width, depth), 1, depth / Math.max(width, depth));
      roof.position.set(xCenter, 9.5, zCenter);
      roof.castShadow = true;
      g.add(roof);
    };

    // Left Wing & Right Wing (each 18.8m wide, z = 51.0, depth = 13.8m)
    addWing(-18.6, 18.8, 51.0, 13.8);
    addWing(18.6, 18.8, 51.0, 13.8);

    // Rear Auditorium Hall behind left wing (side offset -23.5, z = 75.5, depth = 35m)
    addWing(-23.5, 19.5, 75.5, 35.0);

    // Central 3-Story Projecting Pavilion (width 18.6m, z: 40.6..61.8, height 12.6m)
    const centerBody = new THREE.Mesh(
      new THREE.BoxGeometry(18.6, 12.6, 21.2),
      whiteMat,
    );
    centerBody.position.set(0, 6.3, 51.2);
    centerBody.castShadow = centerBody.receiveShadow = true;
    const centerBase = new THREE.Mesh(
      new THREE.BoxGeometry(18.68, 3.6, 21.28),
      brickMat,
    );
    centerBase.position.set(0, 1.8, 51.2);
    g.add(centerBody, centerBase);

    // 4 Tall White Front Pier Columns framing central pavilion
    for (const px of [-8.8, -4.4, 4.4, 8.8]) {
      g.add(box([0.75, 12.6, 0.9], "#f8fafb", [px, 6.3, 40.5]));
    }

    // Tall Central Semicircular Arched Glass Atrium facing Lê Lợi (z = 40.52)
    const archGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 6.2),
      glassMat,
    );
    archGlass.position.set(0, 4.9, 40.52);
    archGlass.rotation.y = Math.PI;
    const archCircle = new THREE.Mesh(
      new THREE.CircleGeometry(3.6, 24, 0, Math.PI),
      glassMat,
    );
    archCircle.position.set(0, 7.2, 40.5);
    archCircle.rotation.y = Math.PI;
    const archTrim = new THREE.Mesh(
      new THREE.TorusGeometry(3.65, 0.22, 8, 28, Math.PI),
      whiteMat,
    );
    archTrim.position.set(0, 7.2, 40.42);
    g.add(archGlass, archCircle, archTrim);

    // Flanking 2nd floor glass bays + ground white bulletin boards on center pavilion
    for (const sx of [-6.6, 6.6]) {
      const bayWin = new THREE.Mesh(
        new THREE.PlaneGeometry(3.5, 2.2),
        glassMat,
      );
      bayWin.position.set(sx, 6.2, 40.52);
      bayWin.rotation.y = Math.PI;
      g.add(
        bayWin,
        box([3.2, 1.55, 0.14], "#edf1f4", [sx, 3.05, 40.42]),
      );
    }

    // Upper Frieze: White Louvers + Turquoise Emblem + "NHÀ THIẾU NHI HUẾ" Gold Sign
    const signTex = createBuildingSignTexture();
    const mainSign = new THREE.Mesh(
      new THREE.PlaneGeometry(9.6, 1.45),
      new THREE.MeshStandardMaterial({
        map: signTex,
        roughness: 0.42,
        side: THREE.DoubleSide,
      }),
    );
    mainSign.name = "nha-thieu-nhi-facade-sign";
    mainSign.position.set(0, 9.65, 40.46);
    mainSign.rotation.y = Math.PI;
    g.add(mainSign);

    // White horizontal louvers & turquoise diamond emblem at y = 11.4m
    for (const ly of [10.85, 11.15, 11.45, 11.75]) {
      g.add(box([7.8, 0.08, 0.24], "#edf2f5", [0, ly, 40.42]));
    }
    const emblem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.78, 0),
      mat("#2ba0b0", 0.35, 0.2),
    );
    emblem.scale.set(1, 1, 0.25);
    emblem.position.set(0, 11.3, 40.28);
    g.add(emblem);

    // Deep Overhanging White Soffit Roof + Central Triangular Gable + Red Hip Roof
    g.add(
      box([21.2, 0.38, 23.6], "#f5f7f8", [0, 12.75, 51.2]),
      box([6.8, 0.28, 1.2], "#ffffff", [0, 13.25, 39.7]),
    );
    const gable = new THREE.Mesh(
      new THREE.ConeGeometry(3.8, 1.5, 4),
      whiteMat,
    );
    gable.rotation.y = Math.PI / 4;
    gable.scale.set(1.3, 1, 0.3);
    gable.position.set(0, 13.55, 39.8);
    const centerRoof = new THREE.Mesh(
      new THREE.ConeGeometry(13.5, 2.7, 4),
      roofMat,
    );
    centerRoof.rotation.y = Math.PI / 4;
    centerRoof.scale.set(1.05, 1, 1.1);
    centerRoof.position.set(0, 14.2, 51.2);
    centerRoof.castShadow = true;
    g.add(gable, centerRoof);

    // Entrance Canopy Portico (z: 35.8..40.6, matching red-tiled porch & Vietnam flag in photo!)
    g.add(
      box([6.4, 0.45, 4.8], "#d8d4ca", [0, 0.22, 38.2]),
      box([7.2, 0.22, 1.2], "#d2cec4", [0, 0.11, 35.4]),
    );
    for (const px of [-2.8, 2.8]) {
      for (const pz of [36.2, 39.8]) {
        g.add(
          box([0.55, 1.0, 0.55], "#a34a43", [px, 0.9, pz]),
          box([0.42, 2.6, 0.42], "#f5f7f8", [px, 2.55, pz]),
        );
      }
    }
    const porchRoof = new THREE.Mesh(
      new THREE.ConeGeometry(4.8, 1.45, 4),
      mat("#a8383b", 0.58),
    );
    porchRoof.rotation.y = Math.PI / 4;
    porchRoof.scale.set(1.12, 1, 0.88);
    porchRoof.position.set(0, 4.55, 38.0);
    porchRoof.castShadow = true;
    g.add(
      box([7.2, 0.24, 5.4], "#f4f6f7", [0, 3.85, 38.0]),
      porchRoof,
    );

    // Flagpole rising from entrance porch + animated waving Vietnam flag
    const flagTex = createVietnamFlagTexture();
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.06, 5.6, 8),
      mat("#dce2e6", 0.28, 0.8),
    );
    pole.position.set(0, 7.0, 36.6);
    const flagGeo = new THREE.PlaneGeometry(1.65, 1.1, 12, 6);
    flagGeo.translate(0.825, 0, 0);
    const basePos = new Float32Array(flagGeo.attributes.position.array);
    const flagMesh = new THREE.Mesh(
      flagGeo,
      new THREE.MeshStandardMaterial({
        map: flagTex,
        side: THREE.DoubleSide,
        roughness: 0.6,
      }),
    );
    flagMesh.position.set(0.04, 9.2, 36.6);
    flagMesh.userData.basePos = basePos;
    g.add(pole, flagMesh);
    this.flags.push(flagMesh);
    this.animatedObjects.push(flagMesh);

    // Left-Wing Motorbike Awning & Notice Boards (matching left side of photo!)
    const shelter = createMotorbikeShelter();
    shelter.position.set(-20.2, 0, 41.6);
    g.add(shelter);

    // Right-Wing Blue Notice Board
    g.add(box([2.2, 2.6, 0.25], "#1d4f82", [23.8, 1.6, 42.6]));

    this.campusGroup.add(g);
    this.world.cameraObstacles.push(centerBody);

    // Solid zones for riding collision around main building
    this.solidZones.push(
      { kind: "box", minS: -32.8, maxS: 23.8, minF: 36.0, maxF: 61.8 },
      { kind: "box", minS: -39.5, maxS: -13.5, minF: 57.0, maxF: 97.5 },
    );
  }

  registerInteractiveRide({
    id,
    title,
    subtitle,
    icon = "🎡",
    type,
    seatAnchor,
    npcToHide = null,
    standS,
    standF,
    exitHeadingLocal = 0,
    maxDist = 4.6,
    lockCameraYaw = false,
    cameraDist = 5.4,
    cameraHeight = 2.2,
    standPose = false,
  }) {
    if (!seatAnchor) return null;
    const entry = {
      id,
      title,
      subtitle: subtitle || "Nhấn G để lên chơi · Esc để xuống",
      icon,
      type,
      seatAnchor,
      npcToHide,
      standS,
      standF,
      exitHeadingLocal,
      maxDist,
      lockCameraYaw,
      cameraDist,
      cameraHeight,
      standPose,
      getStandWorld: () => this.toWorld(standS, standF),
      getExitHeadingWorld: () => this.frame.ry + exitHeadingLocal,
    };
    this.interactiveRides.push(entry);
    return entry;
  }

  buildAmusementZones() {
    // 1. TÀU LƯỢN SIÊU TỐC MINI (Back-East Amusement Zone: side = +11.0, fwd = 117.5)
    const coaster = createHeroRollerCoaster();
    coaster.group.position.set(11.0, 0.2, 117.5);
    const coasterLeadKids = [];
    coaster.cars.forEach((car, idx) => {
      const child = createChildNpc({
        index: idx + 1,
        seated: true,
        seatTopY: 0.52,
        armRaise: -2.25,
      });
      child.userData.playAnim = "wave";
      child.userData.phase = idx * 0.9;
      car.add(child);
      this.playingChildren.push(child);
      coasterLeadKids.push(child);
    });
    this.campusGroup.add(coaster.group);
    this.rollerCoasters.push(coaster);
    this.animatedObjects.push(...coaster.cars);
    this.solidZones.push({
      kind: "box",
      minS: 28.2,
      maxS: 33.2,
      minF: 112.5,
      maxF: 122.5,
    });
    for (const [px, pz] of coaster.pillarCoords || []) {
      this.solidZones.push({
        kind: "circle",
        side: 11.0 + px,
        fwd: 117.5 + pz,
        radius: 0.85,
      });
    }
    this.registerInteractiveRide({
      id: "youth-roller-coaster",
      title: "Tàu lượn siêu tốc mini",
      subtitle: "Ngồi toa đầu lướt vòng ray trên cao quanh sân chơi",
      icon: "🎢",
      type: "rollercoaster",
      seatAnchor: coaster.seatAnchor,
      npcToHide: coasterLeadKids[0],
      standS: 26.6,
      standF: 117.5,
      exitHeadingLocal: -Math.PI / 2,
      maxDist: 6.0,
      cameraDist: 6.2,
      cameraHeight: 2.35,
    });

    // 2. KHU LÁI XE Ô TÔ THIẾU NHI (East-Side Driving Circuit: side = +24.2, fwd = 78.0)
    const carTrack = createHeroKiddieCarTrack();
    carTrack.group.position.set(24.2, 0.2, 78.0);
    carTrack.group.scale.set(0.84, 1, 1.0);
    const trackKids = [];
    carTrack.cars.forEach((car, idx) => {
      const child = createChildNpc({
        index: idx + 3,
        seated: true,
        seatTopY: 0.42,
        armRaise: -0.95,
      });
      child.userData.playAnim = "ride-sway";
      child.userData.phase = idx * 1.2;
      car.add(child);
      this.playingChildren.push(child);
      trackKids.push(child);
    });
    this.campusGroup.add(carTrack.group);
    this.carTracks.push(carTrack);
    this.animatedObjects.push(...carTrack.cars);
    this.solidZones.push({
      kind: "ellipse",
      side: 24.2,
      fwd: 78.0,
      rx: 9.5,
      rf: 19.0,
    });
    this.registerInteractiveRide({
      id: "youth-kiddie-car-track",
      title: "Đường đua Ô tô Thiếu nhi",
      subtitle: "Ngồi vào ô tô mini dạo quanh đường đua bầu dục",
      icon: "🏎️",
      type: "kiddie-cars",
      seatAnchor: carTrack.seatAnchor,
      npcToHide: trackKids[0],
      standS: 13.6,
      standF: 78.0,
      exitHeadingLocal: -Math.PI / 2,
      maxDist: 5.8,
      cameraDist: 5.0,
      cameraHeight: 2.0,
    });

    // 3. TỔ HỢP CẦU TRƯỢT ĐA SẮC (Back-Center Adventure Slides: side = -23.5, fwd = 117.0)
    const slideTower = createHeroSlideTower();
    slideTower.group.position.set(-23.5, 0.2, 117.0);
    const towerKids = [
      { pos: [-2.2, 2.88, -0.4], yaw: 0.1, anim: "wave", idx: 0 },
      { pos: [-2.2, 0.12, 5.5], yaw: Math.PI, anim: "jump", idx: 1 },
      { pos: [1.5, 0.12, 5.2], yaw: -0.6, anim: "wave", idx: 4 },
    ];
    for (const spec of towerKids) {
      const child = createChildNpc({ index: spec.idx });
      child.position.set(...spec.pos);
      child.rotation.y = spec.yaw;
      child.userData.baseY = spec.pos[1];
      child.userData.playAnim = spec.anim;
      child.userData.phase = spec.idx * 1.3;
      slideTower.group.add(child);
      this.playingChildren.push(child);
    }
    this.campusGroup.add(slideTower.group);
    this.equipment.push(slideTower);
    this.animatedObjects.push(slideTower.group);
    this.solidZones.push({
      kind: "box",
      minS: -31.7,
      maxS: -15.3,
      minF: 109.8,
      maxF: 124.2,
    });
    this.registerInteractiveRide({
      id: "youth-multi-slide",
      title: "Tổ hợp Cầu trượt Đa sắc",
      subtitle: "Leo tháp và trượt sóng xuống sân đệm êm ái",
      icon: "🛝",
      type: "slide",
      seatAnchor: slideTower.seatAnchor,
      standS: -23.5,
      standF: 109.0,
      exitHeadingLocal: Math.PI,
      maxDist: 7.0,
      lockCameraYaw: true,
      cameraDist: 6.0,
      cameraHeight: 2.3,
    });

    // 4. BÃI CÁ LẮC LÒ XO (West-Side Zone: side = -55.5, fwd = 86.0)
    const fishSpecs = [
      [-60.5, 79.5, "#ff6a2e", "#ffd542", 0.0, 0.4, true],
      [-54.5, 79.5, "#239be2", "#b8e6ff", 1.1, -0.3, false],
      [-49.0, 82.0, "#f6b728", "#ffea85", 2.2, 0.2, true],
      [-61.5, 89.0, "#ef5d94", "#ffd1e3", 3.3, -0.5, true],
      [-55.5, 91.5, "#2db8a0", "#b8f5e8", 4.1, 0.1, false],
      [-49.5, 91.0, "#8866dd", "#dfd1ff", 5.0, -0.2, true],
    ];
    fishSpecs.forEach(([fx, fz, col, acc, phase, yaw, hasChild], idx) => {
      const fish = createSpringFishRider(col, acc, phase);
      fish.group.position.set(fx, 0.2, fz);
      fish.group.rotation.y = yaw;
      let fishChild = null;
      if (hasChild) {
        fishChild = createChildNpc({
          index: idx + 2,
          seated: true,
          seatTopY: 0.78,
          armRaise: -0.95,
        });
        fishChild.position.set(0, 0, 0.05);
        fishChild.userData.playAnim = "ride-sway";
        fishChild.userData.phase = phase;
        fish.rider.add(fishChild);
        this.playingChildren.push(fishChild);
      }
      this.campusGroup.add(fish.group);
      this.rockingFish.push(fish.rider);
      this.animatedObjects.push(fish.rider);
      this.solidZones.push({ kind: "circle", side: fx, fwd: fz, radius: 1.55 });
      this.registerInteractiveRide({
        id: `youth-spring-fish-${idx + 1}`,
        title: `Cá lắc lò xo #${idx + 1}`,
        subtitle: "Nhún lắc bập bênh trên lưng chú cá lò xo vui nhộn",
        icon: "🐠",
        type: "rocking-fish",
        seatAnchor: fish.seatAnchor,
        npcToHide: fishChild,
        standS: fx,
        standF: fz - 2.2,
        exitHeadingLocal: yaw,
        maxDist: 3.8,
        lockCameraYaw: true,
        cameraDist: 4.2,
        cameraHeight: 1.9,
      });
    });

    // 5. ĐU QUAY NGỰA GỖ HOÀNG GIA (West-Back Corner: side = -56.0, fwd = 118.0)
    const carousel = createHeroCarousel();
    carousel.group.position.set(-56.0, 0.2, 118.0);
    this.campusGroup.add(carousel.group);
    this.equipment.push(carousel);
    this.carousels.push(carousel);
    this.animatedObjects.push(carousel.group);
    this.playingChildren.push(...carousel.riders);
    this.solidZones.push({ kind: "circle", side: -56.0, fwd: 118.0, radius: 6.45 });
    this.registerInteractiveRide({
      id: "youth-carnival-carousel",
      title: "Đu quay Ngựa gỗ Hoàng gia",
      subtitle: "Cưỡi ngựa gỗ nhún nhịp theo vòng quay rực rỡ",
      icon: "🎠",
      type: "carousel",
      seatAnchor: carousel.seatAnchor,
      standS: -56.0,
      standF: 110.8,
      exitHeadingLocal: Math.PI,
      maxDist: 7.8,
      cameraDist: 6.2,
      cameraHeight: 2.3,
    });

    // 6. ĐU QUAY MÂM XOAY CON THÚ (Central Courtyard North-West: side = -4.5, fwd = 73.0)
    const animalRound = createAnimalMerryGoRound();
    animalRound.group.position.set(-4.5, 0.2, 73.0);
    this.campusGroup.add(animalRound.group);
    this.equipment.push(animalRound);
    this.carousels.push(animalRound);
    this.animatedObjects.push(animalRound.group);
    this.playingChildren.push(...animalRound.riders);
    this.solidZones.push({ kind: "circle", side: -4.5, fwd: 73.0, radius: 3.35 });
    this.registerInteractiveRide({
      id: "youth-animal-merry-go-round",
      title: "Đu quay Mâm xoay Con thú",
      subtitle: "Ngồi thú cưng xoay tròn giữa sân chơi trung tâm",
      icon: "🐴",
      type: "merry-go-round",
      seatAnchor: animalRound.seatAnchor,
      standS: -4.5,
      standF: 77.6,
      exitHeadingLocal: 0,
      maxDist: 4.8,
      cameraDist: 5.0,
      cameraHeight: 2.1,
    });

    // 7. ĐU QUAY QUẢ CẦU / LỒNG XOAY (Central Courtyard North-East: side = +6.5, fwd = 73.5)
    const globeCarousel = createGlobeCageCarousel();
    globeCarousel.group.position.set(6.5, 0.2, 73.5);
    this.campusGroup.add(globeCarousel.group);
    this.equipment.push(globeCarousel);
    this.carousels.push(globeCarousel);
    this.animatedObjects.push(globeCarousel.group);
    this.playingChildren.push(...globeCarousel.riders);
    this.solidZones.push({ kind: "circle", side: 6.5, fwd: 73.5, radius: 2.85 });
    this.registerInteractiveRide({
      id: "youth-globe-carousel",
      title: "Đu quay Quả cầu Xoay",
      subtitle: "Ngồi trong lồng quả cầu xanh xoay tròn cùng các bạn",
      icon: "🌐",
      type: "globe-carousel",
      seatAnchor: globeCarousel.seatAnchor,
      standS: 6.5,
      standF: 77.6,
      exitHeadingLocal: 0,
      maxDist: 4.5,
      cameraDist: 4.8,
      cameraHeight: 2.0,
    });

    // 8. ĐU QUAY ĐỨNG MẶT TRỜI MINI (Central Courtyard South-East: side = +2.0, fwd = 86.5)
    const ferris = createMiniFerrisWheel();
    ferris.group.position.set(2.0, 0.2, 86.5);
    this.campusGroup.add(ferris.group);
    this.equipment.push(ferris);
    this.ferrisWheels.push(ferris);
    this.animatedObjects.push(ferris.group);
    this.playingChildren.push(...ferris.riders);
    this.solidZones.push({ kind: "circle", side: 2.0, fwd: 86.5, radius: 3.75 });
    this.registerInteractiveRide({
      id: "youth-mini-ferris-wheel",
      title: "Đu quay Mặt Trời Mini",
      subtitle: "Ngồi cabin ngắm toàn cảnh Trung tâm Thanh Thiếu Nhi từ trên cao",
      icon: "🎡",
      type: "ferris-wheel",
      seatAnchor: ferris.seatAnchor,
      standS: 2.0,
      standF: 82.0,
      exitHeadingLocal: Math.PI,
      maxDist: 5.0,
      lockCameraYaw: true,
      cameraDist: 6.0,
      cameraHeight: 2.1,
    });

    // 9. VÒM LEO TRÈO CẦU VỒNG (Central Courtyard South-West: side = -7.5, fwd = 86.5)
    const dome = createClimbingDome();
    dome.group.position.set(-7.5, 0.2, 86.5);
    this.campusGroup.add(dome.group);
    this.equipment.push(dome);
    this.animatedObjects.push(dome.group);
    this.playingChildren.push(...dome.riders);
    this.solidZones.push({ kind: "circle", side: -7.5, fwd: 86.5, radius: 3.2 });
    this.registerInteractiveRide({
      id: "youth-climbing-dome",
      title: "Vòm leo trèo Cầu vồng",
      subtitle: "Leo lên đỉnh vòm sắc màu nhìn ngắm công viên",
      icon: "🌈",
      type: "climbing-dome",
      seatAnchor: dome.seatAnchor,
      standS: -7.5,
      standF: 82.2,
      exitHeadingLocal: Math.PI,
      maxDist: 4.7,
      lockCameraYaw: true,
      cameraDist: 4.9,
      cameraHeight: 2.0,
    });

    // 10. KHU BẠT NHÚN LÒ XO SẮC MÀU (West Front Lawn: side = -43.0, fwd = 24.0 & -46.8, 28.2)
    [
      [-43.0, 24.0, "#2d9cdb", 1],
      [-46.8, 28.2, "#ef5b47", 6],
    ].forEach(([tx, tz, col, idx], tIdx) => {
      const tramp = createTrampoline(col, idx);
      tramp.group.position.set(tx, 0.2, tz);
      this.campusGroup.add(tramp.group);
      this.equipment.push(tramp);
      this.animatedObjects.push(tramp.group);
      this.playingChildren.push(...tramp.riders);
      this.solidZones.push({ kind: "circle", side: tx, fwd: tz, radius: 2.35 });
      this.registerInteractiveRide({
        id: `youth-trampoline-${tIdx + 1}`,
        title: `Bạt nhún lò xo #${tIdx + 1}`,
        subtitle: "Nhảy bật nhún cao trên mặt đệm lò xo êm ái",
        icon: "🤸",
        type: "trampoline",
        seatAnchor: tramp.seatAnchor,
        standS: tx + 3.05,
        standF: tz,
        exitHeadingLocal: Math.PI / 2,
        maxDist: 4.2,
        lockCameraYaw: true,
        standPose: true,
        cameraDist: 4.6,
        cameraHeight: 2.0,
      });
    });

    // 11. CỐC XOAY SẮC MÀU (West Mid Lawn: side = -54.5, fwd = 70.5)
    const teacup = createTeacupWhirl();
    teacup.group.position.set(-54.5, 0.2, 70.5);
    this.campusGroup.add(teacup.group);
    this.equipment.push(teacup);
    this.carousels.push(teacup);
    this.animatedObjects.push(teacup.group);
    this.playingChildren.push(...teacup.riders);
    this.solidZones.push({ kind: "circle", side: -54.5, fwd: 70.5, radius: 2.5 });
    this.registerInteractiveRide({
      id: "youth-teacup-whirl",
      title: "Cốc xoay Sắc màu",
      subtitle: "Ngồi trong cốc lớn xoay tít cùng bạn bè",
      icon: "🫖",
      type: "teacup",
      seatAnchor: teacup.seatAnchor,
      standS: -51.2,
      standF: 70.5,
      exitHeadingLocal: Math.PI / 2,
      maxDist: 4.2,
      cameraDist: 4.8,
      cameraHeight: 2.0,
    });

    // 12. XÍCH ĐU, BẬP BÊNH & SÂN CÁT (West Front & Mid Lawns)
    const swing1 = createSwingEquipment();
    swing1.group.position.set(-48.0, 0.2, 52.0);
    swing1.group.rotation.y = 0.25;
    this.campusGroup.add(swing1.group);
    this.equipment.push(swing1);
    this.animatedObjects.push(swing1.group);
    this.playingChildren.push(...swing1.riders);
    this.solidZones.push({
      kind: "obb",
      side: -48.0,
      fwd: 52.0,
      halfS: 2.65,
      halfF: 1.75,
      yaw: 0.25,
    });
    this.registerInteractiveRide({
      id: "youth-swing-1",
      title: "Xích đu đôi #1",
      subtitle: "Ngồi xích đu đung đưa đón gió mát sân vườn",
      icon: "🪁",
      type: "swings",
      seatAnchor: swing1.seatAnchor,
      npcToHide: swing1.npcToHide,
      standS: -44.4,
      standF: 52.0,
      exitHeadingLocal: Math.PI / 2,
      maxDist: 4.4,
      lockCameraYaw: true,
      cameraDist: 4.8,
      cameraHeight: 2.0,
    });

    const swing2 = createSwingEquipment();
    swing2.group.position.set(-52.5, 0.2, 61.0);
    swing2.group.rotation.y = -0.2;
    this.campusGroup.add(swing2.group);
    this.equipment.push(swing2);
    this.animatedObjects.push(swing2.group);
    this.playingChildren.push(...swing2.riders);
    this.solidZones.push({
      kind: "obb",
      side: -52.5,
      fwd: 61.0,
      halfS: 2.65,
      halfF: 1.75,
      yaw: -0.2,
    });
    this.registerInteractiveRide({
      id: "youth-swing-2",
      title: "Xích đu đôi #2",
      subtitle: "Đung đưa thật cao trên chiếc xích đu đôi",
      icon: "🪁",
      type: "swings",
      seatAnchor: swing2.seatAnchor,
      npcToHide: swing2.npcToHide,
      standS: -49.0,
      standF: 61.0,
      exitHeadingLocal: Math.PI / 2,
      maxDist: 4.4,
      lockCameraYaw: true,
      cameraDist: 4.8,
      cameraHeight: 2.0,
    });

    const seesaw1 = createSeesawEquipment();
    seesaw1.group.position.set(-44.0, 0.2, 70.0);
    this.campusGroup.add(seesaw1.group);
    this.equipment.push(seesaw1);
    this.animatedObjects.push(seesaw1.group);
    this.playingChildren.push(...seesaw1.riders);
    this.solidZones.push({
      kind: "obb",
      side: -44.0,
      fwd: 70.0,
      halfS: 2.85,
      halfF: 1.15,
      yaw: 0,
    });
    this.registerInteractiveRide({
      id: "youth-seesaw-1",
      title: "Bập bênh Đôi #1",
      subtitle: "Chơi bập bênh nhún nhịp lên xuống cùng bạn",
      icon: "⚖️",
      type: "seesaw",
      seatAnchor: seesaw1.seatAnchor,
      npcToHide: seesaw1.npcToHide,
      standS: -41.0,
      standF: 68.1,
      exitHeadingLocal: 0,
      maxDist: 4.4,
      lockCameraYaw: true,
      cameraDist: 4.8,
      cameraHeight: 1.9,
    });

    const seesaw2 = createSeesawEquipment();
    seesaw2.group.position.set(-68.5, 0.2, 128.0);
    seesaw2.group.rotation.y = 0.6;
    this.campusGroup.add(seesaw2.group);
    this.equipment.push(seesaw2);
    this.animatedObjects.push(seesaw2.group);
    this.playingChildren.push(...seesaw2.riders);
    this.solidZones.push({
      kind: "obb",
      side: -68.5,
      fwd: 128.0,
      halfS: 2.85,
      halfF: 1.15,
      yaw: 0.6,
    });
    this.registerInteractiveRide({
      id: "youth-seesaw-2",
      title: "Bập bênh Đôi #2",
      subtitle: "Nhún bập bênh góc sân vườn sau Nhà Thiếu Nhi",
      icon: "⚖️",
      type: "seesaw",
      seatAnchor: seesaw2.seatAnchor,
      npcToHide: seesaw2.npcToHide,
      standS: -64.8,
      standF: 128.0,
      exitHeadingLocal: Math.PI / 2,
      maxDist: 4.6,
      lockCameraYaw: true,
      cameraDist: 4.8,
      cameraHeight: 1.9,
    });

    const sandbox = createSandboxEquipment();
    sandbox.group.position.set(-46.0, 0.2, 36.0);
    this.campusGroup.add(sandbox.group);
    this.equipment.push(sandbox);
    this.animatedObjects.push(sandbox.group);
    this.playingChildren.push(...sandbox.riders);
    this.solidZones.push({ kind: "circle", side: -46.0, fwd: 36.0, radius: 3.75 });
    this.registerInteractiveRide({
      id: "youth-sandbox",
      title: "Bãi cát Xếp lâu đài",
      subtitle: "Ngồi chơi xây lâu đài cát cùng các bạn nhỏ",
      icon: "🏰",
      type: "sandbox",
      seatAnchor: sandbox.seatAnchor,
      standS: -41.5,
      standF: 36.0,
      exitHeadingLocal: Math.PI / 2,
      maxDist: 4.8,
      lockCameraYaw: true,
      cameraDist: 4.6,
      cameraHeight: 1.95,
    });

    // 13. KHU VUI CHƠI CÔNG VIÊN & ĐU QUAY MẶT TRƯỚC (Dọc mặt tiền Lê Lợi dễ quan sát ngay từ ngoài đường)
    // 13a. Đu quay ngựa gỗ mặt trước bên trái (side = -38.5, fwd = 15.0)
    const frontCarousel = createHeroCarousel();
    frontCarousel.group.name = "youth-front-carnival-carousel";
    frontCarousel.group.scale.setScalar(0.78);
    frontCarousel.group.position.set(-38.5, 0.2, 15.0);
    this.campusGroup.add(frontCarousel.group);
    this.equipment.push(frontCarousel);
    this.carousels.push(frontCarousel);
    this.animatedObjects.push(frontCarousel.group);
    this.playingChildren.push(...frontCarousel.riders);
    this.solidZones.push({ kind: "circle", side: -38.5, fwd: 15.0, radius: 5.15 });
    this.registerInteractiveRide({
      id: "youth-front-carnival-carousel",
      title: "Đu quay Ngựa gỗ (Sân trước)",
      subtitle: "Lên lưng ngựa gỗ rực rỡ ngay khu vui chơi mặt tiền",
      icon: "🎠",
      type: "carousel",
      seatAnchor: frontCarousel.seatAnchor,
      standS: -32.6,
      standF: 15.0,
      exitHeadingLocal: Math.PI / 2,
      maxDist: 6.2,
      cameraDist: 5.6,
      cameraHeight: 2.2,
    });

    // 13b. Đu quay ghế bay sắc màu mặt trước bên phải (side = +13.5, fwd = 8.8)
    const frontChairSwing = createChairSwingCarousel();
    frontChairSwing.group.position.set(13.5, 0.22, 8.8);
    this.campusGroup.add(frontChairSwing.group);
    this.equipment.push(frontChairSwing);
    this.carousels.push(frontChairSwing);
    this.animatedObjects.push(frontChairSwing.group);
    this.playingChildren.push(...frontChairSwing.riders);
    this.solidZones.push({ kind: "circle", side: 13.5, fwd: 8.8, radius: 3.95 });
    this.registerInteractiveRide({
      id: "youth-front-chair-swing",
      title: "Đu quay Ghế bay Sắc màu",
      subtitle: "Ngồi ghế treo bay lượn vòng tròn giữa tán dù rực rỡ",
      icon: "🎈",
      type: "chair-swing",
      seatAnchor: frontChairSwing.seatAnchor,
      standS: 8.8,
      standF: 8.8,
      exitHeadingLocal: -Math.PI / 2,
      maxDist: 5.2,
      cameraDist: 5.4,
      cameraHeight: 2.1,
    });

    // 13c. Đu quay đứng Mặt Trời mặt trước bên phải (side = +24.5, fwd = 19.8)
    const frontFerris = createMiniFerrisWheel();
    frontFerris.group.name = "youth-front-ferris-wheel";
    frontFerris.group.position.set(24.5, 0.22, 19.8);
    frontFerris.group.rotation.y = -0.35;
    this.campusGroup.add(frontFerris.group);
    this.equipment.push(frontFerris);
    this.ferrisWheels.push(frontFerris);
    this.animatedObjects.push(frontFerris.group);
    this.playingChildren.push(...frontFerris.riders);
    this.solidZones.push({ kind: "circle", side: 24.5, fwd: 19.8, radius: 3.75 });
    this.registerInteractiveRide({
      id: "youth-front-ferris-wheel",
      title: "Đu quay Mặt Trời (Sân trước)",
      subtitle: "Ngắm đường Lê Lợi và dòng sông Hương từ cabin trên cao",
      icon: "🎡",
      type: "ferris-wheel",
      seatAnchor: frontFerris.seatAnchor,
      standS: 20.0,
      standF: 19.8,
      exitHeadingLocal: -Math.PI / 2,
      maxDist: 5.1,
      lockCameraYaw: true,
      cameraDist: 6.0,
      cameraHeight: 2.1,
    });

    // 13d. Đu quay quả cầu xoay mặt trước bên trái (side = -20.2, fwd = 8.2)
    const frontGlobe = createGlobeCageCarousel();
    frontGlobe.group.name = "youth-front-globe-carousel";
    frontGlobe.group.position.set(-20.2, 0.22, 8.2);
    this.campusGroup.add(frontGlobe.group);
    this.equipment.push(frontGlobe);
    this.carousels.push(frontGlobe);
    this.animatedObjects.push(frontGlobe.group);
    this.playingChildren.push(...frontGlobe.riders);
    this.solidZones.push({ kind: "circle", side: -20.2, fwd: 8.2, radius: 2.85 });
    this.registerInteractiveRide({
      id: "youth-front-globe-carousel",
      title: "Đu quay Quả cầu (Sân trước)",
      subtitle: "Xoay vòng cùng lồng quả cầu xanh trên sân gạch",
      icon: "🌐",
      type: "globe-carousel",
      seatAnchor: frontGlobe.seatAnchor,
      standS: -16.6,
      standF: 8.2,
      exitHeadingLocal: Math.PI / 2,
      maxDist: 4.2,
      cameraDist: 4.8,
      cameraHeight: 2.0,
    });

    // 13e. Đu quay mâm xoay con thú mặt trước (side = -25.8, fwd = 30.8)
    const frontAnimal = createAnimalMerryGoRound();
    frontAnimal.group.name = "youth-front-animal-merry-go-round";
    frontAnimal.group.position.set(-25.8, 0.22, 30.8);
    this.campusGroup.add(frontAnimal.group);
    this.equipment.push(frontAnimal);
    this.carousels.push(frontAnimal);
    this.animatedObjects.push(frontAnimal.group);
    this.playingChildren.push(...frontAnimal.riders);
    this.solidZones.push({ kind: "circle", side: -25.8, fwd: 30.8, radius: 3.3 });
    this.registerInteractiveRide({
      id: "youth-front-animal-merry-go-round",
      title: "Mâm xoay Con thú (Sân trước)",
      subtitle: "Cưỡi cá ngựa & thú bông xoay tròn trước Nhà Thiếu Nhi",
      icon: "🐴",
      type: "merry-go-round",
      seatAnchor: frontAnimal.seatAnchor,
      standS: -21.8,
      standF: 30.8,
      exitHeadingLocal: Math.PI / 2,
      maxDist: 4.7,
      cameraDist: 5.0,
      cameraHeight: 2.05,
    });

    // 13f. Cốc xoay sắc màu mặt trước (side = +15.0, fwd = 32.8)
    const frontTeacup = createTeacupWhirl();
    frontTeacup.group.name = "youth-front-teacup-whirl";
    frontTeacup.group.position.set(15.0, 0.22, 32.8);
    this.campusGroup.add(frontTeacup.group);
    this.equipment.push(frontTeacup);
    this.carousels.push(frontTeacup);
    this.animatedObjects.push(frontTeacup.group);
    this.playingChildren.push(...frontTeacup.riders);
    this.solidZones.push({ kind: "circle", side: 15.0, fwd: 32.8, radius: 2.5 });
    this.registerInteractiveRide({
      id: "youth-front-teacup-whirl",
      title: "Cốc xoay Sắc màu (Sân trước)",
      subtitle: "Ngồi trong chiếc cốc xoay tròn trên sân trước",
      icon: "🫖",
      type: "teacup",
      seatAnchor: frontTeacup.seatAnchor,
      standS: 15.0,
      standF: 29.5,
      exitHeadingLocal: Math.PI,
      maxDist: 4.2,
      cameraDist: 4.8,
      cameraHeight: 2.0,
    });

    // 13g. Xích đu đôi, Bập bênh & Cầu trượt mini mặt trước
    const frontSwings = createSwingEquipment();
    frontSwings.group.name = "youth-front-swings";
    frontSwings.group.position.set(-38.0, 0.2, 33.0);
    frontSwings.group.rotation.y = 0.22;
    this.campusGroup.add(frontSwings.group);
    this.equipment.push(frontSwings);
    this.animatedObjects.push(frontSwings.group);
    this.playingChildren.push(...frontSwings.riders);
    this.solidZones.push({ kind: "circle", side: -38.0, fwd: 33.0, radius: 2.95 });
    this.registerInteractiveRide({
      id: "youth-front-swings",
      title: "Xích đu đôi (Sân trước)",
      subtitle: "Đung đưa trên chiếc xích đu cạnh bãi cỏ trước",
      icon: "🪁",
      type: "swings",
      seatAnchor: frontSwings.seatAnchor,
      npcToHide: frontSwings.npcToHide,
      standS: -34.2,
      standF: 33.0,
      exitHeadingLocal: Math.PI / 2,
      maxDist: 4.4,
      lockCameraYaw: true,
      cameraDist: 4.8,
      cameraHeight: 2.0,
    });

    const frontSeesaw = createSeesawEquipment();
    frontSeesaw.group.name = "youth-front-seesaw";
    frontSeesaw.group.position.set(-14.2, 0.22, 32.5);
    frontSeesaw.group.rotation.y = -0.15;
    this.campusGroup.add(frontSeesaw.group);
    this.equipment.push(frontSeesaw);
    this.animatedObjects.push(frontSeesaw.group);
    this.playingChildren.push(...frontSeesaw.riders);
    this.solidZones.push({ kind: "circle", side: -14.2, fwd: 32.5, radius: 2.85 });
    this.registerInteractiveRide({
      id: "youth-front-seesaw",
      title: "Bập bênh Đôi (Sân trước)",
      subtitle: "Nhún bập bênh trước sảnh Nhà Thiếu Nhi",
      icon: "⚖️",
      type: "seesaw",
      seatAnchor: frontSeesaw.seatAnchor,
      npcToHide: frontSeesaw.npcToHide,
      standS: -14.2,
      standF: 29.0,
      exitHeadingLocal: Math.PI,
      maxDist: 4.3,
      lockCameraYaw: true,
      cameraDist: 4.8,
      cameraHeight: 1.9,
    });

    const frontSlide = createCompactParkSlide();
    frontSlide.group.position.set(26.8, 0.2, 35.8);
    frontSlide.group.rotation.y = -0.35;
    this.campusGroup.add(frontSlide.group);
    this.equipment.push(frontSlide);
    this.animatedObjects.push(frontSlide.group);
    this.playingChildren.push(...frontSlide.riders);
    this.solidZones.push({ kind: "circle", side: 26.8, fwd: 35.8, radius: 3.25 });
    this.registerInteractiveRide({
      id: "youth-front-slide",
      title: "Cầu trượt Thiếu nhi (Sân trước)",
      subtitle: "Trượt máng cầu vồng xuống thảm cỏ êm ái",
      icon: "🛝",
      type: "slide",
      seatAnchor: frontSlide.seatAnchor,
      standS: 26.8,
      standF: 31.5,
      exitHeadingLocal: Math.PI,
      maxDist: 5.0,
      lockCameraYaw: true,
      cameraDist: 4.8,
      cameraHeight: 2.0,
    });

    // 13h. Cá lắc lò xo mặt trước
    const frontFishSpecs = [
      [-33.8, 5.2, 0.22, "#ff6a2e", "#ffd542", 0.5, 0.3],
      [27.8, 5.8, 0.2, "#239be2", "#b8e6ff", 2.0, -0.35],
      [21.5, 34.5, 0.22, "#ef5d94", "#ffd1e3", 3.6, -0.2],
    ];
    frontFishSpecs.forEach(([fx, fz, fy, col, acc, phase, yaw], idx) => {
      const fish = createSpringFishRider(col, acc, phase);
      fish.group.position.set(fx, fy, fz);
      fish.group.rotation.y = yaw;
      fish.rider.userData.baseY = 0.66;
      const child = createChildNpc({
        index: idx + 1,
        seated: true,
        seatTopY: 0.78,
        armRaise: -0.95,
      });
      child.position.set(0, 0, 0.05);
      child.userData.playAnim = "ride-sway";
      child.userData.phase = phase;
      fish.rider.add(child);
      this.playingChildren.push(child);
      this.campusGroup.add(fish.group);
      this.rockingFish.push(fish.rider);
      this.animatedObjects.push(fish.rider);
      this.solidZones.push({ kind: "circle", side: fx, fwd: fz, radius: 1.55 });
      this.registerInteractiveRide({
        id: `youth-front-spring-fish-${idx + 1}`,
        title: `Cá lắc lò xo Sân trước #${idx + 1}`,
        subtitle: "Nhún lắc cùng chú cá lò xo rực rỡ mặt tiền",
        icon: "🐠",
        type: "rocking-fish",
        seatAnchor: fish.seatAnchor,
        npcToHide: child,
        standS: fx,
        standF: idx === 2 ? fz - 2.2 : fz + 2.2,
        exitHeadingLocal: yaw,
        maxDist: 3.8,
        lockCameraYaw: true,
        cameraDist: 4.2,
        cameraHeight: 1.9,
      });
    });

    // 13i. CÁ LẮC ĐỒNG HỒ QUẢ LẮC BIÊN ĐỘ 180° (Front Brick Courtyard: side = +2.8, fwd = 30.8)
    const pendulumFish = createPendulumFishRide(0.25);
    pendulumFish.group.position.set(2.8, 0.22, 30.8);
    this.campusGroup.add(pendulumFish.group);
    this.equipment.push(pendulumFish);
    this.pendulumFishes.push(pendulumFish);
    this.animatedObjects.push(pendulumFish.group);
    this.playingChildren.push(...pendulumFish.riders);
    this.solidZones.push({ kind: "circle", side: 2.8, fwd: 30.8, radius: 3.55 });
    this.registerInteractiveRide({
      id: "youth-pendulum-fish",
      title: "Cá lắc Đồng hồ Quả lắc 180°",
      subtitle: "Ngồi trên chú cá khổng lồ đánh võng biên độ 180° như quả lắc đồng hồ",
      icon: "🕰️",
      type: "pendulum-fish",
      seatAnchor: pendulumFish.seatAnchor,
      standS: 2.8,
      standF: 26.6,
      exitHeadingLocal: Math.PI,
      maxDist: 5.2,
      lockCameraYaw: true,
      cameraDist: 7.4,
      cameraHeight: 2.5,
    });

    // 14. TRẺ EM CHƠI ĐÙA TRÊN SÂN GẠCH, BÃI CỎ VÀ XUNG QUANH HỒ SEN
    this.buildPlayingChildren();
  }

  buildPlayingChildren() {
    // Painted colorful hopscotch tiles on West Front Brick Plaza (-19.5, 21.0)
    const hopColors = ["#ef5846", "#f5c238", "#3aa2df", "#46b874", "#a06cd5", "#f2843a"];
    for (let i = 0; i < 6; i++) {
      const tile = box([0.82, 0.03, 0.82], hopColors[i], [-19.5, 0.225, 18.8 + i * 0.92]);
      this.campusGroup.add(tile);
    }

    // Tag / chasing kids running in a lively circle on East Front Plaza (center: 11.5, 22.0)
    for (let i = 0; i < 3; i++) {
      const runner = createChildNpc({ index: i });
      runner.userData.playAnim = "run-circle";
      runner.userData.center = { s: 11.5, f: 22.0 };
      runner.userData.radius = 3.1;
      runner.userData.speed = 1.25;
      runner.userData.phase = (i * Math.PI * 2) / 3;
      runner.position.set(11.5 + Math.cos(runner.userData.phase) * 3.1, 0.22, 22.0 + Math.sin(runner.userData.phase) * 3.1);
      this.campusGroup.add(runner);
      this.animatedObjects.push(runner);
      this.playingChildren.push(runner);
    }

    // Front-Left & Front-Right open lawn/plaza tag circles so kids visibly run & play from Lê Lợi
    for (const circleSpec of [
      { s: -30.5, f: 17.5, r: 1.9, speed: 1.15, y: 0.22, count: 2, baseIdx: 2 },
      { s: 19.2, f: 28.5, r: 1.8, speed: -1.2, y: 0.22, count: 2, baseIdx: 5 },
    ]) {
      for (let i = 0; i < circleSpec.count; i++) {
        const runner = createChildNpc({ index: circleSpec.baseIdx + i });
        runner.userData.playAnim = "run-circle";
        runner.userData.center = { s: circleSpec.s, f: circleSpec.f };
        runner.userData.radius = circleSpec.r;
        runner.userData.speed = circleSpec.speed;
        runner.userData.phase = (i * Math.PI * 2) / circleSpec.count;
        runner.position.set(
          circleSpec.s + Math.cos(runner.userData.phase) * circleSpec.r,
          circleSpec.y,
          circleSpec.f + Math.sin(runner.userData.phase) * circleSpec.r,
        );
        this.campusGroup.add(runner);
        this.animatedObjects.push(runner);
        this.playingChildren.push(runner);
      }
    }

    // Central Amusement Courtyard running kids circling around open space (center: 1.0, 79.8)
    for (let i = 0; i < 2; i++) {
      const runner = createChildNpc({ index: i + 5 });
      runner.userData.playAnim = "run-circle";
      runner.userData.center = { s: 1.0, f: 79.8 };
      runner.userData.radius = 2.0;
      runner.userData.speed = -1.15;
      runner.userData.phase = i * Math.PI;
      runner.position.set(1.0 + Math.cos(runner.userData.phase) * 2.0, 0.2, 79.8 + Math.sin(runner.userData.phase) * 2.0);
      this.campusGroup.add(runner);
      this.animatedObjects.push(runner);
      this.playingChildren.push(runner);
    }

    // Hopscotch jumpers, jump-rope trio, pond-rim kids & cheering friends across front plaza and lawns
    const staticPlayKids = [
      { s: -19.5, f: 20.6, yaw: 0, anim: "jump", idx: 3, baseY: 0.22 },
      { s: -19.5, f: 22.5, yaw: 0.2, anim: "jump", idx: 4, baseY: 0.22 },
      { s: -18.0, f: 21.2, yaw: -1.4, anim: "wave", idx: 7, baseY: 0.22 },
      // Front jump-rope trio on left-center brick plaza
      { s: -14.5, f: 26.8, yaw: 0.1, anim: "jump", idx: 1, baseY: 0.22 },
      { s: -16.1, f: 26.8, yaw: Math.PI / 2, anim: "wave", idx: 6, baseY: 0.22 },
      { s: -12.9, f: 26.8, yaw: -Math.PI / 2, anim: "wave", idx: 2, baseY: 0.22 },
      // Kids cheering & waving beside front carousels, ferris wheel & pond
      { s: -11.4, f: 21.0, yaw: Math.PI / 2, anim: "wave", idx: 1, baseY: 0.22 },
      { s: 1.7, f: 20.5, yaw: -Math.PI / 2, anim: "wave", idx: 6, baseY: 0.22 },
      { s: -23.4, f: 8.2, yaw: Math.PI / 2, anim: "wave", idx: 0, baseY: 0.22 },
      { s: 17.5, f: 8.8, yaw: -Math.PI / 2, anim: "jump", idx: 5, baseY: 0.22 },
      { s: 20.4, f: 19.8, yaw: Math.PI / 2, anim: "wave", idx: 4, baseY: 0.22 },
      { s: -32.8, f: 15.2, yaw: -Math.PI / 2, anim: "wave", idx: 7, baseY: 0.22 },
      { s: -49.5, f: 42.0, yaw: 0.5, anim: "jump", idx: 2, baseY: 0.2 },
      { s: -57.5, f: 94.8, yaw: 0.1, anim: "wave", idx: 5, baseY: 0.2 },
    ];
    for (const k of staticPlayKids) {
      const child = createChildNpc({ index: k.idx });
      child.position.set(k.s, k.baseY, k.f);
      child.rotation.y = k.yaw;
      child.userData.baseY = k.baseY;
      child.userData.playAnim = k.anim;
      child.userData.phase = k.idx * 1.15;
      this.campusGroup.add(child);
      this.animatedObjects.push(child);
      this.playingChildren.push(child);
    }
  }

  groundAt(wx, wz, referenceY) {
    if (!this.inCampus(wx, wz)) return null;
    if (Number.isFinite(referenceY) && referenceY > 2.2) return null;
    return 0.22;
  }

  isPlayerInside(wx, wz) {
    return this.inCampus(wx, wz);
  }

  canRide(wx, wz) {
    if (!this.inCampus(wx, wz)) return null;
    const ox = this.frame.origin.x;
    const oz = this.frame.origin.z;
    const ux = this.frame.uAxis.x;
    const uz = this.frame.uAxis.z;
    const ix = this.frame.inAxis.x;
    const iz = this.frame.inAxis.z;
    const vx = wx - ox;
    const vz = wz - oz;
    const side = vx * ux + vz * uz;
    const fwd = vx * ix + vz * iz;
    for (const z of this.solidZones) {
      if (z.kind === "circle") {
        if (Math.hypot(side - z.side, fwd - z.fwd) <= z.radius) return false;
      } else if (z.kind === "ellipse") {
        const dx = (side - z.side) / z.rx;
        const df = (fwd - z.fwd) / z.rf;
        if (dx * dx + df * df <= 1) return false;
      } else if (z.kind === "obb") {
        const dx = side - z.side;
        const df = fwd - z.fwd;
        const c = Math.cos(z.yaw || 0);
        const s = Math.sin(z.yaw || 0);
        const localS = dx * c - df * s;
        const localF = dx * s + df * c;
        if (Math.abs(localS) <= z.halfS && Math.abs(localF) <= z.halfF) {
          return false;
        }
      } else {
        if (
          side >= z.minS &&
          side <= z.maxS &&
          fwd >= z.minF &&
          fwd <= z.maxF
        ) {
          return false;
        }
      }
    }
    return true;
  }

  _pushLocalOutOfZones(side, fwd, pad = 0.08) {
    let curS = side;
    let curF = fwd;
    let pushed = false;
    for (let pass = 0; pass < 3; pass++) {
      let anyHit = false;
      for (const z of this.solidZones) {
        if (z.kind === "circle") {
          const dx = curS - z.side;
          const df = curF - z.fwd;
          const dist = Math.hypot(dx, df);
          const target = z.radius + pad;
          if (dist < target) {
            if (dist > 1e-4) {
              curS = z.side + (dx / dist) * target;
              curF = z.fwd + (df / dist) * target;
            } else {
              curS = z.side;
              curF = z.fwd - target;
            }
            pushed = true;
            anyHit = true;
          }
        } else if (z.kind === "ellipse") {
          const rx = z.rx + pad;
          const rf = z.rf + pad;
          const nx = (curS - z.side) / rx;
          const nf = (curF - z.fwd) / rf;
          const mag = Math.hypot(nx, nf);
          if (mag < 1) {
            if (mag > 1e-4) {
              curS = z.side + (nx / mag) * rx;
              curF = z.fwd + (nf / mag) * rf;
            } else {
              curS = z.side - rx;
              curF = z.fwd;
            }
            pushed = true;
            anyHit = true;
          }
        } else if (z.kind === "obb") {
          const dx = curS - z.side;
          const df = curF - z.fwd;
          const c = Math.cos(z.yaw || 0);
          const s = Math.sin(z.yaw || 0);
          let localS = dx * c - df * s;
          let localF = dx * s + df * c;
          const limitS = z.halfS + pad;
          const limitF = z.halfF + pad;
          const penS = limitS - Math.abs(localS);
          const penF = limitF - Math.abs(localF);
          if (penS > 0 && penF > 0) {
            if (penS < penF) {
              localS = (localS >= 0 ? 1 : -1) * limitS;
            } else {
              localF = (localF >= 0 ? 1 : -1) * limitF;
            }
            curS = z.side + localS * c + localF * s;
            curF = z.fwd - localS * s + localF * c;
            pushed = true;
            anyHit = true;
          }
        } else {
          const minS = z.minS - pad;
          const maxS = z.maxS + pad;
          const minF = z.minF - pad;
          const maxF = z.maxF + pad;
          if (curS > minS && curS < maxS && curF > minF && curF < maxF) {
            const dMinS = curS - minS;
            const dMaxS = maxS - curS;
            const dMinF = curF - minF;
            const dMaxF = maxF - curF;
            const best = Math.min(dMinS, dMaxS, dMinF, dMaxF);
            if (best === dMinS) curS = minS;
            else if (best === dMaxS) curS = maxS;
            else if (best === dMinF) curF = minF;
            else curF = maxF;
            pushed = true;
            anyHit = true;
          }
        }
      }
      if (!anyHit) break;
    }
    this._tmpPushS = curS;
    this._tmpPushF = curF;
    return pushed;
  }

  slidePosition(oldX, oldZ, nextX, nextZ, out = null) {
    if (!this.inCampus(nextX, nextZ)) return false;
    const ox = this.frame.origin.x;
    const oz = this.frame.origin.z;
    const ux = this.frame.uAxis.x;
    const uz = this.frame.uAxis.z;
    const ix = this.frame.inAxis.x;
    const iz = this.frame.inAxis.z;
    const vx = nextX - ox;
    const vz = nextZ - oz;
    const side = vx * ux + vz * uz;
    const fwd = vx * ix + vz * iz;
    if (!this._pushLocalOutOfZones(side, fwd, 0.08)) return false;
    const wx = ox + this._tmpPushS * ux + this._tmpPushF * ix;
    const wz = oz + this._tmpPushS * uz + this._tmpPushF * iz;
    if (this.canRide(wx, wz) !== true) return false;
    const stepDist = Math.hypot(nextX - oldX, nextZ - oldZ);
    if (Math.hypot(wx - oldX, wz - oldZ) > stepDist + 0.7) return false;
    if (out) {
      out.x = wx;
      out.z = wz;
      return true;
    }
    return { x: wx, z: wz };
  }

  resolveUnstuck(wx, wz, pad = 0.45, out = null) {
    if (!this.inCampus(wx, wz)) return null;
    const ox = this.frame.origin.x;
    const oz = this.frame.origin.z;
    const ux = this.frame.uAxis.x;
    const uz = this.frame.uAxis.z;
    const ix = this.frame.inAxis.x;
    const iz = this.frame.inAxis.z;
    const vx = wx - ox;
    const vz = wz - oz;
    const side = vx * ux + vz * uz;
    const fwd = vx * ix + vz * iz;
    this._pushLocalOutOfZones(side, fwd, pad);
    const cx = ox + this._tmpPushS * ux + this._tmpPushF * ix;
    const cz = oz + this._tmpPushS * uz + this._tmpPushF * iz;
    if (this.canRide(cx, cz) === true) {
      if (out) {
        out.x = cx;
        out.z = cz;
        return out;
      }
      return { x: cx, z: cz };
    }
    const radii = [0.5, 1.0, 1.6, 2.3, 3.2, 4.4];
    for (let rIdx = 0; rIdx < radii.length; rIdx++) {
      const r = radii[rIdx];
      for (let aIdx = 0; aIdx < 12; aIdx++) {
        const a = (aIdx * Math.PI) / 6;
        const rx = wx + Math.cos(a) * r;
        const rz = wz + Math.sin(a) * r;
        if (this.canRide(rx, rz) === true) {
          if (out) {
            out.x = rx;
            out.z = rz;
            return out;
          }
          return { x: rx, z: rz };
        }
      }
    }
    return null;
  }

  blocksGrass(wx, wz) {
    return this.inCampus(wx, wz);
  }

  blocksTree(wx, wz) {
    if (this.inCampus(wx, wz)) return true;
    if (Math.hypot(wx - this.entrance.x, wz - this.entrance.z) < 16.5) return true;
    if (
      this.sideEntrance &&
      Math.hypot(wx - this.sideEntrance.x, wz - this.sideEntrance.z) < 15.0
    )
      return true;
    return hitsCampusWall({ x: wx, z: wz }, this.segments, 2.6);
  }

  update(time) {
    for (const e of this.equipment) {
      if (e.type === "trampoline" && e.seatAnchor) {
        const bounce = Math.abs(
          Math.sin(time * 4.4 + (e.seatAnchor.userData.phase || 0)),
        );
        e.seatAnchor.position.y =
          (e.seatAnchor.userData.baseY || 0.58) + bounce * 0.68;
      } else if (e.type === "slide" && e.seatAnchor) {
        const cycle = (time * 0.34) % 1;
        const glide = Math.min(1, cycle / 0.68);
        const ease = glide * glide * (3 - 2 * glide);
        if (e.slideStyle === "compact") {
          e.seatAnchor.position.set(
            -0.35 + ease * 2.55,
            1.68 - ease * 1.38,
            0,
          );
        } else {
          e.seatAnchor.position.set(
            -2.2,
            2.82 - ease * 2.38,
            0.35 + ease * 4.45,
          );
        }
      }
      if (!e.animated) continue;
      if (e.type === "carousel") {
        e.animated.rotation.y = time * 0.48;
        if (e.horses) {
          for (const horse of e.horses) {
            horse.position.y =
              horse.userData.baseY +
              Math.sin(time * 2.8 + horse.userData.phase) * 0.22;
          }
        }
      } else if (e.type === "chair-swing") {
        e.animated.rotation.y = -time * 0.62;
        if (e.chairs) {
          for (let i = 0; i < e.chairs.length; i++) {
            e.chairs[i].rotation.z = 0.24 + Math.sin(time * 2.1 + i * 0.9) * 0.05;
          }
        }
      } else if (e.type === "merry-go-round") {
        e.animated.rotation.y = time * 0.72;
      } else if (e.type === "globe-carousel") {
        e.animated.rotation.y = -time * 0.65;
      } else if (e.type === "ferris-wheel") {
        const wheelAngle = time * 0.38;
        e.animated.rotation.z = wheelAngle;
        if (e.gondolas) {
          for (const g of e.gondolas) {
            g.rotation.z = -wheelAngle;
          }
        }
      } else if (e.type === "pendulum-fish") {
        // Full 180° clock-pendulum sweep (-90° to +90°)
        e.animated.rotation.z = (Math.PI / 2) * Math.sin(time * 1.45 + (e.phase || 0));
        if (e.minuteHand) e.minuteHand.rotation.z = -time * 0.85;
        if (e.hourHand) e.hourHand.rotation.z = -time * 0.14;
      } else if (e.type === "swings") {
        e.animated.rotation.x = Math.sin(time * 1.45) * 0.34;
      } else {
        e.animated.rotation.z = Math.sin(time * 1.35) * 0.16;
      }
    }

    // Animate playing children across rides, trampolines, plazas, and lawns
    for (const child of this.playingChildren) {
      const anim = child.userData.playAnim;
      const phase = child.userData.phase || 0;
      const { arms = [] } = child.userData.limbs || {};
      if (anim === "run-circle") {
        const ang = time * child.userData.speed + phase;
        const { s, f } = child.userData.center;
        const r = child.userData.radius;
        child.position.x = s + Math.cos(ang) * r;
        child.position.z = f + Math.sin(ang) * r;
        const dir = child.userData.speed >= 0 ? 1 : -1;
        child.rotation.y = Math.atan2(-Math.sin(ang) * dir, Math.cos(ang) * dir);
        animateWalker(child, time * 7.8 + phase);
      } else if (anim === "jump") {
        const bounce = Math.abs(Math.sin(time * 4.4 + phase));
        child.position.y = (child.userData.baseY || 0) + bounce * 0.52;
        if (arms[0]) arms[0].rotation.x = -0.9 - bounce * 1.1;
        if (arms[1]) arms[1].rotation.x = -0.9 - bounce * 1.1;
      } else if (anim === "wave") {
        const w = Math.sin(time * 4.2 + phase);
        if (arms[0]) arms[0].rotation.x = -2.2 + w * 0.35;
        if (arms[1]) arms[1].rotation.x = -0.55 - w * 0.22;
      } else if (anim === "sandbox-dig") {
        const dig = Math.sin(time * 3.4 + phase);
        if (arms[0]) arms[0].rotation.x = -0.85 + dig * 0.32;
        if (arms[1]) arms[1].rotation.x = -0.75 - dig * 0.28;
      } else if (anim === "ride-sway") {
        const sway = Math.sin(time * 3.0 + phase);
        const baseArmX = child.userData.baseArmX ?? -0.95;
        if (arms[0]) arms[0].rotation.x = baseArmX + sway * 0.08;
        if (arms[1]) arms[1].rotation.x = baseArmX - sway * 0.08;
      }
    }

    // Rocking fish springs oscillate briskly at varied phases
    for (const rider of this.rockingFish) {
      const p = rider.userData.phase || 0;
      const wave = Math.sin(time * 2.6 + p);
      rider.rotation.x = wave * 0.24;
      rider.position.y = 0.66 + Math.abs(wave) * 0.04;
    }

    // Kiddie cars cruise around the mini oval driving circuit
    for (const track of this.carTracks) {
      for (const car of track.cars) {
        const u = (time * car.userData.speed + car.userData.offset) % 1;
        const pos = track.curve.getPointAt(u, this._tmpVecA);
        const tan = track.curve.getTangentAt(u, this._tmpVecB).normalize();
        const sideX = tan.z;
        const sideZ = -tan.x;
        car.position.set(
          pos.x + sideX * car.userData.lane,
          0.11,
          pos.z + sideZ * car.userData.lane,
        );
        car.rotation.y = Math.atan2(tan.x, tan.z);
      }
    }

    // Mini Roller Coaster 4-car train glides smoothly along 3D elevated spline
    for (const coaster of this.rollerCoasters) {
      const baseU = (time * 0.085) % 1;
      for (let i = 0; i < coaster.cars.length; i++) {
        const car = coaster.cars[i];
        const u = (baseU - i * 0.017 + 1) % 1;
        const pos = coaster.curve.getPointAt(u, this._tmpVecA);
        const tan = coaster.curve.getTangentAt(u, this._tmpVecB).normalize();
        car.position.set(pos.x, pos.y + 0.22, pos.z);
        car.rotation.order = "YXZ";
        car.rotation.y = Math.atan2(tan.x, tan.z);
        car.rotation.x = -Math.asin(Math.max(-0.98, Math.min(0.98, tan.y)));
      }
    }

    // Waving Vietnam flag atop main entrance portico
    for (const flag of this.flags) {
      const posAttr = flag.geometry.attributes.position;
      const basePos = flag.userData.basePos;
      if (!basePos) continue;
      for (let i = 0; i < posAttr.count; i++) {
        const bx = basePos[i * 3];
        const by = basePos[i * 3 + 1];
        const factor = Math.max(0, bx / 1.65);
        posAttr.setZ(
          i,
          Math.sin(bx * 3.8 - time * 5.2 + by * 1.4) * 0.14 * factor,
        );
      }
      posAttr.needsUpdate = true;
    }

    this.campusGroup.updateMatrixWorld(true);
  }
}
