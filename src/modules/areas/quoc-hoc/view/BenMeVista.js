import * as THREE from "three";
import { inside } from "../../../../core/shared/geography/geometry.js";
import { box, mat } from "../../../../core/shared/architecture/shared.js";
import { addNpcFace } from "../../../../core/world/NpcFace.js";
import { makePerson, SOCIETY_PRESETS } from "../../../../core/world/People.js";
import { markSharedResource } from "../../../../core/shared/resources/sceneResources.js";

const MALE_PRESETS = SOCIETY_PRESETS.filter(
  (p) => p.role === "man" || p.role === "elder-man",
);
const FEMALE_PRESETS = SOCIETY_PRESETS.filter(
  (p) => p.role === "woman" || p.role === "elder-woman",
);

const COVER_LABELS = {
  grass: "Bãi cỏ Bến Me",
  "behind-bush": "Sau lùm cây Bến Me",
  "behind-tree": "Sau thân cây Bến Me",
};

const SWIM_COLORS = [
  "#ff6b6b",
  "#2ec4b6",
  "#ff9f1c",
  "#4ea8de",
  "#e76f51",
  "#f4a261",
  "#38b000",
  "#ff5d8f",
];

let cachedHeartGeo = null;
function getHeartGeometry() {
  if (cachedHeartGeo) return cachedHeartGeo;
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.25);
  shape.bezierCurveTo(0, 0.45, -0.32, 0.48, -0.35, 0.22);
  shape.bezierCurveTo(-0.38, -0.02, -0.1, -0.22, 0, -0.38);
  shape.bezierCurveTo(0.1, -0.22, 0.38, -0.02, 0.35, 0.22);
  shape.bezierCurveTo(0.32, 0.48, 0, 0.45, 0, 0.25);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.03,
    bevelThickness: 0.03,
  });
  geo.center();
  markSharedResource(geo);
  cachedHeartGeo = geo;
  return geo;
}

let cachedHeartSpriteTex = null;
function getRomanticHeartSpriteTexture() {
  if (cachedHeartSpriteTex) return cachedHeartSpriteTex;
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  if (!canvas || typeof canvas.getContext !== "function") return null;
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (
    !ctx ||
    typeof ctx.createRadialGradient !== "function" ||
    typeof ctx.createLinearGradient !== "function" ||
    typeof ctx.bezierCurveTo !== "function"
  ) {
    return null;
  }

  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, "rgba(255, 92, 154, 0.72)");
  grad.addColorStop(0.55, "rgba(255, 56, 122, 0.28)");
  grad.addColorStop(1, "rgba(255, 56, 122, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect?.(0, 0, 128, 128);

  // Draw crisp glowing romantic heart center
  ctx.save?.();
  ctx.beginPath?.();
  ctx.moveTo?.(64, 48);
  ctx.bezierCurveTo(64, 34, 34, 30, 30, 52);
  ctx.bezierCurveTo(26, 72, 48, 86, 64, 102);
  ctx.bezierCurveTo(80, 86, 102, 72, 98, 52);
  ctx.bezierCurveTo(94, 30, 64, 34, 64, 48);
  ctx.closePath?.();
  ctx.shadowColor = "#ff2e7e";
  ctx.shadowBlur = 14;
  const heartGrad = ctx.createLinearGradient(34, 34, 94, 102);
  heartGrad.addColorStop(0, "#ff9ec4");
  heartGrad.addColorStop(0.5, "#ff3b82");
  heartGrad.addColorStop(1, "#d90452");
  ctx.fillStyle = heartGrad;
  ctx.fill?.();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#ffe5f0";
  ctx.stroke?.();
  ctx.restore?.();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  markSharedResource(tex);
  cachedHeartSpriteTex = tex;
  return tex;
}

function createSignCanvasTexture(textTop, textBottom) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 96;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#133f38";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = "#f2cb6d";
    ctx.lineWidth = 5;
    ctx.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);
    ctx.fillStyle = "#ffe38e";
    ctx.font = "bold 24px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText?.(textTop, canvas.width / 2, 34);
    ctx.fillStyle = "#e6f5ef";
    ctx.font = "600 18px sans-serif";
    ctx.fillText?.(textBottom, canvas.width / 2, 68);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createBinocularKiosk({ yawToRiver }) {
  const kiosk = new THREE.Group();
  kiosk.name = "binocular-rental-kiosk";

  // Grounded stone & timber observation pad so kiosk blends cleanly between grass & boardwalk
  const basePad = new THREE.Mesh(
    new THREE.CylinderGeometry(1.18, 1.32, 0.18, 16),
    mat("#b8b2a2", 0.85),
  );
  basePad.position.y = 0.09;
  basePad.receiveShadow = true;
  kiosk.add(basePad);

  const deckCap = new THREE.Mesh(
    new THREE.CylinderGeometry(1.05, 1.12, 0.08, 16),
    mat("#8c6646", 0.78),
  );
  deckCap.position.y = 0.21;
  deckCap.receiveShadow = true;
  kiosk.add(deckCap);

  // Subtle welcoming golden interaction ring around stand
  const haloMat = new THREE.MeshBasicMaterial({
    color: "#ffd166",
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const halo = new THREE.Mesh(new THREE.RingGeometry(1.48, 1.72, 28), haloMat);
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.04;
  kiosk.add(halo);

  // Compact timber rental table & wooden signboard
  const counterGroup = new THREE.Group();
  counterGroup.position.set(0.45, 0.24, 0.35);
  counterGroup.rotation.y = Math.PI * 0.12;
  counterGroup.add(
    box([1.15, 0.78, 0.56], "#7b5230", [0, 0.39, 0]),
    box([1.28, 0.07, 0.68], "#a47449", [0, 0.81, 0]),
    box([0.07, 1.48, 0.07], "#54361d", [-0.52, 0.74, -0.22]),
    box([0.07, 1.48, 0.07], "#54361d", [0.52, 0.74, -0.22]),
  );

  // Spare display binoculars resting on the counter
  for (const bx of [-0.26, 0.22]) {
    const miniBino = new THREE.Group();
    miniBino.position.set(bx, 0.89, 0.04);
    miniBino.rotation.y = bx < 0 ? 0.35 : -0.2;
    for (const sx of [-0.045, 0.045]) {
      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.036, 0.17, 10),
        mat("#2a3136", 0.35, 0.68),
      );
      barrel.rotation.x = Math.PI / 2;
      barrel.position.x = sx;
      miniBino.add(barrel);
    }
    miniBino.add(box([0.11, 0.03, 0.04], "#c59b43", [0, 0.01, -0.02]));
    counterGroup.add(miniBino);
  }

  const signTex = createSignCanvasTexture("CHO THUÊ ỐNG NHÒM", "NGẮM BẾN ME");
  if (signTex) {
    const signBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(1.18, 0.36),
      new THREE.MeshStandardMaterial({
        map: signTex,
        roughness: 0.65,
        side: THREE.DoubleSide,
      }),
    );
    signBoard.position.set(0, 1.38, -0.22);
    counterGroup.add(signBoard);
  }
  kiosk.add(counterGroup);

  // Brass pedestal binocular telescope mounted facing Bến Me across the river
  const scopeRig = new THREE.Group();
  scopeRig.position.set(-0.48, 0.24, -0.35);
  scopeRig.rotation.y = yawToRiver;

  const brassMat = mat("#cfa144", 0.32, 0.78);
  const darkMetalMat = mat("#263033", 0.42, 0.65);
  const lensMat = new THREE.MeshStandardMaterial({
    color: "#7be3ff",
    emissive: "#1c6b82",
    emissiveIntensity: 0.45,
    roughness: 0.15,
    metalness: 0.3,
  });

  // Pedestal column + tripod legs
  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.085, 1.18, 12),
    darkMetalMat,
  );
  post.position.y = 0.59;
  post.castShadow = true;
  scopeRig.add(post);

  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const leg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.032, 0.58, 8),
      darkMetalMat,
    );
    leg.position.set(Math.cos(a) * 0.19, 0.24, Math.sin(a) * 0.19);
    leg.rotation.z = Math.cos(a) * 0.52;
    leg.rotation.x = -Math.sin(a) * 0.52;
    scopeRig.add(leg);
  }

  const headMount = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.08, 0.11, 12),
    brassMat,
  );
  headMount.position.y = 1.22;
  scopeRig.add(headMount);

  const binoHead = new THREE.Group();
  binoHead.position.y = 1.32;
  binoHead.rotation.x = 0.04;
  for (const sx of [-0.075, 0.075]) {
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.068, 0.44, 12),
      brassMat,
    );
    tube.rotation.x = Math.PI / 2;
    tube.position.set(sx, 0, 0.02);
    tube.castShadow = true;
    const eyePiece = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.036, 0.09, 10),
      darkMetalMat,
    );
    eyePiece.rotation.x = Math.PI / 2;
    eyePiece.position.set(sx, 0, -0.23);
    const lens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.058, 0.058, 0.02, 12),
      lensMat,
    );
    lens.rotation.x = Math.PI / 2;
    lens.position.set(sx, 0, 0.24);
    binoHead.add(tube, eyePiece, lens);
  }
  binoHead.add(box([0.18, 0.055, 0.1], "#cfa144", [0, 0, -0.02]));
  scopeRig.add(binoHead);
  kiosk.add(scopeRig);

  // Friendly NPC Vendor wearing Huế teal/olive áo dài & nón lá
  const vendor = new THREE.Group();
  vendor.name = "binoculars-rental-npc";
  vendor.position.set(0.55, 0.24, 0.88);
  vendor.rotation.y = Math.PI * 0.05;
  vendor.add(
    box([0.15, 0.56, 0.15], "#222e3a", [-0.1, 0.28, 0]),
    box([0.15, 0.56, 0.15], "#222e3a", [0.1, 0.28, 0]),
    box([0.4, 0.64, 0.25], "#2b7a78", [0, 0.88, 0]),
    box([0.36, 0.34, 0.22], "#236462", [0, 0.58, 0]),
  );
  const armL = new THREE.Group();
  armL.position.set(-0.26, 1.12, 0);
  armL.add(box([0.11, 0.44, 0.11], "#2b7a78", [0, -0.19, 0]));
  const armR = new THREE.Group();
  armR.position.set(0.26, 1.12, 0);
  armR.add(box([0.11, 0.44, 0.11], "#2b7a78", [0, -0.19, 0]));
  const head = new THREE.Group();
  head.position.set(0, 1.38, 0);
  const skull = new THREE.Mesh(
    new THREE.SphereGeometry(0.17, 10, 8),
    mat("#f4cfb2", 0.75),
  );
  addNpcFace(skull, 0.17);
  const nonLa = new THREE.Mesh(
    new THREE.ConeGeometry(0.31, 0.19, 14),
    mat("#e5cf95", 0.82),
  );
  nonLa.position.set(0, 0.2, 0);
  head.add(skull, nonLa);
  vendor.add(armL, armR, head);
  vendor.userData.dynamicAnimated = true;
  kiosk.add(vendor);

  return { kiosk, vendor, armL, armR, head, binoHead, halo, haloMat };
}

function createSwimmerActor({ x, z, yaw = 0, color = "#ff6b6b", hasFloat = false, phase = 0 }) {
  const g = new THREE.Group();
  g.name = "ben-me-swimmer";
  g.position.set(x, 0.04, z);
  g.rotation.y = yaw;
  g.scale.setScalar(1.3);

  const skinMat = mat("#e3b58f", 0.72);
  const suitMat = mat(color, 0.62);
  const capMat = mat(hasFloat ? "#fff3b0" : color, 0.58);

  const body = new THREE.Group();
  const torso = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.15, 0.42, 4, 8),
    suitMat,
  );
  torso.rotation.x = Math.PI / 2;
  torso.position.set(0, 0.04, 0);
  body.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), skinMat);
  head.position.set(0, 0.14, 0.34);
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55),
    capMat,
  );
  cap.position.set(0, 0.17, 0.33);
  body.add(head, cap);

  const armL = new THREE.Group();
  armL.position.set(-0.2, 0.07, 0.2);
  const armLMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.34, 4, 6), skinMat);
  armLMesh.position.set(0, 0, 0.18);
  armLMesh.rotation.x = Math.PI / 2;
  armL.add(armLMesh);

  const armR = new THREE.Group();
  armR.position.set(0.2, 0.07, 0.2);
  const armRMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.34, 4, 6), skinMat);
  armRMesh.position.set(0, 0, 0.18);
  armRMesh.rotation.x = Math.PI / 2;
  armR.add(armRMesh);

  body.add(armL, armR);

  if (hasFloat) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.1, 8, 16),
      mat(color, 0.42),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 0.06, -0.02);
    body.add(ring);
  }

  const rippleMat = new THREE.MeshBasicMaterial({
    color: "#e6fbff",
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ripple = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.55, 18), rippleMat);
  ripple.rotation.x = -Math.PI / 2;
  ripple.position.y = 0.02;

  g.add(body, ripple);
  return { group: g, body, armL, armR, ripple, rippleMat, baseX: x, baseZ: z, yaw, phase };
}

function createBenMeBush({ x, y = 0.39, z, scale = 1, blossomColor = "#ff758f" }) {
  const g = new THREE.Group();
  g.name = "ben-me-bush";
  g.position.set(x, y, z);
  const leafTones = ["#3b7532", "#4b893d", "#2f6428"];
  const blobs = [
    [0, 0.52, 0, 0.88, 0.72, 0.82],
    [-0.68, 0.42, 0.12, 0.68, 0.65, 0.66],
    [0.72, 0.44, -0.08, 0.72, 0.66, 0.68],
    [0.12, 0.76, 0.08, 0.58, 0.58, 0.56],
  ];
  blobs.forEach(([bx, by, bz, sx, sy, sz], i) => {
    const m = new THREE.Mesh(
      new THREE.DodecahedronGeometry(1 * scale, 1),
      mat(leafTones[i % leafTones.length], 0.88),
    );
    m.position.set(bx * scale, by * scale, bz * scale);
    m.scale.set(sx, sy, sz);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  });
  const bloomMat = mat(blossomColor, 0.65);
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18 * scale, 0), bloomMat);
    const a = i * 1.6;
    b.position.set(Math.cos(a) * 0.58 * scale, (0.72 + (i % 2) * 0.14) * scale, Math.sin(a) * 0.48 * scale);
    g.add(b);
  }
  return g;
}

function createBenMeShadeTree({ x, y = 0.39, z, scale = 1.05 }) {
  const g = new THREE.Group();
  g.name = "ben-me-shade-tree";
  g.position.set(x, y, z);
  const trunkH = 3.6 * scale;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24 * scale, 0.38 * scale, trunkH, 8),
    mat("#64503c", 0.9),
  );
  trunk.position.y = trunkH / 2;
  trunk.castShadow = trunk.receiveShadow = true;
  g.add(trunk);

  const canopyColors = ["#3a7232", "#4a843c", "#2d6029"];
  const crowns = [
    [0, trunkH + 1.45 * scale, 0, 2.25 * scale, 0.72],
    [1.15 * scale, trunkH + 1.05 * scale, 0.55 * scale, 1.45 * scale, 0.74],
    [-1.1 * scale, trunkH + 1.1 * scale, -0.5 * scale, 1.5 * scale, 0.72],
  ];
  crowns.forEach(([cx, cy, cz, r, sy], i) => {
    const c = new THREE.Mesh(
      new THREE.DodecahedronGeometry(r, 1),
      mat(canopyColors[i % canopyColors.length], 0.86),
    );
    c.position.set(cx, cy, cz);
    c.scale.set(1.12, sy, 1.08);
    c.castShadow = c.receiveShadow = true;
    g.add(c);
  });
  return g;
}

function createBenMeFamilyGroup({ x, y = 0.39, z, yaw = 0, variant = 0 }) {
  const g = new THREE.Group();
  g.name = "ben-me-family";
  g.position.set(x, y, z);
  g.rotation.y = yaw;
  g.scale.setScalar(1.26);

  const styleKind = variant % 4;

  // Woven picnic mat + snack basket / tea tray
  const matColors = ["#e3a962", "#6ab39b", "#df8a7e", "#7ea9cf", "#d4b45c", "#d892c2"];
  const picnicMat = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, 0.03, 2.25),
    mat(matColors[variant % matColors.length], 0.9),
  );
  picnicMat.position.y = 0.015;
  picnicMat.receiveShadow = true;
  g.add(picnicMat);

  const basket = box([0.36, 0.22, 0.26], "#a66d38", [0, 0.13, -0.1]);
  g.add(basket);

  if (styleKind === 1) {
    // Tea pot + cups on small tray for multi-generation picnic
    const tray = box([0.46, 0.04, 0.34], "#6f4e37", [0.46, 0.05, 0.08]);
    const teapot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.1, 0.14, 10),
      mat("#e7ecee", 0.45),
    );
    teapot.position.set(0.46, 0.14, 0.08);
    g.add(tray, teapot);
  } else if (styleKind === 3) {
    // Warm glowing Hue picnic lantern on mat
    const lantern = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.09, 0.28, 10),
      new THREE.MeshStandardMaterial({
        color: "#ffd166",
        emissive: "#ff9f1c",
        emissiveIntensity: 0.72,
        roughness: 0.4,
      }),
    );
    lantern.position.set(-0.48, 0.17, 0.12);
    g.add(lantern);
  }

  const mPreset = MALE_PRESETS[variant % MALE_PRESETS.length];
  const fPreset = FEMALE_PRESETS[variant % FEMALE_PRESETS.length];
  const elderPreset =
    SOCIETY_PRESETS.find((p) => p.role === (variant % 2 === 0 ? "elder-woman" : "elder-man")) ||
    mPreset;

  const leftAdult = makePerson({
    ...(styleKind === 1 ? elderPreset : mPreset),
    role: styleKind === 1 ? elderPreset.role : "man",
    accessory: undefined,
    seated: true,
    onMat: true,
  });
  leftAdult.position.set(-0.68, 0.03, -0.45);
  leftAdult.rotation.y = 0.52;

  const rightAdult = makePerson({
    ...fPreset,
    role: "woman",
    accessory: undefined,
    seated: true,
    onMat: true,
  });
  rightAdult.position.set(0.66, 0.03, -0.42);
  rightAdult.rotation.y = -0.52;
  g.add(leftAdult, rightAdult);

  // Add a third standing/chatting elder or parent on multi-generation outings
  let thirdAdult = null;
  let thirdHead = null;
  if (styleKind === 1 || styleKind === 2) {
    thirdAdult = makePerson({
      ...mPreset,
      role: styleKind === 1 ? "man" : "elder-man",
      accessory: undefined,
      seated: true,
      onMat: true,
    });
    thirdAdult.position.set(0.02, 0.03, -0.78);
    thirdAdult.rotation.y = 0.08;
    thirdHead = thirdAdult.getObjectByName("head-group");
    g.add(thirdAdult);
  }

  const boyPreset = SOCIETY_PRESETS.find((p) => p.role === "boy") || { role: "boy", shirt: "#f0b643" };
  const girlPreset = SOCIETY_PRESETS.find((p) => p.role === "girl") || { role: "girl", shirt: "#f5e6ea" };
  const boy = makePerson({ ...boyPreset, accessory: undefined });
  const girl = makePerson({ ...girlPreset, accessory: undefined });
  boy.position.set(-0.75, 0.03, 0.95);
  girl.position.set(0.75, 0.03, 0.85);
  g.add(boy, girl);

  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 10, 8),
    mat(variant % 2 === 0 ? "#ff5e6c" : "#ffd166", 0.45),
  );
  ball.position.set(0, 0.18, 0.95);
  g.add(ball);

  // Floating festive balloon on styleKind === 2 so children chase a colorful prop visible from afar
  let balloonGroup = null;
  if (styleKind === 2) {
    balloonGroup = new THREE.Group();
    const balloon = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 12, 10),
      mat(variant % 2 === 0 ? "#ff6b9d" : "#4ea8de", 0.35),
    );
    balloon.scale.set(0.9, 1.15, 0.9);
    balloon.position.y = 1.65;
    const cord = box([0.02, 1.3, 0.02], "#fff8e7", [0, 0.95, 0]);
    balloonGroup.add(balloon, cord);
    balloonGroup.position.set(0.45, 0.25, 1.1);
    g.add(balloonGroup);
  }

  const dadHead = leftAdult.getObjectByName("head-group");
  const momHead = rightAdult.getObjectByName("head-group");
  const boyLegs = boy.userData.limbs?.legs || [];
  const boyArms = boy.userData.limbs?.arms || [];
  const girlLegs = girl.userData.limbs?.legs || [];
  const girlArms = girl.userData.limbs?.arms || [];

  const update = (time) => {
    const t = time + variant * 1.3;
    if (dadHead) dadHead.rotation.y = Math.sin(t * 1.1) * 0.22;
    if (momHead) momHead.rotation.y = -Math.cos(t * 1.05) * 0.22;
    if (thirdHead) thirdHead.rotation.y = Math.sin(t * 0.85 + 0.7) * 0.2;

    // Two kids playfully running/skipping around the grass in front of parents
    const angleA = t * 1.45;
    boy.position.set(Math.cos(angleA) * 0.95, 0.03 + Math.abs(Math.sin(t * 5.2)) * 0.12, 1.25 + Math.sin(angleA) * 0.45);
    boy.rotation.y = -angleA + Math.PI / 2;
    const angleB = angleA + Math.PI * 0.9;
    girl.position.set(Math.cos(angleB) * 0.95, 0.03 + Math.abs(Math.cos(t * 5.0)) * 0.12, 1.25 + Math.sin(angleB) * 0.45);
    girl.rotation.y = -angleB + Math.PI / 2;

    const stride = Math.sin(t * 7.5) * 0.55;
    if (boyLegs[0]) boyLegs[0].rotation.x = stride;
    if (boyLegs[1]) boyLegs[1].rotation.x = -stride;
    if (boyArms[0]) boyArms[0].rotation.x = -stride * 0.8;
    if (boyArms[1]) boyArms[1].rotation.x = stride * 0.8;
    if (girlLegs[0]) girlLegs[0].rotation.x = -stride;
    if (girlLegs[1]) girlLegs[1].rotation.x = stride;
    if (girlArms[0]) girlArms[0].rotation.x = stride * 0.8;
    if (girlArms[1]) girlArms[1].rotation.x = -stride * 0.8;

    ball.position.set(Math.sin(t * 2.2) * 0.55, 0.22 + Math.abs(Math.sin(t * 4.4)) * 0.55, 1.25 + Math.cos(t * 2.2) * 0.32);
    if (balloonGroup) {
      balloonGroup.position.set(
        Math.sin(t * 1.45) * 0.55,
        0.2 + Math.sin(t * 2.4) * 0.16,
        1.25 + Math.cos(t * 1.45) * 0.35,
      );
      balloonGroup.rotation.z = Math.sin(t * 2.1) * 0.12;
    }
  };

  return { group: g, update };
}

function createBenMeCoupleSpot({
  id,
  lx,
  lz,
  wx,
  y,
  wz,
  yaw = 0,
  coverType = "grass",
  variant = 0,
}) {
  const g = new THREE.Group();
  g.name = `ben-me-couple-${id}`;
  g.position.set(wx, y, wz);
  g.rotation.y = yaw;
  g.scale.setScalar(1.32);

  // Blanket / mat on the Bến Me grass
  const matColors = ["#e8b896", "#f29cb0", "#8ecae6", "#f4d35e"];
  const blanket = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 0.025, 1.35),
    mat(matColors[variant % matColors.length], 0.9),
  );
  blanket.position.y = 0.0125;
  blanket.receiveShadow = true;
  g.add(blanket);

  const mPreset = MALE_PRESETS[variant % MALE_PRESETS.length];
  const fPreset = FEMALE_PRESETS[(variant + 1) % FEMALE_PRESETS.length];

  const manPivot = new THREE.Group();
  manPivot.position.set(-0.34, 0.025, 0);
  const man = makePerson({ ...mPreset, role: "man", accessory: undefined, hat: undefined, seated: true, onMat: true });
  man.rotation.y = Math.PI * 0.42;
  manPivot.add(man);

  const womanPivot = new THREE.Group();
  womanPivot.position.set(0.34, 0.025, 0);
  const woman = makePerson({ ...fPreset, role: "woman", accessory: undefined, hat: undefined, seated: true, onMat: true });
  woman.rotation.y = -Math.PI * 0.42;
  womanPivot.add(woman);

  g.add(manPivot, womanPivot);

  // Floating 3D Pink/Crimson Heart particles + luminous romantic aura visible when spot is actively kissing
  const heartGroup = new THREE.Group();
  heartGroup.name = "kiss-hearts-vfx";
  heartGroup.visible = false;
  const heartGeo = getHeartGeometry();
  const heartMats = [
    new THREE.MeshStandardMaterial({
      color: "#ff2e79",
      emissive: "#ff1466",
      emissiveIntensity: 0.95,
      roughness: 0.25,
    }),
    new THREE.MeshStandardMaterial({
      color: "#ff70a6",
      emissive: "#ff4788",
      emissiveIntensity: 0.85,
      roughness: 0.28,
    }),
  ];
  const hearts = [];
  for (let i = 0; i < 6; i++) {
    const hm = new THREE.Mesh(heartGeo, heartMats[i % heartMats.length]);
    heartGroup.add(hm);
    hearts.push({
      mesh: hm,
      phase: i * 1.05,
      radius: 0.28 + (i % 3) * 0.2,
      speed: 0.72 + (i % 3) * 0.16,
    });
  }

  const heartSprites = [];
  const spriteTex = getRomanticHeartSpriteTexture();
  if (spriteTex) {
    for (let i = 0; i < 2; i++) {
      const spMat = new THREE.SpriteMaterial({
        map: spriteTex,
        transparent: true,
        opacity: i === 0 ? 0.95 : 0.78,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(spMat);
      sp.position.set(i === 0 ? 0 : 0.35, 2.4 + i * 0.7, 0);
      sp.scale.setScalar(i === 0 ? 1.85 : 1.25);
      heartGroup.add(sp);
      heartSprites.push({ sprite: sp, phase: i * 1.8, baseScale: i === 0 ? 1.85 : 1.25 });
    }
  }
  g.add(heartGroup);

  const mHead = man.getObjectByName("head-group");
  const wHead = woman.getObjectByName("head-group");
  const mArms = man.userData.limbs?.arms || [];
  const wArms = woman.userData.limbs?.arms || [];

  const spotState = {
    id,
    lx,
    lz,
    wx,
    y,
    wz,
    coverType,
    coverLabel: COVER_LABELS[coverType] || "Bến Me",
    group: g,
    heartGroup,
    hearts,
    heartSprites,
    heartMats,
    isKissing: false,
    kissEndsAt: -Infinity,
    cooldownUntil: -Infinity,
    burstUntil: -Infinity,
    focusWorld: new THREE.Vector3(wx, y + 2.15, wz),
    update(time, nowSec) {
      const t = time * 1.7 + variant * 1.1;
      const bursting = nowSec < spotState.burstUntil;
      const showHearts = spotState.isKissing || bursting;
      heartGroup.visible = showHearts;

      if (spotState.isKissing) {
        // Lean warmly together face-to-face
        manPivot.position.x = -0.17;
        womanPivot.position.x = 0.17;
        manPivot.rotation.z = -0.18;
        womanPivot.rotation.z = 0.18;
        if (mHead) {
          mHead.rotation.y = 0.26;
          mHead.rotation.z = -0.12 + Math.sin(t * 0.8) * 0.04;
          mHead.rotation.x = 0.06;
        }
        if (wHead) {
          wHead.rotation.y = -0.26;
          wHead.rotation.z = 0.12 - Math.sin(t * 0.8) * 0.04;
          wHead.rotation.x = 0.06;
        }
        if (mArms[0]) mArms[0].rotation.set(-0.7, 0.3, -0.35);
        if (mArms[1]) mArms[1].rotation.set(-0.65, -0.25, 0.2);
        if (wArms[0]) wArms[0].rotation.set(-0.65, 0.25, -0.2);
        if (wArms[1]) wArms[1].rotation.set(-0.7, -0.3, 0.35);
      } else {
        // Casual sitting & chatting pose
        manPivot.position.x = -0.34;
        womanPivot.position.x = 0.34;
        manPivot.rotation.z = 0;
        womanPivot.rotation.z = 0;
        if (mHead) {
          mHead.rotation.y = 0.16 + Math.sin(t * 0.9) * 0.15;
          mHead.rotation.z = 0;
          mHead.rotation.x = Math.sin(t * 1.6) * 0.08;
        }
        if (wHead) {
          wHead.rotation.y = -0.16 + Math.cos(t * 0.85) * 0.15;
          wHead.rotation.z = 0;
          wHead.rotation.x = Math.cos(t * 1.7) * 0.08;
        }
        if (mArms[0]) mArms[0].rotation.set(-0.35 - Math.max(0, Math.sin(t)) * 0.22, 0, 0.08);
        if (mArms[1]) mArms[1].rotation.set(-0.32, 0, -0.06);
        if (wArms[0]) wArms[0].rotation.set(-0.32, 0, 0.06);
        if (wArms[1]) wArms[1].rotation.set(-0.35 - Math.max(0, Math.cos(t)) * 0.22, 0, -0.08);
      }

      if (showHearts) {
        const boostScale = bursting ? 1.55 : 1.18;
        const speedMult = bursting ? 1.85 : 1.0;
        for (let i = 0; i < hearts.length; i++) {
          const h = hearts[i];
          const progress = ((time * h.speed * speedMult + h.phase) % 2.4) / 2.4;
          const riseY = 1.6 + progress * 2.95;
          const angle = time * 1.4 + h.phase;
          const swayR = h.radius * (0.65 + progress * 0.95);
          h.mesh.position.set(
            Math.cos(angle) * swayR,
            riseY,
            Math.sin(angle) * swayR * 0.4,
          );
          h.mesh.rotation.y = Math.sin(time * 1.8 + h.phase) * 0.55;
          const s = (0.95 + Math.sin(progress * Math.PI) * 0.72) * boostScale;
          h.mesh.scale.setScalar(s);
        }
        for (let i = 0; i < heartSprites.length; i++) {
          const hs = heartSprites[i];
          const bob = Math.sin(time * 2.4 + hs.phase) * 0.24;
          const pulse = (1 + Math.sin(time * 3.8 + hs.phase) * 0.14) * (bursting ? 1.35 : 1.0);
          hs.sprite.position.set(
            Math.sin(time * 1.3 + hs.phase) * (i === 0 ? 0.12 : 0.42),
            (i === 0 ? 2.55 : 3.45) + bob,
            0,
          );
          hs.sprite.scale.setScalar(hs.baseScale * pulse);
        }
      }
    },
  };

  return spotState;
}

export function createBenMeVista(world, biaPark, { rng = Math.random } = {}) {
  if (!world?.scene || !biaPark?.toWorld) return null;

  const group = new THREE.Group();
  group.name = "ben-me-vista";

  const riverRings = world.riverRings || [];
  const sampleSouthShoreZ = (lx) => {
    let val = -50.47 + 0.145 * lx;
    if (!riverRings.length) return val;
    let lo = -75;
    let hi = -22;
    if (
      riverRings.some((r) => inside(biaPark.toWorld(lx, lo), r)) &&
      !riverRings.some((r) => inside(biaPark.toWorld(lx, hi), r))
    ) {
      for (let k = 0; k < 18; k++) {
        const mid = (lo + hi) / 2;
        if (riverRings.some((r) => inside(biaPark.toWorld(lx, mid), r))) lo = mid;
        else hi = mid;
      }
      val = hi;
    }
    return val;
  };

  const sampleNorthShoreZ = (lx) => {
    let val = -424 + 0.21 * lx;
    if (!riverRings.length) return val;
    let lo = -560;
    let hi = -260;
    const pLo = biaPark.toWorld(lx, lo);
    const pHi = biaPark.toWorld(lx, hi);
    if (
      !riverRings.some((r) => inside(pLo, r)) &&
      riverRings.some((r) => inside(pHi, r))
    ) {
      for (let k = 0; k < 18; k++) {
        const mid = (lo + hi) / 2;
        if (riverRings.some((r) => inside(biaPark.toWorld(lx, mid), r))) hi = mid;
        else lo = mid;
      }
      val = lo;
    }
    return val;
  };

  // 1. SOUTH-BANK NPC CHO THUÊ ỐNG NHÒM right at BiaQuocHoc / Firefly deck junction (lx = 63)
  const standLx = 63.0;
  const deckLandAtStand = sampleSouthShoreZ(standLx) + 4.8;
  const standLz = deckLandAtStand + 1.15;
  const standWorldXZ = biaPark.toWorld(standLx, standLz);
  const standY = 0.14;

  // Viewpoint positioned at eyepiece height overlooking the river (no south-bank clipping)
  const viewOriginXZ = biaPark.toWorld(standLx, deckLandAtStand - 0.85);
  const viewOrigin = { x: viewOriginXZ.x, y: 2.15, z: viewOriginXZ.z };

  // Exit stand point on walkable south-bank grass verge beside player's arrival spot
  const exitXZ = biaPark.toWorld(61.3, deckLandAtStand + 2.35);
  const benMeMidLx = 72;
  const benMeMidWorld = biaPark.toWorld(benMeMidLx, sampleNorthShoreZ(benMeMidLx) - 8);
  const panCenterYaw = Math.atan2(
    benMeMidWorld.x - viewOrigin.x,
    benMeMidWorld.z - viewOrigin.z,
  );
  const standWorld = {
    x: standWorldXZ.x,
    y: standY,
    z: standWorldXZ.z,
    heading: panCenterYaw + Math.PI,
  };
  const exitWorld = {
    x: exitXZ.x,
    y: 0.14,
    z: exitXZ.z,
    heading: panCenterYaw,
  };

  const standHeadingToRiver =
    Math.atan2(benMeMidWorld.x - standWorld.x, benMeMidWorld.z - standWorld.z);
  const kioskBundle = createBinocularKiosk({
    yawToRiver: 0,
  });
  kioskBundle.kiosk.position.set(standWorld.x, standY, standWorld.z);
  kioskBundle.kiosk.rotation.y = standHeadingToRiver;
  group.add(kioskBundle.kiosk);

  // 2. BẾN ME NORTH BANK: SWIMMERS NEAR SHORE, FAMILIES, TREES, BUSHES & COUPLE SPOTS
  const benMeLifeGroup = new THREE.Group();
  benMeLifeGroup.name = "ben-me-life";

  // Bến Me shoreline sign & benches facing river
  const benMeCenterShore = sampleNorthShoreZ(68);
  const benMeMarkerPos = biaPark.toWorld(68, benMeCenterShore - 3.6);
  const markerSign = new THREE.Group();
  markerSign.position.set(benMeMarkerPos.x, 0.42, benMeMarkerPos.z);
  markerSign.rotation.y = Math.atan2(
    viewOrigin.x - benMeMarkerPos.x,
    viewOrigin.z - benMeMarkerPos.z,
  );
  markerSign.add(
    box([0.14, 1.5, 0.14], "#5c4228", [-1.35, 0.75, 0]),
    box([0.14, 1.5, 0.14], "#5c4228", [1.35, 0.75, 0]),
  );
  const benMeTex = createSignCanvasTexture("BẾN ME · BỜ BẮC", "SÔNG HƯƠNG HUẾ");
  if (benMeTex) {
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(2.9, 0.86),
      new THREE.MeshStandardMaterial({
        map: benMeTex,
        roughness: 0.65,
        side: THREE.DoubleSide,
      }),
    );
    board.position.set(0, 1.25, 0);
    markerSign.add(board);
  }
  benMeLifeGroup.add(markerSign);

  // 2A. Swimmers near Bến Me shore ("người bơi gần bờ")
  const swimmerCoords = [
    { lx: -126, waterOffset: 5.2, yawBias: 0.7, hasFloat: true },
    { lx: -102, waterOffset: 4.4, yawBias: 0.5 },
    { lx: -64, waterOffset: 6.2, yawBias: -0.4, hasFloat: true },
    { lx: -22, waterOffset: 3.8, yawBias: 1.1 },
    { lx: 18, waterOffset: 7.4, yawBias: -0.9, hasFloat: true },
    { lx: 62, waterOffset: 4.6, yawBias: 0.2 },
    { lx: 108, waterOffset: 6.8, yawBias: -0.6, hasFloat: true },
    { lx: 152, waterOffset: 4.2, yawBias: 0.8 },
    { lx: 204, waterOffset: 6.5, yawBias: -0.7, hasFloat: true },
    { lx: 256, waterOffset: 5.6, yawBias: -0.5, hasFloat: true },
  ];
  const swimmers = swimmerCoords.map((spec, idx) => {
    const lz = sampleNorthShoreZ(spec.lx) + spec.waterOffset;
    const wp = biaPark.toWorld(spec.lx, lz);
    const swimmer = createSwimmerActor({
      x: wp.x,
      z: wp.z,
      yaw: panCenterYaw + Math.PI * 0.5 + spec.yawBias,
      color: SWIM_COLORS[idx % SWIM_COLORS.length],
      hasFloat: Boolean(spec.hasFloat),
      phase: idx * 0.95,
    });
    benMeLifeGroup.add(swimmer.group);
    return swimmer;
  });

  // 2B. Families with young children playing on Bến Me lawns (12 diverse family scenes)
  const familySpecs = [
    { lx: -128, depth: 11.2 },
    { lx: -96, depth: 14.5 },
    { lx: -62, depth: 9.8 },
    { lx: -28, depth: 16.2 },
    { lx: 4, depth: 11.4 },
    { lx: 38, depth: 17.5 },
    { lx: 56, depth: 10.2 },
    { lx: 92, depth: 13.8 },
    { lx: 126, depth: 10.6 },
    { lx: 164, depth: 15.6 },
    { lx: 212, depth: 11.8 },
    { lx: 262, depth: 13.4 },
  ];
  const families = familySpecs.map((spec, idx) => {
    const lz = sampleNorthShoreZ(spec.lx) - spec.depth;
    const wp = biaPark.toWorld(spec.lx, lz);
    const yawToSouth = Math.atan2(viewOrigin.x - wp.x, viewOrigin.z - wp.z);
    const fam = createBenMeFamilyGroup({
      x: wp.x,
      y: 0.4,
      z: wp.z,
      yaw: yawToSouth + (idx % 2 === 0 ? 0.18 : -0.18),
      variant: idx,
    });
    benMeLifeGroup.add(fam.group);
    return fam;
  });

  // 2C. Extra ambient Bến Me bushes & shade trees (outside the kissing spots)
  const decorativeBushes = [
    { lx: -136, depth: 10.0, scale: 1.05, blossomColor: "#ff758f" },
    { lx: -84, depth: 18.0, scale: 1.1, blossomColor: "#ffd166" },
    { lx: -48, depth: 16.5, scale: 1.12, blossomColor: "#ffd166" },
    { lx: -10, depth: 21.0, scale: 1.0, blossomColor: "#ff8fab" },
    { lx: 30, depth: 12.2, scale: 0.96, blossomColor: "#ff758f" },
    { lx: 84, depth: 17.8, scale: 1.15, blossomColor: "#ff758f" },
    { lx: 138, depth: 9.2, scale: 0.95, blossomColor: "#ffd166" },
    { lx: 182, depth: 19.2, scale: 1.08, blossomColor: "#ff8fab" },
    { lx: 236, depth: 19.5, scale: 1.08, blossomColor: "#ff8fab" },
    { lx: 280, depth: 11.2, scale: 1.04, blossomColor: "#ffd166" },
  ];
  for (const bSpec of decorativeBushes) {
    const bp = biaPark.toWorld(bSpec.lx, sampleNorthShoreZ(bSpec.lx) - bSpec.depth);
    benMeLifeGroup.add(
      createBenMeBush({
        x: bp.x,
        y: 0.39,
        z: bp.z,
        scale: bSpec.scale,
        blossomColor: bSpec.blossomColor,
      }),
    );
  }

  // 2D. 20 Romantic Couple Spots on Bến Me: Open Grass ("bãi cỏ"), Behind Bushes ("sau lùm cây"), Behind Tree Trunks ("sau thân cây")
  const coupleSpecs = [
    { id: "grass-farwest", lx: -124, depth: 9.2, coverType: "grass" },
    { id: "grass-west", lx: -110, depth: 13.8, coverType: "grass" },
    { id: "tree-west", lx: -88, depth: 15.6, coverType: "behind-tree" },
    { id: "bush-west", lx: -72, depth: 12.8, coverType: "behind-bush" },
    { id: "bush-midwest", lx: -54, depth: 9.6, coverType: "behind-bush" },
    { id: "grass-midwest", lx: -38, depth: 9.5, coverType: "grass" },
    { id: "tree-midwest", lx: -16, depth: 16.8, coverType: "behind-tree" },
    { id: "grass-innerwest", lx: -2, depth: 10.4, coverType: "grass" },
    { id: "bush-center", lx: 16, depth: 14.2, coverType: "behind-bush" },
    { id: "tree-center", lx: 34, depth: 14.8, coverType: "behind-tree" },
    { id: "grass-center", lx: 60, depth: 9.2, coverType: "grass" },
    { id: "bush-centereast", lx: 76, depth: 15.2, coverType: "behind-bush" },
    { id: "tree-centereast", lx: 96, depth: 16.4, coverType: "behind-tree" },
    { id: "grass-innereast", lx: 116, depth: 9.6, coverType: "grass" },
    { id: "bush-eastlawn", lx: 134, depth: 15.8, coverType: "behind-bush" },
    { id: "grass-east", lx: 148, depth: 10.8, coverType: "grass" },
    { id: "tree-east", lx: 176, depth: 14.6, coverType: "behind-tree" },
    { id: "grass-fareast-lawn", lx: 198, depth: 10.2, coverType: "grass" },
    { id: "bush-east", lx: 224, depth: 13.8, coverType: "behind-bush" },
    { id: "tree-fareast", lx: 274, depth: 15.2, coverType: "behind-tree" },
  ];

  const occluders = [];
  const kissingSpots = coupleSpecs.map((spec, idx) => {
    const lz = sampleNorthShoreZ(spec.lx) - spec.depth;
    const wp = biaPark.toWorld(spec.lx, lz);
    const toSouthX = viewOrigin.x - wp.x;
    const toSouthZ = viewOrigin.z - wp.z;
    const dist = Math.hypot(toSouthX, toSouthZ) || 1;
    const dirToStandX = toSouthX / dist;
    const dirToStandZ = toSouthZ / dist;
    const perpX = -dirToStandZ;
    const perpZ = dirToStandX;

    if (spec.coverType === "behind-bush") {
      // Place lush blooming bush slightly riverward & offset so upper torso + rising hearts peek over/beside
      const sideShift = idx % 2 === 0 ? -1.05 : 1.05;
      const bx = wp.x + dirToStandX * 2.15 + perpX * sideShift;
      const bz = wp.z + dirToStandZ * 2.15 + perpZ * sideShift;
      benMeLifeGroup.add(
        createBenMeBush({
          x: bx,
          y: 0.39,
          z: bz,
          scale: 1.05,
          blossomColor: idx % 2 === 0 ? "#ff758f" : "#ffd166",
        }),
      );
      occluders.push({ x: bx, z: bz, radius: 1.0, height: 1.3, kind: "bush" });
    } else if (spec.coverType === "behind-tree") {
      // Place shade tree trunk riverward & slightly aside so panning catches couple peeking behind trunk
      const sideShift = idx % 2 === 0 ? 1.15 : -1.15;
      const tx = wp.x + dirToStandX * 2.35 + perpX * sideShift;
      const tz = wp.z + dirToStandZ * 2.35 + perpZ * sideShift;
      benMeLifeGroup.add(createBenMeShadeTree({ x: tx, y: 0.39, z: tz, scale: 1.08 }));
      occluders.push({ x: tx, z: tz, radius: 0.42, height: 4.0, kind: "tree" });
    }

    const yawToSouth = Math.atan2(toSouthX, toSouthZ);
    const spot = createBenMeCoupleSpot({
      id: spec.id,
      lx: spec.lx,
      lz,
      wx: wp.x,
      y: 0.4,
      wz: wp.z,
      yaw: yawToSouth,
      coverType: spec.coverType,
      variant: idx,
    });
    benMeLifeGroup.add(spot.group);
    return spot;
  });

  group.add(benMeLifeGroup);
  world.scene.add(group);

  // 3. PROBABILISTIC KISSING COUPLE SCHEDULER + 1-MINUTE TURN GUARANTEE
  const MIN_CONCURRENT_KISS = 6;
  let simClockSec = 0;
  let nextSpawnAt = 0;
  let rentalTurnDeadline = -Infinity;
  let rentalTurnSpotsTriggered = 0;

  const activateKissSpot = (spot, nowSec = simClockSec) => {
    if (!spot) return null;
    spot.isKissing = true;
    spot.kissEndsAt = nowSec + 22 + rng() * 14;
    spot.cooldownUntil = -Infinity;
    rentalTurnSpotsTriggered += 1;
    return spot;
  };

  const pickCandidateSpot = (nowSec = simClockSec, { preferredCovers = null } = {}) => {
    const eligible = kissingSpots.filter(
      (s) => !s.isKissing && nowSec >= s.cooldownUntil,
    );
    const pool = eligible.length
      ? eligible
      : kissingSpots.filter((s) => !s.isKissing);
    if (!pool.length) return null;
    if (Array.isArray(preferredCovers) && preferredCovers.length) {
      const preferred = pool.filter((s) => preferredCovers.includes(s.coverType));
      if (preferred.length) {
        return preferred[Math.floor(rng() * preferred.length) % preferred.length];
      }
    }
    return pool[Math.floor(rng() * pool.length) % pool.length];
  };

  // Seed initial active spots across varied cover types right away
  activateKissSpot(pickCandidateSpot(0, { preferredCovers: ["grass"] }), 0);
  activateKissSpot(pickCandidateSpot(0, { preferredCovers: ["behind-bush"] }), 0);
  activateKissSpot(pickCandidateSpot(0, { preferredCovers: ["behind-tree"] }), 0);
  activateKissSpot(pickCandidateSpot(0, { preferredCovers: ["grass"] }), 0);
  activateKissSpot(pickCandidateSpot(0, { preferredCovers: ["behind-bush"] }), 0);
  activateKissSpot(pickCandidateSpot(0, { preferredCovers: ["behind-tree"] }), 0);

  const ensureActiveKissOpportunity = (nowSec = simClockSec, minRemainingSec = 10) => {
    let active = kissingSpots.filter((s) => s.isKissing);
    const healthy = active.filter((s) => s.kissEndsAt - nowSec >= minRemainingSec);
    if (healthy.length === 0) {
      if (active.length > 0) {
        active[0].kissEndsAt = Math.max(active[0].kissEndsAt, nowSec + 22);
      } else {
        const picked = pickCandidateSpot(nowSec);
        if (picked) activateKissSpot(picked, nowSec);
      }
      active = kissingSpots.filter((s) => s.isKissing);
    }
    return active;
  };

  const startRentalTurn = (durationSec = 60) => {
    rentalTurnDeadline = simClockSec + durationSec;
    rentalTurnSpotsTriggered = 0;
    ensureActiveKissOpportunity(simClockSec, 15);
    // Keep at least MIN_CONCURRENT_KISS varied cover spots active when a fresh 1-minute turn begins
    while (kissingSpots.filter((s) => s.isKissing).length < MIN_CONCURRENT_KISS) {
      const existingCovers = new Set(
        kissingSpots.filter((s) => s.isKissing).map((s) => s.coverType),
      );
      const desiredCovers = ["grass", "behind-bush", "behind-tree"].filter(
        (c) => !existingCovers.has(c),
      );
      const next = pickCandidateSpot(simClockSec, {
        preferredCovers: desiredCovers.length ? desiredCovers : null,
      });
      if (!next) break;
      activateKissSpot(next, simClockSec);
    }
    return getActiveKissSpots();
  };

  const claimKissSpot = (spotId) => {
    const spot = kissingSpots.find((s) => s.id === spotId);
    if (!spot || !spot.isKissing) return false;
    spot.isKissing = false;
    spot.kissEndsAt = -Infinity;
    spot.cooldownUntil = simClockSec + 20;
    spot.burstUntil = simClockSec + 2.4;
    // Schedule quick replacement so active 1-minute turns never sit dry
    nextSpawnAt = Math.min(nextSpawnAt || Infinity, simClockSec + 1.0 + rng() * 1.2);
    if (simClockSec <= rentalTurnDeadline) {
      const activeCount = kissingSpots.filter((s) => s.isKissing).length;
      if (activeCount < 2) {
        const replacement = pickCandidateSpot(simClockSec);
        if (replacement) activateKissSpot(replacement, simClockSec);
      }
    }
    return true;
  };

  const getActiveKissSpots = () => kissingSpots.filter((s) => s.isKissing);

  const update = (time = 0, _position = null) => {
    if (Number.isFinite(time) && time >= simClockSec) {
      simClockSec = time;
    }

    // Expire finished kiss states probabilistically
    for (let i = 0; i < kissingSpots.length; i++) {
      const s = kissingSpots[i];
      if (s.isKissing && simClockSec >= s.kissEndsAt) {
        s.isKissing = false;
        s.cooldownUntil = simClockSec + 10 + rng() * 8;
      }
    }

    // Replenish active spots (guarantee >= 1 active at all times, target MIN_CONCURRENT_KISS)
    let activeCount = 0;
    for (let i = 0; i < kissingSpots.length; i++) {
      if (kissingSpots[i].isKissing) activeCount++;
    }
    if (activeCount === 0) {
      const picked = pickCandidateSpot(simClockSec);
      if (picked) activateKissSpot(picked, simClockSec);
      nextSpawnAt = simClockSec + 1.8 + rng() * 1.8;
    } else if (activeCount < MIN_CONCURRENT_KISS && simClockSec >= nextSpawnAt) {
      const picked = pickCandidateSpot(simClockSec);
      if (picked) activateKissSpot(picked, simClockSec);
      nextSpawnAt = simClockSec + 2.2 + rng() * 2.5;
    }

    // Animate vendor NPC at south-bank stand
    kioskBundle.armR.rotation.x = -0.35 + Math.sin(time * 2.1) * 0.18;
    kioskBundle.armL.rotation.x = Math.cos(time * 1.6) * 0.12;
    kioskBundle.head.rotation.y = Math.sin(time * 1.2) * 0.2;
    kioskBundle.haloMat.opacity = 0.34 + Math.sin(time * 3.2) * 0.12;

    // Animate swimmers on Bến Me riverfront
    for (let i = 0; i < swimmers.length; i++) {
      const sw = swimmers[i];
      const st = time * 1.9 + sw.phase;
      const sway = Math.sin(st * 0.45) * 1.4;
      sw.group.position.x = sw.baseX + Math.cos(sw.yaw) * sway;
      sw.group.position.z = sw.baseZ + Math.sin(sw.yaw) * sway;
      sw.body.position.y = Math.sin(st * 1.4) * 0.04;
      sw.armL.rotation.x = Math.sin(st * 2.3) * 1.35;
      sw.armR.rotation.x = -Math.sin(st * 2.3) * 1.35;
      const rScale = 0.85 + ((time * 0.9 + sw.phase) % 1) * 0.8;
      sw.ripple.scale.setScalar(rScale);
      sw.rippleMat.opacity = 0.55 * (1 - ((time * 0.9 + sw.phase) % 1));
    }

    // Animate families playing on Bến Me lawns
    for (let i = 0; i < families.length; i++) {
      families[i].update(time);
    }

    // Animate all couples + kissing 3D heart particles
    for (let i = 0; i < kissingSpots.length; i++) {
      kissingSpots[i].update(time, simClockSec);
    }
  };
  update(0);

  return {
    group,
    animatedObjects: [kioskBundle.kiosk, benMeLifeGroup],
    standWorld,
    viewOrigin,
    exitWorld,
    panCenterYaw,
    panLimit: 0.64,
    pitchMin: -0.1,
    pitchMax: 0.16,
    swimmers,
    families,
    kissingSpots,
    occluders,
    coverLabels: COVER_LABELS,
    getActiveKissSpots,
    ensureActiveKissOpportunity,
    startRentalTurn,
    claimKissSpot,
    getRentalStats: () => ({
      activeCount: getActiveKissSpots().length,
      totalSpots: kissingSpots.length,
      triggeredCount: rentalTurnSpotsTriggered,
    }),
    groundAt: () => null,
    blocksGrass: () => false,
    blocksTree: () => false,
    hitsTree: () => false,
    canRide(wx, wz) {
      if (Math.hypot(wx - standWorld.x, wz - standWorld.z) < 0.95) {
        return false;
      }
      return null;
    },
    update,
  };
}
