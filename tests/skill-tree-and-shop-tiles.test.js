import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { AVATAR_IDS } from "../src/core/network/protocol.js";
import {
  getSkillDefinition,
  getSkillRankFromList,
  getSkillsForAvatar,
} from "../src/core/progression/skillsCatalog.js";
import { getScopedSkillPanelData } from "../src/ui/SkillPanelUI.js";
import {
  renderSkillTreePanelHtml,
  SKILL_TREE_EDGES,
  SKILL_TREE_NODES,
} from "../src/ui/SkillTreeView.js";

const ROOT = process.cwd();

test("SkillTreeView renders 5-column passive + active graph strictly scoped to current character", () => {
  assert.equal(SKILL_TREE_NODES.length, 10);
  const nodeSlots = new Set(SKILL_TREE_NODES.map((n) => n.slot));
  for (const [fromSlot, toSlot] of SKILL_TREE_EDGES) {
    assert.ok(nodeSlots.has(fromSlot), `Missing edge source ${fromSlot}`);
    assert.ok(nodeSlots.has(toSlot), `Missing edge target ${toSlot}`);
  }

  for (const avatarId of AVATAR_IDS) {
    const account = {
      name: "Người Chơi Huế",
      level: 15,
      selectedAvatar: avatarId,
      coins: 350,
      skills: [],
      characters: [{ avatarId, level: 15, exp: 0, unlocked: true }],
    };
    const scoped = getScopedSkillPanelData({
      avatarId,
      account,
      skills: account.skills,
      characters: account.characters,
    });

    const unselectedHtml = renderSkillTreePanelHtml({
      scoped,
      selectedSkillId: null,
      selectedTargetSlot: "slot1",
      hasToken: true,
      getSkillDefinition,
      getSkillRankFromList,
    });

    assert.ok(unselectedHtml.includes("stree-board"));
    assert.ok(unselectedHtml.includes("stree-wires"));
    assert.ok(unselectedHtml.includes("stree-node-pips"));
    assert.ok(unselectedHtml.includes("stree-bottom-prompt"));
    assert.equal(
      unselectedHtml.includes('class="stree-inspector"'),
      false,
      "Hint & upgrade inspector should appear only after clicking/tapping a skill",
    );

    const ownSkills = getSkillsForAvatar(avatarId);
    for (const def of ownSkills) {
      assert.ok(
        unselectedHtml.includes(`data-select-skill-node="${def.id}"`),
        `${avatarId} tree missing skill node ${def.id}`,
      );
    }

    // Ensure no other character's skill IDs leak into the rendered tree
    const otherAvatar = AVATAR_IDS.find((id) => id !== avatarId);
    for (const foreignDef of getSkillsForAvatar(otherAvatar)) {
      assert.equal(
        unselectedHtml.includes(`data-select-skill-node="${foreignDef.id}"`),
        false,
        `Foreign skill ${foreignDef.id} must not render for ${avatarId}`,
      );
    }

    // Clicking passive skill opens hint + upgrade inspector
    const passiveId = scoped.passive.def.id;
    const passiveSelectedHtml = renderSkillTreePanelHtml({
      scoped,
      selectedSkillId: passiveId,
      selectedTargetSlot: "slot1",
      hasToken: true,
      getSkillDefinition,
      getSkillRankFromList,
    });
    assert.ok(passiveSelectedHtml.includes('class="stree-inspector"'));
    assert.ok(passiveSelectedHtml.includes(`data-upgrade-skill="${passiveId}"`));
    assert.ok(passiveSelectedHtml.includes("Kỹ năng Bị động tự kích hoạt liên tục"));

    // Clicking active skill shows hint + upgrade + equip slot Q/E/R/F button
    const active1Id = ownSkills.find((s) => s.slot === "active1").id;
    const activeSelectedHtml = renderSkillTreePanelHtml({
      scoped,
      selectedSkillId: active1Id,
      selectedTargetSlot: "slot4",
      hasToken: true,
      getSkillDefinition,
      getSkillRankFromList,
    });
    assert.ok(activeSelectedHtml.includes('class="stree-inspector"'));
    assert.ok(activeSelectedHtml.includes(`data-upgrade-skill="${active1Id}"`));
    assert.ok(
      activeSelectedHtml.includes(`data-equip-skill="${active1Id}"`) ||
        activeSelectedHtml.includes("data-unequip-slot="),
    );
  }
});

test("Balo embeds Kỹ năng tab and Shop, Gear & Bag use icon tiles with tap-for-details", () => {
  const invCode = fs.readFileSync(path.join(ROOT, "src/ui/InventoryShopUI.js"), "utf8");
  const invCss = fs.readFileSync(path.join(ROOT, "src/ui/inventory-shop.css"), "utf8");
  const mainCode = fs.readFileSync(path.join(ROOT, "src/main.js"), "utf8");

  assert.ok(invCode.includes('{ id: "skills", label: "✨ Kỹ năng" }'));
  assert.ok(invCode.includes("renderSkillsTab"));
  assert.ok(invCode.includes("renderSkillTreePanelHtml"));
  assert.ok(invCode.includes("data-inspect-shop-item"));
  assert.ok(invCode.includes("data-inspect-gear-item"));
  assert.ok(invCode.includes("data-inspect-bag-item"));
  assert.ok(invCode.includes("inv-gear-detail"));
  assert.ok(invCode.includes("inv-bag-detail"));
  assert.ok(invCode.includes("renderShopDetailPanel"));
  assert.ok(invCode.includes("inv-shop-tile-icon"));
  assert.ok(invCode.includes("inv-shop-tile-name"));

  assert.ok(invCss.includes(".inv-shop-gallery"));
  assert.ok(invCss.includes(".inv-gear-gallery"));
  assert.ok(invCss.includes(".inv-bag-gallery"));
  assert.ok(invCss.includes(".inv-shop-tile"));
  assert.ok(invCss.includes(".inv-shop-detail"));

  assert.ok(mainCode.includes('inventoryShop?.open({ tab: "skills" })'));
  assert.equal(mainCode.includes("data-skill-passive"), false);
  assert.equal(mainCode.includes("skill-panel-open-btn"), false);
});
