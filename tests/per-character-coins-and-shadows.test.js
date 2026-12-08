import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { MemoryAccountStore, SqliteAccountStore } from "../server/progression/AccountStore.js";
import {
  applyCharacterExpGain,
  buildAccountCharacters,
} from "../src/core/progression/progressionCatalog.js";
import { getItemDefinition } from "../src/core/progression/itemsCatalog.js";
import {
  buyShopItem,
  loadStoredAccount,
  saveStoredAccount,
  sellShopItem,
  updateCharacterSelection,
} from "../src/core/network/accountClient.js";
import { getScopedSkillPanelData } from "../src/ui/SkillPanelUI.js";
import { renderAvatarGrid } from "../src/ui/SessionUI.js";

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

test("Per-character coins isolate wallets across boy/girl and migrate legacyCoins", () => {
  const migrated = buildAccountCharacters({
    selectedAvatar: "boy",
    legacyLevel: 6,
    legacyExp: 25,
    legacyCoins: 450,
    existing: null,
    isMigration: true,
  });
  assert.equal(migrated.find((c) => c.avatarId === "boy").coins, 450);
  assert.equal(migrated.find((c) => c.avatarId === "girl").coins, 0);

  const girlEarned = applyCharacterExpGain(
    { activeAvatarId: "girl", characters: migrated },
    { expDelta: 40, coinsDelta: 75 },
  );
  assert.equal(girlEarned.coins, 75);
  assert.equal(girlEarned.characters.find((c) => c.avatarId === "girl").coins, 75);
  assert.equal(girlEarned.characters.find((c) => c.avatarId === "boy").coins, 450);
});

test("SqliteAccountStore migrates pre-existing account_characters tables lacking a coins column", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    const pepper = "test-pepper";
    let now = 100_000;
    const initStore = new SqliteAccountStore(createDurableSqlAdapter(db), {
      pepper,
      now: () => now,
    });
    const created = await initStore.createGuestAccount({
      name: "Huế Legacy",
      selectedAvatar: "boy",
    });

    // Simulate pre-per-character-coins DB by dropping account_characters.coins and putting 520 Xu on accounts.coins
    db.exec("ALTER TABLE account_characters DROP COLUMN coins;");
    db.prepare(
      "UPDATE accounts SET level = 4, exp = 30, coins = 520 WHERE id = ?",
    ).run(created.account.id);

    const store = new SqliteAccountStore(createDurableSqlAdapter(db), {
      pepper,
      now: () => now + 1000,
    });
    const loaded = await store.getBySessionToken({ sessionToken: created.sessionToken });
    assert.equal(loaded.account.coins, 520);
    assert.equal(loaded.characters.find((c) => c.avatarId === "boy").coins, 520);
    assert.equal(loaded.characters.find((c) => c.avatarId === "girl").coins, 0);

    const switched = await store.updateCharacter({
      sessionToken: created.sessionToken,
      selectedAvatar: "girl",
    });
    assert.equal(switched.account.coins, 0);
  } finally {
    db.close();
  }
});

test("AccountStore shop buy/sell and client shop/skill panel track coins strictly per character", async () => {
  const lotusDef = getItemDefinition("heal-lotus-s");
  assert.ok(lotusDef);
  const mem = new MemoryAccountStore({ pepper: "shop-char-coins" });
  const created = await mem.createGuestAccount({
    name: "Shop Tester",
    selectedAvatar: "boy",
  });
  await mem.saveProgressionBatch([
    {
      id: created.account.id,
      selectedAvatar: "boy",
      characters: [
        { avatarId: "boy", level: 4, exp: 0, coins: 300, unlocked: true, unlockedVia: "default" },
        { avatarId: "girl", level: 2, exp: 0, coins: 40, unlocked: true, unlockedVia: "default" },
      ],
    },
  ]);

  const boughtBoy = await mem.buyItem({
    sessionToken: created.sessionToken,
    npcId: "npc-quoc-hoc",
    itemId: "heal-lotus-s",
    qty: 1,
  });
  assert.equal(boughtBoy.error, undefined);
  assert.equal(boughtBoy.account.coins, 300 - lotusDef.buyPrice);
  assert.equal(boughtBoy.characters.find((c) => c.avatarId === "boy").coins, 300 - lotusDef.buyPrice);
  assert.equal(boughtBoy.characters.find((c) => c.avatarId === "girl").coins, 40);

  await mem.updateCharacter({
    sessionToken: created.sessionToken,
    selectedAvatar: "girl",
  });
  // Girl must NOT see boy's heal-lotus-s in her bag
  const girlSellBoyItem = await mem.sellItem({
    sessionToken: created.sessionToken,
    npcId: "npc-quoc-hoc",
    itemId: "heal-lotus-s",
    qty: 1,
  });
  assert.ok(
    girlSellBoyItem.error === "INSUFFICIENT_ITEM" ||
      girlSellBoyItem.error === "INSUFFICIENT_ITEMS",
  );

  // Girl buys and sells her own heal-lotus-s cleanly without affecting boy's bag/coins
  const boughtGirl = await mem.buyItem({
    sessionToken: created.sessionToken,
    npcId: "npc-quoc-hoc",
    itemId: "heal-lotus-s",
    qty: 1,
  });
  assert.equal(boughtGirl.error, undefined);
  const soldGirl = await mem.sellItem({
    sessionToken: created.sessionToken,
    npcId: "npc-quoc-hoc",
    itemId: "heal-lotus-s",
    qty: 1,
  });
  assert.equal(soldGirl.error, undefined);
  assert.equal(soldGirl.account.coins, 40 - lotusDef.buyPrice + lotusDef.sellPrice);
  assert.equal(
    soldGirl.characters.find((c) => c.avatarId === "girl").coins,
    40 - lotusDef.buyPrice + lotusDef.sellPrice,
  );
  assert.equal(soldGirl.characters.find((c) => c.avatarId === "boy").coins, 300 - lotusDef.buyPrice);
  assert.equal(
    soldGirl.inventoryByAvatar.boy.find((e) => e.itemId === "heal-lotus-s")?.qty,
    1,
  );

  // Client offline storage & UI helpers
  const storage = createMemoryStorage();
  saveStoredAccount(
    {
      account: {
        name: "Local Shop",
        selectedAvatar: "boy",
        level: 4,
        exp: 0,
        coins: 200,
        characters: buildAccountCharacters({
          selectedAvatar: "boy",
          existing: [
            { avatarId: "boy", level: 4, exp: 0, coins: 200, unlocked: true },
            { avatarId: "girl", level: 2, exp: 0, coins: 25, unlocked: true },
          ],
        }),
      },
    },
    storage,
  );
  const localBuy = await buyShopItem({
    npcId: "npc-quoc-hoc",
    itemId: "heal-lotus-s",
    qty: 1,
    storage,
  });
  assert.equal(localBuy.ok, true);
  assert.equal(localBuy.coins, 200 - lotusDef.buyPrice);

  const switchGirl = await updateCharacterSelection({ selectedAvatar: "girl", storage });
  assert.equal(switchGirl.account.coins, 25);
  assert.equal(switchGirl.inventory.length, 0);

  const girlSellLocalFail = await sellShopItem({
    npcId: "npc-quoc-hoc",
    itemId: "heal-lotus-s",
    qty: 1,
    storage,
  });
  assert.equal(girlSellLocalFail.ok, false);
  assert.equal(girlSellLocalFail.error, "INSUFFICIENT_ITEMS");

  await buyShopItem({
    npcId: "npc-quoc-hoc",
    itemId: "heal-lotus-s",
    qty: 1,
    storage,
  });
  const localSell = await sellShopItem({
    npcId: "npc-quoc-hoc",
    itemId: "heal-lotus-s",
    qty: 1,
    storage,
  });
  assert.equal(localSell.ok, true);
  assert.equal(localSell.coins, 25 - lotusDef.buyPrice + lotusDef.sellPrice);

  const stored = loadStoredAccount(storage);
  assert.equal(stored.characters.find((c) => c.avatarId === "boy").coins, 200 - lotusDef.buyPrice);
  assert.equal(
    stored.characters.find((c) => c.avatarId === "girl").coins,
    25 - lotusDef.buyPrice + lotusDef.sellPrice,
  );
  assert.equal(
    stored.inventoryByAvatar.boy.find((e) => e.itemId === "heal-lotus-s")?.qty,
    1,
  );
  assert.equal(stored.inventoryByAvatar.girl.length, 0);

  const boySkillData = getScopedSkillPanelData({
    avatarId: "boy",
    account: stored.account,
    characters: stored.characters,
  });
  const girlSkillData = getScopedSkillPanelData({
    avatarId: "girl",
    account: stored.account,
    characters: stored.characters,
  });
  assert.equal(boySkillData.coins, 200 - lotusDef.buyPrice);
  assert.equal(girlSkillData.coins, 25 - lotusDef.buyPrice + lotusDef.sellPrice);

  const avatarGridHtml = renderAvatarGrid("boy", {
    playerLevel: 4,
    characters: stored.characters,
    coins: 200 - lotusDef.buyPrice,
  });
  assert.match(avatarGridHtml, new RegExp(`${200 - lotusDef.buyPrice} Xu`));
  assert.match(avatarGridHtml, new RegExp(`${25 - lotusDef.buyPrice + lotusDef.sellPrice} Xu`));
});

test("GeographicWorld configures high-resolution crisp directional shadows", () => {
  const source = fs.readFileSync(
    path.resolve("src/core/world/GeographicWorld.js"),
    "utf8",
  );
  assert.match(source, /shadow\.mapSize\.set\(\s*2048\s*,\s*2048\s*\)/);
  assert.match(source, /left:\s*-34/);
  assert.match(source, /right:\s*34/);
  assert.match(source, /shadow\.normalBias\s*=\s*0\.012/);
  assert.match(source, /this\.sun\.target\.updateMatrixWorld\(\)/);
});
