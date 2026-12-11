import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import * as THREE from "three";
import { createWorkerAreasMap } from "../worker/areasData.js";
import {
  PROGRESSION_CONFIG,
} from "../src/core/progression/progressionCatalog.js";
import {
  SKILL_UPGRADE_COSTS,
  getSkillUpgradeCost,
  getSkillUpgradeTier,
} from "../src/core/progression/skillsCatalog.js";
import {
  DEFAULT_QUICK_SLOTS,
  GEAR_SLOTS,
  ITEM_DEFINITIONS,
  PVP_HEAL_EFFICIENCY,
  PVP_HEAL_MAX_USES,
  aggregateEquipmentModifiers,
  getItemDefinition,
  inventoryListToMap,
  migrateLegacyCharmInventory,
} from "../src/core/progression/itemsCatalog.js";
import {
  NPC_MERCHANTS,
  canNpcSellItem,
  getNpcMerchant,
  getNpcStockItems,
} from "../src/core/progression/npcShopCatalog.js";
import { computeCharacterStats } from "../src/core/progression/statsCatalog.js";
import { MONSTER_SPECIES, rollMonsterLoot } from "../src/core/combat/monstersCatalog.js";
import {
  MemoryAccountStore,
  SqliteAccountStore,
} from "../server/progression/AccountStore.js";
import { handleAccountApiRequest } from "../server/progression/accountApi.js";
import { Room } from "../server/Room.js";
import { ensureRoomMonsters } from "../server/combat.js";
import { roomKeyFor } from "../src/modules/game-modes/registry.js";
import { CombatStatsController } from "../src/core/world/CombatStatsController.js";
import { CharmController } from "../src/core/world/CharmController.js";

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

function createFakeWs(sent = []) {
  return {
    readyState: 1,
    OPEN: 1,
    send(raw) {
      sent.push(JSON.parse(raw));
    },
    close() {},
  };
}

test("Stage 11 economy balance: orb coins, tiered skill costs, NPC stocks, monster loot tables, and gear stat integration", () => {
  // 1. Orb coin rewards tightened for meaningful RPG progression
  const orbTiers = PROGRESSION_CONFIG.orbTiers;
  const orbById = Object.fromEntries(orbTiers.map((t) => [t.id, t]));
  assert.equal(orbById.lotus.coins, 2);
  assert.equal(orbById.lantern.coins, 4);
  assert.equal(orbById.seal.coins, 10);
  assert.ok(orbTiers.every((t) => t.coins > 0 && t.exp > 0));

  // 2. Skill upgrade costs scale progressively by rank (1..9 -> 10) and tier (core < mid < high < signature)
  assert.deepEqual(SKILL_UPGRADE_COSTS.core, {
    1: 80,
    2: 180,
    3: 320,
    4: 520,
    5: 800,
    6: 1200,
    7: 1750,
    8: 2500,
    9: 3500,
  });
  assert.equal(getSkillUpgradeTier("boy-active1"), "core");
  assert.equal(getSkillUpgradeTier("boy-skill-10"), "mid");
  assert.equal(getSkillUpgradeTier("boy-skill-40"), "high");
  assert.equal(getSkillUpgradeTier("boy-rage"), "signature");
  assert.equal(getSkillUpgradeTier("boy-passive"), "signature");

  let prevCore = 0;
  let prevMid = 0;
  let prevHigh = 0;
  let prevSig = 0;
  for (const rank of [1, 2, 3, 4, 5, 6, 7, 8, 9]) {
    const core = getSkillUpgradeCost("boy-active1", rank);
    const mid = getSkillUpgradeCost("boy-skill-10", rank);
    const high = getSkillUpgradeCost("boy-skill-40", rank);
    const sig = getSkillUpgradeCost("boy-rage", rank);
    assert.ok(core < mid && mid < high && high < sig, `Expected core < mid < high < sig at rank ${rank}`);
    assert.ok(core > prevCore && mid > prevMid && high > prevHigh && sig > prevSig, `Rank ${rank} costs must strictly increase`);
    prevCore = core;
    prevMid = mid;
    prevHigh = high;
    prevSig = sig;
  }
  assert.equal(getSkillUpgradeCost("boy-active1", 10), null);

  // 3. NPC Merchants cover all 4 Hue regions with valid stock items & reduced equipment sell ratios
  assert.equal(NPC_MERCHANTS.length, 4);
  for (const npc of NPC_MERCHANTS) {
    const stock = getNpcStockItems(npc.id);
    assert.ok(stock.length >= 10, `${npc.id} should stock >= 10 items`);
    for (const def of stock) {
      assert.ok(def.buyPrice > 0, `${def.id} must have positive buyPrice`);
      assert.ok(def.sellPrice > 0 && def.sellPrice < def.buyPrice, `${def.id} sellPrice < buyPrice`);
      if (def.category === "equipment") {
        assert.ok(def.sellPrice <= Math.max(2, Math.round(def.buyPrice * 0.25)), `${def.id} equipment sell price stays reduced (${def.sellPrice}/${def.buyPrice})`);
      }
      assert.equal(canNpcSellItem(npc, def.id), true);
    }
  }
  assert.equal(getNpcMerchant("npc-invalid"), null);

  // 4. Monster loot tables reference valid items & roll deterministic drops when rng = 0
  for (const spec of Object.values(MONSTER_SPECIES)) {
    assert.ok(Array.isArray(spec.lootTable) && spec.lootTable.length >= 3);
    for (const entry of spec.lootTable) {
      const def = getItemDefinition(entry.itemId);
      assert.ok(def, `Unknown loot item ${entry.itemId} on ${spec.kind}`);
      assert.ok(entry.chance > 0 && entry.chance <= 1);
    }
    const guaranteed = rollMonsterLoot(spec, () => 0);
    assert.ok(guaranteed.length > 0, `${spec.kind} should drop loot when rng() === 0`);
    const never = rollMonsterLoot(spec, () => 0.999999);
    if (!spec.isBoss) {
      assert.equal(never.length, 0);
    } else {
      // Bosses may include guaranteed (chance === 1) trophy drops
      assert.ok(
        never.every((d) => spec.lootTable.find((r) => r.itemId === d.itemId)?.chance === 1),
      );
    }
  }

  // 5. Equipped gear integrates cleanly into computeCharacterStats across levels 1, 10, 30, 60, 99
  const sampleGear = {
    head: "gear-head-elephant",
    armor: "gear-armor-guardian",
    weapon: "gear-weapon-claw",
    boots: "gear-boots-shadow",
    accessory: "gear-acc-tusk",
  };
  const agg = aggregateEquipmentModifiers(sampleGear);
  assert.ok(agg.flat.hp > 500 && agg.flat.atk > 40 && agg.pct.hpPct > 0);

  for (const level of [1, 10, 30, 60, 99]) {
    const bare = computeCharacterStats({ avatarId: "boy", level });
    const geared = computeCharacterStats({ avatarId: "boy", level, equippedGear: sampleGear });
    assert.ok(geared.maxHp > bare.maxHp, `Lv.${level} maxHp should increase with gear`);
    assert.ok(geared.atk > bare.atk, `Lv.${level} atk should increase with gear`);
    assert.ok(geared.def > bare.def, `Lv.${level} def should increase with gear`);
    assert.ok(geared.agi > bare.agi, `Lv.${level} agi should increase with gear`);
    assert.ok(geared.critRate >= bare.critRate && geared.critRate <= 85);
    assert.ok(geared.critDmg >= bare.critDmg && geared.critDmg <= 400);
    assert.ok(geared.gearBonus.flat.hp > 0 && geared.gearBonus.flat.atk > 0);
  }
  assert.ok(ITEM_DEFINITIONS.some((i) => i.category === "loot_material"));
  assert.equal(GEAR_SLOTS.length, 5);
});

test("Stage 11 AccountStore (Memory & SQLite): shop buy/sell, equipped item protection, gear checks, quick slots, concurrency & cold restart", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    for (const storeKind of ["memory", "sqlite"]) {
      const store =
        storeKind === "sqlite"
          ? new SqliteAccountStore(createDurableSqlAdapter(db), { pepper: "stage11-pepper" })
          : new MemoryAccountStore({ pepper: "stage11-pepper" });

      const created = await store.createGuestAccount({
        name: `Tướng Huế ${storeKind}`,
        selectedAvatar: "boy",
      });
      const token = created.sessionToken;
      const id = created.account.id;

      // Legacy speed charms migrate cleanly into account inventory via migrateLegacyCharmInventory
      const migratedLegacy = migrateLegacyCharmInventory(
        { 10: 3, 20: 1, 30: 0, 100: 0 },
        created.inventory,
      );
      const invStartMap = inventoryListToMap(migratedLegacy);
      assert.equal(invStartMap["speed-10"], 3);
      assert.equal(invStartMap["speed-20"], 1);

      // Give Xu & Lv.10 to test equipment & shop flows
      await store.saveProgressionBatch([{ id, level: 10, exp: 0, coins: 600 }]);

      // Buy 2x heal-lotus-s (16 Xu each = 32 Xu) + 1x gear-head-straw (55 Xu) + 1x gear-head-bronze (330 Xu, Lv.10)
      const b1 = await store.buyItem({
        sessionToken: token,
        npcId: "npc-quoc-hoc",
        itemId: "heal-lotus-s",
        qty: 2,
      });
      assert.equal(b1.error, undefined);
      assert.equal(b1.account.coins, 600 - 32);

      // npc-quoc-hoc does not sell gear-acc-tusk (legendary drop-only) -> NOT_SOLD_BY_NPC
      const badNpcSell = await store.buyItem({
        sessionToken: token,
        npcId: "npc-quoc-hoc",
        itemId: "gear-acc-tusk",
        qty: 1,
      });
      assert.equal(badNpcSell.error, "NOT_SOLD_BY_NPC");

      // Buy gear-head-straw & equip it on boy
      const bHat = await store.buyItem({
        sessionToken: token,
        npcId: "npc-quoc-hoc",
        itemId: "gear-head-straw",
        qty: 1,
      });
      assert.equal(bHat.account.coins, 600 - 32 - 55);

      const eqOk = await store.equipGear({
        sessionToken: token,
        avatarId: "boy",
        slot: "head",
        itemId: "gear-head-straw",
      });
      assert.equal(eqOk.error, undefined);
      assert.equal(eqOk.equippedGear.head, "gear-head-straw");

      // Selling equipped copy (qty 1 owned, 1 equipped) must be blocked by ITEM_EQUIPPED
      const sellEquippedFail = await store.sellItem({
        sessionToken: token,
        npcId: "npc-quoc-hoc",
        itemId: "gear-head-straw",
        qty: 1,
      });
      assert.equal(sellEquippedFail.error, "ITEM_EQUIPPED");

      // Wrong slot / Not owned / Level locked / Avatar locked checks
      const wrongSlot = await store.equipGear({
        sessionToken: token,
        avatarId: "boy",
        slot: "weapon",
        itemId: "gear-head-straw",
      });
      assert.equal(wrongSlot.error, "WRONG_SLOT");

      const notOwned = await store.equipGear({
        sessionToken: token,
        avatarId: "boy",
        slot: "weapon",
        itemId: "gear-weapon-bamboo",
      });
      assert.equal(notOwned.error, "NOT_OWNED");

      const lockedAvatar = await store.equipGear({
        sessionToken: token,
        avatarId: "scholar",
        slot: "head",
        itemId: "gear-head-straw",
      });
      assert.equal(lockedAvatar.error, "AVATAR_LOCKED");

      // Grant high-level gear directly via loot and verify AVATAR_MISMATCH (gear-acc-tusk -> cow only) & LEVEL_LOCKED (boy Lv.10 vs Lv.17 armor)
      const invBeforeLoot = (await store.getBySessionToken({ sessionToken: token })).inventory;
      await store.saveProgressionBatch([
        {
          id,
          level: 10,
          exp: 0,
          coins: 513,
          inventory: [
            ...invBeforeLoot,
            { itemId: "gear-acc-tusk", qty: 1 },
            { itemId: "gear-armor-imperial-dragon", qty: 1 },
            { itemId: "loot-cat-claw", qty: 3 },
            { itemId: "loot-ancient-tusk", qty: 1 },
          ],
        },
      ]);
      const avatarMismatch = await store.equipGear({
        sessionToken: token,
        avatarId: "boy",
        slot: "accessory",
        itemId: "gear-acc-tusk",
      });
      assert.equal(avatarMismatch.error, "AVATAR_MISMATCH");

      const lvLock = await store.equipGear({
        sessionToken: token,
        avatarId: "boy",
        slot: "armor",
        itemId: "gear-armor-imperial-dragon",
      });
      assert.equal(lvLock.error, "LEVEL_LOCKED");
      assert.equal(lvLock.requiredLevel, 17);

      // Quick-sell-loot sells only loot_material (3*8 + 135 = 159 Xu), preserving charms & gear!
      const quickSold = await store.sellItem({
        sessionToken: token,
        npcId: "npc-quoc-hoc",
        mode: "quick-sell-loot",
      });
      assert.equal(quickSold.error, undefined);
      assert.equal(quickSold.gainedCoins, 3 * 8 + 135);
      const afterQuickSellMap = inventoryListToMap(quickSold.inventory);
      assert.equal(afterQuickSellMap["loot-cat-claw"] || 0, 0);
      assert.equal(afterQuickSellMap["loot-ancient-tusk"] || 0, 0);
      assert.equal(afterQuickSellMap["heal-lotus-s"], 2);
      assert.equal(afterQuickSellMap["gear-head-straw"], 1);
      assert.equal(afterQuickSellMap["gear-acc-tusk"] || 0, 0);
      assert.equal(afterQuickSellMap["gear-armor-imperial-dragon"], 1);

      // Unequip hat -> now selling gear-head-straw succeeds at reduced equipment sell price (+6 Xu)
      const uneq = await store.equipGear({
        sessionToken: token,
        avatarId: "boy",
        slot: "head",
        itemId: null,
      });
      assert.equal(uneq.equippedGear.head, null);
      const strawSellPrice = getItemDefinition("gear-head-straw").sellPrice;
      assert.equal(strawSellPrice, 6);
      const sellHatOk = await store.sellItem({
        sessionToken: token,
        npcId: "npc-quoc-hoc",
        itemId: "gear-head-straw",
        qty: 1,
      });
      assert.equal(sellHatOk.gainedCoins, strawSellPrice);

      // Re-equip gear-head-straw? No longer owned -> NOT_OWNED
      const eqAfterSell = await store.equipGear({
        sessionToken: token,
        avatarId: "boy",
        slot: "head",
        itemId: "gear-head-straw",
      });
      assert.equal(eqAfterSell.error, "NOT_OWNED");

      // Quick slots validation (reject equipment/duplicates, allow valid 4-slot config)
      const badQs = await store.updateQuickSlots({
        sessionToken: token,
        avatarId: "boy",
        slots: ["heal-lotus-s", "heal-lotus-s", "speed-10", "speed-20"],
      });
      assert.equal(badQs.error, "DUPLICATE_QUICK_SLOT");

      const nonConsumableQs = await store.updateQuickSlots({
        sessionToken: token,
        avatarId: "boy",
        slots: ["gear-acc-tusk", "speed-10", "speed-20", "speed-30"],
      });
      assert.equal(nonConsumableQs.error, "NOT_CONSUMABLE");

      const okQs = await store.updateQuickSlots({
        sessionToken: token,
        avatarId: "boy",
        slots: ["heal-lotus-s", "speed-10", "speed-100", null],
      });
      assert.deepEqual(okQs.quickSlots, ["heal-lotus-s", "speed-10", "speed-100", null]);

      // Buy weapon + equip so cold-restart verification covers equipped gear too
      await store.buyItem({
        sessionToken: token,
        npcId: "npc-quoc-hoc",
        itemId: "gear-weapon-bamboo",
        qty: 1,
      });
      await store.equipGear({
        sessionToken: token,
        avatarId: "boy",
        slot: "weapon",
        itemId: "gear-weapon-bamboo",
      });

      // Concurrency: 5 parallel buys of heal-lotus-s (16 Xu each) when account has only 40 Xu -> max 2 succeed
      const currentSnap = await store.getBySessionToken({ sessionToken: token });
      await store.saveProgressionBatch([
        {
          id,
          level: 10,
          exp: 0,
          coins: 40,
          inventory: currentSnap.inventory,
        },
      ]);
      const parallelBuys = await Promise.all(
        Array.from({ length: 5 }, () =>
          store.buyItem({
            sessionToken: token,
            npcId: "npc-quoc-hoc",
            itemId: "heal-lotus-s",
            qty: 1,
          }),
        ),
      );
      const okBuys = parallelBuys.filter((r) => !r.error);
      assert.equal(okBuys.length, 2);
      const afterParallel = await store.getBySessionToken({ sessionToken: token });
      assert.equal(afterParallel.account.coins, 8);
      assert.equal(inventoryListToMap(afterParallel.inventory)["heal-lotus-s"], 4);

      // SQLite cold restart persistence check
      if (storeKind === "sqlite") {
        const storeReloaded = new SqliteAccountStore(createDurableSqlAdapter(db), {
          pepper: "stage11-pepper",
        });
        const me = await storeReloaded.getBySessionToken({ sessionToken: token });
        assert.equal(me.account.coins, 8);
        assert.equal(inventoryListToMap(me.inventory)["heal-lotus-s"], 4);
        assert.equal(me.equippedGearByAvatar.boy.weapon, "gear-weapon-bamboo");
        assert.deepEqual(me.quickSlotsByAvatar.boy, ["heal-lotus-s", "speed-10", "speed-100", null]);
      }
    }
  } finally {
    db.close();
  }
});

test("Stage 11 accountApi routes validate Bearer auth, shop buy/sell, in-combat equip, and quick-slots", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    const store = new SqliteAccountStore(createDurableSqlAdapter(db), {
      pepper: "stage11-api",
    });
    const created = await store.createGuestAccount({
      name: "Khách API",
      selectedAvatar: "boy",
    });
    const token = created.sessionToken;
    await store.saveProgressionBatch([{ id: created.account.id, level: 8, exp: 0, coins: 300 }]);

    let inCombat = false;
    const roomSyncCalls = [];
    const sessionHooks = {
      isPlayerInCombatOrBusy: () =>
        inCombat
          ? { error: "IN_COMBAT", message: "Đang giao tranh, không thể thay trang bị!" }
          : null,
      applyInventoryShopToRoom: async (_id, data) => roomSyncCalls.push(["shop", data.reason]),
      applyEquipmentToRoom: async (_id, data) => roomSyncCalls.push(["equip", data.itemId]),
      applyQuickSlotsToRoom: async (_id, data) => roomSyncCalls.push(["qs", data.quickSlots]),
    };

    // Buy weapon via API
    const buyRes = await handleAccountApiRequest({
      method: "POST",
      pathname: "/api/account/shop/buy",
      headers: { authorization: `Bearer ${token}` },
      readJsonBody: async () => ({
        npcId: "npc-quoc-hoc",
        itemId: "gear-weapon-bamboo",
        qty: 1,
      }),
      store,
      sessionHooks,
    });
    assert.equal(buyRes.status, 200);
    const buyBody = JSON.parse(buyRes.body);
    assert.equal(buyBody.coins, 300 - 70);

    // Equip succeeds even during active combat
    inCombat = true;
    const eqInCombat = await handleAccountApiRequest({
      method: "POST",
      pathname: "/api/account/equipment/equip",
      headers: { authorization: `Bearer ${token}` },
      readJsonBody: async () => ({
        avatarId: "boy",
        slot: "weapon",
        itemId: "gear-weapon-bamboo",
      }),
      store,
      sessionHooks,
    });
    assert.equal(eqInCombat.status, 200);
    assert.equal(JSON.parse(eqInCombat.body).equippedGear.weapon, "gear-weapon-bamboo");

    // Unequip & re-equip out of combat
    inCombat = false;
    const uneqRes = await handleAccountApiRequest({
      method: "POST",
      pathname: "/api/account/equipment/equip",
      headers: { authorization: `Bearer ${token}` },
      readJsonBody: async () => ({
        avatarId: "boy",
        slot: "weapon",
        itemId: null,
      }),
      store,
      sessionHooks,
    });
    assert.equal(uneqRes.status, 200);
    const eqRes = await handleAccountApiRequest({
      method: "POST",
      pathname: "/api/account/equipment/equip",
      headers: { authorization: `Bearer ${token}` },
      readJsonBody: async () => ({
        avatarId: "boy",
        slot: "weapon",
        itemId: "gear-weapon-bamboo",
      }),
      store,
      sessionHooks,
    });
    assert.equal(eqRes.status, 200);
    assert.equal(JSON.parse(eqRes.body).equippedGear.weapon, "gear-weapon-bamboo");

    // Quick slots endpoint
    const qsRes = await handleAccountApiRequest({
      method: "POST",
      pathname: "/api/account/quick-slots",
      headers: { authorization: `Bearer ${token}` },
      readJsonBody: async () => ({
        avatarId: "boy",
        slots: ["heal-lotus-s", "heal-lotus-m", "speed-10", "speed-20"],
      }),
      store,
      sessionHooks,
    });
    assert.equal(qsRes.status, 200);
    assert.deepEqual(JSON.parse(qsRes.body).quickSlots, [
      "heal-lotus-s",
      "heal-lotus-m",
      "speed-10",
      "speed-20",
    ]);

    // Sell weapon while equipped -> 400 ITEM_EQUIPPED
    const sellBlocked = await handleAccountApiRequest({
      method: "POST",
      pathname: "/api/account/shop/sell",
      headers: { authorization: `Bearer ${token}` },
      readJsonBody: async () => ({
        npcId: "npc-quoc-hoc",
        itemId: "gear-weapon-bamboo",
        qty: 1,
      }),
      store,
      sessionHooks,
    });
    assert.equal(sellBlocked.status, 400);
    assert.equal(JSON.parse(sellBlocked.body).error, "ITEM_EQUIPPED");
    assert.equal(roomSyncCalls.length, 5);
  } finally {
    db.close();
  }
});

test("Stage 11 Room & Combat: useQuickItem PvE/PvP rules, cooldowns, and Personal Loot monster drops", () => {
  let now = 50_000;
  const areas = createWorkerAreasMap();
  const room = new Room(areas, {
    now: () => now,
  });

  const sentA = [];
  const sentB = [];
  const pA = {
    id: "pA",
    name: "Người Chơi A",
    avatar: "boy",
    region: "quoc-hoc",
    gameMode: "tour",
    x: 350,
    y: 0.25,
    z: -310,
    heading: 0,
    speed: 0,
    lean: 0,
    seq: 1,
    ws: createFakeWs(sentA),
    send(msg) {
      sentA.push(msg);
    },
    accountLevel: 10,
    accountCoins: 100,
    accountCharacters: [{ avatarId: "boy", level: 10, exp: 0, unlocked: true }],
    accountSkills: [],
    accountInventory: [
      { itemId: "heal-lotus-s", qty: 5 },
      { itemId: "speed-10", qty: 2 },
    ],
    accountEquippedGearByAvatar: {},
    accountQuickSlotsByAvatar: { boy: [...DEFAULT_QUICK_SLOTS] },
    inventory: { 10: 2, 20: 0, 30: 0, 100: 0 },
  };
  const pB = {
    ...pA,
    id: "pB",
    name: "Người Chơi B",
    ws: createFakeWs(sentB),
    send(msg) {
      sentB.push(msg);
    },
    accountInventory: [{ itemId: "heal-lotus-s", qty: 3 }],
    inventory: { 10: 0, 20: 0, 30: 0, 100: 0 },
  };
  room.players.set("pA", pA);
  room.players.set("pB", pB);
  room.syncPlayerCombatStats(pA, { resetHp: true });
  room.syncPlayerCombatStats(pB, { resetHp: true });

  // 1. Full HP rejects healing charm
  room.useQuickItem(pA, { slotIndex: 0 });
  const fullAck = sentA.findLast((m) => m.type === "quick_item_ack");
  assert.equal(fullAck.rejected, true);
  assert.equal(fullAck.reason, "FULL_HP");

  // 2. PvE heal succeeds and deducts 1 item + applies cooldown
  pA.hp = Math.max(10, pA.maxHp - 300);
  const okPvE = room.useQuickItem(pA, { slotIndex: 0 });
  assert.equal(okPvE, true);
  const healAck = sentA.findLast((m) => m.type === "quick_item_ack");
  assert.equal(healAck.rejected, false);
  assert.equal(healAck.qtyAfter, 4);
  assert.ok(healAck.healAmount > 0);
  assert.equal(inventoryListToMap(pA.accountInventory)["heal-lotus-s"], 4);

  // Immediate reuse hits COOLDOWN
  pA.hp = Math.max(10, pA.maxHp - 200);
  assert.equal(room.useQuickItem(pA, { slotIndex: 0 }), false);
  assert.equal(sentA.findLast((m) => m.type === "quick_item_ack").reason, "COOLDOWN");

  // 3. PvP limits healing charms to 2 uses at 65% efficiency
  const duelKey = roomKeyFor("quoc-hoc", "tour");
  pA.pvpDuelId = "duel-1";
  pA.pvpHealUses = 0;

  now += 15_000;
  pA.hp = Math.max(10, Math.round(pA.maxHp * 0.2));
  assert.equal(room.useQuickItem(pA, { slotIndex: 0 }), true);
  const pvpHeal1 = sentA.findLast((m) => m.type === "quick_item_ack");
  assert.equal(pvpHeal1.inPvp, true);
  assert.equal(pvpHeal1.pvpHealUses, 1);
  assert.equal(pvpHeal1.pvpHealMaxUses, PVP_HEAL_MAX_USES);
  const expectedPvpHeal = Math.round(
    Math.max(150, Math.round((pA.maxHp * 22) / 100)) * PVP_HEAL_EFFICIENCY,
  );
  assert.equal(pvpHeal1.rawHeal, expectedPvpHeal);

  now += 15_000;
  pA.hp = Math.max(10, Math.round(pA.maxHp * 0.2));
  assert.equal(room.useQuickItem(pA, { slotIndex: 0 }), true);
  assert.equal(pA.pvpHealUses, 2);

  // 3rd heal in same PvP duel must be blocked by PVP_HEAL_LIMIT
  now += 15_000;
  pA.hp = Math.max(10, Math.round(pA.maxHp * 0.2));
  assert.equal(room.useQuickItem(pA, { slotIndex: 0 }), false);
  const limitAck = sentA.findLast((m) => m.type === "quick_item_ack");
  assert.equal(limitAck.reason, "PVP_HEAL_LIMIT");

  // 4. Personal Loot grantMonsterLoot awards each participant independently
  const mobs = ensureRoomMonsters(room, duelKey, "quoc-hoc");
  const sampleMob = mobs[0];
  const preQtyA = inventoryListToMap(pA.accountInventory)["loot-cat-claw"] || 0;
  const dropsA = room.grantMonsterLoot(pA, sampleMob, [{ itemId: "loot-cat-claw", qty: 2 }]);
  assert.equal(dropsA.length, 1);
  assert.equal(inventoryListToMap(pA.accountInventory)["loot-cat-claw"], preQtyA + 2);
  assert.equal(inventoryListToMap(pB.accountInventory)["loot-cat-claw"] || 0, 0);
  const dropMsgA = sentA.findLast((m) => m.type === "loot_drop");
  assert.ok(dropMsgA && dropMsgA.drops[0].itemId === "loot-cat-claw");
});

test("Stage 11 CharmController solo mode executes quick slots 1-4, heals HP, enforces cooldowns, and syncs inventory", () => {
  const localSyncs = [];
  const fakeGame = {
    online: null,
    scene: new THREE.Scene(),
    sessionActive: true,
    bike: { avatarId: "boy", position: { x: 0, y: 0.25, z: 0 }, motion: { speed: 0 } },
    world: { region: { id: "quoc-hoc", bounds: { minX: -50, maxX: 50, minZ: -50, maxZ: 50 } }, groundAt: () => 0.25, canRide: () => true },
    input: { brake: false },
    audio: null,
    combat: { fx: { show() {} } },
    onLocalInventoryChanged(payload) {
      localSyncs.push(payload);
    },
  };
  fakeGame.combatStats = new CombatStatsController(fakeGame);
  const charms = new CharmController(fakeGame);
  fakeGame.charms = charms;

  charms.applyInventorySync({
    inventory: [
      { itemId: "heal-lotus-s", qty: 2 },
      { itemId: "speed-10", qty: 1 },
    ],
    quickSlotsByAvatar: {
      boy: ["heal-lotus-s", "speed-10", "speed-20", "speed-30"],
    },
  });

  // Damage player and use slot 0 (Key1 -> heal-lotus-s)
  fakeGame.combatStats.hp = 40;
  assert.equal(charms.useQuickSlot(0), true);
  assert.ok(fakeGame.combatStats.hp > 40);
  assert.equal(inventoryListToMap(charms.accountInventory)["heal-lotus-s"], 1);
  assert.ok(localSyncs.length >= 1);

  // Cooldown prevents immediate second heal
  fakeGame.combatStats.hp = 40;
  assert.equal(charms.useQuickSlot(0), false);
  assert.equal(charms.quickFeedback?.tone, "warn");

  // Speed charm in slot 1 (Key2 -> speed-10) activates speed boost and keeps legacy inventory synced
  assert.equal(charms.useQuickSlot(1), true);
  assert.ok(charms.speedMultiplier > 1);
  assert.equal(charms.inventory[10], 0);
  assert.equal(
    migrateLegacyCharmInventory({ 10: 2 }, charms.accountInventory).find((x) => x.itemId === "speed-10")?.qty,
    2,
  );
});
