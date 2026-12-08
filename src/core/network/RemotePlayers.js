import * as THREE from "three";
import { TouringBike } from "../vehicle/TouringBike.js";
import { setRiderIdentity } from "../vehicle/RiderIdentity.js";
import { disposeOldScene } from "../shared/resources/sceneResources.js";
import { wrapAngle } from "../vehicle/BicycleMotion.js";
import { cleanAvatarId, cleanBoatIndex, cleanStance } from "./protocol.js";
import { SpeedAuraEffect } from "../world/CharmSceneFX.js";
import { getSkillFxPalette } from "../world/SkillSceneFX.js";
import { disposeOverheadHpBar, updateOverheadHpBar } from "../vehicle/OverheadHpBar.js";

function createRemoteSkillFx() {
  const group = new THREE.Group();
  group.visible = false;
  const ringMat = new THREE.MeshBasicMaterial({
    color: "#ffd36a",
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.92, 0.044, 6, 26),
    ringMat,
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.2;
  const haloMat = new THREE.MeshBasicMaterial({
    color: "#86ebd1",
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
  });
  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.84, 0.038, 6, 24),
    haloMat,
  );
  halo.position.y = 0.95;
  halo.visible = false;
  group.add(ring, halo);
  return { group, ring, ringMat, halo, haloMat };
}

export class RemotePlayers {
  constructor({ mobile = false } = {}) {
    this.mobile = mobile;
    this.root = new THREE.Group();
    this.root.name = "online-players";
    this.entries = new Map();
    this._targetPos = new THREE.Vector3();
  }
  sync(players, selfId) {
    if (!Array.isArray(players)) return;
    const live = new Set();
    for (const player of players) {
      if (!player || player.id === selfId || !player.connected) continue;
      live.add(player.id);
      const avatarId = cleanAvatarId(player.avatar);
      let entry = this.entries.get(player.id);
      if (!entry) {
        const bike = new TouringBike({ avatar: avatarId, mode: "foot" });
        bike.setEquippedGear?.(player.gear || null);
        setRiderIdentity(bike, player.name, player.color, true);
        if (!this.mobile) bike.loadDetailedModel().catch(() => {});
        const aura = new SpeedAuraEffect();
        aura.attachTo(bike);
        const skillFx = createRemoteSkillFx();
        bike.add(skillFx.group);
        entry = {
          bike,
          aura,
          skillFx,
          target: player,
          fresh: true,
          last: performance.now(),
        };
        this.entries.set(player.id, entry);
        this.root.add(bike);
      } else {
        if (entry.bike.avatarId !== avatarId) {
          entry.bike.setAvatar(avatarId);
        }
        entry.bike.setEquippedGear?.(player.gear || null);
        if (entry.target.name !== player.name || entry.target.color !== player.color) {
          setRiderIdentity(entry.bike, player.name, player.color, true);
        }
      }
      if (entry.target.region !== player.region) entry.fresh = true;
      entry.target = player;
      entry.last = performance.now();
    }
    for (const [id, entry] of this.entries)
      if (!live.has(id)) {
        entry.aura?.dispose?.();
        entry.skillFx?.ring?.geometry?.dispose?.();
        entry.skillFx?.ringMat?.dispose?.();
        entry.skillFx?.halo?.geometry?.dispose?.();
        entry.skillFx?.haloMat?.dispose?.();
        disposeOverheadHpBar(entry.bike);
        entry.bike.disposed = true;
        entry.bike.removeFromParent();
        disposeOldScene(entry.bike, new THREE.Group());
        this.entries.delete(id);
      }
  }
  update(dt, region, position, elapsed = performance.now() * 0.001) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const hasPos =
      position &&
      Number.isFinite(position.x) &&
      Number.isFinite(position.z);
    for (const entry of this.entries.values()) {
      const { bike, target, fresh, last } = entry;
      const validPose =
        target &&
        Number.isFinite(target.x) &&
        Number.isFinite(target.y) &&
        Number.isFinite(target.z) &&
        Number.isFinite(target.heading);
      bike.visible =
        Boolean(target?.ready) &&
        validPose &&
        hasPos &&
        target.region === region &&
        performance.now() - last < 2500 &&
        Math.hypot(target.x - position.x, target.z - position.z) <
          (target.stance === "boat" || target.stance === "cruise" ? 220 : 150);
      if (!bike.visible) continue;
      const alpha = 1 - Math.exp(-18 * dt);
      if (
        fresh ||
        !Number.isFinite(bike.position.x) ||
        !Number.isFinite(bike.position.z) ||
        Math.hypot(bike.position.x - target.x, bike.position.z - target.z) > 8
      ) {
        bike.position.set(target.x, target.y, target.z);
        bike.motion.heading = target.heading;
        entry.fresh = false;
      } else {
        this._targetPos.set(target.x, target.y, target.z);
        bike.position.lerp(this._targetPos, alpha);
        bike.motion.heading +=
          wrapAngle(target.heading - bike.motion.heading) * alpha;
      }
      // Animate without locally integrating a second network position.
      const poseX = bike.position.x,
        poseY = bike.position.y,
        poseZ = bike.position.z;
      const heading = bike.motion.heading;
      const speed = Number.isFinite(target.speed) ? target.speed : 0;
      const lean = Number.isFinite(target.lean) ? target.lean : 0;
      const rawStance = cleanStance(target.stance, speed);
      const stance =
        region !== "quoc-hoc" &&
        (rawStance === "boat" || rawStance === "cruise" || rawStance === "fish")
          ? speed > 0.2
            ? "walk"
            : "idle"
          : rawStance;
      const boatIndex = cleanBoatIndex(target.boatIndex, stance);
      bike.motion.speed = speed;
      bike.motion.steering = 0;
      if (stance === "boat") bike.setBoat?.(boatIndex);
      entry.jumpHeight = (entry.jumpHeight || 0) + ((target.jumpHeight || 0)-(entry.jumpHeight || 0))*alpha;
      const combat = target.ko ? {kind:'ko',progress:0} : Date.now()<(bike.combatHitUntil||0) ? {kind:'hit',progress:1-(bike.combatHitUntil-Date.now())/240} : target.combat
        ? {...target.combat,progress:target.combat.progress+(performance.now()-last)/Math.max(280,target.combat.duration||500)} : null;
      bike.update(dt, 0, 0, false, { stance, boatIndex, poseOnly: true, jumpHeight:entry.jumpHeight, combat:combat?.progress>=1?null:combat });
      bike.position.set(poseX, poseY, poseZ);
      bike.motion.heading = heading;
      bike.rotation.y = heading;
      bike.rotation.z = lean;
      const boosted = (target.boostMultiplier || 1) > 1;
      entry.aura?.update(elapsed, {
        active: boosted,
        tierId: target.boostTier || "10",
        speed,
      });
      if (entry.skillFx) {
        const rageOn = Boolean(target.skillRage);
        const shielded = Boolean(target.skillShielded);
        const hasFx = Boolean(target.skillFxType);
        if (rageOn || shielded || hasFx) {
          const pal = getSkillFxPalette(target.skillFxType);
          entry.skillFx.group.visible = true;
          entry.skillFx.ring.visible = rageOn || hasFx;
          entry.skillFx.ringMat.color.set(pal.main);
          const pulse = rageOn ? 1.15 + Math.sin(elapsed * 8) * 0.1 : 1.0;
          entry.skillFx.ring.scale.setScalar(pulse);
          entry.skillFx.ring.rotation.z = elapsed * (rageOn ? 2.5 : 1.4);
          entry.skillFx.halo.visible = shielded;
          if (shielded) {
            entry.skillFx.haloMat.color.set(pal.sub || "#86ebd1");
            entry.skillFx.halo.rotation.y = elapsed * 2.1;
          }
        } else {
          entry.skillFx.group.visible = false;
        }
      }
      updateOverheadHpBar(bike, {
        hp: target.hp ?? target.maxHp ?? 100,
        maxHp: target.maxHp ?? 100,
        ko: Boolean(target.ko),
        isRemote: true,
      });
    }
  }
  clear() {
    for (const { bike, aura, skillFx } of this.entries.values()) {
      aura?.dispose?.();
      skillFx?.ring?.geometry?.dispose?.();
      skillFx?.ringMat?.dispose?.();
      skillFx?.halo?.geometry?.dispose?.();
      skillFx?.haloMat?.dispose?.();
      disposeOverheadHpBar(bike);
      bike.disposed = true;
    }
    disposeOldScene(this.root, new THREE.Group());
    this.entries.clear();
  }
}
