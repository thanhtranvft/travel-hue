import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {
  AVATAR_STAT_PROFILES,
  CLASS_ARCHETYPES,
  calculateCombatDamage,
  computeCharacterStats,
} from "../src/core/progression/statsCatalog.js";
import {
  SKILL_DEFINITIONS,
  computeEffectiveCooldownMs,
  getDefaultLoadoutForAvatar,
} from "../src/core/progression/skillsCatalog.js";
import {
  asCombatSkill,
  combatSkillStats,
  getSkillMartialMeta,
} from "../src/core/progression/combatSkills.js";
import {
  CombatState,
  meleeReach,
  resolveRangedAimTarget,
} from "../src/core/combat/rules.js";
import { MonsterWorldSim } from "../src/core/combat/monsterAI.js";
import { Room } from "../server/Room.js";
import { tickCombat } from "../server/combat.js";
import { SkillController } from "../src/core/world/SkillController.js";
import { SkillSceneFX } from "../src/core/world/SkillSceneFX.js";
import {
  getItemDefinition,
  getWeaponEffectKind,
} from "../src/core/progression/itemsCatalog.js";
import { NPC_MERCHANTS } from "../src/core/progression/npcShopCatalog.js";
import {
  MONSTER_SPECIES,
  getEffectiveMonsterLootTable,
} from "../src/core/combat/monstersCatalog.js";
import { TouringBike } from "../src/core/vehicle/TouringBike.js";
import { applyCombatPose, clearCombatPose } from "../src/core/vehicle/CombatPose.js";
import { CombatFx } from "../src/core/world/CombatFx.js";
import { renderItemIconSvg } from "../src/ui/itemIconsSvg.js";
import {
  computeCombatPower,
  selectBestEquipmentPlan,
} from "../src/ui/InventoryShopUI.js";

test("Mage (scholar) & Archer (ao-dai-woman) archetypes and 8-class stat parity across Lv.1-99", () => {
  assert.ok(CLASS_ARCHETYPES.mage.avatars.includes("scholar"));
  assert.ok(CLASS_ARCHETYPES.archer.avatars.includes("ao-dai-woman"));
  assert.equal(SKILL_DEFINITIONS.length, 96);

  const avatars = Object.keys(AVATAR_STAT_PROFILES);
  for (const level of [1, 10, 50, 99]) {
    const byAvatar = Object.fromEntries(
      avatars.map((avatarId) => [
        avatarId,
        computeCharacterStats({ avatarId, level }),
      ]),
    );

    const scholar = byAvatar.scholar;
    const archer = byAvatar["ao-dai-woman"];

    // Scholar (Mage): lowest HP, DEF, and AGI; highest skillPowerPct; top-tier ATK
    for (const id of avatars) {
      if (id !== "scholar") {
        assert.ok(
          scholar.maxHp < byAvatar[id].maxHp,
          `Lv.${level} scholar maxHp (${scholar.maxHp}) < ${id} (${byAvatar[id].maxHp})`,
        );
        assert.ok(
          scholar.def < byAvatar[id].def,
          `Lv.${level} scholar def (${scholar.def}) < ${id} (${byAvatar[id].def})`,
        );
        assert.ok(
          scholar.agi < byAvatar[id].agi,
          `Lv.${level} scholar agi (${scholar.agi}) < ${id} (${byAvatar[id].agi})`,
        );
        assert.ok(
          scholar.skillPowerPct > byAvatar[id].skillPowerPct,
          `Lv.${level} scholar skillPowerPct (${scholar.skillPowerPct}) > ${id} (${byAvatar[id].skillPowerPct})`,
        );
      }
    }
    assert.ok(scholar.atk >= byAvatar.boy.atk * 1.25);

    // Ao-dai-woman (Archer): low HP & DEF vs frontliners, moderate ATK, high AGI & CritRate, highest CritDmg
    assert.ok(archer.maxHp < byAvatar.buffalo.maxHp);
    assert.ok(archer.maxHp < byAvatar.boy.maxHp);
    assert.ok(archer.def < byAvatar.boy.def);
    assert.ok(archer.def < byAvatar.girl.def);
    assert.ok(archer.atk < byAvatar.buffalo.atk);
    assert.ok(archer.agi > byAvatar.boy.agi);
    assert.ok(archer.agi > byAvatar.girl.agi);
    assert.ok(archer.critRate >= 22);
    for (const id of avatars) {
      if (id !== "ao-dai-woman") {
        assert.ok(
          archer.critDmg >= byAvatar[id].critDmg,
          `Lv.${level} archer critDmg (${archer.critDmg}) >= ${id} (${byAvatar[id].critDmg})`,
        );
      }
    }

    // Balance parity: no class falls outside healthy power envelope vs peer classes
    const powers = avatars.map((id) => computeCombatPower(byAvatar[id]));
    const minPower = Math.min(...powers);
    const maxPower = Math.max(...powers);
    assert.ok(
      maxPower / minPower <= 1.65,
      `Lv.${level} combat power spread (${minPower}..${maxPower}) must stay balanced`,
    );

    // Every class survives two same-level critical skill hits
    for (const defId of avatars) {
      for (const atkId of avatars) {
        const hit = calculateCombatDamage({
          attackerStats: byAvatar[atkId],
          defenderStats: byAvatar[defId],
          isSkill: true,
          rawMultiplier: 2,
          critRoll: 0,
        });
        assert.ok(byAvatar[defId].maxHp > hit.damage * 2);
      }
    }
  }
});

test("Mage & Archer have ranged meleeReach, CDR passive, and ranged combat skills", () => {
  assert.ok(meleeReach("scholar", 1) >= 7.0);
  assert.ok(meleeReach("scholar", 3) > meleeReach("scholar", 1));
  assert.ok(meleeReach("ao-dai-woman", 1) >= 6.8);
  assert.ok(meleeReach("ao-dai-woman", 3) > meleeReach("ao-dai-woman", 1));
  assert.ok(meleeReach("boy", 1) < 3.0);

  const scholarPassiveR1 = combatSkillStats("scholar", "passive", 1);
  const scholarPassiveR5 = combatSkillStats("scholar", "passive", 5);
  assert.ok(scholarPassiveR1.cooldownReducePct >= 12);
  assert.ok(scholarPassiveR5.cooldownReducePct > scholarPassiveR1.cooldownReducePct);
  assert.ok(scholarPassiveR5.skillPowerPct > scholarPassiveR1.skillPowerPct);

  // Scholar skills have faster cooldowns than Boy equivalents and long ranged reach
  for (const slot of ["active1", "rage", "skill15", "skill35"]) {
    const scholarSkill = combatSkillStats("scholar", slot, 3);
    assert.ok(scholarSkill.range >= 6.8, `${slot} range should be ranged for scholar`);
  }
  for (const slot of ["active1", "active2", "skill10", "skill15", "skill20", "skill30", "skill35", "skill40", "skill50"]) {
    const scholarSkill = combatSkillStats("scholar", slot, 3);
    const boySkill = combatSkillStats("boy", slot, 3);
    assert.ok(scholarSkill.cooldownMs < boySkill.cooldownMs, `${slot} CD should be faster for scholar`);
  }

  // Cooldown reduction computes properly with 2000ms safety floor
  const scholarActive1 = combatSkillStats("scholar", "active1", 1);
  const boyActive1 = combatSkillStats("boy", "active1", 1);
  const effScholar = computeEffectiveCooldownMs(scholarActive1.cooldownMs, scholarPassiveR5);
  const effBoy = computeEffectiveCooldownMs(boyActive1.cooldownMs, combatSkillStats("boy", "passive", 5));
  assert.ok(effScholar < effBoy);
  assert.ok(effScholar >= 2000);

  // Archer passive boosts critRate & critDmg, active skills reach >= 6.8m
  const archerPassive = combatSkillStats("ao-dai-woman", "passive", 3);
  assert.ok(archerPassive.critRatePct >= 7);
  assert.ok(archerPassive.critDmgPct >= 20);
  const archerActive1 = combatSkillStats("ao-dai-woman", "active1", 3);
  assert.ok(archerActive1.range >= 6.8);

  // Preserved thrust & jump-slam stances for slot 15 / 35 while regular skills get mage/archer forms
  assert.equal(getSkillMartialMeta("scholar", "active1").martialStyle, "mage-cast");
  assert.equal(combatSkillStats("scholar", "skill15", 1).animStyle, "thrust");
  assert.equal(combatSkillStats("scholar", "skill35", 1).animStyle, "jump-slam");
  assert.equal(getSkillMartialMeta("ao-dai-woman", "active1").martialStyle, "archer-volley");
  assert.equal(combatSkillStats("ao-dai-woman", "skill15", 1).animStyle, "thrust");
  assert.equal(combatSkillStats("ao-dai-woman", "skill35", 1).animStyle, "jump-slam");
});

test("Mage & Archer weapon families: catalog, 3D attachment, SVG icons, shops, and loot drops", () => {
  const expectedWeapons = [
    ["gear-weapon-brush", "brush"],
    ["gear-weapon-scholar-divine-brush", "brush"],
    ["gear-weapon-fan", "fan"],
    ["gear-weapon-scholar-fan", "fan"],
    ["gear-weapon-inkstone", "inkstone"],
    ["gear-weapon-scholar-inkstone", "inkstone"],
    ["gear-weapon-nonla", "nonla"],
    ["gear-weapon-aodai-nonla", "nonla"],
    ["gear-weapon-beercan", "beercan"],
    ["gear-weapon-bow", "bow"],
  ];

  for (const [itemId, kind] of expectedWeapons) {
    const def = getItemDefinition(itemId);
    assert.ok(def, `${itemId} should exist in itemsCatalog`);
    assert.equal(def.slot, "weapon");
    assert.equal(getWeaponEffectKind(itemId), kind);
    const svg = renderItemIconSvg(itemId);
    assert.match(svg, /<svg/);
    assert.doesNotMatch(svg, /is-fallback/, `${itemId} should have custom SVG artwork`);
  }

  // Verify 3D weapon mounting on TouringBike for all new styles (including bow + arrow dual-hand mount)
  const scene = new THREE.Scene();
  const bike = new TouringBike({ avatar: "scholar", name: "Thầy Đồ" });
  scene.add(bike.group);
  for (const itemId of ["gear-weapon-brush", "gear-weapon-scholar-fan", "gear-weapon-scholar-inkstone"]) {
    bike.setEquippedGear({ weapon: itemId });
    assert.ok(
      bike.rig.equippedGearVisuals?.weapon?.nodes?.length > 0,
      `3D mesh attached for ${itemId}`,
    );
  }

  const archerBike = new TouringBike({ avatar: "ao-dai-woman", name: "Nữ Sinh" });
  scene.add(archerBike.group);
  for (const itemId of ["gear-weapon-nonla", "gear-weapon-beercan", "gear-weapon-bow", "gear-weapon-aodai-nonla"]) {
    archerBike.setEquippedGear({ weapon: itemId });
    const count = archerBike.rig.equippedGearVisuals?.weapon?.nodes?.length || 0;
    assert.ok(count > 0, `3D mesh attached for ${itemId}`);
    if (itemId === "gear-weapon-bow") {
      assert.ok(count >= 2, "Bow attaches both left-hand bow frame and right-hand arrow");
    }
  }

  // Class-specific Auto-Equip respects allowedAvatars
  const planScholar = selectBestEquipmentPlan({
    avatarId: "scholar",
    level: 16,
    inventory: [
      { itemId: "gear-weapon-scholar-inkstone", qty: 1 },
      { itemId: "gear-weapon-aodai-nonla", qty: 1 },
    ],
    equippedGear: {},
  });
  assert.equal(planScholar.nextGear.weapon, "gear-weapon-scholar-inkstone");

  const planArcher = selectBestEquipmentPlan({
    avatarId: "ao-dai-woman",
    level: 16,
    inventory: [
      { itemId: "gear-weapon-scholar-inkstone", qty: 1 },
      { itemId: "gear-weapon-aodai-nonla", qty: 1 },
    ],
    equippedGear: {},
  });
  assert.equal(planArcher.nextGear.weapon, "gear-weapon-aodai-nonla");

  // NPC merchants stock the new Mage & Archer weapons
  const allMerchantStock = new Set(NPC_MERCHANTS.flatMap((npc) => npc.stockIds));
  for (const id of [
    "gear-weapon-nonla",
    "gear-weapon-beercan",
    "gear-weapon-inkstone",
    "gear-weapon-bow",
    "gear-weapon-scholar-fan",
  ]) {
    assert.ok(allMerchantStock.has(id), `Merchant stock includes ${id}`);
  }

  // Mob and Boss loot tables (spec + dynamic bracket Lv.10/20) drop the new weapons
  const allMobAndBossDrops = new Set([
    ...["wild-dog", "wolf", "young-buffalo", "boss-dong-ba", "boss-ngu-binh"].flatMap((kind) =>
      (MONSTER_SPECIES[kind]?.lootTable || []).map((entry) => entry.itemId),
    ),
    ...["wild-dog", "wolf", "young-buffalo", "boss-dong-ba", "boss-ngu-binh"].flatMap((kind) =>
      [10, 20].flatMap((level) =>
        getEffectiveMonsterLootTable(kind, { level }).map((entry) => entry.itemId),
      ),
    ),
  ]);
  for (const id of [
    "gear-weapon-nonla",
    "gear-weapon-beercan",
    "gear-weapon-inkstone",
    "gear-weapon-bow",
    "gear-weapon-scholar-fan",
    "gear-weapon-scholar-inkstone",
    "gear-weapon-aodai-nonla",
  ]) {
    assert.ok(allMobAndBossDrops.has(id), `Monster/Boss loot drops include ${id}`);
  }
});

test("Ranged combat poses and weapon-specific CombatFx impact/punch work across all 6 weapon families", () => {
  const scene = new THREE.Scene();
  const fx = new CombatFx(scene);

  const testCases = [
    ["scholar", "gear-weapon-brush", "brush", { sigil: true, shock: true, slash: false, streak: false }],
    ["scholar", "gear-weapon-scholar-fan", "fan", { sigil: false, shock: true, slash: true, streak: false }],
    ["scholar", "gear-weapon-scholar-inkstone", "inkstone", { sigil: true, shock: true, slash: false, streak: false }],
    ["ao-dai-woman", "gear-weapon-nonla", "nonla", { sigil: true, shock: true, slash: false, streak: false }],
    ["ao-dai-woman", "gear-weapon-beercan", "beercan", { sigil: false, shock: true, slash: false, streak: false }],
    ["ao-dai-woman", "gear-weapon-bow", "bow", { sigil: true, shock: false, slash: false, streak: true }],
  ];

  for (const [avatarId, weaponId, kind, expected] of testCases) {
    const bike = new TouringBike({ avatar: avatarId, name: avatarId });
    bike.setEquippedGear({ weapon: weaponId });

    // Poses animate cleanly for basic combo & skill animStyles
    for (const animStyle of ["", "slash", "thrust", "jump-slam", "spin"]) {
      applyCombatPose(bike.rig, {
        kind: "attack",
        combo: 2,
        progress: 0.45,
        isSkill: Boolean(animStyle),
        animStyle,
        martialStyle: avatarId === "scholar" ? "mage-cast" : "archer-volley",
      });
      clearCombatPose(bike.rig);
    }

    // Weapon-specific impact FX
    const impactItem = fx.impact(
      { x: 3, y: 0.5, z: -2 },
      true,
      3,
      { isSkill: true, weaponId },
    );
    assert.equal(impactItem.weaponKind, kind);
    assert.equal(impactItem.sigilRing.visible, expected.sigil, `${kind} sigilRing`);
    assert.equal(impactItem.shockRing.visible, expected.shock, `${kind} shockRing`);
    assert.equal(impactItem.slashGroup.visible, expected.slash, `${kind} slashGroup`);
    assert.equal(impactItem.streak.visible, expected.streak, `${kind} streak`);

    // Weapon-specific ranged punch FX moves projectile forward
    fx.punch(
      { x: 0, y: 0.2, z: 0 },
      0,
      7.2,
      { avatarId, combo: 1, isSkill: true, weaponId, skillTier: 2 },
    );
    const lastItem = fx.items[(fx.index - 1) % fx.items.length];
    assert.equal(lastItem.weaponKind, kind);
    assert.ok(lastItem.waveSpeed >= 5, `${kind} punch launches ranged projectile (${lastItem.waveSpeed})`);
  }
});

test("Scholar (Thầy Đồ) ranged attacks and spells hit Boss at 11-14m and send FX to target without caster buff aura", () => {
  const origin = { x: 0, y: 0.25, z: 0, heading: 0 };
  const bossMob = {
    id: "boss-tiger-1",
    kind: "boss-tiger-king",
    name: "Boss Hổ Vằn Chúa Sơn Lâm",
    isBoss: true,
    level: 60,
    x: 0.8,
    y: 0.25,
    z: 11.5,
    radius: 1.45,
    hp: 120000,
    maxHp: 120000,
    def: 40,
    alive: true,
    damageByPlayer: new Map(),
  };

  // 1. Both basic J attack and Mage skills target and damage the Boss at 11.5m
  const sim = new MonsterWorldSim([], { now: 1000 });
  sim.monsters = [bossMob];
  const scholarStats = computeCharacterStats({ avatarId: "scholar", level: 60 });
  const alwaysStand = () => true;

  const basicAim = resolveRangedAimTarget(
    origin,
    0,
    [bossMob],
    meleeReach("scholar", 1),
    (115 * Math.PI) / 180,
    alwaysStand,
  );
  assert.equal(basicAim.target?.id, bossMob.id);
  const basicHits = [];
  sim.applyPlayerAttack(
    { id: "p-scholar", avatar: "scholar", x: origin.x, y: origin.y, z: origin.z, heading: basicAim.heading },
    {
      combo: 1,
      heading: basicAim.heading,
      rangedCast: true,
      targetPoint: basicAim.targetPoint,
    },
    scholarStats,
    null,
    1200,
    alwaysStand,
    { onHit: (_mob, info) => basicHits.push(info) },
  );
  assert.equal(basicHits.length, 1, "Scholar J attack should hit Boss at 11.5m");

  for (const slot of ["active1", "active2", "rage", "skill15", "skill30"]) {
    const skillStats = combatSkillStats("scholar", slot, 5);
    assert.ok(skillStats.rangedCast, `${slot} should be flagged rangedCast`);
    assert.ok(!skillStats.selfAura, `${slot} offensive mage skill should not be selfAura`);
    assert.ok(skillStats.range >= 12.5, `${slot} range (${skillStats.range}) must reach >= 12.5m`);

    const aim = resolveRangedAimTarget(
      origin,
      0,
      [bossMob],
      skillStats.range,
      ((skillStats.arc || 105) * Math.PI) / 180,
      alwaysStand,
    );
    assert.equal(aim.target?.id, bossMob.id, `${slot} resolves Boss target at 11.5m`);
    const cs = new CombatState();
    const action = cs.beginSkill(
      `sk-${slot}`,
      2000,
      { ...origin, heading: aim.heading },
      { ...skillStats, targetPoint: aim.targetPoint },
      `scholar-${slot}`,
    );
    const skillHits = [];
    sim.applyPlayerAttack(
      { id: "p-scholar", avatar: "scholar", x: origin.x, y: origin.y, z: origin.z, heading: aim.heading },
      action,
      scholarStats,
      null,
      2300,
      alwaysStand,
      { onHit: (_mob, info) => skillHits.push(info) },
    );
    assert.equal(skillHits.length, 1, `Scholar ${slot} hits Boss at 11.5m`);
  }

  // 2. SkillSceneFX + SkillController fire projectile to destination and suppress caster aura ring on active2
  const scene = new THREE.Scene();
  const skillFx = new SkillSceneFX(scene);
  const combatFx = new CombatFx(scene);
  const spawnedBursts = [];
  const origSpawnBurst = skillFx.spawnSkillBurst.bind(skillFx);
  skillFx.spawnSkillBurst = (detail) => {
    spawnedBursts.push({ x: detail.x, z: detail.z, skillId: detail.skillId });
    return origSpawnBurst(detail);
  };

  const fakeGame = {
    scene,
    bike: {
      avatarId: "scholar",
      stance: "idle",
      transportMode: "foot",
      position: new THREE.Vector3(0, 0.25, 0),
      rotation: { y: 0 },
      motion: { heading: 0, speed: 0, jumpHeight: 0, resetJump() {} },
      setTransportMode() {},
      getEquippedGear: () => ({ weapon: "gear-weapon-brush" }),
    },
    world: {
      region: { id: "quoc-hoc" },
      groundAt: () => 0.25,
      canRide: () => true,
    },
    monsters: {
      entries: new Map([[bossMob.id, { mob: bossMob }]]),
      applyPlayerAttack: () => {},
    },
    combatStats: {
      hp: 8000,
      maxHp: 8000,
      stats: scholarStats,
      isKoActive: () => false,
    },
  };
  const skillCtrl = new SkillController(fakeGame);
  skillCtrl.fx = skillFx;
  skillCtrl.syncAccountSkills([
    { skillId: "scholar-active-2", rank: 5 },
    { skillId: "scholar-skill-20", rank: 5 },
  ]);
  skillCtrl.syncAccountLoadouts(
    { scholar: getDefaultLoadoutForAvatar("scholar") },
    [{ avatarId: "scholar", level: 60, unlocked: true }],
  );
  skillCtrl.applyServerSkillAck({
    rejected: false,
    slot: "slot2",
    skillId: "scholar-active-2",
    rank: 5,
    fxType: "burst-dash",
    durationMs: 2500,
    cooldownMs: 7000,
    destX: bossMob.x,
    destZ: bossMob.z,
    destY: bossMob.y,
    heading: Math.atan2(bossMob.x, bossMob.z),
    rangedCast: true,
    selfAura: false,
    serverTime: Date.now(),
  });
  // Caster buff aura stays hidden for ranged offensive cast while projectile flies to Boss
  skillCtrl.update(0.016, 0.1);
  assert.equal(skillFx.auraGroup.visible, false, "Offensive mage spell must not draw caster aura ring");
  assert.ok(skillFx.projectilePool.some((p) => p.active), "Projectile should launch toward Boss");
  // Advance until projectile arrives at Boss
  for (let i = 0; i < 20; i++) {
    skillFx.update(0.03, fakeGame.bike.position, { elapsed: 0.1 + i * 0.03 });
  }
  assert.ok(spawnedBursts.length >= 1, "Projectile impact spawns skill burst");
  const lastBurst = spawnedBursts.at(-1);
  assert.ok(Math.hypot(lastBurst.x - bossMob.x, lastBurst.z - bossMob.z) < 0.2, "Burst explodes at Boss coordinates, not caster feet");

  // 3. CombatFx.punch sends sigil/slash/shock to target distance instead of keeping ring on caster's back
  const a2Stats = combatSkillStats("scholar", "active2", 5);
  combatFx.punch(
    { x: 0, y: 0.25, z: 0 },
    Math.atan2(bossMob.x, bossMob.z),
    a2Stats.range,
    {
      combo: 3,
      avatarId: "scholar",
      weaponId: "gear-weapon-brush",
      isSkill: true,
      skillId: "scholar-active-2",
      arc: a2Stats.arc,
      fxType: "burst-dash",
      animStyle: a2Stats.animStyle,
      rangedCast: true,
      selfAura: false,
      targetPoint: { x: bossMob.x, y: bossMob.y, z: bossMob.z },
    },
  );
  const punchItem = combatFx.items[(combatFx.index - 1 + combatFx.items.length) % combatFx.items.length];
  assert.equal(punchItem.isWhirlwind, false);
  assert.equal(punchItem.ring.visible, false);
  assert.ok(punchItem.waveSpeed >= 10, `Projectile flight distance (${punchItem.waveSpeed}) should target Boss`);
  for (let i = 0; i < 16; i++) {
    combatFx.update(0.025, fakeGame.bike.position);
  }
  assert.ok(punchItem.sigilRing.position.z >= 9, `Sigil travels to Boss (${punchItem.sigilRing.position.z})`);
  assert.ok(punchItem.slashGroup.position.z >= 9, `Slash arc travels to Boss (${punchItem.slashGroup.position.z})`);
  assert.ok(punchItem.shockRing.position.z >= 10, `Shock ring bursts at Boss (${punchItem.shockRing.position.z})`);

  // 4. Protective shield skill (skill20) still keeps selfAura caster protection ring
  const shieldStats = combatSkillStats("scholar", "skill20", 3);
  assert.equal(shieldStats.selfAura, true);
  skillCtrl.applyServerSkillAck({
    rejected: false,
    slot: "slot4",
    skillId: "scholar-skill-20",
    rank: 3,
    fxType: "cleanse",
    durationMs: 5000,
    cooldownMs: 14000,
    destX: 0,
    destZ: 0,
    rangedCast: false,
    selfAura: true,
    serverTime: Date.now(),
  });
  skillCtrl.update(0.016, 0.2);
  assert.equal(skillFx.auraGroup.visible, true, "Shield/cleanse selfAura shows caster aura");

  // 5. Server Room online skill cast broadcasts destination coordinates and hits Boss at 11.5m
  let now = 50_000;
  const sent = [];
  const published = [];
  const area = {
    region: { path: [[-40, 0], [40, 0]], radius: 60 },
    roads: [],
    riverRings: [],
  };
  const room = new Room(new Map([["quoc-hoc", area]]), { now: () => now });
  const player = {
    id: "p-online-scholar",
    name: "Thầy Đồ",
    avatar: "scholar",
    accountId: "acc-scholar",
    accountLevel: 60,
    accountExp: 0,
    accountCoins: 0,
    accountCharacters: [{ avatarId: "scholar", level: 60, exp: 0, unlocked: true, unlockedVia: "starter" }],
    accountLoadouts: { scholar: getDefaultLoadoutForAvatar("scholar") },
    accountSkills: [{ skillId: "scholar-active-2", rank: 5 }],
    region: "quoc-hoc",
    gameMode: "free-roam",
    ready: true,
    stance: "idle",
    x: 0,
    y: 0.25,
    z: 0,
    heading: 0,
    speed: 0,
    send: (m) => sent.push(m),
    rpgStats: scholarStats,
    hp: scholarStats.maxHp,
    maxHp: scholarStats.maxHp,
    rage: 100,
  };
  room.players.set(player.id, player);
  const origPublish = room.publishToRoom.bind(room);
  room.publishToRoom = (key, msg) => {
    published.push(msg);
    return origPublish(key, msg);
  };
  const serverBoss = { ...bossMob, hp: 120000, damageByPlayer: new Map() };
  const serverSim = new MonsterWorldSim([], { now });
  serverSim.monsters = [serverBoss];
  serverSim.regionId = "quoc-hoc";
  room.roomMonsters.set(room.roomKeyForPlayer(player), serverSim);

  const ok = room.useSkill(player, "slot2", { heading: 0 });
  assert.equal(ok, true);
  const ack = sent.find((m) => m.type === "skill_ack");
  const fxMsg = published.find((m) => m.type === "skill_fx");
  assert.equal(ack.rangedCast, true);
  assert.ok(Math.hypot(ack.destX - serverBoss.x, ack.destZ - serverBoss.z) < 1.5, "Server skill_ack dest points to Boss");
  assert.ok(Math.hypot(fxMsg.destX - serverBoss.x, fxMsg.destZ - serverBoss.z) < 1.5, "Server skill_fx dest points to Boss");
  assert.equal(player.skillActiveFxType, undefined, "Server skips persistent caster aura on offensive mage cast");

  now += 400;
  tickCombat(room, now);
  assert.ok(serverBoss.hp < 120000, "Server skill tick damages Boss at 11.5m range");

  // 6. Server Room online basic J attack also resolves Boss at 11.5m and damages Boss
  const bossHpAfterSkill = serverBoss.hp;
  now += 1500;
  player.combatState.action = null;
  room.combatAction(player, { type: "combat", action: "attack", seq: 101, direction: 0 });
  const basicActionMsg = published.findLast((m) => m.type === "combat_action");
  assert.equal(basicActionMsg.action.rangedCast, true);
  assert.ok(
    Math.hypot(basicActionMsg.action.targetPoint.x - serverBoss.x, basicActionMsg.action.targetPoint.z - serverBoss.z) < 1.6,
    "Server basic combat_action broadcasts Boss targetPoint",
  );
  now += 350;
  tickCombat(room, now);
  assert.ok(serverBoss.hp < bossHpAfterSkill, "Server basic J attack damages Boss at 11.5m range");
});

