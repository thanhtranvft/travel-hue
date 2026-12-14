import test from "node:test";
import assert from "node:assert/strict";
import { Room } from "../server/Room.js";
import { resolveDuel } from "../server/pvp.js";
import { PROTOCOL_VERSION } from "../src/core/network/protocol.js";
import {
  computeCharacterStats,
  computePvpCharacterStats,
  calculateCombatDamage,
  PVP_RULES,
} from "../src/core/progression/statsCatalog.js";
import { PVP_HEAL_MAX_USES } from "../src/core/progression/itemsCatalog.js";

const testRegion = {
  path: [
    [-80, 0],
    [80, 0],
  ],
  radius: 60,
  extensions: [],
};

function makeAreas() {
  return new Map([
    [
      "quoc-hoc",
      {
        spawn: { x: 0, z: 0, heading: 0 },
        region: testRegion,
        roads: [],
        combatBuildings: [],
        combatBarriers: [],
        riverRings: [],
      },
    ],
  ]);
}

function makeAccountData({
  id,
  name,
  avatar = "boy",
  level = 1,
  coins = 100,
  inventory = [],
  quickSlots = ["heal-lotus-s", "heal-lotus-m", "heal-royal-l", "speed-10"],
  equippedGear = null,
  skills = [],
  talents = null,
} = {}) {
  return {
    account: {
      id,
      displayName: name,
      selectedAvatar: avatar,
      level,
      exp: 0,
      coins,
      bossKills: 0,
      inventory,
      inventoryByAvatar: { [avatar]: inventory },
      equippedGear,
      equippedGearByAvatar: { [avatar]: equippedGear || {} },
      quickSlotsByAvatar: { [avatar]: quickSlots },
      skills,
      talentsByAvatar: talents ? { [avatar]: talents } : {},
      characters: [
        {
          avatarId: avatar,
          level,
          exp: 0,
          coins,
          equippedGear: equippedGear || {},
          inventory,
          quickSlots,
          talents: talents || {},
        },
      ],
    },
  };
}

function joinReadyPlayer(room, { name, avatar = "boy", accountData = null, x = 0, z = 0, heading = 0 } = {}) {
  const messages = [];
  const res = room.join(
    {
      version: PROTOCOL_VERSION,
      name,
      region: "quoc-hoc",
      avatar,
      gameMode: "free-roam",
    },
    (msg) => messages.push(structuredClone(msg)),
    accountData ? { accountData } : undefined,
  );
  assert.ok(res.player, `Expected ${name} to join`);
  res.player.x = x;
  res.player.y = 0;
  res.player.z = z;
  res.player.heading = heading;
  res.player.ready = true;
  res.player.paused = false;
  res.player.stance = "idle";
  res.player.speed = 0;
  res.player.activeAt = room.now();
  res.player.immuneUntil = 0;
  return { player: res.player, messages };
}

test("PvP balanced stats compress Lv.1 vs Lv.99 maxed gap under ~10% while keeping archetype traits", () => {
  const lv1Naked = computePvpCharacterStats({
    avatarId: "boy",
    level: 1,
    skills: [],
    equippedGear: null,
    talents: null,
  });

  const lv99Maxed = computePvpCharacterStats({
    avatarId: "boy",
    level: 99,
    skills: [{ id: "boy_passive", rank: 5 }],
    equippedGear: {
      weapon: "kiem_dong_hoi",
      armor: "giap_ho_ve",
      hat: "non_dong_chinh",
      boots: "hai_lan_hai",
      ring: "nhan_ngoc_hue",
    },
    gearEnhancements: {
      weapon: 10,
      armor: 10,
      hat: 10,
      boots: 10,
      ring: 10,
    },
    talents: {
      nodes: {
        atk_1: 10,
        def_1: 10,
        hp_1: 10,
        pierce_1: 10,
        crit_1: 10,
      },
    },
  });

  const pveLv1 = computeCharacterStats({ avatarId: "boy", level: 1 });
  const pveLv99 = computeCharacterStats({
    avatarId: "boy",
    level: 99,
    skills: [{ id: "boy_passive", rank: 5 }],
    equippedGear: { weapon: "kiem_dong_hoi", armor: "giap_ho_ve" },
    gearEnhancements: { weapon: 10, armor: 10 },
  });

  assert.equal(lv1Naked.isPvpBalanced, true);
  assert.equal(lv99Maxed.isPvpBalanced, true);
  assert.ok(pveLv99.maxHp / pveLv1.maxHp > 3, "PvE gap stays large");
  assert.ok(
    lv99Maxed.maxHp / lv1Naked.maxHp <= 1.12,
    `PvP HP ratio too large: ${lv99Maxed.maxHp}/${lv1Naked.maxHp}`,
  );
  assert.ok(
    lv99Maxed.atk / lv1Naked.atk <= 1.12,
    `PvP ATK ratio too large: ${lv99Maxed.atk}/${lv1Naked.atk}`,
  );
  assert.ok(
    lv99Maxed.def / lv1Naked.def <= 1.12,
    `PvP DEF ratio too large: ${lv99Maxed.def}/${lv1Naked.def}`,
  );
  assert.equal(lv99Maxed.talentBonus.bossDamagePct, 0);
  assert.equal(lv99Maxed.talentBonus.mobDamagePct, 0);

  const buffaloPvp = computePvpCharacterStats({ avatarId: "buffalo", level: 20 });
  const catPvp = computePvpCharacterStats({ avatarId: "cat", level: 20 });
  const scholarPvp = computePvpCharacterStats({ avatarId: "scholar", level: 20 });
  assert.ok(buffaloPvp.maxHp > scholarPvp.maxHp, "Tank keeps higher base HP");
  assert.ok(catPvp.critRate > buffaloPvp.critRate, "Agile keeps higher crit rate");

  const pvpHit = calculateCombatDamage({
    attackerStats: lv99Maxed,
    defenderStats: lv1Naked,
    isSkill: true,
    skillPowerPct: 200,
    critRoll: 0.99,
    isPvp: true,
  });
  const pveHit = calculateCombatDamage({
    attackerStats: pveLv99,
    defenderStats: pveLv1,
    isSkill: true,
    skillPowerPct: 200,
    critRoll: 0.99,
    isPvp: false,
  });
  assert.ok(pvpHit.damage < pveHit.damage, "PvP clamps inflated skill multipliers");
});

test("Room PvP validates proximity, guests vs coins, same account, expiry, decline, and cancel", () => {
  let now = 10_000;
  const room = new Room(makeAreas(), { now: () => now });

  const guestA = joinReadyPlayer(room, { name: "KhachA", x: 0, z: 0 });
  const guestB = joinReadyPlayer(room, { name: "KhachB", x: 20, z: 0 });

  // Too far (> 12m)
  assert.equal(room.pvpChallenge(guestA.player, { targetId: guestB.player.id, wagerCoins: 0 }), false);
  assert.equal(guestA.messages.at(-1)?.reason, "TOO_FAR");

  // Move within 12m, but guest cannot wager > 0 Xu
  guestB.player.x = 6;
  assert.equal(room.pvpChallenge(guestA.player, { targetId: guestB.player.id, wagerCoins: 20 }), false);
  assert.equal(guestA.messages.at(-1)?.reason, "GUEST_NO_WAGER");

  // Account player tests: insufficient coins & same account
  const accRich = joinReadyPlayer(room, {
    name: "Acc1",
    x: 0,
    z: 4,
    accountData: makeAccountData({ id: "acc-1", name: "Acc1", coins: 50 }),
  });
  const accSame = joinReadyPlayer(room, {
    name: "Acc1Clone",
    x: 1,
    z: 4,
  });
  accSame.player.accountId = "acc-1";
  assert.equal(room.pvpChallenge(accRich.player, { targetId: accSame.player.id, wagerCoins: 0 }), false);
  assert.equal(accRich.messages.at(-1)?.reason, "SAME_ACCOUNT");
  accSame.player.accountId = null;

  const accPoor = joinReadyPlayer(room, {
    name: "Acc2",
    x: 3,
    z: 4,
    accountData: makeAccountData({ id: "acc-2", name: "Acc2", coins: 10 }),
  });
  assert.equal(room.pvpChallenge(accRich.player, { targetId: accPoor.player.id, wagerCoins: 20 }), false);
  assert.equal(accRich.messages.at(-1)?.reason, "TARGET_INSUFFICIENT_COINS");

  assert.equal(room.pvpChallenge(accRich.player, { targetId: accPoor.player.id, wagerCoins: 100 }), false);
  assert.equal(accRich.messages.at(-1)?.reason, "INSUFFICIENT_COINS");

  // Friendly 0 Xu invite expires after 15s
  const duelId1 = room.pvpChallenge(guestA.player, { targetId: guestB.player.id, wagerCoins: 0 });
  assert.ok(duelId1);
  assert.equal(guestB.messages.at(-1)?.type, "pvp_invite");
  now += PVP_RULES.inviteTimeoutMs + 50;
  room.snapshot();
  assert.equal(guestA.messages.findLast((m) => m.type === "pvp_result")?.status, "expired");
  assert.equal(guestB.messages.findLast((m) => m.type === "pvp_result")?.status, "expired");

  // Decline & cancel
  const duelId2 = room.pvpChallenge(guestA.player, { targetId: guestB.player.id, wagerCoins: 0 });
  assert.ok(duelId2);
  room.pvpRespond(guestB.player, { duelId: duelId2, accept: false });
  assert.equal(guestA.messages.at(-1)?.status, "declined");
  assert.equal(guestB.messages.at(-1)?.status, "declined");

  const duelId3 = room.pvpChallenge(guestA.player, { targetId: guestB.player.id, wagerCoins: 0 });
  room.pvpRespond(guestA.player, { duelId: duelId3, accept: false });
  assert.equal(guestA.messages.at(-1)?.status, "cancelled");
  assert.equal(guestB.messages.at(-1)?.status, "cancelled");
});

test("Room PvP full duel: escrow, countdown lock, dodge i-frames, combat hits, 2-heal cap, and KO payout", () => {
  let now = 50_000;
  const room = new Room(makeAreas(), { now: () => now });

  const p1Join = joinReadyPlayer(room, {
    name: "CaoThu99",
    avatar: "boy",
    x: 0,
    z: 0,
    heading: 0,
    accountData: makeAccountData({
      id: "acc-high",
      name: "CaoThu99",
      avatar: "boy",
      level: 85,
      coins: 120,
      inventory: [{ itemId: "heal-lotus-s", qty: 5 }],
      equippedGear: { weapon: "kiem_dong_hoi", armor: "giap_ho_ve" },
    }),
  });
  const p2Join = joinReadyPlayer(room, {
    name: "TanThu1",
    avatar: "girl",
    x: 0,
    z: 1.6,
    heading: Math.PI,
    accountData: makeAccountData({
      id: "acc-low",
      name: "TanThu1",
      avatar: "girl",
      level: 1,
      coins: 80,
      inventory: [{ itemId: "heal-lotus-s", qty: 5 }],
    }),
  });

  const p1 = p1Join.player;
  const p2 = p2Join.player;
  const pveMaxHp1 = p1.maxHp;
  const pveMaxHp2 = p2.maxHp;

  const duelId = room.pvpChallenge(p1, { targetId: p2.id, wagerCoins: 50 });
  assert.ok(duelId);
  const duel = room.pvpRespond(p2, { duelId, accept: true });
  assert.ok(duel);

  // Escrow deducted from both immediately
  assert.equal(p1.accountCoins, 70);
  assert.equal(p2.accountCoins, 30);
  assert.equal(p1.pvpDuelId, duelId);
  assert.equal(p2.pvpDuelId, duelId);
  assert.equal(p1.rpgStats.isPvpBalanced, true);
  assert.equal(p2.rpgStats.isPvpBalanced, true);
  assert.ok(p1.maxHp < pveMaxHp1, "High-level PvE HP normalized in PvP");
  assert.ok(p2.maxHp > pveMaxHp2, "Low-level PvE HP boosted to competitive baseline in PvP");

  // Countdown lock blocks attacks & skills
  room.combatAction(p1, { action: "attack", seq: 1, direction: 0 });
  assert.equal(p1Join.messages.at(-1)?.type, "combat_reject");
  assert.equal(p1Join.messages.at(-1)?.reason, "PVP_COUNTDOWN");
  assert.equal(room.useSkill(p1, "active1"), false);
  assert.equal(p1Join.messages.at(-1)?.reason, "PVP_COUNTDOWN");

  // Advance past 3s countdown -> active phase
  now += PVP_RULES.countdownMs + 50;
  room.snapshot();
  assert.equal(duel.phase, "active");

  // Test Shift dodge i-frames: p2 dodges, p1 swings while p2 invulnerableUntil > now -> 0 damage
  room.combatAction(p2, { action: "dodge", seq: 10, direction: Math.PI / 2, distanceCap: 3 });
  assert.equal(p2Join.messages.findLast((m) => m.type === "combat_action")?.action?.kind, "dodge");
  const p2HpBeforeDodgeAttack = p2.hp;
  room.combatAction(p1, { action: "attack", seq: 2, direction: 0 });
  assert.equal(p1Join.messages.findLast((m) => m.type === "combat_action")?.action?.kind, "attack");
  now += 150;
  room.snapshot();
  assert.equal(p2.hp, p2HpBeforeDodgeAttack, "Dodge i-frames evade PvP hit");

  // Bring p2 right in front of p1 after dodge ends & i-frames expire, test melee PvP hit
  now += 1200;
  p2.x = 0;
  p2.z = 1.4;
  p2.hp = p2.maxHp;
  const hpBeforeHit = p2.hp;
  room.combatAction(p1, { action: "attack", seq: 3, direction: 0 });
  now += 300;
  room.snapshot();
  assert.ok(p2.hp < hpBeforeHit, `Expected p2 HP (${p2.hp}) < ${hpBeforeHit} after melee hit`);
  assert.ok(p2Join.messages.some((m) => m.type === "combat_contact" && m.playerId === p1.id));

  // Heal cap: max 2 uses during PvP, 3rd rejected
  p2.hp = Math.max(10, Math.round(p2.maxHp * 0.3));
  assert.equal(room.useQuickItem(p2, { slotIndex: 0 }), true);
  now += 10500;
  p2.hp = Math.max(10, Math.round(p2.maxHp * 0.3));
  assert.equal(room.useQuickItem(p2, { slotIndex: 0 }), true);
  now += 10500;
  p2.hp = Math.max(10, Math.round(p2.maxHp * 0.3));
  assert.equal(room.useQuickItem(p2, { slotIndex: 0 }), false);
  assert.equal(p2Join.messages.findLast((m) => m.type === "quick_item_ack")?.reason, "PVP_HEAL_LIMIT");
  assert.equal(p2.pvpHealUses, PVP_HEAL_MAX_USES);

  // Lethal blow resolves duel once, pays 2*wager, restores PvE stats + full HP
  now += 1000;
  room.snapshot();
  p2.x = 0;
  p2.z = 1.4;
  p2.lastCombatAt = now;
  p2.lastHpRegenAt = now;
  p2.hp = 1;
  room.combatAction(p1, { action: "attack", seq: 4, direction: 0 });
  now += 300;
  room.snapshot();

  assert.equal(duel.resolved, true);
  assert.equal(p1.accountCoins, 170, "Winner gets 2x50=100 escrow (net +50 from 120)");
  assert.equal(p2.accountCoins, 30, "Loser remains -50");

  // Single-resolution guard cannot pay twice
  assert.equal(resolveDuel(room, duel, { winnerId: p1.id, loserId: p2.id, reason: "ko" }), null);
  assert.equal(p1.accountCoins, 170);

  // PvE stats restored & both healed full
  assert.equal(p1.pvpDuelId, null);
  assert.equal(p2.pvpDuelId, null);
  assert.equal(p1.rpgStats.isPvpBalanced, undefined);
  assert.equal(p1.maxHp, pveMaxHp1);
  assert.equal(p1.hp, p1.maxHp);
  assert.equal(p2.maxHp, pveMaxHp2);
  assert.equal(p2.hp, p2.maxHp);
  assert.equal(p2.koUntil, 0);

  const p1WinResult = p1Join.messages.findLast((m) => m.type === "pvp_result");
  const p2LossResult = p2Join.messages.findLast((m) => m.type === "pvp_result");
  assert.equal(p1WinResult?.status, "win");
  assert.equal(p1WinResult?.netCoins, 50);
  assert.equal(p2LossResult?.status, "loss");
  assert.equal(p2LossResult?.netCoins, -50);
});

test("Room PvP handles ring-out (17m/5s), timeout HP tiebreak, timeout draw refund, forfeit, and disconnect", () => {
  let now = 100_000;
  const room = new Room(makeAreas(), { now: () => now });

  const aJoin = joinReadyPlayer(room, {
    name: "P1",
    x: 0,
    z: 0,
    accountData: makeAccountData({ id: "pvp-a", name: "P1", coins: 100 }),
  });
  const bJoin = joinReadyPlayer(room, {
    name: "P2",
    x: 2,
    z: 0,
    accountData: makeAccountData({ id: "pvp-b", name: "P2", coins: 100 }),
  });
  const a = aJoin.player;
  const b = bJoin.player;

  // 1. Ring-out: b walks beyond 17m for >= 5s -> a wins
  let duelId = room.pvpChallenge(a, { targetId: b.id, wagerCoins: 20 });
  let duel = room.pvpRespond(b, { duelId, accept: true });
  now += PVP_RULES.countdownMs + 100;
  room.snapshot();
  assert.equal(duel.phase, "active");

  b.x = duel.centerX + 20;
  b.z = duel.centerZ;
  room.snapshot(); // marks outsideSince
  assert.equal(duel.resolved, false);

  now += PVP_RULES.ringOutGraceMs + 50;
  room.snapshot();
  assert.equal(duel.resolved, true);
  assert.equal(a.accountCoins, 120);
  assert.equal(b.accountCoins, 80);
  assert.equal(aJoin.messages.findLast((m) => m.type === "pvp_result")?.reason, "ring_out");

  // 2. Timeout draw (equal HP%) refunds coins cleanly
  a.x = 0; a.z = 0; b.x = 2; b.z = 0;
  duelId = room.pvpChallenge(a, { targetId: b.id, wagerCoins: 20 });
  duel = room.pvpRespond(b, { duelId, accept: true });
  now += PVP_RULES.countdownMs + PVP_RULES.matchDurationMs + 100;
  room.snapshot();
  assert.equal(duel.resolved, true);
  assert.equal(a.accountCoins, 120);
  assert.equal(b.accountCoins, 80);
  const drawMsg = aJoin.messages.findLast((m) => m.type === "pvp_result");
  assert.equal(drawMsg?.status, "draw");
  assert.equal(drawMsg?.reason, "timeout_draw");

  // 3. Timeout higher HP% wins
  duelId = room.pvpChallenge(a, { targetId: b.id, wagerCoins: 20 });
  duel = room.pvpRespond(b, { duelId, accept: true });
  now += PVP_RULES.countdownMs + 100;
  room.snapshot();
  a.hp = Math.round(a.maxHp * 0.4);
  b.hp = Math.round(b.maxHp * 0.9);
  now += PVP_RULES.matchDurationMs;
  room.snapshot();
  assert.equal(duel.resolved, true);
  assert.equal(a.accountCoins, 100);
  assert.equal(b.accountCoins, 100);
  assert.equal(bJoin.messages.findLast((m) => m.type === "pvp_result")?.status, "win");
  assert.equal(bJoin.messages.findLast((m) => m.type === "pvp_result")?.reason, "timeout_hp");

  // 4. Forfeit
  duelId = room.pvpChallenge(a, { targetId: b.id, wagerCoins: 20 });
  duel = room.pvpRespond(b, { duelId, accept: true });
  assert.equal(room.pvpForfeit(a, { duelId }), true);
  assert.equal(duel.resolved, true);
  assert.equal(a.accountCoins, 80);
  assert.equal(b.accountCoins, 120);
  assert.equal(bJoin.messages.findLast((m) => m.type === "pvp_result")?.reason, "forfeit");

  // 5. Intentional disconnect during duel awards win to opponent
  duelId = room.pvpChallenge(a, { targetId: b.id, wagerCoins: 20 });
  duel = room.pvpRespond(b, { duelId, accept: true });
  room.disconnect(b, true);
  assert.equal(duel.resolved, true);
  assert.equal(a.accountCoins, 100);
  assert.equal(b.accountCoins, 100);
  assert.equal(aJoin.messages.findLast((m) => m.type === "pvp_result")?.status, "win");
  assert.equal(aJoin.messages.findLast((m) => m.type === "pvp_result")?.reason, "disconnect");
});
