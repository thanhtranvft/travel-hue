import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import {
  BOSS_KILLS_PER_TALENT_POINT,
  TALENT_BRANCHES,
  TALENT_DAILY_RESET_LIMIT,
  TALENT_MAX_RANK,
  TALENT_NODES,
  TALENT_RANK_COSTS,
  TALENT_UNLOCK_LEVEL,
  aggregateTalentModifiers,
  canResetTalents,
  canUpgradeTalent,
  computeTalentPointSummary,
  computeTalentPointsFromBossKills,
  computeTalentPointsFromLevel,
  computeTotalEarnedTalentPoints,
  getRequiredLevelForTalentRank,
  getTalentMilestonesOnGain,
  getTalentNodeSpentPoints,
  getTalentPrerequisiteStatus,
  getTalentRankCoinCost,
  getTalentRankCost,
  getTalentRankLevelSchedule,
} from "../src/core/progression/talentsCatalog.js";
import {
  calculateCombatDamage,
  computeCharacterStats,
} from "../src/core/progression/statsCatalog.js";
import {
  MemoryAccountStore,
  SqliteAccountStore,
} from "../server/progression/AccountStore.js";
import { handleAccountApiRequest } from "../server/progression/accountApi.js";
import { Room } from "../server/Room.js";
import {
  loadStoredAccount,
  resetCharacterTalents,
  saveStoredAccount,
  upgradeCharacterTalent,
} from "../src/core/network/accountClient.js";
import { renderTalentTreePanelHtml } from "../src/ui/TalentTreeView.js";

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

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
    removeItem(k) {
      map.delete(k);
    },
  };
}

test("Talent economy: Lv.10 unlock, +5 on /10 milestones, +2 per level, +1 per 20 boss kills", () => {
  assert.equal(TALENT_UNLOCK_LEVEL, 10);
  assert.equal(TALENT_MAX_RANK, 10);
  assert.equal(TALENT_DAILY_RESET_LIMIT, 5);
  assert.equal(BOSS_KILLS_PER_TALENT_POINT, 20);
  assert.equal(TALENT_BRANCHES.length, 3);
  assert.equal(TALENT_NODES.length, 30);
  for (const b of TALENT_BRANCHES) {
    assert.equal(
      TALENT_NODES.filter((n) => n.branch === b.id).length,
      10,
      `Branch ${b.id} must have 10 nodes`,
    );
  }
  assert.deepEqual(TALENT_RANK_COSTS, [1, 1, 1, 2, 2, 2, 3, 3, 5, 5]);
  for (let r = 1; r <= 3; r++) assert.equal(getTalentRankCost(r), 1);
  for (let r = 4; r <= 6; r++) assert.equal(getTalentRankCost(r), 2);
  for (let r = 7; r <= 8; r++) assert.equal(getTalentRankCost(r), 3);
  for (let r = 9; r <= 10; r++) assert.equal(getTalentRankCost(r), 5);
  assert.equal(getTalentNodeSpentPoints(10), 25);

  for (let lv = 1; lv < 10; lv++) {
    assert.equal(computeTalentPointsFromLevel(lv), 0, `Lv.${lv} has 0 talent points`);
    assert.equal(
      computeTotalEarnedTalentPoints({ level: lv, bossKills: 60 }),
      0,
      `Lv.${lv} stays locked even with 60 boss kills`,
    );
  }

  assert.equal(computeTalentPointsFromLevel(10), 5);
  assert.equal(computeTalentPointsFromLevel(11), 7);
  assert.equal(computeTalentPointsFromLevel(19), 23);
  assert.equal(computeTalentPointsFromLevel(20), 28);
  assert.equal(computeTalentPointsFromLevel(30), 51);
  assert.equal(computeTalentPointsFromLevel(40), 74);

  assert.equal(computeTalentPointsFromBossKills(0), 0);
  assert.equal(computeTalentPointsFromBossKills(19), 0);
  assert.equal(computeTalentPointsFromBossKills(20), 1);
  assert.equal(computeTalentPointsFromBossKills(39), 1);
  assert.equal(computeTalentPointsFromBossKills(40), 2);
  assert.equal(computeTalentPointsFromBossKills(60), 3);

  assert.equal(computeTotalEarnedTalentPoints({ level: 20, bossKills: 45 }), 30);

  const unlockGain = getTalentMilestonesOnGain({
    prevLevel: 9,
    newLevel: 10,
    prevBossKills: 0,
    newBossKills: 0,
  });
  assert.equal(unlockGain.justUnlockedLv10, true);
  assert.equal(unlockGain.gainedLevelPoints, 5);
  assert.equal(unlockGain.totalGainedPoints, 5);

  const bossGain = getTalentMilestonesOnGain({
    prevLevel: 12,
    newLevel: 12,
    prevBossKills: 19,
    newBossKills: 20,
  });
  assert.equal(bossGain.justUnlockedLv10, false);
  assert.equal(bossGain.gainedBossPoints, 1);
  assert.equal(bossGain.reachedBossMilestone, 20);
});

test("Talent tree prerequisites, rank-10 cap, and 5/day UTC reset cap", () => {
  // Locked below Lv.10
  const locked = canUpgradeTalent({
    talentId: "might-brawn",
    allocations: {},
    level: 9,
    bossKills: 20,
  });
  assert.equal(locked.ok, false);
  assert.equal(locked.error, "TALENT_LOCKED_LEVEL");

  // Strictly increasing level requirements across ranks 1..10 for every node (capped <= Lv.99)
  for (const node of TALENT_NODES) {
    const schedule = getTalentRankLevelSchedule(node);
    assert.equal(schedule.length, TALENT_MAX_RANK, `${node.id} should have 10 rank levels`);
    assert.equal(schedule[0], node.reqLevel);
    for (let r = 2; r <= TALENT_MAX_RANK; r++) {
      const prevLv = getRequiredLevelForTalentRank(node, r - 1);
      const curLv = getRequiredLevelForTalentRank(node, r);
      assert.ok(
        curLv > prevLv,
        `${node.id} rank ${r} (Lv.${curLv}) must require higher level than rank ${r - 1} (Lv.${prevLv})`,
      );
      assert.ok(curLv <= 99, `${node.id} rank ${r} must not exceed Lv.99`);
    }
  }

  // At Lv.10, rank 1 of tier 1 succeeds, while rank 2 (requires Lv.11) is LEVEL_LOCKED
  const rank2TooEarly = canUpgradeTalent({
    talentId: "might-brawn",
    allocations: { "might-brawn": 1 },
    level: 10,
    bossKills: 0,
  });
  assert.equal(rank2TooEarly.ok, false);
  assert.equal(rank2TooEarly.error, "LEVEL_LOCKED");
  assert.equal(rank2TooEarly.requiredLevel, 11);

  // Tier 2 (might-edge) blocked until tier 1 (might-brawn) has rank >= 3 & branch points >= 3
  const tier2Blocked = canUpgradeTalent({
    talentId: "might-edge",
    allocations: { "might-brawn": 2 },
    level: 14,
    bossKills: 0,
  });
  assert.equal(tier2Blocked.ok, false);
  assert.equal(tier2Blocked.error, "PREREQ_NOT_MET");

  const prereqInfo = getTalentPrerequisiteStatus({
    talentId: "might-edge",
    allocations: { "might-brawn": 3 },
    level: 13,
  });
  assert.equal(prereqInfo.unlocked, true);

  // Tier 2 passes once tier 1 rank === 3, Lv.13+, and sufficient coins
  const noCoinsTier2 = canUpgradeTalent({
    talentId: "might-edge",
    allocations: { "might-brawn": 3 },
    level: 13,
    bossKills: 0,
    coins: 0,
  });
  assert.equal(noCoinsTier2.ok, false);
  assert.equal(noCoinsTier2.error, "INSUFFICIENT_COINS");
  assert.equal(noCoinsTier2.costCoins, getTalentRankCoinCost("might-edge", 1));

  const tier2Ok = canUpgradeTalent({
    talentId: "might-edge",
    allocations: { "might-brawn": 3 },
    level: 13,
    bossKills: 0,
    coins: 500,
  });
  assert.equal(tier2Ok.ok, true);
  assert.equal(tier2Ok.nextRank, 1);
  assert.equal(tier2Ok.costPoints, 1);
  assert.equal(tier2Ok.costCoins, getTalentRankCoinCost("might-edge", 1));

  // Rank 4 of a node costs 2 talent points + scaled coins
  const rank4Cost = canUpgradeTalent({
    talentId: "might-brawn",
    allocations: { "might-brawn": 3 },
    level: 14,
    bossKills: 0,
    coins: 500,
  });
  assert.equal(rank4Cost.ok, true);
  assert.equal(rank4Cost.nextRank, 4);
  assert.equal(rank4Cost.costPoints, 2);
  assert.ok(rank4Cost.costCoins > getTalentRankCoinCost("might-brawn", 1));
  assert.ok(getTalentRankCoinCost("might-edge", 1) > getTalentRankCoinCost("might-brawn", 1));

  // Max rank 10 enforcement
  const maxed = canUpgradeTalent({
    talentId: "might-brawn",
    allocations: { "might-brawn": 10 },
    level: 50,
    bossKills: 0,
  });
  assert.equal(maxed.ok, false);
  assert.equal(maxed.error, "MAX_RANK");

  // At Lv.14 (13 points total), spending all 13 points across eligible nodes triggers NO_TALENT_POINTS
  // 3 + 3 + 3 + 3 + 1 = 13 points (ranks 1..3 each cost 1 point)
  const noPts = canUpgradeTalent({
    talentId: "vit-blood",
    allocations: {
      "might-brawn": 3,
      "def-iron": 3,
      "vit-blood": 3,
      "might-edge": 3,
      "def-plate": 1,
    },
    level: 14,
    bossKills: 0,
    coins: 1000,
  });
  assert.equal(noPts.ok, false);
  assert.equal(noPts.error, "NO_TALENT_POINTS");

  // Daily reset limit = 5 per UTC day
  const day1 = Date.UTC(2026, 11, 7, 10, 0, 0);
  const day2 = Date.UTC(2026, 11, 8, 0, 5, 0);
  let resetState = { day: "2026-12-07", count: 4 };
  const reset5 = canResetTalents({
    allocations: { "might-brawn": 3 },
    level: 10,
    resetState,
    now: day1,
  });
  assert.equal(reset5.ok, true);
  assert.equal(reset5.resetsUsedToday, 5);
  assert.equal(reset5.resetsRemainingToday, 0);

  const reset6 = canResetTalents({
    allocations: { "might-brawn": 3 },
    level: 10,
    resetState: reset5.nextResetState,
    now: day1,
  });
  assert.equal(reset6.ok, false);
  assert.equal(reset6.error, "RESET_LIMIT_REACHED");

  // Next UTC day restores 5 resets
  const nextDayReset = canResetTalents({
    allocations: { "might-brawn": 3 },
    level: 10,
    resetState: reset5.nextResetState,
    now: day2,
  });
  assert.equal(nextDayReset.ok, true);
  assert.equal(nextDayReset.resetsUsedToday, 1);
  assert.equal(nextDayReset.resetsRemainingToday, 4);
});

test("Talent modifiers scale stats and combat damage safely at Lv.10+ while leaving Lv.<10 untouched", () => {
  const sampleTalents = {
    "might-brawn": 10,
    "might-precision": 5,
    "might-skill": 5,
    "might-slayer": 5,
    "def-iron": 5,
    "def-guard": 5,
    "vit-blood": 5,
    "vit-ward": 5,
    "vit-bossward": 5,
  };

  // Below Lv.10 ignores talents
  const lv9Base = computeCharacterStats({ avatarId: "boy", level: 9 });
  const lv9WithTalents = computeCharacterStats({
    avatarId: "boy",
    level: 9,
    talents: sampleTalents,
  });
  assert.equal(lv9WithTalents.maxHp, lv9Base.maxHp);
  assert.equal(lv9WithTalents.atk, lv9Base.atk);
  assert.equal(lv9WithTalents.def, lv9Base.def);

  // At Lv.40, talents amplify stats and combat damage
  const base40 = computeCharacterStats({ avatarId: "boy", level: 40 });
  const talented40 = computeCharacterStats({
    avatarId: "boy",
    level: 40,
    talents: sampleTalents,
  });
  assert.ok(talented40.maxHp > base40.maxHp);
  assert.ok(talented40.atk > base40.atk);
  assert.ok(talented40.def > base40.def);
  assert.ok(talented40.critRate > base40.critRate);
  assert.ok(talented40.critDmg > base40.critDmg);
  assert.ok(talented40.skillPowerPct > base40.skillPowerPct);

  // Fixed flat talent nodes add exact flatAtk, flatDef, and flatHp
  const flatOnly = computeCharacterStats({
    avatarId: "boy",
    level: 20,
    talents: { "might-edge": 2, "def-plate": 2, "vit-core": 2 },
  });
  const bare20 = computeCharacterStats({ avatarId: "boy", level: 20 });
  assert.equal(flatOnly.atk - bare20.atk, 12);
  assert.equal(flatOnly.def - bare20.def, 10);
  assert.equal(flatOnly.maxHp - bare20.maxHp, 130);

  const bossHitBase = calculateCombatDamage({
    attackerStats: base40,
    defenderStats: { def: 120 },
    isSkill: true,
    isBossTarget: true,
    allowCrit: false,
  });
  const bossHitTalented = calculateCombatDamage({
    attackerStats: talented40,
    defenderStats: { def: 120 },
    isSkill: true,
    isBossTarget: true,
    allowCrit: false,
  });
  assert.ok(bossHitTalented.damage > bossHitBase.damage);

  const incomingFromBossBase = calculateCombatDamage({
    attackerStats: { atk: 200 },
    defenderStats: base40,
    isSkill: true,
    isBossAttacker: true,
    allowCrit: false,
  });
  const incomingFromBossTalented = calculateCombatDamage({
    attackerStats: { atk: 200 },
    defenderStats: talented40,
    isSkill: true,
    isBossAttacker: true,
    allowCrit: false,
  });
  assert.ok(incomingFromBossTalented.damage < incomingFromBossBase.damage);

  // Safe modifier caps
  const capped = aggregateTalentModifiers(
    Object.fromEntries(TALENT_NODES.map((n) => [n.id, 10])),
  );
  assert.ok(capped.armorPiercePct <= 45);
  assert.ok(capped.damageReductionBonusPct <= 35);
  assert.ok(capped.skillResistPct <= 40);
  assert.ok(capped.bossResistPct <= 40);
});

test("AccountStore (Memory & SQLite) + API enforce talent upgrades, persistence, and 5/day reset limit", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    for (const storeKind of ["memory", "sqlite"]) {
      const store =
        storeKind === "sqlite"
          ? new SqliteAccountStore(createDurableSqlAdapter(db), {
              pepper: `talent-pepper-${storeKind}`,
            })
          : new MemoryAccountStore({ pepper: `talent-pepper-${storeKind}` });

      const created = await store.createGuestAccount({
        name: `Hiệp Sĩ ${storeKind}`,
        selectedAvatar: "boy",
      });
      const token = created.sessionToken;
      const accountId = created.account.id;
      assert.equal(created.account.bossKills, 0);
      assert.deepEqual(created.account.talentsByAvatar, {});

      // Lv.1 cannot upgrade talents
      const earlyRes = await store.upgradeTalent({
        sessionToken: token,
        avatarId: "boy",
        talentId: "might-brawn",
      });
      assert.equal(earlyRes.error, "TALENT_LOCKED_LEVEL");

      // Advance to Lv.15 + 20 bossKills -> (5 + 5*2) + 1 = 16 talent points, 0 coins -> INSUFFICIENT_COINS
      await store.saveProgressionBatch([
        {
          id: accountId,
          level: 15,
          exp: 0,
          coins: 0,
          bossKills: 20,
          characters: [
            { avatarId: "boy", level: 15, exp: 0, unlocked: true, unlockedVia: "starter", coins: 0 },
          ],
        },
      ]);
      const noCoinsStore = await store.upgradeTalent({
        sessionToken: token,
        avatarId: "boy",
        talentId: "might-brawn",
      });
      assert.equal(noCoinsStore.error, "INSUFFICIENT_COINS");

      // Fund 2000 Xu and upgrade 3 ranks + Tier 2 rank 1
      await store.saveProgressionBatch([
        {
          id: accountId,
          level: 15,
          exp: 0,
          coins: 2000,
          bossKills: 20,
          characters: [
            { avatarId: "boy", level: 15, exp: 0, unlocked: true, unlockedVia: "starter", coins: 2000 },
          ],
        },
      ]);

      let expectedCoins = 2000;
      for (let i = 0; i < 3; i++) {
        const up = await store.upgradeTalent({
          sessionToken: token,
          avatarId: "boy",
          talentId: "might-brawn",
        });
        assert.equal(up.error, undefined);
        assert.equal(up.nextRank, i + 1);
        expectedCoins -= getTalentRankCoinCost("might-brawn", i + 1);
        assert.equal(up.account.coins, expectedCoins);
      }

      const upTier2 = await store.upgradeTalent({
        sessionToken: token,
        avatarId: "boy",
        talentId: "might-edge",
      });
      assert.equal(upTier2.error, undefined);
      assert.equal(upTier2.nextRank, 1);
      expectedCoins -= getTalentRankCoinCost("might-edge", 1);
      assert.equal(upTier2.account.coins, expectedCoins);
      assert.equal(upTier2.talentSummary.spentPoints, 4);
      assert.equal(upTier2.talentSummary.availablePoints, 12);

      // Re-fetch via session token & restore code verifies cold persistence
      const fetched = await store.getBySessionToken({ sessionToken: token });
      assert.equal(fetched.account.bossKills, 20);
      assert.equal(fetched.account.coins, expectedCoins);
      assert.equal(fetched.account.talentsByAvatar.boy["might-brawn"], 3);
      assert.equal(fetched.account.talentsByAvatar.boy["might-edge"], 1);

      // 5 resets succeed (points refunded, coins not refunded); 6th reset is rejected
      for (let r = 1; r <= TALENT_DAILY_RESET_LIMIT; r++) {
        if (r > 1) {
          const reAdd = await store.upgradeTalent({
            sessionToken: token,
            avatarId: "boy",
            talentId: "def-iron",
          });
          assert.equal(reAdd.error, undefined);
        }
        const resetOut = await store.resetTalents({
          sessionToken: token,
          avatarId: "boy",
        });
        assert.equal(resetOut.error, undefined);
        assert.equal(resetOut.talentResetState.count, r);
        assert.deepEqual(resetOut.allocations, {});
      }

      const reAdd6 = await store.upgradeTalent({
        sessionToken: token,
        avatarId: "boy",
        talentId: "vit-blood",
      });
      assert.equal(reAdd6.error, undefined);

      const reset6 = await store.resetTalents({
        sessionToken: token,
        avatarId: "boy",
      });
      assert.equal(reset6.error, "RESET_LIMIT_REACHED");
      assert.equal(reset6.status, 400);
    }

    // API route checks on SQLite store + live Room hook
    const apiStore = new SqliteAccountStore(createDurableSqlAdapter(db), {
      pepper: "talent-api-pepper",
    });
    const guest = await apiStore.createGuestAccount({
      name: "API Tester",
      selectedAvatar: "boy",
    });
    await apiStore.saveProgressionBatch([
      {
        id: guest.account.id,
        level: 20,
        exp: 0,
        coins: 1000,
        bossKills: 40,
        characters: [
          { avatarId: "boy", level: 20, exp: 0, unlocked: true, unlockedVia: "starter" },
        ],
      },
    ]);

    const roomEvents = [];
    const apiRes = await handleAccountApiRequest({
      method: "POST",
      pathname: "/api/account/talents/upgrade",
      headers: { authorization: `Bearer ${guest.sessionToken}` },
      readJsonBody: async () => ({ avatarId: "boy", talentId: "might-brawn" }),
      store: apiStore,
      sessionHooks: {
        applyTalentUpdateToRoom: async (accountId, payload) => {
          roomEvents.push({ accountId, payload });
        },
      },
    });
    assert.equal(apiRes.status, 200);
    const apiBody = JSON.parse(apiRes.body);
    assert.equal(apiBody.ok, true);
    assert.equal(apiBody.nextRank, 1);
    assert.equal(apiBody.bossKills, 40);
    assert.equal(apiBody.costCoins, getTalentRankCoinCost("might-brawn", 1));
    assert.equal(apiBody.coins, 1000 - apiBody.costCoins);
    assert.equal(roomEvents.length, 1);
    assert.equal(roomEvents[0].accountId, guest.account.id);
    assert.equal(roomEvents[0].payload.coins, 1000 - apiBody.costCoins);

    const combatBlockedReset = await handleAccountApiRequest({
      method: "POST",
      pathname: "/api/account/talents/reset",
      headers: { authorization: `Bearer ${guest.sessionToken}` },
      readJsonBody: async () => ({ avatarId: "boy" }),
      store: apiStore,
      sessionHooks: {
        isPlayerInCombatOrBusy: () => ({
          error: "IN_COMBAT",
          message: "Đang giao tranh!",
        }),
      },
    });
    assert.equal(combatBlockedReset.status, 409);
    assert.equal(JSON.parse(combatBlockedReset.body).error, "IN_COMBAT");
  } finally {
    db.close();
  }
});

test("Room live boss kill & talent update sync + accountClient local fallback + TalentTreeView render", async () => {
  const storage = createMemoryStorage();
  saveStoredAccount(
    {
      sessionToken: null,
      account: {
        name: "LocalHero",
        level: 10,
        exp: 0,
        coins: 100,
        selectedAvatar: "boy",
        bossKills: 20,
      },
      characters: [
        { avatarId: "boy", level: 10, exp: 0, coins: 100, unlocked: true, unlockedVia: "starter" },
      ],
      bossKills: 20,
    },
    storage,
  );

  const localUp = await upgradeCharacterTalent({
    avatarId: "boy",
    talentId: "vit-blood",
    characterLevel: 10,
    avatarUnlocked: true,
    fetchImpl: null,
    storage,
  });
  const vitR1Coin = getTalentRankCoinCost("vit-blood", 1);
  assert.equal(localUp.ok, true);
  assert.equal(localUp.nextRank, 1);
  assert.equal(localUp.costCoins, vitR1Coin);
  assert.equal(localUp.coins, 100 - vitR1Coin);
  assert.equal(localUp.talentSummary.availablePoints, 5);

  const localReset = await resetCharacterTalents({
    avatarId: "boy",
    characterLevel: 10,
    fetchImpl: null,
    storage,
  });
  assert.equal(localReset.ok, true);
  assert.equal(localReset.refundedPoints, 1);
  assert.equal(loadStoredAccount(storage).talentsByAvatar.boy, undefined);
  assert.equal(loadStoredAccount(storage).account.coins, 100 - vitR1Coin);

  // Room sync test
  const area = {
    region: { path: [[-30, 0], [30, 0]], radius: 40 },
    roads: [],
    riverRings: [],
  };
  const room = new Room(new Map([["quoc-hoc", area]]), {
    now: () => 50_000,
    combatTrainingEnabled: true,
  });
  const sent = [];
  const p = {
    id: "p-talent",
    name: "Huế Hero",
    avatar: "boy",
    accountId: "acc-t1",
    accountLevel: 20,
    accountExp: 0,
    accountCoins: 0,
    accountBossKills: 40,
    accountTalentsByAvatar: {},
    accountCharacters: [
      { avatarId: "boy", level: 20, exp: 0, unlocked: true, unlockedVia: "starter" },
    ],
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
    send: (m) => sent.push(m),
  };
  room.syncPlayerCombatStats(p, { resetHp: true });
  const baseHp = p.maxHp;
  room.players.set(p.id, p);

  const applied = room.applyTalentUpdate("acc-t1", {
    avatarId: "boy",
    talentsByAvatar: { boy: { "vit-blood": 10 } },
    bossKills: 40,
    coins: 777,
    characters: [{ avatarId: "boy", level: 20, exp: 0, coins: 777, unlocked: true, unlockedVia: "starter" }],
  });
  assert.equal(applied, true);
  assert.equal(p.accountCoins, 777);
  assert.ok(p.maxHp > baseHp);
  assert.ok(sent.some((m) => m.type === "stats_sync"));

  // TalentTreeView HTML renders all 30 nodes, reset button, coin costs, and unlock banner properly
  const htmlLocked = renderTalentTreePanelHtml({
    avatarLabel: "Nam sinh",
    playerLevel: 5,
    coins: 50,
    bossKills: 0,
  });
  assert.match(htmlLocked, /Mở khóa từ Lv\.10/i);

  const edgeR1Coins = getTalentRankCoinCost("might-edge", 1);
  const htmlOpen = renderTalentTreePanelHtml({
    avatarLabel: "Nam sinh",
    playerLevel: 20,
    coins: 500,
    bossKills: 40,
    allocations: { "might-brawn": 3 },
    selectedTalentId: "might-edge",
  });
  assert.match(htmlOpen, /ttree-workspace/);
  assert.match(htmlOpen, /ttree-rank-roadmap/);
  assert.match(htmlOpen, new RegExp(`B1 · Lv\\.13 \\(1đ · ${edgeR1Coins} Xu\\)`));
  assert.match(htmlOpen, /Reset Điểm \(5\/5 hôm nay\)/);
  assert.match(htmlOpen, new RegExp(`Nâng bậc \\(0 → 1\\) · 1đ · ${edgeR1Coins} Xu`));
  assert.match(htmlOpen, /500 Xu/);
  assert.match(htmlOpen, /40/);

  const htmlPoor = renderTalentTreePanelHtml({
    avatarLabel: "Nam sinh",
    playerLevel: 20,
    coins: 5,
    bossKills: 40,
    allocations: { "might-brawn": 3 },
    selectedTalentId: "might-edge",
  });
  assert.match(htmlPoor, new RegExp(`Thiếu ${edgeR1Coins - 5} Xu`));
});
