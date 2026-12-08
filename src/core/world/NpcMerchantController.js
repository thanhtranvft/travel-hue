import * as THREE from "three";
import { box, mat } from "../shared/architecture/shared.js";
import { addNpcFace } from "./NpcFace.js";
import { disposeOldScene } from "../shared/resources/sceneResources.js";
import { getNpcMerchantsForRegion } from "../progression/npcShopCatalog.js";

const NPC_INTERACT_RADIUS = 4.2;

function createMerchantSignTexture(spec) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    if (typeof ctx.createLinearGradient === "function") {
      const grad = ctx.createLinearGradient(0, 0, 512, 160);
      grad.addColorStop(0, spec.canopyA || "#1f7a6d");
      grad.addColorStop(1, spec.accent || "#2e9d8f");
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = spec.canopyA || "#1f7a6d";
    }
    ctx.fillRect?.(0, 0, 512, 160);

    ctx.strokeStyle = "#fff1c7";
    ctx.lineWidth = 6;
    ctx.strokeRect?.(8, 8, 496, 144);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 32px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText?.(spec.signLine1 || spec.shopTitle, 256, 60);

    ctx.fillStyle = "#ffe8a3";
    ctx.font = "bold 20px sans-serif";
    ctx.fillText?.(spec.signLine2 || "MUA BÁN & TRANG BỊ · [G]", 256, 112);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createMerchantNpcActor(spec) {
  const g = new THREE.Group();
  g.position.set(0, 0, -0.45);
  g.userData.dynamicAnimated = true;

  g.add(
    box([0.16, 0.52, 0.16], "#26323d", [-0.1, 0.26, 0]),
    box([0.16, 0.52, 0.16], "#26323d", [0.1, 0.26, 0]),
    box([0.42, 0.56, 0.24], spec.shirt || "#1f7a6d", [0, 0.81, 0]),
    box([0.34, 0.44, 0.03], spec.apron || "#f3c778", [0, 0.72, 0.125]),
  );

  const armL = box([0.11, 0.4, 0.11], spec.shirt || "#1f7a6d", [-0.27, 0.84, 0.06]);
  const armR = box([0.11, 0.4, 0.11], spec.shirt || "#1f7a6d", [0.27, 0.84, 0.06]);
  g.add(armL, armR);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.175, 10, 8),
    mat("#f3ceb0", 0.74),
  );
  head.position.set(0, 1.27, 0);
  addNpcFace(head, 0.175);
  g.add(head);

  if (spec.hat === "non-la") {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 0.19, 14),
      mat("#e5cf95", 0.82),
    );
    cone.position.set(0, 1.48, 0);
    g.add(cone);
  } else {
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5),
      mat(spec.apron || "#d99242", 0.7),
    );
    cap.position.set(0, 1.31, 0);
    g.add(cap);
  }

  return { group: g, armL, armR, head };
}

function createMerchantStallMesh(spec, baseY) {
  const root = new THREE.Group();
  root.name = `npc-merchant-${spec.id}`;
  root.position.set(spec.x, baseY, spec.z);
  root.rotation.y = Number.isFinite(spec.yaw) ? spec.yaw : 0;

  // Low stone terrace pad
  const pad = box([3.4, 0.14, 2.8], "#d4cfc4", [0, -0.04, 0.25]);
  pad.receiveShadow = true;
  root.add(pad);

  // Wooden counter
  const body = box([2.1, 0.84, 0.78], "#6b472d", [0, 0.45, 0.2]);
  body.castShadow = body.receiveShadow = true;
  const trim = box([2.18, 0.14, 0.84], spec.accent || "#2e9d8f", [0, 0.14, 0.2]);
  const top = box([2.26, 0.08, 0.92], "#f4ebd7", [0, 0.9, 0.2]);
  top.castShadow = top.receiveShadow = true;
  root.add(trim, body, top);

  // Canopy poles & striped awning
  for (const px of [-1.02, 1.02]) {
    for (const pz of [-0.62, 0.62]) {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.032, 0.036, 1.98, 8),
        mat("#4e3e30", 0.72),
      );
      pole.position.set(px, 1.0, pz);
      pole.castShadow = true;
      root.add(pole);
    }
  }

  const stripeCount = 6;
  const stripeW = 2.48 / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    const sx = -1.24 + stripeW * (i + 0.5);
    const tile = box(
      [stripeW + 0.01, 0.08, 1.66],
      i % 2 === 0 ? spec.canopyA || "#1f7a6d" : spec.canopyB || "#f9f1df",
      [sx, 2.04, 0.06],
    );
    tile.rotation.x = 0.12;
    tile.castShadow = true;
    root.add(tile);
  }

  // Painted signboard
  const signTex = createMerchantSignTexture(spec);
  if (signTex) {
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      roughness: 0.5,
      side: THREE.DoubleSide,
    });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.54), signMat);
    sign.position.set(0, 1.72, 0.74);
    root.add(sign);
  }

  // Hanging amber shop lantern
  const lanternMat = new THREE.MeshStandardMaterial({
    color: "#fff1c2",
    emissive: "#ffb748",
    emissiveIntensity: 0.95,
    roughness: 0.3,
  });
  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), lanternMat);
  lantern.position.set(-0.92, 1.78, 0.72);
  root.add(lantern);

  // Decorative shop wares on counter (jade potion jar, pouch, scroll)
  const jar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.1, 0.22, 10),
    mat("#38d9a9", 0.32),
  );
  jar.position.set(-0.55, 1.05, 0.25);
  const redJar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075, 0.095, 0.2, 10),
    mat("#ff7b5c", 0.35),
  );
  redJar.position.set(-0.32, 1.04, 0.28);
  const crate = box([0.36, 0.16, 0.26], "#c79b5a", [0.55, 1.02, 0.22]);
  root.add(jar, redJar, crate);

  // Ground halo ring to clearly signal interactive shopkeeper
  const haloGeo = new THREE.RingGeometry(1.45, 1.62, 28);
  haloGeo.rotateX(-Math.PI / 2);
  const haloMat = new THREE.MeshBasicMaterial({
    color: "#ffd36a",
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const halo = new THREE.Mesh(haloGeo, haloMat);
  halo.position.set(0, 0.04, 0.95);
  root.add(halo);

  const actor = createMerchantNpcActor(spec);
  root.add(actor.group);

  return { spec, root, actor, halo, haloMat, baseY };
}

export class NpcMerchantController {
  constructor(game) {
    this.game = game;
    this.root = new THREE.Group();
    this.root.name = "rpg-npc-merchants";
    game?.scene?.add(this.root);

    this.stalls = [];
    this.lastRegionId = null;
    this.nearNpc = null;
    this.promptBtn = null;
    this._promptBound = false;
    this.onRegionChanged();
  }

  attachScene(scene) {
    this.root.removeFromParent();
    scene?.add(this.root);
  }

  _ensurePromptEl() {
    if (this._promptBound || typeof document === "undefined") {
      return this.promptBtn;
    }
    this._promptBound = true;
    const host = document.querySelector(".hud") || document.querySelector("#app");
    if (!host) return null;
    let btn = document.querySelector("#npc-shop-prompt");
    if (!btn) {
      btn = document.createElement("button");
      btn.id = "npc-shop-prompt";
      btn.type = "button";
      btn.className = "npc-shop-prompt";
      btn.hidden = true;
      btn.addEventListener("click", () => {
        this.handleKeyG();
      });
      host.append(btn);
    }
    this.promptBtn = btn;
    return btn;
  }

  clear() {
    for (const stall of this.stalls) {
      stall.root.removeFromParent();
      disposeOldScene(stall.root, new THREE.Group());
    }
    this.stalls = [];
    this.nearNpc = null;
    if (this.promptBtn) this.promptBtn.hidden = true;
  }

  onRegionChanged() {
    this.clear();
    const world = this.game?.world;
    const regionId = world?.region?.id || null;
    this.lastRegionId = regionId;
    if (!regionId) return;

    const specs = getNpcMerchantsForRegion(regionId);
    for (const spec of specs) {
      const gy = world?.groundAt?.(spec.x, spec.z, spec.y ?? 0.25);
      const baseY = Number.isFinite(gy) ? gy : spec.y ?? 0.25;
      const stall = createMerchantStallMesh(spec, baseY);
      this.root.add(stall.root);
      this.stalls.push(stall);
    }
  }

  getNearbyNpc() {
    return this.nearNpc;
  }

  getDistanceToNpc(npcId) {
    const pos = this.game?.bike?.position;
    if (!pos) return Infinity;
    const stall = this.stalls.find((s) => s.spec.id === npcId);
    if (!stall) return Infinity;
    return Math.hypot(pos.x - stall.spec.x, pos.z - stall.spec.z);
  }

  getMinimapEntities() {
    return this.stalls.map((s) => ({
      id: s.spec.id,
      x: s.spec.x,
      z: s.spec.z,
      name: s.spec.name,
      shopTitle: s.spec.shopTitle,
      accent: s.spec.accent,
      nearby: this.nearNpc?.id === s.spec.id,
    }));
  }

  handleKeyG() {
    if (!this.nearNpc || this.game?.sessionActive === false) return false;
    this.game?.openInventoryShop?.({
      tab: "shop",
      npcId: this.nearNpc.id,
    });
    return true;
  }

  update(_dt, elapsed) {
    const g = this.game;
    const regionId = g?.world?.region?.id || null;
    if (regionId && regionId !== this.lastRegionId) {
      this.onRegionChanged();
    }

    const promptEl = this._ensurePromptEl();
    const pos = g?.bike?.position;
    const busy =
      !pos ||
      g?.sessionActive === false ||
      g?.isLoadingRegion ||
      g?.combatStats?.isKoActive?.() ||
      g?.riverActivities?.isActive?.() ||
      g?.cafeLounge?.isActive?.() ||
      g?.snackStalls?.isActive?.() ||
      g?.youthRides?.isActive?.() ||
      g?.binoculars?.isActive?.();

    let bestNpc = null;
    let bestDist = Infinity;

    for (const stall of this.stalls) {
      const dist = pos ? Math.hypot(pos.x - stall.spec.x, pos.z - stall.spec.z) : Infinity;
      const isNear = !busy && dist <= NPC_INTERACT_RADIUS;
      if (isNear && dist < bestDist) {
        bestDist = dist;
        bestNpc = stall.spec;
      }

      // Gentle idle shopkeeper wave / halo pulse
      const waveSpeed = dist < 12 ? 3.2 : 1.5;
      stall.actor.armR.rotation.x = isNear
        ? -0.85 + Math.sin(elapsed * 5.2) * 0.35
        : Math.sin(elapsed * waveSpeed) * 0.14;
      stall.actor.armL.rotation.x = Math.cos(elapsed * waveSpeed) * 0.08;
      stall.actor.head.rotation.y = Math.sin(elapsed * 1.1) * 0.16;
      if (stall.halo && stall.haloMat) {
        const pulse = 1 + Math.sin(elapsed * 3.4) * 0.05;
        stall.halo.scale.setScalar(isNear ? pulse * 1.08 : pulse);
        stall.haloMat.opacity = isNear ? 0.85 : 0.42;
      }
    }

    this.nearNpc = bestNpc;
    if (promptEl) {
      if (bestNpc) {
        const label = `🏪 ${bestNpc.name} · ${bestNpc.shopTitle} [G]`;
        if (promptEl.textContent !== label) promptEl.textContent = label;
        if (promptEl.hidden) promptEl.hidden = false;
      } else if (!promptEl.hidden) {
        promptEl.hidden = true;
      }
    }
  }

  dispose() {
    this.clear();
    this.root.removeFromParent();
    this.promptBtn?.remove?.();
    this.promptBtn = null;
  }
}
