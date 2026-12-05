import * as THREE from "three";

const FX_PALETTE = {
  "crimson-dash": { main: "#ff5c4d", sub: "#ffd26b" },
  "wind-lunge": { main: "#ffd26b", sub: "#fff2c6" },
  "drum-blaze": { main: "#ff4f45", sub: "#ffcf4d" },
  "petal-hop": { main: "#ff74a6", sub: "#ffe0ed" },
  "cheer-wave": { main: "#ff8fb9", sub: "#ffd8ea" },
  "phoenix-petals": { main: "#ff5c8a", sub: "#ffb84d" },
  "scent-beacon": { main: "#ffbe4f", sub: "#fff0b3" },
  "puppy-pounce": { main: "#ffad42", sub: "#ffe8a6" },
  "golden-whirlwind": { main: "#ffd24d", sub: "#ff8c2e" },
  "velvet-step": { main: "#ff9b3d", sub: "#ffe4b5" },
  "wall-reflex": { main: "#ffb14d", sub: "#fff0cb" },
  "amber-gaze": { main: "#ff7f1f", sub: "#ffd36a" },
  "conical-breeze": { main: "#86ebd1", sub: "#fff5d6" },
  "silk-ward": { main: "#b5f2e1", sub: "#fff5d9" },
  "lotus-symphony": { main: "#ff85be", sub: "#9ef0d7" },
  "golden-bell": { main: "#ffd354", sub: "#fff5c8" },
  "bronze-stride": { main: "#e3a644", sub: "#ffe7ab" },
  "daisy-avenue": { main: "#ffe052", sub: "#fff7cf" },
  "horn-charge": { main: "#5bc0f0", sub: "#d8a85e" },
  "horn-shield": { main: "#46a7db", sub: "#f0c878" },
  "bronze-shockwave": { main: "#4eb5e8", sub: "#ffc65c" },
  "ink-ward": { main: "#f2c66d", sub: "#6ee0c4" },
  "calligraphy-seal": { main: "#f5cb6e", sub: "#4fcaa9" },
  "imperial-seal": { main: "#ffd76b", sub: "#52d1b2" },
};

export function getSkillFxPalette(fxType) {
  return FX_PALETTE[fxType] || { main: "#f6d59b", sub: "#6fe0c3" };
}

const MAX_BURSTS = 6;
const MAX_ZONES = 4;
const MAX_HIGHLIGHT_RINGS = 4;

export class SkillWorldFX {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.name = "character-skill-fx";
    this.scene?.add(this.root);

    this.burstGeo = new THREE.RingGeometry(0.45, 0.82, 28);
    this.burstGeo.rotateX(-Math.PI / 2);

    this.zoneGeo = new THREE.RingGeometry(0.84, 1.0, 36);
    this.zoneGeo.rotateX(-Math.PI / 2);

    this.zoneInnerGeo = new THREE.CircleGeometry(0.95, 28);
    this.zoneInnerGeo.rotateX(-Math.PI / 2);

    this.beaconGeo = new THREE.ConeGeometry(0.28, 0.68, 4);
    this.beaconGeo.rotateX(Math.PI / 2);

    this.highlightGeo = new THREE.TorusGeometry(0.75, 0.05, 6, 24);
    this.highlightGeo.rotateX(Math.PI / 2);

    this.burstPool = [];
    this.zonePool = [];
    this.highlightPool = [];

    this.auraGroup = new THREE.Group();
    this.auraGroup.visible = false;
    this.auraRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.048, 8, 32),
      new THREE.MeshBasicMaterial({
        color: "#ffd36a",
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
      }),
    );
    this.auraRing.rotation.x = Math.PI / 2;
    this.auraRing.position.y = 0.2;
    this.shieldHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.88, 0.042, 8, 30),
      new THREE.MeshBasicMaterial({
        color: "#86ebd1",
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    );
    this.shieldHalo.position.y = 0.95;
    this.shieldHalo.visible = false;
    this.auraGroup.add(this.auraRing, this.shieldHalo);
    this.root.add(this.auraGroup);

    this.beaconMesh = new THREE.Mesh(
      this.beaconGeo,
      new THREE.MeshBasicMaterial({
        color: "#ffbe4f",
        transparent: true,
        opacity: 0.9,
      }),
    );
    this.beaconMesh.visible = false;
    this.root.add(this.beaconMesh);

    this.disposed = false;
  }

  attachScene(scene) {
    this.scene = scene;
    this.root.removeFromParent();
    scene?.add(this.root);
  }

  spawnSkillBurst({
    x = 0,
    y = 0.25,
    z = 0,
    fxType = "crimson-dash",
    zoneRadius = 0,
    durationMs = 0,
    slot = "active1",
  } = {}) {
    if (this.disposed) return;
    const palette = getSkillFxPalette(fxType);

    let bSlot = this.burstPool.find((item) => !item.active);
    if (!bSlot) {
      if (this.burstPool.length < MAX_BURSTS) {
        const mat = new THREE.MeshBasicMaterial({
          color: palette.main,
          transparent: true,
          opacity: 0.9,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(this.burstGeo, mat);
        mesh.visible = false;
        this.root.add(mesh);
        bSlot = { mesh, mat, active: false, age: 0, duration: 0.6, maxScale: 4 };
        this.burstPool.push(bSlot);
      } else {
        bSlot = this.burstPool[0];
      }
    }

    bSlot.active = true;
    bSlot.age = 0;
    bSlot.duration = slot === "rage" ? 0.82 : 0.56;
    bSlot.maxScale = zoneRadius > 2 ? Math.min(8.5, zoneRadius * 1.15) : slot === "rage" ? 5.2 : 3.4;
    bSlot.mat.color.set(palette.main);
    bSlot.mat.opacity = 0.92;
    bSlot.mesh.position.set(x, (y || 0.25) + 0.16, z);
    bSlot.mesh.scale.setScalar(1);
    bSlot.mesh.visible = true;

    if (
      (fxType === "calligraphy-seal" || fxType === "imperial-seal" || fxType === "lotus-symphony") &&
      zoneRadius > 1 &&
      durationMs > 1200
    ) {
      this.spawnZoneDisc({ x, y, z, fxType, radius: zoneRadius, durationMs });
    }
  }

  spawnZoneDisc({
    x = 0,
    y = 0.25,
    z = 0,
    fxType = "calligraphy-seal",
    radius = 6,
    durationMs = 6000,
  } = {}) {
    if (this.disposed) return;
    const palette = getSkillFxPalette(fxType);
    let zSlot = this.zonePool.find((zItem) => !zItem.active);
    if (!zSlot) {
      if (this.zonePool.length < MAX_ZONES) {
        const group = new THREE.Group();
        const ringMat = new THREE.MeshBasicMaterial({
          color: palette.main,
          transparent: true,
          opacity: 0.72,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const fillMat = new THREE.MeshBasicMaterial({
          color: palette.sub,
          transparent: true,
          opacity: 0.16,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const ring = new THREE.Mesh(this.zoneGeo, ringMat);
        const fill = new THREE.Mesh(this.zoneInnerGeo, fillMat);
        group.add(fill, ring);
        group.visible = false;
        this.root.add(group);
        zSlot = { group, ringMat, fillMat, active: false, expiresAt: 0, radius: 6 };
        this.zonePool.push(zSlot);
      } else {
        zSlot = this.zonePool[0];
      }
    }
    zSlot.active = true;
    zSlot.expiresAt = Date.now() + Math.max(1500, durationMs);
    zSlot.radius = Math.max(2, Math.min(14, radius));
    zSlot.ringMat.color.set(palette.main);
    zSlot.fillMat.color.set(palette.sub);
    zSlot.group.position.set(x, (y || 0.25) + 0.08, z);
    zSlot.group.scale.setScalar(zSlot.radius);
    zSlot.group.visible = true;
  }

  update(
    dt,
    elapsed,
    {
      bike = null,
      buffs = null,
      beaconTarget = null,
      highlightTargets = [],
    } = {},
  ) {
    if (this.disposed) return;
    const now = Date.now();

    for (let i = 0; i < this.burstPool.length; i++) {
      const b = this.burstPool[i];
      if (!b.active) continue;
      b.age += dt;
      const t = b.age / b.duration;
      if (t >= 1) {
        b.active = false;
        b.mesh.visible = false;
        continue;
      }
      b.mesh.scale.setScalar(1 + t * b.maxScale);
      b.mat.opacity = 0.92 * (1 - t);
    }

    for (let i = 0; i < this.zonePool.length; i++) {
      const z = this.zonePool[i];
      if (!z.active) continue;
      const rem = z.expiresAt - now;
      if (rem <= 0) {
        z.active = false;
        z.group.visible = false;
        continue;
      }
      const fade = rem < 1000 ? rem / 1000 : 1;
      z.ringMat.opacity = 0.72 * fade;
      z.fillMat.opacity = 0.16 * fade;
      z.group.rotation.y = elapsed * 0.45;
    }

    const pos = bike?.position;
    if (pos && buffs) {
      const rageActive = now < (buffs.rageUntil || 0);
      const speedActive = now < (buffs.speedUntil || 0);
      const shieldActive = (buffs.shieldHits || 0) > 0 && now < (buffs.shieldUntil || 0);
      const immuneActive =
        now < (buffs.stunImmuneUntil || 0) ||
        now < (buffs.slowImmuneUntil || 0) ||
        now < (buffs.trafficImmuneUntil || 0);

      if (rageActive || speedActive || shieldActive || immuneActive) {
        const fxType = rageActive
          ? buffs.rageFxType || "drum-blaze"
          : buffs.lastFxType || "crimson-dash";
        const pal = getSkillFxPalette(fxType);
        this.auraGroup.visible = true;
        this.auraGroup.position.set(pos.x, pos.y, pos.z);
        this.auraRing.visible = rageActive || speedActive || immuneActive;
        this.auraRing.material.color.set(pal.main);
        const pulse = rageActive ? 1.18 + Math.sin(elapsed * 9) * 0.12 : 1.0 + Math.sin(elapsed * 6) * 0.06;
        this.auraRing.scale.setScalar(pulse);
        this.auraRing.rotation.z = elapsed * (rageActive ? 2.8 : 1.6);

        this.shieldHalo.visible = shieldActive;
        if (shieldActive) {
          this.shieldHalo.material.color.set(pal.sub || "#86ebd1");
          this.shieldHalo.rotation.y = elapsed * 2.1;
          this.shieldHalo.rotation.x = Math.sin(elapsed * 1.8) * 0.25;
        }
      } else {
        this.auraGroup.visible = false;
      }
    } else {
      this.auraGroup.visible = false;
    }

    if (pos && beaconTarget && Number.isFinite(beaconTarget.x) && Number.isFinite(beaconTarget.z)) {
      const dx = beaconTarget.x - pos.x;
      const dz = beaconTarget.z - pos.z;
      const yaw = Math.atan2(dx, dz);
      this.beaconMesh.visible = true;
      this.beaconMesh.position.set(
        pos.x + Math.sin(yaw) * 1.45,
        pos.y + 1.85 + Math.sin(elapsed * 5) * 0.08,
        pos.z + Math.cos(yaw) * 1.45,
      );
      this.beaconMesh.rotation.set(0, yaw, 0);
    } else {
      this.beaconMesh.visible = false;
    }

    const targets = Array.isArray(highlightTargets)
      ? highlightTargets.slice(0, MAX_HIGHLIGHT_RINGS)
      : [];
    while (this.highlightPool.length < targets.length) {
      const mat = new THREE.MeshBasicMaterial({
        color: "#ffd36a",
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.highlightGeo, mat);
      this.root.add(mesh);
      this.highlightPool.push({ mesh, mat });
    }
    for (let i = 0; i < this.highlightPool.length; i++) {
      const slot = this.highlightPool[i];
      const tgt = targets[i];
      if (!tgt) {
        slot.mesh.visible = false;
        continue;
      }
      slot.mesh.visible = true;
      slot.mesh.position.set(tgt.x, (tgt.y ?? 0.25) + 1.15 + Math.sin(elapsed * 4 + i) * 0.12, tgt.z);
      slot.mat.color.set(tgt.color || "#ffd36a");
      slot.mesh.scale.setScalar(1.1 + Math.sin(elapsed * 6 + i) * 0.14);
    }
  }

  dispose() {
    this.disposed = true;
    this.root.removeFromParent();
    this.burstGeo.dispose();
    this.zoneGeo.dispose();
    this.zoneInnerGeo.dispose();
    this.beaconGeo.dispose();
    this.highlightGeo.dispose();
    this.auraRing.geometry?.dispose?.();
    this.auraRing.material?.dispose?.();
    this.shieldHalo.geometry?.dispose?.();
    this.shieldHalo.material?.dispose?.();
    this.beaconMesh.material?.dispose?.();
    for (const b of this.burstPool) b.mat.dispose?.();
    for (const z of this.zonePool) {
      z.ringMat.dispose?.();
      z.fillMat.dispose?.();
    }
    for (const h of this.highlightPool) h.mat.dispose?.();
  }
}
