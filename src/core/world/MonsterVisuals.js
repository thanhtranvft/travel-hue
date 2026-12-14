import * as THREE from "three";
import { buildChibiActor } from "../vehicle/ChibiCharacters.js";
import { markSharedResource } from "../shared/resources/sceneResources.js";

const monsterMatCache = new Map();
const monsterGeoCache = new Map();

function getSharedMonsterGeo(key, createFn) {
  let geo = monsterGeoCache.get(key);
  if (!geo) {
    geo = markSharedResource(createFn());
    monsterGeoCache.set(key, geo);
  }
  return geo;
}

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

function addDecor(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, castShadows = false) {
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
      getSharedMonsterGeo("sph:0.036:10:8", () => new THREE.SphereGeometry(0.036, 10, 8)),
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
      getSharedMonsterGeo("sph:0.017:8:6", () => new THREE.SphereGeometry(0.017, 8, 6)),
      irisCoreMat,
      sx * 0.098,
      0.205,
      0.23,
    );
    // Sharp V-angled angry eyebrows
    addDecor(
      headPivot,
      getSharedMonsterGeo("box:0.115:0.028:0.042", () => new THREE.BoxGeometry(0.115, 0.028, 0.042)),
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
      getSharedMonsterGeo("cone:0.022:0.072:6", () => new THREE.ConeGeometry(0.022, 0.072, 6)),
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
    getSharedMonsterGeo("torus:0.165:0.036:8:18", () => new THREE.TorusGeometry(0.165, 0.036, 8, 18)),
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
      getSharedMonsterGeo("sph:0.088:12:10", () => new THREE.SphereGeometry(0.088, 12, 10)),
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
      getSharedMonsterGeo("cone:0.028:0.115:6", () => new THREE.ConeGeometry(0.028, 0.115, 6)),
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
      getSharedMonsterGeo(`cone:0.03:${(0.12 * scale).toFixed(3)}:6`, () => new THREE.ConeGeometry(0.03, 0.12 * scale, 6)),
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

function drawCtxOval(ctx, x, y, rx, ry, rot = 0) {
  if (typeof ctx?.beginPath !== "function") return false;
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

function createHumanBossFaceMat(
  skinColor = "#eab38f",
  {
    eyeColor = "#ff453a",
    browColor = "#1b1412",
    shades = false,
    shadesColor = "#111827",
    shadesRim = "#facc15",
    scar = false,
    goatee = false,
    lipstick = null,
    smudge = false,
  } = {},
) {
  const key = `human-boss-face|${skinColor}|${eyeColor}|${browColor}|${shades}|${shadesColor}|${shadesRim}|${scar}|${goatee}|${lipstick}|${smudge}`;
  if (monsterMatCache.has(key)) return monsterMatCache.get(key);
  if (typeof document === "undefined" || typeof document.createElement !== "function") {
    const m = getMonsterMat(skinColor, 0.68, 0.02);
    monsterMatCache.set(key, m);
    return m;
  }
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext?.("2d");
  if (!ctx) {
    const m = getMonsterMat(skinColor, 0.68, 0.02);
    monsterMatCache.set(key, m);
    return m;
  }
  ctx.fillStyle = skinColor;
  ctx.fillRect?.(0, 0, 512, 256);

  if (smudge) {
    ctx.fillStyle = "rgba(42, 30, 24, 0.28)";
    if (drawCtxOval(ctx, 195, 162, 26, 15, -0.25)) ctx.fill?.();
    if (drawCtxOval(ctx, 316, 158, 22, 13, 0.2)) ctx.fill?.();
  }

  const canStroke =
    typeof ctx.beginPath === "function" &&
    typeof ctx.moveTo === "function" &&
    typeof ctx.lineTo === "function" &&
    typeof ctx.stroke === "function";

  for (const [ex, sx] of [
    [214, -1],
    [298, 1],
  ]) {
    if (shades) {
      ctx.fillStyle = shadesRim;
      ctx.fillRect?.(ex - 26, 114, 52, 34);
      ctx.fillStyle = shadesColor;
      ctx.fillRect?.(ex - 23, 117, 46, 28);
      ctx.fillStyle = "rgba(255,255,255,0.28)";
      ctx.fillRect?.(ex - 18, 120, 14, 6);
    } else {
      ctx.fillStyle = "#ffffff";
      if (drawCtxOval(ctx, ex, 132, 19, 18)) ctx.fill?.();
      ctx.fillStyle = "#180b0b";
      if (drawCtxOval(ctx, ex, 133, 13, 15)) ctx.fill?.();
      ctx.fillStyle = eyeColor;
      if (drawCtxOval(ctx, ex, 134, 9, 11)) ctx.fill?.();
      ctx.fillStyle = "#ffffff";
      if (drawCtxOval(ctx, ex - 4, 127, 4, 4)) ctx.fill?.();
    }

    if (canStroke) {
      ctx.strokeStyle = browColor;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(ex - sx * 18, 102);
      ctx.lineTo(ex + sx * 18, 111);
      ctx.stroke();
    }
  }

  if (shades) {
    ctx.fillStyle = shadesRim;
    ctx.fillRect?.(240, 124, 32, 6);
  }

  if (scar && canStroke) {
    ctx.strokeStyle = "#8f2d2d";
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(286, 104);
    ctx.lineTo(312, 166);
    ctx.stroke();
  }

  ctx.fillStyle = "rgba(180, 105, 80, 0.55)";
  if (drawCtxOval(ctx, 256, 158, 5, 3)) ctx.fill?.();

  if (lipstick) {
    ctx.fillStyle = lipstick;
    if (drawCtxOval(ctx, 256, 182, 18, 7)) ctx.fill?.();
  } else if (canStroke) {
    ctx.strokeStyle = "#5c271d";
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(238, 184);
    ctx.lineTo(258, 183);
    ctx.lineTo(274, 177);
    ctx.stroke();
  }

  if (goatee) {
    ctx.fillStyle = browColor;
    if (drawCtxOval(ctx, 256, 204, 18, 14)) ctx.fill?.();
    ctx.fillRect?.(238, 186, 36, 10);
  }

  const tex = markSharedResource(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = markSharedResource(
    new THREE.MeshStandardMaterial({
      color: "#ffffff",
      map: tex,
      roughness: 0.66,
      metalness: 0.03,
    }),
  );
  monsterMatCache.set(key, mat);
  return mat;
}

function recolorHumanBoss(
  character,
  {
    skinColor = "#eab38f",
    hairColor = "#1f1614",
    shirtColor = "#3b1d26",
    pantsColor = "#1e2430",
    shoeColor = "#161922",
    soleColor = "#333945",
    beltColor = "#f59e0b",
    hidePigtails = false,
    hideHairSpikes = false,
    faceOpts = {},
  } = {},
) {
  if (!character?.bodyPivot || !character?.torsoPivot) return;
  const skinMat = getMonsterMat(skinColor, 0.66, 0.02);
  const hairMat = getMonsterMat(hairColor, 0.72, 0.05);
  const shirtMat = getMonsterMat(shirtColor, 0.68, 0.08);
  const pantsMat = getMonsterMat(pantsColor, 0.74, 0.05);
  const shoeMat = getMonsterMat(shoeColor, 0.55, 0.14);
  const soleMat = getMonsterMat(soleColor, 0.75, 0.08);
  const faceMat = createHumanBossFaceMat(skinColor, { ...faceOpts, browColor: hairColor });

  const backpack = character.torsoPivot.getObjectByName("chibi-backpack");
  if (backpack) backpack.visible = false;
  if (character.scarfTailL) character.scarfTailL.visible = false;
  if (character.scarfTailR) character.scarfTailR.visible = false;
  if (hidePigtails) {
    if (character.hairPigtailL) character.hairPigtailL.visible = false;
    if (character.hairPigtailR) character.hairPigtailR.visible = false;
  }

  character.bodyPivot.traverse((child) => {
    if (!child.isMesh || !child.material) return;
    if (child.name === "chibi-head-face") {
      child.material = faceMat;
      return;
    }
    if (child.name === "chibi-snack-mouth") return;
    const hex = child.material.color?.getHex?.() ?? 0;
    if (hex === 0xdc2f2f) {
      child.visible = false;
      return;
    }
    if (hideHairSpikes && child.geometry?.type === "ConeGeometry" && character.headPivot) {
      let cur = child.parent;
      while (cur) {
        if (cur === character.headPivot) {
          child.visible = false;
          return;
        }
        cur = cur.parent;
      }
    }
    if (hex === 0xffd9be || hex === 0xffe0c8) {
      child.material = skinMat;
    } else if (hex === 0xf8fafc) {
      child.material = shirtMat;
    } else if (hex === 0x22324c || hex === 0x2b3854) {
      child.material = pantsMat;
    } else if (hex === 0x3a2820 || hex === 0x3b2318) {
      child.material = hairMat;
    } else if (hex === 0xeb678e) {
      child.material = getMonsterMat(beltColor, 0.35, 0.55);
    } else if (hex === 0x2b2f38 || hex === 0x323845) {
      child.material = shoeMat;
    } else if (hex === 0xeceef2) {
      child.material = soleMat;
    } else if (hex === 0xffffff) {
      child.material = pantsMat;
    }
  });

  // Heavy boss belt + gold buckle around waist
  const beltMat = getMonsterMat("#1c1917", 0.55, 0.25);
  const buckleMat = getMonsterMat(beltColor, 0.28, 0.78);
  addDecor(character.torsoPivot, getSharedMonsterGeo("cyl:0.172:0.174:0.055:16", () => new THREE.CylinderGeometry(0.172, 0.174, 0.055, 16)), beltMat, 0, 0.045, 0, 0, 0, 0, 1.08, 1, 0.88);
  addDecor(character.torsoPivot, getSharedMonsterGeo("box:0.085:0.058:0.032", () => new THREE.BoxGeometry(0.085, 0.058, 0.032)), buckleMat, 0, 0.045, 0.155);
}

function decorateKindRig(character, kind) {
  const { spinePivot, headPivot, earL, earR, tailPivot } = character;
  if (!headPivot || (!spinePivot && !character.torsoPivot)) return;

  if (kind === "black-cat") {
    recolorBodyParts(character, { coatColor: "#1f222d", darkCoatColor: "#151720", muzzleColor: "#2d3240", irisColor: "#ffcc33" });
    const eyeMat = getMonsterGlowMat("#ffcc33", 1);
    const eyeGeo = getSharedMonsterGeo("sph:0.024:8:6", () => new THREE.SphereGeometry(0.024, 8, 6));
    for (const sx of [-1, 1]) {
      addDecor(headPivot, eyeGeo, eyeMat, sx * 0.088, 0.195, 0.22, 0, 0, 0, 1.05, 0.72, 0.5);
    }
    return;
  }

  if (kind === "black-dog") {
    recolorBodyParts(character, { coatColor: "#222530", darkCoatColor: "#14161e", muzzleColor: "#323746", irisColor: "#ff6b35" });
    const collarMat = getMonsterMat("#c92a2a", 0.5, 0.2);
    addDecor(spinePivot, getSharedMonsterGeo("torus:0.148:0.028:8:16", () => new THREE.TorusGeometry(0.148, 0.028, 8, 16)), collarMat, 0, 0.13, 0.2, 0.55, 0, 0);
    return;
  }

  if (kind === "wolf") {
    recolorBodyParts(character, { coatColor: "#6d7788", darkCoatColor: "#485160", muzzleColor: "#cfd7e3", irisColor: "#69dbff" });
    const ruffMat = getMonsterMat("#cfd7e3", 0.84, 0.02);
    const darkEarMat = getMonsterMat("#3c4352", 0.78, 0.04);
    const eyeMat = getMonsterGlowMat("#69dbff", 1);
    // Pale fluffy chest ruff
    addDecor(spinePivot, getSharedMonsterGeo("sph:0.16:14:12", () => new THREE.SphereGeometry(0.16, 14, 12)), ruffMat, 0, 0.11, 0.18, 0.3, 0, 0, 1.08, 0.85, 0.72);
    if (earL && earR) {
      earL.visible = false;
      earR.visible = false;
    }
    const earGeo = getSharedMonsterGeo("cone:0.072:0.165:5", () => new THREE.ConeGeometry(0.072, 0.165, 5));
    const eyeGeo = getSharedMonsterGeo("sph:0.026:8:6", () => new THREE.SphereGeometry(0.026, 8, 6));
    for (const sx of [-1, 1]) {
      addDecor(headPivot, earGeo, darkEarMat, sx * 0.145, 0.38, -0.01, 0.14, 0, sx * -0.26);
      addDecor(headPivot, eyeGeo, eyeMat, sx * 0.088, 0.2, 0.22, 0, 0, 0, 1.05, 0.75, 0.5);
    }
    if (tailPivot) {
      addDecor(tailPivot, getSharedMonsterGeo("cap:0.056:0.22:6:10", () => new THREE.CapsuleGeometry(0.056, 0.22, 6, 10)), ruffMat, 0, 0.09, -0.1, -0.7, 0, 0);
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
    const warHornMat = getMonsterMat("#fff2cf", 0.35, 0.25);
    const hornGeo = getSharedMonsterGeo("cone:0.048:0.19:10", () => new THREE.ConeGeometry(0.048, 0.19, 10));
    for (const sx of [-1, 1]) {
      addDecor(headPivot, hornGeo, warHornMat, sx * 0.145, 0.39, 0.03, 0.28, 0, sx * -0.45);
    }
    return;
  }

  if (kind === "boss-buffalo") {
    recolorBodyParts(character, { coatColor: "#252933", darkCoatColor: "#14171f", muzzleColor: "#1d2028", irisColor: "#ff2a1f", isBoss: true });
    addFierceBossFace(headPivot, "#ff2a1f", "#0b0c10");
    addBackArmorSpikes(spinePivot, "#2b2f3c", "#ff5e3a");
    const ironHornMat = getMonsterMat("#d8dee8", 0.28, 0.75);
    const hornGeo = getSharedMonsterGeo("torus:0.185:0.04:10:18:0.78pi", () => new THREE.TorusGeometry(0.185, 0.04, 10, 18, Math.PI * 0.78));
    for (const sx of [-1, 1]) {
      addDecor(
        headPivot,
        hornGeo,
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
    const stripeGeo = getSharedMonsterGeo("torus:0.178:0.022:6:18:1.15pi", () => new THREE.TorusGeometry(0.178, 0.022, 6, 18, Math.PI * 1.15));
    for (const z of [-0.14, -0.05, 0.04, 0.13]) {
      addDecor(spinePivot, stripeGeo, stripeMat, 0, 0.06, z, 0, 0, -0.1);
    }
    addDecor(headPivot, getSharedMonsterGeo("box:0.13:0.024:0.03", () => new THREE.BoxGeometry(0.13, 0.024, 0.03)), stripeMat, 0, 0.34, 0.18);
    addDecor(headPivot, getSharedMonsterGeo("box:0.024:0.1:0.03", () => new THREE.BoxGeometry(0.024, 0.1, 0.03)), stripeMat, 0, 0.33, 0.18);
    const cheekGeo = getSharedMonsterGeo("sph:0.08:10:8", () => new THREE.SphereGeometry(0.08, 10, 8));
    for (const sx of [-1, 1]) {
      addDecor(headPivot, cheekGeo, whiteCheekMat, sx * 0.18, 0.13, 0.08, 0, 0, 0, 0.9, 0.72, 0.85);
    }
    return;
  }

  if (kind === "boss-lion") {
    recolorBodyParts(character, { coatColor: "#df9b2e", darkCoatColor: "#a86214", muzzleColor: "#fae3b8", irisColor: "#ff4824", isBoss: true });
    addFierceBossFace(headPivot, "#ff4824", "#3d1b06");
    addBackArmorSpikes(spinePivot, "#5c270c", "#ffd447");
    const maneMat = getMonsterMat("#80350d", 0.88, 0.04);
    const maneGoldMat = getMonsterMat("#ab5213", 0.84, 0.05);
    const maneConeGeo = getSharedMonsterGeo("cone:0.095:0.19:6", () => new THREE.ConeGeometry(0.095, 0.19, 6));
    const count = 12;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const mat = i % 2 === 0 ? maneMat : maneGoldMat;
      addDecor(
        headPivot,
        maneConeGeo,
        mat,
        Math.cos(a) * 0.21,
        0.19 + Math.sin(a) * 0.21,
        -0.02,
        0,
        0,
        a - Math.PI / 2,
      );
    }
    addDecor(spinePivot, getSharedMonsterGeo("sph:0.195:16:12", () => new THREE.SphereGeometry(0.195, 16, 12)), maneMat, 0, 0.12, 0.2, 0.2, 0, 0, 1.08, 0.95, 0.78);
    if (tailPivot) {
      addDecor(tailPivot, getSharedMonsterGeo("cyl:0.02:0.016:0.26:8", () => new THREE.CylinderGeometry(0.02, 0.016, 0.26, 8)), getMonsterMat("#df9b2e"), 0, -0.05, -0.08, 0.45, 0, 0);
      addDecor(tailPivot, getSharedMonsterGeo("sph:0.058:10:8", () => new THREE.SphereGeometry(0.058, 10, 8)), maneMat, 0, -0.17, -0.14);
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

    if (earL && earR) {
      earL.visible = false;
      earR.visible = false;
    }
    const earGeo = getSharedMonsterGeo("sph:0.22:16:12", () => new THREE.SphereGeometry(0.22, 16, 12));
    const tuskGeo = getSharedMonsterGeo("torus:0.145:0.032:10:16:0.65pi", () => new THREE.TorusGeometry(0.145, 0.032, 10, 16, Math.PI * 0.65));
    for (const sx of [-1, 1]) {
      addDecor(headPivot, earGeo, hideMat, sx * 0.27, 0.2, -0.04, 0, sx * -0.45, sx * -0.15, 0.22, 1.08, 0.96);
      addDecor(
        headPivot,
        tuskGeo,
        tuskMat,
        sx * 0.12,
        0.13,
        0.24,
        Math.PI * 0.35,
        sx * 0.28,
        sx * 0.2,
      );
    }

    const trunk = new THREE.Group();
    trunk.position.set(0, 0.14, 0.24);
    addDecor(trunk, getSharedMonsterGeo("cyl:0.062:0.048:0.16:10", () => new THREE.CylinderGeometry(0.062, 0.048, 0.16, 10)), hideMat, 0, -0.05, 0.05, 0.42, 0, 0);
    addDecor(trunk, getSharedMonsterGeo("cyl:0.048:0.036:0.17:10", () => new THREE.CylinderGeometry(0.048, 0.036, 0.17, 10)), hideMat, 0, -0.18, 0.11, 0.12, 0, 0);
    addDecor(trunk, getSharedMonsterGeo("cyl:0.036:0.028:0.13:10", () => new THREE.CylinderGeometry(0.036, 0.028, 0.13, 10)), hideMat, 0, -0.27, 0.16, -0.58, 0, 0);
    headPivot.add(trunk);

    addDecor(headPivot, getSharedMonsterGeo("box:0.22:0.16:0.06", () => new THREE.BoxGeometry(0.22, 0.16, 0.06)), armorMat, 0, 0.27, 0.18, -0.2, 0, 0);
    addDecor(headPivot, getSharedMonsterGeo("cone:0.034:0.11:6", () => new THREE.ConeGeometry(0.034, 0.11, 6)), trimMat, 0, 0.34, 0.2, 0.25, 0, 0);
    addDecor(spinePivot, getSharedMonsterGeo("box:0.38:0.06:0.34", () => new THREE.BoxGeometry(0.38, 0.06, 0.34)), armorMat, 0, 0.21, 0.01);
    addDecor(spinePivot, getSharedMonsterGeo("box:0.4:0.025:0.36", () => new THREE.BoxGeometry(0.4, 0.025, 0.36)), trimMat, 0, 0.19, 0.01);
    return;
  }

  if (kind === "boss-crocodile") {
    recolorBodyParts(character, { coatColor: "#236339", darkCoatColor: "#143d23", muzzleColor: "#8fb359", irisColor: "#fde047", isBoss: true });
    if (earL) earL.visible = false;
    if (earR) earR.visible = false;
    if (character.bell) character.bell.visible = false;
    for (const leg of [character.frontLeftLeg, character.frontRightLeg, character.backLeftLeg, character.backRightLeg]) {
      leg?.scale?.set(1.26, 0.72, 1.24);
    }
    const crocScaleMat = getMonsterMat("#164628", 0.72, 0.08);
    const crocBellyMat = getMonsterMat("#a8c468", 0.8, 0.02);
    const toothMat = getMonsterMat("#fffef5", 0.32, 0.05);
    const eyeMat = getMonsterGlowMat("#fde047", 1);
    const slitMat = getMonsterMat("#090b08", 0.4, 0.1);
    addDecor(headPivot, getSharedMonsterGeo("box:0.22:0.1:0.36", () => new THREE.BoxGeometry(0.22, 0.1, 0.36)), crocScaleMat, 0, 0.145, 0.31);
    addDecor(headPivot, getSharedMonsterGeo("box:0.19:0.06:0.33", () => new THREE.BoxGeometry(0.19, 0.06, 0.33)), crocBellyMat, 0, 0.065, 0.295);
    const ridgeGeo = getSharedMonsterGeo("sph:0.052:10:8", () => new THREE.SphereGeometry(0.052, 10, 8));
    const nostrilGeo = getSharedMonsterGeo("sph:0.028:8:6", () => new THREE.SphereGeometry(0.028, 8, 6));
    const eyeGeo = getSharedMonsterGeo("sph:0.032:8:6", () => new THREE.SphereGeometry(0.032, 8, 6));
    const slitGeo = getSharedMonsterGeo("box:0.012:0.038:0.02", () => new THREE.BoxGeometry(0.012, 0.038, 0.02));
    const toothA = getSharedMonsterGeo("cone:0.016:0.048:5", () => new THREE.ConeGeometry(0.016, 0.048, 5));
    const toothB = getSharedMonsterGeo("cone:0.014:0.042:5", () => new THREE.ConeGeometry(0.014, 0.042, 5));
    for (const sx of [-1, 1]) {
      addDecor(headPivot, ridgeGeo, crocScaleMat, sx * 0.095, 0.265, 0.12);
      addDecor(headPivot, nostrilGeo, crocScaleMat, sx * 0.055, 0.2, 0.44);
      addDecor(headPivot, eyeGeo, eyeMat, sx * 0.1, 0.255, 0.17, 0, 0, 0, 1.05, 0.76, 0.6);
      addDecor(headPivot, slitGeo, slitMat, sx * 0.1, 0.255, 0.195);
      for (const tz of [0.22, 0.29, 0.36, 0.43]) {
        addDecor(headPivot, toothA, toothMat, sx * 0.085, 0.09, tz, Math.PI, 0, 0);
        addDecor(headPivot, toothB, toothMat, sx * 0.078, 0.105, tz - 0.03);
      }
    }
    const scuteGeo = getSharedMonsterGeo("cone:0.034:0.11:5", () => new THREE.ConeGeometry(0.034, 0.11, 5));
    for (const sx of [-0.075, 0.075]) {
      for (const sz of [0.16, 0.05, -0.06, -0.17]) {
        addDecor(spinePivot, scuteGeo, crocScaleMat, sx, 0.22, sz, -0.22, 0, 0);
      }
    }
    addBackArmorSpikes(spinePivot, "#133620", "#84cc16");
    if (tailPivot) {
      addDecor(tailPivot, getSharedMonsterGeo("cone:0.115:0.64:7", () => new THREE.ConeGeometry(0.115, 0.64, 7)), crocScaleMat, 0, -0.02, -0.32, -Math.PI / 2, 0, 0);
      const tailSpikeGeo = getSharedMonsterGeo("cone:0.028:0.1:5", () => new THREE.ConeGeometry(0.028, 0.1, 5));
      for (const tz of [-0.14, -0.26, -0.38, -0.5]) {
        addDecor(tailPivot, tailSpikeGeo, crocScaleMat, 0, 0.08, tz, -0.28, 0, 0);
      }
    }
    return;
  }

  if (kind === "boss-dinosaur") {
    recolorBodyParts(character, { coatColor: "#991b1b", darkCoatColor: "#570d0d", muzzleColor: "#d97757", irisColor: "#fde047", isBoss: true });
    if (earL) earL.visible = false;
    if (earR) earR.visible = false;
    if (character.bell) character.bell.visible = false;
    character.frontLeftLeg?.scale?.set(0.54, 0.52, 0.62);
    character.frontRightLeg?.scale?.set(0.54, 0.52, 0.62);
    character.backLeftLeg?.scale?.set(1.36, 1.08, 1.36);
    character.backRightLeg?.scale?.set(1.36, 1.08, 1.36);
    const hideMat = getMonsterMat("#881616", 0.72, 0.08);
    const plateMat = getMonsterMat("#3d0b0b", 0.58, 0.22);
    const toothMat = getMonsterMat("#fffef0", 0.3, 0.06);
    addDecor(headPivot, getSharedMonsterGeo("box:0.27:0.16:0.34", () => new THREE.BoxGeometry(0.27, 0.16, 0.34)), hideMat, 0, 0.2, 0.25);
    addDecor(headPivot, getSharedMonsterGeo("box:0.22:0.08:0.3", () => new THREE.BoxGeometry(0.22, 0.08, 0.3)), plateMat, 0, 0.075, 0.23, 0.22, 0, 0);
    const browHornGeo = getSharedMonsterGeo("cone:0.036:0.13:6", () => new THREE.ConeGeometry(0.036, 0.13, 6));
    const toothGeo = getSharedMonsterGeo("cone:0.019:0.062:5", () => new THREE.ConeGeometry(0.019, 0.062, 5));
    for (const sx of [-1, 1]) {
      addDecor(headPivot, browHornGeo, plateMat, sx * 0.115, 0.32, 0.16, 0.35, 0, sx * -0.25);
      for (const tz of [0.18, 0.25, 0.32, 0.38]) {
        addDecor(headPivot, toothGeo, toothMat, sx * 0.1, 0.115, tz, Math.PI, 0, 0);
      }
    }
    addFierceBossFace(headPivot, "#fde047", "#230707");
    addBackArmorSpikes(spinePivot, "#3d0b0b", "#f59e0b");
    if (tailPivot) {
      addDecor(tailPivot, getSharedMonsterGeo("cone:0.135:0.72:8", () => new THREE.ConeGeometry(0.135, 0.72, 8)), hideMat, 0, 0.04, -0.34, -Math.PI / 2 + 0.14, 0, 0);
      const tailPlateGeo = getSharedMonsterGeo("cone:0.032:0.11:5", () => new THREE.ConeGeometry(0.032, 0.11, 5));
      for (const tz of [-0.15, -0.3, -0.45]) {
        addDecor(tailPivot, tailPlateGeo, plateMat, 0, 0.12, tz, -0.25, 0, 0);
      }
    }
    return;
  }

  if (kind === "boss-rhino") {
    recolorBodyParts(character, { coatColor: "#526072", darkCoatColor: "#2f3947", muzzleColor: "#3c4756", irisColor: "#38bdf8", isBoss: true });
    if (character.bell) character.bell.visible = false;
    headPivot.traverse((obj) => {
      if (obj.isMesh && obj.geometry?.type === "TorusGeometry") {
        obj.visible = false;
      }
    });
    const armorMat = getMonsterMat("#334155", 0.42, 0.48);
    const hornMat = getMonsterMat("#f1f5f9", 0.28, 0.42);
    const trimMat = getMonsterMat("#38bdf8", 0.32, 0.65, "#0284c7", 0.25);
    addFierceBossFace(headPivot, "#38bdf8", "#0f172a");
    addBackArmorSpikes(spinePivot, "#1e293b", "#38bdf8");
    addDecor(headPivot, getSharedMonsterGeo("box:0.28:0.14:0.2", () => new THREE.BoxGeometry(0.28, 0.14, 0.2)), armorMat, 0, 0.28, 0.1, -0.2, 0, 0);
    addDecor(headPivot, getSharedMonsterGeo("cone:0.068:0.28:10", () => new THREE.ConeGeometry(0.068, 0.28, 10)), hornMat, 0, 0.23, 0.31, 0.42, 0, 0);
    addDecor(headPivot, getSharedMonsterGeo("cone:0.046:0.15:8", () => new THREE.ConeGeometry(0.046, 0.15, 8)), hornMat, 0, 0.26, 0.21, 0.24, 0, 0);
    const flankGeo = getSharedMonsterGeo("box:0.06:0.22:0.38", () => new THREE.BoxGeometry(0.06, 0.22, 0.38));
    const trimGeo = getSharedMonsterGeo("box:0.02:0.05:0.34", () => new THREE.BoxGeometry(0.02, 0.05, 0.34));
    for (const sx of [-1, 1]) {
      addDecor(spinePivot, flankGeo, armorMat, sx * 0.205, 0.05, 0.02);
      addDecor(spinePivot, trimGeo, trimMat, sx * 0.238, 0.09, 0.02);
    }
    return;
  }

  if (kind === "boss-market-king") {
    recolorHumanBoss(character, {
      skinColor: "#e6b08a",
      hairColor: "#1f1614",
      shirtColor: "#6d1d2b",
      pantsColor: "#1f2430",
      shoeColor: "#14161f",
      beltColor: "#fbbf24",
      faceOpts: { shades: true, shadesRim: "#fbbf24", scar: true },
    });
    const fedoraMat = getMonsterMat("#222633", 0.55, 0.22);
    const goldMat = getMonsterMat("#fbbf24", 0.24, 0.82);
    const steelMat = getMonsterMat("#e2e8f0", 0.22, 0.88);
    const woodMat = getMonsterMat("#78350f", 0.72, 0.05);
    addDecor(headPivot, getSharedMonsterGeo("cyl:0.32:0.34:0.025:22", () => new THREE.CylinderGeometry(0.32, 0.34, 0.025, 22)), fedoraMat, 0, 0.45, 0.01, -0.1, 0, 0.06);
    addDecor(headPivot, getSharedMonsterGeo("cyl:0.18:0.21:0.14:18", () => new THREE.CylinderGeometry(0.18, 0.21, 0.14, 18)), fedoraMat, 0, 0.52, 0, -0.1, 0, 0.06);
    addDecor(headPivot, getSharedMonsterGeo("cyl:0.205:0.212:0.032:18", () => new THREE.CylinderGeometry(0.205, 0.212, 0.032, 18)), goldMat, 0, 0.475, 0, -0.1, 0, 0.06);
    addDecor(character.torsoPivot, getSharedMonsterGeo("torus:0.125:0.022:8:18", () => new THREE.TorusGeometry(0.125, 0.022, 8, 18)), goldMat, 0, 0.275, 0.03, Math.PI / 2 + 0.28, 0, 0);
    addDecor(character.torsoPivot, getSharedMonsterGeo("sph:0.058:10:8", () => new THREE.SphereGeometry(0.058, 10, 8)), goldMat, -0.155, 0.04, 0.07);
    const cleaver = new THREE.Group();
    cleaver.position.set(0, -0.135, 0.028);
    cleaver.rotation.set(Math.PI / 2 - 0.12, 0, 0);
    addDecor(cleaver, getSharedMonsterGeo("cyl:0.018:0.02:0.16:8", () => new THREE.CylinderGeometry(0.018, 0.02, 0.16, 8)), woodMat, 0, 0.05, 0);
    addDecor(cleaver, getSharedMonsterGeo("box:0.022:0.36:0.13", () => new THREE.BoxGeometry(0.022, 0.36, 0.13)), steelMat, 0, 0.29, 0.03);
    addDecor(cleaver, getSharedMonsterGeo("box:0.026:0.36:0.022", () => new THREE.BoxGeometry(0.026, 0.36, 0.022)), goldMat, 0, 0.29, -0.028);
    character.rightArm?.forearm?.add(cleaver);
    return;
  }

  if (kind === "boss-blacksmith") {
    recolorHumanBoss(character, {
      skinColor: "#d99468",
      hairColor: "#231915",
      shirtColor: "#2b2524",
      pantsColor: "#29303b",
      shoeColor: "#1a1d24",
      beltColor: "#f97316",
      faceOpts: { eyeColor: "#fb923c", goatee: true, smudge: true },
    });
    const apronMat = getMonsterMat("#572914", 0.78, 0.08);
    const bandMat = getMonsterMat("#b91c1c", 0.6, 0.1);
    const brassMat = getMonsterMat("#f59e0b", 0.28, 0.78);
    const ironMat = getMonsterMat("#334155", 0.35, 0.72);
    const emberMat = getMonsterMat("#ff6b1a", 0.3, 0.2, "#ff5a00", 0.9);
    addDecor(character.torsoPivot, getSharedMonsterGeo("box:0.24:0.34:0.05", () => new THREE.BoxGeometry(0.24, 0.34, 0.05)), apronMat, 0, 0.09, 0.142);
    const strapGeo = getSharedMonsterGeo("box:0.05:0.26:0.04", () => new THREE.BoxGeometry(0.05, 0.26, 0.04));
    for (const sx of [-1, 1]) {
      addDecor(character.torsoPivot, strapGeo, apronMat, sx * 0.095, 0.22, 0.11, 0, 0, sx * -0.14);
    }
    addDecor(headPivot, getSharedMonsterGeo("torus:0.238:0.028:8:22", () => new THREE.TorusGeometry(0.238, 0.028, 8, 22)), bandMat, 0, 0.37, 0.01, Math.PI / 2 - 0.12, 0, 0);
    const goggleGeo = getSharedMonsterGeo("cyl:0.055:0.055:0.045:14", () => new THREE.CylinderGeometry(0.055, 0.055, 0.045, 14));
    const lensGeo = getSharedMonsterGeo("cyl:0.038:0.038:0.05:12", () => new THREE.CylinderGeometry(0.038, 0.038, 0.05, 12));
    for (const sx of [-1, 1]) {
      addDecor(headPivot, goggleGeo, brassMat, sx * 0.085, 0.38, 0.22, Math.PI / 2, 0, 0);
      addDecor(headPivot, lensGeo, emberMat, sx * 0.085, 0.38, 0.225, Math.PI / 2, 0, 0);
    }
    const hammer = new THREE.Group();
    hammer.position.set(0, -0.135, 0.03);
    hammer.rotation.set(Math.PI / 2 - 0.1, 0, 0);
    addDecor(hammer, getSharedMonsterGeo("cyl:0.024:0.028:0.56:10", () => new THREE.CylinderGeometry(0.024, 0.028, 0.56, 10)), ironMat, 0, 0.2, 0);
    addDecor(hammer, getSharedMonsterGeo("box:0.22:0.18:0.28", () => new THREE.BoxGeometry(0.22, 0.18, 0.28)), ironMat, 0, 0.48, 0);
    addDecor(hammer, getSharedMonsterGeo("box:0.235:0.075:0.18", () => new THREE.BoxGeometry(0.235, 0.075, 0.18)), emberMat, 0, 0.48, 0);
    character.rightArm?.forearm?.add(hammer);
    return;
  }

  if (kind === "boss-dong-ba") {
    recolorHumanBoss(character, {
      skinColor: "#f7d1b4",
      hairColor: "#171117",
      shirtColor: "#9f1239",
      pantsColor: "#261626",
      shoeColor: "#1a1019",
      beltColor: "#fde047",
      hidePigtails: true,
      faceOpts: { shades: true, shadesColor: "#180d1e", shadesRim: "#ec4899", lipstick: "#dc2626" },
    });
    const coatMat = getMonsterMat("#881337", 0.62, 0.16);
    const goldMat = getMonsterMat("#fde047", 0.24, 0.85);
    const bladeMat = getMonsterMat("#f8fafc", 0.2, 0.9);
    const hairBunMat = getMonsterMat("#171117", 0.68, 0.08);
    addDecor(headPivot, getSharedMonsterGeo("sph:0.105:14:12", () => new THREE.SphereGeometry(0.105, 14, 12)), hairBunMat, 0, 0.54, -0.05);
    addDecor(headPivot, getSharedMonsterGeo("cyl:0.01:0.01:0.34:8", () => new THREE.CylinderGeometry(0.01, 0.01, 0.34, 8)), goldMat, 0.01, 0.54, -0.05, 0, 0, Math.PI / 2 + 0.18);
    addDecor(headPivot, getSharedMonsterGeo("sph:0.028:8:6", () => new THREE.SphereGeometry(0.028, 8, 6)), getMonsterGlowMat("#f43f5e", 1), 0.17, 0.57, -0.05);
    addDecor(character.torsoPivot, getSharedMonsterGeo("cyl:0.14:0.14:0.07:16:open", () => new THREE.CylinderGeometry(0.14, 0.14, 0.07, 16, 1, true)), coatMat, 0, 0.31, 0);
    addDecor(character.bodyPivot, getSharedMonsterGeo("cyl:0.18:0.26:0.22:16", () => new THREE.CylinderGeometry(0.18, 0.26, 0.22, 16)), coatMat, 0, -0.02, 0);
    const hiltGeo = getSharedMonsterGeo("cyl:0.016:0.016:0.14:8", () => new THREE.CylinderGeometry(0.016, 0.016, 0.14, 8));
    const arcGeo = getSharedMonsterGeo("torus:0.16:0.024:8:16:0.85pi", () => new THREE.TorusGeometry(0.16, 0.024, 8, 16, Math.PI * 0.85));
    for (const arm of [character.rightArm, character.leftArm]) {
      const blade = new THREE.Group();
      blade.position.set(0, -0.135, 0.028);
      blade.rotation.set(Math.PI / 2 - 0.15, 0, 0);
      addDecor(blade, hiltGeo, goldMat, 0, 0.04, 0);
      addDecor(blade, arcGeo, bladeMat, 0, 0.24, 0.03, 0, Math.PI / 2, -0.35);
      arm?.forearm?.add(blade);
    }
    return;
  }

  if (kind === "boss-ngu-binh") {
    recolorHumanBoss(character, {
      skinColor: "#e2ae86",
      hairColor: "#1b1a1c",
      shirtColor: "#0f4c3a",
      pantsColor: "#152320",
      shoeColor: "#121a18",
      beltColor: "#fbbf24",
      hideHairSpikes: true,
      faceOpts: { eyeColor: "#34d399", scar: true },
    });
    const hatMat = getMonsterMat("#92642a", 0.72, 0.12);
    const hatBandMat = getMonsterMat("#fbbf24", 0.3, 0.78);
    const coatMat = getMonsterMat("#0b3b2d", 0.65, 0.15);
    const woodMat = getMonsterMat("#7c2d12", 0.68, 0.08);
    const jadeGlowMat = getMonsterMat("#10b981", 0.3, 0.3, "#10b981", 0.75);
    addDecor(headPivot, getSharedMonsterGeo("cone:0.36:0.19:24", () => new THREE.ConeGeometry(0.36, 0.19, 24)), hatMat, 0, 0.47, 0.03, 0.16, 0, 0);
    addDecor(headPivot, getSharedMonsterGeo("torus:0.24:0.016:8:22", () => new THREE.TorusGeometry(0.24, 0.016, 8, 22)), hatBandMat, 0, 0.43, 0.03, Math.PI / 2 + 0.16, 0, 0);
    const mantleGeo = getSharedMonsterGeo("sph:0.082:10:8", () => new THREE.SphereGeometry(0.082, 10, 8));
    for (const sx of [-1, 1]) {
      addDecor(character.torsoPivot, mantleGeo, coatMat, sx * 0.185, 0.28, 0, 0, 0, sx * 0.28, 1.15, 0.68, 1.0);
    }
    addDecor(character.bodyPivot, getSharedMonsterGeo("cyl:0.175:0.25:0.21:16", () => new THREE.CylinderGeometry(0.175, 0.25, 0.21, 16)), coatMat, 0, -0.02, 0);
    const staff = new THREE.Group();
    staff.position.set(0, -0.135, 0.03);
    staff.rotation.set(Math.PI / 2 - 0.18, 0, 0);
    addDecor(staff, getSharedMonsterGeo("cyl:0.022:0.024:1.12:10", () => new THREE.CylinderGeometry(0.022, 0.024, 1.12, 10)), woodMat, 0, 0.28, 0);
    addDecor(staff, getSharedMonsterGeo("cyl:0.032:0.026:0.12:10", () => new THREE.CylinderGeometry(0.032, 0.026, 0.12, 10)), hatBandMat, 0, 0.78, 0);
    addDecor(staff, getSharedMonsterGeo("cone:0.036:0.14:8", () => new THREE.ConeGeometry(0.036, 0.14, 8)), jadeGlowMat, 0, 0.9, 0);
    addDecor(staff, getSharedMonsterGeo("cyl:0.028:0.028:0.08:10", () => new THREE.CylinderGeometry(0.028, 0.028, 0.08, 10)), hatBandMat, 0, -0.25, 0);
    character.rightArm?.forearm?.add(staff);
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

  const rKey = radius.toFixed(2);
  // Outer rotating dashed rune ring on ground
  const outerGeo = getSharedMonsterGeo(`aura-outer:${rKey}`, () => {
    const g = new THREE.RingGeometry(radius * 1.15, radius * 1.34, 28);
    g.rotateX(-Math.PI / 2);
    return g;
  });
  const outerMat = makeBasic(auraColor, 0.72);
  const outerRing = new THREE.Mesh(outerGeo, outerMat);
  outerRing.position.y = 0.055;
  root.add(outerRing);

  // Orbiting rune spokes around the outer ring
  const spokeGroup = new THREE.Group();
  spokeGroup.position.y = 0.065;
  const spokeGeo = getSharedMonsterGeo("aura-spoke:0.22:0.03:0.56", () => new THREE.BoxGeometry(0.22, 0.03, 0.56));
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
  const haloGeo = getSharedMonsterGeo(`aura-halo:${rKey}`, () => {
    const g = new THREE.TorusGeometry(radius * 0.96, 0.055, 6, 24);
    g.rotateX(Math.PI / 2);
    return g;
  });
  const haloMat = makeBasic(auraColor, 0.75);
  const haloRing = new THREE.Mesh(haloGeo, haloMat);
  haloRing.position.y = Math.max(0.8, spec.hitHeight * 0.58);
  root.add(haloRing);

  // 4 Orbiting Power Motes
  const orbGroup = new THREE.Group();
  orbGroup.position.y = haloRing.position.y;
  const orbGeo = getSharedMonsterGeo("aura-orb:0.11:8:6", () => new THREE.SphereGeometry(0.11, 8, 6));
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
  for (const g of aura.geometries || []) {
    if (!g?.userData?.shared) g?.dispose?.();
  }
  for (const m of aura.materials || []) {
    if (!m?.userData?.shared) m?.dispose?.();
  }
}

export function createMonsterVisualRig(spec) {
  const rig = buildChibiActor(spec.avatarId, {
    includeBike: false,
    includeFishingRod: false,
  });
  decorateKindRig(rig.character, spec.kind);
  rig.actor.scale.setScalar(spec.scale);
  rig.actor.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = false;
      obj.receiveShadow = false;
    }
  });
  return rig;
}
