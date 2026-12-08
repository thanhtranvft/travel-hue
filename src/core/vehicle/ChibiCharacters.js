import * as THREE from "three";
import { addTraditionalOutfit, animateTraditionalOutfit } from "./TraditionalOutfit.js";
import { AVATAR_CATALOG, cleanAvatarId } from "../network/protocol.js";
import { markSharedResource } from "../shared/resources/sceneResources.js";
import { createRiverFishMesh } from "../world/RiverFish.js";
import { updateEquippedGearAnimation } from "./EquipmentVisuals.js";

const _avatarMap = new Map(AVATAR_CATALOG.map((item) => [item.id, item]));
const _sharedMatCache = new Map();
const _starTexCache = new Map();
const _faceTexCache = new Map();
const _tubeGeoCache = new Map();

function getAvatarMeta(avatarId) {
  return _avatarMap.get(cleanAvatarId(avatarId)) || AVATAR_CATALOG[0];
}

function makeMat(color, roughness = 0.68, metalness = 0.04, extra = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    ...extra,
  });
}

function getSharedMat(color, roughness = 0.68, metalness = 0.04, extraKey = "", buildExtra = null) {
  const key = `${color}|${roughness}|${metalness}|${extraKey}`;
  let mat = _sharedMatCache.get(key);
  if (!mat) {
    mat = markSharedResource(
      makeMat(color, roughness, metalness, buildExtra ? buildExtra() : {}),
    );
    _sharedMatCache.set(key, mat);
  }
  return mat;
}

function makeCanvas(width, height) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  if (!canvas || typeof canvas.getContext !== "function") return null;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  return { canvas, ctx };
}

function drawOval(ctx, x, y, rx, ry, rot = 0) {
  if (typeof ctx.beginPath !== "function") return false;
  if (typeof ctx.ellipse === "function") {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    return true;
  }
  if (typeof ctx.arc === "function") {
    ctx.beginPath();
    ctx.arc(x, y, (rx + ry) * 0.5, 0, Math.PI * 2);
    return true;
  }
  return false;
}

function drawCircle(ctx, x, y, r) {
  if (typeof ctx.beginPath !== "function" || typeof ctx.arc !== "function") {
    return false;
  }
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  return true;
}

function drawStar(ctx, cx, cy, spikes, outerR, innerR) {
  if (
    typeof ctx.beginPath !== "function" ||
    typeof ctx.moveTo !== "function" ||
    typeof ctx.lineTo !== "function"
  ) {
    return false;
  }
  let rot = (Math.PI / 2) * 3;
  const step = Math.PI / spikes;
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerR);
  for (let i = 0; i < spikes; i++) {
    ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
    rot += step;
    ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
    rot += step;
  }
  ctx.lineTo(cx, cy - outerR);
  ctx.closePath?.();
  return true;
}

function finalizeTexture(canvas, srgb = true) {
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return markSharedResource(tex);
}

function createStarBadgeTexture(bgColor = "#1f5cb4", starColor = "#ffd24a") {
  const key = `${bgColor}|${starColor}`;
  if (_starTexCache.has(key)) return _starTexCache.get(key);
  const created = makeCanvas(256, 256);
  if (!created) return null;
  const { canvas, ctx } = created;
  ctx.fillStyle = bgColor;
  ctx.fillRect?.(0, 0, 256, 256);
  ctx.fillStyle = "#f2b830";
  ctx.fillRect?.(0, 206, 256, 22);
  ctx.fillStyle = starColor;
  if (drawStar(ctx, 128, 114, 5, 56, 23)) ctx.fill?.();
  else ctx.fillRect?.(100, 88, 56, 56);
  const tex = finalizeTexture(canvas);
  _starTexCache.set(key, tex);
  return tex;
}

function createChibiFaceTexture(avatarId) {
  const id = cleanAvatarId(avatarId);
  if (_faceTexCache.has(id)) return _faceTexCache.get(id);
  const created = makeCanvas(512, 256);
  if (!created) return null;
  const { canvas, ctx } = created;

  const baseColors = {
    boy: "#ffd9be",
    girl: "#ffe0c8",
    dog: "#f3be72",
    cat: "#f8aa44",
    cow: "#e7b15e",
    buffalo: "#4c545f",
  };
  ctx.fillStyle = baseColors[id] || "#ffd9be";
  ctx.fillRect?.(0, 0, 512, 256);

  if (id === "cat") {
    ctx.fillStyle = "#c96f1e";
    for (const [x, w, h] of [
      [256, 12, 34],
      [230, 9, 24],
      [282, 9, 24],
    ]) {
      ctx.fillRect?.(x - w / 2, 18, w, h);
    }
  } else if (id === "dog") {
    ctx.fillStyle = "#fbe4be";
    if (drawOval(ctx, 256, 178, 86, 56)) ctx.fill?.();
  } else if (id === "cow") {
    ctx.fillStyle = "#8a5228";
    if (drawOval(ctx, 186, 98, 42, 36, -0.3)) ctx.fill?.();
    ctx.fillStyle = "#fde7cb";
    if (drawOval(ctx, 256, 182, 92, 54)) ctx.fill?.();
  } else if (id === "buffalo") {
    ctx.fillStyle = "#333942";
    if (drawOval(ctx, 256, 184, 88, 52)) ctx.fill?.();
  }

  const leftEyeX = 214;
  const rightEyeX = 298;
  const eyeY = id === "boy" || id === "girl" ? 132 : 118;

  ctx.fillStyle =
    id === "buffalo" ? "rgba(244, 134, 128, 0.42)" : "rgba(255, 132, 118, 0.52)";
  for (const cx of [178, 334]) {
    if (drawOval(ctx, cx, eyeY + 34, 24, 14)) ctx.fill?.();
  }

  const irisColor =
    id === "boy" || id === "girl"
      ? "#5f341b"
      : id === "cat"
        ? "#4a7b2c"
        : "#2b1d16";

  const canStroke =
    typeof ctx.beginPath === "function" &&
    typeof ctx.moveTo === "function" &&
    typeof ctx.lineTo === "function" &&
    typeof ctx.stroke === "function";

  for (const [ex, isRight] of [
    [leftEyeX, false],
    [rightEyeX, true],
  ]) {
    ctx.fillStyle = "#ffffff";
    if (drawOval(ctx, ex, eyeY, 21, 24)) ctx.fill?.();
    ctx.fillStyle = "#221612";
    if (drawOval(ctx, ex, eyeY + 1, 17, 21)) ctx.fill?.();
    ctx.fillStyle = irisColor;
    if (drawOval(ctx, ex, eyeY + 6, 13, 12)) ctx.fill?.();
    ctx.fillStyle = "#140d0a";
    if (drawOval(ctx, ex, eyeY - 1, 9, 11)) ctx.fill?.();
    ctx.fillStyle = "#ffffff";
    if (drawCircle(ctx, ex - 5, eyeY - 8, 6.2)) ctx.fill?.();
    if (drawCircle(ctx, ex + 5, eyeY + 7, 2.8)) ctx.fill?.();

    ctx.strokeStyle = id === "buffalo" ? "#1e2228" : "#3a251c";
    ctx.lineWidth = id === "girl" ? 4.5 : 3.5;
    ctx.lineCap = "round";
    if (canStroke && typeof ctx.arc === "function") {
      ctx.beginPath();
      ctx.arc(ex, eyeY + 3, 22, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
    if (canStroke && id === "girl") {
      ctx.beginPath();
      const dir = isRight ? 1 : -1;
      ctx.moveTo(ex + dir * 18, eyeY - 10);
      ctx.lineTo(ex + dir * 26, eyeY - 16);
      ctx.stroke();
    }
    if (canStroke && (id === "boy" || id === "girl")) {
      ctx.strokeStyle = "#3c2820";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(ex - 14, eyeY - 30);
      ctx.lineTo(ex + 14, eyeY - 32);
      ctx.stroke();
    }
  }

  if (id === "boy" || id === "girl") {
    ctx.fillStyle = "#e2a286";
    if (drawOval(ctx, 256, 160, 4.5, 3)) ctx.fill?.();
    ctx.fillStyle = "#c94c4c";
    if (canStroke && typeof ctx.quadraticCurveTo === "function") {
      ctx.beginPath();
      ctx.moveTo(240, 177);
      ctx.quadraticCurveTo(256, 198, 272, 177);
      ctx.quadraticCurveTo(256, 181, 240, 177);
      ctx.fill?.();
      ctx.fillStyle = "#ff9797";
      if (drawOval(ctx, 256, 184, 7, 4)) ctx.fill?.();
    } else if (drawOval(ctx, 256, 181, 14, 7)) {
      ctx.fill?.();
    }
  } else if (canStroke && id === "cat") {
    ctx.strokeStyle = "#8a511c";
    ctx.lineWidth = 2.6;
    for (const side of [-1, 1]) {
      for (const dy of [-8, 3]) {
        ctx.beginPath();
        ctx.moveTo(256 + side * 42, 160 + dy);
        ctx.lineTo(256 + side * 86, 154 + dy * 1.4);
        ctx.stroke();
      }
    }
  }

  const tex = finalizeTexture(canvas);
  _faceTexCache.set(id, tex);
  return tex;
}

function addPart(parent, geometry, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.scale.set(sx, sy, sz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addTube(parent, a, b, radius, material) {
  const p0 = new THREE.Vector3(...a);
  const p1 = new THREE.Vector3(...b);
  const dir = p1.clone().sub(p0);
  const len = dir.length();
  if (len < 1e-4) return null;
  const key = `${radius}|${len.toFixed(4)}`;
  let geo = _tubeGeoCache.get(key);
  if (!geo) {
    geo = markSharedResource(new THREE.CylinderGeometry(radius, radius, len, 12));
    _tubeGeoCache.set(key, geo);
  }
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.copy(p0).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function buildChibiBicycle(frameColor = "#2477d4") {
  const group = new THREE.Group();
  group.name = "chibi-bicycle";

  const frameMat = makeMat(frameColor, 0.28, 0.48);
  const chromeMat = getSharedMat("#d8e0e6", 0.22, 0.85);
  const tireMat = getSharedMat("#262b30", 0.85, 0.05);
  const gripMat = getSharedMat("#2f353b", 0.82, 0.05);
  const seatMat = getSharedMat("#e8a838", 0.52, 0.08);
  const starTex = createStarBadgeTexture(frameColor, "#ffda52");
  const starGuardMat = starTex
    ? getSharedMat("#ffffff", 0.42, 0.2, `star:${frameColor}|#ffda52`, () => ({ map: starTex }))
    : frameMat;

  const wheels = [];
  const wheelR = 0.215;
  const tireTube = 0.028;
  // Total radius = 0.243 => axle y = 0.243 touches y = 0
  for (const [index, z] of [-0.43, 0.43].entries()) {
    const axle = new THREE.Group();
    axle.position.set(0, 0.243, z);
    group.add(axle);

    const spinPivot = new THREE.Group();
    axle.add(spinPivot);
    wheels.push(spinPivot);

    const tire = new THREE.Mesh(
      new THREE.TorusGeometry(wheelR, tireTube, 10, 32),
      tireMat,
    );
    tire.rotation.y = Math.PI / 2;
    spinPivot.add(tire);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(wheelR - 0.022, 0.01, 8, 28),
      chromeMat,
    );
    rim.rotation.y = Math.PI / 2;
    spinPivot.add(rim);

    addPart(spinPivot, new THREE.CylinderGeometry(0.024, 0.024, 0.07, 12), chromeMat, 0, 0, 0, 0, 0, Math.PI / 2);

    for (let s = 0; s < 10; s++) {
      const a = (s * Math.PI) / 5;
      addTube(
        spinPivot,
        [0, 0, 0],
        [0, Math.sin(a) * (wheelR - 0.02), Math.cos(a) * (wheelR - 0.02)],
        0.004,
        chromeMat,
      );
    }

    // Blue fender arc over each wheel (child of non-spinning axle)
    const fender = new THREE.Mesh(
      new THREE.TorusGeometry(wheelR + 0.044, 0.018, 8, 18, Math.PI * 0.72),
      frameMat,
    );
    fender.rotation.y = Math.PI / 2;
    fender.rotation.z = Math.PI * 0.14;
    axle.add(fender);

    if (index === 1) group.frontAxle = axle;
  }

  // Frame joints matching cute low-step chibi bike in reference
  const rear = [0, 0.243, -0.43];
  const bb = [0, 0.26, -0.05];
  const seatTop = [0, 0.56, -0.17];
  const seatMid = [0, 0.45, -0.13];
  const headBot = [0, 0.48, 0.25];
  const headTop = [0, 0.62, 0.22];
  const front = [0, 0.243, 0.43];

  addTube(group, rear, bb, 0.018, frameMat);
  addTube(group, rear, seatMid, 0.016, frameMat);
  addTube(group, bb, seatTop, 0.021, frameMat);
  addTube(group, bb, headBot, 0.022, frameMat);
  addTube(group, seatMid, headTop, 0.02, frameMat);
  addTube(group, headBot, headTop, 0.022, frameMat);

  // Cute yellow star chain guard plaque like reference bike
  const guard = addPart(
    group,
    new THREE.BoxGeometry(0.055, 0.14, 0.36),
    starGuardMat,
    0.042,
    0.255,
    -0.23,
    0.04,
    0,
    0,
  );
  guard.name = "bike-chain-guard";

  // Spring saddle seat
  addTube(group, seatTop, [0, 0.62, -0.17], 0.015, chromeMat);
  addPart(
    group,
    new THREE.SphereGeometry(0.11, 14, 10),
    seatMat,
    0,
    0.635,
    -0.18,
    0,
    0,
    0,
    0.95,
    0.34,
    1.25,
  );

  // Steering assembly (front fork + swept U handlebars)
  const steerPivot = new THREE.Group();
  steerPivot.position.set(0, 0.62, 0.22);
  group.add(steerPivot);
  // Fork blades in local coords relative to headTop (0, 0.62, 0.22)
  for (const sx of [-0.045, 0.045]) {
    addTube(steerPivot, [sx * 0.6, -0.14, 0.03], [sx, -0.377, 0.21], 0.014, frameMat);
  }
  addTube(steerPivot, [0, 0, 0], [0, 0.13, -0.02], 0.016, chromeMat);
  addTube(steerPivot, [-0.17, 0.13, -0.02], [0.17, 0.13, -0.02], 0.014, chromeMat);
  for (const sx of [-1, 1]) {
    addTube(steerPivot, [sx * 0.17, 0.13, -0.02], [sx * 0.20, 0.155, -0.06], 0.014, chromeMat);
    addPart(
      steerPivot,
      new THREE.CylinderGeometry(0.019, 0.019, 0.085, 10),
      gripMat,
      sx * 0.205,
      0.16,
      -0.065,
      Math.PI / 2.2,
      0,
      sx * 0.25,
    );
  }
  // Yellow head badge star + mini chrome bell
  addPart(group, new THREE.OctahedronGeometry(0.035), makeMat("#ffda52", 0.35, 0.2), 0, 0.56, 0.255, 0, 0, 0, 1, 1, 0.3);
  addPart(steerPivot, new THREE.SphereGeometry(0.024, 10, 8), makeMat("#ffd050", 0.25, 0.7), 0.12, 0.155, -0.03);

  // Rotating Crank & Pedals
  const crank = new THREE.Group();
  crank.position.set(0, 0.26, -0.05);
  group.add(crank);
  addPart(crank, new THREE.CylinderGeometry(0.068, 0.068, 0.016, 16), chromeMat, 0, 0, 0, 0, 0, Math.PI / 2);
  addTube(crank, [-0.145, -0.09, 0], [0.145, 0.09, 0], 0.012, chromeMat);
  const pedalL = addPart(crank, new THREE.BoxGeometry(0.065, 0.022, 0.085), gripMat, -0.145, -0.09, 0);
  const pedalR = addPart(crank, new THREE.BoxGeometry(0.065, 0.022, 0.085), gripMat, 0.145, 0.09, 0);

  group.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  return {
    group,
    wheels,
    crank,
    pedalL,
    pedalR,
    steerPivot,
    setColor(color) {
      frameMat.color.set(color);
    },
  };
}

function buildBackpack(parent, color = "#2260b8") {
  const pack = new THREE.Group();
  pack.name = "chibi-backpack";
  const packMat = getSharedMat(color, 0.72, 0.04);
  const goldMat = getSharedMat("#f2bf38", 0.52, 0.1);
  const starTex = createStarBadgeTexture(color, "#ffd654");
  const frontMat = starTex
    ? getSharedMat("#ffffff", 0.65, 0.05, `star:${color}|#ffd654`, () => ({ map: starTex }))
    : packMat;

  // Main rounded bag
  addPart(pack, new THREE.SphereGeometry(0.145, 16, 14), packMat, 0, 0.19, -0.17, 0, 0, 0, 1.05, 1.18, 0.76);
  // Pocket with star plaque
  addPart(pack, new THREE.BoxGeometry(0.18, 0.15, 0.06), frontMat, 0, 0.15, -0.255);
  // Gold zipper piping & top carry loop
  addPart(pack, new THREE.TorusGeometry(0.042, 0.012, 8, 16, Math.PI), goldMat, 0, 0.355, -0.155);
  // Shoulder straps hugging torso shoulders
  for (const sx of [-0.115, 0.115]) {
    addPart(pack, new THREE.TorusGeometry(0.11, 0.022, 8, 16, Math.PI * 0.95), packMat, sx, 0.24, -0.05, 0, Math.PI / 2, 0);
  }
  parent.add(pack);
  return pack;
}

function buildFishingRod() {
  const group = new THREE.Group();
  group.name = "chibi-fishing-rod";
  const handleMat = getSharedMat("#4a3320", 0.78, 0.05);
  const bambooMat = getSharedMat("#c59c52", 0.65, 0.06);
  const reelMat = getSharedMat("#d8a63c", 0.35, 0.65);
  const lineMat = getSharedMat("#f4f7fa", 0.4, 0.1);
  const bobberRedMat = getSharedMat("#e24438", 0.45, 0.05);
  const bobberWhiteMat = getSharedMat("#ffffff", 0.45, 0.05);
  const splashMat = new THREE.MeshBasicMaterial({
    color: "#d9fbff",
    transparent: true,
    opacity: 0.75,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const rodPivot = new THREE.Group();
  group.add(rodPivot);

  addPart(rodPivot, new THREE.CylinderGeometry(0.017, 0.021, 0.24, 8), handleMat, 0, 0.08, 0.04, Math.PI * 0.34, 0, 0);
  addPart(rodPivot, new THREE.CylinderGeometry(0.022, 0.022, 0.04, 8), reelMat, 0.022, 0.12, 0.14, 0, 0, Math.PI / 2);
  // Stiffer lower shaft up to midpoint (0, 0.51, 0.62)
  addPart(rodPivot, new THREE.CylinderGeometry(0.011, 0.015, 0.78, 8), bambooMat, 0, 0.33, 0.35, Math.PI * 0.34, 0, 0);

  // Flexible upper tip pivot that arches downward under heavy fish tension
  const rodTipPivot = new THREE.Group();
  rodTipPivot.name = "fishing-rod-tip-pivot";
  rodTipPivot.position.set(0, 0.51, 0.62);
  rodPivot.add(rodTipPivot);
  addPart(rodTipPivot, new THREE.CylinderGeometry(0.005, 0.011, 0.74, 8), bambooMat, 0, 0.215, 0.31, Math.PI * 0.34, 0, 0);

  const lineAnchor = new THREE.Group();
  lineAnchor.position.set(0, 0.43, 0.62);
  rodTipPivot.add(lineAnchor);

  const line = addPart(lineAnchor, new THREE.CylinderGeometry(0.003, 0.003, 0.92, 4), lineMat, 0, -0.46, 0);
  line.castShadow = false;
  const bobber = new THREE.Group();
  bobber.position.set(0, -0.92, 0);
  addPart(bobber, new THREE.SphereGeometry(0.036, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), bobberRedMat, 0, 0, 0);
  addPart(bobber, new THREE.SphereGeometry(0.036, 8, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), bobberWhiteMat, 0, 0, 0);
  lineAnchor.add(bobber);

  const waterSplash = new THREE.Group();
  waterSplash.name = "fishing-water-splash";
  waterSplash.position.set(0, -0.88, 0);
  waterSplash.visible = false;
  const splashGeo1 = new THREE.RingGeometry(0.11, 0.17, 16);
  splashGeo1.rotateX(-Math.PI / 2);
  const splashGeo2 = new THREE.RingGeometry(0.22, 0.28, 16);
  splashGeo2.rotateX(-Math.PI / 2);
  const splashInner = new THREE.Mesh(splashGeo1, splashMat);
  const splashOuter = new THREE.Mesh(splashGeo2, splashMat);
  waterSplash.add(splashInner, splashOuter);
  lineAnchor.add(waterSplash);

  const caughtFishAnchor = new THREE.Group();
  caughtFishAnchor.name = "fishing-caught-fish-anchor";
  caughtFishAnchor.position.set(0, -0.92, 0);
  caughtFishAnchor.visible = false;
  const caughtFishMeshes = {};
  for (const speciesId of ["ca-bong", "ca-diec", "ca-ro-phi", "ca-chep", "ca-koi"]) {
    const fish = createRiverFishMesh(speciesId, { variant: 0 });
    fish.rotation.x = Math.PI / 2;
    fish.visible = false;
    caughtFishAnchor.add(fish);
    caughtFishMeshes[speciesId] = fish;
  }
  lineAnchor.add(caughtFishAnchor);

  group.visible = false;
  return {
    group,
    rodPivot,
    rodTipPivot,
    lineAnchor,
    line,
    bobber,
    waterSplash,
    caughtFishAnchor,
    caughtFishMeshes,
  };
}

function buildSnackProps() {
  const group = new THREE.Group();
  group.name = "chibi-snack-props";
  group.visible = false;

  const cupWhite = getSharedMat("#fbfaf7", 0.42, 0.02);
  const yogurtLabel = getSharedMat("#4fb8dc", 0.45, 0.05);
  const yogurtCream = getSharedMat("#fff7eb", 0.35, 0.02);
  const berryTop = getSharedMat("#8c3162", 0.38, 0.04);
  const spoonMat = getSharedMat("#f5f7fa", 0.28, 0.15);

  const yogurt = new THREE.Group();
  yogurt.name = "snack-prop-yogurt";
  addPart(yogurt, new THREE.CylinderGeometry(0.052, 0.038, 0.088, 12), cupWhite, 0, 0.015, 0.01);
  addPart(yogurt, new THREE.CylinderGeometry(0.053, 0.047, 0.034, 12), yogurtLabel, 0, 0.025, 0.01);
  addPart(yogurt, new THREE.CylinderGeometry(0.047, 0.047, 0.012, 12), yogurtCream, 0, 0.058, 0.01);
  addPart(yogurt, new THREE.SphereGeometry(0.02, 8, 6), berryTop, 0.008, 0.066, 0.012, 0, 0, 0, 1.1, 0.55, 1.1);
  // Spoon lifted slightly out of cup toward mouth
  addPart(yogurt, new THREE.BoxGeometry(0.01, 0.095, 0.006), spoonMat, 0.008, 0.095, 0.022, -0.35, 0, -0.1);
  addPart(yogurt, new THREE.SphereGeometry(0.016, 8, 6), spoonMat, 0.012, 0.136, 0.006, 0, 0, 0, 0.85, 0.42, 1.15);
  group.add(yogurt);

  const drinkCupMat = getSharedMat("#d7f4f9", 0.25, 0.05);
  const teaMat = getSharedMat("#f49b2c", 0.22, 0.04);
  const iceMat = getSharedMat("#f0fcff", 0.14, 0.08);
  const strawMat = getSharedMat("#1ca366", 0.42, 0.04);
  const limeMat = getSharedMat("#67b83b", 0.5, 0.02);

  const drink = new THREE.Group();
  drink.name = "snack-prop-drink";
  addPart(drink, new THREE.CylinderGeometry(0.052, 0.038, 0.125, 12), drinkCupMat, 0, 0.025, 0.01);
  addPart(drink, new THREE.CylinderGeometry(0.046, 0.034, 0.096, 12), teaMat, 0, 0.022, 0.01);
  addPart(drink, new THREE.BoxGeometry(0.022, 0.022, 0.022), iceMat, -0.012, 0.065, 0.015, 0.3, 0.4, 0.2);
  addPart(drink, new THREE.BoxGeometry(0.02, 0.02, 0.02), iceMat, 0.014, 0.068, 0.004, -0.2, 0.5, 0.1);
  addPart(drink, new THREE.CylinderGeometry(0.032, 0.032, 0.008, 10), limeMat, -0.015, 0.075, 0.014, 0.35, 0, 0.35);
  addPart(drink, new THREE.SphereGeometry(0.052, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), iceMat, 0, 0.086, 0.01);
  addPart(drink, new THREE.CylinderGeometry(0.007, 0.007, 0.14, 8), strawMat, 0.01, 0.135, 0.024, -0.26, 0, -0.08);
  group.add(drink);

  const stickMat = getSharedMat("#c89d66", 0.78, 0.02);
  const candyMat = getSharedMat("#f7e3b5", 0.34, 0.06);
  const caramelMat = getSharedMat("#e5a54b", 0.38, 0.06);
  const peanutMat = getSharedMat("#8c572b", 0.7, 0.02);

  const candy = new THREE.Group();
  candy.name = "snack-prop-candy";
  addPart(candy, new THREE.CylinderGeometry(0.006, 0.006, 0.15, 6), stickMat, 0, 0.045, 0.015, -0.2, 0, 0);
  addPart(candy, new THREE.CylinderGeometry(0.022, 0.018, 0.105, 10), candyMat, 0, 0.095, 0.006, -0.2, 0, 0);
  addPart(candy, new THREE.TorusGeometry(0.021, 0.0065, 6, 12), caramelMat, 0, 0.085, 0.008, 1.1, 0.2, 0);
  addPart(candy, new THREE.TorusGeometry(0.022, 0.0065, 6, 12), caramelMat, 0, 0.118, 0.002, 1.1, -0.2, 0);
  for (const [px, py, pz] of [
    [0.018, 0.095, 0.014],
    [-0.017, 0.112, 0.01],
    [0.012, 0.132, -0.004],
    [-0.012, 0.078, 0.016],
  ]) {
    addPart(candy, new THREE.SphereGeometry(0.0065, 6, 4), peanutMat, px, py, pz);
  }
  group.add(candy);

  const mouthTip = new THREE.Object3D();
  mouthTip.name = "snack-mouth-tip";
  mouthTip.position.set(0.012, 0.136, 0.006);
  group.add(mouthTip);

  return { group, items: { yogurt, drink, candy }, mouthTip };
}

function buildHumanRig(avatarId, { includeFishingRod = true } = {}) {
  const isGirl = avatarId === "girl" || avatarId === "ao-dai-woman";
  const traditional = avatarId === "scholar" || avatarId === "ao-dai-woman";
  const root = new THREE.Group();
  root.name = `chibi-${avatarId}`;

  const skinMat = getSharedMat(isGirl ? "#ffe0c8" : "#ffd9be", 0.62, 0.02);
  const shirtMat = getSharedMat("#f8fafc", 0.72, 0.02);
  const navyMat = getSharedMat(isGirl ? "#2b3854" : "#22324c", 0.76, 0.03);
  const scarfMat = getSharedMat("#dc2f2f", 0.58, 0.04);
  const sockMat = getSharedMat("#ffffff", 0.72, 0.02);
  const shoeMat = getSharedMat(isGirl ? "#323845" : "#2b2f38", 0.58, 0.06);
  const soleMat = getSharedMat("#eceef2", 0.78, 0.02);
  const hairMat = getSharedMat(isGirl ? "#3b2318" : "#3a2820", 0.62, 0.05);
  const bowMat = getSharedMat("#eb678e", 0.52, 0.06);

  // Ground anchor -> Body pivot (for bounce & sitting transition)
  const bodyPivot = new THREE.Group();
  bodyPivot.position.set(0, 0.44, 0);
  root.add(bodyPivot);

  // Pelvis / Shorts / Skirt base (center at bodyPivot origin y=0.44)
  addPart(
    bodyPivot,
    new THREE.SphereGeometry(0.17, 16, 12),
    navyMat,
    0,
    0.02,
    0,
    0,
    0,
    0,
    1.05,
    0.72,
    0.88,
  );
  if (isGirl && !traditional) {
    // Flared cute pleated schoolgirl skirt
    addPart(
      bodyPivot,
      new THREE.CylinderGeometry(0.16, 0.245, 0.19, 18),
      navyMat,
      0,
      -0.01,
      0,
    );
  }

  // Torso pivot sits on pelvis
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.04, 0);
  bodyPivot.add(torsoPivot);

  // White school uniform shirt
  addPart(
    torsoPivot,
    new THREE.CylinderGeometry(0.145, 0.165, 0.30, 16),
    shirtMat,
    0,
    0.17,
    0,
    0,
    0,
    0,
    1.08,
    1,
    0.85,
  );
  // Crisp collar
  addPart(
    torsoPivot,
    new THREE.TorusGeometry(0.11, 0.022, 8, 18),
    shirtMat,
    0,
    0.31,
    0.01,
    Math.PI / 2,
    0,
    0,
  );

  // Red Pioneer Scarf (Khăn quàng đỏ)
  addPart(
    torsoPivot,
    new THREE.TorusGeometry(0.115, 0.024, 8, 18),
    scarfMat,
    0,
    0.295,
    0.015,
    Math.PI / 2 + 0.15,
    0,
    0,
  );
  addPart(torsoPivot, new THREE.SphereGeometry(0.032, 10, 8), scarfMat, 0, 0.255, 0.125);
  const scarfTailL = addPart(
    torsoPivot,
    new THREE.ConeGeometry(0.036, 0.16, 8),
    scarfMat,
    -0.034,
    0.17,
    0.135,
    0.1,
    0,
    0.18,
    0.8,
    1,
    0.45,
  );
  const scarfTailR = addPart(
    torsoPivot,
    new THREE.ConeGeometry(0.032, 0.14, 8),
    scarfMat,
    0.036,
    0.18,
    0.132,
    0.1,
    0,
    -0.18,
    0.8,
    1,
    0.45,
  );
  scarfTailL.userData.keepSeparate = true;
  scarfTailR.userData.keepSeparate = true;

  // Backpack
  buildBackpack(torsoPivot, isGirl ? "#df5f86" : "#2260b8");

  // Head pivot
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.34, 0.01);
  torsoPivot.add(headPivot);

  // Neck
  addPart(headPivot, new THREE.CylinderGeometry(0.06, 0.075, 0.09, 12), skinMat, 0, 0.02, 0);

  // Big Chibi Head with high-detail face CanvasTexture
  const faceTex = createChibiFaceTexture(isGirl ? "girl" : "boy");
  const headMat = faceTex
    ? getSharedMat("#ffffff", 0.62, 0.02, `face:${avatarId}`, () => ({ map: faceTex }))
    : skinMat;
  const headSphere = addPart(
    headPivot,
    new THREE.SphereGeometry(0.245, 28, 22),
    headMat,
    0,
    0.26,
    0.01,
    0,
    -Math.PI / 2,
    0,
    1.0,
    0.96,
    1.04,
  );
  headSphere.name = "chibi-head-face";

  // Cute 3D ears
  for (const sx of [-1, 1]) {
    addPart(
      headPivot,
      new THREE.SphereGeometry(0.052, 12, 10),
      skinMat,
      sx * 0.245,
      0.23,
      -0.01,
      0,
      0,
      0,
      0.7,
      1.05,
      0.85,
    );
  }

  // Sculpted Chibi Hair
  const hairCap = addPart(
    headPivot,
    new THREE.SphereGeometry(0.258, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat,
    0,
    0.275,
    -0.01,
    -0.24,
    0,
    0,
    1.04,
    0.98,
    1.06,
  );
  hairCap.castShadow = true;

  // Back hair bowl
  addPart(
    headPivot,
    new THREE.SphereGeometry(0.254, 20, 14, Math.PI * 0.55, Math.PI * 0.9, 0.25, Math.PI * 0.62),
    hairMat,
    0,
    0.255,
    -0.02,
    0,
    Math.PI * 0.5,
    0,
    1.04,
    0.98,
    1.04,
  );

  // Tousled bangs / hair spikes along forehead
  const spikeOffsets = isGirl
    ? [
        [-0.12, 0.42, 0.19, 0.3, 0.2, 0.18],
        [-0.04, 0.435, 0.21, 0.35, 0, 0.08],
        [0.05, 0.435, 0.21, 0.35, 0, -0.08],
        [0.13, 0.415, 0.19, 0.3, -0.2, -0.18],
      ]
    : [
        [-0.13, 0.43, 0.18, 0.4, 0.25, 0.28],
        [-0.04, 0.445, 0.20, 0.45, 0.05, 0.1],
        [0.06, 0.445, 0.20, 0.45, -0.05, -0.12],
        [0.14, 0.425, 0.18, 0.35, -0.25, -0.28],
        [0, 0.535, 0.05, -0.2, 0, 0.2],
        [-0.1, 0.52, -0.02, -0.4, 0, 0.55],
        [0.11, 0.515, -0.03, -0.4, 0, -0.55],
        [0, 0.50, -0.13, -0.7, 0, -0.1],
      ];
  for (const [x, y, z, rx, ry, rz] of spikeOffsets) {
    addPart(
      headPivot,
      new THREE.ConeGeometry(0.07, 0.16, 8),
      hairMat,
      x,
      y,
      z,
      rx,
      ry,
      rz,
      0.95,
      1,
      0.7,
    );
  }

  let hairPigtailL = null;
  let hairPigtailR = null;
  if (isGirl) {
    // Twin cute chibi pigtails + pink hair ribbons
    const buildPigtail = (sx) => {
      const p = new THREE.Group();
      p.position.set(sx * 0.24, 0.34, -0.10);
      addPart(p, new THREE.SphereGeometry(0.035, 10, 8), bowMat, 0, 0.02, 0);
      addPart(p, new THREE.BoxGeometry(0.085, 0.038, 0.032), bowMat, sx * 0.02, 0.03, 0.02, 0, 0, sx * 0.2);
      addPart(p, new THREE.ConeGeometry(0.085, 0.26, 12), hairMat, sx * 0.055, -0.11, -0.04, 0.2, 0, sx * 0.35, 0.85, 1, 0.9);
      addPart(p, new THREE.SphereGeometry(0.072, 12, 10), hairMat, sx * 0.04, -0.06, -0.03);
      headPivot.add(p);
      return p;
    };
    hairPigtailL = buildPigtail(-1);
    hairPigtailR = buildPigtail(1);
  }

  // Arms
  const buildArm = (sx) => {
    const arm = new THREE.Group();
    arm.position.set(sx * 0.20, 0.28, 0);
    // Shirt sleeve
    addPart(arm, new THREE.CylinderGeometry(0.055, 0.062, 0.11, 12), shirtMat, 0, -0.035, 0, 0, 0, sx * 0.12);
    // Upper arm
    addPart(arm, new THREE.CapsuleGeometry(0.042, 0.10, 6, 10), skinMat, 0, -0.11, 0);
    // Forearm + elbow pivot
    const forearm = new THREE.Group();
    forearm.position.set(0, -0.16, 0);
    arm.add(forearm);
    addPart(forearm, new THREE.CapsuleGeometry(0.038, 0.10, 6, 10), skinMat, 0, -0.06, 0);
    // Chibi hand
    addPart(forearm, new THREE.SphereGeometry(0.046, 12, 10), skinMat, 0, -0.135, 0.01);
    arm.forearm = forearm;
    torsoPivot.add(arm);
    return arm;
  };
  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Legs (anchored at hip relative to bodyPivot y=0.44 -> sole reaches -0.44 => local y=0)
  const buildLeg = (sx) => {
    const leg = new THREE.Group();
    leg.position.set(sx * 0.095, -0.02, 0);
    if (!isGirl) {
      // Navy shorts leg cuff
      addPart(leg, new THREE.CylinderGeometry(0.072, 0.078, 0.16, 14), navyMat, 0, -0.07, 0);
    } else {
      addPart(leg, new THREE.CapsuleGeometry(0.052, 0.12, 6, 10), skinMat, 0, -0.08, 0);
    }
    const shin = new THREE.Group();
    shin.position.set(0, -0.16, 0);
    leg.add(shin);
    // Skin knee + crisp white sock + dark sneaker with thick white sole
    addPart(shin, new THREE.CapsuleGeometry(0.046, 0.08, 6, 10), skinMat, 0, -0.04, 0);
    addPart(shin, new THREE.CylinderGeometry(0.048, 0.046, 0.10, 12), sockMat, 0, -0.12, 0);
    addPart(shin, new THREE.SphereGeometry(0.062, 12, 10), shoeMat, 0, -0.20, 0.025, 0, 0, 0, 0.92, 0.72, 1.38);
    addPart(shin, new THREE.BoxGeometry(0.11, 0.032, 0.168), soleMat, 0, -0.244, 0.025);
    leg.shin = shin;
    bodyPivot.add(leg);
    return leg;
  };
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  const snackMouth = addPart(
    headPivot,
    new THREE.SphereGeometry(0.032, 10, 8),
    getSharedMat("#b83c48", 0.55, 0.02),
    0,
    0.158,
    0.254,
    0,
    0,
    0,
    1.1,
    0.7,
    0.55,
  );
  snackMouth.name = "chibi-snack-mouth";
  snackMouth.visible = false;

  let fishingRod = null;
  if (includeFishingRod) {
    fishingRod = buildFishingRod();
    fishingRod.group.position.set(0, -0.13, 0.02);
    fishingRod.group.rotation.set(0.45, 0, 0);
    rightArm.forearm.add(fishingRod.group);
  }

  const snackProps = buildSnackProps();
  snackProps.group.position.set(0, -0.145, 0.03);
  snackProps.group.rotation.set(0.35, 0, 0);
  rightArm.forearm.add(snackProps.group);

  return {
    id: avatarId,
    kind: "human",
    root,
    bodyPivot,
    torsoPivot,
    headPivot,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    scarfTailL,
    scarfTailR,
    hairPigtailL,
    hairPigtailR,
    fishingRod,
    snackProps,
    snackMouth,
    headTopY: 1.46,
    baseBodyY: 0.44,
  };
}

function buildAnimalRig(avatarId, { includeFishingRod = true } = {}) {
  const root = new THREE.Group();
  root.name = `chibi-${avatarId}`;

  const palette = {
    dog: {
      fur: "#f1b96b",
      belly: "#fce5bd",
      ear: "#b97334",
      collar: "#d93636",
      nose: "#282220",
      paw: "#fbe6c4",
    },
    cat: {
      fur: "#f7a53e",
      belly: "#fde8c8",
      ear: "#f5942c",
      collar: "#2f9c76",
      nose: "#f07c86",
      paw: "#fef0d8",
    },
    cow: {
      fur: "#e6af5d",
      belly: "#fde9ca",
      ear: "#9c5e2c",
      collar: "#cc3a3a",
      nose: "#eb9a9a",
      paw: "#47352c",
    },
    buffalo: {
      fur: "#48505b",
      belly: "#606a78",
      ear: "#3a404a",
      collar: "#d48d2a",
      nose: "#2a2e36",
      paw: "#23262c",
    },
  }[avatarId];

  const furMat = getSharedMat(palette.fur, 0.78, 0.02);
  const bellyMat = getSharedMat(palette.belly, 0.80, 0.02);
  const earMat = getSharedMat(palette.ear, 0.78, 0.02);
  const innerEarMat = getSharedMat("#f6a6b2", 0.72, 0.02);
  const collarMat = getSharedMat(palette.collar, 0.48, 0.08);
  const goldMat = getSharedMat("#ffd34e", 0.25, 0.72);
  const hornMat = getSharedMat(avatarId === "buffalo" ? "#262a31" : "#f4e6c8", 0.45, 0.12);
  const noseMat = getSharedMat(palette.nose, 0.35, 0.08);
  const pawMat = getSharedMat(palette.paw, avatarId === "cow" || avatarId === "buffalo" ? 0.55 : 0.78, 0.05);

  const bodyPivot = new THREE.Group();
  bodyPivot.position.set(0, 0.38, 0);
  root.add(bodyPivot);

  // Spine pivot sits horizontally (0 rad) when walking/running on 4 legs, and rotates upright (-0.75 rad) when riding the bike!
  const spinePivot = new THREE.Group();
  bodyPivot.add(spinePivot);

  // Plump Chibi Animal Torso along Z axis
  addPart(
    spinePivot,
    new THREE.SphereGeometry(0.195, 20, 16),
    furMat,
    0,
    0.04,
    0.02,
    0,
    0,
    0,
    0.98,
    0.94,
    1.36,
  );
  // Soft cream/highlight underbelly
  addPart(
    spinePivot,
    new THREE.SphereGeometry(0.15, 16, 12),
    bellyMat,
    0,
    -0.02,
    0.06,
    0,
    0,
    0,
    0.85,
    0.72,
    1.15,
  );
  // Decorative cow patches
  if (avatarId === "cow") {
    const patchMat = makeMat("#8b5329", 0.78, 0.02);
    addPart(spinePivot, new THREE.SphereGeometry(0.11, 12, 10), patchMat, 0.13, 0.09, -0.06, 0, 0, 0, 0.6, 0.9, 1.1);
    addPart(spinePivot, new THREE.SphereGeometry(0.09, 12, 10), patchMat, -0.14, 0.11, 0.08, 0, 0, 0, 0.5, 0.85, 0.9);
  }
  // Tabby stripes on cat back
  if (avatarId === "cat") {
    const stripeMat = makeMat("#c56d1c", 0.78, 0.02);
    for (const z of [-0.08, 0.0, 0.08]) {
      addPart(spinePivot, new THREE.TorusGeometry(0.14, 0.018, 6, 14, Math.PI * 0.9), stripeMat, 0, 0.09, z, 0, 0, 0);
    }
  }

  // Collar + Golden Bell / Tag at chest-neck junction
  addPart(
    spinePivot,
    new THREE.TorusGeometry(0.135, 0.026, 8, 20),
    collarMat,
    0,
    0.13,
    0.20,
    0.55,
    0,
    0,
  );
  const bell = addPart(
    spinePivot,
    new THREE.SphereGeometry(avatarId === "cow" ? 0.045 : 0.036, 12, 10),
    goldMat,
    0,
    0.05,
    0.30,
  );
  bell.userData.keepSeparate = true;

  // Cute Articulated Head Pivot attached cleanly to neck front
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.21, 0.23);
  spinePivot.add(headPivot);

  const faceTex = createChibiFaceTexture(avatarId);
  const headMat = faceTex
    ? getSharedMat("#ffffff", 0.74, 0.02, `face:${avatarId}`, () => ({ map: faceTex }))
    : furMat;
  addPart(
    headPivot,
    new THREE.SphereGeometry(0.225, 24, 20),
    headMat,
    0,
    0.18,
    0.02,
    0,
    -Math.PI / 2,
    0,
    1.04,
    0.94,
    1.02,
  );

  // Cute protruding 3D Muzzle + Glossy Nose
  addPart(
    headPivot,
    new THREE.SphereGeometry(0.095, 14, 12),
    avatarId === "buffalo" ? furMat : bellyMat,
    0,
    0.125,
    0.20,
    0,
    0,
    0,
    1.18,
    0.78,
    0.85,
  );
  addPart(
    headPivot,
    new THREE.SphereGeometry(avatarId === "cow" || avatarId === "buffalo" ? 0.038 : 0.03, 12, 10),
    noseMat,
    0,
    0.155,
    0.265,
    0,
    0,
    0,
    1.3,
    0.85,
    0.85,
  );

  // Distinct species ears & horns
  const earL = new THREE.Group();
  const earR = new THREE.Group();
  headPivot.add(earL, earR);

  if (avatarId === "dog") {
    earL.position.set(-0.20, 0.24, 0.01);
    earR.position.set(0.20, 0.24, 0.01);
    addPart(earL, new THREE.SphereGeometry(0.088, 12, 10), earMat, -0.02, -0.07, 0.01, 0.1, 0, 0.35, 0.52, 1.45, 0.78);
    addPart(earR, new THREE.SphereGeometry(0.088, 12, 10), earMat, 0.02, -0.07, 0.01, 0.1, 0, -0.35, 0.52, 1.45, 0.78);
  } else if (avatarId === "cat") {
    earL.position.set(-0.14, 0.35, 0.01);
    earR.position.set(0.14, 0.35, 0.01);
    addPart(earL, new THREE.ConeGeometry(0.075, 0.15, 4), earMat, 0, 0.05, 0, 0.12, Math.PI / 4, 0.32);
    addPart(earL, new THREE.ConeGeometry(0.045, 0.10, 4), innerEarMat, 0, 0.04, 0.016, 0.12, Math.PI / 4, 0.32);
    addPart(earR, new THREE.ConeGeometry(0.075, 0.15, 4), earMat, 0, 0.05, 0, 0.12, Math.PI / 4, -0.32);
    addPart(earR, new THREE.ConeGeometry(0.045, 0.10, 4), innerEarMat, 0, 0.04, 0.016, 0.12, Math.PI / 4, -0.32);
  } else if (avatarId === "cow") {
    earL.position.set(-0.21, 0.24, -0.01);
    earR.position.set(0.21, 0.24, -0.01);
    addPart(earL, new THREE.SphereGeometry(0.075, 12, 10), earMat, -0.06, -0.02, 0, 0, 0, 1.15, 0.55, 1.35, 0.75);
    addPart(earR, new THREE.SphereGeometry(0.075, 12, 10), earMat, 0.06, -0.02, 0, 0, 0, -1.15, 0.55, 1.35, 0.75);
    // Short rounded ivory cow horns
    for (const sx of [-1, 1]) {
      addPart(headPivot, new THREE.ConeGeometry(0.036, 0.105, 10), hornMat, sx * 0.13, 0.365, 0.02, 0.15, 0, -sx * 0.35);
    }
  } else if (avatarId === "buffalo") {
    earL.position.set(-0.21, 0.21, -0.02);
    earR.position.set(0.21, 0.21, -0.02);
    addPart(earL, new THREE.SphereGeometry(0.072, 12, 10), earMat, -0.06, -0.03, 0, 0, 0, 1.25, 0.5, 1.35, 0.75);
    addPart(earR, new THREE.SphereGeometry(0.072, 12, 10), earMat, 0.06, -0.03, 0, 0, 0, -1.25, 0.5, 1.35, 0.75);
    // Iconic crescent Vietnamese water buffalo horns sweeping out & up
    for (const sx of [-1, 1]) {
      const horn = new THREE.Mesh(
        new THREE.TorusGeometry(0.15, 0.034, 10, 18, Math.PI * 0.72),
        hornMat,
      );
      horn.position.set(sx * 0.17, 0.32, -0.04);
      horn.rotation.set(-0.35, sx * 0.35, sx > 0 ? -Math.PI * 0.18 : Math.PI * 0.46);
      horn.castShadow = true;
      headPivot.add(horn);
    }
  }

  // Articulated Wagging Tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.10, -0.22);
  spinePivot.add(tailPivot);
  if (avatarId === "cat") {
    addPart(tailPivot, new THREE.TorusGeometry(0.12, 0.032, 8, 16, Math.PI * 1.15), furMat, 0, 0.10, -0.08, 0, Math.PI / 2, 0.3);
  } else if (avatarId === "dog") {
    addPart(tailPivot, new THREE.CapsuleGeometry(0.036, 0.14, 6, 10), furMat, 0, 0.08, -0.06, -0.6, 0, 0);
  } else {
    // Cow / buffalo rope-like tail with tuft tip
    addPart(tailPivot, new THREE.CylinderGeometry(0.018, 0.014, 0.22, 8), furMat, 0, -0.07, -0.05, 0.35, 0, 0);
    addPart(tailPivot, new THREE.SphereGeometry(0.038, 10, 8), earMat, 0, -0.17, -0.09);
  }

  // 4 Articulated Legs attached to bodyPivot (stay grounded cleanly in walk/run, fold into handlebars & pedals in bike)
  const makeAnimalLimb = (x, z, len = 0.24) => {
    const leg = new THREE.Group();
    leg.position.set(x, -0.06, z);
    addPart(leg, new THREE.CapsuleGeometry(0.052, len, 6, 10), furMat, 0, -len * 0.45, 0);
    addPart(leg, new THREE.SphereGeometry(0.056, 12, 10), pawMat, 0, -len * 0.92 - 0.02, 0.02, 0, 0, 0, 0.95, 0.72, 1.25);
    bodyPivot.add(leg);
    return leg;
  };

  const frontLeftLeg = makeAnimalLimb(-0.12, 0.15, 0.25);
  const frontRightLeg = makeAnimalLimb(0.12, 0.15, 0.25);
  const backLeftLeg = makeAnimalLimb(-0.12, -0.15, 0.25);
  const backRightLeg = makeAnimalLimb(0.12, -0.15, 0.25);

  const snackMouth = addPart(
    headPivot,
    new THREE.SphereGeometry(0.028, 10, 8),
    getSharedMat("#c44252", 0.55, 0.02),
    0,
    0.095,
    0.242,
    0,
    0,
    0,
    1.15,
    0.65,
    0.55,
  );
  snackMouth.name = "chibi-snack-mouth";
  snackMouth.visible = false;

  let fishingRod = null;
  if (includeFishingRod) {
    fishingRod = buildFishingRod();
    fishingRod.group.position.set(0, -0.18, 0.04);
    fishingRod.group.rotation.set(0.35, 0, 0);
    frontRightLeg.add(fishingRod.group);
  }

  const snackProps = buildSnackProps();
  snackProps.group.position.set(0, -0.22, 0.045);
  snackProps.group.rotation.set(0.32, 0, 0);
  frontRightLeg.add(snackProps.group);

  return {
    id: avatarId,
    kind: "animal",
    root,
    bodyPivot,
    spinePivot,
    headPivot,
    earL,
    earR,
    bell,
    tailPivot,
    frontLeftLeg,
    frontRightLeg,
    backLeftLeg,
    backRightLeg,
    fishingRod,
    snackProps,
    snackMouth,
    headTopY: avatarId === "buffalo" ? 1.18 : 1.12,
    baseBodyY: 0.38,
  };
}

export function buildChibiActor(
  avatarId = "boy",
  { includeBike = true, includeFishingRod = true } = {},
) {
  const id = cleanAvatarId(avatarId);
  const meta = getAvatarMeta(id);
  const actor = new THREE.Group();
  actor.name = "chibi-actor";

  const character =
    meta.kind === "human"
      ? buildHumanRig(id, { includeFishingRod })
      : buildAnimalRig(id, { includeFishingRod });
  if (id === "scholar" || id === "ao-dai-woman") addTraditionalOutfit(character,id === "ao-dai-woman");
  const bike = includeBike ? buildChibiBicycle(meta.bikeColor) : null;
  if (bike) {
    bike.group.visible = false;
    actor.add(bike.group);
  }

  actor.add(character.root);

  return {
    avatarId: id,
    meta,
    actor,
    character,
    bike,
    wheels: bike?.wheels || [],
    crank: bike?.crank || null,
    headTopY: character.headTopY,
  };
}

export function animateChibiActor(
  rig,
  {
    stance = "idle",
    speed = 0,
    phase = 0,
    idleTime = 0,
    pedalPhase = 0,
    steer = 0,
    fishState = null,
    snackState = null,
    rideState = null,
    combatAnim = null,
  } = {},
) {
  if (!rig || !rig.character) return;
  const char = rig.character;
  animateTraditionalOutfit(char,{stance,speed,phase,idleTime});
  updateEquippedGearAnimation(rig, { stance, idleTime });
  const bike = rig.bike;
  const isBike = Boolean(bike) && stance === "bike";
  const isFish = stance === "fish";
  const isBoat = stance === "boat";
  const isCruise = stance === "cruise";
  const isCafe = stance === "cafe";
  const isSnack = stance === "snack";
  const isRide = stance === "ride";
  const isRun = stance === "run";
  const isWalk = stance === "walk";
  const absSpeed = Math.abs(speed);

  const sKind =
    typeof snackState === "string"
      ? snackState
      : snackState?.kind || snackState?.item || "yogurt";
  const sBitePulse =
    typeof snackState === "object" && Number.isFinite(snackState?.bitePulse)
      ? snackState.bitePulse
      : 0;
  const hasExplicitPhase =
    typeof snackState === "object" && Number.isFinite(snackState?.phase);
  const snackEatCycle = hasExplicitPhase
    ? Math.pow(0.5 - 0.5 * Math.cos(snackState.phase * 2), 0.72)
    : Math.pow(
        0.5 - 0.5 * Math.cos(idleTime * 2.6 + sBitePulse * 1.45),
        0.72,
      );
  const snackChew = Math.abs(Math.sin(idleTime * 11.5 + sBitePulse));
  if (char.snackProps?.group) {
    char.snackProps.group.visible = isSnack;
    if (isSnack) {
      for (const [key, mesh] of Object.entries(char.snackProps.items || {})) {
        mesh.visible = key === sKind;
      }
      if (char.snackProps.mouthTip) {
        if (sKind === "drink") {
          char.snackProps.mouthTip.position.set(0.015, 0.203, 0.006);
        } else if (sKind === "candy") {
          char.snackProps.mouthTip.position.set(0, 0.142, -0.004);
        } else {
          char.snackProps.mouthTip.position.set(0.012, 0.136, 0.006);
        }
      }
      const basePitch = char.kind === "animal" ? 0.36 : 1.32;
      if (sKind === "drink") {
        char.snackProps.group.rotation.set(
          basePitch + snackEatCycle * 0.36,
          0,
          0.08,
        );
      } else {
        char.snackProps.group.rotation.set(
          basePitch + 0.12 + snackEatCycle * 0.38,
          0,
          0.08,
        );
      }
    }
  }
  if (char.snackMouth) {
    char.snackMouth.visible = isSnack;
    if (isSnack) {
      const mouthOpen =
        sKind === "drink"
          ? 0.4 + snackEatCycle * 0.75
          : 0.35 + snackChew * 1.15 * (0.35 + snackEatCycle * 0.65);
      char.snackMouth.scale.set(
        sKind === "drink" ? 0.72 : 1.08 + snackChew * 0.18,
        mouthOpen,
        0.55,
      );
    }
  }

  if (bike) {
    bike.group.visible = isBike;
    if (isBike && bike.steerPivot) {
      bike.steerPivot.rotation.y = steer * 0.42;
      bike.pedalL.rotation.x = -pedalPhase;
      bike.pedalR.rotation.x = -pedalPhase;
    }
  }
  const fishWeightMap = {
    "ca-bong": 0.52,
    "ca-diec": 0.74,
    "ca-ro-phi": 0.96,
    "ca-chep": 1.24,
    "ca-koi": 1.5,
  };
  const fPhase =
    typeof fishState === "string" ? fishState : fishState?.phase || "ready";
  const fSpeciesId =
    typeof fishState === "object"
      ? fishState?.speciesId || fishState?.species?.id || null
      : null;
  const fResultTimer =
    typeof fishState === "object" && Number.isFinite(fishState?.resultTimer)
      ? fishState.resultTimer
      : 0;
  const fPullPulse =
    typeof fishState === "object" && Number.isFinite(fishState?.pullPulse)
      ? Math.max(0, Math.min(1, fishState.pullPulse))
      : 0;
  const fWeight = fishWeightMap[fSpeciesId] || 0.85;

  if (char.fishingRod?.group) {
    char.fishingRod.group.visible = isFish;
    const rod = char.fishingRod;
    if (isFish) {
      const biteJitter =
        fPhase === "bite"
          ? Math.sin(idleTime * 28) * 0.08
          : fPhase === "reeling"
            ? Math.sin(idleTime * 19) * (0.045 + fPullPulse * 0.05)
            : Math.sin(idleTime * 2.2) * 0.022;
      const heaveWave =
        fPhase === "reeling"
          ? Math.sin(idleTime * 11.5) * (0.14 + fPullPulse * 0.14)
          : 0;

      rod.rodPivot.rotation.x =
        fPhase === "caught"
          ? -0.58 - fWeight * 0.09 + Math.sin(idleTime * 9) * 0.05
          : fPhase === "reeling"
            ? -0.44 - fWeight * 0.11 - fPullPulse * 0.18 + heaveWave
            : fPhase === "bite"
              ? 0.18 + biteJitter
              : Math.sin(idleTime * 1.4) * 0.04;
      rod.rodPivot.rotation.z =
        fPhase === "reeling"
          ? Math.sin(idleTime * 14) * (0.06 + fWeight * 0.04)
          : fPhase === "caught"
            ? Math.sin(idleTime * 7) * 0.045
            : 0;

      if (rod.rodTipPivot) {
        // Upper rod tip flexes visibly forward/down when fighting heavy fish or hoisting it up
        const flex =
          fPhase === "reeling"
            ? 0.24 + fWeight * 0.22 + fPullPulse * 0.16 + Math.abs(Math.sin(idleTime * 17)) * 0.08
            : fPhase === "caught"
              ? 0.14 + fWeight * 0.18 + Math.sin(idleTime * 11) * 0.045
              : fPhase === "bite"
                ? 0.12 + Math.abs(biteJitter)
                : 0.02;
        rod.rodTipPivot.rotation.x = flex;
      }

      if (rod.waterSplash) {
        const showSplash =
          fPhase === "bite" ||
          fPhase === "reeling" ||
          (fPhase === "caught" && fResultTimer > 1.35);
        rod.waterSplash.visible = showSplash;
        if (showSplash) {
          const pulse = 0.85 + ((idleTime * (fPhase === "reeling" ? 3.2 : 2.1)) % 1) * (0.65 + fWeight * 0.35);
          rod.waterSplash.scale.set(pulse, 1, pulse);
        }
      }

      if (fPhase === "caught" && fSpeciesId && rod.caughtFishMeshes?.[fSpeciesId]) {
        const lift = Math.max(0.18, Math.min(1, (2.5 - fResultTimer) / (0.65 + fWeight * 0.22)));
        const lineScale = 1 - lift * 0.56;
        if (rod.line) {
          rod.line.scale.y = lineScale;
          rod.line.position.y = -0.46 * lineScale;
        }
        rod.bobber.position.y = -0.92 * lineScale;
        rod.caughtFishAnchor.visible = true;
        rod.caughtFishAnchor.position.set(0, rod.bobber.position.y - 0.16, 0);
        rod.caughtFishAnchor.rotation.set(
          Math.sin(idleTime * 15) * (0.14 + fWeight * 0.05),
          idleTime * (1.5 + 0.5 / fWeight),
          Math.sin(idleTime * 19) * (0.2 + fWeight * 0.08),
        );
        for (const [id, mesh] of Object.entries(rod.caughtFishMeshes)) {
          const active = id === fSpeciesId;
          mesh.visible = active;
          if (active && mesh.userData.tailPivot) {
            mesh.userData.tailPivot.rotation.y = Math.sin(idleTime * 26) * 0.48;
          }
        }
      } else {
        if (rod.line) {
          rod.line.scale.y = 1;
          rod.line.position.y = -0.46;
        }
        rod.bobber.position.y = -0.92 + biteJitter;
        if (rod.caughtFishAnchor) {
          rod.caughtFishAnchor.visible = false;
          for (const mesh of Object.values(rod.caughtFishMeshes || {})) {
            mesh.visible = false;
          }
        }
      }
    } else {
      if (rod.rodTipPivot) rod.rodTipPivot.rotation.x = 0;
      if (rod.waterSplash) rod.waterSplash.visible = false;
      if (rod.caughtFishAnchor) {
        rod.caughtFishAnchor.visible = false;
        for (const mesh of Object.values(rod.caughtFishMeshes || {})) {
          mesh.visible = false;
        }
      }
    }
  }

  if (char.kind === "human") {
    if (isBike) {
      // Seated on bike saddle at (0, 0.635, -0.18), feet cranking pedals, hands gripping handlebars
      char.bodyPivot.position.set(0, 0.62, -0.17);
      char.bodyPivot.rotation.set(0, 0, 0);
      char.torsoPivot.rotation.set(0.24, 0, 0);
      char.headPivot.rotation.set(-0.2, steer * 0.16, 0);

      // Legs pedal cleanly around crank at (0, 0.26, -0.05) relative to bike
      const crankRadius = 0.085;
      const pL = pedalPhase;
      const pR = pedalPhase + Math.PI;
      char.leftLeg.position.set(-0.125, -0.02 + Math.sin(pL) * crankRadius, 0.07 + Math.cos(pL) * 0.05);
      char.rightLeg.position.set(0.125, -0.02 + Math.sin(pR) * crankRadius, 0.07 + Math.cos(pR) * 0.05);
      char.leftLeg.rotation.set(-0.72 + Math.cos(pL) * 0.26, 0, 0);
      char.rightLeg.rotation.set(-0.72 + Math.cos(pR) * 0.26, 0, 0);
      char.leftLeg.shin.rotation.set(0.76 - Math.cos(pL) * 0.24, 0, 0);
      char.rightLeg.shin.rotation.set(0.76 - Math.cos(pR) * 0.24, 0, 0);

      // Arms reach forward smoothly to grip handlebars at y≈0.78, z≈0.16
      char.leftArm.rotation.set(-1.12, 0, -0.08);
      char.rightArm.rotation.set(-1.12, 0, 0.08);
      char.leftArm.forearm.rotation.set(-0.28, 0, 0);
      char.rightArm.forearm.rotation.set(-0.28, 0, 0);

      const wind = Math.sin(idleTime * 8 + absSpeed) * 0.06;
      char.scarfTailL.rotation.x = 0.22 + wind;
      char.scarfTailR.rotation.x = 0.22 - wind;
      if (char.hairPigtailL) {
        char.hairPigtailL.rotation.x = 0.15 + wind * 1.4;
        char.hairPigtailR.rotation.x = 0.15 - wind * 1.4;
      }
      return;
    }

    if (isFish) {
      const breathe = Math.sin(idleTime * 2.1);
      const isReeling = fPhase === "reeling";
      const isCaught = fPhase === "caught";
      const strainLean = isReeling
        ? -0.22 - fWeight * 0.11 - fPullPulse * 0.12 + Math.sin(idleTime * 11.5) * 0.06
        : isCaught
          ? -0.2 - fWeight * 0.08
          : 0.08 + breathe * 0.02;
      const yank = isReeling
        ? -0.26 - fPullPulse * 0.22 + Math.sin(idleTime * 11.5) * 0.2
        : isCaught
          ? -0.34 - fWeight * 0.08
          : 0;
      char.bodyPivot.position.set(0, isReeling ? 0.315 : 0.34, isReeling ? -0.045 : -0.02);
      char.bodyPivot.rotation.set(0, 0, isReeling ? Math.sin(idleTime * 14) * 0.04 : 0);
      char.torsoPivot.rotation.set(strainLean, 0, 0);
      char.headPivot.rotation.set(
        isReeling ? 0.22 : isCaught ? -0.05 : 0.14 + breathe * 0.03,
        Math.sin(idleTime * 0.65) * 0.08,
        0,
      );

      char.leftLeg.position.set(-0.105, -0.02, 0.03);
      char.rightLeg.position.set(0.105, -0.02, 0.03);
      char.leftLeg.rotation.set(-1.32, 0, 0.05);
      char.rightLeg.rotation.set(-1.32, 0, -0.05);
      char.leftLeg.shin.rotation.set(1.18 + Math.sin(idleTime * 1.3) * 0.08, 0, 0);
      char.rightLeg.shin.rotation.set(1.18 - Math.sin(idleTime * 1.3) * 0.08, 0, 0);

      char.leftArm.rotation.set(-0.78 + yank * 0.65, 0.16, 0.05);
      char.rightArm.rotation.set(-0.88 + yank, -0.1, -0.05);
      char.leftArm.forearm.rotation.set(isReeling ? -0.58 : -0.35, 0, 0);
      char.rightArm.forearm.rotation.set(isReeling ? -0.52 : -0.32, 0, 0);
      char.scarfTailL.rotation.x = 0.08 + breathe * 0.03 + (isReeling ? 0.16 : 0);
      char.scarfTailR.rotation.x = 0.08 - breathe * 0.03 + (isReeling ? 0.16 : 0);
      return;
    }

    if (isBoat) {
      const pL = pedalPhase;
      const pR = pedalPhase + Math.PI;
      char.bodyPivot.position.set(0, 0.56, -0.14);
      char.bodyPivot.rotation.set(0, 0, 0);
      char.torsoPivot.rotation.set(0.08, 0, 0);
      char.headPivot.rotation.set(-0.04, steer * 0.18, 0);

      char.leftLeg.position.set(-0.115, -0.02, 0.06 + Math.cos(pL) * 0.05);
      char.rightLeg.position.set(0.115, -0.02, 0.06 + Math.cos(pR) * 0.05);
      char.leftLeg.rotation.set(-1.05 + Math.cos(pL) * 0.24, 0, 0);
      char.rightLeg.rotation.set(-1.05 + Math.cos(pR) * 0.24, 0, 0);
      char.leftLeg.shin.rotation.set(0.95 - Math.cos(pL) * 0.2, 0, 0);
      char.rightLeg.shin.rotation.set(0.95 - Math.cos(pR) * 0.2, 0, 0);

      char.leftArm.rotation.set(-0.74, 0.12, 0.08);
      char.rightArm.rotation.set(-0.74, -0.12, -0.08);
      char.leftArm.forearm.rotation.set(-0.42, 0, 0);
      char.rightArm.forearm.rotation.set(-0.42, 0, 0);
      const wind = Math.sin(idleTime * 5 + absSpeed) * 0.05;
      char.scarfTailL.rotation.x = 0.14 + wind;
      char.scarfTailR.rotation.x = 0.14 - wind;
      return;
    }

    if (isCruise) {
      const sway = Math.sin(idleTime * 1.8);
      const clap = Math.sin(idleTime * 4.2);
      char.bodyPivot.position.set(0, 0.34, 0);
      char.bodyPivot.rotation.set(0, 0, 0);
      char.torsoPivot.rotation.set(
        0.03 + Math.sin(idleTime * 2.1) * 0.025,
        sway * 0.06,
        sway * 0.03,
      );
      char.headPivot.rotation.set(
        Math.sin(idleTime * 2.4) * 0.04,
        sway * 0.14,
        0,
      );

      char.leftLeg.position.set(-0.105, -0.02, 0.03);
      char.rightLeg.position.set(0.105, -0.02, 0.03);
      char.leftLeg.rotation.set(-1.35, 0, 0.04);
      char.rightLeg.rotation.set(-1.35, 0, -0.04);
      char.leftLeg.shin.rotation.set(1.28, 0, 0);
      char.rightLeg.shin.rotation.set(1.28, 0, 0);

      char.leftArm.rotation.set(-0.68, 0.24 + clap * 0.06, 0.06);
      char.rightArm.rotation.set(-0.68, -0.24 - clap * 0.06, -0.06);
      char.leftArm.forearm.rotation.set(-0.55, 0, 0);
      char.rightArm.forearm.rotation.set(-0.55, 0, 0);
      const wind = Math.sin(idleTime * 4.5 + absSpeed) * 0.04;
      char.scarfTailL.rotation.x = 0.1 + wind;
      char.scarfTailR.rotation.x = 0.1 - wind;
      return;
    }

    if (isCafe) {
      const sipCycle = Math.max(0, Math.sin(idleTime * 0.55));
      const sway = Math.sin(idleTime * 1.15);
      char.bodyPivot.position.set(0, 0.34, -0.01);
      char.bodyPivot.rotation.set(0, 0, 0);
      char.torsoPivot.rotation.set(0.05 + sipCycle * 0.04, sway * 0.05, 0);
      char.headPivot.rotation.set(
        -0.02 + Math.sin(idleTime * 0.9) * 0.03 + sipCycle * 0.06,
        sway * 0.14,
        0,
      );

      char.leftLeg.position.set(-0.105, -0.02, 0.03);
      char.rightLeg.position.set(0.105, -0.02, 0.03);
      char.leftLeg.rotation.set(-1.35, 0, 0.04);
      char.rightLeg.rotation.set(-1.35, 0, -0.04);
      char.leftLeg.shin.rotation.set(1.26, 0, 0);
      char.rightLeg.shin.rotation.set(1.26, 0, 0);

      char.leftArm.rotation.set(-0.56, 0.14, 0.06);
      char.leftArm.forearm.rotation.set(-0.52, 0, 0);
      char.rightArm.rotation.set(-0.62 - sipCycle * 0.52, -0.18, -0.06);
      char.rightArm.forearm.rotation.set(-0.56 - sipCycle * 0.42, 0, 0);
      const breathe = Math.sin(idleTime * 1.9) * 0.025;
      char.scarfTailL.rotation.x = 0.09 + breathe;
      char.scarfTailR.rotation.x = 0.09 - breathe;
      return;
    }

    if (isSnack) {
      const breathe = Math.sin(idleTime * 2.2);
      const chewBob = Math.sin(idleTime * 11.5) * 0.045 * (1 - snackEatCycle * 0.45);
      char.bodyPivot.position.set(0, char.baseBodyY + breathe * 0.006, 0);
      char.bodyPivot.rotation.set(0, 0, 0);
      char.torsoPivot.rotation.set(
        0.03 + snackEatCycle * 0.04,
        Math.sin(idleTime * 1.1) * 0.04,
        0,
      );
      const headPitch =
        sKind === "drink"
          ? -0.09 * snackEatCycle + chewBob * 0.4
          : 0.14 * snackEatCycle + chewBob;
      char.headPivot.rotation.set(headPitch, Math.sin(idleTime * 0.9) * 0.06, 0);

      char.leftLeg.position.set(-0.095, -0.02, 0);
      char.rightLeg.position.set(0.095, -0.02, 0);
      char.leftLeg.rotation.set(0, 0, 0.04);
      char.rightLeg.rotation.set(0, 0, -0.04);
      char.leftLeg.shin.rotation.set(0, 0, 0);
      char.rightLeg.shin.rotation.set(0, 0, 0);

      char.leftArm.rotation.set(-0.36, 0.16, 0.12);
      char.leftArm.forearm.rotation.set(-0.48, 0, 0);
      // Raise right hand holding yogurt / drink / pulled candy directly toward mouth
      char.rightArm.rotation.set(
        -0.88 - snackEatCycle * 0.22,
        -0.34 - snackEatCycle * 0.26,
        -0.04,
      );
      char.rightArm.forearm.rotation.set(
        -0.42 - snackEatCycle * 0.22,
        0,
        -0.30 - snackEatCycle * 0.36,
      );

      char.scarfTailL.rotation.x = 0.1 + breathe * 0.03;
      char.scarfTailR.rotation.x = 0.1 - breathe * 0.03;
      if (char.hairPigtailL) {
        char.hairPigtailL.rotation.x = breathe * 0.04;
        char.hairPigtailR.rotation.x = breathe * 0.04;
      }
      return;
    }

    if (isRide) {
      const cheer = Math.max(0, Math.min(1, Number(rideState?.cheer) || 0));
      const standing = Boolean(rideState?.standing);
      const sway = Math.sin(idleTime * 2.8);
      const wave = Math.sin(idleTime * 6.5);
      char.bodyPivot.position.set(0, standing ? char.baseBodyY : 0.34, standing ? 0 : -0.01);
      char.bodyPivot.rotation.set(0, 0, sway * 0.04);
      char.torsoPivot.rotation.set(-0.04 + sway * 0.04, sway * 0.06, 0);
      char.headPivot.rotation.set(-0.06 - cheer * 0.08, sway * 0.14, 0);

      char.leftLeg.position.set(-0.105, -0.02, standing ? 0 : 0.03);
      char.rightLeg.position.set(0.105, -0.02, standing ? 0 : 0.03);
      if (standing) {
        char.leftLeg.rotation.set(sway * 0.14, 0, 0.05);
        char.rightLeg.rotation.set(-sway * 0.14, 0, -0.05);
        char.leftLeg.shin.rotation.set(0.18, 0, 0);
        char.rightLeg.shin.rotation.set(0.18, 0, 0);
      } else {
        char.leftLeg.rotation.set(-1.32, 0, 0.05);
        char.rightLeg.rotation.set(-1.32, 0, -0.05);
        char.leftLeg.shin.rotation.set(1.22 + wave * 0.08, 0, 0);
        char.rightLeg.shin.rotation.set(1.22 - wave * 0.08, 0, 0);
      }

      const armRaise = -1.05 - cheer * 1.15;
      char.leftArm.rotation.set(armRaise + wave * (0.14 + cheer * 0.2), 0.12, -0.15 - cheer * 0.25);
      char.rightArm.rotation.set(armRaise - wave * (0.14 + cheer * 0.2), -0.12, 0.15 + cheer * 0.25);
      char.leftArm.forearm.rotation.set(-0.32, 0, 0);
      char.rightArm.forearm.rotation.set(-0.32, 0, 0);

      const wind = Math.sin(idleTime * 6.5) * (0.08 + cheer * 0.08);
      char.scarfTailL.rotation.x = 0.22 + wind;
      char.scarfTailR.rotation.x = 0.22 - wind;
      if (char.hairPigtailL) {
        char.hairPigtailL.rotation.x = 0.18 + wind * 1.3;
        char.hairPigtailR.rotation.x = 0.18 - wind * 1.3;
      }
      return;
    }

    // Reset hip X/Z & leg positions for ground standing/walking/running
    char.leftLeg.position.set(-0.095, -0.02, 0);
    char.rightLeg.position.set(0.095, -0.02, 0);

    if (isWalk || isRun) {
      const freq = isRun ? 1.35 : 1.0;
      const p = phase * freq;
      const s = Math.sin(p);
      const c = Math.cos(p);
      const hop = isRun ? Math.abs(s) * 0.075 : Math.abs(s) * 0.028;
      const stride = isRun ? 0.78 : 0.44;
      const armSwing = isRun ? 0.88 : 0.46;

      char.bodyPivot.position.set(0, char.baseBodyY + hop, 0);
      char.bodyPivot.rotation.set(0, 0, 0);
      char.torsoPivot.rotation.set(isRun ? 0.24 : 0.06, s * 0.06, 0);
      char.headPivot.rotation.set(isRun ? -0.18 : -0.03, steer * 0.18 - s * 0.04, 0);

      char.leftLeg.rotation.set(s * stride, 0, 0);
      char.rightLeg.rotation.set(-s * stride, 0, 0);
      // High knee bend on back-swing matching chibi sprite sheet in reference!
      char.leftLeg.shin.rotation.set(
        isRun ? Math.max(0.08, -c * 0.95 + 0.35) : Math.max(0, -c * 0.36 + 0.1),
        0,
        0,
      );
      char.rightLeg.shin.rotation.set(
        isRun ? Math.max(0.08, c * 0.95 + 0.35) : Math.max(0, c * 0.36 + 0.1),
        0,
        0,
      );

      char.leftArm.rotation.set(-s * armSwing, 0, 0.06);
      char.rightArm.rotation.set(s * armSwing, 0, -0.06);
      const elbowBend = isRun ? -0.92 : -0.24;
      char.leftArm.forearm.rotation.set(elbowBend, 0, 0);
      char.rightArm.forearm.rotation.set(elbowBend, 0, 0);

      const flutter = Math.sin(p * 1.4) * (isRun ? 0.14 : 0.05);
      char.scarfTailL.rotation.x = 0.14 + flutter;
      char.scarfTailR.rotation.x = 0.14 - flutter;
      if (char.hairPigtailL) {
        char.hairPigtailL.rotation.x = (isRun ? 0.28 : 0.08) + flutter;
        char.hairPigtailR.rotation.x = (isRun ? 0.28 : 0.08) - flutter;
      }
    } else {
      // Idle pose: relaxed breathing + cheerful subtle chibi wave on left arm (like 1st pose of reference sheet!)
      const breathe = Math.sin(idleTime * 2.4);
      const waveCycle = Math.sin(idleTime * 3.8);
      char.bodyPivot.position.set(0, char.baseBodyY + breathe * 0.008, 0);
      char.bodyPivot.rotation.set(0, 0, 0);
      char.torsoPivot.rotation.set(0, 0, 0);
      char.headPivot.rotation.set(breathe * 0.03, Math.sin(idleTime * 0.9) * 0.06, 0);

      char.leftLeg.rotation.set(0, 0, 0.03);
      char.rightLeg.rotation.set(0, 0, -0.03);
      char.leftLeg.shin.rotation.set(0, 0, 0);
      char.rightLeg.shin.rotation.set(0, 0, 0);

      char.leftArm.rotation.set(0.04, 0, 0.08);
      char.leftArm.forearm.rotation.set(-0.08, 0, 0);
      // Friendly wave pose with right hand raised slightly or relaxed breathing
      const waving = Math.max(0, Math.sin(idleTime * 0.65));
      char.rightArm.rotation.set(-0.12 - waving * 1.15, 0, -0.14 - waving * 0.45);
      char.rightArm.forearm.rotation.set(-0.2 - waving * 0.35, 0, waving * waveCycle * 0.28);

      char.scarfTailL.rotation.x = 0.1 + breathe * 0.03;
      char.scarfTailR.rotation.x = 0.1 - breathe * 0.03;
      if (char.hairPigtailL) {
        char.hairPigtailL.rotation.x = breathe * 0.04;
        char.hairPigtailR.rotation.x = breathe * 0.04;
      }
    }

    if (combatAnim && combatAnim.type) {
      const p = Math.max(0, Math.min(1, Number(combatAnim.progress) || 0));
      const swing = Math.sin(p * Math.PI);
      const snap = Math.sin(Math.min(1, p * 1.35) * Math.PI);
      if (combatAnim.type === "ko") {
        char.bodyPivot.position.set(0, 0.22, 0);
        char.bodyPivot.rotation.set(-Math.PI * 0.44, 0, 0.16);
        char.torsoPivot.rotation.set(0.18, 0, 0);
        char.headPivot.rotation.set(0.25, 0.2, 0);
        char.leftArm.rotation.set(-0.35, 0, 0.55);
        char.rightArm.rotation.set(-0.25, 0, -0.58);
        char.leftLeg.rotation.set(0.18, 0, 0.12);
        char.rightLeg.rotation.set(0.08, 0, -0.14);
      } else if (combatAnim.type === "dodge") {
        char.bodyPivot.position.set(0, char.baseBodyY - 0.12 * swing, 0.08 * swing);
        char.bodyPivot.rotation.set(0.32 * swing, 0, 0);
        char.torsoPivot.rotation.set(0.45 * swing, 0, 0);
        char.headPivot.rotation.set(-0.35 * swing, 0, 0);
        char.leftArm.rotation.set(0.65 * swing, 0, 0.25);
        char.rightArm.rotation.set(0.65 * swing, 0, -0.25);
        char.leftLeg.rotation.set(-0.45 * swing, 0, 0);
        char.rightLeg.rotation.set(0.55 * swing, 0, 0);
      } else if (combatAnim.type === "hit") {
        char.bodyPivot.position.set(0, char.baseBodyY + 0.03 * swing, -0.08 * swing);
        char.torsoPivot.rotation.set(-0.38 * swing, 0.22 * swing, 0);
        char.headPivot.rotation.set(-0.28 * swing, -0.2 * swing, 0);
        char.leftArm.rotation.set(-0.4 * swing, 0, 0.35);
        char.rightArm.rotation.set(-0.4 * swing, 0, -0.35);
      } else if (combatAnim.type === "attack1") {
        char.bodyPivot.position.set(0, char.baseBodyY + 0.04 * swing, 0.08 * swing);
        char.torsoPivot.rotation.set(0.18 * swing, -0.55 * snap, 0);
        char.headPivot.rotation.set(0, 0.35 * snap, 0);
        char.rightArm.rotation.set(-1.75 * snap, -0.35 * snap, -0.28 * snap);
        char.rightArm.forearm.rotation.set(-0.35 * snap, 0, 0);
        char.leftArm.rotation.set(0.38 * snap, 0, 0.22);
      } else if (combatAnim.type === "attack2") {
        char.bodyPivot.position.set(0, char.baseBodyY + 0.05 * swing, 0.1 * swing);
        char.torsoPivot.rotation.set(0.22 * swing, 0.62 * snap, 0);
        char.headPivot.rotation.set(0, -0.38 * snap, 0);
        char.leftArm.rotation.set(-1.82 * snap, 0.42 * snap, 0.28 * snap);
        char.leftArm.forearm.rotation.set(-0.32 * snap, 0, 0);
        char.rightArm.rotation.set(0.45 * snap, 0, -0.22);
      } else if (combatAnim.type === "attack3") {
        const leap = Math.sin(p * Math.PI);
        char.bodyPivot.position.set(0, char.baseBodyY + 0.28 * leap, 0.14 * leap);
        char.torsoPivot.rotation.set(-0.24 + 0.72 * p, 0, 0);
        char.headPivot.rotation.set(-0.18 * (1 - p), 0, 0);
        char.leftArm.rotation.set(-2.35 * (1 - p * 0.45), 0.18, 0.28);
        char.rightArm.rotation.set(-2.35 * (1 - p * 0.45), -0.18, -0.28);
        char.leftArm.forearm.rotation.set(-0.25, 0, 0);
        char.rightArm.forearm.rotation.set(-0.25, 0, 0);
      }
      char.scarfTailL.rotation.x = 0.26 + swing * 0.35;
      char.scarfTailR.rotation.x = 0.26 + swing * 0.28;
    }
    return;
  }

  // Animal Chibi Rigs (dog, cat, cow, buffalo)
  if (isBike) {
    // Anthropomorphic cute upright sitting pose on saddle
    char.bodyPivot.position.set(0, 0.62, -0.16);
    char.bodyPivot.rotation.set(0, 0, 0);
    char.spinePivot.rotation.set(-0.92, 0, 0);
    char.headPivot.rotation.set(0.88, steer * 0.18, 0);
    char.tailPivot.rotation.set(0.4, Math.sin(idleTime * 5 + absSpeed) * 0.28, 0);

    // Front limbs reach forward cleanly onto bicycle handlebars
    char.frontLeftLeg.position.set(-0.15, 0.22, 0.09);
    char.frontRightLeg.position.set(0.15, 0.22, 0.09);
    char.frontLeftLeg.rotation.set(-1.12, 0, -0.14);
    char.frontRightLeg.rotation.set(-1.12, 0, 0.14);

    // Hind limbs pump pedals cleanly around bottom bracket
    const pL = pedalPhase;
    const pR = pedalPhase + Math.PI;
    char.backLeftLeg.position.set(-0.13, -0.05 + Math.sin(pL) * 0.075, 0.08 + Math.cos(pL) * 0.04);
    char.backRightLeg.position.set(0.13, -0.05 + Math.sin(pR) * 0.075, 0.08 + Math.cos(pR) * 0.04);
    char.backLeftLeg.rotation.set(-0.45 + Math.cos(pL) * 0.3, 0, 0);
    char.backRightLeg.rotation.set(-0.45 + Math.cos(pR) * 0.3, 0, 0);

    const flap = Math.sin(idleTime * 6 + absSpeed * 1.2) * 0.08;
    char.earL.rotation.z = flap;
    char.earR.rotation.z = -flap;
    return;
  }

  if (isFish) {
    const isReeling = fPhase === "reeling";
    const isCaught = fPhase === "caught";
    const yank = isReeling
      ? -0.24 - fPullPulse * 0.2 + Math.sin(idleTime * 11.5) * 0.18
      : isCaught
        ? -0.3 - fWeight * 0.07
        : 0;
    char.bodyPivot.position.set(0, isReeling ? 0.315 : 0.34, isReeling ? -0.04 : -0.02);
    char.bodyPivot.rotation.set(0, 0, isReeling ? Math.sin(idleTime * 14) * 0.04 : 0);
    char.spinePivot.rotation.set(
      isReeling ? -1.04 - fWeight * 0.09 - fPullPulse * 0.1 : isCaught ? -0.98 : -0.82,
      0,
      0,
    );
    char.headPivot.rotation.set(isReeling ? 0.96 : 0.84, Math.sin(idleTime * 0.7) * 0.08, 0);
    char.tailPivot.rotation.set(0.3, Math.sin(idleTime * (isReeling ? 8.5 : 3.8)) * 0.28, 0);

    char.frontLeftLeg.position.set(-0.14, 0.14, 0.11);
    char.frontRightLeg.position.set(0.14, 0.14, 0.11);
    char.frontLeftLeg.rotation.set(-0.78 + yank * 0.6, 0, -0.1);
    char.frontRightLeg.rotation.set(-0.88 + yank, 0, 0.1);
    char.backLeftLeg.position.set(-0.12, -0.08, 0.06);
    char.backRightLeg.position.set(0.12, -0.08, 0.06);
    char.backLeftLeg.rotation.set(-1.18, 0, 0);
    char.backRightLeg.rotation.set(-1.18, 0, 0);
    return;
  }

  if (isBoat) {
    const pL = pedalPhase;
    const pR = pedalPhase + Math.PI;
    char.bodyPivot.position.set(0, 0.54, -0.14);
    char.bodyPivot.rotation.set(0, 0, 0);
    char.spinePivot.rotation.set(-0.88, 0, 0);
    char.headPivot.rotation.set(0.82, steer * 0.18, 0);
    char.tailPivot.rotation.set(0.35, Math.sin(idleTime * 4.5 + absSpeed) * 0.28, 0);

    char.frontLeftLeg.position.set(-0.14, 0.14, 0.11);
    char.frontRightLeg.position.set(0.14, 0.14, 0.11);
    char.frontLeftLeg.rotation.set(-0.92, 0, -0.12);
    char.frontRightLeg.rotation.set(-0.92, 0, 0.12);
    char.backLeftLeg.position.set(-0.12, -0.06 + Math.sin(pL) * 0.06, 0.07 + Math.cos(pL) * 0.04);
    char.backRightLeg.position.set(0.12, -0.06 + Math.sin(pR) * 0.06, 0.07 + Math.cos(pR) * 0.04);
    char.backLeftLeg.rotation.set(-0.68 + Math.cos(pL) * 0.26, 0, 0);
    char.backRightLeg.rotation.set(-0.68 + Math.cos(pR) * 0.26, 0, 0);
    return;
  }

  if (isCruise) {
    const sway = Math.sin(idleTime * 1.7);
    char.bodyPivot.position.set(0, 0.35, 0);
    char.bodyPivot.rotation.set(0, 0, sway * 0.02);
    char.spinePivot.rotation.set(-0.92, sway * 0.06, 0);
    char.headPivot.rotation.set(
      0.84 + Math.sin(idleTime * 2.3) * 0.04,
      sway * 0.14,
      0,
    );
    char.tailPivot.rotation.set(0.32, Math.sin(idleTime * 4.5) * 0.32, 0);

    char.frontLeftLeg.position.set(-0.14, 0.14, 0.1);
    char.frontRightLeg.position.set(0.14, 0.14, 0.1);
    char.frontLeftLeg.rotation.set(-0.65, 0, -0.1);
    char.frontRightLeg.rotation.set(-0.65, 0, 0.1);
    char.backLeftLeg.position.set(-0.12, -0.08, 0.06);
    char.backRightLeg.position.set(0.12, -0.08, 0.06);
    char.backLeftLeg.rotation.set(-1.18, 0, 0);
    char.backRightLeg.rotation.set(-1.18, 0, 0);
    return;
  }

  if (isCafe) {
    const sway = Math.sin(idleTime * 1.1);
    const sipCycle = Math.max(0, Math.sin(idleTime * 0.55));
    char.bodyPivot.position.set(0, 0.35, 0);
    char.bodyPivot.rotation.set(0, 0, 0);
    char.spinePivot.rotation.set(-0.9, sway * 0.05, 0);
    char.headPivot.rotation.set(
      0.86 + Math.sin(idleTime * 1.2) * 0.03,
      sway * 0.14,
      0,
    );
    char.tailPivot.rotation.set(0.28, Math.sin(idleTime * 3.1) * 0.25, 0);

    char.frontLeftLeg.position.set(-0.14, 0.14, 0.1);
    char.frontRightLeg.position.set(0.14, 0.14, 0.1);
    char.frontLeftLeg.rotation.set(-0.66, 0, -0.1);
    char.frontRightLeg.rotation.set(-0.66 - sipCycle * 0.48, 0, 0.1);
    char.backLeftLeg.position.set(-0.12, -0.08, 0.06);
    char.backRightLeg.position.set(0.12, -0.08, 0.06);
    char.backLeftLeg.rotation.set(-1.18, 0, 0);
    char.backRightLeg.rotation.set(-1.18, 0, 0);
    return;
  }

  if (isSnack) {
    const sway = Math.sin(idleTime * 1.4);
    const chewNod = Math.sin(idleTime * 11.5) * 0.055;
    char.bodyPivot.position.set(0, 0.35, 0);
    char.bodyPivot.rotation.set(0, 0, 0);
    char.spinePivot.rotation.set(-0.9, sway * 0.05, 0);
    char.headPivot.rotation.set(
      0.86 + (sKind === "drink" ? -0.08 * snackEatCycle : 0.12 * snackEatCycle) + chewNod,
      sway * 0.08,
      0,
    );
    char.tailPivot.rotation.set(0.28, Math.sin(idleTime * 6.5) * 0.44, 0);

    char.frontLeftLeg.position.set(-0.14, 0.14, 0.1);
    char.frontRightLeg.position.set(0.14, 0.16, 0.12);
    char.frontLeftLeg.rotation.set(-0.52, 0, -0.1);
    char.frontRightLeg.rotation.set(
      -1.08 - snackEatCycle * 0.62,
      -0.12,
      -0.28 - snackEatCycle * 0.22,
    );
    char.backLeftLeg.position.set(-0.12, -0.08, 0.06);
    char.backRightLeg.position.set(0.12, -0.08, 0.06);
    char.backLeftLeg.rotation.set(-1.18, 0, 0);
    char.backRightLeg.rotation.set(-1.18, 0, 0);
    const perk = Math.max(0, Math.sin(idleTime * 3.0) - 0.65) * 0.45;
    char.earL.rotation.z = perk;
    char.earR.rotation.z = -perk;
    return;
  }

  if (isRide) {
    const cheer = Math.max(0, Math.min(1, Number(rideState?.cheer) || 0));
    const sway = Math.sin(idleTime * 2.8);
    const wave = Math.sin(idleTime * 6.5);
    char.bodyPivot.position.set(0, 0.35, 0);
    char.bodyPivot.rotation.set(0, 0, sway * 0.04);
    char.spinePivot.rotation.set(-0.92, sway * 0.07, 0);
    char.headPivot.rotation.set(0.84 - cheer * 0.08, sway * 0.15, 0);
    char.tailPivot.rotation.set(0.32, Math.sin(idleTime * 7.5) * 0.42, 0);

    char.frontLeftLeg.position.set(-0.14, 0.16, 0.11);
    char.frontRightLeg.position.set(0.14, 0.16, 0.11);
    const pawRaise = -0.95 - cheer * 0.9;
    char.frontLeftLeg.rotation.set(pawRaise + wave * 0.18, 0, -0.18 - cheer * 0.2);
    char.frontRightLeg.rotation.set(pawRaise - wave * 0.18, 0, 0.18 + cheer * 0.2);
    char.backLeftLeg.position.set(-0.12, -0.08, 0.06);
    char.backRightLeg.position.set(0.12, -0.08, 0.06);
    char.backLeftLeg.rotation.set(-1.18, 0, 0);
    char.backRightLeg.rotation.set(-1.18, 0, 0);
    const flap = Math.sin(idleTime * 7.5) * (0.1 + cheer * 0.18);
    char.earL.rotation.z = flap;
    char.earR.rotation.z = -flap;
    return;
  }

  // Ground 4-legged stance (idle, walk, run)
  char.spinePivot.rotation.set(0, 0, 0);
  char.frontLeftLeg.position.set(-0.12, -0.06, 0.15);
  char.frontRightLeg.position.set(0.12, -0.06, 0.15);
  char.backLeftLeg.position.set(-0.12, -0.06, -0.15);
  char.backRightLeg.position.set(0.12, -0.06, -0.15);

  if (isRun) {
    // Bounding gallop cycle: front legs pair vs back legs pair with lively bounce
    const p = phase * 1.45;
    const fSwing = Math.sin(p) * 0.72;
    const bSwing = Math.sin(p + Math.PI * 0.85) * 0.72;
    const bounce = Math.abs(Math.sin(p)) * 0.09;

    char.bodyPivot.position.set(0, char.baseBodyY + bounce, 0);
    char.spinePivot.rotation.set(Math.cos(p) * 0.12, 0, 0);
    char.headPivot.rotation.set(-Math.cos(p) * 0.08, steer * 0.2, 0);
    char.frontLeftLeg.rotation.set(fSwing, 0, 0);
    char.frontRightLeg.rotation.set(fSwing + 0.16, 0, 0);
    char.backLeftLeg.rotation.set(bSwing, 0, 0);
    char.backRightLeg.rotation.set(bSwing + 0.16, 0, 0);
    char.tailPivot.rotation.set(-0.15, Math.sin(p * 1.5) * 0.35, 0);
    char.earL.rotation.z = Math.sin(p) * 0.18;
    char.earR.rotation.z = -Math.sin(p) * 0.18;
    char.bell.rotation.x = Math.sin(p) * 0.25;
  } else if (isWalk) {
    // Diagonal 4-beat trot (FL + BR vs FR + BL)
    const p = phase * 1.15;
    const s = Math.sin(p);
    const bounce = Math.abs(s) * 0.03;

    char.bodyPivot.position.set(0, char.baseBodyY + bounce, 0);
    char.headPivot.rotation.set(Math.sin(p * 2) * 0.04, steer * 0.18, 0);
    char.frontLeftLeg.rotation.set(s * 0.46, 0, 0);
    char.backRightLeg.rotation.set(s * 0.46, 0, 0);
    char.frontRightLeg.rotation.set(-s * 0.46, 0, 0);
    char.backLeftLeg.rotation.set(-s * 0.46, 0, 0);
    char.tailPivot.rotation.set(0, Math.sin(p * 1.5) * 0.38, 0);
    char.earL.rotation.z = Math.sin(p) * 0.07;
    char.earR.rotation.z = -Math.sin(p) * 0.07;
    char.bell.rotation.x = Math.sin(p) * 0.1;
  } else {
    // Idle gentle breathing + cheerful tail wag + ear perk
    const breathe = Math.sin(idleTime * 2.5);
    char.bodyPivot.position.set(0, char.baseBodyY + breathe * 0.008, 0);
    char.headPivot.rotation.set(breathe * 0.04, Math.sin(idleTime * 1.1) * 0.08, 0);
    char.frontLeftLeg.rotation.set(0, 0, 0);
    char.frontRightLeg.rotation.set(0, 0, 0);
    char.backLeftLeg.rotation.set(0, 0, 0);
    char.backRightLeg.rotation.set(0, 0, 0);
    char.tailPivot.rotation.set(0, Math.sin(idleTime * 5.2) * 0.42, 0);
    const twitch = Math.max(0, Math.sin(idleTime * 2.2) - 0.85) * 1.2;
    char.earL.rotation.z = twitch;
    char.earR.rotation.z = -twitch;
    char.bell.rotation.x = 0;
  }

  if (combatAnim && combatAnim.type) {
    const p = Math.max(0, Math.min(1, Number(combatAnim.progress) || 0));
    const swing = Math.sin(p * Math.PI);
    if (combatAnim.type === "ko") {
      char.bodyPivot.position.set(0, 0.18, 0);
      char.bodyPivot.rotation.set(0, 0, Math.PI * 0.46);
      char.spinePivot.rotation.set(0, 0, 0.12);
      char.headPivot.rotation.set(0.2, 0.2, 0.15);
      char.tailPivot.rotation.set(-0.2, 0, 0);
    } else if (combatAnim.type === "dodge") {
      char.bodyPivot.position.set(0, char.baseBodyY - 0.1 * swing, 0.1 * swing);
      char.bodyPivot.rotation.set(0.24 * swing, 0, 0);
      char.spinePivot.rotation.set(0.2 * swing, 0, 0);
      char.frontLeftLeg.rotation.set(-0.85 * swing, 0, 0);
      char.frontRightLeg.rotation.set(-0.85 * swing, 0, 0);
      char.backLeftLeg.rotation.set(0.78 * swing, 0, 0);
      char.backRightLeg.rotation.set(0.78 * swing, 0, 0);
    } else if (combatAnim.type === "hit") {
      char.bodyPivot.position.set(0, char.baseBodyY + 0.04 * swing, -0.09 * swing);
      char.spinePivot.rotation.set(-0.28 * swing, 0, 0.16 * swing);
      char.headPivot.rotation.set(-0.24 * swing, 0, 0);
    } else if (combatAnim.type === "attack1" || combatAnim.type === "attack2") {
      const side = combatAnim.type === "attack1" ? 1 : -1;
      char.bodyPivot.position.set(0, char.baseBodyY + 0.07 * swing, 0.12 * swing);
      char.spinePivot.rotation.set(-0.26 * swing, side * 0.35 * swing, 0);
      char.headPivot.rotation.set(0.32 * swing, -side * 0.22 * swing, 0);
      char.frontRightLeg.rotation.set(side > 0 ? -1.35 * swing : 0.25 * swing, 0, 0);
      char.frontLeftLeg.rotation.set(side < 0 ? -1.35 * swing : 0.25 * swing, 0, 0);
      char.tailPivot.rotation.set(0.3, Math.sin(p * Math.PI * 3) * 0.45, 0);
    } else if (combatAnim.type === "attack3") {
      char.bodyPivot.position.set(0, char.baseBodyY + 0.26 * swing, 0.16 * swing);
      char.spinePivot.rotation.set(-0.48 + 0.92 * p, 0, 0);
      char.headPivot.rotation.set(0.45 * Math.sin(p * Math.PI), 0, 0);
      char.frontLeftLeg.rotation.set(-1.15 * swing, 0, -0.15);
      char.frontRightLeg.rotation.set(-1.15 * swing, 0, 0.15);
      char.backLeftLeg.rotation.set(0.65 * swing, 0, 0);
      char.backRightLeg.rotation.set(0.65 * swing, 0, 0);
    }
  }
}
