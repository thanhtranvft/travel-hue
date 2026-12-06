import { CombatState, combatPose, footStance, inStrikeCone, sweepMove, COMBAT,meleeReach,strikeContact } from "../src/core/combat/rules.js";
import {effectiveCombatStats,mergeCombatBuff} from '../src/core/progression/combatSkills.js';
import { calculateCombatDamage } from "../src/core/progression/statsCatalog.js";
import { inside, nearestPoint } from "../src/core/shared/geography/geometry.js";
function combatAllowed(p, now, { ignoreStun = false } = {}) {
  return p?.ready && !p.paused && p.send && !p.evicted && footStance(p.stance) && now >= (p.koUntil || 0) && (ignoreStun || now >= (p.stunnedUntil || 0)) && !(p.jumpHeight > 0.03);
}
function combatPath(room, p) {
  const sampler = room.createRoadSampler(p.region);
  return (x, z, y) => {
    if (!sampler) return false;
    const a = sampler.area, point = { x, z };
    if (!room.contains(a.region, x, z)) return false;
    if ((a.combatBuildings || []).some((r) => inside(point, r))) return false;
    if ((a.combatBarriers || []).some((r) => nearestPoint(point, r).distance < 0.3)) return false;
    if (sampler.canPlace(x, z)) return Math.abs(sampler.groundAt(x, z) - y) < 0.65;
    if ((a.riverRings || []).some((r) => inside(point, r))) return false;
    return y < 1.2 && (a.combatParks || []).some((r) => inside(point, r));
  };
}
function handleCombat(room, p, m) {
  const now = room.now();
  if (!combatAllowed(p, now)) return room.send(p, { type: "combat_reject", seq: m.seq, reason: !p.ready ? "NOT_READY" : p.paused ? "PAUSED" : !footStance(p.stance) ? "ACTIVITY" : now < (p.koUntil || 0) ? "KO" : now < (p.stunnedUntil || 0) ? "STUNNED" : p.jumpHeight > 0.03 ? "AIRBORNE" : "UNAVAILABLE" });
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
  const action = p.combatState.request(m.action, m.seq, now, stats, p, canStand, Number.isFinite(m.direction) ? m.direction : p.heading,m.distanceCap);
  if (!action) return room.send(p, { type: "combat_reject", seq: m.seq, reason: "COOLDOWN_OR_SEQUENCE" });
  if (p.stance === "bike") {
    p.stance = "idle";
    p.speed = 0;
  }
  p.jumpHeight = 0;
  p.speed = 0;
  room.publishToRoom(room.roomKeyForPlayer(p), { type: "combat_action", playerId: p.id,avatarId:p.avatar, time: now, action });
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
      const dummy = p.combatDummy;
      const skill=action.skillStats;
      if (!dummy || dummy.region !== p.region || !inStrikeCone({ ...p, heading: action.heading }, dummy,skill?.range||meleeReach(p.avatar,action.combo),skill?(skill.arc||90)*Math.PI/180:COMBAT.arc)) return;
      const path = sweepMove(p, dummy, combatPath(room, p));
      if (Math.hypot(path.x - dummy.x, path.z - dummy.z) > 0.15) return;
      const hit = calculateCombatDamage({ attackerStats: effectiveCombatStats(p.rpgStats,p.combatBuff,now), defenderStats: { def: (dummy.def||0)*(1-(skill?.armorPiercePct||0)/100) }, rawMultiplier: skill?.damageMultiplier||(action.combo === 3 ? 1.2 : 1),isSkill:Boolean(skill) });
      dummy.hp = Math.max(0, dummy.hp - hit.damage);
      dummy.replyAt ||= now + COMBAT.trainingReplyMs;
      const contact=strikeContact(p,dummy);
      room.send(p, { type: "combat_training", dummy: { ...dummy }, hit: { ...hit, x: dummy.x, y: dummy.y, z: dummy.z, contact, combo: action.combo, slowedMs: skill?.enemySlowMs || 0, knockback: skill?.knockback || 0 } });
      room.publishToRoom(room.roomKeyForPlayer(p),{type:'combat_contact',playerId:p.id,actionId:action.id,contact,isCrit:hit.isCrit,combo:action.combo});
      room.addRage(p,8,'combat',{now,forceSync:true});
      p.lastCombatAt = now;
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
  let relocate = null;
  if (stats.dashMeters > 0) {
    const heading = Number.isFinite(options?.heading) ? options.heading : (p.heading || 0);
    const canStand = combatPath(room, p);
    const target = {
      x: (p.x || 0) + Math.sin(heading) * stats.dashMeters,
      z: (p.z || 0) + Math.cos(heading) * stats.dashMeters,
      y: p.y || 0.25,
    };
    const swept = sweepMove({ x: p.x || 0, y: p.y || 0.25, z: p.z || 0 }, target, canStand);
    const landed = Math.hypot(swept.x - (p.x || 0), swept.z - (p.z || 0)) >= 0.15
      ? swept
      : room.safeDashTarget?.(p, stats.dashMeters, heading, false, 0);
    if (landed) {
      p.x = landed.x;
      p.z = landed.z;
      p.heading = heading;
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

  const action = p.combatState.beginSkill(`skill-${ctx.def.id}-${now}`, now, p, stats, ctx.def.id);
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
    p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * stats.healPct / 100));
    room.sendStatsSync(p, "skill_heal");
  }

  const pRoomKey = room.roomKeyForPlayer(p);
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

  p.skillActiveFxType = ctx.def.fxType;
  p.skillActiveFxUntil = now + Math.max(1200, Math.min(durationMs, 9000));
  p.lastCombatAt = now;

  room.send(p, {
    type: "skill_ack",
    rejected: false,
    slot: slotKey,
    resolvedSlot: ctx.slotKey || slotKey,
    skillId: ctx.def.id,
    rank: ctx.rank,
    fxType: ctx.def.fxType,
    cooldownMs: effectiveCdMs,
    durationMs: stats.durationMs || 0,
    rage: Math.round((p.rage || 0) * 10) / 10,
    rageActiveRemainingMs: Math.max(0, (p.skillRageUntil || 0) - now),
    combatBuff: p.combatBuff,
    relocate,
    cooldowns: room.buildClientCooldownSnapshot?.(p, now),
    serverTime: now,
  });
  room.publishToRoom(pRoomKey, {
    type: "combat_action",
    playerId: p.id,
    avatarId: p.avatar,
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
    x: p.x,
    y: p.y,
    z: p.z,
    heading: p.heading || 0,
    durationMs,
    zoneRadius: stats.range || 3.5,
    arc: stats.arc || 90,
    relocate,
  });
  return true;
}
export {
  combatAllowed,
  combatPath,
  handleCombat,
  publicCombat,
  tickCombat
};
