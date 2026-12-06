function clearCombatPose(rig) {
  for (const base of rig.combatBases || []) {
    base.object.position.copy(base.position);
    base.object.quaternion.copy(base.quaternion);
  }
  for (const mat of rig.combatFlashMaterials || []) mat.emissiveIntensity = mat.userData.combatBaseIntensity;
}
function applyCombatPose(rig, pose) {
  if (!pose) return;
  const c = rig.character, p = Math.max(0, Math.min(1, pose.progress || 0)), s = Math.sin(p * Math.PI);
  const objects = [c.bodyPivot, c.headPivot, c.leftArm, c.rightArm, c.leftArm?.forearm, c.rightArm?.forearm, c.leftLeg, c.rightLeg, c.frontLeftLeg, c.frontRightLeg].filter(Boolean);
  rig.combatBases = objects.map((object) => ({ object, position: object.position.clone(), quaternion: object.quaternion.clone() }));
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
    }
  } else if (pose.kind === "hit") {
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
    for (const m of rig.combatFlashMaterials) m.emissiveIntensity = (Math.sin(p * 24) > 0 ? 0.8 : 0.12) * (1 - p);
    c.bodyPivot.rotation.x = -0.3 * s;
    c.headPivot.rotation.x = -0.2 * s;
    c.bodyPivot.position.z -= 0.1 * s;
  } else if (pose.kind === "attack") {
    const side = pose.combo === 2 ? -1 : 1;
    c.bodyPivot.rotation.y = side * (0.35 - 1.1 * p) * s;
    if (c.kind === "human") {
      const arm = side === 1 ? c.rightArm : c.leftArm;
      const thrust=Math.sin(Math.min(1,p/.42)*Math.PI/2)*Math.max(0,1-Math.max(0,p-.55)*2);
      arm.rotation.set(-Math.PI/2*thrust,side*.15,side*.12*s);
      arm.forearm.rotation.x = -.08*thrust;
      arm.forearm.position.z += .12*thrust;
      c.leftLeg.rotation.x = -0.16 * s;
      c.rightLeg.rotation.x = 0.16 * s;
      if (c.traditionalCane) {
        c.traditionalCane.visible = true;
        c.rightArm.rotation.x = -1.4 * s;
      }
    } else {
      const horned = ["cow", "buffalo"].includes(c.id);
      c.headPivot.rotation.x = (horned ? 0.65 : -0.3) * s;
      c.bodyPivot.rotation.x = 0.25 * s;
      c.frontLeftLeg.rotation.x = -1.1 * s;
      c.frontRightLeg.rotation.x = -1.1 * s;
    }
    c.bodyPivot.position.z += 0.42 * s;
  }
}
export {
  applyCombatPose,
  clearCombatPose
};
