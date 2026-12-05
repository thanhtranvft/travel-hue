import { cleanAvatarId, DEFAULT_AVATAR_ID } from "../network/protocol.js";
import { regionContains } from "../../modules/areas/AreaModel.js";
import {
  ACTIVE_SKILL_SLOTS,
  computeEffectiveCooldownMs,
  getCharacterSkillKit,
  getSkillByAvatarAndSlot,
  getSkillDefinition,
  getSkillRankFromList,
  getSkillRankStats,
  RAGE_CONFIG,
  SKILL_MIN_RANK,
} from "../progression/skillsCatalog.js";
import { SkillWorldFX } from "./SkillSceneFX.js";

export class SkillController {
  constructor(game) {
    this.game = game;
    this.accountSkills = [];
    this.rage = 0;
    this.cooldowns = {
      active1: { readyAt: 0, totalMs: 0 },
      active2: { readyAt: 0, totalMs: 0 },
    };
    this.activeBuffs = {
      speedUntil: 0,
      speedPct: 0,
      rageUntil: 0,
      rageDurationMs: 0,
      rageFxType: null,
      lastFxType: null,
      shieldHits: 0,
      shieldUntil: 0,
      shieldSkillId: null,
      slowImmuneUntil: 0,
      stunImmuneUntil: 0,
      trafficImmuneUntil: 0,
      beaconUntil: 0,
      revealUntil: 0,
      revealRadius: 0,
      turnGripUntil: 0,
      activePickupBonus: 0,
      activePickupUntil: 0,
      autoCollectRadius: 0,
      autoCollectUntil: 0,
    };
    this.sustainedMoveMs = 0;
    this.localZones = [];
    this.feedbackNotice = { text: "", tone: "info", until: 0 };
    this.lastInvalidSlot = { slot: null, at: 0, reason: null };
    this.rageReadyNotified = false;
    this.fx = new SkillWorldFX(game?.scene || null);
  }

  attachScene(scene) {
    this.fx?.attachScene(scene);
  }

  syncAccountSkills(skillsList = []) {
    this.accountSkills = Array.isArray(skillsList) ? [...skillsList] : [];
  }

  getAvatarId() {
    return cleanAvatarId(this.game?.bike?.avatarId || DEFAULT_AVATAR_ID);
  }

  getModeId() {
    return this.game?.gameMode?.modeId === "tag-chase"
      ? "tag-chase"
      : "free-roam";
  }

  getSkillRank(skillId) {
    return getSkillRankFromList(this.accountSkills, skillId) || SKILL_MIN_RANK;
  }

  getSkillContext(slotKey) {
    const avatarId = this.getAvatarId();
    const modeId = this.getModeId();
    const def = getSkillByAvatarAndSlot(avatarId, slotKey);
    const rank = def ? this.getSkillRank(def.id) : SKILL_MIN_RANK;
    const stats = def ? getSkillRankStats(def, rank, modeId) : null;
    return { avatarId, modeId, def, rank, stats };
  }

  getPassiveStats() {
    return this.getSkillContext("passive").stats || {};
  }

  isRageActive(now = Date.now()) {
    return now < (this.activeBuffs.rageUntil || 0);
  }

  showFeedback(text, tone = "info", durationMs = 2000) {
    if (!text) return;
    this.feedbackNotice = {
      text,
      tone,
      until: Date.now() + durationMs,
    };
  }

  resetSessionBuffs({ keepRage = true } = {}) {
    const prevRage = this.rage;
    this.activeBuffs.speedUntil = 0;
    this.activeBuffs.speedPct = 0;
    this.activeBuffs.rageUntil = 0;
    this.activeBuffs.rageDurationMs = 0;
    this.activeBuffs.rageFxType = null;
    this.activeBuffs.shieldHits = 0;
    this.activeBuffs.shieldUntil = 0;
    this.activeBuffs.shieldSkillId = null;
    this.activeBuffs.slowImmuneUntil = 0;
    this.activeBuffs.stunImmuneUntil = 0;
    this.activeBuffs.trafficImmuneUntil = 0;
    this.activeBuffs.beaconUntil = 0;
    this.activeBuffs.revealUntil = 0;
    this.activeBuffs.turnGripUntil = 0;
    this.activeBuffs.activePickupBonus = 0;
    this.activeBuffs.activePickupUntil = 0;
    this.activeBuffs.autoCollectRadius = 0;
    this.activeBuffs.autoCollectUntil = 0;
    this.sustainedMoveMs = 0;
    this.localZones = [];
    if (!keepRage) {
      this.rage = 0;
      this.rageReadyNotified = false;
      this.cooldowns.active1 = { readyAt: 0, totalMs: 0 };
      this.cooldowns.active2 = { readyAt: 0, totalMs: 0 };
    } else {
      this.rage = prevRage;
    }
  }

  canCast(slotKey, now = Date.now()) {
    if (!ACTIVE_SKILL_SLOTS.includes(slotKey)) {
      return { ok: false, reason: "INVALID_SLOT" };
    }
    const g = this.game;
    if (g?.sessionActive === false || g?.isLoadingRegion) {
      return { ok: false, reason: "INACTIVE" };
    }
    const stance = g?.bike?.stance;
    if (["cafe", "snack", "fish", "ride"].includes(stance)) {
      return { ok: false, reason: "BUSY_STANCE", message: "Hãy đứng dậy trước khi dùng kỹ năng." };
    }
    const ctx = this.getSkillContext(slotKey);
    if (!ctx.def || !ctx.stats) return { ok: false, reason: "NO_SKILL" };

    const canCleanse = Boolean(
      ctx.stats.cleanseAll || ctx.stats.cleanseHalf || ctx.stats.cleanseSelfAndAllies,
    );
    if ((g?.stun || 0) > 0 && !canCleanse) {
      return { ok: false, reason: "STUNNED", message: "Đang choáng — dùng chiêu giải choáng hoặc chờ hồi phục!" };
    }

    if (slotKey === "rage") {
      if (this.isRageActive(now)) {
        return { ok: false, reason: "RAGE_ACTIVE", message: "Kỹ năng Nộ đang phát huy hiệu lực!" };
      }
      if (this.rage < RAGE_CONFIG.max) {
        return { ok: false, reason: "NO_RAGE", message: `Chưa đủ 100 Nộ (${Math.floor(this.rage)}/100)` };
      }
      return { ok: true, ctx };
    }

    const cd = this.cooldowns[slotKey];
    if (cd && now < cd.readyAt) {
      const rem = ((cd.readyAt - now) / 1000).toFixed(1);
      return { ok: false, reason: "COOLDOWN", message: `${ctx.def.shortLabel || ctx.def.name} đang hồi (${rem}s)` };
    }
    return { ok: true, ctx };
  }

  addRage(amount, reason = "activity", now = Date.now()) {
    if (!Number.isFinite(amount) || amount <= 0) return this.rage;
    if (this.isRageActive(now)) return this.rage;
    let delta = amount;
    if (reason === "move") {
      const passive = this.getPassiveStats();
      delta *= 1 + (Number(passive.moveRagePct) || 0) / 100;
    }
    const prev = this.rage;
    this.rage = Math.min(RAGE_CONFIG.max, Math.max(0, prev + delta));
    if (prev < RAGE_CONFIG.max && this.rage >= RAGE_CONFIG.max) {
      if (!this.rageReadyNotified) {
        this.rageReadyNotified = true;
        this.game?.audio?.playRageReady?.();
        this.showFeedback("🔥 Nộ 100%! Bấm [R] để bùng nổ!", "rage", 2600);
      }
    }
    return this.rage;
  }

  _grantSpeed(speedPct, durationMs, fxType, now = Date.now()) {
    if (!Number.isFinite(speedPct) || speedPct <= 0) return;
    const endsAt = now + Math.max(400, Number(durationMs) || 2000);
    if (now >= this.activeBuffs.speedUntil || speedPct >= this.activeBuffs.speedPct) {
      this.activeBuffs.speedPct = speedPct;
      this.activeBuffs.speedUntil = Math.max(this.activeBuffs.speedUntil, endsAt);
    } else {
      this.activeBuffs.speedUntil = Math.max(this.activeBuffs.speedUntil, endsAt);
    }
    if (fxType) this.activeBuffs.lastFxType = fxType;
  }

  _applyLocalDash(meters, lateral = false, steerDir = 0) {
    const bike = this.game?.bike;
    const world = this.game?.world;
    if (!bike || !world || !Number.isFinite(meters) || meters <= 0) return false;
    const baseHeading = bike.motion?.heading || 0;
    const yaw =
      lateral && steerDir
        ? baseHeading + Math.sign(steerDir) * (Math.PI * 0.42)
        : baseHeading;
    const steps = 6;
    let bestX = bike.position.x;
    let bestZ = bike.position.z;
    let bestY = bike.position.y;
    for (let i = 1; i <= steps; i++) {
      const d = (meters * i) / steps;
      const nx = bike.position.x + Math.sin(yaw) * d;
      const nz = bike.position.z + Math.cos(yaw) * d;
      if (world.region && !regionContains(world.region, nx, nz)) break;
      const ny = world.groundAt?.(nx, nz, bestY) ?? bestY;
      if (typeof world.canRide === "function" && !world.canRide(nx, nz, ny)) break;
      bestX = nx;
      bestZ = nz;
      bestY = ny;
    }
    bike.position.set(bestX, bestY, bestZ);
    return true;
  }

  useSkill(slotKey) {
    const now = Date.now();
    const check = this.canCast(slotKey, now);
    if (!check.ok) {
      this.lastInvalidSlot = { slot: slotKey, at: now, reason: check.reason };
      this.game?.audio?.playSkillBlocked?.();
      if (check.message) this.showFeedback(check.message, "alert", 1700);
      return false;
    }

    const { ctx } = check;
    const { def, stats, modeId } = ctx;
    const passive = this.getPassiveStats();
    const g = this.game;

    if (slotKey === "rage") {
      this.rage = 0;
      this.rageReadyNotified = false;
      this.activeBuffs.rageDurationMs = stats.durationMs || 6000;
      this.activeBuffs.rageUntil = now + this.activeBuffs.rageDurationMs;
      this.activeBuffs.rageFxType = def.fxType;
    } else {
      const cdMs = computeEffectiveCooldownMs(stats.cooldownMs, passive);
      this.cooldowns[slotKey] = {
        readyAt: now + cdMs,
        totalMs: cdMs,
      };
      if (!g?.online) {
        this.addRage(RAGE_CONFIG.activeCastGain, "skill", now);
      }
    }

    const durationMs = stats.durationMs || 2500;
    if (stats.speedPct) {
      this._grantSpeed(stats.speedPct, durationMs, def.fxType, now);
    }
    if (stats.instantKickSpeed && g?.bike?.motion && !g.input?.brake) {
      const kick =
        g.bike.transportMode === "bike"
          ? stats.instantKickSpeed
          : Math.min(5.2, stats.instantKickSpeed * 0.72);
      if (g.bike.motion.speed < kick) g.bike.motion.speed = kick;
    }
    if (stats.leapImpulse && g?.bike?.transportMode === "foot") {
      g.bike.jump(1.05 * this.getJumpCooldownMultiplier());
    }
    if (stats.turnGripBonus) {
      this.activeBuffs.turnGripUntil = Math.max(
        this.activeBuffs.turnGripUntil,
        now + durationMs,
      );
    }

    if (stats.cleanseHalf && g) {
      g.stun = Math.max(0, (g.stun || 0) * 0.5);
    }
    if ((stats.cleanseAll || stats.cleanseSelfAndAllies) && g) {
      g.stun = 0;
      g.noticeTime = 0;
      const toast = g.collisionToast || document?.querySelector?.("#collision-toast");
      if (toast) toast.hidden = true;
    }

    if (stats.shieldHits > 0) {
      this.activeBuffs.shieldHits = Math.max(
        this.activeBuffs.shieldHits || 0,
        stats.shieldHits,
      );
      this.activeBuffs.shieldUntil = Math.max(
        this.activeBuffs.shieldUntil || 0,
        now + durationMs,
      );
      this.activeBuffs.shieldSkillId = def.id;
    }
    if (stats.slowImmune) {
      this.activeBuffs.slowImmuneUntil = Math.max(
        this.activeBuffs.slowImmuneUntil || 0,
        now + durationMs,
      );
    }
    if (stats.stunImmune || stats.stunImmuneMs) {
      this.activeBuffs.stunImmuneUntil = Math.max(
        this.activeBuffs.stunImmuneUntil || 0,
        now + (stats.stunImmuneMs || durationMs),
      );
    }
    if (stats.trafficImmune) {
      this.activeBuffs.trafficImmuneUntil = Math.max(
        this.activeBuffs.trafficImmuneUntil || 0,
        now + durationMs,
      );
    }
    if (stats.beaconMode) {
      this.activeBuffs.beaconUntil = Math.max(
        this.activeBuffs.beaconUntil || 0,
        now + durationMs,
      );
    }
    if (stats.revealRadius > 0) {
      this.activeBuffs.revealUntil = Math.max(
        this.activeBuffs.revealUntil || 0,
        now + durationMs,
      );
      this.activeBuffs.revealRadius = stats.revealRadius;
    }
    if (stats.pickupBonus && slotKey !== "rage") {
      this.activeBuffs.activePickupBonus = Math.max(
        this.activeBuffs.activePickupBonus || 0,
        stats.pickupBonus,
      );
      this.activeBuffs.activePickupUntil = Math.max(
        this.activeBuffs.activePickupUntil || 0,
        now + durationMs,
      );
    }
    if (stats.autoCollectRadius > 0) {
      this.activeBuffs.autoCollectRadius = Math.max(
        this.activeBuffs.autoCollectRadius || 0,
        stats.autoCollectRadius,
      );
      this.activeBuffs.autoCollectUntil = Math.max(
        this.activeBuffs.autoCollectUntil || 0,
        now + 1800,
      );
    }

    const steerDir = Math.sign(g?.input?.steer || 0);
    if (g?.online) {
      g.online.sendUseSkill?.(slotKey, {
        heading: g.bike?.motion?.heading || 0,
        steerDir,
      });
    } else {
      if (stats.dashMeters > 0) {
        this._applyLocalDash(stats.dashMeters, Boolean(stats.lateralEvade), steerDir);
      }
      if (stats.autoCollectRadius > 0) {
        g?.expOrbs?.collectNearby?.();
        g?.charms?.collectNearby?.();
      }
      if (stats.zoneDurationMs > 0 && stats.zoneRadius > 0 && g?.bike?.position) {
        this.localZones.push({
          x: g.bike.position.x,
          z: g.bike.position.z,
          radius: stats.zoneRadius,
          speedPct: stats.allySpeedPct || stats.speedPct || 15,
          expiresAt: now + stats.zoneDurationMs,
        });
      }
      if (stats.bonusCoinOnCast > 0 && modeId === "free-roam") {
        g?.handleLocalProgressionGain?.({
          exp: 15,
          coins: stats.bonusCoinOnCast,
          source: "skill",
          label: def.name,
        });
      }
    }

    this.activeBuffs.lastFxType = def.fxType;
    if (g?.bike?.position) {
      this.fx.spawnSkillBurst({
        x: g.bike.position.x,
        y: g.bike.position.y,
        z: g.bike.position.z,
        fxType: def.fxType,
        slot: slotKey,
        durationMs,
        zoneRadius:
          stats.zoneRadius ||
          stats.shockwaveRadius ||
          stats.allyRadius ||
          stats.sonicRadius ||
          0,
      });
    }
    g?.audio?.playSkillCast?.(slotKey, def.fxType);
    this.showFeedback(`✨ ${def.name}!`, slotKey === "rage" ? "rage" : "info", 1900);
    return true;
  }

  applyServerSkillAck(msg) {
    if (!msg) return;
    const now = Date.now();
    if (Number.isFinite(msg.rage)) {
      const prev = this.rage;
      this.rage = Math.max(0, Math.min(RAGE_CONFIG.max, msg.rage));
      if (prev < RAGE_CONFIG.max && this.rage >= RAGE_CONFIG.max && !this.rageReadyNotified) {
        this.rageReadyNotified = true;
        this.game?.audio?.playRageReady?.();
      } else if (this.rage < RAGE_CONFIG.max) {
        this.rageReadyNotified = false;
      }
    }
    if (msg.rejected) {
      if (msg.slot === "active1" || msg.slot === "active2") {
        if (Number.isFinite(msg.remainingCdMs) && msg.remainingCdMs > 0) {
          this.cooldowns[msg.slot] = {
            readyAt: now + msg.remainingCdMs,
            totalMs: Math.max(this.cooldowns[msg.slot]?.totalMs || 0, msg.remainingCdMs),
          };
        } else {
          this.cooldowns[msg.slot] = { readyAt: 0, totalMs: 0 };
        }
      } else if (msg.slot === "rage") {
        this.activeBuffs.rageUntil = Number.isFinite(msg.rageActiveRemainingMs) && msg.rageActiveRemainingMs > 0
          ? now + msg.rageActiveRemainingMs
          : 0;
      }
      if (msg.reason === "COOLDOWN") {
        this.showFeedback("Kỹ năng đang hồi chiêu", "alert", 1400);
      } else if (msg.reason === "NO_RAGE") {
        this.showFeedback("Chưa đủ 100 Nộ", "alert", 1400);
      }
      return;
    }

    if ((msg.slot === "active1" || msg.slot === "active2") && Number.isFinite(msg.cooldownMs)) {
      this.cooldowns[msg.slot] = {
        readyAt: now + msg.cooldownMs,
        totalMs: msg.cooldownMs,
      };
    }
    if (msg.slot === "rage" && Number.isFinite(msg.rageActiveRemainingMs)) {
      this.activeBuffs.rageUntil = now + msg.rageActiveRemainingMs;
    }
  }

  applyServerRageSync(msg) {
    if (!msg) return;
    const now = Date.now();
    if (Number.isFinite(msg.rage)) {
      const prev = this.rage;
      this.rage = Math.max(0, Math.min(RAGE_CONFIG.max, msg.rage));
      if (prev < RAGE_CONFIG.max && this.rage >= RAGE_CONFIG.max) {
        if (!this.rageReadyNotified) {
          this.rageReadyNotified = true;
          this.game?.audio?.playRageReady?.();
          this.showFeedback("🔥 Nộ 100%! Bấm [R] để bùng nổ!", "rage", 2400);
        }
      } else if (this.rage < RAGE_CONFIG.max) {
        this.rageReadyNotified = false;
      }
    }
    if (Number.isFinite(msg.rageActiveRemainingMs)) {
      this.activeBuffs.rageUntil =
        msg.rageActiveRemainingMs > 0 ? now + msg.rageActiveRemainingMs : 0;
    }
    if (msg.cooldowns) {
      if (Number.isFinite(msg.cooldowns.active1Ms)) {
        this.cooldowns.active1.readyAt =
          msg.cooldowns.active1Ms > 0 ? now + msg.cooldowns.active1Ms : 0;
      }
      if (Number.isFinite(msg.cooldowns.active2Ms)) {
        this.cooldowns.active2.readyAt =
          msg.cooldowns.active2Ms > 0 ? now + msg.cooldowns.active2Ms : 0;
      }
    }
  }

  onPlayerJump() {
    if (this.game?.online) return;
    const passive = this.getPassiveStats();
    if (passive.jumpRage > 0) {
      this.addRage(passive.jumpRage, "jump");
    }
  }

  onOrbCollected(tierId = "lotus") {
    if (this.game?.online) return;
    this.addRage(RAGE_CONFIG.orbGains[tierId] || 6, "orb");
  }

  onCharmCollected(tierId = "10") {
    if (this.game?.online) return;
    this.addRage(RAGE_CONFIG.charmGains[tierId] || 6, "charm");
  }

  onInteractionReward(kind = "landmark") {
    if (this.game?.online) return;
    this.addRage(RAGE_CONFIG.interactionGain, kind);
  }

  get speedMultiplier() {
    const now = Date.now();
    const activeMult =
      now < (this.activeBuffs.speedUntil || 0)
        ? 1 + Math.max(0, Number(this.activeBuffs.speedPct) || 0) / 100
        : 1;
    const passive = this.getPassiveStats();
    const sustainedDelay = Number(passive.sustainedDelayMs) || 2500;
    const sustainedMult =
      this.getAvatarId() === "boy" &&
      this.sustainedMoveMs >= sustainedDelay &&
      (this.game?.stun || 0) <= 0
        ? 1 + (Number(passive.speedBonusPct) || 0) / 100
        : 1;
    return Math.min(1.5, activeMult * sustainedMult);
  }

  get turnGripBonus() {
    return Date.now() < (this.activeBuffs.turnGripUntil || 0);
  }

  getPickupRadiusBonus() {
    const now = Date.now();
    const passive = this.getPassiveStats();
    let bonus = Number(passive.pickupBonus) || 0;
    if (now < (this.activeBuffs.activePickupUntil || 0)) {
      bonus += Number(this.activeBuffs.activePickupBonus) || 0;
    }
    if (now < (this.activeBuffs.autoCollectUntil || 0)) {
      bonus += Number(this.activeBuffs.autoCollectRadius) || 0;
    }
    if (this.isRageActive(now)) {
      const rageStats = this.getSkillContext("rage").stats || {};
      bonus += Number(rageStats.magnetRadius) || Number(rageStats.pickupBonus) || 0;
    }
    const maxCap = this.getModeId() === "tag-chase" ? 4.0 : 9.0;
    return Math.max(0, Math.min(maxCap, bonus));
  }

  getCharmDurationMultiplier() {
    const passive = this.getPassiveStats();
    const pct = Math.max(0, Number(passive.charmBonusPct) || 0);
    return 1 + pct / 100;
  }

  getJumpCooldownMultiplier() {
    const passive = this.getPassiveStats();
    const pct = Math.max(0, Math.min(50, Number(passive.jumpCooldownPct) || 0));
    return 1 - pct / 100;
  }

  getStunDurationMultiplier() {
    const passive = this.getPassiveStats();
    const pct = Math.max(0, Math.min(80, Number(passive.stunReducePct) || 0));
    return 1 - pct / 100;
  }

  getKnockbackMultiplier() {
    const passive = this.getPassiveStats();
    const pct = Math.max(0, Math.min(75, Number(passive.knockbackReducePct) || 0));
    return 1 - pct / 100;
  }

  isPedestrianBumpImmune() {
    return Boolean(this.getPassiveStats().pedestrianBumpImmune);
  }

  isSlowImmune() {
    return Date.now() < (this.activeBuffs.slowImmuneUntil || 0);
  }

  isTrafficStunImmune() {
    const now = Date.now();
    return (
      now < (this.activeBuffs.trafficImmuneUntil || 0) ||
      now < (this.activeBuffs.stunImmuneUntil || 0)
    );
  }

  tryConsumeShield(actor = null) {
    const now = Date.now();
    if ((this.activeBuffs.shieldHits || 0) <= 0 || now >= (this.activeBuffs.shieldUntil || 0)) {
      return false;
    }
    this.activeBuffs.shieldHits = Math.max(0, this.activeBuffs.shieldHits - 1);
    if (this.activeBuffs.shieldHits <= 0) {
      this.activeBuffs.shieldUntil = 0;
    }
    if (actor) actor.pause = 1.6;
    if (this.game) this.game.collisionCooldown = Math.max(this.game.collisionCooldown || 0, 2.0);
    this.game?.audio?.playShieldBlock?.();

    const shieldId = this.activeBuffs.shieldSkillId;
    if (shieldId) {
      const def = getSkillDefinition(shieldId);
      const stats = def ? getSkillRankStats(def, this.getSkillRank(def.id), this.getModeId()) : null;
      if (stats?.counterSpeedPct > 0) {
        this._grantSpeed(
          stats.counterSpeedPct,
          stats.counterDurationMs || 2000,
          def.fxType,
          now,
        );
      }
    }
    if (this.game?.online && this.getModeId() === "tag-chase") {
      this.game.online.sendModeAction?.("traffic_shield_block", {});
    }
    this.showFeedback("🛡️ Khiên kỹ năng đã chặn va chạm!", "info", 2200);
    return true;
  }

  getRewardBonusMultipliers(source = "orb") {
    const now = Date.now();
    const passive = this.getPassiveStats();
    let expPct = Number(passive.expBonusPct) || 0;
    let coinPct = 0;
    if (source === "landmark" || source === "river") {
      coinPct += Number(passive.landmarkCoinPct) || 0;
    }
    if (this.isRageActive(now)) {
      const rage = this.getSkillContext("rage").stats || {};
      expPct += Number(rage.expBonusPct) || 0;
      coinPct += Number(rage.coinBonusPct) || 0;
      if (source === "orb") {
        expPct += Number(rage.orbRewardPct) || 0;
        coinPct += Number(rage.orbRewardPct) || 0;
      }
    }
    return {
      expMult: 1 + Math.max(0, expPct) / 100,
      coinMult: 1 + Math.max(0, coinPct) / 100,
    };
  }

  getBeaconTarget() {
    const now = Date.now();
    if (now >= (this.activeBuffs.beaconUntil || 0)) return null;
    const pos = this.game?.bike?.position;
    if (!pos) return null;
    let best = null;
    let bestScore = Infinity;

    for (const orb of this.game?.expOrbs?.orbs || []) {
      const d = Math.hypot(orb.x - pos.x, orb.z - pos.z);
      const weight = orb.tier === "seal" ? 0.35 : orb.tier === "lantern" ? 0.65 : 1;
      if (d * weight < bestScore) {
        bestScore = d * weight;
        best = orb;
      }
    }
    for (const charm of this.game?.charms?.charms || []) {
      const d = Math.hypot(charm.x - pos.x, charm.z - pos.z);
      const weight = charm.tier === "100" ? 0.45 : 0.8;
      if (d * weight < bestScore) {
        bestScore = d * weight;
        best = charm;
      }
    }
    return best;
  }

  getHighlightTargets() {
    const now = Date.now();
    const pos = this.game?.bike?.position;
    if (!pos) return [];
    const passive = this.getPassiveStats();
    const revealActive = now < (this.activeBuffs.revealUntil || 0);
    if (!passive.highlightRare && !revealActive) return [];

    const radius = revealActive ? this.activeBuffs.revealRadius || 30 : 28;
    const targets = [];
    for (const orb of this.game?.expOrbs?.orbs || []) {
      if (orb.tier === "lotus" && !revealActive) continue;
      if (Math.hypot(orb.x - pos.x, orb.z - pos.z) <= radius) {
        targets.push({ x: orb.x, y: orb.y, z: orb.z, color: "#ffd36a" });
      }
    }
    if (revealActive && this.game?.online?.avatars?.entries) {
      for (const entry of this.game.online.avatars.entries.values()) {
        const bp = entry?.bike?.position;
        if (!entry?.bike?.visible || !bp) continue;
        if (Math.hypot(bp.x - pos.x, bp.z - pos.z) <= radius) {
          targets.push({ x: bp.x, y: bp.y, z: bp.z, color: "#ff7f1f" });
        }
      }
    }
    return targets;
  }

  update(dt, elapsed) {
    const now = Date.now();
    const bike = this.game?.bike;
    const speed = Math.abs(bike?.motion?.speed || 0);
    const busy = ["cafe", "snack", "fish", "ride"].includes(bike?.stance);

    if (!busy && speed >= RAGE_CONFIG.minMoveSpeed && (this.game?.stun || 0) <= 0) {
      this.sustainedMoveMs = Math.min(10000, this.sustainedMoveMs + dt * 1000);
      if (!this.game?.online && this.game?.sessionActive !== false) {
        this.addRage(dt * RAGE_CONFIG.moveRatePerSec, "move", now);
      }
    } else if (speed < 1.2 || busy) {
      this.sustainedMoveMs = 0;
    }

    if (now >= this.activeBuffs.speedUntil) this.activeBuffs.speedPct = 0;
    if (now >= this.activeBuffs.rageUntil) this.activeBuffs.rageFxType = null;
    if (now >= this.activeBuffs.shieldUntil) {
      this.activeBuffs.shieldHits = 0;
      this.activeBuffs.shieldSkillId = null;
    }

    if (!this.game?.online && this.localZones.length && bike?.position) {
      this.localZones = this.localZones.filter((z) => z.expiresAt > now);
      for (const z of this.localZones) {
        if (Math.hypot(bike.position.x - z.x, bike.position.z - z.z) <= z.radius) {
          this._grantSpeed(z.speedPct, 600, "calligraphy-seal", now);
        }
      }
    }

    this.fx?.update(dt, elapsed, {
      bike,
      buffs: this.activeBuffs,
      beaconTarget: this.getBeaconTarget(),
      highlightTargets: this.getHighlightTargets(),
    });
  }

  getHudSummary(now = Date.now()) {
    const avatarId = this.getAvatarId();
    const modeId = this.getModeId();
    const kit = getCharacterSkillKit(avatarId);
    const passiveCtx = this.getSkillContext("passive");
    const a1Ctx = this.getSkillContext("active1");
    const a2Ctx = this.getSkillContext("active2");
    const rageCtx = this.getSkillContext("rage");

    const formatSlot = (slotKey, ctx, keyLabel) => {
      const cd = this.cooldowns[slotKey];
      const remainingCdMs =
        slotKey === "rage" ? 0 : Math.max(0, (cd?.readyAt || 0) - now);
      const totalCdMs =
        slotKey === "rage"
          ? 0
          : Math.max(remainingCdMs, cd?.totalMs || ctx.stats?.cooldownMs || 0);
      const isRageSlot = slotKey === "rage";
      const rageActive = isRageSlot && this.isRageActive(now);
      const ready = isRageSlot
        ? !rageActive && this.rage >= RAGE_CONFIG.max
        : remainingCdMs <= 0;
      return {
        slotKey,
        keyLabel,
        id: ctx.def?.id || "",
        name: ctx.def?.name || "",
        shortLabel: ctx.def?.shortLabel || "",
        rank: ctx.rank,
        fxType: ctx.def?.fxType || "",
        remainingCdMs,
        totalCdMs,
        ready,
        rageActive,
        activeRemainingMs: rageActive
          ? Math.max(0, this.activeBuffs.rageUntil - now)
          : 0,
        invalidPulse:
          this.lastInvalidSlot.slot === slotKey &&
          now - this.lastInvalidSlot.at < 260,
      };
    };

    const passiveActive =
      (avatarId === "boy" &&
        this.sustainedMoveMs >= (passiveCtx.stats?.sustainedDelayMs || 2500)) ||
      (this.activeBuffs.shieldHits > 0 && now < this.activeBuffs.shieldUntil) ||
      now < this.activeBuffs.speedUntil;

    return {
      avatarId,
      modeId,
      accentColor: kit.accentColor,
      secondaryColor: kit.secondaryColor,
      rageValue: Math.round(this.rage),
      rageProgress: Math.max(0, Math.min(1, this.rage / RAGE_CONFIG.max)),
      rageReady: this.rage >= RAGE_CONFIG.max && !this.isRageActive(now),
      rageActive: this.isRageActive(now),
      rageActiveRemainingMs: Math.max(0, this.activeBuffs.rageUntil - now),
      shieldHits:
        now < this.activeBuffs.shieldUntil ? this.activeBuffs.shieldHits : 0,
      passive: {
        id: passiveCtx.def?.id || "",
        name: passiveCtx.def?.name || "",
        shortLabel: passiveCtx.def?.shortLabel || "",
        rank: passiveCtx.rank,
        active: passiveActive,
      },
      active1: formatSlot("active1", a1Ctx, "Q"),
      active2: formatSlot("active2", a2Ctx, "E"),
      rage: formatSlot("rage", rageCtx, "R"),
      feedback:
        this.feedbackNotice.until > now ? this.feedbackNotice : null,
    };
  }

  dispose() {
    this.fx?.dispose();
  }
}
