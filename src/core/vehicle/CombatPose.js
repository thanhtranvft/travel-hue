import { getWeaponEffectKind } from "../progression/itemsCatalog.js";

function clearCombatPose(rig) {
  for (const base of rig.combatBases || []) {
    base.object.position.copy(base.position);
    base.object.quaternion.copy(base.quaternion);
  }
  for (const mat of rig.combatFlashMaterials || []) mat.emissiveIntensity = mat.userData.combatBaseIntensity;
}

function applyCombatPose(rig, pose) {
  if (!pose) return;
  const c = rig.character;
  const weaponKind = getWeaponEffectKind(rig?.equippedGear?.weapon);
  const p = Math.max(0, Math.min(1, pose.progress || 0));
  const s = Math.sin(p * Math.PI);
  const snap = p < 0.36
    ? Math.sin((p / 0.36) * (Math.PI / 2))
    : Math.cos(((p - 0.36) / 0.64) * (Math.PI / 2));

  const objects = [
    c.bodyPivot,
    c.torsoPivot,
    c.spinePivot,
    c.headPivot,
    c.tailPivot,
    c.earL,
    c.earR,
    c.leftArm,
    c.rightArm,
    c.leftArm?.forearm,
    c.rightArm?.forearm,
    c.leftLeg,
    c.rightLeg,
    c.leftLeg?.shin,
    c.rightLeg?.shin,
    c.frontLeftLeg,
    c.frontRightLeg,
    c.backLeftLeg,
    c.backRightLeg,
    c.traditionalCane,
  ].filter(Boolean);

  rig.combatBases = objects.map((object) => ({
    object,
    position: object.position.clone(),
    quaternion: object.quaternion.clone(),
  }));

  if (pose.kind === "ko") {
    c.bodyPivot.rotation.z = 1.25;
    c.bodyPivot.position.y = 0.18;
    c.headPivot.rotation.x = 0.25;
    return;
  }

  if (pose.kind === "dodge") {
    c.bodyPivot.rotation.x = -0.38 * s;
    c.bodyPivot.position.y += 0.12 * s;
    if (c.kind === "human") {
      c.leftArm.rotation.x = -1;
      c.rightArm.rotation.x = -1;
      c.leftLeg.rotation.x = -0.8 * s;
      c.rightLeg.rotation.x = 0.6 * s;
    } else if (c.spinePivot) {
      c.spinePivot.rotation.x = -0.22 * s;
    }
    return;
  }

  if (pose.kind === "hit") {
    if (!rig.combatFlashMaterials) {
      const clones = /* @__PURE__ */ new Map();
      c.root.traverse((o) => {
        if (!o.isMesh || !o.material) return;
        const clone = (m) => {
          if (!m.emissive) return m;
          if (!clones.has(m)) {
            const n = m.clone();
            n.emissive.set("#ffdbc2");
            n.userData.combatBaseIntensity = 0;
            clones.set(m, n);
          }
          return clones.get(m);
        };
        o.material = Array.isArray(o.material) ? o.material.map(clone) : clone(o.material);
      });
      rig.combatFlashMaterials = [...clones.values()];
    }
    for (const m of rig.combatFlashMaterials) {
      m.emissiveIntensity = (Math.sin(p * 24) > 0 ? 0.8 : 0.12) * (1 - p);
    }
    c.bodyPivot.rotation.x = -0.3 * s;
    c.headPivot.rotation.x = -0.2 * s;
    c.bodyPivot.position.z -= 0.1 * s;
    return;
  }

  if (pose.kind === "attack") {
    if (pose.isSkill) {
      const style =
        pose.animStyle || ((Number(pose.arc) || 0) >= 360 ? "spin" : "slash");
      const martial = pose.martialStyle || "";
      const tierBoost = 1 + Math.min(0.25, (Math.max(1, Number(pose.skillTier) || 1) - 1) * 0.045);
      const isWhirlwind = style === "spin" || (style !== "jump-slam" && (Number(pose.arc) || 0) >= 360);
      const isJumpSlam = style === "jump-slam";
      const isThrust = style === "thrust";
      const isDashSlash = style === "dash-slash";
      const skillLunge = isWhirlwind
        ? 0.16 * snap
        : isThrust
          ? 0.58 * snap
          : isJumpSlam
            ? 0.46 * p
            : (isDashSlash ? 0.52 : 0.44) * snap;

      // Martial coil-and-release curve: compact gather (0..0.24) -> explosive martial strike (0.24..0.68) -> grounded finish
      const coil = p < 0.24 ? Math.sin((p / 0.24) * (Math.PI / 2)) : Math.max(0, 1 - (p - 0.24) / 0.22);
      const strike = p < 0.22 ? 0 : Math.sin(Math.min(1, (p - 0.22) / 0.38) * (Math.PI / 2));
      const sweep = Math.sin(Math.min(1, p / 0.85) * Math.PI);

      if (c.kind === "human") {
        if (isWhirlwind) {
          const turns = martial === "supreme-ultimate" ? 1.5 : 1;
          c.bodyPivot.position.y += (martial === "bagua-ward" ? 0.14 : 0.24) * s;
          c.bodyPivot.rotation.y = p * Math.PI * 2 * turns;
          c.torsoPivot.rotation.set(0.22 * snap, 0.2 * coil, (martial === "lotus-harmony" ? -0.14 : 0.1) * s);
          if (martial === "bagua-ward" || martial === "lotus-harmony") {
            // Tai-chi / Bagua sweeping double-palm circle
            c.rightArm.rotation.set(-1.18 * snap, 0.48 * sweep, -1.28 * snap);
            c.leftArm.rotation.set(-1.18 * snap, -0.48 * sweep, 1.28 * snap);
          } else {
            // Sweeping roundhouse & tornado twin-arm spin
            c.rightArm.rotation.set(-1.42 * snap, -0.35 * strike, -1.22 * snap);
            c.leftArm.rotation.set(-1.28 * snap, 0.35 * strike, 1.18 * snap);
          }
          if (c.rightArm.forearm) c.rightArm.forearm.rotation.x = -0.38 * snap;
          if (c.leftArm.forearm) c.leftArm.forearm.rotation.x = -0.46 * snap;
          if (c.traditionalCane && !rig.equippedGear?.weapon) {
            c.traditionalCane.visible = true;
            c.traditionalCane.rotation.set(-1.25 * snap, 0, -0.42 * snap);
          }
        } else if (isJumpSlam) {
          const arcY = Math.sin(Math.min(1, p / 0.9) * Math.PI);
          c.bodyPivot.position.y += 0.96 * arcY;
          const slamT = p < 0.42 ? 0 : Math.min(1, (p - 0.42) / 0.34);
          const windT = p < 0.42 ? p / 0.42 : 1 - slamT;
          const aerialTwist = martial === "dragon-descent" ? p * Math.PI * 1.15 * (1 - slamT * 0.65) : -0.22 * windT;
          c.bodyPivot.rotation.y = aerialTwist;
          c.torsoPivot.rotation.set(-0.38 * windT + 0.72 * slamT, 0.16 * windT, 0);
          const overheadX = -2.95 * windT + 0.58 * slamT;
          c.rightArm.rotation.set(overheadX, -0.1, 0.18 * windT);
          c.leftArm.rotation.set(overheadX * 0.94, 0.1, -0.18 * windT);
          if (c.rightArm.forearm) c.rightArm.forearm.rotation.x = -0.36 * (1 - slamT * 0.55);
          if (c.leftArm.forearm) c.leftArm.forearm.rotation.x = -0.36 * (1 - slamT * 0.55);
          if (c.traditionalCane && !rig.equippedGear?.weapon) {
            c.traditionalCane.visible = true;
            c.traditionalCane.rotation.set(-0.72 * windT - 0.38 * slamT, 0, 0);
          }
        } else if (isThrust) {
          // Coil back in horse stance -> explosive piercing palm/spear thrust
          const pullBack = p < 0.25 ? p / 0.25 : 0;
          const jabOut = p >= 0.25 ? Math.sin(Math.min(1, (p - 0.25) / 0.45) * (Math.PI / 2)) : 0;
          c.bodyPivot.position.y += 0.08 * s;
          c.bodyPivot.rotation.y = 0.26 * pullBack - 0.32 * jabOut;
          c.torsoPivot.rotation.set(0.36 * jabOut - 0.18 * pullBack, -0.36 * jabOut + 0.22 * pullBack, 0);
          if (c.traditionalCane && !rig.equippedGear?.weapon) {
            c.traditionalCane.visible = true;
            c.rightArm.rotation.set(0.45 * pullBack - 1.62 * jabOut * tierBoost, 0, 0.06);
            c.rightArm.forearm.rotation.x = -0.55 * pullBack;
            c.rightArm.forearm.position.z += 0.18 * jabOut;
            c.traditionalCane.rotation.set(-0.98 * jabOut, 0, 0);
            c.leftArm.rotation.set(0.52 * jabOut, 0.18, 0.32 * jabOut);
          } else {
            c.rightArm.rotation.set(0.5 * pullBack - 1.66 * jabOut, -0.06, 0.05);
            c.rightArm.forearm.rotation.x = -0.62 * pullBack;
            c.rightArm.forearm.position.z += 0.22 * jabOut;
            // Off-hand snapped cleanly to hip chamber ("thu quyền về hông")
            c.leftArm.rotation.set(0.48 * jabOut, 0.24, 0.26 * jabOut);
            if (c.leftArm.forearm) c.leftArm.forearm.rotation.x = -1.05 * jabOut;
          }
        } else if (!pose.isMonster && (weaponKind === "bow" || martial === "archer-volley")) {
          const draw = p < 0.36 ? Math.sin((p / 0.36) * (Math.PI / 2)) : Math.max(0, 1 - (p - 0.36) / 0.2);
          const release = p < 0.36 ? 0 : Math.sin(Math.min(1, (p - 0.36) / 0.24) * (Math.PI / 2));
          c.bodyPivot.position.y += 0.14 * s;
          c.bodyPivot.rotation.y = 0.52 * draw + 0.36 * (1 - p);
          c.torsoPivot.rotation.set(0.1 * s, 0.32 * s, 0);
          c.leftArm.rotation.set(-1.55, 0.28, 0.08);
          if (c.leftArm.forearm) c.leftArm.forearm.rotation.x = -0.14;
          c.rightArm.rotation.set(-1.38 + 0.18 * release, -0.34 * draw, -0.34 * draw);
          if (c.rightArm.forearm) c.rightArm.forearm.rotation.x = -1.42 * draw - 0.18 * release;
        } else if (!pose.isMonster && (weaponKind === "nonla" || weaponKind === "beercan")) {
          const wind = p < 0.28 ? p / 0.28 : 0;
          const throwT = p >= 0.28 ? Math.sin(Math.min(1, (p - 0.28) / 0.36) * (Math.PI / 2)) : 0;
          c.bodyPivot.position.y += 0.14 * s;
          c.bodyPivot.rotation.y = 0.55 * wind - 0.62 * throwT;
          c.torsoPivot.rotation.set(-0.22 * wind + 0.38 * throwT, 0.35 * wind - 0.42 * throwT, 0);
          c.rightArm.rotation.set(0.4 * wind - 2.15 * throwT, -0.38 * throwT, -0.45 * wind + 0.35 * throwT);
          if (c.rightArm.forearm) c.rightArm.forearm.rotation.x = -0.75 * wind - 0.1 * throwT;
          c.leftArm.rotation.set(-0.65 * throwT, 0.25, 0.35 * throwT);
        } else if (martial === "crane-fan" || (!pose.isMonster && weaponKind === "fan")) {
          // Graceful twin-fan sweeping arc with open chest stance
          c.bodyPivot.position.y += 0.18 * s;
          c.bodyPivot.rotation.y = (0.48 - 0.96 * p) * s;
          c.torsoPivot.rotation.set(0.32 * snap, -0.28 * snap, 0.12 * s);
          c.rightArm.rotation.set(-1.68 * strike + 0.35 * coil, -0.55 * sweep, -0.42 * strike);
          c.leftArm.rotation.set(-1.54 * strike + 0.25 * coil, 0.55 * sweep, 0.42 * strike);
          if (c.rightArm.forearm) c.rightArm.forearm.rotation.x = -0.25 * snap;
          if (c.leftArm.forearm) c.leftArm.forearm.rotation.x = -0.25 * snap;
        } else if (!pose.isMonster && (martial === "mage-cast" || c.id === "scholar" || weaponKind === "brush" || weaponKind === "inkstone")) {
          // Ranged spell-weaving / calligraphy sweep
          c.bodyPivot.position.y += 0.14 * s;
          c.bodyPivot.rotation.y = (0.38 * coil) - (0.34 * strike);
          c.torsoPivot.rotation.set(0.24 * strike - 0.12 * coil, -0.28 * strike + 0.2 * coil, 0);
          c.rightArm.rotation.set(-0.4 * coil - 1.75 * strike, -0.35 * sweep, 0.28 * strike);
          if (c.rightArm.forearm) c.rightArm.forearm.rotation.x = -0.48 * coil - 0.14 * strike;
          c.leftArm.rotation.set(weaponKind === "inkstone" ? -1.18 * strike : -0.82 * strike, 0.24, -0.2 * strike);
          if (c.leftArm.forearm) c.leftArm.forearm.rotation.x = -0.65 * strike;
        } else {
          // Tiger-palm / Gale-dash martial cross strike with chambered off-hand
          c.bodyPivot.position.y += (isDashSlash ? 0.2 : 0.15) * s;
          c.bodyPivot.rotation.y = (0.42 * coil) + (-0.42 * strike);
          c.torsoPivot.rotation.set(0.42 * strike - 0.16 * coil, -0.34 * strike + 0.24 * coil, 0);
          if (c.traditionalCane && !rig.equippedGear?.weapon) {
            c.traditionalCane.visible = true;
            const armX = p < 0.26
              ? -2.75 * (p / 0.26)
              : -2.75 + 2.05 * Math.min(1, (p - 0.26) / 0.4);
            c.rightArm.rotation.set(armX, -0.14 * strike, 0.14 * strike);
            c.rightArm.forearm.rotation.x = -0.32 * strike;
            c.traditionalCane.rotation.x = -0.52 * strike;
            c.leftArm.rotation.set(-1.25 * strike, 0.24 * strike, 0.18 * strike);
          } else {
            c.rightArm.rotation.set(0.48 * coil - 1.98 * strike, -0.22 * strike, 0.1 * strike);
            c.rightArm.forearm.rotation.x = -0.7 * coil - 0.12 * strike;
            c.rightArm.forearm.position.z += 0.14 * strike;
            c.leftArm.rotation.set(0.32 * coil - 1.85 * strike, 0.22 * strike, -0.1 * strike);
            c.leftArm.forearm.rotation.x = -0.65 * coil - 0.12 * strike;
            c.leftArm.forearm.position.z += 0.14 * strike;
          }
        }
        // Authentic horse-stance / lunging knee bend
        c.leftLeg.rotation.x = isJumpSlam ? -0.62 * s : isWhirlwind ? -0.34 * snap : -0.46 * snap;
        c.rightLeg.rotation.x = isJumpSlam ? 0.48 * s : isWhirlwind ? 0.28 * snap : 0.42 * snap;
        if (c.leftLeg.shin) c.leftLeg.shin.rotation.x = 0.46 * snap;
        if (c.rightLeg.shin) c.rightLeg.shin.rotation.x = 0.24 * snap;
        c.headPivot.rotation.x = isJumpSlam ? 0.2 * s : -0.16 * snap;
      } else {
        const horned = ["cow", "buffalo"].includes(c.id);
        if (isWhirlwind) {
          c.bodyPivot.position.y += 0.24 * s;
          c.bodyPivot.rotation.y = p * Math.PI * 2 * (martial === "supreme-ultimate" ? 1.5 : 1);
          c.spinePivot.rotation.set(-0.24 * snap, 0, 0);
          c.frontLeftLeg.rotation.set(-1.42 * snap, 0.28 * snap, 0.34 * snap);
          c.frontRightLeg.rotation.set(-1.42 * snap, -0.28 * snap, -0.34 * snap);
          c.backLeftLeg.rotation.x = 0.48 * snap;
          c.backRightLeg.rotation.x = 0.48 * snap;
          c.tailPivot.rotation.set(0.6 * snap, Math.sin(p * 16) * 0.35, 0);
        } else if (isJumpSlam) {
          const arcY = Math.sin(Math.min(1, p / 0.9) * Math.PI);
          c.bodyPivot.position.y += 0.9 * arcY;
          const slamT = p < 0.42 ? 0 : Math.min(1, (p - 0.42) / 0.34);
          const windT = p < 0.42 ? p / 0.42 : 1 - slamT;
          if (martial === "dragon-descent") {
            c.bodyPivot.rotation.y = p * Math.PI * 0.9 * (1 - slamT * 0.65);
          }
          c.spinePivot.rotation.set(-0.46 * windT + 0.54 * slamT, 0, 0);
          c.headPivot.rotation.set(horned ? 0.98 * slamT - 0.28 * windT : -0.32 * windT + 0.38 * slamT, 0, 0);
          c.frontLeftLeg.rotation.set(-1.72 * windT + 0.28 * slamT, 0.22 * windT, 0.28 * windT);
          c.frontRightLeg.rotation.set(-1.72 * windT + 0.28 * slamT, -0.22 * windT, -0.28 * windT);
          c.backLeftLeg.rotation.x = 0.7 * windT;
          c.backRightLeg.rotation.x = 0.7 * windT;
          c.tailPivot.rotation.set(0.65 * s, 0, 0);
        } else if (isThrust) {
          c.bodyPivot.position.y += 0.09 * s;
          c.headPivot.rotation.set(horned ? 1.08 * strike : 0.16 * strike, 0, 0);
          c.spinePivot.rotation.set(0.32 * strike - 0.12 * coil, 0, 0);
          c.frontLeftLeg.rotation.x = -1.32 * strike + 0.25 * coil;
          c.frontRightLeg.rotation.x = -1.32 * strike + 0.25 * coil;
          c.backLeftLeg.rotation.x = 0.72 * strike;
          c.backRightLeg.rotation.x = 0.72 * strike;
          c.tailPivot.rotation.set(0.58 * snap, 0, 0);
        } else if (horned) {
          c.bodyPivot.position.y += 0.14 * s;
          c.headPivot.rotation.set(0.98 * strike - 0.22 * coil, 0, 0);
          c.spinePivot.rotation.set(0.38 * strike, 0, 0);
          c.frontLeftLeg.rotation.x = -1.45 * snap;
          c.frontRightLeg.rotation.x = -1.45 * snap;
          c.tailPivot.rotation.set(0.55 * snap, 0, 0);
        } else {
          c.bodyPivot.position.y += 0.22 * s;
          c.spinePivot.rotation.set(-0.42 * strike + 0.14 * coil, 0, 0);
          c.headPivot.rotation.x = -0.28 * snap;
          c.frontLeftLeg.rotation.set(-1.68 * strike, 0.24 * strike, 0.3 * strike);
          c.frontRightLeg.rotation.set(-1.68 * strike, -0.24 * strike, -0.3 * strike);
          c.backLeftLeg.rotation.x = 0.62 * snap;
          c.backRightLeg.rotation.x = 0.62 * snap;
          c.tailPivot.rotation.set(0.48 * snap, Math.sin(p * 14) * 0.45, 0);
        }
        if (c.earL && c.earR) {
          c.earL.rotation.z = 0.28 * snap;
          c.earR.rotation.z = -0.28 * snap;
        }
      }
      c.bodyPivot.position.z += skillLunge;
      return;
    }

    const combo = pose.combo === 2 ? 2 : pose.combo === 3 ? 3 : 1;
    const isRangedRig =
      !pose.isMonster &&
      (c.id === "scholar" ||
        c.id === "ao-dai-woman" ||
        ["brush", "fan", "inkstone", "nonla", "beercan", "bow"].includes(weaponKind));
    const lungeZ = (isRangedRig ? 0.08 : combo === 3 ? 0.28 : 0.2) * snap;

    if (c.kind === "human") {
      if (!pose.isMonster && (weaponKind === "bow" || (c.id === "ao-dai-woman" && !weaponKind))) {
        const draw = p < 0.36 ? Math.sin((p / 0.36) * (Math.PI / 2)) : Math.max(0, 1 - (p - 0.36) / 0.2);
        const rel = p < 0.36 ? 0 : Math.sin(Math.min(1, (p - 0.36) / 0.24) * (Math.PI / 2));
        if (combo === 3) c.bodyPivot.position.y += 0.12 * s;
        c.bodyPivot.rotation.y = 0.48 * draw + 0.32 * (1 - p);
        c.torsoPivot.rotation.set(0.08 * s, 0.28 * s, 0);
        c.leftArm.rotation.set(-1.55, 0.28, 0.08);
        if (c.leftArm.forearm) c.leftArm.forearm.rotation.x = -0.12;
        c.rightArm.rotation.set(-1.35 + 0.16 * rel, -0.32 * draw, -0.3 * draw);
        if (c.rightArm.forearm) c.rightArm.forearm.rotation.x = -1.35 * draw - 0.15 * rel;
        c.leftLeg.rotation.x = -0.26 * snap;
        c.rightLeg.rotation.x = 0.28 * snap;
      } else if (!pose.isMonster && (weaponKind === "nonla" || weaponKind === "beercan")) {
        const wind = p < 0.26 ? p / 0.26 : 0;
        const rel = p >= 0.26 ? Math.sin(Math.min(1, (p - 0.26) / 0.38) * (Math.PI / 2)) : 0;
        if (combo === 3) c.bodyPivot.position.y += 0.1 * s;
        c.bodyPivot.rotation.y = (combo === 2 ? -1 : 1) * (0.45 * wind - 0.55 * rel);
        c.torsoPivot.rotation.set(-0.14 * wind + 0.26 * rel, (combo === 2 ? -0.35 : 0.35) * (wind - rel), 0);
        c.rightArm.rotation.set(0.35 * wind - 1.92 * rel, -0.3 * rel, -0.38 * wind + 0.28 * rel);
        if (c.rightArm.forearm) c.rightArm.forearm.rotation.x = -0.6 * wind - 0.12 * rel;
        c.leftArm.rotation.set(-0.48 * rel, 0.22, 0.24 * rel);
        c.leftLeg.rotation.x = -0.26 * snap;
        c.rightLeg.rotation.x = 0.26 * snap;
      } else if (!pose.isMonster && (c.id === "scholar" || weaponKind === "brush" || weaponKind === "fan" || weaponKind === "inkstone")) {
        if (c.traditionalCane && !rig.equippedGear?.weapon) {
          c.traditionalCane.visible = true;
          c.traditionalCane.rotation.set(-0.62 * snap, 0, combo === 2 ? -0.35 * snap : 0);
        }
        if (combo === 3) c.bodyPivot.position.y += 0.1 * s;
        c.bodyPivot.rotation.y = combo === 2 ? 0.34 * snap : -0.26 * snap;
        c.torsoPivot.rotation.set(0.18 * snap, combo === 2 ? 0.32 * snap : -0.28 * snap, 0);
        c.rightArm.rotation.set(combo === 3 ? -1.78 * snap : -1.48 * snap, (combo === 2 ? 0.45 : -0.25) * snap, 0.18 * snap);
        if (c.rightArm.forearm) c.rightArm.forearm.rotation.x = -0.24 * snap;
        c.leftArm.rotation.set(combo === 3 || weaponKind === "inkstone" ? -1.25 * snap : -0.45 * snap, 0.22 * snap, -0.16 * snap);
        c.leftLeg.rotation.x = -0.22 * snap;
        c.rightLeg.rotation.x = 0.24 * snap;
      } else if (c.traditionalCane && !rig.equippedGear?.weapon) {
        c.traditionalCane.visible = true;
        if (combo === 1) {
          c.bodyPivot.rotation.y = -0.25 * snap;
          c.torsoPivot.rotation.set(0.22 * snap, -0.32 * snap, 0);
          c.rightArm.rotation.set(-1.35 * snap, -0.1 * snap, 0.08 * snap);
          c.rightArm.forearm.rotation.x = -0.35 * snap;
          c.traditionalCane.rotation.x = -0.45 * snap;
          c.leftArm.rotation.set(-0.35 * snap, 0.2 * snap, 0.22 * snap);
          c.leftLeg.rotation.x = -0.24 * snap;
          c.rightLeg.rotation.x = 0.24 * snap;
        } else if (combo === 2) {
          c.bodyPivot.rotation.y = (0.55 - 1.35 * p) * s;
          c.torsoPivot.rotation.set(0.18 * snap, (0.45 - 0.9 * p) * s, 0);
          c.rightArm.rotation.set(-1.15 * snap, (-0.75 + 1.55 * p) * s, -0.55 * snap);
          c.rightArm.forearm.rotation.x = -0.25 * snap;
          c.traditionalCane.rotation.set(-0.65 * snap, 0, -0.4 * snap);
          c.leftArm.rotation.set(0.2 * s, 0, 0.28 * s);
          c.leftLeg.rotation.x = 0.22 * snap;
          c.rightLeg.rotation.x = -0.26 * snap;
        } else {
          c.bodyPivot.position.y += 0.1 * s;
          c.torsoPivot.rotation.set((-0.16 + 0.52 * snap), 0.15 * s, 0);
          const armX = p < 0.3
            ? -2.3 * (p / 0.3)
            : -2.3 + 1.55 * Math.min(1, (p - 0.3) / 0.45);
          c.rightArm.rotation.set(armX, -0.1 * snap, 0.12 * snap);
          c.rightArm.forearm.rotation.x = -0.28 * snap;
          c.traditionalCane.rotation.x = -0.38 * snap;
          c.leftArm.rotation.set(-1.05 * snap, 0.24 * snap, 0.18 * snap);
          c.leftLeg.rotation.x = -0.34 * snap;
          c.rightLeg.rotation.x = 0.34 * snap;
        }
      } else if (combo === 1) {
        c.bodyPivot.rotation.y = -0.28 * snap;
        c.torsoPivot.rotation.set(0.18 * snap, -0.42 * snap, 0);
        c.rightArm.rotation.set(-1.55 * snap, -0.18 * snap, 0.1 * snap);
        c.rightArm.forearm.rotation.x = -0.12 * snap;
        c.rightArm.forearm.position.z += 0.1 * snap;
        c.leftArm.rotation.set(-0.45 * snap, 0.25 * snap, 0.22 * snap);
        c.leftArm.forearm.rotation.x = -0.82 * snap;
        c.leftLeg.rotation.x = -0.28 * snap;
        c.rightLeg.rotation.x = 0.26 * snap;
      } else if (combo === 2) {
        c.bodyPivot.rotation.y = 0.34 * snap;
        c.torsoPivot.rotation.set(0.16 * snap, 0.48 * snap, 0);
        c.leftArm.rotation.set(-1.42 * snap, (0.55 - 0.9 * p) * s, -0.38 * snap);
        c.leftArm.forearm.rotation.x = -0.42 * snap;
        c.leftArm.forearm.position.z += 0.09 * snap;
        c.rightArm.rotation.set(0.32 * snap, 0, -0.25 * snap);
        c.leftLeg.rotation.x = 0.24 * snap;
        c.rightLeg.rotation.x = -0.28 * snap;
      } else {
        c.bodyPivot.position.y += 0.11 * s;
        c.bodyPivot.rotation.y = (0.35 - 0.75 * p) * s;
        c.torsoPivot.rotation.set(0.28 * snap, -0.22 * snap, 0);
        c.rightArm.rotation.set(-1.95 * snap, -0.24 * snap, 0.2 * snap);
        c.rightArm.forearm.rotation.x = -0.22 * snap;
        c.rightArm.forearm.position.z += 0.11 * snap;
        c.leftArm.rotation.set(-1.45 * snap, 0.24 * snap, -0.18 * snap);
        c.leftArm.forearm.rotation.x = -0.32 * snap;
        c.leftLeg.rotation.x = -0.36 * snap;
        c.rightLeg.rotation.x = 0.38 * snap;
        if (c.leftLeg.shin) c.leftLeg.shin.rotation.x = 0.35 * snap;
      }
      c.headPivot.rotation.x = -0.12 * snap;
    } else {
      const horned = ["cow", "buffalo"].includes(c.id);
      if (horned) {
        if (combo === 1) {
          c.bodyPivot.rotation.y = -0.22 * snap;
          c.headPivot.rotation.set(0.55 * snap, -0.38 * snap, -0.22 * snap);
          c.spinePivot.rotation.set(0.18 * snap, -0.22 * snap, 0);
          c.frontRightLeg.rotation.x = -0.95 * snap;
          c.frontLeftLeg.rotation.x = 0.2 * snap;
        } else if (combo === 2) {
          c.bodyPivot.rotation.y = 0.22 * snap;
          c.headPivot.rotation.set(0.5 * snap, 0.42 * snap, 0.22 * snap);
          c.spinePivot.rotation.set(0.16 * snap, 0.24 * snap, 0);
          c.frontLeftLeg.rotation.x = -0.95 * snap;
          c.frontRightLeg.rotation.x = 0.2 * snap;
        } else {
          c.bodyPivot.position.y += 0.09 * s;
          c.headPivot.rotation.set(0.82 * snap, 0, 0);
          c.spinePivot.rotation.set(0.28 * snap, 0, 0);
          c.frontLeftLeg.rotation.x = -1.25 * snap;
          c.frontRightLeg.rotation.x = -1.25 * snap;
          c.tailPivot.rotation.set(0.45 * snap, 0, 0);
        }
      } else if (combo === 1) {
        c.bodyPivot.rotation.y = -0.24 * snap;
        c.spinePivot.rotation.set(-0.18 * snap, -0.26 * snap, 0);
        c.headPivot.rotation.x = -0.18 * snap;
        c.frontRightLeg.rotation.set(-1.35 * snap, -0.35 * snap, -0.28 * snap);
        c.frontLeftLeg.rotation.x = 0.22 * snap;
        c.tailPivot.rotation.y = 0.4 * snap;
      } else if (combo === 2) {
        c.bodyPivot.rotation.y = 0.26 * snap;
        c.spinePivot.rotation.set(-0.18 * snap, 0.28 * snap, 0);
        c.headPivot.rotation.x = -0.18 * snap;
        c.frontLeftLeg.rotation.set(-1.35 * snap, 0.35 * snap, 0.28 * snap);
        c.frontRightLeg.rotation.x = 0.22 * snap;
        c.tailPivot.rotation.y = -0.4 * snap;
      } else {
        c.bodyPivot.position.y += 0.13 * s;
        c.spinePivot.rotation.set(-0.34 * snap, 0, 0);
        c.headPivot.rotation.x = -0.25 * snap;
        c.frontLeftLeg.rotation.set(-1.45 * snap, 0.18 * snap, 0.22 * snap);
        c.frontRightLeg.rotation.set(-1.45 * snap, -0.18 * snap, -0.22 * snap);
        c.backLeftLeg.rotation.x = 0.45 * snap;
        c.backRightLeg.rotation.x = 0.45 * snap;
        c.tailPivot.rotation.set(0.4 * snap, Math.sin(p * 12) * 0.4, 0);
      }
      if (c.earL && c.earR) {
        c.earL.rotation.z = 0.22 * snap;
        c.earR.rotation.z = -0.22 * snap;
      }
    }
    c.bodyPivot.position.z += lungeZ;
  }
}

export {
  applyCombatPose,
  clearCombatPose,
};
