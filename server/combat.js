import { CombatState, combatPose, footStance, inStrikeCone, sweepMove, COMBAT, meleeReach, resolveRangedAimTarget, strikeContact } from "../src/core/combat/rules.js";
import {effectiveCombatStats,mergeCombatBuff} from '../src/core/progression/combatSkills.js';
import { calculateCombatDamage } from "../src/core/progression/statsCatalog.js";
import { insideBoxed, lineHits, polyBox, polyHits } from "../src/core/shared/geography/geometry.js";
import { buildRegionMonsterSpawns } from "../src/core/combat/monsterSpawns.js";
import {
  BOSS_RESPAWN_MS,
  getMonsterSpec,
  MONSTER_RESPAWN_MS,
  rollMonsterLoot,
  scaleMonsterExpByPlayerLevel,
} from "../src/core/combat/monstersCatalog.js";
import { MonsterWorldSim } from "../src/core/combat/monsterAI.js";
import { carriagewayWithin } from "../src/core/world/streetPlacement.js";
import { isFootway, roadWidth } from "../src/core/world/roadProfile.js";
import { DEFAULT_GAME_MODE_ID } from "../src/modules/game-modes/serverRegistry.js";

const COMBAT_GRID_CELL = 64;

function indexItemsInGrid(items, getBounds) {
  const grid = new Map();
  if (!Array.isArray(items) || items.length === 0) return grid;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const b = getBounds(item);
    if (!b) continue;
    const gx0 = Math.floor(b.minX / COMBAT_GRID_CELL);
    const gx1 = Math.floor(b.maxX / COMBAT_GRID_CELL);
    const gz0 = Math.floor(b.minZ / COMBAT_GRID_CELL);
    const gz1 = Math.floor(b.maxZ / COMBAT_GRID_CELL);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const key = `${gx},${gz}`;
        let cell = grid.get(key);
        if (!cell) {
          cell = [];
          grid.set(key, cell);
        }
        cell.push(item);
      }
    }
  }
  return grid;
}

function getAreaCombatSpatial(a) {
  if (!a) return null;
  if (a._combatSpatial) return a._combatSpatial;
  const buildingGrid = indexItemsInGrid(a.combatBuildings, (r) => {
    const b = polyBox(r);
    return b ? { minX: b.minX - 1, maxX: b.maxX + 1, minZ: b.minZ - 1, maxZ: b.maxZ + 1 } : null;
  });
  const barrierGrid = indexItemsInGrid(a.combatBarriers, (r) => {
    const b = polyBox(r);
    return b ? { minX: b.minX - 1, maxX: b.maxX + 1, minZ: b.minZ - 1, maxZ: b.maxZ + 1 } : null;
  });
  const roadGrid = indexItemsInGrid(a.roads, (road) => {
    if (!road?.points?.length || isFootway(road)) return null;
    const b = polyBox(road.points);
    if (!b) return null;
    const pad = roadWidth(road) * 0.5 + 2;
    return { minX: b.minX - pad, maxX: b.maxX + pad, minZ: b.minZ - pad, maxZ: b.maxZ + pad };
  });
  a._combatSpatial = { buildingGrid, barrierGrid, roadGrid };
  return a._combatSpatial;
}

function combatAllowed(p, now, { ignoreStun = false } = {}) {
  return p?.ready && !p.paused && p.send && !p.evicted && footStance(p.stance) && now >= (p.koUntil || 0) && !(p.pvpCountdownUntil && now < p.pvpCountdownUntil) && (ignoreStun || now >= (p.stunnedUntil || 0)) && !(p.jumpHeight > 0.03);
}

function hasClearStrikeLine(from, to, canStand) {
  if (typeof canStand !== "function") return true;
  const dist = Math.hypot((to.x || 0) - (from.x || 0), (to.z || 0) - (from.z || 0));
  const stopMargin = Math.max(0.15, (Number(to.radius) || 0.35) * 0.75);
  const maxCheck = Math.max(0, dist - stopMargin);
  if (maxCheck <= 0.05) return true;
  const steps = Math.max(1, Math.ceil(maxCheck / 0.14));
  const y = Number(from.y) || 0.25;
  for (let i = 1; i <= steps; i++) {
    const u = (i / steps) * (maxCheck / dist);
    const px = from.x + (to.x - from.x) * u;
    const pz = from.z + (to.z - from.z) * u;
    if (!canStand(px, pz, y)) return false;
  }
  return true;
}
function combatPath(room, p) {
  const sampler = room.createRoadSampler(p.region);
  const spatial = sampler ? getAreaCombatSpatial(sampler.area) : null;
  return (x, z, y) => {
    if (!sampler) return false;
    const a = sampler.area, point = { x, z };
    if (!room.contains(a.region, x, z)) return false;
    const key = `${Math.floor(x / COMBAT_GRID_CELL)},${Math.floor(z / COMBAT_GRID_CELL)}`;
    const nearBldgs = spatial.buildingGrid.get(key);
    if (nearBldgs && nearBldgs.some((r) => insideBoxed(point, r))) return false;
    const nearBars = spatial.barrierGrid.get(key);
    if (nearBars && nearBars.some((r) => lineHits(point, r, 0.3))) return false;
    if (sampler.canPlace(x, z)) return Math.abs(sampler.groundAt(x, z) - y) < 0.65;
    if ((a.riverRings || []).some((r) => insideBoxed(point, r))) return false;
    return y < 1.2;
  };
}
function monsterStandPath(room, regionId) {
  const sampler = room.createRoadSampler(regionId);
  const spatial = sampler ? getAreaCombatSpatial(sampler.area) : null;
  return (x, z, y) => {
    if (!sampler) return false;
    const a = sampler.area, point = { x, z };
    if (!room.contains(a.region, x, z)) return false;
    const key = `${Math.floor(x / COMBAT_GRID_CELL)},${Math.floor(z / COMBAT_GRID_CELL)}`;
    const nearBldgs = spatial.buildingGrid.get(key);
    if (nearBldgs && nearBldgs.some((r) => polyHits(point, r, 0.55))) return false;
    const nearBars = spatial.barrierGrid.get(key);
    if (nearBars && nearBars.some((r) => lineHits(point, r, 0.45))) return false;
    if ((a.riverRings || []).some((r) => polyHits(point, r, 1.0))) return false;
    const nearRoads = spatial.roadGrid.get(key);
    if (nearRoads && nearRoads.length > 0 && carriagewayWithin(point, nearRoads, 0.75)) return false;
    return y < 1.1;
  };
}
function ensureRoomMonsters(room, roomKey, regionId, gameMode = DEFAULT_GAME_MODE_ID) {
  if ((gameMode || DEFAULT_GAME_MODE_ID) !== "free-roam") return null;
  let sim = room.roomMonsters?.get(roomKey);
  if (sim) return sim;
  const area = room.areas.get(regionId);
  if (!area) return null;
  const sampler = room.createRoadSampler(regionId);
  const spawns = buildRegionMonsterSpawns(area, {
    groundAt: (x, z) => (sampler ? sampler.groundAt(x, z) : 0.25),
  });
  sim = new MonsterWorldSim(spawns, { now: room.now() });
  sim.regionId = regionId;
  sim.lastTickAt = room.now();
  room.roomMonsters?.set(roomKey, sim);
  return sim;
}
function tickRoomMonsters(room, now) {
  if (!room.roomMonsters) return;
  for (const [roomKey, sim] of room.roomMonsters.entries()) {
    const playersInRoom = room
      .roomPlayers(roomKey)
      .filter((p) => p.send && !p.evicted);
    if (!playersInRoom.length) {
      sim.lastTickAt = now;
      continue;
    }
    const dtSec = Math.max(0.01, Math.min(0.25, (now - (sim.lastTickAt || now)) / 1000));
    sim.lastTickAt = now;
    const sampler = room.createRoadSampler(sim.regionId);
    const canStand = monsterStandPath(room, sim.regionId);
    const groundAt = sampler ? (x, z) => Math.min(0.95, sampler.groundAt(x, z)) : null;
    sim.tick(now, dtSec, playersInRoom, {
      canStand,
      groundAt,
      onHitPlayer: (targetPlayer, mob, atkSpec) => {
        room.applyDamageToPlayer(targetPlayer, {
          attackerStats: { atk: mob.atk, critRate: 0, critDmg: 150 },
          rawMultiplier: atkSpec?.multiplier || 1,
          allowCrit: false,
          attackerName: mob.name,
          attackerId: mob.id,
          kind: "pve",
          respectShield: true,
          knockback: true,
          isBossAttacker: Boolean(mob.isBoss),
          isMonsterAttacker: true,
        });
      },
    });
  }
}
function gatherCombatTargetsForPlayer(room, p, sim) {
  const targets = [];
  const pvpOpp = room.getActivePvpOpponent?.(p, room.now());
  if (pvpOpp && (pvpOpp.hp || 0) > 0) {
    targets.push({
      id: pvpOpp.id,
      x: pvpOpp.x,
      y: pvpOpp.y,
      z: pvpOpp.z,
      hp: pvpOpp.hp,
      radius: 0.45,
      hitHeight: 0.85,
      isPvpOpponent: true,
    });
  }
  if (sim?.monsters) {
    for (const mob of sim.monsters) {
      if (mob && mob.alive !== false && (mob.hp || 0) > 0) {
        targets.push(mob);
      }
    }
  }
  if (p.combatDummy && p.combatDummy.region === p.region && (p.combatDummy.hp || 0) > 0) {
    targets.push(p.combatDummy);
  }
  return targets;
}

function validateClientTargetPoint(p, rawPoint, maxRange, canStand) {
  if (!rawPoint || !Number.isFinite(rawPoint.x) || !Number.isFinite(rawPoint.z)) {
    return null;
  }
  const dx = rawPoint.x - (p.x || 0);
  const dz = rawPoint.z - (p.z || 0);
  const dist = Math.hypot(dx, dz);
  if (dist <= 0.1 || dist > maxRange + 2.2) return null;
  const targetY = Number.isFinite(rawPoint.y) ? rawPoint.y : (p.y || 0.25);
  if (typeof canStand === "function") {
    const end = sweepMove(
      { x: p.x || 0, y: p.y || 0.25, z: p.z || 0 },
      { x: rawPoint.x, y: targetY, z: rawPoint.z },
      canStand,
    );
    if (Math.hypot(end.x - rawPoint.x, end.z - rawPoint.z) > 1.8) {
      return null;
    }
  }
  return { x: rawPoint.x, y: targetY, z: rawPoint.z };
}

function handleCombat(room, p, m) {
  const now = room.now();
  if (!combatAllowed(p, now)) return room.send(p, { type: "combat_reject", seq: m.seq, reason: !p.ready ? "NOT_READY" : p.paused ? "PAUSED" : !footStance(p.stance) ? "ACTIVITY" : now < (p.koUntil || 0) ? "KO" : (p.pvpCountdownUntil && now < p.pvpCountdownUntil) ? "PVP_COUNTDOWN" : now < (p.stunnedUntil || 0) ? "STUNNED" : p.jumpHeight > 0.03 ? "AIRBORNE" : "UNAVAILABLE" });
  p.combatState ||= new CombatState();
  const canStand = combatPath(room, p);
  if (m.action === "training") {
    if (!room.combatTrainingEnabled) return;
    if (now < (p.trainingRequestAt || 0)) return;
    p.trainingRequestAt = now + 1e3;
    const point = sweepMove(p, { x: p.x + Math.sin(p.heading) * 1.25, z: p.z + Math.cos(p.heading) * 1.25 }, canStand);
    if (Math.hypot(point.x - p.x, point.z - p.z) < 1) return;
    p.combatDummy = { ...point, maxHp: p.maxHp, hp: p.maxHp, region: p.region };
    room.send(p, { type: "combat_training", dummy: p.combatDummy });
    return;
  }
  const stats = p.rpgStats || room.syncPlayerCombatStats(p);
  const baseHeading = Number.isFinite(m.direction) ? m.direction : p.heading;
  const action = p.combatState.request(m.action, m.seq, now, stats, p, canStand, baseHeading, m.distanceCap);
  if (!action) return room.send(p, { type: "combat_reject", seq: m.seq, reason: "COOLDOWN_OR_SEQUENCE" });
  if (action.kind === "attack" && (p.avatar === "scholar" || p.avatar === "ao-dai-woman")) {
    const roomKey = room.roomKeyForPlayer(p);
    const sim = (p.gameMode || DEFAULT_GAME_MODE_ID) === "free-roam" ? room.roomMonsters?.get(roomKey) : null;
    const range = meleeReach(p.avatar, action.combo);
    const targets = gatherCombatTargetsForPlayer(room, p, sim);
    const aim = resolveRangedAimTarget(p, baseHeading, targets, range, COMBAT.arc, canStand);
    const clientPoint = validateClientTargetPoint(p, m.targetPoint, range, canStand);
    if (aim?.target) {
      p.heading = aim.heading;
      action.heading = aim.heading;
      action.targetPoint = aim.targetPoint;
    } else if (clientPoint) {
      const cHeading = Math.atan2(clientPoint.x - (p.x || 0), clientPoint.z - (p.z || 0));
      p.heading = cHeading;
      action.heading = cHeading;
      action.targetPoint = clientPoint;
    } else {
      action.heading = baseHeading;
      action.targetPoint = aim?.targetPoint || null;
    }
    action.rangedCast = true;
  }
  if (p.stance === "bike") {
    p.stance = "idle";
    p.speed = 0;
  }
  p.jumpHeight = 0;
  p.speed = 0;
  const weaponId = p.accountGearByAvatar?.[p.avatar]?.weapon || null;
  room.publishToRoom(room.roomKeyForPlayer(p), { type: "combat_action", playerId: p.id, avatarId: p.avatar, weaponId, time: now, action });
}
function tickCombat(room, now) {
  for (const p of room.players.values()) {
    const state = p.combatState;
    if (!state) continue;
    if (!combatAllowed(p, now)) {
      state.cancel();
      p.combatDummy = null;
      continue;
    }
    const wasDodge = state.action?.kind === "dodge";
    state.tick(now, p, (action) => {
      const pathFn = combatPath(room, p);
      const skill = action.skillStats;
      const isSkillAction = Boolean(skill || action.skillId || action.isSkill);
      const roomKey = room.roomKeyForPlayer(p);
      const dummy = p.combatDummy;
      let dummyHit = false;
      if (dummy && dummy.region === p.region && inStrikeCone({ ...p, heading: action.heading }, dummy, skill?.range || meleeReach(p.avatar, action.combo), skill ? (skill.arc || 90) * Math.PI / 180 : COMBAT.arc)) {
        const path = sweepMove(p, dummy, pathFn);
        if (Math.hypot(path.x - dummy.x, path.z - dummy.z) <= 0.15) {
          dummyHit = true;
          const hit = calculateCombatDamage({ attackerStats: effectiveCombatStats(p.rpgStats, p.combatBuff, now), defenderStats: { def: (dummy.def || 0) * (1 - (skill?.armorPiercePct || 0) / 100) }, rawMultiplier: skill?.damageMultiplier || (action.combo === 3 ? 1.2 : 1), isSkill: Boolean(skill) });
          dummy.hp = Math.max(0, dummy.hp - hit.damage);
          dummy.replyAt ||= now + COMBAT.trainingReplyMs;
          const contact = strikeContact(p, dummy);
          const weaponId = p.accountGearByAvatar?.[p.avatar]?.weapon || null;
          room.send(p, { type: "combat_training", dummy: { ...dummy }, hit: { ...hit, x: dummy.x, y: dummy.y, z: dummy.z, contact, combo: action.combo, weaponId, isSkill: isSkillAction } });
          room.publishToRoom(roomKey, { type: "combat_contact", playerId: p.id, actionId: action.id, contact, isCrit: hit.isCrit, combo: action.combo, weaponId, isSkill: isSkillAction });
          room.addRage(p, 8, "combat", { now, forceSync: true });
          p.lastCombatAt = now;
        }
      }

      const sim = (p.gameMode || DEFAULT_GAME_MODE_ID) === "free-roam" ? room.roomMonsters?.get(roomKey) : null;
      if (sim && (isSkillAction || !dummyHit)) {
        const attackerStats = p.rpgStats || room.syncPlayerCombatStats(p);
        const weaponId = p.accountGearByAvatar?.[p.avatar]?.weapon || null;
        const isSkill = Boolean(skill || action.skillId || action.isSkill);
        sim.applyPlayerAttack(p, action, attackerStats, p.combatBuff, now, pathFn, {
          onHit: (_mob, hitInfo) => {
            room.publishToRoom(roomKey, { type: "monster_hit", ...hitInfo, weaponId, isSkill });
            room.publishToRoom(roomKey, {
              type: "combat_contact",
              playerId: p.id,
              actionId: action.id,
              contact: hitInfo.contact,
              isCrit: hitInfo.isCrit,
              combo: action.combo || 1,
              weaponId,
              isSkill,
            });
            room.addRage(p, action.skillId ? 5 : 8, "combat", { now, forceSync: true });
            p.lastCombatAt = now;
          },
          onDefeated: (mob, rewards) => {
            const spec = getMonsterSpec(mob.kind);
            for (const reward of rewards) {
              const contributor = room.players.get(reward.playerId);
              if (!contributor || contributor.evicted) continue;
              if (room.roomKeyForPlayer(contributor) !== roomKey) continue;
              const scaledExp = scaleMonsterExpByPlayerLevel(
                reward.exp,
                contributor.accountLevel || 1,
                mob.level || spec.level || 1,
                { isBoss: Boolean(mob.isBoss) },
              );
              reward.exp = scaledExp;
              const rawDmg = mob.damageByPlayer?.get(contributor.id) || 0;
              const lootEligible =
                !mob.isBoss ||
                rewards.length === 1 ||
                reward.share >= 0.05 ||
                rawDmg >= 150;
              room.grantProgression(contributor, {
                exp: scaledExp,
                coins: reward.coins,
                source: mob.isBoss ? "boss" : "monster",
                label: mob.name,
                bossKillCounted: Boolean(mob.isBoss && lootEligible),
                flushImmediate: mob.isBoss,
              });
              const mobRageGain = mob.rageGain ?? spec.rageGain ?? 10;
              room.addRage(
                contributor,
                mob.isBoss ? mobRageGain : Math.round(mobRageGain * 0.5),
                "monster",
                { now, forceSync: true },
              );
              if (lootEligible) {
                const drops = rollMonsterLoot(spec, Math.random, {
                  level: mob.level,
                  avatarId: contributor.avatar,
                });
                if (drops.length > 0) {
                  room.grantMonsterLoot?.(contributor, mob, drops);
                }
              }
            }
            room.publishToRoom(roomKey, {
              type: "monster_defeated",
              monsterId: mob.id,
              kind: mob.kind,
              name: mob.name,
              isBoss: mob.isBoss,
              x: mob.x,
              y: mob.y,
              z: mob.z,
              respawnMs: mob.respawnMs || (mob.isBoss ? BOSS_RESPAWN_MS : MONSTER_RESPAWN_MS),
              respawnRemainingMs: Math.max(0, (mob.respawnAt || 0) - now),
              rewards,
            });
          },
        });
      }

      const pvpOpp = room.getActivePvpOpponent?.(p, now);
      if (pvpOpp && !pvpOpp.evicted && now >= (pvpOpp.koUntil || 0)) {
        action.hitIds ||= new Set();
        const pvpTargetKey = `pvp:${pvpOpp.id}`;
        if (!action.hitIds.has(pvpTargetKey)) {
          const attackHeading = Number.isFinite(action.heading) ? action.heading : p.heading || 0;
          const range = skill?.range || action.range || meleeReach(p.avatar, action.combo || 1);
          const arc = skill ? ((skill.arc || 90) * Math.PI) / 180 : COMBAT.arc;
          const targetPoint = action.targetPoint || skill?.targetPoint || null;
          const aoeRadius = Number(action.aoeRadius || skill?.aoeRadius) || 0;
          const oppTarget = {
            id: pvpOpp.id,
            x: pvpOpp.x,
            y: pvpOpp.y || 0,
            z: pvpOpp.z,
            radius: 0.45,
            hitHeight: 0.85,
          };
          const inCone = inStrikeCone(
            { x: p.x, y: p.y || 0, z: p.z, heading: attackHeading },
            oppTarget,
            range,
            arc,
          );
          const inDestAoe =
            !inCone &&
            aoeRadius > 0 &&
            targetPoint &&
            Number.isFinite(targetPoint.x) &&
            Number.isFinite(targetPoint.z) &&
            Math.hypot(oppTarget.x - p.x, oppTarget.z - p.z) <= range + 2.0 &&
            Math.hypot(oppTarget.x - targetPoint.x, oppTarget.z - targetPoint.z) <= aoeRadius + oppTarget.radius &&
            Math.abs((oppTarget.y || 0) - (p.y || 0)) < 1.35;
          if ((inCone || inDestAoe) && hasClearStrikeLine(p, oppTarget, pathFn)) {
            action.hitIds.add(pvpTargetKey);
            const attackerStats = p.rpgStats || room.syncPlayerCombatStats(p);
            const effectiveAttacker = effectiveCombatStats(attackerStats, p.combatBuff, now);
            const weaponId = p.accountGearByAvatar?.[p.avatar]?.weapon || null;
            const hit = room.applyDamageToPlayer(pvpOpp, {
              attackerStats: effectiveAttacker,
              attackerName: p.name,
              attackerId: p.id,
              rawMultiplier: skill?.damageMultiplier || (action.combo === 3 ? 1.2 : 1),
              isSkill: Boolean(skill),
              skillPowerPct: skill?.skillPowerPct || 0,
              kind: "pvp",
              respectShield: true,
              knockback: Boolean(!skill || (skill.knockback ?? 1) > 0),
              isPvp: true,
            });
            if (hit && !hit.ignored) {
              if ((skill?.enemySlowMs || 0) > 0 && (pvpOpp.skillSlowImmuneUntil || 0) <= now) {
                const tenacityMult = 1 - Math.min(25, pvpOpp.rpgStats?.talentBonus?.tenacityPct || 0) / 100;
                pvpOpp.slowedUntil = Math.max(
                  pvpOpp.slowedUntil || 0,
                  now + Math.max(150, Math.round(skill.enemySlowMs * tenacityMult)),
                );
              }
              room.publishToRoom(roomKey, {
                type: "combat_contact",
                playerId: p.id,
                actionId: action.id,
                contact: strikeContact(p, oppTarget),
                isCrit: Boolean(hit.isCrit),
                combo: action.combo || 1,
                weaponId,
                isSkill: isSkillAction,
              });
              room.addRage(p, action.skillId ? 5 : 8, "combat", { now, forceSync: true });
              p.lastCombatAt = now;
              if (hit.ko) {
                room.onPvpPlayerDefeated?.(pvpOpp, p);
              }
            }
          }
        }
      }
    });
    if (wasDodge) {
      const sampler = room.createRoadSampler(p.region);
      if (sampler?.canPlace(p.x, p.z)) p.y = sampler.groundAt(p.x, p.z);
    }
    const d = p.combatDummy;
    if (d?.replyAt && now >= d.replyAt) {
      d.replyAt = 0;
      if (Math.hypot(p.x - d.x, p.z - d.z) < 4) {
        room.applyDamageToPlayer(p, { rawDamage: p.maxHp * 0.06, allowCrit: false, attackerName: "Bia t\u1EADp", kind: "pve", knockback: true });
      }
      if (d.hp <= 0) d.hp = d.maxHp;
      room.send(p, { type: "combat_training", dummy: { ...d } });
    }
  }
}
function publicCombat(p, now) {
  return combatPose(p.combatState?.action, now);
}
export function castCombatSkill(room, p, ctx, now, effectiveCdMs, slotKey = ctx.def.slot, options = {}) {
  p.combatState ||= new CombatState();
  const stats = ctx.stats || {};
  const canStand = combatPath(room, p);
  let relocate = null;
  let castHeading = Number.isFinite(options?.heading) ? options.heading : (p.heading || 0);
  if (stats.dashMeters > 0) {
    const target = {
      x: (p.x || 0) + Math.sin(castHeading) * stats.dashMeters,
      z: (p.z || 0) + Math.cos(castHeading) * stats.dashMeters,
      y: p.y || 0.25,
    };
    const swept = sweepMove({ x: p.x || 0, y: p.y || 0.25, z: p.z || 0 }, target, canStand);
    const landed = Math.hypot(swept.x - (p.x || 0), swept.z - (p.z || 0)) >= 0.15
      ? swept
      : room.safeDashTarget?.(p, stats.dashMeters, castHeading, false, 0);
    if (landed) {
      p.x = landed.x;
      p.z = landed.z;
      p.heading = castHeading;
      p.credit = Math.max(p.credit || 0, stats.dashMeters + 2.5);
      relocate = { x: p.x, z: p.z, heading: p.heading };
    }
  }
  if (p.stance === "bike") {
    p.stance = "idle";
    p.speed = 0;
  }
  p.jumpHeight = 0;
  p.speed = 0;

  const pRoomKey = room.roomKeyForPlayer(p);
  const sim = (p.gameMode || DEFAULT_GAME_MODE_ID) === "free-roam" ? room.roomMonsters?.get(pRoomKey) : null;
  const isRangedSkill =
    !stats.selfAura &&
    (Boolean(stats.rangedCast) || p.avatar === "scholar" || p.avatar === "ao-dai-woman");
  let targetPoint = null;
  if (isRangedSkill) {
    const skillRange = Math.max(3, Number(stats.range) || 12);
    const skillArcRad = ((Number(stats.arc) || 105) * Math.PI) / 180;
    const targets = gatherCombatTargetsForPlayer(room, p, sim);
    const aim = resolveRangedAimTarget(p, castHeading, targets, skillRange, skillArcRad, canStand);
    const clientPoint = validateClientTargetPoint(p, options?.targetPoint, skillRange, canStand);
    if (aim?.target) {
      castHeading = aim.heading;
      p.heading = castHeading;
      targetPoint = aim.targetPoint;
    } else if (clientPoint) {
      castHeading = Math.atan2(clientPoint.x - (p.x || 0), clientPoint.z - (p.z || 0));
      p.heading = castHeading;
      targetPoint = clientPoint;
    } else {
      targetPoint = aim?.targetPoint || null;
    }
  }

  const action = p.combatState.beginSkill(
    `skill-${ctx.def.id}-${now}`,
    now,
    { ...p, heading: castHeading },
    {
      ...stats,
      fxType: ctx.def.fxType,
      animStyle: stats.animStyle,
      martialStyle: stats.martialStyle || ctx.def.martialStyle || "",
      martialFormName: stats.martialFormName || ctx.def.martialFormName || "",
      skillTier: stats.skillTier || ctx.def.skillTier || 1,
      rangedCast: isRangedSkill,
      selfAura: Boolean(stats.selfAura),
      targetPoint,
    },
    ctx.def.id,
  );
  if (!action) return false;

  const durationMs = Math.max(1200, stats.durationMs || 4000);
  p.combatBuff = mergeCombatBuff(p.combatBuff, stats, now);

  if (stats.cleanseHalf) {
    if ((p.stunnedUntil || 0) > now) {
      p.stunnedUntil = now + Math.round((p.stunnedUntil - now) * 0.5);
    }
    if ((p.slowedUntil || 0) > now) {
      p.slowedUntil = now + Math.round((p.slowedUntil - now) * 0.5);
    }
  }
  if (stats.cleanseAll || stats.cleanseSelfAndAllies) {
    p.stunnedUntil = 0;
    p.slowedUntil = 0;
  }
  if (stats.shieldHits > 0) {
    p.skillShieldHits = Math.max(p.skillShieldHits || 0, stats.shieldHits);
    p.skillShieldUntil = Math.max(p.skillShieldUntil || 0, now + durationMs);
    p.skillShieldSkillId = ctx.def.id;
  }
  if (stats.slowImmune) {
    p.skillSlowImmuneUntil = Math.max(p.skillSlowImmuneUntil || 0, now + durationMs);
  }
  if (stats.stunImmune) {
    p.skillStunImmuneUntil = Math.max(p.skillStunImmuneUntil || 0, now + durationMs);
  }
  if (stats.healPct > 0) {
    const inPvp = Boolean(room.isPlayerInPvp?.(p, now));
    const cappedHealPct = inPvp ? Math.min(12, stats.healPct) : stats.healPct;
    p.hp = Math.min(p.maxHp, p.hp + Math.round((p.maxHp * cappedHealPct) / 100));
    room.sendStatsSync(p, "skill_heal");
  }

  if (stats.allyRadius > 0) {
    for (const other of room.roomPlayers(pRoomKey, p)) {
      if (!other.send) continue;
      if (Math.hypot((other.x || 0) - (p.x || 0), (other.z || 0) - (p.z || 0)) > stats.allyRadius) {
        continue;
      }
      if (!room.isAllyForSkill(p, other)) continue;
      if (stats.allySpeedPct > 0) {
        room.grantSkillSpeed(other, stats.allySpeedPct, Math.min(4500, durationMs), now);
      }
      if (stats.cleanseSelfAndAllies) {
        other.stunnedUntil = 0;
        other.slowedUntil = 0;
      }
      if (stats.allyHealPct > 0) {
        const healAmt = Math.round((other.maxHp || 150) * stats.allyHealPct / 100);
        other.hp = Math.min(other.maxHp || 150, (other.hp || 0) + healAmt);
        room.sendStatsSync(other, "ally_heal");
      }
    }
  }

  const showCasterAura = Boolean(stats.selfAura || stats.shieldHits > 0 || !isRangedSkill);
  if (showCasterAura) {
    p.skillActiveFxType = ctx.def.fxType;
    p.skillActiveFxUntil = now + Math.max(1200, Math.min(durationMs, 9000));
  }
  p.lastCombatAt = now;

  const destX = Number.isFinite(targetPoint?.x) ? targetPoint.x : p.x;
  const destY = Number.isFinite(targetPoint?.y) ? targetPoint.y : p.y;
  const destZ = Number.isFinite(targetPoint?.z) ? targetPoint.z : p.z;
  const burstRadius = stats.aoeRadius || (isRangedSkill ? 4.2 : stats.range || 3.5);

  room.send(p, {
    type: "skill_ack",
    rejected: false,
    slot: slotKey,
    resolvedSlot: ctx.slotKey || slotKey,
    skillId: ctx.def.id,
    rank: ctx.rank,
    fxType: ctx.def.fxType,
    martialStyle: stats.martialStyle || ctx.def.martialStyle || "",
    martialFormName: stats.martialFormName || ctx.def.martialFormName || "",
    skillTier: stats.skillTier || ctx.def.skillTier || 1,
    cooldownMs: effectiveCdMs,
    durationMs: stats.durationMs || 0,
    rage: Math.round((p.rage || 0) * 10) / 10,
    rageActiveRemainingMs: Math.max(0, (p.skillRageUntil || 0) - now),
    combatBuff: p.combatBuff,
    relocate,
    originX: p.x,
    originY: p.y,
    originZ: p.z,
    destX,
    destY,
    destZ,
    heading: castHeading,
    rangedCast: isRangedSkill,
    selfAura: Boolean(stats.selfAura),
    zoneRadius: burstRadius,
    cooldowns: room.buildClientCooldownSnapshot?.(p, now),
    serverTime: now,
  });
  const weaponId = p.accountGearByAvatar?.[p.avatar]?.weapon || null;
  room.publishToRoom(pRoomKey, {
    type: "combat_action",
    playerId: p.id,
    avatarId: p.avatar,
    weaponId,
    time: now,
    action,
  });
  room.publishToRoom(pRoomKey, {
    type: "skill_fx",
    casterId: p.id,
    avatarId: p.avatar,
    slot: slotKey,
    skillId: ctx.def.id,
    fxType: ctx.def.fxType,
    animStyle: stats.animStyle || "",
    martialStyle: stats.martialStyle || ctx.def.martialStyle || "",
    martialFormName: stats.martialFormName || ctx.def.martialFormName || "",
    skillTier: stats.skillTier || ctx.def.skillTier || 1,
    x: p.x,
    y: p.y,
    z: p.z,
    originX: p.x,
    originY: p.y,
    originZ: p.z,
    destX,
    destY,
    destZ,
    rangedCast: isRangedSkill,
    selfAura: Boolean(stats.selfAura),
    heading: castHeading,
    durationMs,
    zoneRadius: burstRadius,
    arc: stats.arc || 90,
    relocate,
  });
  return true;
}
export {
  combatAllowed,
  combatPath,
  ensureRoomMonsters,
  handleCombat,
  monsterStandPath,
  publicCombat,
  tickCombat,
  tickRoomMonsters,
};
