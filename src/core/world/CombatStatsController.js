import { cleanAvatarId, DEFAULT_AVATAR_ID } from "../network/protocol.js";
import {
  calculateCombatDamage,
  computeCharacterStats,
  getTrafficCollisionDamage,
  HP_RULES,
  normalizeTrafficActorType,
} from "../progression/statsCatalog.js";
import { updateOverheadHpBar } from "../vehicle/OverheadHpBar.js";
import {effectiveCombatStats} from '../progression/combatSkills.js';

export class CombatStatsController {
  constructor(game, { now = () => Date.now() } = {}) {
    this.game = game;
    this.now = now;
    this.level = 1;
    this.accountSkills = [];
    this.equippedGearByAvatar = {};
    this.equippedGear = null;
    this.stats = computeCharacterStats({
      avatarId: cleanAvatarId(game?.bike?.avatarId || DEFAULT_AVATAR_ID),
      level: 1,
      skills: [],
      equippedGear: null,
    });
    this.maxHp = this.stats.maxHp;
    this.hp = this.stats.maxHp;
    this.lastCombatAt = 0;
    this.lastRegenTickAt = this.now();
    this._regenCarry = 0;
    this.koUntil = 0;
    this.koKind = null;
    this.noticeEl = null;
    this._noticeBound = false;
  }

  get avatarId() {
    return cleanAvatarId(this.game?.bike?.avatarId || DEFAULT_AVATAR_ID);
  }

  _ensureNoticeEl() {
    if (this._noticeBound || typeof document === "undefined") {
      return this.noticeEl;
    }
    this._noticeBound = true;
    const host =
      document.querySelector("#hud-top-center") ||
      document.querySelector("#app");
    if (!host) return null;
    let el = document.querySelector("#ko-toast");
    if (!el) {
      el = document.createElement("aside");
      el.id = "ko-toast";
      el.hidden = true;
      el.setAttribute("role", "status");
      host.append(el);
    }
    this.noticeEl = el;
    return el;
  }

  recomputeStats({ resetHp = false, healDiff = false, fullHeal = false } = {}) {
    const resolvedGear =
      this.equippedGearByAvatar?.[this.avatarId] || this.equippedGear || null;
    const nextStats = computeCharacterStats({
      avatarId: this.avatarId,
      level: this.level,
      skills: this.accountSkills,
      equippedGear: resolvedGear,
    });
    const prevMaxHp = this.maxHp || nextStats.maxHp;
    this.stats = nextStats;
    this.maxHp = nextStats.maxHp;
    if (resetHp || fullHeal || !Number.isFinite(this.hp)) {
      this.hp = this.maxHp;
      if (fullHeal) {
        this.koUntil = 0;
        this.koKind = null;
        this._regenCarry = 0;
        this._syncKoNotice(this.now());
      }
    } else if (healDiff && this.maxHp > prevMaxHp) {
      this.hp = Math.min(this.maxHp, this.hp + (this.maxHp - prevMaxHp));
    } else {
      this.hp = Math.max(0, Math.min(this.maxHp, Math.round(this.hp)));
    }
    this._syncOverhead();
    return this.stats;
  }

  syncGear(equippedGearOrMap = null) {
    if (
      equippedGearOrMap &&
      typeof equippedGearOrMap === "object" &&
      ("head" in equippedGearOrMap ||
        "armor" in equippedGearOrMap ||
        "weapon" in equippedGearOrMap ||
        "boots" in equippedGearOrMap ||
        "accessory" in equippedGearOrMap)
    ) {
      this.equippedGear = { ...equippedGearOrMap };
      this.equippedGearByAvatar[this.avatarId] = { ...equippedGearOrMap };
    } else if (equippedGearOrMap && typeof equippedGearOrMap === "object") {
      this.equippedGearByAvatar = { ...equippedGearOrMap };
      this.equippedGear = this.equippedGearByAvatar[this.avatarId] || null;
    }
    return this.recomputeStats({ resetHp: false });
  }

  syncProfile(profile = null) {
    if (!profile) {
      this.recomputeStats({ resetHp: false });
      return this.stats;
    }
    const prevLevel = this.level;
    const nextLevel = Math.max(1, Math.floor(Number(profile.level) || 1));
    const leveledUp = Boolean(profile.levelUp || nextLevel > prevLevel);
    this.level = nextLevel;
    if (Array.isArray(profile.skills)) {
      this.accountSkills = [...profile.skills];
    }
    if (profile.equippedGearByAvatar && typeof profile.equippedGearByAvatar === "object") {
      this.equippedGearByAvatar = { ...profile.equippedGearByAvatar };
      this.equippedGear = this.equippedGearByAvatar[this.avatarId] || null;
    } else if (profile.equippedGear && typeof profile.equippedGear === "object") {
      this.equippedGear = { ...profile.equippedGear };
      this.equippedGearByAvatar[this.avatarId] = { ...profile.equippedGear };
    }
    if (profile.stats && typeof profile.stats === "object") {
      this.stats = { ...profile.stats };
      if (Number.isFinite(profile.maxHp)) {
        this.maxHp = Math.max(50, Math.round(profile.maxHp));
      } else if (Number.isFinite(profile.stats.maxHp)) {
        this.maxHp = Math.max(50, Math.round(profile.stats.maxHp));
      }
      if (profile.levelUp) {
        this.hp = this.maxHp;
        this.koUntil = 0;
        this.koKind = null;
        this._regenCarry = 0;
        this._syncKoNotice(this.now());
      } else if (Number.isFinite(profile.hp)) {
        this.hp = Math.max(0, Math.min(this.maxHp, Math.round(profile.hp)));
      }
      if (Number.isFinite(profile.koUntil) && !profile.levelUp) {
        this.koUntil = Math.max(0, profile.koUntil);
      }
      this._syncOverhead();
      return this.stats;
    }
    return this.recomputeStats({
      resetHp: false,
      healDiff: leveledUp,
      fullHeal: leveledUp,
    });
  }

  setAvatar(avatarId = null) {
    const cleanId = avatarId ? cleanAvatarId(avatarId) : this.avatarId;
    this.equippedGear = this.equippedGearByAvatar?.[cleanId] || null;
    this.recomputeStats({ resetHp: false });
  }

  applyServerStatsSync(msg) {
    if (!msg || typeof msg !== "object") return;
    if (msg.stats && typeof msg.stats === "object") {
      this.stats = { ...msg.stats };
      if (Number.isFinite(msg.stats.level)) {
        this.level = Math.max(1, Math.floor(msg.stats.level));
      }
    }
    if (Number.isFinite(msg.maxHp)) {
      this.maxHp = Math.max(50, Math.round(msg.maxHp));
    } else if (Number.isFinite(this.stats?.maxHp)) {
      this.maxHp = Math.max(50, Math.round(this.stats.maxHp));
    }
    if (Number.isFinite(msg.hp)) {
      this.hp = Math.max(0, Math.min(this.maxHp, Math.round(msg.hp)));
    }
    if (Number.isFinite(msg.koRemainingMs)) {
      this.koUntil = msg.koRemainingMs > 0 ? this.now() + msg.koRemainingMs : 0;
    } else if (Number.isFinite(msg.koUntil)) {
      this.koUntil = Math.max(0, msg.koUntil);
    }
    this.koKind = msg.koKind || null;
    if (Number.isFinite(msg.lastCombatAt)) {
      this.lastCombatAt = msg.lastCombatAt;
    }
    this._syncOverhead();
    this._syncKoNotice(this.now());
  }

  applyCombatHit(msg) {
    if (!msg || typeof msg !== "object") return;
    const selfId = this.game?.online?.client?.id;
    if (msg.targetId && selfId && msg.targetId !== selfId) {
      return;
    }
    if (Number.isFinite(msg.maxHp)) {
      this.maxHp = Math.max(50, Math.round(msg.maxHp));
    }
    if (Number.isFinite(msg.hp)) {
      this.hp = Math.max(0, Math.min(this.maxHp, Math.round(msg.hp)));
    }
    this.lastCombatAt = this.now();
    this._regenCarry = 0;
    if (msg.ko) {
      this.koKind = msg.koKind || "pve";
      this.koUntil = Number.isFinite(msg.koUntil) && msg.koUntil > 0
        ? msg.koUntil
        : this.now() + HP_RULES.pveStunMs;
      if (this.game?.bike?.motion) {
        this.game.bike.motion.speed = 0;
      }
    }
    this._syncOverhead();
    this._syncKoNotice(this.now());
  }

  applyDamage({
    attackerStats = null,
    rawDamage = null,
    rawMultiplier = 1,
    bonusFlat = 0,
    isSkill = false,
    skillPowerPct = 0,
    critRoll = Math.random(),
    allowCrit = true,
    kind = "pve",
  } = {}) {
    const now = this.now();
    if (now < (this.koUntil || 0)) {
      return { ignored: true, reason: "KO", hp: 0, maxHp: this.maxHp, ko: true };
    }
    if(now < (this.game.combat?.state.invulnerableUntil || 0)) {
      this.game.combat?.fx.show('NÉ!',this.game.bike.position,'#9fe9ef');
      return {ignored:true,reason:'DODGE',damage:0,hp:this.hp,maxHp:this.maxHp};
    }
    const hit = calculateCombatDamage({
      attackerStats,
      defenderStats: effectiveCombatStats(this.stats,this.game.combat?.buff,now),
      rawDamage,
      rawMultiplier,
      bonusFlat,
      isSkill,
      skillPowerPct,
      critRoll,
      allowCrit,
    });
    this.hp = Math.max(0, this.hp - hit.damage);
    this.lastCombatAt = now;
    this.lastRegenTickAt = now;
    this._regenCarry = 0;
    const ko = this.hp <= 0;
    if (ko) {
      this.koKind = kind === "pvp" ? "pvp" : "pve";
      this.koUntil =
        now + (kind === "pvp" ? HP_RULES.pvpTimeoutMs : HP_RULES.pveStunMs);
      if (this.game?.bike?.motion) {
        this.game.bike.motion.speed = 0;
      }
    }
    this._syncOverhead();
    this._syncKoNotice(now);
    return {
      ...hit,
      hp: this.hp,
      maxHp: this.maxHp,
      ko,
      koUntil: this.koUntil,
    };
  }

  previewTrafficCollisionDamage(actorType = "pedestrian") {
    return getTrafficCollisionDamage(this.maxHp, actorType);
  }

  applyTrafficCollisionDamage(actorType = "pedestrian") {
    const now = this.now();
    const safeType = normalizeTrafficActorType(actorType);
    if (safeType === "player") {
      return {
        ignored: true,
        reason: "NOT_TRAFFIC",
        damage: 0,
        hp: this.hp,
        maxHp: this.maxHp,
      };
    }
    if (now < (this.koUntil || 0)) {
      return {
        ignored: true,
        reason: "KO",
        damage: 0,
        hp: 0,
        maxHp: this.maxHp,
        ko: true,
      };
    }
    const maxHp = Math.max(50, Math.round(Number(this.maxHp) || 150));
    const damage = getTrafficCollisionDamage(maxHp, safeType);
    const prevHp = Math.max(0, Math.min(maxHp, Math.round(Number(this.hp ?? maxHp) || 0)));
    this.hp = Math.max(0, prevHp - damage);
    this.maxHp = maxHp;
    this.lastCombatAt = now;
    this.lastRegenTickAt = now;
    this._regenCarry = 0;
    const ko = this.hp <= 0;
    if (ko) {
      this.koKind = "pve";
      this.koUntil = now + HP_RULES.pveStunMs;
      if (this.game?.bike?.motion) {
        this.game.bike.motion.speed = 0;
      }
    }
    this._syncOverhead();
    this._syncKoNotice(now);
    return {
      actorType: safeType,
      damage,
      hp: this.hp,
      maxHp,
      ko,
      koUntil: this.koUntil,
    };
  }

  isKoActive(now = this.now()) {
    return now < (this.koUntil || 0);
  }

  getKoRemainingMs(now = this.now()) {
    return Math.max(0, (this.koUntil || 0) - now);
  }

  applyLocalHeal({ healPct = 0, healMin = 0, minHeal = 0, cleanseSlow = false } = {}) {
    const now = this.now();
    if (this.isKoActive(now)) {
      return {
        ok: false,
        reason: "KO",
        message: "Không thể dùng Bùa Hồi Máu khi đang bị choáng KO.",
      };
    }
    const maxHp = Math.max(50, Math.round(Number(this.maxHp) || 150));
    const curHp = Math.max(0, Math.min(maxHp, Math.round(Number(this.hp) || 0)));
    if (curHp >= maxHp && !cleanseSlow) {
      return {
        ok: false,
        reason: "FULL_HP",
        message: "Máu đang đầy, chưa cần dùng Bùa Hồi Máu.",
      };
    }
    const pctHeal = Math.round((maxHp * (Number(healPct) || 0)) / 100);
    const rawHeal = Math.max(Number(healMin) || Number(minHeal) || 0, pctHeal);
    const nextHp = Math.min(maxHp, curHp + rawHeal);
    const healAmount = Math.max(0, nextHp - curHp);
    this.hp = nextHp;
    this.maxHp = maxHp;
    this._syncOverhead();
    return {
      ok: true,
      hp: this.hp,
      maxHp: this.maxHp,
      healAmount,
      rawHeal,
    };
  }

  getMoveSpeedMultiplier() {
    if ((this.game?.gameMode?.modeId || "free-roam") === "tag-chase") {
      return 1;
    }
    const bonusPct = Math.max(0, Number(this.stats?.moveSpeedBonusPct) || 0);
    return 1 + bonusPct / 100;
  }

  respawnLocally(now = this.now()) {
    const district = this.game?.district;
    const world = this.game?.world;
    const isSpotSafe = (pt) => {
      if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.z)) return false;
      if (!world) return true;
      const gy = world.groundAt(pt.x, pt.z, 0.25);
      if (!Number.isFinite(gy) || gy > 1.35 || gy < -0.5) return false;
      return Boolean(world.canRide(pt.x, pt.z, gy));
    };

    const landmarkPts = world?.landmarks?.values
      ? [...world.landmarks.values()].map((lm) => ({
          x: lm.position?.x,
          z: lm.position?.z,
        }))
      : [];
    const rawAnchors = [
      district?.spawn,
      ...(Array.isArray(district?.spawnSlots) ? district.spawnSlots : []),
      ...landmarkPts,
    ].filter((pt) => pt && Number.isFinite(pt.x) && Number.isFinite(pt.z));

    const candidates = [];
    for (const pt of rawAnchors) {
      if (isSpotSafe(pt)) {
        candidates.push(pt);
        continue;
      }
      for (const r of [14, 24, 34]) {
        let found = false;
        for (let k = 0; k < 8; k++) {
          const ang = (k * Math.PI) / 4;
          const probe = {
            x: pt.x + Math.cos(ang) * r,
            z: pt.z + Math.sin(ang) * r,
          };
          if (isSpotSafe(probe)) {
            candidates.push(probe);
            found = true;
            break;
          }
        }
        if (found) break;
      }
    }

    let target = district?.spawn || {
      x: this.game?.bike?.position?.x || 0,
      z: this.game?.bike?.position?.z || 0,
      heading: this.game?.bike?.motion?.heading || 0,
    };
    if (candidates.length > 0 && this.game?.bike?.position) {
      const px = this.game.bike.position.x || 0;
      const pz = this.game.bike.position.z || 0;
      let best = candidates[0];
      let bestDist = Math.hypot(px - best.x, pz - best.z);
      for (let i = 1; i < candidates.length; i++) {
        const c = candidates[i];
        const d = Math.hypot(px - c.x, pz - c.z);
        if (d < bestDist) {
          best = c;
          bestDist = d;
        }
      }
      target = best;
    }
    this.koUntil = 0;
    this.koKind = null;
    this.hp = this.maxHp;
    this.lastCombatAt = 0;
    this.lastRegenTickAt = now;
    this._regenCarry = 0;
    if (this.game) {
      this.game.stun = 0;
      this.game.collisionCooldown = 0;
      if (this.game.bike) {
        this.game.bike.combatHitUntil = 0;
        this.game.bike.combatPose = null;
      }
    }
    this.game?.setPose?.(
      target.x,
      target.z,
      Number.isFinite(target.heading) ? target.heading : undefined,
    );
    this._syncOverhead();
    this._syncKoNotice(now);
  }

  onServerRespawn() {
    const now = this.now();
    this.koUntil = 0;
    this.koKind = null;
    this.hp = this.maxHp;
    this.lastCombatAt = 0;
    this.lastRegenTickAt = now;
    this._regenCarry = 0;
    if (this.game) {
      this.game.stun = 0;
      this.game.collisionCooldown = 0;
      if (this.game.bike) {
        this.game.bike.combatHitUntil = 0;
        this.game.bike.combatPose = null;
      }
      if (this.game.combat) {
        this.game.combat.state?.cancel?.();
        this.game.combat.bufferedAttackUntil = 0;
      }
    }
    this._syncOverhead();
    this._syncKoNotice(now);
    const el = this._ensureNoticeEl();
    if (el) {
      el.textContent = "💚 Đã hồi phục 100% HP tại điểm an toàn!";
      el.hidden = false;
      setTimeout(() => {
        if (!this.isKoActive()) {
          el.hidden = true;
        }
      }, 2800);
    }
  }

  _syncOverhead() {
    if (!this.game?.bike) return;
    updateOverheadHpBar(this.game.bike, {
      hp: this.hp,
      maxHp: this.maxHp,
      ko: this.isKoActive(),
      isRemote: false,
    });
  }

  _syncKoNotice(now = this.now()) {
    const el = this._ensureNoticeEl();
    if (!el) return;
    const remMs = this.getKoRemainingMs(now);
    if (remMs > 0) {
      const sec = (remMs / 1000).toFixed(1);
      el.textContent = `💫 Đang bị choáng (${sec}s) · Hồi sinh miễn phí với 100% HP…`;
      el.hidden = false;
    } else {
      el.hidden = true;
    }
  }

  update(_dt, _elapsed) {
    const now = this.now();
    if (!this.game?.online) {
      if ((this.koUntil || 0) > 0 && now >= this.koUntil) {
        this.respawnLocally(now);
        return;
      }
      if (!this.isKoActive(now) && this.hp < this.maxHp) {
        const combatClearAt = (this.lastCombatAt || 0) + HP_RULES.regenDelayMs;
        if (now >= combatClearAt) {
          const regenFrom = Math.max(
            this.lastRegenTickAt || 0,
            this.lastCombatAt ? combatClearAt : now,
          );
          const dtSec = Math.max(0, Math.min(30, (now - regenFrom) / 1000));
          this.lastRegenTickAt = now;
          if (dtSec > 0) {
            this._regenCarry +=
              this.maxHp * HP_RULES.regenRatePerSecPct * dtSec;
            const heal = Math.floor(this._regenCarry);
            if (heal >= 1) {
              this._regenCarry -= heal;
              this.hp = Math.min(this.maxHp, this.hp + heal);
            }
          }
        } else {
          this.lastRegenTickAt = now;
        }
      } else {
        this.lastRegenTickAt = now;
        this._regenCarry = 0;
      }
    }
    this._syncOverhead();
    this._syncKoNotice(now);
  }

  getHudSummary() {
    const maxHp = Math.max(50, Math.round(Number(this.maxHp) || 150));
    const hp = Math.max(0, Math.min(maxHp, Math.round(Number(this.hp) || 0)));
    const hpPct = Math.max(0, Math.min(100, Math.round((hp / maxHp) * 100)));
    return {
      hp,
      maxHp,
      hpPct,
      ko: this.isKoActive(),
      koRemainingMs: this.getKoRemainingMs(),
      stats: effectiveCombatStats(this.stats, this.game.combat?.buff, this.now()),
      gearBonus: this.stats?.gearBonus || null,
      level: this.level,
    };
  }
}
