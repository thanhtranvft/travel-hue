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
      const isWhirlwind = (Number(pose.arc) || 0) >= 360;
      const skillLunge = isWhirlwind ? 0.14 * snap : 0.4 * snap;
      if (c.kind === "human") {
        if (isWhirlwind) {
          c.bodyPivot.position.y += 0.22 * s;
          c.bodyPivot.rotation.y = p * Math.PI * 2;
          c.torsoPivot.rotation.set(0.24 * snap, 0, 0);
          c.rightArm.rotation.set(-1.35 * snap, 0, -1.15 * snap);
          c.leftArm.rotation.set(-1.35 * snap, 0, 1.15 * snap);
          if (c.traditionalCane && !rig.equippedGear?.weapon) {
            c.traditionalCane.visible = true;
            c.traditionalCane.rotation.set(-1.15 * snap, 0, -0.35 * snap);
          }
        } else {
          c.bodyPivot.position.y += 0.16 * s;
          c.bodyPivot.rotation.y = (0.38 - 0.76 * p) * s;
          c.torsoPivot.rotation.set(0.4 * snap, -0.18 * snap, 0);
          if (c.traditionalCane && !rig.equippedGear?.weapon) {
            c.traditionalCane.visible = true;
            const armX = p < 0.28
              ? -2.65 * (p / 0.28)
              : -2.65 + 1.95 * Math.min(1, (p - 0.28) / 0.42);
            c.rightArm.rotation.set(armX, -0.1 * snap, 0.12 * snap);
            c.rightArm.forearm.rotation.x = -0.25 * snap;
            c.traditionalCane.rotation.x = -0.45 * snap;
            c.leftArm.rotation.set(-1.35 * snap, 0.22 * snap, 0.16 * snap);
          } else {
            c.rightArm.rotation.set(-1.92 * snap, -0.18 * snap, 0.08 * snap);
            c.rightArm.forearm.rotation.x = -0.18 * snap;
            c.rightArm.forearm.position.z += 0.12 * snap;
            c.leftArm.rotation.set(-1.82 * snap, 0.18 * snap, -0.08 * snap);
            c.leftArm.forearm.rotation.x = -0.18 * snap;
            c.leftArm.forearm.position.z += 0.12 * snap;
          }
        }
        c.leftLeg.rotation.x = -0.38 * snap;
        c.rightLeg.rotation.x = 0.38 * snap;
        if (c.leftLeg.shin) c.leftLeg.shin.rotation.x = 0.38 * snap;
        c.headPivot.rotation.x = -0.16 * snap;
      } else {
        const horned = ["cow", "buffalo"].includes(c.id);
        if (isWhirlwind) {
          c.bodyPivot.position.y += 0.22 * s;
          c.bodyPivot.rotation.y = p * Math.PI * 2;
          c.spinePivot.rotation.set(-0.22 * snap, 0, 0);
          c.frontLeftLeg.rotation.set(-1.35 * snap, 0.25 * snap, 0.32 * snap);
          c.frontRightLeg.rotation.set(-1.35 * snap, -0.25 * snap, -0.32 * snap);
          c.backLeftLeg.rotation.x = 0.45 * snap;
          c.backRightLeg.rotation.x = 0.45 * snap;
          c.tailPivot.rotation.set(0.55 * snap, 0, 0);
        } else if (horned) {
          c.bodyPivot.position.y += 0.12 * s;
          c.headPivot.rotation.set(0.95 * snap, 0, 0);
          c.spinePivot.rotation.set(0.36 * snap, 0, 0);
          c.frontLeftLeg.rotation.x = -1.4 * snap;
          c.frontRightLeg.rotation.x = -1.4 * snap;
          c.tailPivot.rotation.set(0.5 * snap, 0, 0);
        } else {
          c.bodyPivot.position.y += 0.2 * s;
          c.spinePivot.rotation.set(-0.38 * snap, 0, 0);
          c.headPivot.rotation.x = -0.26 * snap;
          c.frontLeftLeg.rotation.set(-1.62 * snap, 0.22 * snap, 0.28 * snap);
          c.frontRightLeg.rotation.set(-1.62 * snap, -0.22 * snap, -0.28 * snap);
          c.backLeftLeg.rotation.x = 0.58 * snap;
          c.backRightLeg.rotation.x = 0.58 * snap;
          c.tailPivot.rotation.set(0.45 * snap, Math.sin(p * 14) * 0.42, 0);
        }
        if (c.earL && c.earR) {
          c.earL.rotation.z = 0.26 * snap;
          c.earR.rotation.z = -0.26 * snap;
        }
      }
      c.bodyPivot.position.z += skillLunge;
      return;
    }

    const combo = pose.combo === 2 ? 2 : pose.combo === 3 ? 3 : 1;
    const lungeZ = (combo === 3 ? 0.28 : 0.2) * snap;

    if (c.kind === "human") {
      if (c.traditionalCane && !rig.equippedGear?.weapon) {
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
