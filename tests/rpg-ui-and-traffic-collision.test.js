import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createWorkerAreasMap } from "../worker/areasData.js";
import { Room } from "../server/Room.js";
import { CombatStatsController } from "../src/core/world/CombatStatsController.js";
import {
  TRAFFIC_COLLISION_DAMAGE_PCT,
  getTrafficCollisionDamage,
  normalizeTrafficActorType,
} from "../src/core/progression/statsCatalog.js";

const ROOT = process.cwd();

test("StatsPanelUI displays only the active character and omits multi-character tabs", () => {
  const statsUiCode = fs.readFileSync(
    path.join(ROOT, "src/ui/StatsPanelUI.js"),
    "utf8",
  );
  assert.equal(statsUiCode.includes("stats-avatar-tabs"), false);
  assert.equal(statsUiCode.includes("data-stats-avatar"), false);
  assert.equal(statsUiCode.includes("AVATAR_CATALOG.map"), false);
  assert.ok(statsUiCode.includes("stats-active-note"));
});

test("InventoryShopUI allows buying and selling inside Backpack NPC Shop without proximity lock", () => {
  const invUiCode = fs.readFileSync(
    path.join(ROOT, "src/ui/InventoryShopUI.js"),
    "utf8",
  );
  assert.equal(
    invUiCode.includes("Cần đứng gần quầy NPC để giao dịch"),
    false,
  );
  assert.equal(
    invUiCode.includes("Hãy đi tới gần quầy NPC để mua hàng."),
    false,
  );
  assert.equal(
    invUiCode.includes("Hãy đi tới gần quầy NPC để bán vật phẩm."),
    false,
  );
  assert.equal(
    invUiCode.includes("Hãy đi tới gần quầy NPC để bán chiến lợi phẩm."),
    false,
  );
  assert.ok(invUiCode.includes("data-buy-item"));
  assert.ok(invUiCode.includes("data-sell-item"));
  assert.ok(invUiCode.includes("data-quick-sell-loot"));
});

test("Traffic collision HP loss is 1/2 HP for cars and decreases for motorbike, bicycle, and pedestrian", () => {
  assert.equal(TRAFFIC_COLLISION_DAMAGE_PCT.car, 0.5);
  assert.equal(TRAFFIC_COLLISION_DAMAGE_PCT.truck, 0.5);
  assert.ok(
    TRAFFIC_COLLISION_DAMAGE_PCT.car > TRAFFIC_COLLISION_DAMAGE_PCT.scooter &&
      TRAFFIC_COLLISION_DAMAGE_PCT.scooter > TRAFFIC_COLLISION_DAMAGE_PCT.bicycle &&
      TRAFFIC_COLLISION_DAMAGE_PCT.bicycle > TRAFFIC_COLLISION_DAMAGE_PCT.pedestrian &&
      TRAFFIC_COLLISION_DAMAGE_PCT.pedestrian > 0,
  );

  assert.equal(normalizeTrafficActorType("car"), "car");
  assert.equal(normalizeTrafficActorType("truck"), "truck");
  assert.equal(normalizeTrafficActorType("scooter"), "scooter");
  assert.equal(normalizeTrafficActorType("bicycle"), "bicycle");
  assert.equal(normalizeTrafficActorType("pedestrian"), "pedestrian");
  assert.equal(normalizeTrafficActorType("player"), "player");

  const maxHp = 600;
  const carDmg = getTrafficCollisionDamage(maxHp, "car");
  const truckDmg = getTrafficCollisionDamage(maxHp, "truck");
  const motoDmg = getTrafficCollisionDamage(maxHp, "scooter");
  const bikeDmg = getTrafficCollisionDamage(maxHp, "bicycle");
  const pedDmg = getTrafficCollisionDamage(maxHp, "pedestrian");
  const playerDmg = getTrafficCollisionDamage(maxHp, "player");

  assert.equal(carDmg, 300);
  assert.equal(truckDmg, 300);
  assert.ok(carDmg > motoDmg && motoDmg > bikeDmg && bikeDmg > pedDmg && pedDmg > 0);
  assert.equal(playerDmg, 0);

  // Solo CombatStatsController applies tiered damage and triggers KO at 0 HP
  let now = 10_000;
  const fakeGame = {
    bike: { avatarId: "boy", position: { x: 0, y: 0.25, z: 0 }, motion: { speed: 5 } },
    combat: null,
  };
  const combatStats = new CombatStatsController(fakeGame, { now: () => now });
  combatStats.maxHp = 600;
  combatStats.hp = 600;

  const pedHit = combatStats.applyTrafficCollisionDamage("pedestrian");
  assert.equal(pedHit.damage, pedDmg);
  assert.equal(combatStats.hp, 600 - pedDmg);
  assert.equal(pedHit.ko, false);

  const carHit1 = combatStats.applyTrafficCollisionDamage("car");
  assert.equal(carHit1.damage, 300);
  assert.equal(combatStats.hp, 600 - pedDmg - 300);
  assert.equal(carHit1.ko, false);

  const carHit2 = combatStats.applyTrafficCollisionDamage("car");
  assert.equal(combatStats.hp, 0);
  assert.equal(carHit2.ko, true);
  assert.equal(combatStats.isKoActive(now), true);
});

test("Room.trafficCrash applies authoritative tiered traffic damage and respects cooldown in online mode", () => {
  let now = 50_000;
  const areas = createWorkerAreasMap();
  const room = new Room(areas, { now: () => now });
  const sent = [];
  const player = {
    id: "p1",
    name: "Người Đi Huế",
    avatar: "boy",
    region: "quoc-hoc",
    gameMode: "free-roam",
    x: 350,
    y: 0.25,
    z: -310,
    heading: 0,
    speed: 4,
    lean: 0,
    seq: 1,
    ws: {
      readyState: 1,
      OPEN: 1,
      send(raw) {
        sent.push(JSON.parse(raw));
      },
      close() {},
    },
    send(msg) {
      sent.push(msg);
    },
    accountLevel: 1,
    accountCoins: 0,
    accountCharacters: [{ avatarId: "boy", level: 1, exp: 0, unlocked: true }],
    accountSkills: [],
    accountInventory: [],
    accountEquippedGearByAvatar: {},
    accountQuickSlotsByAvatar: {},
    inventory: { 10: 0, 20: 0, 30: 0, 100: 0 },
  };
  room.players.set("p1", player);
  room.syncPlayerCombatStats(player, { resetHp: true });

  const initialMaxHp = player.maxHp;
  const carRes = room.trafficCrash(player, { actorType: "car" });
  assert.equal(carRes.damage, Math.round(initialMaxHp * 0.5));
  assert.equal(player.hp, initialMaxHp - carRes.damage);
  assert.ok(sent.some((m) => m.type === "combat_hit" && m.kind === "traffic" && m.damage === carRes.damage));
  assert.ok(sent.some((m) => m.type === "stats_sync" && m.reason === "traffic_crash"));

  // Rapid duplicate within cooldown is ignored
  assert.equal(room.trafficCrash(player, { actorType: "car" }), null);

  // After cooldown, scooter deals less than car and drops player to low HP / KO on second hit
  now += 3000;
  const motoRes = room.trafficCrash(player, { actorType: "scooter" });
  assert.ok(motoRes.damage < carRes.damage && motoRes.damage > 0);
  assert.equal(motoRes.ko, false);

  now += 3000;
  const koRes = room.trafficCrash(player, { actorType: "car" });
  assert.equal(player.hp, 0);
  assert.equal(koRes.ko, true);
  assert.ok(now < player.koUntil);
});
