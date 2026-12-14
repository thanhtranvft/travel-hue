import { calculateCombatDamage } from "../progression/statsCatalog.js";
import { effectiveCombatStats } from "../progression/combatSkills.js";
import {
  COMBAT,
  footStance,
  inStrikeCone,
  meleeReach,
  strikeContact,
  sweepMove,
} from "./rules.js";
import {
  BOSS_RESPAWN_MS,
  computeMonsterRewards,
  getBossAttacksForLevel,
  getMonsterSpec,
  MONSTER_RESPAWN_MS,
  MONSTER_RECOVERY_DELAY_MS,
  scaleMonsterStats,
} from "./monstersCatalog.js";

function distToSegment(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq <= 1e-6) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

function normalizeAngle(rad) {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function hasClearStrikeLine(from, to, canStand) {
  const dist = Math.hypot(to.x - from.x, to.z - from.z);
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

export class MonsterWorldSim {
  constructor(spawns = [], { now = Date.now(), rng = Math.random } = {}) {
    this.rng = rng;
    this._playerMotion = new Map();
    this._byIdMap = new Map();
    this._tickSeq = 0;
    this.bosses = [];
    this._packMembers = new Map();
    this.monsters = (spawns || []).map((sp, index) => {
      const spec = getMonsterSpec(sp.kind);
      const scaled = scaleMonsterStats(spec, sp.level);
      const bossAttacks = spec.isBoss ? getBossAttacksForLevel(spec, scaled.level) : null;
      const mob = {
        id: sp.id || `${spec.kind}-${index + 1}`,
        kind: spec.kind,
        name: spec.name,
        avatarId: spec.avatarId,
        isBoss: Boolean(spec.isBoss),
        level: scaled.level,
        scale: spec.scale,
        radius: spec.radius,
        hitHeight: spec.hitHeight,
        headTopY: spec.headTopY,
        homeX: sp.x,
        homeY: Number.isFinite(sp.y) ? sp.y : 0.25,
        homeZ: sp.z,
        x: sp.x,
        y: Number.isFinite(sp.y) ? sp.y : 0.25,
        z: sp.z,
        heading: Number.isFinite(sp.heading) ? sp.heading : 0,
        speed: 0,
        stance: "idle",
        hp: scaled.maxHp,
        maxHp: scaled.maxHp,
        atk: scaled.atk,
        def: scaled.def,
        expReward: scaled.expReward,
        coinReward: scaled.coinReward,
        rageGain: scaled.rageGain,
        respawnMs: scaled.respawnMs,
        zoneTag: sp.zoneTag || null,
        zoneLabel: sp.zoneLabel || null,
        packId: sp.packId || null,
        canOccupy: sp.canOccupy || null,
        habitatContains: sp.habitatContains || null,
        flankSign: index % 2 === 0 ? 1 : -1,
        detourSide: index % 2 === 0 ? 1 : -1,
        state: "patrol",
        targetId: null,
        patrolTarget: null,
        nextPatrolAt: now + 600 + (index % 5) * 450,
        windupUntil: 0,
        hitAt: 0,
        attackSpec: null,
        telegraph: null,
        lastWindup: null,
        lastSkill: null,
        lastAggro: null,
        cooldownUntil: 0,
        hitUntil: 0,
        attackAnimUntil: 0,
        respawnAt: 0,
        attackIndex: index % 3,
        damageByPlayer: new Map(),
        lastDamagedBy: null,
        lastDamagedAt: null,
        _spec: spec,
        _bossAttacks: bossAttacks,
        _skillCount: bossAttacks ? bossAttacks.length : 0,
        _patrolAccumDt: 0,
      };
      if (mob.isBoss) this.bosses.push(mob);
      if (mob.packId) {
        let pack = this._packMembers.get(mob.packId);
        if (!pack) {
          pack = [];
          this._packMembers.set(mob.packId, pack);
        }
        pack.push(mob);
      }
      return mob;
    });
  }

  getAliveMonsters() {
    return this.monsters.filter((m) => m.state !== "dead" && m.hp > 0);
  }

  getBossSummary() {
    let alive = 0;
    const total = this.bosses.length;
    for (let i = 0; i < total; i++) {
      const m = this.bosses[i];
      if (m.state !== "dead" && m.hp > 0) alive++;
    }
    return { alive, total };
  }

  _canPlayerBeTargeted(p, now) {
    if (!p || p.evicted || p.paused) return false;
    if (p.ready === false) return false;
    if ((p.hp ?? 1) <= 0 || now < (p.koUntil || 0)) return false;
    if (!footStance(p.stance)) return false;
    return Number.isFinite(p.x) && Number.isFinite(p.z);
  }

  _trackPlayers(livePlayers, now) {
    for (const p of livePlayers) {
      const prev = this._playerMotion.get(p.id);
      if (prev && now > prev.at) {
        const dt = Math.max(0.02, (now - prev.at) / 1000);
        const vx = Math.max(-10, Math.min(10, (p.x - prev.x) / dt));
        const vz = Math.max(-10, Math.min(10, (p.z - prev.z) / dt));
        this._playerMotion.set(p.id, { x: p.x, z: p.z, vx, vz, at: now });
      } else if (!prev) {
        this._playerMotion.set(p.id, { x: p.x, z: p.z, vx: 0, vz: 0, at: now });
      }
    }
  }

  _alertPack(sourceMob, targetId, now) {
    if (!targetId) return;
    const baseRadius = sourceMob.isBoss ? 17 : 12;
    const baseRadiusSq = baseRadius * baseRadius;
    const packRadiusSq = 18 * 18;
    const candidates = sourceMob.packId && !sourceMob.isBoss
      ? (this._packMembers.get(sourceMob.packId) || this.monsters)
      : this.monsters;
    for (let i = 0; i < candidates.length; i++) {
      const ally = candidates[i];
      if (ally === sourceMob || ally.state === "dead" || ally.hp <= 0) continue;
      if (ally.state === "windup" || ally.state === "leash" || ally.targetId) continue;
      const samePack = Boolean(sourceMob.packId && ally.packId === sourceMob.packId);
      const dx = ally.x - sourceMob.x;
      const dz = ally.z - sourceMob.z;
      const maxSq = samePack ? packRadiusSq : baseRadiusSq;
      if (dx * dx + dz * dz <= maxSq) {
        ally.targetId = targetId;
        ally.state = "chase";
        ally.lastAggro = { at: now, targetId };
      }
    }
  }

  _selectChaseTarget(mob, spec, livePlayers, byId) {
    let target = mob.targetId ? byId.get(mob.targetId) : null;
    if (target) {
      const dxH = target.x - mob.homeX;
      const dzH = target.z - mob.homeZ;
      const maxH = spec.leashRange + 4;
      if (
        (mob.habitatContains && !mob.canOccupy(target.x, target.z)) ||
        dxH * dxH + dzH * dzH > maxH * maxH
      ) {
        target = null;
        mob.targetId = null;
      }
    }

    const currentDist = target ? Math.hypot(target.x - mob.x, target.z - mob.z) : Infinity;
    let best = target;
    let bestScore = Infinity;
    const maxLeash = spec.leashRange + 2;
    const maxLeashSq = maxLeash * maxLeash;
    const aggroRangeSq = spec.aggroRange * spec.aggroRange;

    for (let i = 0; i < livePlayers.length; i++) {
      const p = livePlayers[i];
      const dxHome = p.x - mob.homeX;
      const dzHome = p.z - mob.homeZ;
      if (dxHome * dxHome + dzHome * dzHome > maxLeashSq) {
        continue;
      }
      const dx = p.x - mob.x;
      const dz = p.z - mob.z;
      const dSq = dx * dx + dz * dz;
      if (dSq > aggroRangeSq && p.id !== mob.targetId) continue;
      if (mob.canOccupy && !mob.canOccupy(p.x, p.z)) continue;
      const d = Math.sqrt(dSq);
      const dealtDmg = mob.damageByPlayer.get(p.id) || 0;
      // Score lower = higher priority: proximity weighted heavily, threat reduces score slightly
      const score = d - Math.min(4.5, dealtDmg / Math.max(40, mob.maxHp * 0.15)) - (p.id === mob.targetId ? 1.8 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = p;
      }
    }

    if (best && (!target || best.id !== target.id)) {
      const bestDist = Math.hypot(best.x - mob.x, best.z - mob.z);
      // Avoid twitchy ping-pong: only switch away from active target if much closer/threatening
      if (!target || bestDist < currentDist * 0.68 || currentDist > spec.aggroRange) {
        target = best;
      }
    }
    return target;
  }

  _moveToward(mob, tx, tz, speed, dtSec, canStand, groundAt = null, { simpleDetour = false } = {}) {
    const dx = tx - mob.x;
    const dz = tz - mob.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.08) {
      mob.speed = 0;
      mob.stance = "idle";
      return true;
    }
    const baseAngle = Math.atan2(dx, dz);
    const diff = normalizeAngle(baseAngle - mob.heading);
    mob.heading = normalizeAngle(mob.heading + diff * Math.min(1, dtSec * 10));
    const stepLen = Math.min(dist, speed * dtSec);
    const standFn = (x,z,y) => (!mob.canOccupy || mob.canOccupy(x,z,y)) && (!canStand || canStand(x,z,y));

    const tryStep = (angle, len = stepLen) => {
      const nx = mob.x + Math.sin(angle) * len;
      const nz = mob.z + Math.cos(angle) * len;
      const moved = sweepMove(
        { x: mob.x, y: mob.y, z: mob.z },
        { x: nx, y: mob.y, z: nz },
        standFn,
      );
      return { moved, d: Math.hypot(moved.x - mob.x, moved.z - mob.z) };
    };

    let best = tryStep(baseAngle);
    // Obstacle sliding & flanking detour when blocked by fences, buildings, or road curbs
    if (!simpleDetour && best.d < stepLen * 0.35) {
      const s = mob.detourSide || 1;
      const offsets = [
        0.55 * s,
        -0.55 * s,
        1.05 * s,
        -1.05 * s,
        1.55 * s,
        -1.55 * s,
        2.1 * s,
      ];
      for (const angOff of offsets) {
        const cand = tryStep(baseAngle + angOff, stepLen);
        if (cand.d > best.d + 0.015) {
          best = cand;
          if (cand.d >= stepLen * 0.6) {
            if (angOff * s < 0) mob.detourSide = -s;
            break;
          }
        }
      }
    }

    mob.x = best.moved.x;
    mob.z = best.moved.z;
    if (typeof groundAt === "function") {
      const gy = groundAt(mob.x, mob.z, mob.y);
      if (Number.isFinite(gy)) mob.y = gy;
    }
    mob.speed = dtSec > 0 ? best.d / dtSec : 0;
    mob.stance = mob.speed >= 2.4 ? "run" : mob.speed >= 0.25 ? "walk" : "idle";
    return best.d < Math.min(0.02, stepLen * 0.45);
  }

  _beginAttack(mob, target, now, livePlayers = []) {
    const spec = mob._spec || (mob._spec = getMonsterSpec(mob.kind));
    const dx = target.x - mob.x;
    const dz = target.z - mob.z;
    const dist = Math.hypot(dx, dz);
    const angleToTarget = Math.atan2(dx, dz);
    const angleDiff = Math.abs(normalizeAngle(angleToTarget - mob.heading));
    if (dist > 0.05) {
      mob.heading = angleToTarget;
    }
    mob.speed = 0;
    mob.stance = "idle";
    mob.state = "windup";

    const bossAttacks = mob.isBoss
      ? (mob._bossAttacks || (mob._bossAttacks = getBossAttacksForLevel(spec, mob.level)))
      : null;
    if (mob.isBoss && Array.isArray(bossAttacks) && bossAttacks.length > 0) {
      let nearbyCount = 0;
      for (let i = 0; i < livePlayers.length; i++) {
        const p = livePlayers[i];
        const pdx = p.x - mob.x;
        const pdz = p.z - mob.z;
        if (pdx * pdx + pdz * pdz <= 27.04) nearbyCount++;
      }
      let attack = bossAttacks[mob.attackIndex % bossAttacks.length];
      if (dist > 4.3) {
        const linePool = bossAttacks.filter((a) => a.shape === "line");
        attack = linePool[mob.attackIndex % Math.max(1, linePool.length)] || attack;
      } else if (nearbyCount >= 2 || angleDiff > Math.PI * 0.48) {
        // Players swarming or circling behind Boss -> trigger 360° Ground Slam!
        attack = bossAttacks.find((a) => a.shape === "circle") || attack;
      } else if (attack.shape === "line" && dist < 2.6) {
        const conePool = bossAttacks.filter((a) => a.shape === "cone");
        attack = conePool[mob.attackIndex % Math.max(1, conePool.length)] || attack;
      }
      mob.attackIndex++;
      const windupMs = Math.max(1100, Math.min(1420, attack.windupMs || 1200));
      mob.attackSpec = attack;
      mob.hitAt = now + windupMs;
      mob.windupUntil = mob.hitAt + 220;
      mob.telegraph = {
        id: attack.id,
        label: attack.label,
        shape: attack.shape,
        x: mob.x,
        y: mob.y,
        z: mob.z,
        heading: mob.heading,
        range: attack.range || 0,
        radius: attack.radius || 0,
        width: attack.width || 0,
        arcDeg: attack.arcDeg || 120,
        startedAt: now,
        hitAt: mob.hitAt,
      };
    } else if (Array.isArray(spec.attacks) && spec.attacks.length > 0) {
      let attack = spec.attacks[mob.attackIndex % spec.attacks.length];
      if (dist > spec.attackRange * 0.95) {
        attack = spec.attacks.find((a) => a.shape === "line") || attack;
      }
      mob.attackIndex++;
      const windupMs = attack.windupMs || spec.attackWindupMs || 440;
      mob.attackSpec = attack;
      mob.hitAt = now + windupMs;
      mob.windupUntil = mob.hitAt + 160;
      mob.telegraph = attack.telegraph
        ? {
            id: attack.id,
            label: attack.label,
            shape: attack.shape,
            x: mob.x,
            y: mob.y,
            z: mob.z,
            heading: mob.heading,
            range: attack.range || 3.8,
            radius: 0,
            width: attack.width || 1.45,
            arcDeg: attack.arcDeg || 115,
            startedAt: now,
            hitAt: mob.hitAt,
          }
        : null;
    } else {
      const windupMs = spec.attackWindupMs || 440;
      mob.attackSpec = {
        id: "melee",
        label: "Cắn xé",
        shape: "cone",
        windupMs,
        range: spec.attackRange,
        arcDeg: 110,
        multiplier: 1,
      };
      mob.hitAt = now + windupMs;
      mob.windupUntil = mob.hitAt + 160;
      mob.telegraph = null;
    }
    mob.lastWindup = {
      id: mob.attackSpec.id,
      label: mob.attackSpec.label,
      at: now,
    };
  }

  _resolveAttack(mob, players, now, { canStand, groundAt, onHitPlayer }) {
    const spec = mob._spec || (mob._spec = getMonsterSpec(mob.kind));
    const atkSpec = mob.attackSpec || { id: "melee", multiplier: 1 };
    mob.attackAnimUntil = now + 380;
    mob.lastSkill = {
      id: atkSpec.id,
      label: atkSpec.label || "Đòn đánh",
      at: now,
      x: mob.x,
      z: mob.z,
      heading: mob.heading,
    };

    if (atkSpec.shape === "line") {
      const from = { x: mob.x, y: mob.y, z: mob.z };
      const lungeDist = atkSpec.range || (mob.isBoss ? 8.5 : 3.4);
      const to = {
        x: mob.x + Math.sin(mob.heading) * lungeDist,
        y: mob.y,
        z: mob.z + Math.cos(mob.heading) * lungeDist,
      };
      const end = sweepMove(from, to, (x,z,y) => (!mob.canOccupy || mob.canOccupy(x,z,y)) && (!canStand || canStand(x,z,y)));
      mob.x = end.x;
      mob.z = end.z;
      if (typeof groundAt === "function") {
        const gy = groundAt(mob.x, mob.z, mob.y);
        if (Number.isFinite(gy)) mob.y = gy;
      }
      const halfWidth = (atkSpec.width || (mob.isBoss ? 2.4 : 1.4)) / 2 + 0.35;
      for (const p of players) {
        if (!this._canPlayerBeTargeted(p, now)) continue;
        if (Math.abs((p.y || 0) - (mob.y || 0)) > 1.4) continue;
        const dSeg = distToSegment(p.x, p.z, from.x, from.z, end.x, end.z);
        if (dSeg <= halfWidth) {
          onHitPlayer?.(p, mob, atkSpec);
        }
      }
    } else if (atkSpec.shape === "circle") {
      const radius = atkSpec.radius || 4.8;
      for (const p of players) {
        if (!this._canPlayerBeTargeted(p, now)) continue;
        if (Math.abs((p.y || 0) - (mob.y || 0)) > 1.5) continue;
        if (Math.hypot(p.x - mob.x, p.z - mob.z) <= radius + 0.35) {
          onHitPlayer?.(p, mob, atkSpec);
        }
      }
    } else {
      const range = atkSpec.range || spec.attackRange;
      const arc = ((atkSpec.arcDeg || 110) * Math.PI) / 180;
      for (const p of players) {
        if (!this._canPlayerBeTargeted(p, now)) continue;
        if (mob.isBoss || p.id === mob.targetId) {
          const hitCheck = inStrikeCone(
            { x: mob.x, y: mob.y, z: mob.z, heading: mob.heading },
            { x: p.x, y: p.y || 0, z: p.z, radius: 0.45 },
            range,
            arc,
          );
          if (hitCheck) {
            onHitPlayer?.(p, mob, atkSpec);
          }
        }
      }
    }

    const enraged = mob.isBoss && mob.hp <= mob.maxHp * 0.45;
    mob.telegraph = null;
    mob.attackSpec = null;
    mob.hitAt = 0;
    const levelCdMult = mob.isBoss
      ? Math.max(0.72, 1 - Math.max(0, (mob.level || 10) - 10) * 0.003)
      : 1;
    const baseCd = Math.round((spec.attackCooldownMs || 2000) * levelCdMult);
    mob.cooldownUntil = now + Math.round(enraged ? baseCd * 0.78 : baseCd);
  }

  tick(
    now,
    dtSec,
    players = [],
    { canStand = null, groundAt = null, onHitPlayer = null } = {},
  ) {
    this._tickSeq = (this._tickSeq + 1) | 0;
    const safeDt = Math.max(0, Math.min(0.25, Number(dtSec) || 0.05));
    const livePlayers = [];
    const byId = this._byIdMap;
    byId.clear();
    if (Array.isArray(players)) {
      for (let i = 0; i < players.length; i++) {
        const p = players[i];
        if (this._canPlayerBeTargeted(p, now)) {
          livePlayers.push(p);
          byId.set(p.id, p);
        }
      }
    }
    this._trackPlayers(livePlayers, now);

    for (let mIdx = 0; mIdx < this.monsters.length; mIdx++) {
      const mob = this.monsters[mIdx];
      const spec = mob._spec || (mob._spec = getMonsterSpec(mob.kind));
      if (mob.state === "dead") {
        if (now >= (mob.respawnAt || 0)) {
          mob.state = "patrol";
          mob.hp = mob.maxHp;
          mob.x = mob.homeX;
          mob.y =
            typeof groundAt === "function"
              ? groundAt(mob.homeX, mob.homeZ, mob.homeY) ?? mob.homeY
              : mob.homeY;
          mob.z = mob.homeZ;
          mob.speed = 0;
          mob.stance = "idle";
          mob.targetId = null;
          mob.patrolTarget = null;
          mob.telegraph = null;
          mob.attackSpec = null;
          mob.lastWindup = null;
          mob.lastSkill = null;
          mob.lastAggro = null;
          mob.hitAt = 0;
          mob.windupUntil = 0;
          mob.hitUntil = 0;
          mob.attackAnimUntil = 0;
          mob.cooldownUntil = 0;
          mob.damageByPlayer.clear();
          mob.lastDamagedBy = null;
          mob.lastDamagedAt = null;
          mob.respawnAt = 0;
          mob.nextPatrolAt = now + 800;
        }
        continue;
      }

      // Returning home or briefly losing a dodging target must not erase damage.
      // All players share this timer; only an actual damaging hit restarts it.
      if (mob.hp < mob.maxHp && mob.lastDamagedAt !== null
        && now - mob.lastDamagedAt >= MONSTER_RECOVERY_DELAY_MS) {
        mob.hp = mob.maxHp;
        mob.damageByPlayer.clear();
        mob.lastDamagedBy = null;
        mob.lastDamagedAt = null;
      }

      if (mob.state === "windup") {
        if (mob.hitAt && now >= mob.hitAt) {
          this._resolveAttack(mob, livePlayers.filter(p => !mob.canOccupy || mob.canOccupy(p.x,p.z)), now, {
            canStand,
            groundAt,
            onHitPlayer,
          });
        }
        if (now >= (mob.windupUntil || 0)) {
          mob.state = "chase";
        }
        continue;
      }

      const homeDx = mob.x - mob.homeX;
      const homeDz = mob.z - mob.homeZ;
      const homeDistSq = homeDx * homeDx + homeDz * homeDz;
      if (homeDistSq > spec.leashRange * spec.leashRange && mob.state !== "leash") {
        mob.state = "leash";
        mob.targetId = null;
      }

      if (mob.state === "leash") {
        this._moveToward(
          mob,
          mob.homeX,
          mob.homeZ,
          spec.speed * 1.2,
          safeDt,
          canStand,
          groundAt,
        );
        const ldx = mob.x - mob.homeX;
        const ldz = mob.z - mob.homeZ;
        if (ldx * ldx + ldz * ldz <= 1.44) {
          mob.state = "patrol";
          mob.speed = 0;
          mob.stance = "idle";
          mob.nextPatrolAt = now + 1000;
        }
        continue;
      }

      const prevTargetId = mob.targetId;
      const target = this._selectChaseTarget(mob, spec, livePlayers, byId);
      if (target) {
        mob.targetId = target.id;
        mob.state = "chase";
        if (!prevTargetId) {
          mob.lastAggro = { at: now, targetId: target.id };
          this._alertPack(mob, target.id, now);
        }
      } else {
        mob.targetId = null;
        if (mob.state === "chase") {
          mob.state = "leash";
        }
      }

      if (mob.state === "chase" && target) {
        const dTarget = Math.hypot(target.x - mob.x, target.z - mob.z);
        const enraged = mob.isBoss && mob.hp <= mob.maxHp * 0.45;
        const mobAttacks = mob.isBoss
          ? (mob._bossAttacks || (mob._bossAttacks = getBossAttacksForLevel(spec, mob.level)))
          : spec.attacks;
        const nextAtk = Array.isArray(mobAttacks) && mobAttacks.length > 0
          ? mobAttacks[mob.attackIndex % mobAttacks.length]
          : null;
        const engageDist = mob.isBoss
          ? Math.max(6.4, Math.min(8.2, (nextAtk?.range || nextAtk?.radius || 6.4)))
          : Math.min(spec.attackRange + 1.6, nextAtk?.range || spec.attackRange);
        if (dTarget <= engageDist && now >= (mob.cooldownUntil || 0)) {
          this._beginAttack(mob, target, now, livePlayers);
        } else if (dTarget > spec.attackRange * 0.78) {
          // Lead moving targets smoothly + spread packmates into a flanking surround
          const motion = this._playerMotion.get(target.id);
          const leadSec = dTarget > 2.2 ? Math.min(0.65, dTarget / (spec.speed * 2.2)) : 0;
          let aimX = target.x + (motion?.vx || 0) * leadSec;
          let aimZ = target.z + (motion?.vz || 0) * leadSec;
          if (!mob.isBoss && dTarget > 3.2) {
            const tx = aimX - mob.x;
            const tz = aimZ - mob.z;
            const tLen = Math.max(1, Math.hypot(tx, tz));
            const px = -tz / tLen;
            const pz = tx / tLen;
            aimX += px * (mob.flankSign || 1) * 1.15;
            aimZ += pz * (mob.flankSign || 1) * 1.15;
          }
          this._moveToward(
            mob,
            aimX,
            aimZ,
            spec.speed * (enraged ? 1.18 : 1),
            safeDt,
            canStand,
            groundAt,
          );
        } else {
          mob.heading = Math.atan2(target.x - mob.x, target.z - mob.z);
          mob.speed = 0;
          mob.stance = "idle";
        }
        continue;
      }

      // Patrol (skip ambient collision-heavy wandering when no player is nearby)
      const patrolRadiusSq = mob.isBoss ? 78 * 78 : 56 * 56;
      let anyPlayerNear = false;
      for (let pIdx = 0; pIdx < players.length; pIdx++) {
        const pl = players[pIdx];
        if (!pl || !Number.isFinite(pl.x) || !Number.isFinite(pl.z)) continue;
        const dxp = pl.x - mob.x;
        const dzp = pl.z - mob.z;
        if (dxp * dxp + dzp * dzp <= patrolRadiusSq) {
          anyPlayerNear = true;
          break;
        }
      }
      if (!anyPlayerNear) {
        mob.patrolTarget = null;
        mob._patrolAccumDt = 0;
        mob.speed = 0;
        mob.stance = "idle";
        continue;
      }
      // Stagger off-combat patrol updates (every 4th tick with accumulated dt) to avoid 60Hz pack collision scans
      mob._patrolAccumDt = (mob._patrolAccumDt || 0) + safeDt;
      if (((this._tickSeq + mIdx) & 3) !== 0) {
        continue;
      }
      const patrolDt = Math.min(0.25, mob._patrolAccumDt);
      mob._patrolAccumDt = 0;
      if (mob.patrolTarget) {
        const blocked = this._moveToward(
          mob,
          mob.patrolTarget.x,
          mob.patrolTarget.z,
          spec.patrolSpeed,
          patrolDt,
          canStand,
          groundAt,
          { simpleDetour: true },
        );
        if (
          blocked ||
          Math.hypot(mob.x - mob.patrolTarget.x, mob.z - mob.patrolTarget.z) <= 0.35
        ) {
          mob.patrolTarget = null;
          mob.speed = 0;
          mob.stance = "idle";
          mob.nextPatrolAt = now + 1800 + Math.round(this.rng() * 2200);
        }
      } else {
        mob.speed = 0;
        mob.stance = "idle";
        if (now >= (mob.nextPatrolAt || 0)) {
          const angle = this.rng() * Math.PI * 2;
          const dist = 1.6 + this.rng() * (mob.isBoss ? 2.4 : 3.2);
          const candidate = sweepMove(
            { x: mob.x, y: mob.y, z: mob.z },
            {
              x: mob.homeX + Math.sin(angle) * dist,
              y: mob.y,
              z: mob.homeZ + Math.cos(angle) * dist,
            },
            (x,z,y) => (!mob.canOccupy || mob.canOccupy(x,z,y)) && (!canStand || canStand(x,z,y)),
          );
          if (Math.hypot(candidate.x - mob.x, candidate.z - mob.z) > 0.6) {
            mob.patrolTarget = { x: candidate.x, z: candidate.z };
          } else {
            mob.nextPatrolAt = now + 1500;
          }
        }
      }
    }
  }

  applyPlayerAttack(
    attacker,
    action,
    attackerStats,
    attackerBuff = null,
    now = Date.now(),
    canStand = null,
    { onHit = null, onDefeated = null } = {},
  ) {
    if (!attacker || !action) return [];
    action.hitIds ||= new Set();
    const skill = action.skillStats;
    const isBasicAttack = !skill && !action.isSkill && !action.skillId;
    if (isBasicAttack && action.hitIds.size > 0) {
      return [];
    }
    const attackHeading = Number.isFinite(action.heading)
      ? action.heading
      : attacker.heading || 0;
    const range = skill?.range || action.range || meleeReach(attacker.avatar || attacker.avatarId, action.combo || 1);
    const arc = skill ? ((skill.arc || 90) * Math.PI) / 180 : COMBAT.arc;
    const targetPoint = action.targetPoint || skill?.targetPoint || null;
    const aoeRadius = Number(action.aoeRadius || skill?.aoeRadius) || 0;
    const effectiveAttacker = effectiveCombatStats(attackerStats, attackerBuff, now);
    const hits = [];

    const eligibleMobs = [];
    for (const mob of this.monsters) {
      if (mob.state === "dead" || mob.hp <= 0) continue;
      if (action.hitIds.has(mob.id)) continue;
      const inCone = inStrikeCone(
        {
          x: attacker.x,
          y: attacker.y || 0,
          z: attacker.z,
          heading: attackHeading,
        },
        mob,
        range,
        arc,
      );
      const inDestAoe =
        !inCone &&
        aoeRadius > 0 &&
        targetPoint &&
        Number.isFinite(targetPoint.x) &&
        Number.isFinite(targetPoint.z) &&
        Math.hypot(mob.x - attacker.x, mob.z - attacker.z) <= range + 2.0 &&
        Math.hypot(mob.x - targetPoint.x, mob.z - targetPoint.z) <=
          aoeRadius + Math.max(0.35, Math.min(1.6, Number(mob.radius) || 0.35)) &&
        Math.abs((mob.y || 0) - (attacker.y || 0)) < 1.35;
      if (!inCone && !inDestAoe) {
        continue;
      }
      if (typeof canStand === "function") {
        if (!hasClearStrikeLine(attacker, mob, canStand)) {
          continue;
        }
      }
      eligibleMobs.push(mob);
    }

    let targetsToHit = eligibleMobs;
    if (isBasicAttack && eligibleMobs.length > 1) {
      const fx = Math.sin(attackHeading);
      const fz = Math.cos(attackHeading);
      const hasAimPoint =
        targetPoint &&
        Number.isFinite(targetPoint.x) &&
        Number.isFinite(targetPoint.z);
      let bestMob = eligibleMobs[0];
      let bestScore = Infinity;
      for (const mob of eligibleMobs) {
        const dx = mob.x - attacker.x;
        const dz = mob.z - attacker.z;
        const dist = Math.hypot(dx, dz);
        const cosDelta = dist < 0.01 ? 1 : (dx * fx + dz * fz) / dist;
        const aimDist = hasAimPoint
          ? Math.hypot(mob.x - targetPoint.x, mob.z - targetPoint.z)
          : 0;
        const score = hasAimPoint
          ? aimDist * 2.0 + dist * 0.25 + (1 - cosDelta) * 1.5
          : dist + (1 - cosDelta) * 3.0;
        if (score < bestScore) {
          bestScore = score;
          bestMob = mob;
        }
      }
      targetsToHit = [bestMob];
    }

    for (const mob of targetsToHit) {
      action.hitIds.add(mob.id);
      const result = calculateCombatDamage({
        attackerStats: effectiveAttacker,
        defenderStats: {
          def: (mob.def || 0) * (1 - (skill?.armorPiercePct || 0) / 100),
        },
        rawMultiplier: skill?.damageMultiplier || (action.combo === 3 ? 1.2 : 1),
        isSkill: Boolean(skill),
        isBossTarget: Boolean(mob.isBoss),
        isMobTarget: !mob.isBoss,
      });

      const appliedDmg = Math.min(mob.hp, result.damage);
      mob.hp = Math.max(0, mob.hp - result.damage);
      mob.hitUntil = now + COMBAT.hitMs;
      mob.lastDamagedBy = attacker.id;
      if (appliedDmg > 0) {
        mob.lastDamagedAt = now;
        mob.damageByPlayer.set(
          attacker.id,
          (mob.damageByPlayer.get(attacker.id) || 0) + appliedDmg,
        );
      }
      if (!mob.targetId && mob.state !== "windup") {
        mob.targetId = attacker.id;
        mob.state = "chase";
        mob.lastAggro = { at: now, targetId: attacker.id };
      }
      this._alertPack(mob, attacker.id, now);

      const contact = strikeContact(attacker, mob);
      const killed = mob.hp <= 0;
      const hitInfo = {
        monsterId: mob.id,
        kind: mob.kind,
        name: mob.name,
        isBoss: mob.isBoss,
        attackerId: attacker.id,
        damage: result.damage,
        isCrit: result.isCrit,
        hp: mob.hp,
        maxHp: mob.maxHp,
        killed,
        combo: action.combo || 1,
        contact,
        x: mob.x,
        y: mob.y,
        z: mob.z,
      };
      hits.push(hitInfo);
      onHit?.(mob, hitInfo);

      if (killed) {
        const rewards = computeMonsterRewards(mob.damageByPlayer, {
          expReward: mob.expReward ?? 28,
          coinReward: mob.coinReward ?? 6,
          isBoss: mob.isBoss,
          fallbackPlayerId: attacker.id,
        });
        mob.state = "dead";
        mob.speed = 0;
        mob.stance = "idle";
        mob.targetId = null;
        mob.telegraph = null;
        mob.attackSpec = null;
        mob.hitAt = 0;
        mob.respawnAt = now + (mob.respawnMs || (mob.isBoss ? BOSS_RESPAWN_MS : MONSTER_RESPAWN_MS));
        onDefeated?.(mob, rewards, attacker);
      }
    }
    return hits;
  }

  publicList(
    now = Date.now(),
    { near = null, radius = 0, includeBosses = true } = {},
  ) {
    const hasFilter =
      near &&
      Number.isFinite(near.x) &&
      Number.isFinite(near.z) &&
      radius > 0;
    const radiusSq = hasFilter ? radius * radius : Infinity;
    const out = [];
    for (let i = 0; i < this.monsters.length; i++) {
      const m = this.monsters[i];
      if (hasFilter && !(includeBosses && m.isBoss)) {
        const dx = m.x - near.x;
        const dz = m.z - near.z;
        const hx = m.homeX - near.x;
        const hz = m.homeZ - near.z;
        if (dx * dx + dz * dz > radiusSq && hx * hx + hz * hz > radiusSq) {
          continue;
        }
      }
      const attacking = now < (m.attackAnimUntil || 0);
      const hit = now < (m.hitUntil || 0);
      const respawnMs = m.respawnMs || (m.isBoss ? BOSS_RESPAWN_MS : MONSTER_RESPAWN_MS);
      const alive = m.state !== "dead" && m.hp > 0;
      const item = {
        id: m.id,
        kind: m.kind,
        name: m.name,
        avatarId: m.avatarId,
        isBoss: m.isBoss,
        level: m.level,
        scale: m.scale,
        radius: m.radius,
        hitHeight: m.hitHeight,
        headTopY: m.headTopY,
        x: Math.round(m.x * 100) / 100,
        y: Math.round(m.y * 100) / 100,
        z: Math.round(m.z * 100) / 100,
        homeX: Math.round(m.homeX * 100) / 100,
        homeZ: Math.round(m.homeZ * 100) / 100,
        heading: Math.round(m.heading * 1000) / 1000,
        speed: Math.round(m.speed * 100) / 100,
        stance: m.stance,
        hp: m.hp,
        maxHp: m.maxHp,
        state: m.state,
        alive,
        attacking,
        hit,
        enraged: m.isBoss && m.hp <= m.maxHp * 0.45,
        zoneTag: m.zoneTag,
        zoneLabel: m.zoneLabel || null,
        packId: m.packId || null,
        respawnMs,
        respawnRemainingMs: alive ? 0 : Math.max(0, (m.respawnAt || 0) - now),
      };
      if (m.isBoss) {
        const bSpec = m._spec || (m._spec = getMonsterSpec(m.kind));
        item.atk = m.atk;
        item.def = m.def;
        item.expReward = m.expReward;
        item.coinReward = m.coinReward;
        item.skillCount = m._skillCount || (m._skillCount = (m._bossAttacks || getBossAttacksForLevel(bSpec, m.level)).length);
      }
      if (m.lastAggro) item.lastAggro = m.lastAggro;
      if (m.lastWindup) item.lastWindup = m.lastWindup;
      if (m.lastSkill) item.lastSkill = m.lastSkill;
      if (m.state === "windup" && m.telegraph) {
        item.telegraph = {
          ...m.telegraph,
          progress: Math.max(
            0,
            Math.min(
              1,
              (now - m.telegraph.startedAt) /
                Math.max(1, m.telegraph.hitAt - m.telegraph.startedAt),
            ),
          ),
        };
      }
      out.push(item);
    }
    return out;
  }

  syncSoloEntries(entries, createEntryFn, now = Date.now()) {
    for (let i = 0; i < this.monsters.length; i++) {
      const m = this.monsters[i];
      let entry = entries.get(m.id);
      if (!entry) {
        entry = createEntryFn(m);
        entries.set(m.id, entry);
      }
      let d = entry.data;
      if (!d || typeof d !== "object") {
        d = { id: m.id, kind: m.kind, name: m.name, avatarId: m.avatarId, isBoss: m.isBoss };
        entry.data = d;
      }
      const alive = m.state !== "dead" && m.hp > 0;
      const respawnMs = m.respawnMs || (m.isBoss ? BOSS_RESPAWN_MS : MONSTER_RESPAWN_MS);
      d.id = m.id;
      d.kind = m.kind;
      d.name = m.name;
      d.avatarId = m.avatarId;
      d.isBoss = m.isBoss;
      d.level = m.level;
      d.scale = m.scale;
      d.radius = m.radius;
      d.hitHeight = m.hitHeight;
      d.headTopY = m.headTopY;
      d.x = m.x;
      d.y = m.y;
      d.z = m.z;
      d.homeX = m.homeX;
      d.homeZ = m.homeZ;
      d.heading = m.heading;
      d.speed = m.speed;
      d.stance = m.stance;
      d.hp = m.hp;
      d.maxHp = m.maxHp;
      d.state = m.state;
      d.alive = alive;
      d.attacking = now < (m.attackAnimUntil || 0);
      d.hit = now < (m.hitUntil || 0);
      d.enraged = m.isBoss && m.hp <= m.maxHp * 0.45;
      d.zoneTag = m.zoneTag;
      d.zoneLabel = m.zoneLabel || null;
      d.packId = m.packId || null;
      d.respawnMs = respawnMs;
      d.respawnRemainingMs = alive ? 0 : Math.max(0, (m.respawnAt || 0) - now);
      if (m.isBoss) {
        d.atk = m.atk;
        d.def = m.def;
        d.expReward = m.expReward;
        d.coinReward = m.coinReward;
        d.skillCount = m._skillCount || 0;
      }
      d.lastAggro = m.lastAggro || null;
      d.lastWindup = m.lastWindup || null;
      d.lastSkill = m.lastSkill || null;
      if (m.state === "windup" && m.telegraph) {
        const prog = Math.max(
          0,
          Math.min(
            1,
            (now - m.telegraph.startedAt) /
              Math.max(1, m.telegraph.hitAt - m.telegraph.startedAt),
          ),
        );
        if (d.telegraph) {
          d.telegraph.id = m.telegraph.id;
          d.telegraph.label = m.telegraph.label;
          d.telegraph.shape = m.telegraph.shape;
          d.telegraph.x = m.telegraph.x;
          d.telegraph.y = m.telegraph.y;
          d.telegraph.z = m.telegraph.z;
          d.telegraph.heading = m.telegraph.heading;
          d.telegraph.range = m.telegraph.range;
          d.telegraph.radius = m.telegraph.radius;
          d.telegraph.width = m.telegraph.width;
          d.telegraph.arcDeg = m.telegraph.arcDeg;
          d.telegraph.progress = prog;
        } else {
          d.telegraph = { ...m.telegraph, progress: prog };
        }
      } else {
        d.telegraph = null;
      }
      entry.respawnUntil = alive ? 0 : (m.respawnAt || 0);
    }
  }
}
