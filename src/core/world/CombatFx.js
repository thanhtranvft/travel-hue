import * as THREE from "three";
import { getSkillFxPalette } from "./SkillSceneFX.js";
import { getWeaponEffectKind } from "../progression/itemsCatalog.js";

const AVATAR_COMBAT_PALETTES = Object.freeze({
  boy: Object.freeze({ main: "#72c9ff", core: "#eef9ff" }),
  girl: Object.freeze({ main: "#ff86b8", core: "#fff1f7" }),
  "ao-dai-woman": Object.freeze({ main: "#2dd4bf", core: "#fef08a" }),
  scholar: Object.freeze({ main: "#ffd466", core: "#38bdf8" }),
  cat: Object.freeze({ main: "#ffb047", core: "#fff4cc" }),
  dog: Object.freeze({ main: "#ffbe55", core: "#fff6d8" }),
  cow: Object.freeze({ main: "#ef9438", core: "#ffe6b8" }),
  buffalo: Object.freeze({ main: "#ff9b3d", core: "#b5d6ff" }),
});

const WEAPON_HIT_PALETTES = Object.freeze({
  brush: Object.freeze({ main: "#38f2d2", ring: "#fde047", core: "#ecfeff" }),
  fan: Object.freeze({ main: "#60a5fa", ring: "#f472b6", core: "#fff7ed" }),
  inkstone: Object.freeze({ main: "#38bdf8", ring: "#818cf8", core: "#e0f2fe" }),
  nonla: Object.freeze({ main: "#fbbf24", ring: "#2dd4bf", core: "#fef9c3" }),
  beercan: Object.freeze({ main: "#facc15", ring: "#22c55e", core: "#fef08a" }),
  bow: Object.freeze({ main: "#2dd4bf", ring: "#fde047", core: "#ffffff" }),
});

const DEFAULT_SWING_PALETTE = Object.freeze({ main: "#f7edc9", core: "#ffffff" });

function getCombatPalette(avatarId = "") {
  if (typeof avatarId === "string" && AVATAR_COMBAT_PALETTES[avatarId]) {
    return AVATAR_COMBAT_PALETTES[avatarId];
  }
  return DEFAULT_SWING_PALETTE;
}

class CombatFx {
  constructor(scene) {
    this.root = new THREE.Group();
    this.root.name = "combat-fx";
    scene?.add(this.root);
    this.items = [];

    this.geometry = new THREE.RingGeometry(0.35, 0.5, 20);
    const ghostBody = new THREE.CapsuleGeometry(0.13, 0.32, 3, 6);
    const ghostHead = new THREE.SphereGeometry(0.16, 8, 6);

    const slashOuterGeo = new THREE.RingGeometry(0.56, 0.96, 26, 1, -Math.PI * 0.44, Math.PI * 0.88);
    slashOuterGeo.rotateX(-Math.PI / 2);
    slashOuterGeo.rotateY(-Math.PI / 2);

    const slashCoreGeo = new THREE.RingGeometry(0.77, 0.93, 26, 1, -Math.PI * 0.36, Math.PI * 0.72);
    slashCoreGeo.rotateX(-Math.PI / 2);
    slashCoreGeo.rotateY(-Math.PI / 2);

    const martialTwinGeo = new THREE.RingGeometry(0.42, 0.62, 24, 1, -Math.PI * 0.48, Math.PI * 0.96);
    martialTwinGeo.rotateX(-Math.PI / 2);
    martialTwinGeo.rotateY(-Math.PI / 2);

    const shockRingGeo = new THREE.RingGeometry(0.45, 0.72, 24);
    shockRingGeo.rotateX(-Math.PI / 2);

    const sigilRingGeo = new THREE.RingGeometry(0.68, 0.84, 8);
    sigilRingGeo.rotateX(-Math.PI / 2);

    const impactRingGeo = new THREE.RingGeometry(0.18, 0.36, 18);
    const sparkGeometry = new THREE.BoxGeometry(0.32, 0.04, 0.04);
    const impactCoreGeo = new THREE.SphereGeometry(0.16, 8, 6);
    const streakGeo = new THREE.CylinderGeometry(0.02, 0.085, 1, 6);
    streakGeo.rotateX(Math.PI / 2);

    for (let i = 0; i < 14; i++) {
      const material = new THREE.MeshBasicMaterial({
        color: "#ffe39c",
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(this.geometry, material);
      ring.rotation.x = -Math.PI / 2;

      const group = new THREE.Group();
      group.add(ring);
      group.visible = false;
      this.root.add(group);

      const ghost = new THREE.Group();
      const ghostMaterial = new THREE.MeshBasicMaterial({
        color: "#9fe9ef",
        transparent: true,
        opacity: 0.25,
        depthWrite: false,
      });
      const body = new THREE.Mesh(ghostBody, ghostMaterial);
      const head = new THREE.Mesh(ghostHead, ghostMaterial);
      body.position.y = 0.43;
      head.position.y = 0.84;
      ghost.add(body, head);
      group.add(ghost);

      const impact = new THREE.Group();
      const impactCoreMat = new THREE.MeshBasicMaterial({
        color: "#ffffff",
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });
      const impactCore = new THREE.Mesh(impactCoreGeo, impactCoreMat);
      const impactRingMat = new THREE.MeshBasicMaterial({
        color: "#ffe39c",
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const impactRing = new THREE.Mesh(impactRingGeo, impactRingMat);
      impactRing.rotation.x = -Math.PI / 2;
      impact.add(impactCore, impactRing);

      const sparks = [];
      for (let n = 0; n < 8; n++) {
        const angle = (n * Math.PI) / 4;
        const spark = new THREE.Mesh(sparkGeometry, material);
        spark.rotation.z = angle;
        spark.userData.cos = Math.cos(angle);
        spark.userData.sin = Math.sin(angle);
        spark.position.set(spark.userData.cos * 0.14, spark.userData.sin * 0.14, 0);
        impact.add(spark);
        sparks.push(spark);
      }
      group.add(impact);
      impact.visible = false;

      const streakMat = new THREE.MeshBasicMaterial({
        color: "#ffffff",
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
      const streak = new THREE.Mesh(streakGeo, streakMat);
      group.add(streak);
      streak.visible = false;

      const slashGroup = new THREE.Group();
      const slashMat = new THREE.MeshBasicMaterial({
        color: "#f7edc9",
        transparent: true,
        opacity: 0.86,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const slashOuter = new THREE.Mesh(slashOuterGeo, slashMat);
      const slashCoreMat = new THREE.MeshBasicMaterial({
        color: "#ffffff",
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const slashCore = new THREE.Mesh(slashCoreGeo, slashCoreMat);
      slashCore.position.y = 0.015;
      const twinArcMat = new THREE.MeshBasicMaterial({
        color: "#ffe8a3",
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const twinArc = new THREE.Mesh(martialTwinGeo, twinArcMat);
      twinArc.position.y = 0.18;
      twinArc.visible = false;
      slashGroup.add(slashOuter, slashCore, twinArc);
      slashGroup.visible = false;
      group.add(slashGroup);

      const shockMat = new THREE.MeshBasicMaterial({
        color: "#ffd466",
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const shockRing = new THREE.Mesh(shockRingGeo, shockMat);
      shockRing.position.y = -0.58;
      shockRing.visible = false;
      group.add(shockRing);

      const sigilMat = new THREE.MeshBasicMaterial({
        color: "#ffe49e",
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const sigilRing = new THREE.Mesh(sigilRingGeo, sigilMat);
      sigilRing.position.y = -0.56;
      sigilRing.visible = false;
      group.add(sigilRing);

      this.items.push({
        group,
        ring,
        ghost,
        ghostMaterial,
        impact,
        impactCore,
        impactCoreMat,
        impactRing,
        impactRingMat,
        sparks,
        streak,
        streakMat,
        slashGroup,
        slashMat,
        slashCoreMat,
        twinArc,
        twinArcMat,
        shockRing,
        shockMat,
        sigilRing,
        sigilMat,
        swingDir: 1,
        baseSlashScale: 1,
        isFinisher: false,
        isSkill: false,
        isWhirlwind: false,
        animStyle: "",
        martialStyle: "",
        skillTier: 1,
        waveSpeed: 0,
        impactScale: 1,
        life: 0,
        duration: 0.85,
        text: null,
      });
    }
    this.index = 0;
  }

  _resetItemVisuals(item) {
    item.ring.visible = false;
    item.ghost.visible = false;
    item.impact.visible = false;
    item.streak.visible = false;
    item.slashGroup.visible = false;
    item.twinArc.visible = false;
    item.shockRing.visible = false;
    item.sigilRing.visible = false;
    if (item._textSlot) item._textSlot.sprite.visible = false;
    item.text = null;
    item.group.rotation.set(0, 0, 0);
    item.slashGroup.rotation.set(0, 0, 0);
    item.slashGroup.position.set(0, 0, 0);
    item.twinArc.rotation.set(0, 0, 0);
    item.sigilRing.rotation.set(0, 0, 0);
    item.isFinisher = false;
    item.isSkill = false;
    item.isWhirlwind = false;
    item.animStyle = "";
    item.martialStyle = "";
    item.weaponKind = "";
    item.skillTier = 1;
    item.waveSpeed = 0;
  }

  show(text, position, color = "#ffe39c") {
    const item = this.items[this.index++ % this.items.length];
    const hasText = typeof text === "string" ? text.length > 0 : Boolean(text);
    const label = typeof text === "string" ? text.trim() : "";
    this._resetItemVisuals(item);
    item.life = 0.85;
    item.duration = 0.85;
    item.ring.visible = true;
    item.group.visible = true;
    item.ghost.visible = !hasText;
    item.group.position.set(position.x, position.y || 0, position.z);
    item.ring.material.color.set(color);
    item.ring.material.opacity = 1;
    if (label && typeof document !== "undefined") {
      let slot = item._textSlot;
      if (!slot) {
        const canvas = document.createElement("canvas");
        canvas.width = 256;
        canvas.height = 48;
        const ctx = canvas.getContext("2d");
        const texture = new THREE.CanvasTexture(canvas);
        const sprite = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: texture,
            transparent: true,
            depthTest: false,
            depthWrite: false,
          }),
        );
        sprite.scale.set(2.6, 0.49, 1);
        sprite.position.y = 1.4;
        sprite.visible = false;
        item.group.add(sprite);
        slot = { canvas, ctx, texture, sprite, lastLabel: "", lastColor: "" };
        item._textSlot = slot;
      }
      if (slot.ctx && (slot.lastLabel !== label || slot.lastColor !== color)) {
        slot.ctx.clearRect(0, 0, 256, 48);
        slot.ctx.font = "bold 22px sans-serif";
        slot.ctx.textAlign = "center";
        slot.ctx.lineWidth = 4;
        slot.ctx.strokeStyle = "#17272a";
        slot.ctx.fillStyle = color;
        slot.ctx.strokeText(label, 128, 30);
        slot.ctx.fillText(label, 128, 30);
        slot.texture.needsUpdate = true;
        slot.lastLabel = label;
        slot.lastColor = color;
      }
      if (slot.ctx) {
        slot.sprite.visible = true;
        slot.sprite.position.y = 1.4;
        slot.sprite.material.opacity = 1;
        item.text = slot.sprite;
      }
    }
    return item;
  }

  impact(point, isCrit = false, combo = 1, options = {}) {
    const weaponKind = options?.weaponKind || getWeaponEffectKind(options?.weaponId) || "";
    const weaponPal = weaponKind ? WEAPON_HIT_PALETTES[weaponKind] || null : null;
    const isSkill = Boolean(options?.isSkill);
    const isHeavy = isCrit || combo === 3 || isSkill;
    const color = weaponPal
      ? isCrit
        ? weaponPal.ring
        : weaponPal.main
      : isCrit
        ? "#ffae42"
        : combo === 3
          ? "#ffd463"
          : "#fff4bd";
    const item = this.show(" ", point, color);
    item.ring.visible = false;
    item.impact.visible = true;
    item.weaponKind = weaponKind;
    item.impactScale =
      (isCrit ? 1.45 : combo === 3 ? 1.25 : 1.0) *
      (weaponKind === "inkstone" ? 1.2 : weaponKind === "beercan" ? 1.15 : isSkill && weaponKind ? 1.12 : 1.0);
    item.impactCoreMat.color.set(weaponPal ? weaponPal.core : isCrit ? "#fff8d6" : "#ffffff");
    item.impactCoreMat.opacity = 0.95;
    item.impactRingMat.color.set(color);
    item.impactRingMat.opacity = 0.92;
    item.impactRing.scale.setScalar(0.6);
    item.impactCore.scale.setScalar(isHeavy ? 1.3 : 1.0);
    for (const spark of item.sparks) {
      spark.position.set(spark.userData.cos * 0.14, spark.userData.sin * 0.14, 0);
      spark.scale.set(isHeavy ? 1.35 : 1, 1, 1);
    }

    if (weaponKind === "brush" || weaponKind === "inkstone" || weaponKind === "nonla" || weaponKind === "bow") {
      item.sigilRing.visible = true;
      item.sigilMat.color.set(weaponPal.ring);
      item.sigilMat.opacity = isSkill ? 0.9 : 0.72;
      item.sigilRing.scale.setScalar(isSkill ? 0.92 : 0.7);
    }
    if (weaponKind === "inkstone" || weaponKind === "nonla" || weaponKind === "beercan" || weaponKind === "brush" || weaponKind === "fan") {
      item.shockRing.visible = true;
      item.baseSlashScale = isSkill ? 0.95 : 0.72;
      item.shockMat.color.set(weaponPal.main);
      item.shockMat.opacity = isSkill ? 0.9 : 0.74;
      item.shockRing.scale.setScalar(isSkill ? 0.78 : 0.56);
    }
    if (weaponKind === "fan") {
      item.slashGroup.visible = true;
      item.baseSlashScale = isSkill ? 0.95 : 0.74;
      item.slashMat.color.set(weaponPal.main);
      item.slashMat.opacity = 0.88;
      item.slashCoreMat.color.set(weaponPal.core);
      item.twinArc.visible = true;
      item.twinArcMat.color.set(weaponPal.ring);
      item.twinArcMat.opacity = 0.86;
    }
    if (weaponKind === "bow") {
      item.streak.visible = true;
      item.streakMat.color.set(weaponPal.ring);
      item.streakMat.opacity = 0.92;
      item.streak.scale.set(1.25, isSkill ? 1.9 : 1.45, 1.25);
      item.streak.position.set(0, 0.08, 0.35);
    }

    item.life = item.duration = isHeavy ? 0.46 : 0.38;
    return item;
  }

  punch(point, heading, range = 2.6, options = {}) {
    const combo = options?.combo === 2 ? 2 : options?.combo === 3 ? 3 : 1;
    const isSkill = Boolean(options?.isSkill);
    const weaponKind = options?.weaponKind || getWeaponEffectKind(options?.weaponId) || "";
    const animStyle = isSkill
      ? options?.animStyle || ((Number(options?.arc) || 0) >= 360 ? "spin" : "slash")
      : "";
    const martialStyle = isSkill ? String(options?.martialStyle || "") : "";
    const skillTier = isSkill ? Math.max(1, Math.min(6, Number(options?.skillTier) || 1)) : 1;
    const tierScale = 1 + (skillTier - 1) * 0.08;
    const isJumpSlam = animStyle === "jump-slam";
    const isThrust = animStyle === "thrust";
    const isRanged =
      !options?.selfAura &&
      (options?.avatarId === "scholar" ||
        options?.avatarId === "ao-dai-woman" ||
        Boolean(options?.rangedCast) ||
        Boolean(weaponKind));
    const isWhirlwind =
      isSkill &&
      !isJumpSlam &&
      (!isRanged || Boolean(options?.selfAura)) &&
      (animStyle === "spin" || (Number(options?.arc) || 0) >= 360);
    const fxPal = isSkill && options?.fxType ? getSkillFxPalette(options.fxType) : null;
    const weaponPal = weaponKind ? WEAPON_HIT_PALETTES[weaponKind] || null : null;
    const hexStr = (num) => `#${(Number(num) >>> 0).toString(16).padStart(6, "0")}`;
    const pal = fxPal
      ? { main: hexStr(fxPal.main), core: weaponPal ? weaponPal.ring : hexStr(fxPal.sub) }
      : weaponPal
        ? { main: weaponPal.main, core: weaponPal.core }
        : getCombatPalette(options?.avatarId);
    const safeRange = Math.max(1.8, Math.min(18, Number(range) || 2.6));
    let aimHeading = heading;
    let travelDist = safeRange;
    if (
      options?.targetPoint &&
      Number.isFinite(options.targetPoint.x) &&
      Number.isFinite(options.targetPoint.z)
    ) {
      const dx = options.targetPoint.x - point.x;
      const dz = options.targetPoint.z - point.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.2) {
        aimHeading = Math.atan2(dx, dz);
        travelDist = Math.max(2.0, Math.min(18, d));
      }
    }
    const item = this.show(" ", { x: point.x, y: (point.y || 0) + 0.78, z: point.z }, pal.main);

    item.ring.visible = isWhirlwind || (isJumpSlam && !isRanged);
    if (item.ring.visible) {
      item.ring.material.color.set(pal.core);
      item.ring.material.opacity = 0.9;
    }
    item.group.rotation.y = aimHeading;

    const isFinisher = combo === 3 || isSkill;
    item.isFinisher = isFinisher;
    item.isSkill = isSkill;
    item.isRanged = isRanged;
    item.isWhirlwind = isWhirlwind;
    item.animStyle = animStyle;
    item.martialStyle = martialStyle;
    item.weaponKind = weaponKind;
    item.skillTier = skillTier;
    item.waveSpeed =
      !isWhirlwind && (isSkill || isRanged)
        ? Math.max(isRanged ? 2.2 : 0.6, travelDist - (isRanged ? 0.25 : 0.75))
        : 0;
    item.swingDir = combo === 2 ? -1 : 1;
    item.baseSlashScale = isWhirlwind
      ? Math.max(1.35, safeRange * 0.56) * tierScale
      : isRanged
        ? (1.1 + (isSkill ? 0.25 * tierScale : 0))
        : (safeRange / 2.2) * (isSkill ? 1.32 * tierScale : isFinisher ? 1.15 : 0.95);

    item.slashGroup.visible = !isThrust;
    item.slashGroup.position.set(0, isJumpSlam && !isRanged ? 0.65 : 0, 0);
    item.slashGroup.rotation.set(
      isWhirlwind ? 0 : isJumpSlam && !isRanged ? 0.16 : combo === 3 ? -0.14 : 0.08,
      isJumpSlam && !isRanged ? 0 : -item.swingDir * 0.48,
      isWhirlwind ? 0 : isJumpSlam && !isRanged ? Math.PI * 0.44 : combo === 2 ? -0.34 : combo === 3 ? 0.06 : 0.28,
    );
    item.slashGroup.scale.setScalar(item.baseSlashScale * 0.75);
    item.slashMat.color.set(pal.main);
    item.slashMat.opacity = isFinisher ? 0.94 : 0.84;
    item.slashCoreMat.color.set(pal.core);
    item.slashCoreMat.opacity = 0.95;

    // Layer twin crescent arc for higher-tier skills or crane-fan/dragon-descent/supreme martial forms
    const showTwin = isSkill && (skillTier >= 2 || martialStyle === "crane-fan" || isWhirlwind || weaponKind === "fan");
    item.twinArc.visible = showTwin;
    if (showTwin) {
      item.twinArcMat.color.set(pal.core);
      item.twinArcMat.opacity = 0.86;
      item.twinArc.rotation.set(isJumpSlam && !isRanged ? -0.25 : 0.12, Math.PI * 0.35, isJumpSlam ? 0 : -0.32);
    }

    item.streak.visible = !isWhirlwind;
    item.streakMat.color.set(pal.core);
    item.streakMat.opacity = isFinisher ? 0.92 : 0.75;
    const streakThick = isRanged
      ? (isSkill ? 1.35 * tierScale : 1.05)
      : isThrust
        ? 1.95 * tierScale
        : isSkill
          ? 1.55 * tierScale
          : isFinisher
            ? 1.35
            : 0.95;
    const streakLen = isRanged
      ? Math.min(3.2, Math.max(1.4, travelDist * 0.26))
      : isThrust
        ? safeRange * 1.2
        : safeRange * 0.9;
    item.streak.scale.set(streakThick, streakLen, streakThick);
    item.streak.position.set(
      0,
      isJumpSlam && !isRanged ? 0.28 : 0.05,
      isRanged ? 0.7 : safeRange * (isThrust ? 0.56 : 0.44),
    );

    item.shockRing.visible = isFinisher;
    if (isFinisher) {
      item.shockMat.color.set(pal.main);
      item.shockMat.opacity = isSkill ? 0.92 : 0.82;
      item.shockRing.scale.setScalar(isRanged ? 0.4 : isWhirlwind || isJumpSlam ? 0.82 : 0.55);
      item.shockRing.position.set(0, -0.58, isRanged ? item.waveSpeed : 0);
    }

    const showSigil = isSkill && (skillTier >= 3 || isWhirlwind || isJumpSlam || martialStyle === "bagua-ward" || weaponKind === "brush" || weaponKind === "inkstone");
    item.sigilRing.visible = showSigil;
    if (showSigil) {
      item.sigilMat.color.set(pal.core);
      item.sigilMat.opacity = 0.82;
      item.sigilRing.scale.setScalar(0.75 * tierScale);
      item.sigilRing.position.set(0, isRanged ? 0.04 : -0.56, isRanged ? 0 : 0);
    }

    item.life = item.duration = isSkill ? 0.48 + (skillTier - 1) * 0.03 : isFinisher ? 0.34 : 0.26;
  }

  update(dt, position) {
    for (const i of this.items) {
      if (i.life <= 0) continue;
      i.life -= dt;
      const alive = i.life > 0;
      let inRange = true;
      if (alive && position) {
        const dx = i.group.position.x - position.x;
        const dz = i.group.position.z - position.z;
        inRange = dx * dx + dz * dz < 10000;
      }
      i.group.visible = alive && inRange;
      const p = 1 - Math.max(0, i.life) / i.duration;
      const ease = 1 - Math.pow(1 - p, 2);
      const flightZ = i.waveSpeed > 0 ? Math.min(1, p / 0.72) * i.waveSpeed : 0;

      if (i.ring.visible) {
        i.ring.scale.setScalar(1 + p);
        i.ring.material.opacity = 1 - p;
      }
      i.ghostMaterial.opacity = 0.22 * (1 - p);

      if (i.impact.visible) {
        i.impact.scale.setScalar(i.impactScale * (0.7 + ease * 0.75));
        i.impactCore.scale.setScalar(Math.max(0.05, 1.15 * (1 - p)));
        i.impactCoreMat.opacity = 0.95 * (1 - p);
        i.impactRing.scale.setScalar(0.55 + ease * 1.45);
        i.impactRingMat.opacity = 0.9 * (1 - p);
        i.ring.material.opacity = 1 - p;
        const spread = 0.14 + ease * 0.42;
        for (const spark of i.sparks) {
          spark.position.set(spark.userData.cos * spread, spark.userData.sin * spread, 0);
        }
      }

      if (i.slashGroup.visible) {
        if (i.isWhirlwind) {
          i.slashGroup.rotation.y = i.swingDir * (-0.5 + ease * Math.PI * 2);
        } else if (i.animStyle === "jump-slam" && !i.isRanged) {
          i.slashGroup.rotation.x = -0.35 + ease * 1.15;
          i.slashGroup.position.y = Math.max(-0.35, 0.65 - ease * 0.95);
          if (i.waveSpeed > 0) {
            i.slashGroup.position.z = flightZ * 0.75;
          }
        } else {
          i.slashGroup.rotation.y = i.swingDir * (-0.48 + ease * 0.98);
          if (i.waveSpeed > 0) {
            i.slashGroup.position.z = flightZ;
          }
        }
        i.slashGroup.scale.setScalar(i.baseSlashScale * (0.76 + ease * (i.isSkill ? 0.58 : 0.36)));
        const fade = Math.pow(1 - p, 1.25);
        i.slashMat.opacity = (i.isFinisher ? 0.94 : 0.84) * fade;
        i.slashCoreMat.opacity = 0.95 * fade;
        if (i.twinArc.visible) {
          i.twinArc.rotation.y = -i.swingDir * (0.3 + ease * Math.PI * 1.5);
          i.twinArcMat.opacity = 0.86 * fade;
        }
      }

      if (i.streak.visible) {
        i.streakMat.opacity = (i.isFinisher ? 0.92 : 0.78) * (1 - p);
        const w = Math.max(0.2, (i.animStyle === "thrust" ? 1.85 : i.isSkill ? 1.45 : i.isFinisher ? 1.25 : 0.95) * (1 - p * 0.55));
        i.streak.scale.x = w;
        i.streak.scale.z = w;
        if (i.isRanged && i.waveSpeed > 0) {
          i.streak.position.z = flightZ;
          if (i.animStyle === "jump-slam") {
            i.streak.position.y = 0.1 + Math.sin(Math.min(1, p / 0.72) * Math.PI) * 1.1;
          }
        } else if (i.animStyle === "thrust" && i.waveSpeed > 0) {
          i.streak.position.z = i.waveSpeed * (0.35 + ease * 0.45);
        }
      }

      if (i.shockRing.visible) {
        if (i.isRanged && i.waveSpeed > 0) {
          const arrivalP = Math.max(0, (p - 0.52) / 0.48);
          i.shockRing.position.z = i.waveSpeed;
          i.shockRing.scale.setScalar(0.35 + arrivalP * 2.15);
          i.shockMat.opacity = p < 0.52 ? 0 : (i.isSkill ? 0.92 : 0.82) * (1 - arrivalP);
        } else {
          const isSlamOrSpin = i.isWhirlwind || i.animStyle === "jump-slam";
          i.shockRing.scale.setScalar(
            (isSlamOrSpin ? 0.82 : 0.55) + ease * (i.baseSlashScale * (isSlamOrSpin ? 1.95 : 1.45)),
          );
          i.shockMat.opacity = (i.isSkill ? 0.9 : 0.82) * (1 - p);
        }
      }

      if (i.sigilRing.visible) {
        i.sigilRing.rotation.y = ease * Math.PI * 0.75;
        if (i.isRanged && i.waveSpeed > 0) {
          i.sigilRing.position.z = flightZ;
          i.sigilRing.scale.setScalar((0.52 + ease * 1.15) * (1 + (i.skillTier - 1) * 0.08));
        } else {
          i.sigilRing.position.z = 0;
          i.sigilRing.scale.setScalar((0.8 + ease * 1.65) * (1 + (i.skillTier - 1) * 0.08));
        }
        i.sigilMat.opacity = 0.82 * Math.pow(1 - p, 1.15);
      }

      if (i.text) {
        i.text.position.y = 1.4 + p * 0.9;
        i.text.material.opacity = 1 - p;
      }
    }
  }

  clear() {
    for (const i of this.items) {
      i.life = 0;
      i.group.visible = false;
      if (i._textSlot) i._textSlot.sprite.visible = false;
      i.text = null;
    }
  }
}

export { CombatFx, getCombatPalette };
