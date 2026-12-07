import * as THREE from "three";
import { buildChibiActor } from "../vehicle/ChibiCharacters.js";
import { markSharedResource } from "../shared/resources/sceneResources.js";

const monsterMatCache = new Map();

function getMonsterMat(color, roughness = 0.72, metalness = 0.06, emissive = 0, emissiveIntensity = 0) {
  const key = `${color}|${roughness}|${metalness}|${emissive}|${emissiveIntensity}`;
  if (!monsterMatCache.has(key)) {
    monsterMatCache.set(
      key,
      markSharedResource(
        new THREE.MeshStandardMaterial({
          color,
          roughness,
          metalness,
          emissive,
          emissiveIntensity,
        }),
      ),
    );
  }
  return monsterMatCache.get(key);
}

function getMonsterGlowMat(color, opacity = 0.9) {
  const key = `glow|${color}|${opacity}`;
  if (!monsterMatCache.has(key)) {
    monsterMatCache.set(
      key,
      markSharedResource(
        new THREE.MeshBasicMaterial({
          color,
          transparent: opacity < 1,
          opacity,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      ),
    );
  }
  return monsterMatCache.get(key);
}

function addDecor(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, castShadows = true) {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.scale.set(sx, sy, sz);
  mesh.castShadow = castShadows;
  mesh.receiveShadow = castShadows;
  parent.add(mesh);
  return mesh;
}

function createMonsterFaceMat(coatColor, muzzleColor, { irisColor = "#ffd24a", isBoss = false } = {}) {
  const key = `face|${coatColor}|${muzzleColor}|${irisColor}|${isBoss}`;
  if (monsterMatCache.has(key)) return monsterMatCache.get(key);
  if (typeof document === "undefined" || typeof document.createElement !== "function") {
    const m = getMonsterMat(coatColor, 0.78, 0.04);
    monsterMatCache.set(key, m);
    return m;
  }
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext?.("2d");
  if (!ctx) {
    const m = getMonsterMat(coatColor, 0.78, 0.04);
    monsterMatCache.set(key, m);
    return m;
  }
  ctx.fillStyle = coatColor;
  ctx.fillRect(0, 0, 512, 256);

  if (muzzleColor) {
    ctx.fillStyle = muzzleColor;
    ctx.beginPath();
    ctx.ellipse(256, 178, 86, 54, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const ex of [214, 298]) {
    ctx.fillStyle = isBoss ? "#190707" : "#ffffff";
    ctx.beginPath();
    ctx.ellipse(ex, 118, 20, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = irisColor;
    ctx.beginPath();
    ctx.ellipse(ex, 120, 14, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#110909";
    ctx.beginPath();
    ctx.ellipse(ex, 119, 7, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(ex - 5, 112, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = markSharedResource(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = markSharedResource(
    new THREE.MeshStandardMaterial({
      color: "#ffffff",
      map: tex,
      roughness: 0.76,
      metalness: 0.03,
    }),
  );
  monsterMatCache.set(key, mat);
  return mat;
}

function recolorBodyParts(
  character,
  { coatColor, darkCoatColor, muzzleColor = null, irisColor = "#ffd24a", isBoss = false },
) {
  if (!character?.bodyPivot) return;
  const mainCoatMat = getMonsterMat(coatColor, 0.78, 0.04);
  const darkMat = getMonsterMat(darkCoatColor || coatColor, 0.82, 0.04);
  const faceMat = createMonsterFaceMat(coatColor, muzzleColor, { irisColor, isBoss });

  const recolorBranch = (root, mat) => {
    root?.traverse?.((child) => {
      if (!child.isMesh || !child.material) return;
      if (child.material.map) {
        child.material = faceMat;
        return;
      }
      if (child.userData?.keepSeparate) return;
      const hex = child.material.color?.getHex?.() ?? 0xffffff;
      // Preserve light belly/cream/ivory horns/nose contrast while re-theming fur & paws
      if (hex === 0xfff3dd || hex === 0xfff8ed || hex === 0xf3e5c5 || hex === 0xf7eee0) {
        if (muzzleColor && root === character.headPivot) {
          child.material = getMonsterMat(muzzleColor, 0.8, 0.02);
        }
        return;
      }
      child.material = mat;
    });
  };

  recolorBranch(character.headPivot, mainCoatMat);
  recolorBranch(character.spinePivot, mainCoatMat);
  recolorBranch(character.earL, darkMat);
  recolorBranch(character.earR, darkMat);
  recolorBranch(character.frontLeftLeg, mainCoatMat);
  recolorBranch(character.frontRightLeg, mainCoatMat);
  recolorBranch(character.backLeftLeg, mainCoatMat);
  recolorBranch(character.backRightLeg, mainCoatMat);
}

function addFierceBossFace(headPivot, eyeColor = "#ff2b2b", browColor = "#1a0b0e") {
  if (!headPivot) return;
  const glowEyeMat = getMonsterGlowMat(eyeColor, 1);
  const irisCoreMat = getMonsterGlowMat("#fff2a6", 1);
  const browMat = getMonsterMat(browColor, 0.65, 0.15);
  const fangMat = getMonsterMat("#fffdf5", 0.35, 0.05);

  for (const sx of [-1, 1]) {
    // Glowing predatory eyes overlaid cleanly in front of chibi eyes
    addDecor(
      headPivot,
      new THREE.SphereGeometry(0.036, 10, 8),
      glowEyeMat,
      sx * 0.095,
      0.205,
      0.215,
      0,
      0,
      sx * -0.18,
      1.15,
      0.72,
      0.55,
    );
    addDecor(
      headPivot,
      new THREE.SphereGeometry(0.017, 8, 6),
      irisCoreMat,
      sx * 0.098,
      0.205,
      0.23,
    );
    // Sharp V-angled angry eyebrows
    addDecor(
      headPivot,
      new THREE.BoxGeometry(0.115, 0.028, 0.042),
      browMat,
      sx * 0.092,
      0.252,
      0.215,
      0.1,
      sx * 0.25,
      sx * -0.42,
    );
    // Protruding sharp white fangs
    addDecor(
      headPivot,
      new THREE.ConeGeometry(0.022, 0.072, 6),
      fangMat,
      sx * 0.052,
      0.092,
      0.242,
      0.2,
      0,
      sx * 0.14,
    );
  }
}

function addBackArmorSpikes(spinePivot, plateColor = "#421c1c", spikeColor = "#f5b83d") {
  if (!spinePivot) return;
  const plateMat = getMonsterMat(plateColor, 0.42, 0.55);
  const spikeMat = getMonsterMat(spikeColor, 0.32, 0.72, spikeColor, 0.16);
  // War collar + shoulder armor guards
  addDecor(
    spinePivot,
    new THREE.TorusGeometry(0.165, 0.036, 8, 18),
    plateMat,
    0,
    0.13,
    0.19,
    0.58,
    0,
    0,
  );
  for (const sx of [-1, 1]) {
    addDecor(
      spinePivot,
      new THREE.SphereGeometry(0.088, 12, 10),
      plateMat,
      sx * 0.165,
      0.13,
      0.12,
      0,
      0,
      sx * 0.35,
      0.85,
      0.7,
      1.1,
    );
    addDecor(
      spinePivot,
      new THREE.ConeGeometry(0.028, 0.115, 6),
      spikeMat,
      sx * 0.205,
      0.195,
      0.12,
      0,
      0,
      sx * -0.68,
    );
  }
  // Dorsal ridge spikes along the back
  for (const [z, scale] of [
    [0.08, 1.05],
    [-0.03, 1.15],
    [-0.14, 0.92],
  ]) {
    addDecor(
      spinePivot,
      new THREE.ConeGeometry(0.03, 0.12 * scale, 6),
      spikeMat,
      0,
      0.24,
      z,
      -0.25,
      0,
      0,
    );
  }
}

function decorateKindRig(character, kind) {
  const { spinePivot, headPivot, earL, earR, tailPivot } = character;
  if (!headPivot || !spinePivot) return;

  if (kind === "black-cat") {
    recolorBodyParts(character, { coatColor: "#1f222d", darkCoatColor: "#151720", muzzleColor: "#2d3240", irisColor: "#ffcc33" });
    const eyeMat = getMonsterGlowMat("#ffcc33", 1);
    for (const sx of [-1, 1]) {
      addDecor(headPivot, new THREE.SphereGeometry(0.024, 8, 6), eyeMat, sx * 0.088, 0.195, 0.22, 0, 0, 0, 1.05, 0.72, 0.5);
    }
    return;
  }

  if (kind === "black-dog") {
    recolorBodyParts(character, { coatColor: "#222530", darkCoatColor: "#14161e", muzzleColor: "#323746", irisColor: "#ff6b35" });
    const collarMat = getMonsterMat("#c92a2a", 0.5, 0.2);
    addDecor(spinePivot, new THREE.TorusGeometry(0.148, 0.028, 8, 16), collarMat, 0, 0.13, 0.2, 0.55, 0, 0);
    return;
  }

  if (kind === "wolf") {
    recolorBodyParts(character, { coatColor: "#6d7788", darkCoatColor: "#485160", muzzleColor: "#cfd7e3", irisColor: "#69dbff" });
    const ruffMat = getMonsterMat("#cfd7e3", 0.84, 0.02);
    const darkEarMat = getMonsterMat("#3c4352", 0.78, 0.04);
    const eyeMat = getMonsterGlowMat("#69dbff", 1);
    // Pale fluffy chest ruff
    addDecor(spinePivot, new THREE.SphereGeometry(0.16, 14, 12), ruffMat, 0, 0.11, 0.18, 0.3, 0, 0, 1.08, 0.85, 0.72);
    // Pointy erect wolf ears on top of floppy dog ears (hide floppy cones by tucking erect ones)
    if (earL && earR) {
      earL.visible = false;
      earR.visible = false;
    }
    for (const sx of [-1, 1]) {
      addDecor(headPivot, new THREE.ConeGeometry(0.072, 0.165, 5), darkEarMat, sx * 0.145, 0.38, -0.01, 0.14, 0, sx * -0.26);
      addDecor(headPivot, new THREE.SphereGeometry(0.026, 8, 6), eyeMat, sx * 0.088, 0.2, 0.22, 0, 0, 0, 1.05, 0.75, 0.5);
    }
    // Bushy wolf tail
    if (tailPivot) {
      addDecor(tailPivot, new THREE.CapsuleGeometry(0.056, 0.22, 6, 10), ruffMat, 0, 0.09, -0.1, -0.7, 0, 0);
    }
    return;
  }

  if (kind === "young-buffalo") {
    recolorBodyParts(character, { coatColor: "#383e4a", darkCoatColor: "#262a33", muzzleColor: "#2b303a", irisColor: "#ffd24a" });
    return;
  }

  if (kind === "boss-cow") {
    recolorBodyParts(character, { coatColor: "#d17c22", darkCoatColor: "#783f12", muzzleColor: "#f7dfb6", irisColor: "#ff3624", isBoss: true });
    addFierceBossFace(headPivot, "#ff3624", "#240d08");
    addBackArmorSpikes(spinePivot, "#471e12", "#ffd24a");
    // Extra enlarged curved golden bull horns
    const warHornMat = getMonsterMat("#fff2cf", 0.35, 0.25);
    for (const sx of [-1, 1]) {
      addDecor(headPivot, new THREE.ConeGeometry(0.048, 0.19, 10), warHornMat, sx * 0.145, 0.39, 0.03, 0.28, 0, sx * -0.45);
    }
    return;
  }

  if (kind === "boss-buffalo") {
    recolorBodyParts(character, { coatColor: "#252933", darkCoatColor: "#14171f", muzzleColor: "#1d2028", irisColor: "#ff2a1f", isBoss: true });
    addFierceBossFace(headPivot, "#ff2a1f", "#0b0c10");
    addBackArmorSpikes(spinePivot, "#2b2f3c", "#ff5e3a");
    const ironHornMat = getMonsterMat("#d8dee8", 0.28, 0.75);
    for (const sx of [-1, 1]) {
      addDecor(
        headPivot,
        new THREE.TorusGeometry(0.185, 0.04, 10, 18, Math.PI * 0.78),
        ironHornMat,
        sx * 0.18,
        0.34,
        -0.04,
        -0.38,
        sx * 0.35,
        sx > 0 ? -Math.PI * 0.16 : Math.PI * 0.44,
      );
    }
    return;
  }

  if (kind === "boss-tiger") {
    recolorBodyParts(character, { coatColor: "#eb6e18", darkCoatColor: "#9c3e08", muzzleColor: "#fff3de", irisColor: "#ffe14d", isBoss: true });
    addFierceBossFace(headPivot, "#ffe14d", "#18100c");
    addBackArmorSpikes(spinePivot, "#2a1610", "#ff8424");
    const stripeMat = getMonsterMat("#161414", 0.85, 0.04);
    const whiteCheekMat = getMonsterMat("#fff3de", 0.8, 0.02);
    // Bold tiger body stripes
    for (const z of [-0.14, -0.05, 0.04, 0.13]) {
      addDecor(spinePivot, new THREE.TorusGeometry(0.178, 0.022, 6, 18, Math.PI * 1.15), stripeMat, 0, 0.06, z, 0, 0, -0.1);
    }
    // Head forehead mark + cheek tufts
    addDecor(headPivot, new THREE.BoxGeometry(0.13, 0.024, 0.03), stripeMat, 0, 0.34, 0.18);
    addDecor(headPivot, new THREE.BoxGeometry(0.024, 0.1, 0.03), stripeMat, 0, 0.33, 0.18);
    for (const sx of [-1, 1]) {
      addDecor(headPivot, new THREE.SphereGeometry(0.08, 10, 8), whiteCheekMat, sx * 0.18, 0.13, 0.08, 0, 0, 0, 0.9, 0.72, 0.85);
    }
    return;
  }

  if (kind === "boss-lion") {
    recolorBodyParts(character, { coatColor: "#df9b2e", darkCoatColor: "#a86214", muzzleColor: "#fae3b8", irisColor: "#ff4824", isBoss: true });
    addFierceBossFace(headPivot, "#ff4824", "#3d1b06");
    addBackArmorSpikes(spinePivot, "#5c270c", "#ffd447");
    const maneMat = getMonsterMat("#80350d", 0.88, 0.04);
    const maneGoldMat = getMonsterMat("#ab5213", 0.84, 0.05);
    // Thick spiky lion mane halo around headPivot
    const count = 12;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const mat = i % 2 === 0 ? maneMat : maneGoldMat;
      addDecor(
        headPivot,
        new THREE.ConeGeometry(0.095, 0.19, 6),
        mat,
        Math.cos(a) * 0.21,
        0.19 + Math.sin(a) * 0.21,
        -0.02,
        0,
        0,
        a - Math.PI / 2,
      );
    }
    // Majestic chest mane puff + tufted tail
    addDecor(spinePivot, new THREE.SphereGeometry(0.195, 16, 12), maneMat, 0, 0.12, 0.2, 0.2, 0, 0, 1.08, 0.95, 0.78);
    if (tailPivot) {
      addDecor(tailPivot, new THREE.CylinderGeometry(0.02, 0.016, 0.26, 8), getMonsterMat("#df9b2e"), 0, -0.05, -0.08, 0.45, 0, 0);
      addDecor(tailPivot, new THREE.SphereGeometry(0.058, 10, 8), maneMat, 0, -0.17, -0.14);
    }
    return;
  }

  if (kind === "boss-elephant") {
    recolorBodyParts(character, { coatColor: "#637080", darkCoatColor: "#46515e", muzzleColor: "#546070", irisColor: "#3ce8ff", isBoss: true });
    addFierceBossFace(headPivot, "#3ce8ff", "#212730");
    addBackArmorSpikes(spinePivot, "#7a1d24", "#ffd54f");
    const hideMat = getMonsterMat("#5f6b7a", 0.82, 0.04);
    const tuskMat = getMonsterMat("#fff6db", 0.3, 0.12);
    const armorMat = getMonsterMat("#8e1e26", 0.45, 0.4);
    const trimMat = getMonsterMat("#f5c242", 0.28, 0.75);

    // Giant fan ears
    if (earL && earR) {
      earL.visible = false;
      earR.visible = false;
    }
    for (const sx of [-1, 1]) {
      addDecor(headPivot, new THREE.SphereGeometry(0.22, 16, 12), hideMat, sx * 0.27, 0.2, -0.04, 0, sx * -0.45, sx * -0.15, 0.22, 1.08, 0.96);
      // Long curved ivory war tusks
      addDecor(
        headPivot,
        new THREE.TorusGeometry(0.145, 0.032, 10, 16, Math.PI * 0.65),
        tuskMat,
        sx * 0.12,
        0.13,
        0.24,
        Math.PI * 0.35,
        sx * 0.28,
        sx * 0.2,
      );
    }

    // Articulated sweeping Elephant Trunk
    const trunk = new THREE.Group();
    trunk.position.set(0, 0.14, 0.24);
    addDecor(trunk, new THREE.CylinderGeometry(0.062, 0.048, 0.16, 10), hideMat, 0, -0.05, 0.05, 0.42, 0, 0);
    addDecor(trunk, new THREE.CylinderGeometry(0.048, 0.036, 0.17, 10), hideMat, 0, -0.18, 0.11, 0.12, 0, 0);
    addDecor(trunk, new THREE.CylinderGeometry(0.036, 0.028, 0.13, 10), hideMat, 0, -0.27, 0.16, -0.58, 0, 0);
    headPivot.add(trunk);

    // Armored War Elephant Forehead Crest & Crimson Saddle Blanket
    addDecor(headPivot, new THREE.BoxGeometry(0.22, 0.16, 0.06), armorMat, 0, 0.27, 0.18, -0.2, 0, 0);
    addDecor(headPivot, new THREE.ConeGeometry(0.034, 0.11, 6), trimMat, 0, 0.34, 0.2, 0.25, 0, 0);
    addDecor(spinePivot, new THREE.BoxGeometry(0.38, 0.06, 0.34), armorMat, 0, 0.21, 0.01);
    addDecor(spinePivot, new THREE.BoxGeometry(0.4, 0.025, 0.36), trimMat, 0, 0.19, 0.01);
  }
}

export function createBossAuraVisual(spec) {
  if (!spec?.isBoss) return null;
  const radius = Math.max(1.25, spec.radius * 1.35);
  const auraColor = spec.auraColor || spec.ringColor || "#ffb830";
  const accentColor = spec.auraAccent || "#ff4d2e";
  const root = new THREE.Group();

  const geometries = [];
  const materials = [];
  const makeBasic = (color, opacity) => {
    const m = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    materials.push(m);
    return m;
  };

  // Outer rotating dashed rune ring on ground
  const outerGeo = new THREE.RingGeometry(radius * 1.15, radius * 1.34, 36);
  outerGeo.rotateX(-Math.PI / 2);
  geometries.push(outerGeo);
  const outerMat = makeBasic(auraColor, 0.72);
  const outerRing = new THREE.Mesh(outerGeo, outerMat);
  outerRing.position.y = 0.055;
  root.add(outerRing);

  // Orbiting rune spokes around the outer ring
  const spokeGroup = new THREE.Group();
  spokeGroup.position.y = 0.065;
  const spokeGeo = new THREE.BoxGeometry(0.22, 0.03, 0.56);
  geometries.push(spokeGeo);
  const spokeMat = makeBasic(accentColor, 0.86);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const spoke = new THREE.Mesh(spokeGeo, spokeMat);
    spoke.position.set(Math.sin(a) * (radius * 1.24), 0, Math.cos(a) * (radius * 1.24));
    spoke.rotation.y = a;
    spokeGroup.add(spoke);
  }
  root.add(spokeGroup);

  // Elevated glowing Boss Halo Ring orbiting body waist
  const haloGeo = new THREE.TorusGeometry(radius * 0.96, 0.055, 8, 32);
  haloGeo.rotateX(Math.PI / 2);
  geometries.push(haloGeo);
  const haloMat = makeBasic(auraColor, 0.75);
  const haloRing = new THREE.Mesh(haloGeo, haloMat);
  haloRing.position.y = Math.max(0.8, spec.hitHeight * 0.58);
  root.add(haloRing);

  // 4 Orbiting Power Motes
  const orbGroup = new THREE.Group();
  orbGroup.position.y = haloRing.position.y;
  const orbGeo = new THREE.SphereGeometry(0.11, 10, 8);
  geometries.push(orbGeo);
  const orbMat = makeBasic(accentColor, 0.95);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const orb = new THREE.Mesh(orbGeo, orbMat);
    orb.position.set(Math.cos(a) * (radius * 1.05), 0, Math.sin(a) * (radius * 1.05));
    orbGroup.add(orb);
  }
  root.add(orbGroup);

  return {
    root,
    outerRing,
    outerMat,
    spokeGroup,
    spokeMat,
    haloRing,
    haloMat,
    orbGroup,
    orbMat,
    baseHaloY: haloRing.position.y,
    geometries,
    materials,
  };
}

export function updateBossAuraVisual(aura, elapsed, { telegraphing = false } = {}) {
  if (!aura) return;
  const pulse = 0.5 + 0.5 * Math.sin(elapsed * (telegraphing ? 9.5 : 3.8));
  const boost = telegraphing ? 1.18 : 1;
  aura.spokeGroup.rotation.y = elapsed * (telegraphing ? 2.4 : 0.85);
  aura.orbGroup.rotation.y = -elapsed * (telegraphing ? 3.2 : 1.35);
  aura.haloRing.position.y = aura.baseHaloY + Math.sin(elapsed * 2.6) * 0.14;
  aura.haloRing.rotation.z = Math.sin(elapsed * 1.4) * 0.12;
  aura.haloRing.scale.setScalar((0.96 + pulse * 0.08) * boost);
  aura.outerRing.scale.setScalar((0.98 + pulse * 0.06) * boost);
  aura.outerMat.opacity = (telegraphing ? 0.88 : 0.58) + pulse * 0.2;
  aura.haloMat.opacity = (telegraphing ? 0.92 : 0.62) + pulse * 0.22;
}

export function disposeBossAuraVisual(aura) {
  if (!aura) return;
  aura.root?.removeFromParent?.();
  for (const g of aura.geometries || []) g?.dispose?.();
  for (const m of aura.materials || []) m?.dispose?.();
}

export function createMonsterVisualRig(spec) {
  const rig = buildChibiActor(spec.avatarId, {
    includeBike: false,
    includeFishingRod: false,
  });
  decorateKindRig(rig.character, spec.kind);
  rig.actor.scale.setScalar(spec.scale);
  if (!spec.isBoss) {
    rig.actor.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = false;
        obj.receiveShadow = false;
      }
    });
  }
  return rig;
}
