import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { Room } from "../server/Room.js";
import { SqliteAccountStore } from "../server/progression/AccountStore.js";
import { handleAccountApiRequest } from "../server/progression/accountApi.js";
import { AVATAR_IDS } from "../src/core/network/protocol.js";
import {
  BATTLE_SLOT_KEYS,
  BATTLE_SLOT_LABELS,
  canUpgradeSkill,
  getDefaultLoadoutForAvatar,
  getRequiredLevelForRank,
  getSkillDefinition,
  getSkillLevelMilestonesForLevel,
  getSkillsForAvatar,
  getSkillUnlockLevel,
  SKILL_MAX_RANK,
  validateSkillLoadoutUpdate,
} from "../src/core/progression/skillsCatalog.js";
import { computeCharacterStats } from "../src/core/progression/statsCatalog.js";
import { PARTY_ITEMS } from "../src/modules/game-modes/tag-chase/constants.js";
import { SkillController } from "../src/core/world/SkillController.js";
import { getScopedSkillPanelData } from "../src/ui/SkillPanelUI.js";

function createDurableSqlAdapter(db) {
  return {
    exec(query, ...params) {
      const trimmed = query.trim();
      if (
        params.length === 0 &&
        trimmed.includes(";") &&
        !/^(SELECT|WITH|PRAGMA)\b/i.test(trimmed)
      ) {
        db.exec(trimmed);
        return {
          toArray: () => [],
          one: () => null,
          [Symbol.iterator]: () => [][Symbol.iterator](),
        };
      }
      const stmt = db.prepare(trimmed);
      if (/^(SELECT|WITH|PRAGMA)\b/i.test(trimmed)) {
        const rows = stmt.all(...params);
        return {
          toArray: () => rows,
          one: () => rows[0] || null,
          [Symbol.iterator]: () => rows[Symbol.iterator](),
        };
      }
      stmt.run(...params);
      return {
        toArray: () => [],
        one: () => null,
        [Symbol.iterator]: () => [][Symbol.iterator](),
      };
    },
  };
}

function createRoomFixture(avatar = "boy", level = 10) {
  let now = 20_000;
  const messages = [];
  const area = {
    region: { path: [[-30, 0], [30, 0]], radius: 40 },
    roads: [],
    riverRings: [],
  };
  const room = new Room(new Map([["quoc-hoc", area]]), {
    now: () => now,
    combatTrainingEnabled: true,
  });
  const stats = computeCharacterStats({ avatarId: avatar, level });
  const p = {
    id: "p1",
    name: "Tester",
    avatar,
    accountId: "acc-1",
    accountLevel: level,
    accountExp: 0,
    accountCoins: 0,
    accountCharacters: [
      { avatarId: avatar, level, exp: 0, unlocked: true, unlockedVia: "starter" },
    ],
    accountLoadouts: { [avatar]: getDefaultLoadoutForAvatar(avatar) },
    accountSkills: [],
    region: "quoc-hoc",
    gameMode: "free-roam",
    ready: true,
    stance: "idle",
    x: 0,
    y: 0.25,
    z: 0,
    heading: 0,
    speed: 0,
    send: (m) => messages.push(m),
    rpgStats: stats,
    hp: stats.maxHp,
    maxHp: stats.maxHp,
    rage: 100,
  };
  p.combatDummy = { x: 0, y: 0.25, z: 2.8, hp: 1000, maxHp: 1000, region: p.region };
  room.players.set(p.id, p);
  return { room, p, messages, setNow: (t) => (now = t) };
}

test("Stage 9 rank and unlock level boundaries enforce exact thresholds 1..99", () => {
  for (const avatarId of AVATAR_IDS) {
    const defs = getSkillsForAvatar(avatarId);
    assert.equal(defs.length, 12, `${avatarId} must have 12 skills`);
    const p = defs.find((d) => d.slot === "passive");
    const a1 = defs.find((d) => d.slot === "active1");
    const s10 = defs.find((d) => d.slot === "skill10");
    const s15 = defs.find((d) => d.slot === "skill15");
    const s20 = defs.find((d) => d.slot === "skill20");
    const s30 = defs.find((d) => d.slot === "skill30");
    const s35 = defs.find((d) => d.slot === "skill35");
    const s40 = defs.find((d) => d.slot === "skill40");
    const s50 = defs.find((d) => d.slot === "skill50");
    const r2 = defs.find((d) => d.slot === "rage2");

    assert.equal(getSkillUnlockLevel(p), 1);
    assert.equal(getSkillUnlockLevel(a1), 1);
    assert.equal(getSkillUnlockLevel(s10), 10);
    assert.equal(getSkillUnlockLevel(s15), 15);
    assert.equal(getSkillUnlockLevel(s20), 20);
    assert.equal(getSkillUnlockLevel(s30), 30);
    assert.equal(getSkillUnlockLevel(s35), 35);
    assert.equal(getSkillUnlockLevel(s40), 40);
    assert.equal(getSkillUnlockLevel(s50), 50);
    assert.equal(getSkillUnlockLevel(r2), 60);

    assert.equal(SKILL_MAX_RANK, 10);
    // Check Rank 2..10 boundaries for active1 and rage2
    for (let rank = 2; rank <= SKILL_MAX_RANK; rank++) {
      const reqA1 = getRequiredLevelForRank(a1, rank);
      assert.equal(
        canUpgradeSkill({
          def: a1,
          currentRank: rank - 1,
          characterLevel: reqA1 - 1,
          coins: 99999,
        }).error,
        "LEVEL_LOCKED",
      );
      assert.equal(
        canUpgradeSkill({
          def: a1,
          currentRank: rank - 1,
          characterLevel: reqA1,
          coins: 99999,
        }).ok,
        true,
      );

      const reqR2 = getRequiredLevelForRank(r2, rank);
      assert.equal(
        canUpgradeSkill({
          def: r2,
          currentRank: rank - 1,
          characterLevel: reqR2 - 1,
          coins: 99999,
        }).error,
        "LEVEL_LOCKED",
      );
      assert.equal(
        canUpgradeSkill({
          def: r2,
          currentRank: rank - 1,
          characterLevel: reqR2,
          coins: 99999,
        }).ok,
        true,
      );
    }

    const reqS10R2 = getRequiredLevelForRank(s10, 2);
    assert.equal(
      canUpgradeSkill({ def: s10, currentRank: 1, characterLevel: 9, coins: 99999 }).error,
      "SKILL_LOCKED",
    );
    assert.equal(
      canUpgradeSkill({ def: s10, currentRank: 1, characterLevel: reqS10R2 - 1, coins: 99999 }).error,
      "LEVEL_LOCKED",
    );
    assert.equal(
      canUpgradeSkill({ def: s10, currentRank: 1, characterLevel: reqS10R2, coins: 99999 }).ok,
      true,
    );
    assert.equal(getRequiredLevelForRank(r2, 10), 99);
  }
});

test("Stage 9 per-character level isolation keeps boy Lv.45 separate from unlocked cat Lv.1", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    const store = new SqliteAccountStore(createDurableSqlAdapter(db), {
      pepper: "stage9-pepper",
    });
    const created = await store.createGuestAccount({
      name: "Anh Hùng",
      selectedAvatar: "boy",
    });
    const accountId = created.account.id;
    const token = created.sessionToken;

    await store.saveProgressionBatch([
      {
        id: accountId,
        level: 45,
        exp: 0,
        coins: 2000,
        selectedAvatar: "boy",
        characters: [
          { avatarId: "boy", level: 45, exp: 0, unlocked: true, unlockedVia: "starter" },
          { avatarId: "cat", level: 1, exp: 0, unlocked: true, unlockedVia: "coins" },
        ],
      },
    ]);

    // Scoped UI helper uses each avatar's own level
    const me = await store.getBySessionToken({ sessionToken: token });
    const scopedBoy = getScopedSkillPanelData({
      avatarId: "boy",
      account: me.account,
      skills: me.skills,
      characters: me.characters,
      loadouts: me.loadouts,
    });
    const scopedCat = getScopedSkillPanelData({
      avatarId: "cat",
      account: me.account,
      skills: me.skills,
      characters: me.characters,
      loadouts: me.loadouts,
    });
    assert.equal(scopedBoy.playerLevel, 45);
    assert.equal(scopedCat.playerLevel, 1);

    // Boy (Lv.45) can upgrade boy-active1 all the way to Rank 6 (requires Lv.45)
    for (let target = 2; target <= 6; target++) {
      const upg = await store.upgradeSkill({ sessionToken: token, skillId: "boy-active1" });
      assert.equal(upg.skill.skillLevel, target);
    }

    // Cat (Lv.1) cannot upgrade cat-active1 to Rank 2 (requires cat Lv.10) or equip cat-skill-10
    const catUpgFail = await store.upgradeSkill({
      sessionToken: token,
      skillId: "cat-active1",
    });
    assert.equal(catUpgFail.error, "LEVEL_LOCKED");
    assert.equal(catUpgFail.requiredLevel, 10);

    const catLoadoutFail = await store.updateSkillLoadout({
      sessionToken: token,
      avatarId: "cat",
      loadout: {
        slot1: "cat-active1",
        slot2: "cat-skill-10",
        slot3: "cat-rage",
        slot4: null,
      },
    });
    assert.equal(catLoadoutFail.error, "SKILL_LOCKED");
    assert.equal(catLoadoutFail.requiredLevel, 10);

    // Coins only deducted for boy's 5 core upgrades (80 + 180 + 320 + 520 + 800 = 1900)
    const after = await store.getBySessionToken({ sessionToken: token });
    assert.equal(after.account.coins, 2000 - 1900);
  } finally {
    db.close();
  }
});

test("Stage 9 upgrade rejections (low level, low coins, max rank, unknown skill) mutate neither coins nor ranks", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    const store = new SqliteAccountStore(createDurableSqlAdapter(db), {
      pepper: "stage9-pepper",
    });
    const created = await store.createGuestAccount({
      name: "Kiểm Định",
      selectedAvatar: "boy",
    });
    const token = created.sessionToken;
    const accountId = created.account.id;

    // Case 1: High coins (500), low level (Lv.5) -> LEVEL_LOCKED, coins preserved
    await store.saveProgressionBatch([{ id: accountId, level: 5, exp: 0, coins: 500 }]);
    const lowLvRes = await store.upgradeSkill({
      sessionToken: token,
      skillId: "boy-active1",
    });
    assert.equal(lowLvRes.error, "LEVEL_LOCKED");
    let snap = await store.getBySessionToken({ sessionToken: token });
    assert.equal(snap.account.coins, 500);
    assert.equal(snap.skills.length, 0);

    // Case 2: High level (Lv.99), low coins (15 Xu) -> INSUFFICIENT_COINS, coins preserved
    await store.saveProgressionBatch([{ id: accountId, level: 99, exp: 0, coins: 15 }]);
    const lowCoinRes = await store.upgradeSkill({
      sessionToken: token,
      skillId: "boy-active1",
    });
    assert.equal(lowCoinRes.error, "INSUFFICIENT_COINS");
    snap = await store.getBySessionToken({ sessionToken: token });
    assert.equal(snap.account.coins, 15);

    // Case 3: Unknown skill rejected
    const badSkill = await store.upgradeSkill({
      sessionToken: token,
      skillId: "non-existent-skill",
    });
    assert.equal(badSkill.error, "INVALID_SKILL");

    // Case 4: Max rank 10 rejected cleanly without charging coins (core 1->10 costs 10850 Xu)
    await store.saveProgressionBatch([{ id: accountId, level: 99, exp: 0, coins: 12000 }]);
    for (let i = 0; i < SKILL_MAX_RANK - 1; i++) {
      const okRes = await store.upgradeSkill({
        sessionToken: token,
        skillId: "boy-active1",
      });
      assert.equal(okRes.skill.skillLevel, i + 2);
    }
    const coinsAtMax = (await store.getBySessionToken({ sessionToken: token })).account.coins;
    assert.equal(coinsAtMax, 12000 - 10850);
    const overMax = await store.upgradeSkill({
      sessionToken: token,
      skillId: "boy-active1",
    });
    assert.equal(overMax.error, "MAX_RANK");
    assert.equal(
      (await store.getBySessionToken({ sessionToken: token })).account.coins,
      coinsAtMax,
    );
  } finally {
    db.close();
  }
});

test("Stage 9 4-slot Q/E/R/F loadout validation, Tag-Chase C remap, combat lock, and skillId cooldowns", async () => {
  // Tag-Chase item 3 remapped from F to C so slot4 uses F without collision
  assert.equal(PARTY_ITEMS["salt-coffee"].key, "C");

  // Validate loadout rejection rules
  assert.equal(
    validateSkillLoadoutUpdate({
      avatarId: "boy",
      characterLevel: 60,
      loadout: { slot1: "boy-passive", slot2: null, slot3: null, slot4: null },
    }).error,
    "PASSIVE_NOT_EQUIPPABLE",
  );
  assert.equal(
    validateSkillLoadoutUpdate({
      avatarId: "boy",
      characterLevel: 60,
      loadout: { slot1: "girl-active1", slot2: null, slot3: null, slot4: null },
    }).error,
    "WRONG_AVATAR",
  );
  assert.equal(
    validateSkillLoadoutUpdate({
      avatarId: "boy",
      characterLevel: 15,
      loadout: { slot1: "boy-active1", slot2: "boy-skill-20", slot3: null, slot4: null },
    }).error,
    "SKILL_LOCKED",
  );
  assert.equal(
    validateSkillLoadoutUpdate({
      avatarId: "boy",
      characterLevel: 60,
      loadout: { slot1: "boy-active1", slot2: "boy-active1", slot3: null, slot4: null },
    }).error,
    "DUPLICATE_SKILL",
  );
  assert.equal(
    validateSkillLoadoutUpdate({
      avatarId: "boy",
      characterLevel: 60,
      loadout: { slot1: "boy-rage", slot2: "boy-rage-60", slot3: null, slot4: null },
    }).error,
    "MULTIPLE_RAGE_NOT_ALLOWED",
  );

  // Valid loadout puts boy-skill-10 on F (slot4) and boy-rage-60 on R (slot3)
  const valid = validateSkillLoadoutUpdate({
    avatarId: "boy",
    characterLevel: 60,
    loadout: {
      slot1: "boy-active1",
      slot2: "boy-skill-20",
      slot3: "boy-rage-60",
      slot4: "boy-skill-10",
    },
  });
  assert.equal(valid.ok, true);

  // Client SkillController triggers slot4 (F) and preserves cooldown by skillId when swapping slots
  const mockGame = {
    online: false,
    bike: { avatarId: "boy", stance: "idle", position: { x: 0, y: 0.25, z: 0 }, motion: { heading: 0, speed: 0, jumpHeight: 0 } },
    world: { groundAt: () => 0.25, canRide: () => true },
    combatStats: { level: 60, hp: 500, maxHp: 500 },
    combat: { available: () => true, state: { action: null }, beginSkill: () => true },
    session: { account: { selectedAvatar: "boy", level: 60, characters: [{ avatarId: "boy", level: 60, unlocked: true }] } },
    stun: 0,
  };
  const sc = new SkillController(mockGame);
  sc.rage = 100;
  sc.syncAccountLoadouts({ boy: valid.loadout }, mockGame.session.account.characters);

  assert.equal(sc.useSkill("slot4"), true);
  assert.ok(sc.getCooldownRemainingMs("boy-skill-10") > 1000);
  // Swap slot4 -> slot2; boy-skill-10 remains on cooldown under slot2 while slot4 is now free
  mockGame.combat.state.action = null;
  sc.syncAccountLoadouts(
    {
      boy: {
        slot1: "boy-active1",
        slot2: "boy-skill-10",
        slot3: "boy-rage-60",
        slot4: "boy-active2",
      },
    },
    mockGame.session.account.characters,
  );
  assert.equal(sc.useSkill("slot2"), false);
  assert.equal(sc.useSkill("slot4"), true);

  // accountApi allows skill loadout swap even while in combat
  const db = new DatabaseSync(":memory:");
  try {
    const store = new SqliteAccountStore(createDurableSqlAdapter(db), {
      pepper: "stage9-pepper",
    });
    const created = await store.createGuestAccount({ name: "Chiến Binh", selectedAvatar: "boy" });
    const res = await handleAccountApiRequest({
      method: "POST",
      pathname: "/api/account/skills/loadout",
      headers: { authorization: `Bearer ${created.sessionToken}` },
      readJsonBody: async () => ({
        avatarId: "boy",
        loadout: { slot1: "boy-active1", slot2: null, slot3: "boy-rage", slot4: null },
      }),
      store,
      sessionHooks: {
        isPlayerInCombatOrBusy: () => ({
          error: "IN_COMBAT",
          message: "Đang trong giao tranh.",
        }),
      },
    });
    assert.equal(res.status, 200);
    assert.equal(JSON.parse(res.body).ok, true);
  } finally {
    db.close();
  }
});

test("Stage 9 parallel upgrade requests are serialized safely without double-spend or rank skip", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    const store = new SqliteAccountStore(createDurableSqlAdapter(db), {
      pepper: "stage9-pepper",
    });
    const created = await store.createGuestAccount({ name: "Song Song", selectedAvatar: "boy" });
    const token = created.sessionToken;
    await store.saveProgressionBatch([
      { id: created.account.id, level: 45, exp: 0, coins: 400 },
    ]);

    const requests = Array.from({ length: 5 }, () =>
      handleAccountApiRequest({
        method: "POST",
        pathname: "/api/account/skills/upgrade",
        headers: { authorization: `Bearer ${token}` },
        readJsonBody: async () => ({ skillId: "boy-active1" }),
        store,
      }),
    );
    const responses = await Promise.all(requests);
    const parsed = responses.map((r) => ({ status: r.status, data: JSON.parse(r.body) }));
    const successes = parsed.filter((x) => x.status === 200 && x.data.ok);

    // 400 Xu pays for Rank 1->2 (80 Xu) and Rank 2->3 (180 Xu) = 260 Xu, remaining 140 Xu < Rank 3->4 (320 Xu)
    assert.equal(successes.length, 2);
    const final = await store.getBySessionToken({ sessionToken: token });
    assert.equal(final.account.coins, 140);
    const skill = final.skills.find((s) => s.skillId === "boy-active1");
    assert.equal(skill.skillLevel, 3);
  } finally {
    db.close();
  }
});

test("Stage 9 SQLite persistence survives cold restart and migrates pre-Stage-9 account_skills safely", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    const storeA = new SqliteAccountStore(createDurableSqlAdapter(db), {
      pepper: "stage9-pepper",
    });
    const created = await storeA.createGuestAccount({
      name: "Áo Dài Cố Đô",
      selectedAvatar: "ao-dai-woman",
    });
    const id = created.account.id;
    const token = created.sessionToken;

    // Simulate pre-Stage-9 DB state: Lv.5 character with aodai-active1 at Rank 3
    db.prepare(
      "INSERT OR REPLACE INTO account_skills (account_id, skill_id, skill_level, updated_at) VALUES (?, ?, ?, ?)",
    ).run(id, "aodai-active1", 3, Date.now());
    await storeA.saveProgressionBatch([{ id, level: 25, exp: 0, coins: 500 }]);
    const customLoadout = {
      slot1: "aodai-active1",
      slot2: "aodai-skill-20",
      slot3: "aodai-rage",
      slot4: "aodai-skill-10",
    };
    const upd = await storeA.updateSkillLoadout({
      sessionToken: token,
      avatarId: "ao-dai-woman",
      loadout: customLoadout,
    });
    assert.ok(upd.account && upd.loadout);
    assert.equal(upd.error, undefined);

    // Upgrade fails for Rank 4 because Lv.25 < Lv.26, leaving migrated Rank 3 intact
    const rank4Blocked = await storeA.upgradeSkill({
      sessionToken: token,
      skillId: "aodai-active1",
    });
    assert.equal(rank4Blocked.error, "LEVEL_LOCKED");
    assert.equal(rank4Blocked.requiredLevel, 26);

    // Cold restart with a brand new SqliteAccountStore
    const storeB = new SqliteAccountStore(createDurableSqlAdapter(db), {
      pepper: "stage9-pepper",
    });
    const restored = await storeB.getBySessionToken({ sessionToken: token });
    assert.equal(restored.skills.find((s) => s.skillId === "aodai-active1")?.skillLevel, 3);
    assert.deepEqual(restored.loadouts["ao-dai-woman"], {
      ...customLoadout,
      slot5: null,
    });
  } finally {
    db.close();
  }
});

test("Stage 9 online Room enforces unlock gates, executes slot4 dash/cleanse/shield/heal, and emits level milestones", () => {
  const { room, p, messages, setNow } = createRoomFixture("ao-dai-woman", 20);
  p.stunnedUntil = 25_000;
  p.hp = Math.max(10, p.maxHp - 80);
  p.accountLoadouts["ao-dai-woman"] = {
    slot1: "aodai-active1",
    slot2: "aodai-skill-20",
    slot3: "aodai-rage",
    slot4: "aodai-skill-10",
  };

  // slot4 (aodai-skill-10, Lv.10 unlocked at Lv.20) executes dash cleanly while idle
  p.stunnedUntil = 0;
  assert.equal(room.useSkill(p, "slot4"), true);
  assert.ok(p.z > 0, "dash should advance player forward");
  assert.ok(p.skillCooldownsBySkill["aodai-skill-10"] > 20_000);

  // Wait for action end, stun player, cast slot2 (aodai-skill-20 has cleanseAll + shield + heal)
  const end = p.combatState.action.endsAt + 1;
  setNow(end);
  p.combatState.tick(end);
  p.stunnedUntil = end + 4000;
  const hpBefore = p.hp;
  assert.equal(room.useSkill(p, "slot2"), true);
  assert.equal(p.stunnedUntil, 0, "cleanseAll should clear stun");
  assert.ok(p.skillShieldHits >= 1, "skillShieldHits should be applied");
  assert.ok(p.hp > hpBefore, "healPct should restore HP");

  // Level-up milestone notification lists newlyUnlockedSkills & newlyEligibleRanks (without auto-equip or auto-upgrade)
  p.accountLevel = 9;
  p.accountExp = 0;
  const { newlyUnlockedSkills, newlyEligibleRanks } = getSkillLevelMilestonesForLevel(
    "ao-dai-woman",
    9,
    10,
  );
  assert.equal(newlyUnlockedSkills.length, 1);
  assert.equal(newlyUnlockedSkills[0].skillId, "aodai-skill-10");
  assert.ok(newlyEligibleRanks.some((r) => r.rank === 2));

  messages.length = 0;
  p.accountLevel = 9;
  p.accountExp = 0;
  p.accountCharacters[0].level = 9;
  p.accountCharacters[0].exp = 0;
  room.grantProgression(p, { exp: 800, reason: "test" });
  const progMsg = messages.find((m) => m.type === "progression");
  assert.ok(progMsg);
  assert.equal(progMsg.previousLevel, 9);
  assert.equal(progMsg.newLevel, 10);
  assert.ok(progMsg.newlyUnlockedSkills.some((s) => s.skillId === "aodai-skill-10"));
  assert.ok(progMsg.newlyEligibleSkillRanks.some((r) => r.rank === 2));
});

test("5-slot combat skills (Q/E/R/F/V): validation, HUD/auto-combat, online Room execution, SQLite persistence, and UI wiring", async () => {
  assert.deepEqual(BATTLE_SLOT_KEYS, ["slot1", "slot2", "slot3", "slot4", "slot5"]);
  assert.equal(BATTLE_SLOT_LABELS.slot5, "V");

  const fiveSkillLoadout = {
    slot1: "boy-active1",
    slot2: "boy-active2",
    slot3: "boy-rage",
    slot4: "boy-skill-10",
    slot5: "boy-skill-20",
  };
  const validFive = validateSkillLoadoutUpdate({
    avatarId: "boy",
    characterLevel: 30,
    loadout: fiveSkillLoadout,
  });
  assert.equal(validFive.ok, true);
  assert.deepEqual(validFive.loadout, fiveSkillLoadout);

  // Duplicate or extra rage in slot5 is still rejected
  assert.equal(
    validateSkillLoadoutUpdate({
      avatarId: "boy",
      characterLevel: 60,
      loadout: { ...fiveSkillLoadout, slot5: "boy-active1" },
    }).error,
    "DUPLICATE_SKILL",
  );
  assert.equal(
    validateSkillLoadoutUpdate({
      avatarId: "boy",
      characterLevel: 60,
      loadout: { ...fiveSkillLoadout, slot5: "boy-rage-60" },
    }).error,
    "MULTIPLE_RAGE_NOT_ALLOWED",
  );

  // Client SkillController exposes slot5 in HUD summary, auto-combat list, and useSkill("slot5")
  const mockGame = {
    online: false,
    bike: { avatarId: "boy", stance: "idle", position: { x: 0, y: 0.25, z: 0 }, motion: { heading: 0, speed: 0, jumpHeight: 0 } },
    world: { groundAt: () => 0.25, canRide: () => true },
    combatStats: { level: 30, hp: 500, maxHp: 500 },
    combat: { available: () => true, state: { action: null }, beginSkill: () => true },
    session: { account: { selectedAvatar: "boy", level: 30, characters: [{ avatarId: "boy", level: 30, unlocked: true }] } },
    stun: 0,
  };
  const sc = new SkillController(mockGame);
  sc.syncAccountLoadouts({ boy: fiveSkillLoadout }, mockGame.session.account.characters);

  const hud = sc.getHudSummary();
  assert.equal(hud.slots.slot5.id, "boy-skill-20");
  assert.equal(hud.slots.slot5.keyLabel, "V");
  assert.equal(hud.slots.slot5.ready, true);
  assert.ok(sc.getAutoCombatSkills().some((entry) => entry.slotKey === "slot5"));
  assert.equal(sc.useSkill("slot5"), true);
  assert.ok(sc.getCooldownRemainingMs("boy-skill-20") > 1000);

  // Online Room executes slot5 and publishes cooldowns cleanly
  const { room, p } = createRoomFixture("boy", 30);
  p.accountLoadouts.boy = { ...fiveSkillLoadout };
  assert.equal(room.useSkill(p, "slot5"), true);
  assert.ok((p.skillCooldownsBySkill["boy-skill-20"] || 0) > room.now());
  const snap = room.buildClientCooldownSnapshot(p, room.now());
  assert.ok(snap.slot5Ms > 0);

  // SQLite stores and restores all 5 equipped slots across cold restarts
  const db = new DatabaseSync(":memory:");
  try {
    const storeA = new SqliteAccountStore(createDurableSqlAdapter(db), { pepper: "slot5-pepper" });
    const created = await storeA.createGuestAccount({ name: "Năm Kỹ Năng", selectedAvatar: "boy" });
    await storeA.saveProgressionBatch([{ id: created.account.id, level: 30, exp: 0, coins: 0 }]);
    const upd = await storeA.updateSkillLoadout({
      sessionToken: created.sessionToken,
      avatarId: "boy",
      loadout: fiveSkillLoadout,
    });
    assert.equal(upd.error, undefined);
    assert.deepEqual(upd.loadout, fiveSkillLoadout);

    const storeB = new SqliteAccountStore(createDurableSqlAdapter(db), { pepper: "slot5-pepper" });
    const restored = await storeB.getBySessionToken({ sessionToken: created.sessionToken });
    assert.deepEqual(restored.loadouts.boy, fiveSkillLoadout);
  } finally {
    db.close();
  }

  // UI, hotkeys, and CSS expose slot5 [V]
  const mainJs = readFileSync("src/main.js", "utf8");
  const presenterJs = readFileSync("src/app/GamePresenter.js", "utf8");
  const viewJs = readFileSync("src/app/GameView.js", "utf8");
  const treeJs = readFileSync("src/ui/SkillTreeView.js", "utf8");
  const skillCss = readFileSync("src/ui/skill-panel.css", "utf8");
  assert.match(mainJs, /data-skill-slot="slot5"/);
  assert.match(mainJs, /Q·E·R·F·V/);
  assert.match(presenterJs, /useSkill\("slot5"\)/);
  assert.match(viewJs, /"slot5"/);
  assert.match(treeJs, /Q·E·R·F·V/);
  assert.match(skillCss, /\.skill-slot\[data-skill-slot="slot5"\]/);
  assert.match(skillCss, /grid-template-columns:\s*repeat\(5,\s*minmax\(0,\s*1fr\)\)/);
});
