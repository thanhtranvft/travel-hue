import * as THREE from "three";
import {
  cleanOrbTier,
  generateRegionExpOrbs,
  ORB_PICKUP_RADIUS,
  ORB_TIERS,
  randomOrbRefreshMs,
} from "./expOrbs.js";

const MAX_ORB_INSTANCES = 160;
const MAX_BURST_POOL = 6;
const VISIBLE_RADIUS_SQ = 260 * 260;

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

export class ExpOrbWorldView {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.name = "heritage-exp-orbs";
    this.scene?.add(this.root);

    this.orbs = [];
    this.burstPool = [];
    this.disposed = false;

    this.coreGeo = new THREE.DodecahedronGeometry(0.42, 0);
    this.ringGeo = new THREE.TorusGeometry(0.64, 0.042, 6, 22);
    this.burstGeo = new THREE.RingGeometry(0.4, 0.72, 22);
    this.burstGeo.rotateX(-Math.PI / 2);

    this.coreMat = new THREE.MeshStandardMaterial({
      color: "#ffffff",
      roughness: 0.22,
      metalness: 0.3,
      emissive: "#6b3850",
      emissiveIntensity: 0.42,
    });
    this.ringMat = new THREE.MeshBasicMaterial({
      color: "#ffffff",
      transparent: true,
      opacity: 0.88,
    });

    this.coreMesh = new THREE.InstancedMesh(
      this.coreGeo,
      this.coreMat,
      MAX_ORB_INSTANCES,
    );
    this.coreMesh.name = "heritage-orb-cores";
    this.coreMesh.count = 0;
    this.coreMesh.frustumCulled = false;
    this.coreMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    this.ringMesh = new THREE.InstancedMesh(
      this.ringGeo,
      this.ringMat,
      MAX_ORB_INSTANCES,
    );
    this.ringMesh.name = "heritage-orb-rings";
    this.ringMesh.count = 0;
    this.ringMesh.frustumCulled = false;
    this.ringMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    this.root.add(this.coreMesh, this.ringMesh);
  }

  attachScene(scene) {
    this.scene = scene;
    this.root.removeFromParent();
    scene?.add(this.root);
  }

  sync(orbs = []) {
    const list = Array.isArray(orbs) ? orbs.slice(0, MAX_ORB_INSTANCES) : [];
    this.orbs = list;
    const count = list.length;
    this.coreMesh.count = count;
    this.ringMesh.count = count;

    for (let i = 0; i < count; i++) {
      const orb = list[i];
      const tier = ORB_TIERS[cleanOrbTier(orb.tier)] || ORB_TIERS.lotus;
      _color.set(tier?.color || "#ff88c2");
      this.coreMesh.setColorAt(i, _color);
      _color.set(tier?.accent || "#ffe3f1");
      this.ringMesh.setColorAt(i, _color);
    }

    if (this.coreMesh.instanceColor) {
      this.coreMesh.instanceColor.needsUpdate = true;
    }
    if (this.ringMesh.instanceColor) {
      this.ringMesh.instanceColor.needsUpdate = true;
    }
    this.updateMatrices(0, null);
  }

  updateMatrices(elapsed, playerPos) {
    const count = this.orbs.length;
    if (!count) return;
    const px = playerPos?.x ?? 0;
    const pz = playerPos?.z ?? 0;
    const hasPlayer = Boolean(playerPos && Number.isFinite(px) && Number.isFinite(pz));

    for (let i = 0; i < count; i++) {
      const orb = this.orbs[i];
      const dx = hasPlayer ? orb.x - px : 0;
      const dz = hasPlayer ? orb.z - pz : 0;
      const visible = !hasPlayer || dx * dx + dz * dz < VISIBLE_RADIUS_SQ;
      const tier = ORB_TIERS[cleanOrbTier(orb.tier)] || ORB_TIERS.lotus;
      const baseScale = tier?.scale || 1.0;

      if (!visible) {
        _dummy.position.set(orb.x, (orb.y || 0.25) + 1.0, orb.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        this.coreMesh.setMatrixAt(i, _dummy.matrix);
        this.ringMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      const phase = (i * 1.19) % (Math.PI * 2);
      const bob = Math.sin(elapsed * 2.5 + phase) * 0.14;
      const y = (orb.y || 0.25) + 1.02 + bob;

      _dummy.position.set(orb.x, y, orb.z);
      _dummy.rotation.set(
        Math.sin(elapsed * 1.4 + phase) * 0.22,
        elapsed * 1.65 + phase,
        0,
      );
      _dummy.scale.setScalar(baseScale);
      _dummy.updateMatrix();
      this.coreMesh.setMatrixAt(i, _dummy.matrix);

      _dummy.rotation.set(
        Math.PI * 0.36 + Math.sin(elapsed * 1.9 + phase) * 0.18,
        -elapsed * 1.2 + phase,
        0,
      );
      _dummy.scale.setScalar(baseScale * (1 + Math.sin(elapsed * 3.1 + phase) * 0.06));
      _dummy.updateMatrix();
      this.ringMesh.setMatrixAt(i, _dummy.matrix);
    }

    this.coreMesh.instanceMatrix.needsUpdate = true;
    this.ringMesh.instanceMatrix.needsUpdate = true;
  }

  spawnPickupBurst(x, y, z, tierId) {
    if (this.disposed) return;
    const tier = ORB_TIERS[cleanOrbTier(tierId)] || ORB_TIERS.lotus;
    let slot = this.burstPool.find((b) => !b.active);
    if (!slot) {
      if (this.burstPool.length < MAX_BURST_POOL) {
        const mat = new THREE.MeshBasicMaterial({
          color: tier.accent,
          transparent: true,
          opacity: 0.9,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(this.burstGeo, mat);
        mesh.visible = false;
        this.root.add(mesh);
        slot = { mesh, mat, age: 0, duration: 0.48, active: false };
        this.burstPool.push(slot);
      } else {
        slot = this.burstPool[0];
      }
    }
    slot.active = true;
    slot.age = 0;
    slot.duration = 0.48;
    slot.mat.color.set(tier.accent || "#ffe3f1");
    slot.mat.opacity = 0.92;
    slot.mesh.position.set(x, (y || 0.25) + 0.18, z);
    slot.mesh.scale.setScalar(1);
    slot.mesh.visible = true;
  }

  update(dt, elapsed, playerPos) {
    this.updateMatrices(elapsed, playerPos);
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
      b.mesh.scale.setScalar(1 + t * 2.5);
      b.mat.opacity = 0.92 * (1 - t);
    }
  }

  dispose() {
    this.disposed = true;
    this.root.removeFromParent();
    this.coreMesh.dispose?.();
    this.ringMesh.dispose?.();
    this.coreGeo.dispose?.();
    this.ringGeo.dispose?.();
    this.burstGeo.dispose?.();
    this.coreMat.dispose?.();
    this.ringMat.dispose?.();
    for (const b of this.burstPool) {
      b.mat.dispose?.();
      b.mesh.removeFromParent();
    }
    this.burstPool.length = 0;
  }
}

export class ExpOrbController {
  constructor(game) {
    this.game = game;
    this.orbs = [];
    this.pendingPickups = new Set();
    this.nextRefreshAt = Date.now() + randomOrbRefreshMs();
    this.worldView = new ExpOrbWorldView(game.scene);
  }

  attachScene(scene) {
    this.worldView.attachScene(scene);
  }

  onRegionChanged() {
    this.pendingPickups.clear();
    if (this.game.online) {
      this.orbs = [];
      this.worldView.sync([]);
      return;
    }
    this.spawnLocalOrbs();
  }

  spawnLocalOrbs() {
    const world = this.game.world;
    if (!world?.region) return;
    const region = world.region;
    this.orbs = generateRegionExpOrbs(region, {
      idPrefix: `${region.id}-orb-${Date.now()}`,
      extraRoads: world.renderRoads || [],
      canPlace: (x, z) =>
        typeof world.canPlaceCharm === "function"
          ? world.canPlaceCharm(x, z)
          : world.canRide(x, z),
      groundAt: (x, z) => world.groundAt(x, z),
    });
    this.nextRefreshAt = Date.now() + randomOrbRefreshMs();
    this.worldView.sync(this.orbs);
  }

  applyServerOrbs(message) {
    if (!message || message.region !== this.game.world?.region?.id) return;
    this.pendingPickups.clear();
    this.orbs = Array.isArray(message.orbs) ? message.orbs : [];
    if (Number.isFinite(message.nextRefreshAt)) {
      this.nextRefreshAt = message.nextRefreshAt;
    }
    this.worldView.sync(this.orbs);
  }

  applyServerOrbAck(message) {
    if (!message) return;
    if (message.picked) {
      const wasOptimistic = this.pendingPickups.delete(message.picked.id);
      if (!wasOptimistic) {
        this.worldView.spawnPickupBurst(
          message.picked.x,
          message.picked.y,
          message.picked.z,
          message.picked.tier,
        );
        this.game.audio?.playOrbPickup?.(message.picked.tier);
      }
    }
  }

  collectNearby() {
    const pos = this.game.bike?.position;
    if (!pos) return;
    const now = Date.now();
    const pickupRadius =
      ORB_PICKUP_RADIUS + (this.game.skills?.getPickupRadiusBonus?.() || 0);
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const orb = this.orbs[i];
      if (this.pendingPickups.has(orb.id)) continue;
      const d = Math.hypot(orb.x - pos.x, orb.z - pos.z);
      if (d > pickupRadius) continue;

      if (this.game.online) {
        this.pendingPickups.add(orb.id);
        this.game.online.sendPickupOrb(orb.id);
        this.orbs.splice(i, 1);
        this.worldView.sync(this.orbs);
        this.worldView.spawnPickupBurst(orb.x, orb.y, orb.z, orb.tier);
        this.game.audio?.playOrbPickup?.(orb.tier);
      } else {
        this.orbs.splice(i, 1);
        this.worldView.sync(this.orbs);
        this.worldView.spawnPickupBurst(orb.x, orb.y, orb.z, orb.tier);
        this.game.audio?.playOrbPickup?.(orb.tier);
        const tier = ORB_TIERS[cleanOrbTier(orb.tier)] || ORB_TIERS.lotus;
        const mult = this.game.skills?.getRewardBonusMultipliers?.("orb") || {
          expMult: 1,
          coinMult: 1,
        };
        this.game.handleLocalProgressionGain?.({
          exp: Math.round(tier.exp * mult.expMult),
          coins: Math.round(tier.coins * mult.coinMult),
          source: "orb",
          label: tier.title,
        });
        this.game.skills?.onOrbCollected?.(orb.tier);
      }
    }

    if (!this.game.online && now >= this.nextRefreshAt) {
      this.spawnLocalOrbs();
    }
  }

  update(dt, elapsed) {
    if (this.game.sessionActive !== false) {
      this.collectNearby();
    }
    this.worldView.update(dt, elapsed, this.game.bike?.position);
  }

  dispose() {
    this.worldView.dispose();
  }
}
