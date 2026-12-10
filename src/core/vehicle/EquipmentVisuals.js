import * as THREE from "three";
import { GEAR_SLOTS, getItemDefinition } from "../progression/itemsCatalog.js";
import { markSharedResource } from "../shared/resources/sceneResources.js";

const matCache = new Map();
const geoCache = new Map();

function getGearMat(
  color,
  roughness = 0.55,
  metalness = 0.15,
  emissive = null,
  emissiveIntensity = 0,
  doubleSided = false,
) {
  const key = `${color}|${roughness}|${metalness}|${emissive || ""}|${emissiveIntensity}|${doubleSided ? 1 : 0}`;
  if (!matCache.has(key)) {
    const opts = {
      color,
      roughness,
      metalness,
      ...(doubleSided ? { side: THREE.DoubleSide } : {}),
    };
    if (emissive && emissiveIntensity > 0) {
      opts.emissive = emissive;
      opts.emissiveIntensity = emissiveIntensity;
    }
    matCache.set(key, markSharedResource(new THREE.MeshStandardMaterial(opts)));
  }
  return matCache.get(key);
}

function getGearGlowMat(color, opacity = 0.85) {
  const key = `glow|${color}|${opacity}`;
  if (!matCache.has(key)) {
    matCache.set(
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
  return matCache.get(key);
}

function getSharedGeo(key, factory) {
  if (!geoCache.has(key)) {
    geoCache.set(key, markSharedResource(factory()));
  }
  return geoCache.get(key);
}

function addPart(
  parent,
  geometry,
  material,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = 1,
  sz = 1,
  castShadow = true,
) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.scale.set(sx, sy, sz);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = castShadow;
  parent.add(mesh);
  return mesh;
}

function resolveSkinSpec(slot, itemOrId) {
  if (!itemOrId) return null;
  const def = typeof itemOrId === "string" ? getItemDefinition(itemOrId) : itemOrId;
  if (!def || def.category !== "equipment" || def.slot !== slot) return null;
  return {
    id: def.id,
    slot: def.slot,
    rarity: def.rarity || "common",
    skin: def.skin || {
      style: def.id,
      primary: "#d4a359",
      secondary: "#475569",
      accent: "#f8fafc",
    },
  };
}

function buildHeadSkinGroup(spec, char) {
  const group = new THREE.Group();
  group.name = `gear-head-${spec.id}`;
  const { primary, secondary, accent, glow } = spec.skin;
  const style = spec.skin.baseStyle || spec.skin.style;
  const tier = Math.max(1, Number(spec.skin.tier) || 1);
  const isAnimal = char?.kind === "animal";
  const isBuffalo = char?.id === "buffalo";
  const isCow = char?.id === "cow";

  const anchor = new THREE.Group();
  if (isAnimal) {
    anchor.position.set(0, isBuffalo ? 0.365 : isCow ? 0.355 : 0.35, 0.015);
    anchor.scale.setScalar(isBuffalo ? 0.88 : 0.92);
  } else {
    anchor.position.set(0, 0.44, 0.005);
    anchor.scale.setScalar(1);
  }
  group.add(anchor);

  const matMain = getGearMat(primary, 0.5, 0.25);
  const matSec = getGearMat(secondary, 0.45, 0.35);
  const matAcc = getGearMat(accent, 0.32, 0.55, glow || null, glow ? 0.28 : 0);

  if (style === "non-la") {
    const strawMat = getGearMat(primary, 0.88, 0.02, null, 0, true);
    const ringMat = getGearMat(secondary, 0.78, 0.05);
    const strapMat = getGearMat(accent, 0.72, 0.04);
    addPart(anchor, getSharedGeo("cone:0.43:0.22:28:1:open", () => new THREE.ConeGeometry(0.43, 0.22, 28, 1, true)), strawMat, 0, 0.13, 0);
    for (const [r, y] of [
      [0.12, 0.175],
      [0.24, 0.115],
      [0.36, 0.055],
      [0.425, 0.022],
    ]) {
      addPart(anchor, getSharedGeo(`torus:${r}:0.006:6:28`, () => new THREE.TorusGeometry(r, 0.006, 6, 28)), ringMat, 0, y, 0, Math.PI / 2, 0, 0);
    }
    addPart(anchor, getSharedGeo("sphere:0.028:10:8", () => new THREE.SphereGeometry(0.028, 10, 8)), strapMat, 0, 0.245, 0);
    if (!isAnimal) {
      for (const sx of [-1, 1]) {
        addPart(anchor, getSharedGeo("cyl:0.009:0.009:0.28:6", () => new THREE.CylinderGeometry(0.009, 0.009, 0.28, 6)), strapMat, sx * 0.18, -0.14, 0.04, 0, 0, sx * 0.32);
      }
    }
    return group;
  }

  if (style === "scholar-cap") {
    const clothMat = getGearMat(primary, 0.72, 0.08);
    const bandMat = getGearMat(secondary, 0.55, 0.2);
    addPart(anchor, getSharedGeo("dome:0.245", () => new THREE.SphereGeometry(0.245, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.54)), clothMat, 0, -0.02, -0.01, 0, 0, 0, 1.02, 0.62, 1.04);
    for (let i = 0; i < 3; i++) {
      addPart(anchor, getSharedGeo(`torus:scholar:${i}`, () => new THREE.TorusGeometry(0.246 - i * 0.009, 0.017, 8, 28)), bandMat, 0, -0.005 + i * 0.022, -0.01, Math.PI / 2, 0, 0);
    }
    addPart(anchor, getSharedGeo("box:0.065:0.075:0.032", () => new THREE.BoxGeometry(0.065, 0.075, 0.032)), matAcc, 0, 0.04, 0.238);
    addPart(anchor, getSharedGeo("oct:0.026", () => new THREE.OctahedronGeometry(0.026)), getGearMat("#5ef2d6", 0.22, 0.2, "#5ef2d6", 0.35), 0, 0.04, 0.256);
    return group;
  }

  if (style === "bull-helm") {
    const bronzeMat = getGearMat(primary, 0.38, 0.65);
    const brassMat = getGearMat(secondary, 0.28, 0.78);
    const hornMat = getGearMat(accent, 0.34, 0.18);
    addPart(anchor, getSharedGeo("dome:0.252", () => new THREE.SphereGeometry(0.252, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.55)), bronzeMat, 0, -0.01, -0.01, 0, 0, 0, 1.04, 0.72, 1.05);
    addPart(anchor, getSharedGeo("torus:0.256:0.024:8:26", () => new THREE.TorusGeometry(0.256, 0.024, 8, 26)), brassMat, 0, -0.01, -0.01, Math.PI / 2, 0, 0);
    addPart(anchor, getSharedGeo("box:0.045:0.08:0.28", () => new THREE.BoxGeometry(0.045, 0.08, 0.28)), brassMat, 0, 0.14, 0.02);
    for (const sx of [-1, 1]) {
      addPart(anchor, getSharedGeo("torus:0.044:0.015:6:12", () => new THREE.TorusGeometry(0.044, 0.015, 6, 12)), brassMat, sx * 0.24, 0.03, 0.02, 0, Math.PI / 2, 0);
      addPart(anchor, getSharedGeo("cone:0.048:0.24:10", () => new THREE.ConeGeometry(0.048, 0.24, 10)), hornMat, sx * 0.32, 0.12, 0.06, 0.45, 0, -sx * 0.92);
    }
    return group;
  }

  if (style === "bronze-helm") {
    const metalMat = getGearMat(primary, 0.35, 0.72);
    const darkMat = getGearMat(secondary, 0.48, 0.55);
    addPart(anchor, getSharedGeo("dome:0.255", () => new THREE.SphereGeometry(0.255, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.55)), metalMat, 0, -0.01, -0.01, 0, 0, 0, 1.04, 0.78, 1.05);
    addPart(anchor, getSharedGeo("cyl:0.32:0.35:0.032:24", () => new THREE.CylinderGeometry(0.32, 0.35, 0.032, 24)), darkMat, 0, -0.025, -0.005);
    addPart(anchor, getSharedGeo("box:0.036:0.095:0.31", () => new THREE.BoxGeometry(0.036, 0.095, 0.31)), matAcc, 0, 0.16, -0.01);
    addPart(anchor, getSharedGeo("sphere:0.035:10:8", () => new THREE.SphereGeometry(0.035, 10, 8)), matAcc, 0, 0.04, 0.26);
    if (!isAnimal) {
      for (const sx of [-1, 1]) {
        addPart(anchor, getSharedGeo("box:0.032:0.14:0.08", () => new THREE.BoxGeometry(0.032, 0.14, 0.08)), darkMat, sx * 0.245, -0.1, 0.02, 0, 0, sx * 0.08);
      }
    }
    return group;
  }

  if (style === "tiger-hood") {
    const furMat = getGearMat(primary, 0.74, 0.06);
    const stripeMat = getGearMat(secondary, 0.82, 0.05);
    addPart(anchor, getSharedGeo("dome:0.26", () => new THREE.SphereGeometry(0.26, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.56)), furMat, 0, -0.02, -0.01, 0, 0, 0, 1.05, 0.76, 1.06);
    addPart(anchor, getSharedGeo("box:0.11:0.024:0.03", () => new THREE.BoxGeometry(0.11, 0.024, 0.03)), stripeMat, 0, 0.09, 0.245);
    addPart(anchor, getSharedGeo("box:0.024:0.09:0.03", () => new THREE.BoxGeometry(0.024, 0.09, 0.03)), stripeMat, 0, 0.09, 0.246);
    for (const sx of [-1, 1]) {
      addPart(anchor, getSharedGeo("cone:0.065:0.14:6", () => new THREE.ConeGeometry(0.065, 0.14, 6)), furMat, sx * 0.165, 0.16, 0.01, 0.12, 0, -sx * 0.35);
      addPart(anchor, getSharedGeo("cone:0.035:0.08:6", () => new THREE.ConeGeometry(0.035, 0.08, 6)), matAcc, sx * 0.165, 0.155, 0.025, 0.12, 0, -sx * 0.35);
      addPart(anchor, getSharedGeo("box:0.09:0.024:0.14", () => new THREE.BoxGeometry(0.09, 0.024, 0.14)), stripeMat, sx * 0.16, 0.11, -0.06, 0, 0, -sx * 0.45);
    }
    return group;
  }

  if (style === "lion-crown") {
    const goldMat = getGearMat(primary, 0.24, 0.85, glow || "#ffe066", 0.22);
    const maneMat = getGearMat(secondary, 0.78, 0.08);
    const gemMat = getGearMat(accent, 0.18, 0.2, accent, 0.45);
    addPart(anchor, getSharedGeo("cyl:0.245:0.255:0.085:22", () => new THREE.CylinderGeometry(0.245, 0.255, 0.085, 22)), goldMat, 0, 0.02, 0);
    addPart(anchor, getSharedGeo("torus:0.258:0.022:8:26", () => new THREE.TorusGeometry(0.258, 0.022, 8, 26)), maneMat, 0, -0.015, 0, Math.PI / 2, 0, 0);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      addPart(anchor, getSharedGeo("cone:0.038:0.13:6", () => new THREE.ConeGeometry(0.038, 0.13, 6)), goldMat, Math.sin(a) * 0.23, 0.11, Math.cos(a) * 0.23, Math.cos(a) * 0.18, 0, -Math.sin(a) * 0.18);
    }
    addPart(anchor, getSharedGeo("oct:0.042", () => new THREE.OctahedronGeometry(0.042)), gemMat, 0, 0.04, 0.265);
    return group;
  }

  if (style === "boy-captain-helm") {
    const navyMat = getGearMat(primary, 0.34, 0.58);
    const goldMat = getGearMat(secondary, 0.24, 0.82);
    const plumeMat = getGearMat(accent, 0.55, 0.12);
    addPart(anchor, getSharedGeo("dome:0.254", () => new THREE.SphereGeometry(0.254, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.54)), navyMat, 0, -0.015, -0.005, 0, 0, 0, 1.04, 0.72, 1.06);
    addPart(anchor, getSharedGeo("torus:0.258:0.022:8:26", () => new THREE.TorusGeometry(0.258, 0.022, 8, 26)), goldMat, 0, -0.015, -0.005, Math.PI / 2, 0, 0);
    addPart(anchor, getSharedGeo("cyl:0.27:0.31:0.028:18:visor", () => new THREE.CylinderGeometry(0.27, 0.31, 0.028, 18, 1, false, -Math.PI * 0.38, Math.PI * 0.76)), navyMat, 0, -0.025, 0.055);
    addPart(anchor, getSharedGeo("box:0.04:0.095:0.30", () => new THREE.BoxGeometry(0.04, 0.095, 0.30)), plumeMat, 0, 0.16, -0.01);
    addPart(anchor, getSharedGeo("oct:0.036", () => new THREE.OctahedronGeometry(0.036)), matAcc, 0, 0.05, 0.265);
    return group;
  }

  if (style === "phoenix-hairpin") {
    const roseMat = getGearMat(primary, 0.32, 0.38, glow || "#f472b6", 0.28);
    const goldMat = getGearMat(secondary, 0.22, 0.84);
    addPart(anchor, getSharedGeo("torus:0.242:0.018:8:24", () => new THREE.TorusGeometry(0.242, 0.018, 8, 24)), goldMat, 0, 0.01, -0.01, Math.PI * 0.45, 0, 0);
    addPart(anchor, getSharedGeo("oct:0.044", () => new THREE.OctahedronGeometry(0.044)), roseMat, 0, 0.11, 0.19);
    for (const sx of [-1, 1]) {
      addPart(anchor, getSharedGeo("box:0.15:0.028:0.036", () => new THREE.BoxGeometry(0.15, 0.028, 0.036)), goldMat, sx * 0.16, 0.11, 0.06, 0.15, -sx * 0.32, sx * 0.45);
      addPart(anchor, getSharedGeo("cone:0.028:0.15:6", () => new THREE.ConeGeometry(0.028, 0.15, 6)), roseMat, sx * 0.23, 0.17, 0.02, 0.15, 0, -sx * 0.72);
    }
    addPart(anchor, getSharedGeo("cone:0.034:0.16:6", () => new THREE.ConeGeometry(0.034, 0.16, 6)), goldMat, 0, 0.19, 0.12, 0.28, 0, 0);
    return group;
  }

  if (style === "lotus-coronet") {
    const pearlMat = getGearMat(primary, 0.28, 0.25);
    const jadeMat = getGearMat(secondary, 0.24, 0.4, glow || "#5eead4", 0.32);
    const goldMat = getGearMat(accent, 0.24, 0.8);
    addPart(anchor, getSharedGeo("torus:0.252:0.038:10:28", () => new THREE.TorusGeometry(0.252, 0.038, 10, 28)), pearlMat, 0, 0.01, -0.005, Math.PI * 0.48, 0, 0);
    addPart(anchor, getSharedGeo("torus:0.258:0.014:8:28", () => new THREE.TorusGeometry(0.258, 0.014, 8, 28)), goldMat, 0, 0.025, 0.005, Math.PI * 0.48, 0, 0);
    for (let i = -2; i <= 2; i++) {
      const a = i * 0.28;
      addPart(anchor, getSharedGeo("sphere:0.044:10:8", () => new THREE.SphereGeometry(0.044, 10, 8)), jadeMat, Math.sin(a) * 0.23, 0.09 + (2 - Math.abs(i)) * 0.018, Math.cos(a) * 0.22, 0.2, 0, -a, 0.8, 1.35, 0.45);
    }
    addPart(anchor, getSharedGeo("oct:0.036", () => new THREE.OctahedronGeometry(0.036)), goldMat, 0, 0.11, 0.24);
    return group;
  }

  if (style === "laureate-hat") {
    const lacquerMat = getGearMat(primary, 0.38, 0.35);
    const goldMat = getGearMat(secondary, 0.22, 0.82);
    addPart(anchor, getSharedGeo("dome:0.248", () => new THREE.SphereGeometry(0.248, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.56)), lacquerMat, 0, -0.01, -0.01, 0, 0, 0, 1.0, 0.78, 1.04);
    addPart(anchor, getSharedGeo("box:0.22:0.11:0.14", () => new THREE.BoxGeometry(0.22, 0.11, 0.14)), lacquerMat, 0, 0.14, -0.06);
    addPart(anchor, getSharedGeo("torus:0.252:0.018:8:24", () => new THREE.TorusGeometry(0.252, 0.018, 8, 24)), goldMat, 0, -0.005, -0.01, Math.PI / 2, 0, 0);
    for (const sx of [-1, 1]) {
      addPart(anchor, getSharedGeo("box:0.23:0.014:0.075", () => new THREE.BoxGeometry(0.23, 0.014, 0.075)), goldMat, sx * 0.32, 0.06, -0.02, 0.12, -sx * 0.12, sx * 0.08);
    }
    addPart(anchor, getSharedGeo("oct:0.034", () => new THREE.OctahedronGeometry(0.034)), matAcc, 0, 0.08, 0.245);
    return group;
  }

  if (style === "lynx-shadow-mask") {
    const furMat = getGearMat(primary, 0.55, 0.2);
    const darkMat = getGearMat(secondary, 0.42, 0.48);
    addPart(anchor, getSharedGeo("dome:0.255", () => new THREE.SphereGeometry(0.255, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.5)), darkMat, 0, 0.0, -0.01, 0, 0, 0, 1.03, 0.7, 1.05);
    addPart(anchor, getSharedGeo("box:0.32:0.085:0.08", () => new THREE.BoxGeometry(0.32, 0.085, 0.08)), furMat, 0, 0.01, 0.215);
    for (const sx of [-1, 1]) {
      addPart(anchor, getSharedGeo("cone:0.055:0.15:6", () => new THREE.ConeGeometry(0.055, 0.15, 6)), furMat, sx * 0.17, 0.16, 0.02, 0.14, 0, -sx * 0.32);
      addPart(anchor, getSharedGeo("box:0.075:0.022:0.025", () => new THREE.BoxGeometry(0.075, 0.022, 0.025)), matAcc, sx * 0.09, 0.02, 0.255, 0, 0, -sx * 0.18);
    }
    return group;
  }

  if (style === "molten-bull-helm") {
    const copperMat = getGearMat(primary, 0.28, 0.72, glow || "#f59e0b", tier >= 4 ? 0.25 : 0.14);
    const darkBrass = getGearMat(secondary, 0.34, 0.62);
    const flameMat = getGearMat(accent, 0.22, 0.3, glow || "#fde047", 0.45);
    addPart(anchor, getSharedGeo("dome:0.258", () => new THREE.SphereGeometry(0.258, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.56)), copperMat, 0, -0.015, -0.01, 0, 0, 0, 1.06, 0.76, 1.07);
    addPart(anchor, getSharedGeo("torus:0.262:0.022:8:26", () => new THREE.TorusGeometry(0.262, 0.022, 8, 26)), darkBrass, 0, -0.01, -0.01, Math.PI / 2, 0, 0);
    addPart(anchor, getSharedGeo("oct:0.044", () => new THREE.OctahedronGeometry(0.044)), flameMat, 0, 0.07, 0.262);
    addPart(anchor, getSharedGeo("box:0.055:0.11:0.30", () => new THREE.BoxGeometry(0.055, 0.11, 0.30)), flameMat, 0, 0.155, -0.01);
    for (const sx of [-1, 1]) {
      addPart(anchor, getSharedGeo("torus:0.135:0.024:8:14:arc", () => new THREE.TorusGeometry(0.135, 0.024, 8, 14, Math.PI * 0.75)), flameMat, sx * 0.25, 0.05, 0.04, 0.35, sx * 0.25, -sx * 0.55);
      addPart(anchor, getSharedGeo("cone:0.036:0.13:6", () => new THREE.ConeGeometry(0.036, 0.13, 6)), darkBrass, sx * 0.28, 0.16, 0.05, 0.25, 0, -sx * 0.72);
    }
    return group;
  }

  // elephant-helm (or fallback regal crest helm)
  const crimsonMat = getGearMat(primary, 0.36, 0.48);
  const goldMat = getGearMat(secondary, 0.24, 0.82);
  const tuskMat = getGearMat(accent, 0.28, 0.15);
  const gemMat = getGearMat(glow || "#38d9ff", 0.2, 0.2, glow || "#38d9ff", 0.55);
  addPart(anchor, getSharedGeo("dome:0.258", () => new THREE.SphereGeometry(0.258, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.56)), crimsonMat, 0, -0.015, -0.01, 0, 0, 0, 1.05, 0.76, 1.06);
  addPart(anchor, getSharedGeo("torus:0.262:0.022:8:26", () => new THREE.TorusGeometry(0.262, 0.022, 8, 26)), goldMat, 0, -0.01, -0.01, Math.PI / 2, 0, 0);
  addPart(anchor, getSharedGeo("box:0.13:0.12:0.045", () => new THREE.BoxGeometry(0.13, 0.12, 0.045)), crimsonMat, 0, 0.06, 0.245, -0.15, 0, 0);
  addPart(anchor, getSharedGeo("cone:0.04:0.15:6", () => new THREE.ConeGeometry(0.04, 0.15, 6)), goldMat, 0, 0.18, 0.21, 0.22, 0, 0);
  addPart(anchor, getSharedGeo("oct:0.036", () => new THREE.OctahedronGeometry(0.036)), gemMat, 0, 0.06, 0.275);
  for (const sx of [-1, 1]) {
    addPart(anchor, getSharedGeo("torus:0.13:0.022:8:14:arc", () => new THREE.TorusGeometry(0.13, 0.022, 8, 14, Math.PI * 0.65)), tuskMat, sx * 0.23, 0.02, 0.14, Math.PI * 0.35, sx * 0.35, sx * 0.25);
  }
  if (tier >= 6) {
    addPart(anchor, getSharedGeo("torus:0.29:0.012:6:28", () => new THREE.TorusGeometry(0.29, 0.012, 6, 28)), getGearGlowMat(glow || accent, 0.55), 0, 0.18, -0.04, Math.PI * 0.42, 0, 0, 1, 1, 1, false);
  }
  return group;
}

function buildArmorSkinGroup(spec, char) {
  const isHuman = char?.kind === "human";
  const { primary, secondary, accent, glow } = spec.skin;
  const style = spec.skin.baseStyle || spec.skin.style;
  const tier = Math.max(1, Number(spec.skin.tier) || 1);
  const isHeavyArmorMat = [
    "guardian-armor",
    "imperial-dragon",
    "molten-bull-armor",
    "bastion-buffalo-plate",
  ].includes(style);
  const matMain = getGearMat(primary, isHeavyArmorMat ? 0.36 : 0.62, isHeavyArmorMat ? 0.58 : 0.16, glow && tier >= 5 ? glow : null, tier >= 5 ? 0.14 : 0);
  const matSec = getGearMat(secondary, 0.42, 0.45);
  const matAcc = getGearMat(accent, 0.28, 0.65, glow || null, glow ? 0.28 : 0);
  const capeMat = getGearMat(primary, 0.72, 0.08, null, 0, true);

  const torsoGroup = new THREE.Group();
  torsoGroup.name = `gear-armor-${spec.id}`;
  let leftPauldron = null;
  let rightPauldron = null;

  const hasCape = [
    "indigo-robe",
    "tiger-cloak",
    "guardian-armor",
    "imperial-dragon",
    "crimson-silk",
    "starlight-silk",
    "celestial-aodai",
    "celestial-scholar-robe",
    "wind-scout-coat",
    "molten-bull-armor",
    "bastion-buffalo-plate",
  ].includes(style);
  const hasPauldrons = [
    "buffalo-plate",
    "tiger-cloak",
    "guardian-armor",
    "imperial-dragon",
    "wind-scout-coat",
    "molten-bull-armor",
    "bastion-buffalo-plate",
  ].includes(style);

  if (isHuman) {
    // Chest armor / tunic wrap around torsoPivot
    addPart(torsoGroup, getSharedGeo("cyl:0.164:0.184:0.285:18", () => new THREE.CylinderGeometry(0.164, 0.184, 0.285, 18)), matMain, 0, 0.165, 0, 0, 0, 0, 1.09, 1, 0.88);
    addPart(torsoGroup, getSharedGeo("torus:0.128:0.024:8:20", () => new THREE.TorusGeometry(0.128, 0.024, 8, 20)), matSec, 0, 0.305, 0.008, Math.PI / 2 + 0.1, 0, 0);
    addPart(torsoGroup, getSharedGeo("cyl:0.186:0.19:0.058:18", () => new THREE.CylinderGeometry(0.186, 0.19, 0.058, 18)), matSec, 0, 0.045, 0, 0, 0, 0, 1.09, 1, 0.9);
    addPart(torsoGroup, getSharedGeo("box:0.075:0.075:0.032", () => new THREE.BoxGeometry(0.075, 0.075, 0.032)), matAcc, 0, 0.21, 0.158);
    addPart(torsoGroup, getSharedGeo("box:0.068:0.048:0.03", () => new THREE.BoxGeometry(0.068, 0.048, 0.03)), matAcc, 0, 0.045, 0.168);

    if (
      style === "buffalo-plate" ||
      style === "guardian-armor" ||
      style === "imperial-dragon" ||
      style === "molten-bull-armor" ||
      style === "bastion-buffalo-plate"
    ) {
      for (const sx of [-0.075, 0.075]) {
        addPart(torsoGroup, getSharedGeo("sphere:0.022:8:6", () => new THREE.SphereGeometry(0.022, 8, 6)), matAcc, sx, 0.255, 0.145);
        addPart(torsoGroup, getSharedGeo("sphere:0.022:8:6", () => new THREE.SphereGeometry(0.022, 8, 6)), matAcc, sx, 0.145, 0.152);
      }
    } else if (style === "tiger-cloak") {
      for (const py of [0.23, 0.15, 0.08]) {
        addPart(torsoGroup, getSharedGeo("box:0.21:0.022:0.03", () => new THREE.BoxGeometry(0.21, 0.022, 0.03)), matSec, 0, py, 0.145, 0, 0, 0.12);
      }
    } else if (style === "wind-scout-coat") {
      // Crossed wind-scout baldric & speed collar wings
      addPart(torsoGroup, getSharedGeo("box:0.24:0.032:0.036", () => new THREE.BoxGeometry(0.24, 0.032, 0.036)), matAcc, 0, 0.175, 0.148, 0, 0, 0.42);
      for (const sx of [-1, 1]) {
        addPart(torsoGroup, getSharedGeo("box:0.024:0.15:0.13", () => new THREE.BoxGeometry(0.024, 0.15, 0.13)), matAcc, sx * 0.14, 0.28, -0.14, -0.32, sx * 0.25, -sx * 0.25);
      }
    } else if (style === "starlight-silk" || style === "celestial-aodai" || style === "celestial-scholar-robe") {
      addPart(torsoGroup, getSharedGeo("box:0.095:0.24:0.024", () => new THREE.BoxGeometry(0.095, 0.24, 0.024)), matSec, 0, -0.06, 0.142, -0.08, 0, 0);
      addPart(torsoGroup, getSharedGeo("oct:0.034", () => new THREE.OctahedronGeometry(0.034)), matAcc, 0, 0.21, 0.175);
    }

    if (hasCape) {
      const capeMesh = addPart(
        torsoGroup,
        getSharedGeo("box:0.32:0.42:0.026", () => new THREE.BoxGeometry(0.32, 0.42, 0.026)),
        capeMat,
        0,
        0.09,
        -0.175,
        0.16,
        0,
        0,
      );
      capeMesh.name = "gear-armor-cape";
      addPart(torsoGroup, getSharedGeo("box:0.33:0.04:0.03", () => new THREE.BoxGeometry(0.33, 0.04, 0.03)), matAcc, 0, -0.105, -0.208, 0.16, 0, 0);
    }

    if (hasPauldrons) {
      const makePauldron = (sx) => {
        const g = new THREE.Group();
        g.name = `gear-pauldron-${sx < 0 ? "L" : "R"}`;
        addPart(g, getSharedGeo("sphere:0.088:12:10", () => new THREE.SphereGeometry(0.088, 12, 10)), matMain, sx * 0.015, 0.01, 0, 0, 0, -sx * 0.28, 1.05, 0.72, 1.08);
        addPart(g, getSharedGeo("torus:0.074:0.015:6:14", () => new THREE.TorusGeometry(0.074, 0.015, 6, 14)), matAcc, sx * 0.018, -0.02, 0, Math.PI / 2, 0, -sx * 0.28);
        if (style === "tiger-cloak" || style === "imperial-dragon" || style === "molten-bull-armor" || style === "bastion-buffalo-plate") {
          addPart(g, getSharedGeo("cone:0.026:0.085:6", () => new THREE.ConeGeometry(0.026, 0.085, 6)), matAcc, sx * 0.055, 0.055, 0, 0, 0, -sx * 0.65);
        }
        return g;
      };
      leftPauldron = makePauldron(-1);
      rightPauldron = makePauldron(1);
    }
  } else {
    // Animal rig spinePivot armor saddle / war harness
    addPart(torsoGroup, getSharedGeo("cyl:0.195:0.195:0.30:18", () => new THREE.CylinderGeometry(0.195, 0.195, 0.30, 18)), matMain, 0, 0.05, 0.01, Math.PI / 2, 0, 0, 1.02, 1.0, 0.86);
    addPart(torsoGroup, getSharedGeo("box:0.35:0.065:0.28", () => new THREE.BoxGeometry(0.35, 0.065, 0.28)), matSec, 0, 0.175, -0.01);
    addPart(torsoGroup, getSharedGeo("torus:0.165:0.028:8:20", () => new THREE.TorusGeometry(0.165, 0.028, 8, 20)), matAcc, 0, 0.11, 0.18, 0.56, 0, 0);
    addPart(torsoGroup, getSharedGeo("oct:0.042", () => new THREE.OctahedronGeometry(0.042)), matAcc, 0, 0.08, 0.245);
    if (style === "wind-scout-coat") {
      for (const sx of [-1, 1]) {
        addPart(torsoGroup, getSharedGeo("box:0.022:0.14:0.12", () => new THREE.BoxGeometry(0.022, 0.14, 0.12)), matAcc, sx * 0.18, 0.22, -0.04, -0.2, sx * 0.25, -sx * 0.4);
      }
    }
    if (hasCape) {
      addPart(torsoGroup, getSharedGeo("box:0.28:0.032:0.28", () => new THREE.BoxGeometry(0.28, 0.032, 0.28)), capeMat, 0, 0.195, -0.14, -0.24, 0, 0);
    }
  }

  return { torsoGroup, leftPauldron, rightPauldron, hideBackpack: hasCape || hasPauldrons };
}

function buildSingleWeaponMesh(spec, char, isOffhand = false) {
  const { primary, secondary, accent, glow } = spec.skin;
  const style = spec.skin.baseStyle || spec.skin.style;
  const tier = Math.max(1, Number(spec.skin.tier) || 1);
  const group = new THREE.Group();
  group.name = `gear-weapon-${spec.id}${isOffhand ? "-offhand" : ""}`;
  const isAnimal = char?.kind === "animal";

  const matMain = getGearMat(primary, 0.35, 0.55, glow || null, glow ? 0.25 : 0);
  const matSec = getGearMat(secondary, 0.52, 0.3);
  const matAcc = getGearMat(accent, 0.24, 0.72, glow || null, glow ? 0.4 : 0);

  const grip = new THREE.Group();
  if (isAnimal) {
    grip.position.set(isOffhand ? -0.02 : 0.02, -0.22, 0.055);
    grip.rotation.set(0.35, 0, isOffhand ? 0.15 : -0.15);
    grip.scale.setScalar(0.86);
  } else {
    grip.position.set(0, -0.135, 0.025);
    grip.rotation.set(0.2, 0, 0);
  }
  group.add(grip);

  if (style === "bamboo-staff") {
    addPart(grip, getSharedGeo("cyl:0.017:0.019:0.78:10", () => new THREE.CylinderGeometry(0.017, 0.019, 0.78, 10)), matMain, 0, 0.15, 0.04, Math.PI * 0.42, 0, 0);
    for (const d of [-0.12, 0.08, 0.28, 0.46]) {
      addPart(grip, getSharedGeo("torus:0.02:0.006:6:12", () => new THREE.TorusGeometry(0.02, 0.006, 6, 12)), matSec, 0, 0.15 + Math.cos(Math.PI * 0.42) * d, 0.04 + Math.sin(Math.PI * 0.42) * d, Math.PI * 0.92, 0, 0);
    }
    addPart(grip, getSharedGeo("box:0.07:0.015:0.03", () => new THREE.BoxGeometry(0.07, 0.015, 0.03)), matAcc, 0.03, 0.24, 0.42, 0, 0.35, 0.4);
    return group;
  }

  if (style === "hue-fan" || style === "scholar-fan") {
    const isScholarFan = style === "scholar-fan";
    addPart(grip, getSharedGeo("cyl:0.014:0.016:0.15:8", () => new THREE.CylinderGeometry(0.014, 0.016, 0.15, 8)), matSec, 0, 0.02, 0.04, Math.PI * 0.32, 0, 0);
    const fanLeaf = addPart(
      grip,
      getSharedGeo(
        isScholarFan ? "cyl:0.245:0.032:0.014:16:sfan" : "cyl:0.21:0.03:0.014:16:fan",
        () => new THREE.CylinderGeometry(isScholarFan ? 0.245 : 0.21, 0.032, 0.014, 16, 1, false, -Math.PI * 0.38, Math.PI * 0.76),
      ),
      matMain,
      0,
      0.115,
      0.17,
      Math.PI * 0.46,
      0,
      0,
    );
    fanLeaf.scale.set(isScholarFan ? 1.18 : 1.1, 1, 1);
    for (const r of [-0.3, 0, 0.3]) {
      addPart(grip, getSharedGeo("box:0.012:0.21:0.018", () => new THREE.BoxGeometry(0.012, 0.21, 0.018)), matAcc, Math.sin(r) * 0.095, 0.125, 0.17, Math.PI * 0.46, 0, -r);
    }
    if (isScholarFan) {
      addPart(grip, getSharedGeo("oct:0.028", () => new THREE.OctahedronGeometry(0.028)), getGearGlowMat(glow || accent, 0.8), 0, 0.09, 0.16, 0, 0, 0, 1, 1, 1, false);
    }
    return group;
  }

  if (style === "nonla-weapon" || style === "gilded-nonla-weapon") {
    const strawMat = getGearMat(primary, 0.76, 0.12, glow || null, glow ? 0.22 : 0, true);
    addPart(grip, getSharedGeo("cone:0.185:0.085:22:1:open-w", () => new THREE.ConeGeometry(0.185, 0.085, 22, 1, true)), strawMat, 0, 0.04, 0.15, Math.PI * 0.42, 0, 0);
    addPart(grip, getSharedGeo("torus:0.182:0.011:6:24", () => new THREE.TorusGeometry(0.182, 0.011, 6, 24)), matAcc, 0, 0.02, 0.14, Math.PI * 0.92, 0, 0);
    addPart(grip, getSharedGeo("torus:0.095:0.008:6:18", () => new THREE.TorusGeometry(0.095, 0.008, 6, 18)), matSec, 0, 0.06, 0.16, Math.PI * 0.92, 0, 0);
    addPart(grip, getSharedGeo("oct:0.024", () => new THREE.OctahedronGeometry(0.024)), matAcc, 0, 0.08, 0.18);
    return group;
  }

  if (style === "beercan-weapon") {
    addPart(grip, getSharedGeo("cyl:0.052:0.052:0.15:14", () => new THREE.CylinderGeometry(0.052, 0.052, 0.15, 14)), matMain, 0, 0.04, 0.09, Math.PI * 0.32, 0, 0);
    addPart(grip, getSharedGeo("cyl:0.054:0.054:0.042:14", () => new THREE.CylinderGeometry(0.054, 0.054, 0.042, 14)), matAcc, 0, 0.045, 0.095, Math.PI * 0.32, 0, 0);
    for (const dy of [-0.068, 0.068]) {
      addPart(grip, getSharedGeo("torus:0.048:0.009:6:14", () => new THREE.TorusGeometry(0.048, 0.009, 6, 14)), matSec, 0, 0.04 + dy * 0.52, 0.09 + dy * 0.85, Math.PI * 0.82, 0, 0);
    }
    addPart(grip, getSharedGeo("oct:0.026", () => new THREE.OctahedronGeometry(0.026)), getGearGlowMat(glow || accent, 0.78), 0, 0.09, 0.16, 0, 0, 0, 1, 1, 1, false);
    return group;
  }

  if (style === "inkstone" || style === "imperial-inkstone") {
    const isImp = style === "imperial-inkstone";
    addPart(grip, getSharedGeo("box:0.16:0.036:0.22", () => new THREE.BoxGeometry(0.16, 0.036, 0.22)), matMain, 0, 0.03, 0.14, Math.PI * 0.18, 0, 0);
    addPart(grip, getSharedGeo("box:0.175:0.018:0.235", () => new THREE.BoxGeometry(0.175, 0.018, 0.235)), matSec, 0, 0.02, 0.14, Math.PI * 0.18, 0, 0);
    addPart(grip, getSharedGeo("cyl:0.054:0.054:0.014:16", () => new THREE.CylinderGeometry(0.054, 0.054, 0.014, 16)), getGearMat("#020617", 0.12, 0.85, glow || "#38bdf8", isImp ? 0.55 : 0.35), 0, 0.052, 0.15, Math.PI * 0.18, 0, 0);
    addPart(grip, getSharedGeo("oct:0.032", () => new THREE.OctahedronGeometry(0.032)), getGearGlowMat(glow || accent, 0.82), 0, 0.105, 0.18, 0, 0, 0, 1, 1, 1, false);
    if (isImp) {
      addPart(grip, getSharedGeo("torus:0.095:0.01:6:20", () => new THREE.TorusGeometry(0.095, 0.01, 6, 20)), getGearGlowMat(glow || accent, 0.65), 0, 0.09, 0.17, Math.PI * 0.4, 0, 0, 1, 1, 1, false);
    }
    return group;
  }

  if (style === "bamboo-bow" || style === "lotus-bow") {
    if (isOffhand) {
      // Nocked spirit arrow held in draw hand
      addPart(grip, getSharedGeo("cyl:0.008:0.008:0.46:8", () => new THREE.CylinderGeometry(0.008, 0.008, 0.46, 8)), matSec, 0, 0.04, 0.16, Math.PI * 0.48, 0, 0);
      addPart(grip, getSharedGeo("cone:0.022:0.068:6", () => new THREE.ConeGeometry(0.022, 0.068, 6)), matAcc, 0, 0.055, 0.39, Math.PI * 0.48, 0, 0);
      addPart(grip, getSharedGeo("box:0.042:0.006:0.06", () => new THREE.BoxGeometry(0.042, 0.006, 0.06)), getGearGlowMat(glow || accent, 0.82), 0, 0.03, -0.06, Math.PI * 0.48, 0, 0, 1, 1, 1, false);
      return group;
    }
    // Curved bow arc held forward-vertical
    addPart(grip, getSharedGeo("torus:0.31:0.016:8:20:bow", () => new THREE.TorusGeometry(0.31, 0.016, 8, 20, Math.PI * 0.88)), matMain, 0, 0.06, 0.02, 0, Math.PI * 0.5, -Math.PI * 0.44);
    // Bowstring
    addPart(grip, getSharedGeo("cyl:0.004:0.004:0.59:6", () => new THREE.CylinderGeometry(0.004, 0.004, 0.59, 6)), getGearGlowMat(glow || accent, 0.85), 0, 0.06, -0.02, 0, 0, 0, 1, 1, 1, false);
    // Bow grip wrap & limb tips
    addPart(grip, getSharedGeo("cyl:0.024:0.024:0.12:10", () => new THREE.CylinderGeometry(0.024, 0.024, 0.12, 10)), matSec, 0, 0.06, 0.30);
    for (const sy of [-1, 1]) {
      addPart(grip, getSharedGeo("cone:0.022:0.075:6", () => new THREE.ConeGeometry(0.022, 0.075, 6)), matAcc, 0, 0.06 + sy * 0.295, -0.01, sy > 0 ? -0.35 : Math.PI + 0.35, 0, 0);
    }
    if (style === "lotus-bow") {
      addPart(grip, getSharedGeo("oct:0.032", () => new THREE.OctahedronGeometry(0.032)), getGearGlowMat(glow || accent, 0.85), 0, 0.06, 0.34, 0, 0, 0, 1, 1, 1, false);
    }
    return group;
  }

  if (style === "jade-brush") {
    addPart(grip, getSharedGeo("cyl:0.02:0.017:0.62:10", () => new THREE.CylinderGeometry(0.02, 0.017, 0.62, 10)), matSec, 0, 0.12, 0.06, Math.PI * 0.4, 0, 0);
    addPart(grip, getSharedGeo("cyl:0.032:0.026:0.09:12", () => new THREE.CylinderGeometry(0.032, 0.026, 0.09, 12)), matMain, 0, 0.21, 0.35, Math.PI * 0.4, 0, 0);
    addPart(grip, getSharedGeo("cone:0.036:0.15:10", () => new THREE.ConeGeometry(0.036, 0.15, 10)), matAcc, 0, 0.245, 0.46, Math.PI * 0.4, 0, 0);
    addPart(grip, getSharedGeo("sphere:0.028:10:8", () => new THREE.SphereGeometry(0.028, 10, 8)), matMain, 0, 0.01, -0.22);
    return group;
  }

  if (style === "brass-mace") {
    addPart(grip, getSharedGeo("cyl:0.02:0.022:0.56:10", () => new THREE.CylinderGeometry(0.02, 0.022, 0.56, 10)), matSec, 0, 0.14, 0.08, Math.PI * 0.38, 0, 0);
    addPart(grip, getSharedGeo("oct:0.105", () => new THREE.OctahedronGeometry(0.105)), matMain, 0, 0.25, 0.33);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      addPart(grip, getSharedGeo("cone:0.022:0.075:6", () => new THREE.ConeGeometry(0.022, 0.075, 6)), matAcc, Math.cos(a) * 0.1, 0.25 + Math.sin(a) * 0.1, 0.33, 0, 0, a - Math.PI / 2);
    }
    return group;
  }

  if (style === "horn-halberd") {
    addPart(grip, getSharedGeo("cyl:0.018:0.02:0.86:10", () => new THREE.CylinderGeometry(0.018, 0.02, 0.86, 10)), matSec, 0, 0.18, 0.1, Math.PI * 0.38, 0, 0);
    addPart(grip, getSharedGeo("cone:0.038:0.18:8", () => new THREE.ConeGeometry(0.038, 0.18, 8)), matMain, 0, 0.34, 0.46, Math.PI * 0.38, 0, 0);
    for (const sx of [-1, 1]) {
      addPart(grip, getSharedGeo("cone:0.032:0.18:8", () => new THREE.ConeGeometry(0.032, 0.18, 8)), matAcc, sx * 0.08, 0.31, 0.4, Math.PI * 0.38, 0, -sx * 0.65);
    }
    return group;
  }

  if (style === "imperial-spear") {
    addPart(grip, getSharedGeo("cyl:0.016:0.018:0.95:10", () => new THREE.CylinderGeometry(0.016, 0.018, 0.95, 10)), matSec, 0, 0.2, 0.12, Math.PI * 0.4, 0, 0);
    addPart(grip, getSharedGeo("cone:0.042:0.24:6", () => new THREE.ConeGeometry(0.042, 0.24, 6)), matMain, 0, 0.36, 0.56, Math.PI * 0.4, 0, 0);
    addPart(grip, getSharedGeo("torus:0.042:0.012:6:12", () => new THREE.TorusGeometry(0.042, 0.012, 6, 12)), matAcc, 0, 0.31, 0.42, Math.PI * 0.9, 0, 0);
    addPart(grip, getSharedGeo("cone:0.045:0.12:8", () => new THREE.ConeGeometry(0.045, 0.12, 8)), getGearMat("#dc2626", 0.72, 0.04), 0, 0.28, 0.4, Math.PI * 0.12, 0, 0);
    return group;
  }

  if (style === "golden-claws") {
    addPart(grip, getSharedGeo("cyl:0.056:0.052:0.13:12", () => new THREE.CylinderGeometry(0.056, 0.052, 0.13, 12)), matSec, 0, 0.02, 0.01);
    addPart(grip, getSharedGeo("box:0.11:0.045:0.06", () => new THREE.BoxGeometry(0.11, 0.045, 0.06)), matMain, 0, -0.02, 0.05);
    for (const sx of [-0.036, 0, 0.036]) {
      addPart(grip, getSharedGeo("cone:0.016:0.22:5", () => new THREE.ConeGeometry(0.016, 0.22, 5)), matAcc, sx, -0.03, 0.16, Math.PI * 0.48, 0, 0);
    }
    return group;
  }

  if (style === "dragon-halberd") {
    addPart(grip, getSharedGeo("cyl:0.017:0.019:0.98:10", () => new THREE.CylinderGeometry(0.017, 0.019, 0.98, 10)), matSec, 0, 0.2, 0.12, Math.PI * 0.4, 0, 0);
    addPart(grip, getSharedGeo("cone:0.044:0.25:6", () => new THREE.ConeGeometry(0.044, 0.25, 6)), matMain, 0, 0.37, 0.58, Math.PI * 0.4, 0, 0);
    addPart(grip, getSharedGeo("box:0.15:0.04:0.075", () => new THREE.BoxGeometry(0.15, 0.04, 0.075)), matMain, 0.04, 0.31, 0.44, Math.PI * 0.4, 0, 0.35);
    addPart(grip, getSharedGeo("oct:0.036", () => new THREE.OctahedronGeometry(0.036)), matAcc, 0, 0.31, 0.44);
    addPart(grip, getSharedGeo("cone:0.048:0.13:8", () => new THREE.ConeGeometry(0.048, 0.13, 8)), getGearMat("#dc2626", 0.72, 0.04), 0, 0.27, 0.39, Math.PI * 0.12, 0, 0);
    return group;
  }

  if (style === "phoenix-fan") {
    addPart(grip, getSharedGeo("cyl:0.014:0.016:0.15:8", () => new THREE.CylinderGeometry(0.014, 0.016, 0.15, 8)), matSec, 0, 0.02, 0.04, Math.PI * 0.32, 0, 0);
    const fanWing = addPart(grip, getSharedGeo("cyl:0.24:0.032:0.014:16:fan-phx", () => new THREE.CylinderGeometry(0.24, 0.032, 0.014, 16, 1, false, -Math.PI * 0.42, Math.PI * 0.84)), matMain, 0, 0.12, 0.18, Math.PI * 0.46, 0, 0);
    fanWing.scale.set(1.18, 1, 1);
    for (const r of [-0.36, -0.14, 0.14, 0.36]) {
      addPart(grip, getSharedGeo("box:0.012:0.22:0.018", () => new THREE.BoxGeometry(0.012, 0.22, 0.018)), matAcc, Math.sin(r) * 0.1, 0.13, 0.18, Math.PI * 0.46, 0, -r);
    }
    addPart(grip, getSharedGeo("oct:0.026", () => new THREE.OctahedronGeometry(0.026)), matAcc, 0, 0.07, 0.08);
    return group;
  }

  if (style === "divine-brush") {
    addPart(grip, getSharedGeo("cyl:0.021:0.018:0.74:10", () => new THREE.CylinderGeometry(0.021, 0.018, 0.74, 10)), matSec, 0, 0.14, 0.08, Math.PI * 0.4, 0, 0);
    addPart(grip, getSharedGeo("cyl:0.036:0.028:0.1:12", () => new THREE.CylinderGeometry(0.036, 0.028, 0.1, 12)), matAcc, 0, 0.24, 0.41, Math.PI * 0.4, 0, 0);
    addPart(grip, getSharedGeo("cone:0.04:0.18:10", () => new THREE.ConeGeometry(0.04, 0.18, 10)), matMain, 0, 0.28, 0.53, Math.PI * 0.4, 0, 0);
    addPart(grip, getSharedGeo("oct:0.034", () => new THREE.OctahedronGeometry(0.034)), matAcc, 0, 0.01, -0.25);
    return group;
  }

  if (style === "wind-fang-blade") {
    addPart(grip, getSharedGeo("cyl:0.016:0.018:0.16:8", () => new THREE.CylinderGeometry(0.016, 0.018, 0.16, 8)), matSec, 0, 0.01, 0.03, Math.PI * 0.36, 0, 0);
    addPart(grip, getSharedGeo("box:0.11:0.028:0.032", () => new THREE.BoxGeometry(0.11, 0.028, 0.032)), matAcc, 0, 0.06, 0.09, Math.PI * 0.36, 0, 0);
    addPart(grip, getSharedGeo("box:0.024:0.34:0.068", () => new THREE.BoxGeometry(0.024, 0.34, 0.068)), matMain, 0, 0.17, 0.26, Math.PI * 0.36, 0, 0);
    addPart(grip, getSharedGeo("cone:0.042:0.14:6", () => new THREE.ConeGeometry(0.042, 0.14, 6)), matMain, 0, 0.26, 0.42, Math.PI * 0.36, 0, 0);
    return group;
  }

  if (style === "thunder-cow-mace") {
    addPart(grip, getSharedGeo("cyl:0.024:0.025:0.68:10", () => new THREE.CylinderGeometry(0.024, 0.025, 0.68, 10)), matSec, 0, 0.16, 0.1, Math.PI * 0.38, 0, 0);
    addPart(grip, getSharedGeo("oct:0.128", () => new THREE.OctahedronGeometry(0.128)), matMain, 0, 0.29, 0.39);
    addPart(grip, getSharedGeo("torus:0.145:0.015:6:16", () => new THREE.TorusGeometry(0.145, 0.015, 6, 16)), matAcc, 0, 0.29, 0.39, Math.PI * 0.3, 0, 0);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      addPart(grip, getSharedGeo("cone:0.025:0.088:6", () => new THREE.ConeGeometry(0.025, 0.088, 6)), matAcc, Math.cos(a) * 0.12, 0.29 + Math.sin(a) * 0.12, 0.39, 0, 0, a - Math.PI / 2);
    }
    return group;
  }

  if (style === "celestial-silk-ribbon") {
    addPart(grip, getSharedGeo("cyl:0.016:0.018:0.78:10", () => new THREE.CylinderGeometry(0.016, 0.018, 0.78, 10)), matSec, 0, 0.16, 0.08, Math.PI * 0.4, 0, 0);
    addPart(grip, getSharedGeo("oct:0.068", () => new THREE.OctahedronGeometry(0.068)), matMain, 0, 0.28, 0.46);
    addPart(grip, getSharedGeo("torus:0.11:0.014:8:22", () => new THREE.TorusGeometry(0.11, 0.014, 8, 22)), matAcc, 0, 0.28, 0.46, Math.PI * 0.3, 0.2, 0);
    addPart(grip, getSharedGeo("torus:0.15:0.014:8:16:arc", () => new THREE.TorusGeometry(0.15, 0.014, 8, 16, Math.PI * 0.85)), getGearGlowMat(glow || accent, 0.78), 0, 0.2, 0.34, 0.35, 0.4, 0.6, 1, 1, 1, false);
    return group;
  }

  // tusk-blade (Curved celestial greatsword)
  addPart(grip, getSharedGeo("cyl:0.018:0.02:0.22:8", () => new THREE.CylinderGeometry(0.018, 0.02, 0.22, 8)), matSec, 0, 0.02, 0.02, Math.PI * 0.38, 0, 0);
  addPart(grip, getSharedGeo("box:0.15:0.035:0.045", () => new THREE.BoxGeometry(0.15, 0.035, 0.045)), matAcc, 0, 0.09, 0.12, Math.PI * 0.38, 0, 0);
  addPart(grip, getSharedGeo("box:0.03:0.56:0.105", () => new THREE.BoxGeometry(0.03, 0.56, 0.105)), matMain, 0, 0.26, 0.38, Math.PI * 0.38, 0, 0);
  addPart(grip, getSharedGeo("cone:0.058:0.18:6", () => new THREE.ConeGeometry(0.058, 0.18, 6)), matAcc, 0, 0.42, 0.64, Math.PI * 0.38, 0, 0);
  if (tier >= 6) {
    addPart(grip, getSharedGeo("oct:0.036", () => new THREE.OctahedronGeometry(0.036)), getGearGlowMat(glow || accent, 0.72), 0, 0.11, 0.16, 0, 0, 0, 1, 1, 1, false);
  }
  return group;
}

function buildSingleBootMesh(spec, char, isLeft) {
  const { primary, secondary, accent, glow } = spec.skin;
  const style = spec.skin.baseStyle || spec.skin.style;
  const group = new THREE.Group();
  group.name = `gear-boot-${spec.id}-${isLeft ? "L" : "R"}`;
  const isAnimal = char?.kind === "animal";
  const sx = isLeft ? -1 : 1;

  const isPlated = ["iron-greaves", "lion-boots", "vanguard-greaves", "molten-hoof-greaves", "citadel-iron-boots"].includes(style);
  const matMain = getGearMat(primary, isPlated ? 0.34 : 0.62, isPlated ? 0.65 : 0.12);
  const matSec = getGearMat(secondary, 0.45, 0.35);
  const matAcc = getGearMat(accent, 0.26, 0.62, glow || null, glow ? 0.35 : 0);

  if (isAnimal) {
    addPart(group, getSharedGeo("cyl:0.062:0.066:0.11:12", () => new THREE.CylinderGeometry(0.062, 0.066, 0.11, 12)), matMain, 0, -0.17, 0.005);
    addPart(group, getSharedGeo("sphere:0.066:12:10", () => new THREE.SphereGeometry(0.066, 12, 10)), matMain, 0, -0.245, 0.022, 0, 0, 0, 0.98, 0.78, 1.32);
    addPart(group, getSharedGeo("torus:0.066:0.013:6:14", () => new THREE.TorusGeometry(0.066, 0.013, 6, 14)), matAcc, 0, -0.125, 0.005, Math.PI / 2, 0, 0);
    if (["wind-boots", "lion-boots", "vanguard-greaves", "blossom-slippers", "cloud-scroll-boots"].includes(style)) {
      addPart(group, getSharedGeo("box:0.018:0.08:0.095", () => new THREE.BoxGeometry(0.018, 0.08, 0.095)), matAcc, sx * 0.068, -0.16, -0.02, -0.35, sx * 0.25, -sx * 0.3);
    } else if (["phantom-paws", "molten-hoof-greaves", "citadel-iron-boots"].includes(style)) {
      addPart(group, getSharedGeo("cone:0.022:0.105:5", () => new THREE.ConeGeometry(0.022, 0.105, 5)), matAcc, sx * 0.062, -0.15, -0.04, -0.45, sx * 0.2, -sx * 0.35);
      addPart(group, getSharedGeo("cone:0.014:0.055:5", () => new THREE.ConeGeometry(0.014, 0.055, 5)), matSec, 0, -0.25, 0.105, Math.PI * 0.45, 0, 0);
    } else if (style === "jade-lotus-heels") {
      addPart(group, getSharedGeo("oct:0.024", () => new THREE.OctahedronGeometry(0.024)), matAcc, 0, -0.16, 0.07);
    }
    return group;
  }

  // Human shin boot
  addPart(group, getSharedGeo("cyl:0.062:0.058:0.155:12", () => new THREE.CylinderGeometry(0.062, 0.058, 0.155, 12)), matMain, 0, -0.135, 0.005);
  addPart(group, getSharedGeo("torus:0.065:0.015:6:16", () => new THREE.TorusGeometry(0.065, 0.015, 6, 16)), matSec, 0, -0.065, 0.005, Math.PI / 2, 0, 0);
  addPart(group, getSharedGeo("sphere:0.068:12:10", () => new THREE.SphereGeometry(0.068, 12, 10)), matMain, 0, -0.202, 0.028, 0, 0, 0, 0.96, 0.78, 1.44);
  addPart(group, getSharedGeo("box:0.118:0.034:0.178", () => new THREE.BoxGeometry(0.118, 0.034, 0.178)), matSec, 0, -0.244, 0.026);
  addPart(group, getSharedGeo("box:0.062:0.024:0.04", () => new THREE.BoxGeometry(0.062, 0.024, 0.04)), matAcc, 0, -0.165, 0.08);

  if (style === "wind-boots" || style === "lion-boots" || style === "vanguard-greaves") {
    addPart(group, getSharedGeo("box:0.018:0.09:0.11", () => new THREE.BoxGeometry(0.018, 0.09, 0.11)), matAcc, sx * 0.068, -0.13, -0.03, -0.45, sx * 0.25, -sx * 0.35);
    addPart(group, getSharedGeo("box:0.014:0.065:0.08", () => new THREE.BoxGeometry(0.014, 0.065, 0.08)), matSec, sx * 0.068, -0.16, -0.035, -0.35, sx * 0.25, -sx * 0.28);
  } else if (style === "blossom-slippers" || style === "jade-lotus-heels") {
    addPart(group, getSharedGeo("sphere:0.032:8:6", () => new THREE.SphereGeometry(0.032, 8, 6)), matAcc, sx * 0.055, -0.14, 0.04, 0, 0, 0, 1.2, 0.7, 0.7);
  } else if (style === "cloud-scroll-boots") {
    addPart(group, getSharedGeo("oct:0.026", () => new THREE.OctahedronGeometry(0.026)), matAcc, 0, -0.12, 0.068);
  } else if (style === "shadow-boots" || style === "phantom-paws" || style === "molten-hoof-greaves" || style === "citadel-iron-boots") {
    addPart(group, getSharedGeo("cone:0.02:0.08:5", () => new THREE.ConeGeometry(0.02, 0.08, 5)), matAcc, 0, -0.21, -0.085, -Math.PI * 0.42, 0, 0);
  }
  return group;
}

function buildAccessorySkinGroup(spec, char) {
  const { primary, secondary, accent, glow } = spec.skin;
  const style = spec.skin.baseStyle || spec.skin.style;
  const group = new THREE.Group();
  group.name = `gear-accessory-${spec.id}`;
  const isAnimal = char?.kind === "animal";

  const matMain = getGearMat(primary, 0.3, 0.55, glow || null, glow ? 0.35 : 0);
  const matSec = getGearMat(secondary, 0.4, 0.45);
  const matAcc = getGearMat(accent, 0.25, 0.72, glow || null, glow ? 0.45 : 0);

  if (style === "bronze-bell") {
    const bellAnchor = new THREE.Group();
    bellAnchor.name = "gear-acc-anim-bell";
    if (isAnimal) {
      bellAnchor.position.set(0, 0.01, 0.24);
    } else {
      bellAnchor.position.set(0.14, 0.035, 0.11);
    }
    addPart(bellAnchor, getSharedGeo("cone:0.042:0.07:12", () => new THREE.ConeGeometry(0.042, 0.07, 12)), matMain, 0, -0.035, 0);
    addPart(bellAnchor, getSharedGeo("sphere:0.016:8:6", () => new THREE.SphereGeometry(0.016, 8, 6)), matAcc, 0, -0.072, 0);
    addPart(bellAnchor, getSharedGeo("torus:0.02:0.007:6:12", () => new THREE.TorusGeometry(0.02, 0.007, 6, 12)), matSec, 0, 0.005, 0);
    group.add(bellAnchor);
    return { group, animGroup: bellAnchor, mode: "pendulum" };
  }

  // Floating back aura/emblem behind upper shoulders (clear of backpack & cape)
  const haloAnchor = new THREE.Group();
  haloAnchor.name = `gear-acc-anim-${style}`;
  if (isAnimal) {
    haloAnchor.position.set(0, 0.34, -0.06);
    haloAnchor.rotation.x = 0.35;
  } else {
    haloAnchor.position.set(0, 0.31, -0.255);
  }
  group.add(haloAnchor);

  if (style === "lotus-pendant") {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      addPart(haloAnchor, getSharedGeo("sphere:0.046:10:8", () => new THREE.SphereGeometry(0.046, 10, 8)), matMain, Math.cos(a) * 0.09, Math.sin(a) * 0.09, 0, 0, 0, a, 1.35, 0.65, 0.45);
    }
    addPart(haloAnchor, getSharedGeo("oct:0.042", () => new THREE.OctahedronGeometry(0.042)), matSec, 0, 0, 0.01);
    addPart(haloAnchor, getSharedGeo("torus:0.15:0.01:6:24", () => new THREE.TorusGeometry(0.15, 0.01, 6, 24)), getGearGlowMat(glow || accent, 0.65), 0, 0, -0.01, 0, 0, 0, 1, 1, 1, false);
    return { group, animGroup: haloAnchor, mode: "spin" };
  }

  if (style === "bull-ring") {
    addPart(haloAnchor, getSharedGeo("torus:0.175:0.022:8:26", () => new THREE.TorusGeometry(0.175, 0.022, 8, 26)), matMain, 0, 0, 0);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      addPart(haloAnchor, getSharedGeo("sphere:0.032:8:6", () => new THREE.SphereGeometry(0.032, 8, 6)), matAcc, Math.cos(a) * 0.175, Math.sin(a) * 0.175, 0);
    }
    return { group, animGroup: haloAnchor, mode: "spin" };
  }

  if (style === "tiger-charm") {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      addPart(haloAnchor, getSharedGeo("cone:0.03:0.11:6", () => new THREE.ConeGeometry(0.03, 0.11, 6)), matMain, Math.cos(a) * 0.145, Math.sin(a) * 0.145, 0, 0, 0, a - Math.PI * 0.2);
    }
    addPart(haloAnchor, getSharedGeo("torus:0.145:0.011:6:24", () => new THREE.TorusGeometry(0.145, 0.011, 6, 24)), getGearGlowMat(glow || accent, 0.72), 0, 0, 0, 0, 0, 0, 1, 1, 1, false);
    return { group, animGroup: haloAnchor, mode: "spin" };
  }

  if (style === "imperial-seal") {
    addPart(haloAnchor, getSharedGeo("torus:0.17:0.016:6:8", () => new THREE.TorusGeometry(0.17, 0.016, 6, 8)), matMain, 0, 0, 0);
    addPart(haloAnchor, getSharedGeo("oct:0.068", () => new THREE.OctahedronGeometry(0.068)), matSec, 0, 0, 0.01);
    addPart(haloAnchor, getSharedGeo("torus:0.21:0.008:6:24", () => new THREE.TorusGeometry(0.21, 0.008, 6, 24)), getGearGlowMat(glow || accent, 0.65), 0, 0, -0.01, 0, 0, 0, 1, 1, 1, false);
    return { group, animGroup: haloAnchor, mode: "spin" };
  }

  if (style === "celestial-lotus-halo") {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      addPart(haloAnchor, getSharedGeo("sphere:0.046:10:8", () => new THREE.SphereGeometry(0.046, 10, 8)), matMain, Math.cos(a) * 0.125, Math.sin(a) * 0.125, 0, 0, 0, a, 1.45, 0.62, 0.42);
    }
    addPart(haloAnchor, getSharedGeo("torus:0.185:0.013:6:26", () => new THREE.TorusGeometry(0.185, 0.013, 6, 26)), getGearGlowMat(glow || "#5eead4", 0.78), 0, 0, -0.01, 0, 0, 0, 1, 1, 1, false);
    addPart(haloAnchor, getSharedGeo("oct:0.05", () => new THREE.OctahedronGeometry(0.05)), matAcc, 0, 0, 0.015);
    return { group, animGroup: haloAnchor, mode: "spin" };
  }

  if (style === "celestial-collar") {
    addPart(haloAnchor, getSharedGeo("torus:0.165:0.02:8:24", () => new THREE.TorusGeometry(0.165, 0.02, 8, 24)), matMain, 0, 0, 0);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      addPart(haloAnchor, getSharedGeo("oct:0.042", () => new THREE.OctahedronGeometry(0.042)), matAcc, Math.cos(a) * 0.165, Math.sin(a) * 0.165, 0.01);
    }
    addPart(haloAnchor, getSharedGeo("torus:0.205:0.011:6:24", () => new THREE.TorusGeometry(0.205, 0.011, 6, 24)), getGearGlowMat(glow || "#38bdf8", 0.72), 0, 0, -0.01, 0, 0, 0, 1, 1, 1, false);
    return { group, animGroup: haloAnchor, mode: "spin" };
  }

  if (style === "dragon-banner-halo") {
    addPart(haloAnchor, getSharedGeo("torus:0.175:0.018:8:24", () => new THREE.TorusGeometry(0.175, 0.018, 8, 24)), matMain, 0, 0, 0);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      addPart(haloAnchor, getSharedGeo("cone:0.03:0.11:6", () => new THREE.ConeGeometry(0.03, 0.11, 6)), matAcc, Math.cos(a) * 0.175, Math.sin(a) * 0.175, 0, 0, 0, a - Math.PI / 2);
    }
    addPart(haloAnchor, getSharedGeo("oct:0.056", () => new THREE.OctahedronGeometry(0.056)), matSec, 0, 0, 0.015);
    return { group, animGroup: haloAnchor, mode: "spin" };
  }

  if (style === "phoenix-plumage-halo") {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      addPart(haloAnchor, getSharedGeo("cone:0.028:0.12:6", () => new THREE.ConeGeometry(0.028, 0.12, 6)), matMain, Math.cos(a) * 0.15, Math.sin(a) * 0.15, 0, 0, 0, a - Math.PI * 0.35);
    }
    addPart(haloAnchor, getSharedGeo("torus:0.145:0.01:6:24", () => new THREE.TorusGeometry(0.145, 0.01, 6, 24)), getGearGlowMat(glow || accent, 0.74), 0, 0, -0.01, 0, 0, 0, 1, 1, 1, false);
    addPart(haloAnchor, getSharedGeo("oct:0.048", () => new THREE.OctahedronGeometry(0.048)), matAcc, 0, 0, 0.01);
    return { group, animGroup: haloAnchor, mode: "spin" };
  }

  if (style === "citadel-totem-ring") {
    addPart(haloAnchor, getSharedGeo("torus:0.18:0.02:6:8", () => new THREE.TorusGeometry(0.18, 0.02, 6, 8)), matMain, 0, 0, 0);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      addPart(haloAnchor, getSharedGeo("box:0.055:0.055:0.024", () => new THREE.BoxGeometry(0.055, 0.055, 0.024)), matAcc, Math.cos(a) * 0.18, Math.sin(a) * 0.18, 0.01, 0, 0, a);
    }
    addPart(haloAnchor, getSharedGeo("torus:0.22:0.01:6:24", () => new THREE.TorusGeometry(0.22, 0.01, 6, 24)), getGearGlowMat(glow || "#38d9ff", 0.75), 0, 0, -0.01, 0, 0, 0, 1, 1, 1, false);
    return { group, animGroup: haloAnchor, mode: "spin" };
  }

  // ancient-tusk
  for (const sx of [-1, 1]) {
    addPart(haloAnchor, getSharedGeo("torus:0.13:0.022:8:14:arc", () => new THREE.TorusGeometry(0.13, 0.022, 8, 14, Math.PI * 0.72)), matMain, sx * 0.08, -0.02, 0, 0, sx * 0.35, sx > 0 ? -Math.PI * 0.25 : Math.PI * 0.55);
  }
  addPart(haloAnchor, getSharedGeo("torus:0.2:0.014:8:28", () => new THREE.TorusGeometry(0.2, 0.014, 8, 28)), getGearGlowMat(glow || "#38d9ff", 0.78), 0, 0, -0.01, 0, 0, 0, 1, 1, 1, false);
  addPart(haloAnchor, getSharedGeo("oct:0.048", () => new THREE.OctahedronGeometry(0.048)), matAcc, 0, 0.02, 0.01);
  return { group, animGroup: haloAnchor, mode: "spin" };
}

function removeVisualNode(node) {
  if (!node) return;
  node.removeFromParent?.();
}

function clearSlotVisuals(rig, slot) {
  const visuals = rig?.equippedGearVisuals;
  if (!visuals) return;
  const entry = visuals[slot];
  if (!entry) return;
  for (const node of entry.nodes || []) {
    removeVisualNode(node);
  }
  delete visuals[slot];
}

function syncBaseAvatarConflicts(rig, gear) {
  const char = rig?.character;
  if (!char) return;
  const hasHead = Boolean(gear?.head);
  const armorSpec = resolveSkinSpec("armor", gear?.armor);
  const armorStyle = armorSpec?.skin?.baseStyle || armorSpec?.skin?.style;
  const hideBackpack = Boolean(
    armorStyle &&
      [
        "indigo-robe",
        "tiger-cloak",
        "guardian-armor",
        "imperial-dragon",
        "crimson-silk",
        "starlight-silk",
        "celestial-aodai",
        "celestial-scholar-robe",
        "wind-scout-coat",
        "molten-bull-armor",
        "bastion-buffalo-plate",
      ].includes(armorStyle),
  );
  const headSpec = resolveSkinSpec("head", gear?.head);
  const headStyle = headSpec?.skin?.baseStyle || headSpec?.skin?.style;
  const hideTopHairSpikes = Boolean(headStyle && headStyle !== "non-la");

  // Restore / hide built-in traditional hats when equipping head gear
  if (char.headPivot) {
    char.headPivot.traverse((obj) => {
      if (
        obj.name === "ao-dai-conical-hat" ||
        obj.name === "hat-chin-ribbon" ||
        obj.name === "scholar-wrapped-cap" ||
        (typeof obj.name === "string" && obj.name.startsWith("khan-dong-wrap-"))
      ) {
        if (obj.userData.origVisible === undefined) obj.userData.origVisible = obj.visible;
        obj.visible = hasHead ? false : obj.userData.origVisible;
      } else if (
        char.id === "boy" &&
        obj.isMesh &&
        obj.geometry?.type === "ConeGeometry" &&
        obj.position.y > 0.48
      ) {
        if (obj.userData.origVisible === undefined) obj.userData.origVisible = obj.visible;
        obj.visible = hideTopHairSpikes ? false : obj.userData.origVisible;
      }
    });
  }

  // Hide school backpack when wearing capes or heavy backplates
  const backpack = char.torsoPivot?.getObjectByName?.("chibi-backpack");
  if (backpack) {
    if (backpack.userData.origVisible === undefined) backpack.userData.origVisible = backpack.visible;
    backpack.visible = hideBackpack ? false : backpack.userData.origVisible;
  }

  // Scholar walking cane hidden whenever a weapon is equipped
  if (char.traditionalCane) {
    char.traditionalCane.visible = gear?.weapon ? false : true;
  }
}

export function buildGearSignature(equippedGear = null) {
  if (!equippedGear || typeof equippedGear !== "object") return "||||";
  return GEAR_SLOTS.map((slot) => {
    const id = equippedGear[slot];
    return typeof id === "string" ? id.trim() : "";
  }).join("|");
}

export function applyEquippedGearToRig(rig, equippedGear = null) {
  if (!rig?.character) return null;
  const char = rig.character;
  const normalized = {};
  for (const slot of GEAR_SLOTS) {
    const spec = resolveSkinSpec(slot, equippedGear?.[slot]);
    normalized[slot] = spec ? spec.id : null;
  }
  const sig = buildGearSignature(normalized);
  if (rig._equippedGearSignature === sig && rig.equippedGearVisuals) {
    syncBaseAvatarConflicts(rig, normalized);
    return normalized;
  }

  rig.equippedGear = normalized;
  rig._equippedGearSignature = sig;
  if (!rig.equippedGearVisuals) {
    rig.equippedGearVisuals = {};
  }

  // Rebuild all 5 slots cleanly
  for (const slot of GEAR_SLOTS) {
    clearSlotVisuals(rig, slot);
  }

  // 1. Head
  const headSpec = resolveSkinSpec("head", normalized.head);
  if (headSpec && char.headPivot) {
    const headGroup = buildHeadSkinGroup(headSpec, char);
    char.headPivot.add(headGroup);
    rig.equippedGearVisuals.head = { id: headSpec.id, nodes: [headGroup] };
  }

  // 2. Armor
  const armorSpec = resolveSkinSpec("armor", normalized.armor);
  if (armorSpec) {
    const built = buildArmorSkinGroup(armorSpec, char);
    const nodes = [];
    if (char.kind === "human" && char.torsoPivot) {
      char.torsoPivot.add(built.torsoGroup);
      nodes.push(built.torsoGroup);
      if (built.leftPauldron && char.leftArm) {
        char.leftArm.add(built.leftPauldron);
        nodes.push(built.leftPauldron);
      }
      if (built.rightPauldron && char.rightArm) {
        char.rightArm.add(built.rightPauldron);
        nodes.push(built.rightPauldron);
      }
    } else if (char.kind === "animal" && char.spinePivot) {
      char.spinePivot.add(built.torsoGroup);
      nodes.push(built.torsoGroup);
    }
    if (nodes.length > 0) {
      rig.equippedGearVisuals.armor = { id: armorSpec.id, nodes };
    }
  }

  // 3. Weapon
  const weaponSpec = resolveSkinSpec("weapon", normalized.weapon);
  if (weaponSpec) {
    const nodes = [];
    const weaponBaseStyle = weaponSpec.skin?.baseStyle || weaponSpec.skin?.style;
    const isBow = weaponBaseStyle === "bamboo-bow" || weaponBaseStyle === "lotus-bow";
    if (isBow && char.kind === "human") {
      if (char.leftArm?.forearm) {
        const bowMesh = buildSingleWeaponMesh(weaponSpec, char, false);
        char.leftArm.forearm.add(bowMesh);
        nodes.push(bowMesh);
      }
      if (char.rightArm?.forearm) {
        const arrowMesh = buildSingleWeaponMesh(weaponSpec, char, true);
        char.rightArm.forearm.add(arrowMesh);
        nodes.push(arrowMesh);
      }
    } else {
      const mainMount = char.kind === "human" ? char.rightArm?.forearm : char.frontRightLeg;
      if (mainMount) {
        const mainWeapon = buildSingleWeaponMesh(weaponSpec, char, false);
        mainMount.add(mainWeapon);
        nodes.push(mainWeapon);
      }
      if (["golden-claws", "phoenix-fan", "wind-fang-blade"].includes(weaponBaseStyle)) {
        const offMount = char.kind === "human" ? char.leftArm?.forearm : char.frontLeftLeg;
        if (offMount) {
          const offWeapon = buildSingleWeaponMesh(weaponSpec, char, true);
          offMount.add(offWeapon);
          nodes.push(offWeapon);
        }
      }
    }
    if (nodes.length > 0) {
      rig.equippedGearVisuals.weapon = { id: weaponSpec.id, nodes };
    }
  }

  // 4. Boots
  const bootsSpec = resolveSkinSpec("boots", normalized.boots);
  if (bootsSpec) {
    const nodes = [];
    if (char.kind === "human") {
      if (char.leftLeg?.shin) {
        const bL = buildSingleBootMesh(bootsSpec, char, true);
        char.leftLeg.shin.add(bL);
        nodes.push(bL);
      }
      if (char.rightLeg?.shin) {
        const bR = buildSingleBootMesh(bootsSpec, char, false);
        char.rightLeg.shin.add(bR);
        nodes.push(bR);
      }
    } else {
      for (const [leg, isLeft] of [
        [char.frontLeftLeg, true],
        [char.frontRightLeg, false],
        [char.backLeftLeg, true],
        [char.backRightLeg, false],
      ]) {
        if (!leg) continue;
        const b = buildSingleBootMesh(bootsSpec, char, isLeft);
        leg.add(b);
        nodes.push(b);
      }
    }
    if (nodes.length > 0) {
      rig.equippedGearVisuals.boots = { id: bootsSpec.id, nodes };
    }
  }

  // 5. Accessory
  const accSpec = resolveSkinSpec("accessory", normalized.accessory);
  if (accSpec) {
    const mount = char.kind === "human" ? char.torsoPivot : char.spinePivot;
    if (mount) {
      const built = buildAccessorySkinGroup(accSpec, char);
      mount.add(built.group);
      rig.equippedGearVisuals.accessory = {
        id: accSpec.id,
        nodes: [built.group],
        animGroup: built.animGroup,
        mode: built.mode,
        baseY: built.animGroup?.position?.y || 0,
      };
    }
  }

  syncBaseAvatarConflicts(rig, normalized);
  return normalized;
}

export function updateEquippedGearAnimation(rig, { stance = "idle", idleTime = 0 } = {}) {
  const char = rig?.character;
  const visuals = rig?.equippedGearVisuals;
  if (!char) return;

  if (char.traditionalCane && rig?.equippedGear?.weapon) {
    char.traditionalCane.visible = false;
  }

  if (!visuals) return;

  // Hide held weapon during vehicle/tool stances so it doesn't clip handlebars/fishing rod/cups
  const hideWeapon =
    stance === "bike" ||
    stance === "fish" ||
    stance === "snack" ||
    stance === "boat" ||
    stance === "cruise" ||
    stance === "cafe" ||
    stance === "ride";
  if (visuals.weapon?.nodes) {
    for (const node of visuals.weapon.nodes) {
      node.visible = !hideWeapon;
    }
  }

  const acc = visuals.accessory;
  if (acc?.animGroup) {
    if (acc.mode === "pendulum") {
      acc.animGroup.rotation.z = Math.sin(idleTime * 3.8) * 0.14;
      acc.animGroup.rotation.x = Math.cos(idleTime * 2.4) * 0.08;
    } else {
      acc.animGroup.rotation.z = idleTime * 1.15;
      acc.animGroup.position.y = acc.baseY + Math.sin(idleTime * 2.8) * 0.018;
    }
  }
}
