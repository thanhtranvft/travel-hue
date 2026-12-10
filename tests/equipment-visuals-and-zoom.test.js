import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {
  CAMERA_ZOOM_MAX,
  CAMERA_ZOOM_MIN,
  clampCameraZoom,
  stepCameraZoom,
  TouchControls,
} from "../src/core/input/TouchControls.js";
import {
  GEAR_SLOTS,
  ITEM_DEFINITIONS,
  getItemDefinition,
} from "../src/core/progression/itemsCatalog.js";
import {
  BOSS_ARCHETYPE_KINDS,
  MONSTER_SPECIES,
  getMonsterSpec,
  rollMonsterLoot,
} from "../src/core/combat/monstersCatalog.js";
import { TouringBike } from "../src/core/vehicle/TouringBike.js";
import { buildGearSignature } from "../src/core/vehicle/EquipmentVisuals.js";
import { AVATAR_IDS, PROTOCOL_VERSION } from "../src/core/network/protocol.js";
import { Room } from "../server/Room.js";
import { RemotePlayers } from "../src/core/network/RemotePlayers.js";
import { renderEmptySlotSvg, renderItemIconSvg } from "../src/ui/itemIconsSvg.js";

function withMockDom(modalOpen = false, callback) {
  const prevDoc = globalThis.document;
  const listeners = new Map();
  const mockSurface = {
    __hueCameraBound: false,
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    setPointerCapture() {},
    getBoundingClientRect() {
      return { left: 0, top: 0, width: 800, height: 600 };
    },
  };
  globalThis.document = {
    querySelector(selector) {
      if (selector === "#game") return mockSurface;
      if (selector.includes("modal") && modalOpen) return { hidden: false };
      return null;
    },
  };
  try {
    return callback(mockSurface, listeners);
  } finally {
    globalThis.document = prevDoc;
  }
}

test("camera zoom helpers clamp bounds and handle wheel delta modes cleanly", () => {
  assert.equal(clampCameraZoom(NaN), 1);
  assert.equal(clampCameraZoom(0.1), CAMERA_ZOOM_MIN);
  assert.equal(clampCameraZoom(99), CAMERA_ZOOM_MAX);
  assert.equal(clampCameraZoom(1.35), 1.35);

  const zoomedIn = stepCameraZoom(1, -120, 0);
  const zoomedOut = stepCameraZoom(1, 120, 0);
  assert.ok(zoomedIn < 1 && zoomedIn >= CAMERA_ZOOM_MIN, "Scroll up should zoom closer");
  assert.ok(zoomedOut > 1 && zoomedOut <= CAMERA_ZOOM_MAX, "Scroll down should zoom wider");

  const lineScroll = stepCameraZoom(1, 6, 1);
  const pageScroll = stepCameraZoom(1, 1, 2);
  assert.ok(lineScroll > 1 && lineScroll <= CAMERA_ZOOM_MAX);
  assert.ok(pageScroll > 1 && pageScroll <= CAMERA_ZOOM_MAX);
});

test("TouchControls wheel listener zooms camera and skips open modals or UI panels", () => {
  withMockDom(false, (surface, listeners) => {
    const drag = { active: false, x: 0, y: 0, yaw: 0, pitch: 0.38, zoom: 1 };
    new TouchControls(drag);
    const wheelHandlers = listeners.get("wheel") || [];
    assert.equal(wheelHandlers.length, 1);

    let prevented = false;
    wheelHandlers[0]({
      deltaY: -120,
      deltaMode: 0,
      target: { closest: () => null },
      preventDefault() {
        prevented = true;
      },
    });
    assert.equal(prevented, true);
    assert.ok(drag.zoom < 1, "Wheel up on canvas should decrease camera zoom factor");

    const zoomBeforePanel = drag.zoom;
    let panelPrevented = false;
    wheelHandlers[0]({
      deltaY: 180,
      deltaMode: 0,
      target: { closest: (sel) => (sel.includes("#map-panel") ? {} : null) },
      preventDefault() {
        panelPrevented = true;
      },
    });
    assert.equal(panelPrevented, false);
    assert.equal(drag.zoom, zoomBeforePanel, "Scrolling over #map-panel must not zoom camera");
  });

  withMockDom(true, (_surface, listeners) => {
    const drag = { active: false, x: 0, y: 0, yaw: 0, pitch: 0.38, zoom: 1 };
    new TouchControls(drag);
    const wheelHandlers = listeners.get("wheel") || [];
    let prevented = false;
    wheelHandlers[0]({
      deltaY: 120,
      deltaMode: 0,
      target: { closest: () => null },
      preventDefault() {
        prevented = true;
      },
    });
    assert.equal(prevented, false);
    assert.equal(drag.zoom, 1, "Wheel zoom must ignore events while a modal is open");
  });
});

test("all equipment items define wearable skin descriptors across all 5 slots", () => {
  const equipment = ITEM_DEFINITIONS.filter((item) => item.category === "equipment");
  assert.ok(equipment.length >= 30, "Catalog should have expanded diverse equipment skins");

  const styles = new Set();
  for (const slot of GEAR_SLOTS) {
    const slotItems = equipment.filter((item) => item.slot === slot);
    assert.ok(slotItems.length >= 5, `Slot ${slot} should have at least 5 distinct skins`);
    for (const item of slotItems) {
      assert.ok(item.skin && typeof item.skin.style === "string", `${item.id} needs skin.style`);
      assert.ok(item.skin.primary && item.skin.secondary && item.skin.accent, `${item.id} needs skin colors`);
      styles.add(`${slot}:${item.skin.style}`);
    }
  }
  assert.equal(styles.size, equipment.length, "Every equipment piece should have a distinct visual skin style");
});

test("boss loot tables drop rich multi-slot equipment while honoring probability contracts", () => {
  const bosses = Object.values(MONSTER_SPECIES).filter((m) => m.isBoss);
  assert.equal(bosses.length, BOSS_ARCHETYPE_KINDS.length);

  for (const boss of bosses) {
    const gearDrops = boss.lootTable.filter((entry) => getItemDefinition(entry.itemId)?.category === "equipment");
    assert.ok(gearDrops.length >= 4, `${boss.id} should drop at least 4 distinct equipment items`);

    const slotsCovered = new Set(gearDrops.map((entry) => getItemDefinition(entry.itemId).slot));
    assert.ok(slotsCovered.size >= 3, `${boss.id} equipment drops should span >= 3 slots`);

    const totalGearChance = gearDrops.reduce((sum, entry) => sum + entry.chance, 0);
    assert.ok(totalGearChance >= 1.0, `${boss.id} combined equipment drop rate should be rewarding`);

    const deterministicAlways = rollMonsterLoot(boss, () => 0);
    assert.ok(
      deterministicAlways.some((d) => getItemDefinition(d.itemId)?.category === "equipment"),
      `${boss.id} should roll equipment drops cleanly`,
    );

    const highRoll = rollMonsterLoot(boss, () => 0.999999);
    for (const drop of highRoll) {
      const entry = boss.lootTable.find((l) => l.itemId === drop.itemId);
      assert.equal(entry?.chance, 1);
    }
  }

  const cowBoss = getMonsterSpec("boss-cow");
  assert.ok(cowBoss.lootTable.some((e) => e.itemId === "gear-head-cow-horns"));
  assert.ok(cowBoss.lootTable.some((e) => e.itemId === "gear-weapon-cow-mace"));
  assert.ok(cowBoss.lootTable.some((e) => e.itemId === "gear-acc-cow-ring"));
});

test("TouringBike renders equipped 3D gear on human & animal rigs, swaps avatars, and toggles stance visibility", () => {
  const fullLoadout = {
    head: "gear-head-lion-crown",
    armor: "gear-armor-imperial-dragon",
    weapon: "gear-weapon-imperial-spear",
    boots: "gear-boots-golden-lion",
    accessory: "gear-acc-tiger-fang",
  };

  for (const avatarId of AVATAR_IDS) {
    const bike = new TouringBike({ avatar: avatarId, mode: "foot" });
    bike.setEquippedGear(fullLoadout);
    assert.equal(
      buildGearSignature(bike.getEquippedGear()),
      buildGearSignature(fullLoadout),
      `${avatarId} should store normalized loadout`,
    );

    const visuals = bike.rig.equippedGearVisuals;
    assert.ok(visuals, `${avatarId} rig should attach 3D equipment visuals`);
    for (const slot of GEAR_SLOTS) {
      assert.ok(visuals[slot], `${avatarId} should render 3D mesh group for slot ${slot}`);
      assert.ok(
        Array.isArray(visuals[slot].nodes) && visuals[slot].nodes.length > 0,
        `${avatarId} ${slot} mesh group should have attached nodes`,
      );
    }
  }

  // Scholar hides default wrapped cap & cane while head/weapon are equipped, and restores when removed
  const scholarBike = new TouringBike({ avatar: "scholar", mode: "foot" });
  const defaultCap = scholarBike.rig.character.headPivot?.getObjectByName("scholar-wrapped-cap");
  const defaultCane = scholarBike.rig.character.traditionalCane;
  assert.ok(defaultCap, "Scholar rig should have scholar-wrapped-cap");
  assert.equal(defaultCap.visible, true);
  assert.equal(defaultCane.visible, true);

  scholarBike.setEquippedGear({
    head: "gear-head-elephant",
    weapon: "gear-weapon-tusk-blade",
  });
  assert.equal(defaultCap.visible, false, "Equipped helmet should hide scholar default cap");
  assert.equal(defaultCane.visible, false, "Equipped weapon should hide scholar walking cane");

  // Stance hiding for weapon (fish/bike hide weapon, idle shows weapon)
  const weaponNodes = scholarBike.rig.equippedGearVisuals.weapon.nodes;
  assert.equal(weaponNodes[0].visible, true);
  scholarBike.setActivityStance("fish");
  scholarBike.update(1 / 60, 0, 0, false);
  assert.equal(weaponNodes[0].visible, false, "Weapon should hide during fishing stance");

  scholarBike.setActivityStance(null);
  scholarBike.update(1 / 60, 0, 0, false);
  assert.equal(weaponNodes[0].visible, true, "Weapon should reappear when returning to idle");
  assert.equal(defaultCane.visible, false, "Cane stays hidden when weapon is equipped");

  // Switching avatar preserves equipped gear on the new rig
  scholarBike.setAvatar("buffalo");
  assert.equal(scholarBike.avatarId, "buffalo");
  assert.ok(scholarBike.rig.equippedGearVisuals.head, "Buffalo rig inherits equipped helmet");
  assert.ok(scholarBike.rig.equippedGearVisuals.weapon, "Buffalo rig inherits equipped weapon");

  // Unequipping restores scholar defaults when back on scholar
  scholarBike.setAvatar("scholar");
  scholarBike.setEquippedGear(null);
  assert.equal(
    scholarBike.rig.character.headPivot.getObjectByName("scholar-wrapped-cap").visible,
    true,
    "Unequipping helmet should restore scholar cap",
  );
  assert.equal(
    scholarBike.rig.character.traditionalCane.visible,
    true,
    "Unequipping weapon should restore scholar cane",
  );
});

test("multiplayer Room broadcasts active avatar gear and RemotePlayers syncs 3D meshes", () => {
  const region = {
    path: [
      [0, 0],
      [0, 100],
    ],
    radius: 10,
    extensions: [],
  };
  const areas = new Map([["quoc-hoc", { spawn: { x: 0, z: 0, heading: 0 }, region }]]);
  let now = 1000;
  const room = new Room(areas, { now: () => now });
  const sentMessages = [];
  const joined = room.join(
    {
      version: PROTOCOL_VERSION,
      name: "Anh Hùng",
      avatar: "boy",
      region: "quoc-hoc",
    },
    (msg) => sentMessages.push(msg),
  );
  joined.player.accountId = "acc-test-gear";
  joined.player.accountLevel = 20;
  joined.player.accountCharacters = [
    { avatarId: "boy", level: 20, exp: 0, coins: 1000, unlocked: true },
    { avatarId: "girl", level: 20, exp: 0, coins: 1000, unlocked: true },
    { avatarId: "cat", level: 20, exp: 0, coins: 1000, unlocked: true },
  ];

  const snapshotsBefore = sentMessages.filter((m) => m.type === "snapshot").length;
  const changed = room.applyEquipmentChange("acc-test-gear", {
    avatarId: "boy",
    equippedGearByAvatar: {
      boy: {
        head: "gear-head-bronze",
        armor: "gear-armor-guardian",
        weapon: "gear-weapon-boy-dragon-spear",
        boots: "gear-boots-wind",
        accessory: "gear-acc-lotus",
      },
      girl: {
        head: "gear-head-straw",
      },
    },
  });
  assert.equal(changed, true);

  const pubBoy = room.publicPlayer(joined.player);
  assert.deepEqual(pubBoy.gear, {
    head: "gear-head-bronze",
    armor: "gear-armor-guardian",
    weapon: "gear-weapon-boy-dragon-spear",
    boots: "gear-boots-wind",
    accessory: "gear-acc-lotus",
  });
  assert.ok(
    sentMessages.filter((m) => m.type === "snapshot").length > snapshotsBefore,
    "applyEquipmentChange should trigger an immediate room snapshot broadcast",
  );

  // Wrong-avatar Epic & Legendary gear is stripped by Room sanitization while cat keeps it
  room.applyEquipmentChange("acc-test-gear", {
    avatarId: "boy",
    equippedGearByAvatar: {
      boy: {
        head: "gear-head-tiger-hood",
        weapon: "gear-weapon-claw",
      },
      cat: {
        head: "gear-head-tiger-hood",
        weapon: "gear-weapon-claw",
      },
      girl: {
        head: "gear-head-straw",
      },
    },
  });
  assert.equal(room.publicPlayer(joined.player).gear?.head, undefined);
  assert.equal(room.publicPlayer(joined.player).gear?.weapon, undefined);
  assert.equal(joined.player.accountGearByAvatar.cat.head, "gear-head-tiger-hood");
  assert.equal(joined.player.accountGearByAvatar.cat.weapon, "gear-weapon-claw");

  // Restore full boy loadout for RemotePlayers sync check
  room.applyEquipmentChange("acc-test-gear", {
    avatarId: "boy",
    equippedGearByAvatar: {
      boy: {
        head: "gear-head-bronze",
        armor: "gear-armor-guardian",
        weapon: "gear-weapon-boy-dragon-spear",
        boots: "gear-boots-wind",
        accessory: "gear-acc-lotus",
      },
      girl: {
        head: "gear-head-straw",
      },
    },
  });
  const pubBoySynced = room.publicPlayer(joined.player);

  // Switch avatar -> publicPlayer should reflect girl's gear
  room.applyCharacterSelection("acc-test-gear", { selectedAvatar: "girl" });
  const pubGirl = room.publicPlayer(joined.player);
  assert.equal(pubGirl.avatar, "girl");
  assert.deepEqual(pubGirl.gear, { head: "gear-head-straw" });

  // RemotePlayers applies player.gear onto remote 3D TouringBike instances
  const remotePlayers = new RemotePlayers({ mobile: true });
  remotePlayers.sync(
    [
      {
        id: "remote-1",
        name: "Khách Huế",
        color: "#f59e0b",
        avatar: "girl",
        stance: "idle",
        connected: true,
        ready: true,
        x: 5,
        y: 0,
        z: 5,
        heading: 0,
        speed: 0,
        lean: 0,
        gear: pubBoySynced.gear,
      },
    ],
    "local-self",
  );
  const remoteEntry = remotePlayers.entries.get("remote-1");
  assert.ok(remoteEntry, "RemotePlayers should spawn remote player mesh");
  assert.deepEqual(remoteEntry.bike.getEquippedGear(), pubBoySynced.gear);
  assert.ok(remoteEntry.bike.rig.equippedGearVisuals.weapon, "Remote player wears equipped 3D weapon");
});

test("every catalog item including Hai Lan Hai and all 5 gear slots render crisp SVG icons", () => {
  for (const item of ITEM_DEFINITIONS) {
    const svg = renderItemIconSvg(item);
    assert.ok(typeof svg === "string" && svg.includes("<svg"), `${item.id} must render SVG`);
    assert.ok(svg.includes("viewBox"), `${item.id} SVG must specify viewBox`);
  }
  const haiLan = renderItemIconSvg("gear-boots-golden-lion");
  assert.ok(haiLan.includes("<svg") && haiLan.includes("viewBox"));
  for (const slot of GEAR_SLOTS) {
    const sil = renderEmptySlotSvg(slot);
    assert.ok(typeof sil === "string" && sil.includes("<svg"), `${slot} silhouette must render SVG`);
  }
});

test("Rare and lower equipment fits all 8 avatars while Epic+ gear is bespoke and distinct per character", async () => {
  const {
    RARITY_META,
    BOSS_LOOT_LEVEL_BRACKETS,
    canCharacterEquipItem,
    getAllowedAvatarsForItem,
    getEquipmentRestrictionLabel,
  } = await import("../src/core/progression/itemsCatalog.js");

  const equipment = ITEM_DEFINITIONS.filter((item) => item.category === "equipment");
  const universalItems = equipment.filter((item) => (RARITY_META[item.rarity]?.order || 1) <= 3);
  const exclusiveItems = equipment.filter((item) => (RARITY_META[item.rarity]?.order || 1) >= 4);

  assert.ok(universalItems.length >= 20);
  assert.ok(
    exclusiveItems.length >= AVATAR_IDS.length * GEAR_SLOTS.length * 2,
    "Expected full Epic + Legendary coverage across all 8 avatars and 5 slots",
  );

  for (const item of universalItems) {
    assert.equal(getAllowedAvatarsForItem(item), null, `${item.id} (${item.rarity}) must be universal`);
    assert.equal(getEquipmentRestrictionLabel(item), "");
    for (const avatarId of AVATAR_IDS) {
      const check = canCharacterEquipItem(item, { avatarId, characterLevel: 99, unlocked: true });
      assert.equal(check.ok, true, `${avatarId} should equip ${item.id}`);
    }
  }

  // Zero universal Epics or Legendaries, and every Epic+ piece belongs strictly to a single owner
  const baseStyleOwnersBySlot = new Map();
  for (const item of exclusiveItems) {
    const allowed = getAllowedAvatarsForItem(item);
    assert.ok(Array.isArray(allowed) && allowed.length === 1, `${item.id} (${item.rarity}) must belong to 1 avatar`);
    assert.ok(getEquipmentRestrictionLabel(item).startsWith("Riêng "), `${item.id} should show owner label`);
    const owner = allowed[0];

    const baseStyle = item.skin?.baseStyle || item.skin?.style;
    const slotKey = `${item.slot}:${baseStyle}`;
    if (!baseStyleOwnersBySlot.has(slotKey)) {
      baseStyleOwnersBySlot.set(slotKey, owner);
    } else {
      assert.equal(
        baseStyleOwnersBySlot.get(slotKey),
        owner,
        `Epic+ baseStyle ${slotKey} must not be shared across different characters`,
      );
    }

    for (const avatarId of AVATAR_IDS) {
      const check = canCharacterEquipItem(item, { avatarId, characterLevel: 99, unlocked: true });
      if (avatarId === owner) {
        assert.equal(check.ok, true, `${avatarId} should equip bespoke ${item.id}`);
      } else {
        assert.equal(check.ok, false);
        assert.equal(check.reason, "AVATAR_MISMATCH");
      }
    }
  }

  // Every avatar x slot x boss bracket has both Epic & Legendary gear
  for (const bracket of BOSS_LOOT_LEVEL_BRACKETS) {
    for (const avatarId of AVATAR_IDS) {
      for (const slot of GEAR_SLOTS) {
        for (const rarity of ["epic", "legendary"]) {
          const match = exclusiveItems.find(
            (item) =>
              item.slot === slot &&
              item.rarity === rarity &&
              item.minLevel >= bracket.minLevel &&
              item.minLevel <= bracket.maxLevel &&
              getAllowedAvatarsForItem(item)?.includes(avatarId),
          );
          assert.ok(match, `Missing ${rarity} ${slot} for ${avatarId} in boss tier Lv.${bracket.tier}`);
        }
      }
    }
  }

  // Every distinct Epic+ baseStyle renders cleanly in 3D on its owner's TouringBike rig
  const seenBaseStyles = new Set();
  for (const avatarId of AVATAR_IDS) {
    const bike = new TouringBike({ avatar: avatarId, mode: "foot" });
    const sampleBySlot = exclusiveItems.filter((item) => getAllowedAvatarsForItem(item)[0] === avatarId);
    for (const item of sampleBySlot) {
      const key = `${avatarId}:${item.slot}:${item.skin?.baseStyle || item.skin?.style}`;
      if (seenBaseStyles.has(key)) continue;
      seenBaseStyles.add(key);
      bike.setEquippedGear({ [item.slot]: item.id });
      const visual = bike.rig.equippedGearVisuals[item.slot];
      assert.ok(visual && visual.nodes.length > 0, `${item.id} should attach 3D mesh for ${avatarId}`);
    }
  }
});
