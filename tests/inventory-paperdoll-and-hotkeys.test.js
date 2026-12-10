import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  computeCombatPower,
  getCharacterRankLetter,
  selectBestEquipmentPlan,
} from "../src/ui/InventoryShopUI.js";
import { computeCharacterStats } from "../src/core/progression/statsCatalog.js";

const ROOT = process.cwd();

test("computeCombatPower and getCharacterRankLetter scale with level and gear", () => {
  assert.equal(getCharacterRankLetter(1), "B");
  assert.equal(getCharacterRankLetter(10), "A");
  assert.equal(getCharacterRankLetter(25), "S");
  assert.equal(getCharacterRankLetter(40), "SS");

  const bare = computeCharacterStats({ avatarId: "boy", level: 10 });
  const geared = computeCharacterStats({
    avatarId: "boy",
    level: 10,
    equippedGear: {
      head: "gear-head-bronze",
      armor: "gear-armor-silk",
      weapon: "gear-weapon-bamboo",
    },
  });

  const barePower = computeCombatPower(bare);
  const gearedPower = computeCombatPower(geared);
  assert.ok(barePower > 0);
  assert.ok(gearedPower > barePower, "Equipped gear should increase Lực Chiến");
});

test("selectBestEquipmentPlan picks strongest eligible gear per slot for active character only", () => {
  const inventory = [
    { itemId: "gear-head-straw", qty: 1 }, // Lv.1 universal
    { itemId: "gear-head-bronze", qty: 1 }, // Lv.10 universal
    { itemId: "gear-head-elephant", qty: 1 }, // Lv.15 buffalo-only
    { itemId: "gear-weapon-bamboo", qty: 1 }, // Lv.1 universal
    { itemId: "gear-weapon-claw", qty: 1 }, // Lv.16 cat-only
    { itemId: "gear-weapon-boy-dragon-spear", qty: 1 }, // Lv.16 boy-only
    { itemId: "gear-boots-cloth", qty: 1 }, // Lv.1
    { itemId: "gear-boots-wind", qty: 1 }, // Lv.6
  ];

  const planLv10 = selectBestEquipmentPlan({
    avatarId: "boy",
    level: 10,
    inventory,
    equippedGear: { head: "gear-head-straw" },
  });

  const headUpgrade = planLv10.changes.find((c) => c.slot === "head");
  assert.ok(headUpgrade, "Should upgrade Lv.1 hat to Lv.10 bronze helmet");
  assert.equal(headUpgrade.toItemId, "gear-head-bronze");
  assert.ok(planLv10.changes.some((c) => c.slot === "weapon" && c.toItemId === "gear-weapon-bamboo"));
  assert.ok(planLv10.changes.some((c) => c.slot === "boots" && c.toItemId === "gear-boots-wind"));
  assert.equal(
    planLv10.changes.some((c) => c.toItemId === "gear-head-elephant"),
    false,
    "Should respect character level and avatar requirement",
  );

  // At Lv.20 boy picks his bespoke spear and skips cat-only claw & buffalo-only elephant helm
  const planLv20Boy = selectBestEquipmentPlan({
    avatarId: "boy",
    level: 20,
    inventory,
    equippedGear: {},
  });
  assert.equal(planLv20Boy.nextGear.weapon, "gear-weapon-boy-dragon-spear");
  assert.equal(planLv20Boy.nextGear.head, "gear-head-bronze");

  const planAlreadyOptimal = selectBestEquipmentPlan({
    avatarId: "boy",
    level: 10,
    inventory,
    equippedGear: planLv10.nextGear,
  });
  assert.equal(planAlreadyOptimal.changes.length, 0);
});

test("InventoryShopUI dims unequippable gear for active character while allowing inspection", async () => {
  const { initializeInventoryShopUI } = await import("../src/ui/InventoryShopUI.js");
  const prevDoc = globalThis.document;
  const registry = new Map();
  const makeEl = (tag) => {
    const listeners = new Map();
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
        const list = listeners.get(type) || [];
        list.push(fn);
        listeners.set(type, list);
      },
      removeEventListener() {},
      querySelector(sel) { return el._sub?.[sel] || registry.get(sel) || null; },
      querySelectorAll() { return []; },
      focus() {},
      remove() {},
    };
    return el;
  };
  let coinsEl; let tabsEl; let statusEl; let bodyEl; let closeBtn;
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

  try {
    const ui = initializeInventoryShopUI({
      getState: () => ({
        avatarId: "boy",
        account: {
          selectedAvatar: "boy",
          level: 20,
          coins: 500,
          characters: [{ avatarId: "boy", level: 20, unlocked: true }],
        },
        inventory: [
          { itemId: "gear-weapon-boy-dragon-spear", qty: 1 },
          { itemId: "gear-weapon-claw", qty: 1 },
        ],
        equippedGearByAvatar: { boy: {} },
      }),
    });
    ui.open("gear");
    assert.ok(bodyEl.innerHTML.includes("gear-weapon-boy-dragon-spear"));
    assert.ok(bodyEl.innerHTML.includes("gear-weapon-claw"));
    assert.ok(bodyEl.innerHTML.includes("is-unequippable"), "Wrong-character gear should have dimmed .is-unequippable class");
    assert.ok(bodyEl.innerHTML.includes("inv-tile-restrict-badge"), "Wrong-character gear should show restriction badge");
    assert.ok(bodyEl.innerHTML.includes("Riêng Chú mèo vàng"));
    ui.dispose();
  } finally {
    globalThis.document = prevDoc;
  }
});

test("Equipment UI layout matches paper-doll left / bag right and active-character isolation", () => {
  const uiCode = fs.readFileSync(path.join(ROOT, "src/ui/InventoryShopUI.js"), "utf8");
  const cssCode = fs.readFileSync(path.join(ROOT, "src/ui/inventory-shop.css"), "utf8");

  assert.equal(uiCode.includes("data-gear-avatar"), false, "Should not expose multi-avatar switcher");
  assert.equal(uiCode.includes("inv-avatar-strip"), false);
  assert.ok(uiCode.includes("inv-rpg-split"));
  assert.ok(uiCode.includes("inv-paperdoll-pane"));
  assert.ok(uiCode.includes("inv-gear-bag-pane"));
  assert.ok(uiCode.includes("Lực Chiến"));
  assert.ok(uiCode.includes("Chi Tiết"));
  assert.ok(uiCode.includes("Gỡ Nhanh"));
  assert.ok(uiCode.includes("Đổi T.Bị Nhanh"));
  assert.ok(uiCode.includes("KeyP"), "Modal should toggle close on P key");

  assert.ok(cssCode.includes(".inv-rpg-split"));
  assert.ok(cssCode.includes(".inv-paperdoll-pane"));
  assert.ok(cssCode.includes(".inv-gear-bag-pane"));
  assert.ok(cssCode.includes(".inv-doll-pedestal"));
});

test("Keyboard shortcuts use P for bag and I for auto-combat across HUD and GamePresenter", () => {
  const presenterCode = fs.readFileSync(path.join(ROOT, "src/app/GamePresenter.js"), "utf8");
  const uiCode = fs.readFileSync(path.join(ROOT, "src/ui/InventoryShopUI.js"), "utf8");
  const mainCode = fs.readFileSync(path.join(ROOT, "src/main.js"), "utf8");
  const autoCombatCode = fs.readFileSync(path.join(ROOT, "src/core/world/AutoCombatController.js"), "utf8");

  assert.equal(presenterCode.includes('e.code === "KeyB"'), false, "Legacy KeyB should be removed");
  assert.ok(presenterCode.includes('e.code === "KeyP"'), "Bag shortcut should use KeyP");
  assert.ok(presenterCode.includes("stopImmediatePropagation"), "KeyP open should stop immediate propagation so InventoryShopUI does not close it in the same keypress");
  assert.ok(uiCode.includes("!event.defaultPrevented") && uiCode.includes("lastOpenedAt"), "InventoryShopUI KeyP close should ignore same-keypress open events");
  assert.ok(presenterCode.includes('e.code === "KeyI"'), "Auto-combat shortcut should use KeyI");
  assert.ok(presenterCode.includes("this.autoCombat.toggle()"));

  assert.ok(mainCode.includes("[P]"));
  assert.ok(mainCode.includes("<b>P</b> balo"));
  assert.ok(mainCode.includes("<b>I</b> tự đánh"));
  assert.ok(autoCombatCode.includes("Tự đánh [I]"));

  assert.equal(mainCode.includes("skill-passive-chip"), false, "Outer passive chip should be removed from HUD");
  assert.equal(mainCode.includes("skill-panel-open-btn"), false, "Outer skill button should be removed from HUD");
  assert.ok(mainCode.includes("setRiderIdentity(game.bike, session.name, null, false)"), "Local player overhead name should be hidden");
  const onlineSessionCode = fs.readFileSync(path.join(ROOT, "src/core/network/OnlineSession.js"), "utf8");
  assert.ok(onlineSessionCode.includes("setRiderIdentity(game.bike, name, detail.player.color, false)"), "Online local player overhead name should be hidden");
});
