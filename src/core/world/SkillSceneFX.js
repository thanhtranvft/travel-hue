import * as THREE from "three";

const FX_PALETTES = Object.freeze({
  "wind-stride": { main: "#62b6ff", sub: "#d7f0ff" },
  "sprint-dash": { main: "#46a8ff", sub: "#b8e6ff" },
  "scarf-guard": { main: "#ff6e68", sub: "#ffe1ad" },
  "royal-crest": { main: "#ffbf47", sub: "#7bd3ff" },
  "blossom-breeze": { main: "#ff88b2", sub: "#ffe3ef" },
  "ribbon-evade": { main: "#ff6ea4", sub: "#ffd4e8" },
  "petal-ring": { main: "#f783b8", sub: "#fff0b8" },
  "mai-blossom-storm": { main: "#ffd258", sub: "#ff90bc" },
  "scent-trail": { main: "#f2aa4c", sub: "#ffe9b8" },
  "paw-dash": { main: "#ffa23c", sub: "#fff0c4" },
  "sonic-bark": { main: "#ffbe48", sub: "#8de8ff" },
  "golden-hound": { main: "#ffd145", sub: "#ff8c42" },
  "feline-grace": { main: "#ffb038", sub: "#fff3c2" },
  "cat-leap": { main: "#ff9e2c", sub: "#ffe69c" },
  "amber-reflex": { main: "#ffbe4d", sub: "#90f0d8" },
  "solar-cat": { main: "#ffd447", sub: "#ff7947" },
  "silk-grace": { main: "#f2ebd9", sub: "#8fe6cf" },
  "silk-glide": { main: "#9ae9d6", sub: "#fff8e8" },
  "poem-shield": { main: "#ffe3a8", sub: "#8eead0" },
  "lotus-bloom": { main: "#ff8ec7", sub: "#ffe39c" },
  "steady-hoof": { main: "#e09f4a", sub: "#ffe5b5" },
  "horn-charge": { main: "#ef9438", sub: "#ffd787" },
  "bronze-bell": { main: "#e8b44c", sub: "#b7ffe5" },
  "golden-bull": { main: "#ffbe3b", sub: "#ff7238" },
  "iron-hide": { main: "#6f889e", sub: "#cde2f5" },
  "stampede-rush": { main: "#5e89b8", sub: "#c8e3ff" },
  "earth-stomp": { main: "#d68f49", sub: "#ffe2a6" },
  "obsidian-titan": { main: "#ffae38", sub: "#8eb8ff" },
  "ink-wisdom": { main: "#78c2ad", sub: "#ffe8ad" },
  "calligraphy-ink": { main: "#64b8d6", sub: "#ffe7a8" },
  "imperial-seal": { main: "#f3c15c", sub: "#8ae8cf" },
  "imperial-decree": { main: "#ffd75e", sub: "#96f2d7" },
  "crimson-thrust": { main: "#ff5c4d", sub: "#ffd2a6" },
  "sky-cleave": { main: "#5ac8ff", sub: "#fff3c4" },
  "jade-thrust": { main: "#46e0b8", sub: "#ffe0f0" },
  "petal-leap": { main: "#ff72b6", sub: "#fff2be" },
  "fang-pierce": { main: "#ff8c3a", sub: "#ffeab0" },
  "fang-slam": { main: "#ffae3d", sub: "#8fe3ff" },
  "claw-pierce": { main: "#ff9b30", sub: "#fff3c2" },
  "claw-dive": { main: "#ff6e42", sub: "#ffe28a" },
  "lotus-thrust": { main: "#74e8cc", sub: "#fff8eb" },
  "lotus-leap": { main: "#ffa6d5", sub: "#e8fff7" },
  "horn-impale": { main: "#ff9933", sub: "#ffe6a3" },
  "bull-slam": { main: "#ffb838", sub: "#ff6b35" },
  "iron-impale": { main: "#7298bd", sub: "#d9ecff" },
  "titan-slam": { main: "#ff9f40", sub: "#85b8ff" },
  "brush-pierce": { main: "#4ec4e6", sub: "#ffeaa8" },
  "ink-slam": { main: "#f5c256", sub: "#7be6cb" },
});

const DEFAULT_PALETTE = Object.freeze({ main: "#ffd36a", sub: "#86ebd1" });
const MAX_BURSTS = 12;

export function getSkillFxPalette(fxType) {
  if (typeof fxType === "string" && FX_PALETTES[fxType]) {
    return FX_PALETTES[fxType];
  }
  return DEFAULT_PALETTE;
}

export class SkillSceneFX {
  constructor(scene = null) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.name = "skill-scene-fx";
    this.scene?.add(this.root);

    this.burstGeo = new THREE.RingGeometry(0.55, 0.92, 32);
    this.burstGeo.rotateX(-Math.PI / 2);
    this.glyphGeo = new THREE.RingGeometry(0.42, 0.62, 8);
    this.glyphGeo.rotateX(-Math.PI / 2);
    this.pillarGeo = new THREE.CylinderGeometry(0.65, 0.88, 1.8, 24, 1, true);
    this.projCoreGeo = new THREE.SphereGeometry(0.24, 10, 8);
    this.projTrailGeo = new THREE.ConeGeometry(0.18, 1.15, 8);
    this.projTrailGeo.rotateX(-Math.PI / 2);
    this.projHaloGeo = new THREE.RingGeometry(0.32, 0.48, 8);
    this.burstPool = [];
    this.projectilePool = [];

    this.auraGroup = new THREE.Group();
    this.auraGroup.visible = false;
    this.auraRingMat = new THREE.MeshBasicMaterial({
      color: DEFAULT_PALETTE.main,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.auraRing = new THREE.Mesh(
      new THREE.RingGeometry(0.75, 1.06, 28),
      this.auraRingMat,
    );
    this.auraRing.rotation.x = -Math.PI / 2;
    this.auraRing.position.y = 0.09;

    this.shieldHaloMat = new THREE.MeshBasicMaterial({
      color: DEFAULT_PALETTE.sub,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    this.shieldHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.88, 0.04, 8, 28),
      this.shieldHaloMat,
    );
    this.shieldHalo.position.y = 0.96;
    this.shieldHalo.visible = false;

    this.auraGroup.add(this.auraRing, this.shieldHalo);
    this.root.add(this.auraGroup);
    this.disposed = false;
  }

  attachScene(scene) {
    this.scene = scene;
    this.root.removeFromParent();
    scene?.add(this.root);
  }

  spawnSkillProjectile(detail = {}) {
    if (this.disposed) return null;
    const ox = Number.isFinite(detail.originX) ? Number(detail.originX) : Number(detail.x);
    const oz = Number.isFinite(detail.originZ) ? Number(detail.originZ) : Number(detail.z);
    const dx = Number(detail.destX);
    const dz = Number(detail.destZ);
    if (!Number.isFinite(ox) || !Number.isFinite(oz) || !Number.isFinite(dx) || !Number.isFinite(dz)) {
      return null;
    }
    const oy = (Number.isFinite(detail.originY) ? Number(detail.originY) : Number(detail.y) || 0.25) + 0.95;
    const dy = (Number.isFinite(detail.destY) ? Number(detail.destY) : Number(detail.y) || 0.25) + 0.78;
    const pal = getSkillFxPalette(detail.fxType);
    const skillTier = Math.max(1, Math.min(6, Number(detail.skillTier) || 1));
    const dist = Math.hypot(dx - ox, dz - oz);
    const travelSec = Math.max(0.18, Math.min(0.36, 0.14 + dist * 0.015));

    let proj = this.projectilePool.find((p) => !p.active);
    if (!proj) {
      if (this.projectilePool.length < MAX_BURSTS) {
        const coreMat = new THREE.MeshBasicMaterial({
          color: pal.sub,
          transparent: true,
          opacity: 0.96,
          depthWrite: false,
        });
        const core = new THREE.Mesh(this.projCoreGeo, coreMat);
        const trailMat = new THREE.MeshBasicMaterial({
          color: pal.main,
          transparent: true,
          opacity: 0.84,
          depthWrite: false,
        });
        const trail = new THREE.Mesh(this.projTrailGeo, trailMat);
        trail.position.z = -0.62;
        const haloMat = new THREE.MeshBasicMaterial({
          color: pal.main,
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const halo = new THREE.Mesh(this.projHaloGeo, haloMat);
        const group = new THREE.Group();
        group.visible = false;
        group.add(core, trail, halo);
        this.root.add(group);
        proj = {
          group,
          core,
          coreMat,
          trail,
          trailMat,
          halo,
          haloMat,
          active: false,
          age: 0,
          duration: travelSec,
          ox,
          oy,
          oz,
          dx,
          dy,
          dz,
          arcHeight: 0.45,
          detail: null,
        };
        this.projectilePool.push(proj);
      } else {
        proj = this.projectilePool[0];
      }
    }

    proj.active = true;
    proj.age = 0;
    proj.duration = travelSec;
    proj.ox = ox;
    proj.oy = oy;
    proj.oz = oz;
    proj.dx = dx;
    proj.dy = dy;
    proj.dz = dz;
    proj.arcHeight = detail.animStyle === "jump-slam" ? Math.min(2.2, 0.55 + dist * 0.1) : 0.3;
    proj.detail = {
      ...detail,
      x: dx,
      y: (Number.isFinite(detail.destY) ? Number(detail.destY) : Number(detail.y) || 0.25),
      z: dz,
      zoneRadius: Number(detail.burstRadius || detail.aoeRadius) || (detail.isRage ? 4.6 : 3.2),
    };
    proj.coreMat.color.set(pal.sub);
    proj.coreMat.opacity = 0.96;
    proj.trailMat.color.set(pal.main);
    proj.trailMat.opacity = 0.84;
    proj.haloMat.color.set(pal.main);
    proj.haloMat.opacity = 0.86;
    const scale = 0.92 + (skillTier - 1) * 0.1;
    proj.group.scale.setScalar(scale);
    proj.group.position.set(ox, oy, oz);
    proj.group.rotation.set(0, Math.atan2(dx - ox, dz - oz), 0);
    proj.group.visible = true;
    return proj;
  }

  spawnSkillBurst(detail = {}) {
    if (this.disposed) return;
    const x = Number(detail.x);
    const z = Number(detail.z);
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    const y = Number.isFinite(detail.y) ? detail.y : 0.25;
    const pal = getSkillFxPalette(detail.fxType);
    const isRage = Boolean(
      detail.isRage || detail.category === "rage" || detail.slot === "rage",
    );
    const skillTier = Math.max(1, Math.min(6, Number(detail.skillTier) || 1));
    const tierScale = 1 + (skillTier - 1) * 0.09;
    const zoneRadius =
      Math.max(1.8, Math.min(16, Number(detail.zoneRadius) || (isRage ? 5.6 : 3.2))) *
      tierScale;

    let slot = this.burstPool.find((b) => !b.active);
    if (!slot) {
      if (this.burstPool.length < MAX_BURSTS) {
        const ringMat = new THREE.MeshBasicMaterial({
          color: pal.main,
          transparent: true,
          opacity: 0.9,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const ring = new THREE.Mesh(this.burstGeo, ringMat);
        const glyphMat = new THREE.MeshBasicMaterial({
          color: pal.sub,
          transparent: true,
          opacity: 0.75,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const glyph = new THREE.Mesh(this.glyphGeo, glyphMat);
        glyph.position.y = 0.03;
        const pillarMat = new THREE.MeshBasicMaterial({
          color: pal.sub,
          transparent: true,
          opacity: 0.45,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const pillar = new THREE.Mesh(this.pillarGeo, pillarMat);
        pillar.position.y = 0.9;
        const group = new THREE.Group();
        group.visible = false;
        group.add(ring, glyph, pillar);
        this.root.add(group);
        slot = {
          group,
          ring,
          ringMat,
          glyph,
          glyphMat,
          pillar,
          pillarMat,
          age: 0,
          duration: 0.7,
          maxScale: 4,
          active: false,
        };
        this.burstPool.push(slot);
      } else {
        slot = this.burstPool[0];
      }
    }

    slot.active = true;
    slot.age = 0;
    slot.duration = (isRage ? 0.95 : 0.65) + (skillTier - 1) * 0.04;
    slot.maxScale = zoneRadius;
    slot.ringMat.color.set(pal.main);
    slot.ringMat.opacity = 0.92;
    slot.glyphMat.color.set(pal.sub);
    slot.glyphMat.opacity = skillTier >= 2 || isRage ? 0.82 : 0.45;
    slot.glyph.visible = skillTier >= 2 || isRage || detail.martialStyle === "bagua-ward";
    slot.glyph.scale.setScalar(0.65);
    slot.glyph.rotation.y = 0;
    slot.pillarMat.color.set(pal.sub);
    slot.pillarMat.opacity = isRage ? 0.56 : 0.36 + (skillTier - 1) * 0.03;
    slot.pillar.visible = true;
    slot.ring.scale.setScalar(0.8);
    slot.pillar.scale.set(0.75 * tierScale, isRage ? 1.45 : 0.95 * tierScale, 0.75 * tierScale);
    slot.group.position.set(x, y + 0.12, z);
    slot.group.visible = true;
  }

  update(dt, elapsed, playerPos = null, state = {}) {
    if (this.disposed) return;

    const hasPos =
      playerPos && Number.isFinite(playerPos.x) && Number.isFinite(playerPos.z);
    const showAura =
      hasPos &&
      (Boolean(state.rageActive) ||
        Boolean(state.shielded) ||
        Boolean(state.showCasterAura && state.activeFxType));

    if (showAura) {
      const pal = getSkillFxPalette(state.activeFxType);
      this.auraGroup.visible = true;
      this.auraGroup.position.set(
        playerPos.x,
        Number.isFinite(playerPos.y) ? playerPos.y : 0.25,
        playerPos.z,
      );
      this.auraRing.visible = Boolean(state.rageActive || (state.showCasterAura && state.activeFxType));
      this.auraRingMat.color.set(pal.main);
      const pulse = state.rageActive
        ? 1.18 + Math.sin(elapsed * 8.5) * 0.12
        : 0.96 + Math.sin(elapsed * 5.2) * 0.06;
      this.auraRing.scale.setScalar(pulse);
      this.auraRing.rotation.z = elapsed * (state.rageActive ? 2.4 : 1.3);
      this.auraRingMat.opacity = state.rageActive ? 0.78 : 0.56;

      this.shieldHalo.visible = Boolean(state.shielded);
      if (state.shielded) {
        this.shieldHaloMat.color.set(pal.sub || DEFAULT_PALETTE.sub);
        this.shieldHalo.rotation.y = elapsed * 2.2;
        this.shieldHalo.rotation.x = Math.sin(elapsed * 2.6) * 0.25;
      }
    } else {
      this.auraGroup.visible = false;
    }

    for (let i = 0; i < this.projectilePool.length; i++) {
      const pr = this.projectilePool[i];
      if (!pr.active) continue;
      pr.age += dt;
      const t = Math.min(1, pr.age / pr.duration);
      const arcLift = Math.sin(t * Math.PI) * pr.arcHeight;
      pr.group.position.set(
        pr.ox + (pr.dx - pr.ox) * t,
        pr.oy + (pr.dy - pr.oy) * t + arcLift,
        pr.oz + (pr.dz - pr.oz) * t,
      );
      pr.halo.rotation.z = pr.age * 12;
      if (t >= 1) {
        pr.active = false;
        pr.group.visible = false;
        if (pr.detail) {
          this.spawnSkillBurst(pr.detail);
        }
      }
    }

    for (let i = 0; i < this.burstPool.length; i++) {
      const b = this.burstPool[i];
      if (!b.active) continue;
      b.age += dt;
      const t = Math.min(1, b.age / b.duration);
      const ease = 1 - Math.pow(1 - t, 2);
      b.ring.scale.setScalar(0.8 + ease * b.maxScale);
      b.ringMat.opacity = 0.92 * (1 - t);
      if (b.glyph.visible) {
        b.glyph.scale.setScalar(0.65 + ease * (b.maxScale * 0.85));
        b.glyph.rotation.y = ease * Math.PI * 0.9;
        b.glyphMat.opacity = 0.82 * (1 - t);
      }
      b.pillar.scale.set(0.8 + ease * (b.maxScale * 0.35), 1 + t * 0.9, 0.8 + ease * (b.maxScale * 0.35));
      b.pillarMat.opacity = 0.45 * (1 - t);
      if (t >= 1) {
        b.active = false;
        b.group.visible = false;
      }
    }
  }

  dispose() {
    this.disposed = true;
    this.root.removeFromParent();
    this.burstGeo.dispose();
    this.glyphGeo.dispose();
    this.pillarGeo.dispose();
    this.projCoreGeo.dispose();
    this.projTrailGeo.dispose();
    this.projHaloGeo.dispose();
    this.auraRing.geometry?.dispose?.();
    this.auraRingMat.dispose();
    this.shieldHalo.geometry?.dispose?.();
    this.shieldHaloMat.dispose();
    for (const pr of this.projectilePool) {
      pr.coreMat.dispose();
      pr.trailMat.dispose();
      pr.haloMat.dispose();
      pr.group.removeFromParent();
    }
    this.projectilePool.length = 0;
    for (const b of this.burstPool) {
      b.ringMat.dispose();
      b.glyphMat.dispose();
      b.pillarMat.dispose();
      b.group.removeFromParent();
    }
    this.burstPool.length = 0;
  }
}
