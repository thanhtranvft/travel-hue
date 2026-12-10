import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { createWorkerAreasMap } from "../worker/areasData.js";
import {
  EQUIPMENT_ENHANCE_MAX_LEVEL,
  ITEM_DEFINITIONS,
  QUICK_SELL_MAX_EQUIPMENT_RARITY_ORDER,
  aggregateEquipmentModifiers,
  canEnhanceEquipment,
  computeQuickSellEquipmentPlan,
  getEnhanceRequiredDuplicates,
  getEnhancedEquipmentModifiers,
  getEquipmentEnhanceStatMultiplier,
  getItemDefinition,
  inventoryListToMap,
  isQuickSellableEquipment,
} from "../src/core/progression/itemsCatalog.js";
import { computeCharacterStats } from "../src/core/progression/statsCatalog.js";
import { CombatStatsController } from "../src/core/world/CombatStatsController.js";
import {
  MemoryAccountStore,
  SqliteAccountStore,
} from "../server/progression/AccountStore.js";
import { handleAccountApiRequest } from "../server/progression/accountApi.js";
import { Room } from "../server/Room.js";
import {
  enhanceCharacterGear,
  loadStoredAccount,
  saveStoredAccount,
  sellShopItem,
} from "../src/core/network/accountClient.js";
import { initializeInventoryShopUI } from "../src/ui/InventoryShopUI.js";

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

test("Catalog rules: equipment stacks support +10 enhancement, duplicate cost scales 1..10, stats and CombatStatsController/Room scale cleanly", () => {
  assert.equal(EQUIPMENT_ENHANCE_MAX_LEVEL, 10);
  assert.equal(QUICK_SELL_MAX_EQUIPMENT_RARITY_ORDER, 4);

  const equipmentItems = ITEM_DEFINITIONS.filter((i) => i.category === "equipment");
  assert.ok(equipmentItems.length > 0);
  for (const item of equipmentItems) {
    assert.ok(
      item.maxStack >= 99,
      `Equipment ${item.id} maxStack (${item.maxStack}) must be >= 99 to hold enhancement duplicates`,
    );
  }

  let totalRequired = 0;
  for (let lv = 0; lv < 10; lv += 1) {
    const req = getEnhanceRequiredDuplicates(lv);
    assert.equal(req, lv + 1);
    totalRequired += req;
  }
  assert.equal(totalRequired, 55);
  assert.equal(getEnhanceRequiredDuplicates(10), 0);
  assert.equal(getEquipmentEnhanceStatMultiplier(0), 1);
  assert.ok(getEquipmentEnhanceStatMultiplier(10) > getEquipmentEnhanceStatMultiplier(5));

  // Invalid / insufficient / max checks
  assert.equal(canEnhanceEquipment({ itemId: "loot-cat-claw", inventoryMap: { "loot-cat-claw": 10 } }).error, "INVALID_ITEM");
  assert.equal(canEnhanceEquipment({ itemId: "gear-head-bronze", inventoryMap: {} }).error, "NOT_OWNED");
  assert.equal(
    canEnhanceEquipment({ itemId: "gear-head-bronze", inventoryMap: { "gear-head-bronze": 1 }, currentLevel: 0 }).error,
    "INSUFFICIENT_DUPLICATES",
  );
  assert.equal(
    canEnhanceEquipment({ itemId: "gear-head-bronze", inventoryMap: { "gear-head-bronze": 2 }, currentLevel: 0 }).ok,
    true,
  );
  assert.equal(
    canEnhanceEquipment({ itemId: "gear-head-bronze", inventoryMap: { "gear-head-bronze": 20 }, currentLevel: 10 }).error,
    "MAX_ENHANCE_LEVEL",
  );

  // Stat scaling on item + character + CombatStatsController
  const baseMods = getEnhancedEquipmentModifiers("gear-head-bronze", 0);
  const plus5Mods = getEnhancedEquipmentModifiers("gear-head-bronze", 5);
  const plus10Mods = getEnhancedEquipmentModifiers("gear-head-bronze", 10);
  assert.ok(plus5Mods.flat.hp > baseMods.flat.hp);
  assert.ok(plus10Mods.flat.hp > plus5Mods.flat.hp);
  assert.ok(plus10Mods.flat.def > plus5Mods.flat.def);

  const equipped = { head: "gear-head-bronze", weapon: "gear-weapon-cow-mace" };
  const agg0 = aggregateEquipmentModifiers(equipped, null);
  const agg10 = aggregateEquipmentModifiers(equipped, {
    "gear-head-bronze": 10,
    "gear-weapon-cow-mace": 10,
  });
  assert.ok(agg10.flat.hp > agg0.flat.hp && agg10.flat.atk > agg0.flat.atk);

  const stats0 = computeCharacterStats({ avatarId: "boy", level: 20, equippedGear: equipped, gearEnhancements: {} });
  const stats10 = computeCharacterStats({
    avatarId: "boy",
    level: 20,
    equippedGear: equipped,
    gearEnhancements: { "gear-head-bronze": 10, "gear-weapon-cow-mace": 10 },
  });
  assert.ok(stats10.maxHp > stats0.maxHp);
  assert.ok(stats10.atk > stats0.atk);
  assert.ok(stats10.def > stats0.def);

  const controller = new CombatStatsController();
  controller.syncProfile({
    avatarId: "boy",
    level: 20,
    equippedGearByAvatar: { boy: equipped },
    gearEnhancementsByAvatar: { boy: {} },
  });
  const baseCtrlHp = controller.maxHp;
  controller.syncGear(
    { boy: equipped },
    { boy: { "gear-head-bronze": 10 } },
  );
  assert.ok(controller.maxHp > baseCtrlHp);

  // Room server stat recomputation incorporates gearEnhancementsByAvatar
  const room = new Room(createWorkerAreasMap());
  const sent = [];
  const player = {
    id: "p1",
    name: "Cường Hóa Nhân Vật",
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
    ws: createFakeWs(sent),
    send(msg) {
      sent.push(msg);
    },
    accountLevel: 20,
    accountCoins: 1000,
    accountCharacters: [{ avatarId: "boy", level: 20, exp: 0, coins: 1000, unlocked: true }],
    accountSkills: [],
    accountInventoryByAvatar: { boy: [{ itemId: "gear-head-bronze", qty: 1 }] },
    accountGearByAvatar: { boy: { head: "gear-head-bronze" } },
    accountGearEnhancementsByAvatar: { boy: {} },
  };
  room.players.set("p1", player);
  room.syncPlayerCombatStats(player, { resetHp: true });
  const roomHp0 = player.maxHp;

  player.accountGearEnhancementsByAvatar = { boy: { "gear-head-bronze": 10 } };
  room.syncPlayerCombatStats(player);
  assert.ok(player.maxHp > roomHp0);
});

test("Quick-sell <= Epic protects legendary, equipped gear, and 1 base copy of enhanced gear", () => {
  assert.equal(isQuickSellableEquipment("gear-head-straw"), true); // common (1)
  assert.equal(isQuickSellableEquipment("gear-head-bronze"), true); // rare (3)
  assert.equal(isQuickSellableEquipment("gear-acc-seal"), true); // epic (4)
  assert.equal(isQuickSellableEquipment("gear-acc-tusk"), false); // legendary (5)
  assert.equal(isQuickSellableEquipment("loot-cat-claw"), false); // not equipment

  const plan = computeQuickSellEquipmentPlan(
    {
      "gear-head-straw": 3, // common: 1 equipped + 2 spare -> sell 2
      "gear-head-bronze": 4, // rare, NOT equipped, enhanced +2 -> keep 1, sell 3
      "gear-acc-seal": 2, // epic, NOT equipped, not enhanced -> sell all 2
      "gear-acc-tusk": 2, // legendary -> NEVER sell
      "gear-weapon-cow-mace": 1, // rare, equipped -> keep 1, sell 0
      "loot-cat-claw": 5, // loot_material -> ignored by equipment quick-sell
    },
    {
      equippedGear: { head: "gear-head-straw", weapon: "gear-weapon-cow-mace" },
      gearEnhancements: { "gear-head-bronze": 2 },
    },
  );

  const byId = Object.fromEntries(plan.soldItems.map((s) => [s.itemId, s]));
  assert.equal(byId["gear-head-straw"]?.qty, 2);
  assert.equal(byId["gear-head-bronze"]?.qty, 3);
  assert.equal(byId["gear-acc-seal"]?.qty, 2);
  assert.equal(byId["gear-acc-tusk"], undefined);
  assert.equal(byId["gear-weapon-cow-mace"], undefined);
  assert.equal(byId["loot-cat-claw"], undefined);

  const expectedCoins =
    2 * getItemDefinition("gear-head-straw").sellPrice +
    3 * getItemDefinition("gear-head-bronze").sellPrice +
    2 * getItemDefinition("gear-acc-seal").sellPrice;
  assert.equal(plan.gainedCoins, expectedCoins);
});

test("AccountStore (Memory & SQLite) + API: full +1..+10 enhancement, cold reload persistence, and quick-sell-gear-epic", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    for (const storeKind of ["memory", "sqlite"]) {
      const store =
        storeKind === "sqlite"
          ? new SqliteAccountStore(createDurableSqlAdapter(db), { pepper: "enhance-pepper" })
          : new MemoryAccountStore({ pepper: "enhance-pepper" });

      const created = await store.createGuestAccount({
        name: `KiemSi_${storeKind}`,
        selectedAvatar: "boy",
      });
      const token = created.sessionToken;
      const accountId = created.account.id;
      await store.saveProgressionBatch([{ id: accountId, level: 25, exp: 0, coins: 20000 }]);

      // Buy 56 copies of gear-head-straw (1 base + 55 duplicates to enhance +0 -> +10; max 50 per buy call)
      const buyStrawA = await store.buyItem({
        sessionToken: token,
        npcId: "npc-quoc-hoc",
        itemId: "gear-head-straw",
        qty: 50,
      });
      assert.equal(buyStrawA.error, undefined);
      const buyStrawB = await store.buyItem({
        sessionToken: token,
        npcId: "npc-quoc-hoc",
        itemId: "gear-head-straw",
        qty: 6,
      });
      assert.equal(buyStrawB.error, undefined);

      // Equip straw hat before enhancing to verify room & account keep it equipped
      const eq = await store.equipGear({
        sessionToken: token,
        avatarId: "boy",
        slot: "head",
        itemId: "gear-head-straw",
      });
      assert.equal(eq.error, undefined);

      // Enhance step-by-step from +0 to +10
      let lastRes = null;
      for (let target = 1; target <= 10; target += 1) {
        lastRes = await store.enhanceEquipment({
          sessionToken: token,
          avatarId: "boy",
          itemId: "gear-head-straw",
        });
        assert.equal(lastRes.error, undefined, `Enhance to +${target} failed: ${lastRes.message}`);
        assert.equal(lastRes.previousLevel, target - 1);
        assert.equal(lastRes.enhanceLevel, target);
        assert.equal(lastRes.consumedDuplicates, target);
        assert.equal(lastRes.gearEnhancementsByAvatar.boy["gear-head-straw"], target);
      }

      const finalMap = inventoryListToMap(lastRes.inventory);
      assert.equal(finalMap["gear-head-straw"], 1, "55 duplicates consumed, 1 base copy remains");

      // At +10 further enhancement returns MAX_ENHANCE_LEVEL
      const maxRes = await store.enhanceEquipment({
        sessionToken: token,
        avatarId: "boy",
        itemId: "gear-head-straw",
      });
      assert.equal(maxRes.error, "MAX_ENHANCE_LEVEL");

      // Test SQLite cold restart persistence of gearEnhancementsByAvatar
      let activeStore = store;
      if (storeKind === "sqlite") {
        activeStore = new SqliteAccountStore(createDurableSqlAdapter(db), {
          pepper: "enhance-pepper",
        });
        const reloaded = await activeStore.getBySessionToken({ sessionToken: token });
        assert.equal(reloaded.gearEnhancementsByAvatar?.boy?.["gear-head-straw"], 10);
      }

      // Seed gear of different rarities (unequipped rare with spare, epic spare, enhanced +1 unequipped, legendary)
      await activeStore.saveProgressionBatch([
        {
          id: accountId,
          inventoryByAvatar: {
            boy: [
              ...(lastRes.inventory || []),
              { itemId: "gear-head-bronze", qty: 3 }, // enhance to +1 -> 2 remain -> quick-sell sells 1 spare, keeps 1 base
              { itemId: "gear-acc-seal", qty: 2 }, // epic unequipped -> quick-sell sells both
              { itemId: "gear-acc-tusk", qty: 1 }, // legendary -> quick-sell preserves
            ],
          },
        },
      ]);

      const enhanceBronze = await handleAccountApiRequest({
        method: "POST",
        pathname: "/api/account/equipment/enhance",
        headers: { authorization: `Bearer ${token}` },
        readJsonBody: async () => ({ avatarId: "boy", itemId: "gear-head-bronze" }),
        store: activeStore,
      });
      assert.equal(enhanceBronze.status, 200);
      assert.equal(JSON.parse(enhanceBronze.body).enhanceLevel, 1);

      const unauthEnhance = await handleAccountApiRequest({
        method: "POST",
        pathname: "/api/account/equipment/enhance",
        headers: {},
        readJsonBody: async () => ({ avatarId: "boy", itemId: "gear-head-bronze" }),
        store: activeStore,
      });
      assert.equal(unauthEnhance.status, 401);

      // Quick-sell <= Epic via API
      const quickSellApi = await handleAccountApiRequest({
        method: "POST",
        pathname: "/api/account/shop/sell",
        headers: { authorization: `Bearer ${token}` },
        readJsonBody: async () => ({ npcId: "npc-quoc-hoc", mode: "quick-sell-gear-epic" }),
        store: activeStore,
      });
      assert.equal(quickSellApi.status, 200);
      const quickSellBody = JSON.parse(quickSellApi.body);
      assert.equal(quickSellBody.ok, true);

      const postMap = inventoryListToMap(quickSellBody.inventory);
      assert.equal(postMap["gear-head-straw"], 1, "Equipped +10 hat preserved");
      assert.equal(postMap["gear-head-bronze"], 1, "Enhanced +1 unequipped hat keeps 1 base copy");
      assert.equal(postMap["gear-acc-seal"] || 0, 0, "Spare epic gear sold");
      assert.equal(postMap["gear-acc-tusk"], 1, "Legendary gear never quick-sold");
      assert.equal(
        quickSellBody.gearEnhancementsByAvatar?.boy?.["gear-head-bronze"],
        1,
        "Enhancement level preserved while 1 base copy remains",
      );

      // Single-selling the last unequipped +1 bronze hat removes its enhancement entry
      const sellLastEnhanced = await activeStore.sellItem({
        sessionToken: token,
        npcId: "npc-quoc-hoc",
        itemId: "gear-head-bronze",
        qty: 1,
        mode: "single",
      });
      assert.equal(sellLastEnhanced.error, undefined);
      assert.equal(
        sellLastEnhanced.gearEnhancementsByAvatar?.boy?.["gear-head-bronze"],
        undefined,
      );
    }
  } finally {
    db.close();
  }
});

test("accountClient offline localStorage fallback supports enhanceCharacterGear and quick-sell-gear-epic", async () => {
  const storage = createMemoryStorage();
  saveStoredAccount(
    {
      account: {
        name: "Khách Huế",
        level: 20,
        exp: 0,
        coins: 100,
        selectedAvatar: "boy",
        characters: [{ avatarId: "boy", level: 20, exp: 0, coins: 100, unlocked: true }],
      },
      inventoryByAvatar: {
        boy: [
          { itemId: "gear-head-bronze", qty: 4 },
          { itemId: "gear-acc-seal", qty: 1 },
          { itemId: "gear-acc-tusk", qty: 1 },
        ],
      },
      equippedGearByAvatar: { boy: {} },
      gearEnhancementsByAvatar: { boy: {} },
    },
    storage,
  );

  // +0 -> +1 consumes 1 duplicate (4 -> 3)
  const e1 = await enhanceCharacterGear({
    avatarId: "boy",
    itemId: "gear-head-bronze",
    sessionToken: null,
    fetchImpl: null,
    storage,
  });
  assert.equal(e1.ok, true);
  assert.equal(e1.enhanceLevel, 1);
  assert.equal(inventoryListToMap(e1.inventory)["gear-head-bronze"], 3);

  // +1 -> +2 consumes 2 duplicates (3 -> 1)
  const e2 = await enhanceCharacterGear({
    avatarId: "boy",
    itemId: "gear-head-bronze",
    sessionToken: null,
    fetchImpl: null,
    storage,
  });
  assert.equal(e2.ok, true);
  assert.equal(e2.enhanceLevel, 2);
  assert.equal(inventoryListToMap(e2.inventory)["gear-head-bronze"], 1);

  // Insufficient duplicates for +3
  const e3 = await enhanceCharacterGear({
    avatarId: "boy",
    itemId: "gear-head-bronze",
    sessionToken: null,
    fetchImpl: null,
    storage,
  });
  assert.equal(e3.ok, false);
  assert.equal(e3.error, "INSUFFICIENT_DUPLICATES");

  // Quick-sell <= Epic offline
  const qSell = await sellShopItem({
    npcId: "npc-quoc-hoc",
    mode: "quick-sell-gear-epic",
    avatarId: "boy",
    sessionToken: null,
    fetchImpl: null,
    storage,
  });
  assert.equal(qSell.ok, true);
  const reloaded = loadStoredAccount(storage);
  const map = inventoryListToMap(reloaded.inventory);
  assert.equal(map["gear-head-bronze"], 1, "Enhanced base copy retained");
  assert.equal(map["gear-acc-seal"] || 0, 0, "Epic gear sold");
  assert.equal(map["gear-acc-tusk"], 1, "Legendary gear retained");
});

test("InventoryShopUI renders enhancement controls, quick-sell <= Epic button, and triggers enhance/quick-sell actions", async () => {
  const prevDoc = globalThis.document;
  const prevFetch = globalThis.fetch;
  const registry = new Map();
  let clickHandler = null;
  let coinsEl; let tabsEl; let statusEl; let bodyEl; let closeBtn;

  const makeEl = (tag) => {
    const attrs = new Map();
    const el = {
      tagName: tag.toUpperCase(),
      id: "",
      className: "",
      hidden: false,
      innerHTML: "",
      textContent: "",
      dataset: {},
      classList: { toggle() {}, add() {}, remove() {} },
      children: [],
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      append(...nodes) {
        for (const n of nodes) {
          this.children.push(n);
          if (n.id) registry.set(`#${n.id}`, n);
        }
      },
      addEventListener(type, fn) {
        if (type === "click" && el.id === "inventory-shop-modal") {
          clickHandler = fn;
        }
      },
      removeEventListener() {},
      querySelector(sel) { return el._sub?.[sel] || registry.get(sel) || null; },
      querySelectorAll() { return []; },
      focus() {},
      remove() {},
    };
    return el;
  };

  globalThis.document = {
    body: { append(node) { if (node.id) registry.set(`#${node.id}`, node); } },
    createElement(tag) {
      const el = makeEl(tag);
      coinsEl = makeEl("span");
      tabsEl = makeEl("div");
      statusEl = makeEl("p");
      bodyEl = makeEl("div");
      closeBtn = makeEl("button");
      el._sub = {
        "#inventory-shop-coins": coinsEl,
        "#inventory-shop-tabs": tabsEl,
        "#inventory-shop-status": statusEl,
        "#inventory-shop-body": bodyEl,
        "#inventory-shop-close": closeBtn,
      };
      return el;
    },
    querySelector(sel) { return registry.get(sel) || null; },
    addEventListener() {},
    removeEventListener() {},
  };

  const state = {
    avatarId: "boy",
    sessionToken: "valid-token",
    account: {
      selectedAvatar: "boy",
      level: 20,
      coins: 500,
      characters: [{ avatarId: "boy", level: 20, unlocked: true }],
    },
    inventory: [
      { itemId: "gear-head-bronze", qty: 3 },
      { itemId: "gear-acc-seal", qty: 1 },
      { itemId: "gear-acc-tusk", qty: 1 },
    ],
    equippedGearByAvatar: { boy: {} },
    gearEnhancementsByAvatar: { boy: {} },
  };

  const apiCalls = [];
  globalThis.fetch = async (url, opts) => {
    const parsedBody = opts?.body ? JSON.parse(opts.body) : {};
    apiCalls.push({ url: String(url), body: parsedBody });
    if (String(url).includes("/api/account/equipment/enhance")) {
      state.inventory = [
        { itemId: "gear-head-bronze", qty: 2 },
        { itemId: "gear-acc-seal", qty: 1 },
        { itemId: "gear-acc-tusk", qty: 1 },
      ];
      state.gearEnhancementsByAvatar = { boy: { "gear-head-bronze": 1 } };
      return {
        ok: true,
        status: 200,
        headers: { get: () => "application/json" },
        json: async () => ({
          ok: true,
          account: state.account,
          avatarId: "boy",
          itemId: "gear-head-bronze",
          item: getItemDefinition("gear-head-bronze"),
          previousLevel: 0,
          enhanceLevel: 1,
          consumedDuplicates: 1,
          inventory: state.inventory,
          inventoryByAvatar: { boy: state.inventory },
          equippedGearByAvatar: state.equippedGearByAvatar,
          gearEnhancementsByAvatar: state.gearEnhancementsByAvatar,
          characters: state.account.characters,
        }),
      };
    }
    if (String(url).includes("/api/account/shop/sell")) {
      state.account = { ...state.account, coins: 635 };
      state.inventory = [
        { itemId: "gear-head-bronze", qty: 1 },
        { itemId: "gear-acc-tusk", qty: 1 },
      ];
      return {
        ok: true,
        status: 200,
        headers: { get: () => "application/json" },
        json: async () => ({
          ok: true,
          account: state.account,
          avatarId: "boy",
          gainedCoins: 135,
          soldItems: [{ itemId: "gear-acc-seal", qty: 1, coins: 135 }],
          inventory: state.inventory,
          inventoryByAvatar: { boy: state.inventory },
          equippedGearByAvatar: state.equippedGearByAvatar,
          gearEnhancementsByAvatar: state.gearEnhancementsByAvatar,
          characters: state.account.characters,
        }),
      };
    }
    throw new Error(`Unexpected fetch ${url}`);
  };

  try {
    const ui = initializeInventoryShopUI({
      getState: () => state,
    });
    ui.open({ tab: "gear" });

    // Inspect bronze helm in gear tab to show enhance panel
    const inspectBtn = {
      dataset: { inspectGearItem: "gear-head-bronze" },
      disabled: false,
      closest(sel) {
        return sel === "[data-inspect-gear-item]" ? inspectBtn : null;
      },
    };
    await clickHandler({ target: inspectBtn });
    assert.ok(bodyEl.innerHTML.includes("data-enhance-gear=\"gear-head-bronze\""));
    assert.ok(bodyEl.innerHTML.includes("Cường hóa +1"));

    // Click enhance button
    const enhanceBtn = {
      dataset: { enhanceGear: "gear-head-bronze" },
      disabled: false,
      closest(sel) {
        return sel === "[data-enhance-gear]" ? enhanceBtn : null;
      },
    };
    await clickHandler({ target: enhanceBtn });
    assert.ok(apiCalls.some((c) => c.url.includes("/api/account/equipment/enhance") && c.body.itemId === "gear-head-bronze"));
    assert.ok(bodyEl.innerHTML.includes("+1 / +10"));

    // Open shop tab and click quick-sell <= Epic
    ui.open({ tab: "shop" });
    assert.ok(bodyEl.innerHTML.includes("data-quick-sell-gear-epic=\"1\""));
    assert.ok(bodyEl.innerHTML.includes("Bán nhanh TB ≤ Sử thi"));
    const quickSellBtn = {
      dataset: { quickSellGearEpic: "1" },
      disabled: false,
      closest(sel) {
        return sel === "[data-quick-sell-gear-epic]" ? quickSellBtn : null;
      },
    };
    await clickHandler({ target: quickSellBtn });
    assert.ok(
      apiCalls.some(
        (c) => c.url.includes("/api/account/shop/sell") && c.body.mode === "quick-sell-gear-epic",
      ),
    );
    ui.dispose();
  } finally {
    globalThis.document = prevDoc;
    globalThis.fetch = prevFetch;
  }
});
