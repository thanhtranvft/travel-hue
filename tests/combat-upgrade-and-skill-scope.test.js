import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { AVATAR_IDS } from "../src/core/network/protocol.js";
import { TouringBike } from "../src/core/vehicle/TouringBike.js";
import { CombatFx, getCombatPalette } from "../src/core/world/CombatFx.js";
import { getScopedSkillPanelData } from "../src/ui/SkillPanelUI.js";
import { getSkillsForAvatar } from "../src/core/progression/skillsCatalog.js";

test("getScopedSkillPanelData locks skill display exclusively to the logged-in character class", () => {
  for (const avatarId of AVATAR_IDS) {
    const account = {
      name: "Người Chơi Huế",
      level: 12,
      selectedAvatar: avatarId,
      coins: 500,
      skills: [],
    };
    const scoped = getScopedSkillPanelData({
      avatarId,
      account,
      skills: account.skills,
    });
    assert.equal(scoped.activeAvatar, avatarId);
    assert.equal(scoped.defs.length, 10);
    assert.deepEqual(
      scoped.defs.map((d) => d.id),
      getSkillsForAvatar(avatarId).map((d) => d.id),
    );
    for (const def of scoped.defs) {
      assert.equal(def.avatarId, avatarId);
    }
  }
});

test("CombatFx renders distinct combo slash arcs, finisher shockwave, and radial impact sparks", () => {
  const scene = new THREE.Scene();
  const fx = new CombatFx(scene);
  assert.equal(scene.children.length, 1);

  fx.punch({ x: 0, y: 0.25, z: 0 }, 0.4, 2.6, { combo: 1, avatarId: "boy" });
  const c1 = fx.items[0];
  assert.equal(c1.group.visible, true);
  assert.equal(c1.slashGroup.visible, true);
  assert.equal(c1.streak.visible, true);
  assert.equal(c1.shockRing.visible, false);
  assert.equal(c1.swingDir, 1);

  fx.punch({ x: 0, y: 0.25, z: 0 }, 0.4, 2.6, { combo: 2, avatarId: "girl" });
  const c2 = fx.items[1];
  assert.equal(c2.swingDir, -1);
  assert.equal(c2.shockRing.visible, false);

  fx.punch({ x: 0, y: 0.25, z: 0 }, 0.4, 3.2, { combo: 3, avatarId: "scholar" });
  const c3 = fx.items[2];
  assert.equal(c3.isFinisher, true);
  assert.equal(c3.shockRing.visible, true);

  fx.impact({ x: 0, y: 1.0, z: 2.2 }, true, 3);
  const imp = fx.items[3];
  assert.equal(imp.impact.visible, true);
  assert.ok(imp.impactScale > 1.3);

  fx.update(0.1, { x: 0, y: 0.25, z: 0 });
  assert.ok(imp.sparks.some((s) => Math.hypot(s.position.x, s.position.y) > 0.16));
  assert.equal(getCombatPalette("scholar").main, "#ffd466");
});

test("all 8 avatars express distinct 3-hit melee combo poses and cleanly reset back to neutral", () => {
  for (const avatar of AVATAR_IDS) {
    const bike = new TouringBike({ avatar, mode: "foot" });
    const snapshots = [];
    for (const combo of [1, 2, 3]) {
      bike.combatPose = { kind: "attack", combo, progress: 0.36 };
      bike.update(0.02, 0, 0, false, { poseOnly: true, stance: "idle" });
      snapshots.push({
        bodyY: bike.rig.character.bodyPivot.position.y,
        bodyRotY: bike.rig.character.bodyPivot.rotation.y,
        headRotX: bike.rig.character.headPivot.rotation.x,
        rArmRotX: bike.rig.character.rightArm?.rotation.x ?? bike.rig.character.frontRightLeg?.rotation.x ?? 0,
        lArmRotX: bike.rig.character.leftArm?.rotation.x ?? bike.rig.character.frontLeftLeg?.rotation.x ?? 0,
      });
    }
    // Combo 1, Combo 2, and Combo 3 must not be identical poses
    assert.notDeepEqual(snapshots[0], snapshots[1], `${avatar} combo 1 vs 2`);
    assert.notDeepEqual(snapshots[0], snapshots[2], `${avatar} combo 1 vs 3`);

    bike.combatPose = null;
    bike.update(0.02, 0, 0, false, { poseOnly: true, stance: "idle" });
    assert.ok(Math.abs(bike.rig.character.bodyPivot.rotation.y) < 1e-3, avatar);
    assert.ok(bike.rig.character.bodyPivot.position.y > 0.3, avatar);
  }
});
