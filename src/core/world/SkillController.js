import { cleanAvatarId, cleanStance, DEFAULT_AVATAR_ID } from "../network/protocol.js";
import { DEFAULT_GAME_MODE_ID } from "../../modules/game-modes/registry.js";
import {
  ACTIVE_SKILL_SLOTS,
  computeEffectiveCooldownMs,
  getAvatarAccentColor,
  getSkillByAvatarAndSlot,
  getSkillDefinition,
  getSkillRankFromList,
  getSkillRankStats,
  RAGE_CONFIG,
} from "../progression/skillsCatalog.js";
import { SkillSceneFX } from "./SkillSceneFX.js";

const BUSY_STANCES = new Set(["cafe", "snack", "fish", "ride"]);

export class SkillController {
  constructor(game) {
    this.game = game;
    this.fx = new SkillSceneFX(game?.scene || null);
    this.accountSkills = [];

    this.rage = 0;
    this.rageActiveUntil = 0;
    this.rageFxType = null;

    this.cooldownEnds = { active1: 0, active2: 0 };
    this.cooldownTotals = { active1: 9000, active2: 12000 };
    this.pendingSlot = null;
    this.pendingUntil = 0;

    this.speedBuffUntil = 0;
    this.speedBuffMult = 1;
    this.shieldHits = 0;
    this.shieldUntil = 0;
    this.shieldSkillId = null;
    this.slowImmuneUntil = 0;
    this.stunImmuneUntil = 0;
    this.trafficImmuneUntil = 0;
    this.pickupBonusUntil = 0;
    this.pickupBonusRadius = 0;
    this.autoCollectUntil = 0;
    this.autoCollectRadius = 0;
    this.activeFxType = null;
    this.activeFxUntil = 0;

    this.sustainedMoveMs = 0;
    this.feedback = null;
    this.invalidPulses = { active1: 0, active2: 0, rage: 0 };
  }

  get avatarId() {
    return cleanAvatarId(this.game?.bike?.avatarId || DEFAULT_AVATAR_ID);
  }

  get modeId() {
    return this.game?.gameMode?.modeId || DEFAULT_GAME_MODE_ID;
  }

  _ctx(slotKey) {
    const def = getSkillByAvatarAndSlot(this.avatarId, slotKey);
    const rank = def ? getSkillRankFromList(this.accountSkills, def.id) : 1;
    const stats = def ? getSkillRankStats(def, rank, this.modeId) : null;
    return { def, rank, stats };
  }

  syncAccountSkills(skillsList = []) {
    this.accountSkills = Array.isArray(skillsList) ? [...skillsList] : [];
  }

  resetSessionBuffs({ keepRage = true } = {}) {
    if (!keepRage) {
      this.rage = 0;
    }
    this.rageActiveUntil = 0;
    this.rageFxType = null;
    this.cooldownEnds = { active1: 0, active2: 0 };
    this.pendingSlot = null;
    this.pendingUntil = 0;
    this.speedBuffUntil = 0;
    this.speedBuffMult = 1;
    this.shieldHits = 0;
    this.shieldUntil = 0;
    this.shieldSkillId = null;
    this.slowImmuneUntil = 0;
    this.stunImmuneUntil = 0;
    this.trafficImmuneUntil = 0;
    this.pickupBonusUntil = 0;
    this.pickupBonusRadius = 0;
    this.autoCollectUntil = 0;
    this.autoCollectRadius = 0;
    this.activeFxType = null;
    this.activeFxUntil = 0;
    this.sustainedMoveMs = 0;
    this.feedback = null;
    this.invalidPulses = { active1: 0, active2: 0, rage: 0 };
  }

  _setFeedback(text, tone = "info", durationMs = 2000, now = Date.now()) {
    this.feedback = { text, tone, until: now + durationMs };
  }

  _pulseInvalid(slotKey, text, now = Date.now()) {
    if (slotKey && Object.hasOwn(this.invalidPulses, slotKey)) {
      this.invalidPulses[slotKey] = now + 450;
    }
    if (text) {
      this._setFeedback(text, "warn", 1600, now);
    }
    this.game?.audio?.playSkillBlocked?.();
  }

  _isRageActive(now = Date.now()) {
    return now < (this.rageActiveUntil || 0);
  }

  _addLocalRage(amount, now = Date.now()) {
    if (this.game?.online) return;
    if (!Number.isFinite(amount) || amount <= 0 || this._isRageActive(now)) return;
    const passive = this._ctx("passive").stats || {};
    const prev = this.rage;
    const next = Math.min(RAGE_CONFIG.max, prev + amount);
    this.rage = next;
    if (prev < RAGE_CONFIG.max && next >= RAGE_CONFIG.max) {
      this.game?.audio?.playRageReady?.();
      this._setFeedback("🔥 Nộ đã đầy! Nhấn [R] để kích hoạt", "rage", 2600, now);
    }
    void passive;
  }

  get speedMultiplier() {
    const now = Date.now();
    let mult = 1;
    if (now < this.speedBuffUntil && Number.isFinite(this.speedBuffMult)) {
      mult = Math.max(1, this.speedBuffMult);
    }
    const passive = this._ctx("passive").stats || {};
    if (
      this.avatarId === "boy" &&
      this.sustainedMoveMs >= (Number(passive.sustainedDelayMs) || 2400) &&
      (this.game?.stun || 0) <= 0
    ) {
      mult *= 1 + (Number(passive.speedBonusPct) || 0) / 100;
    }
    return Math.min(1.5, mult);
  }

  get turnGripBonus() {
    const passive = this._ctx("passive").stats || {};
    if (passive.turnGripBonus) return true;
    return Date.now() < this.speedBuffUntil;
  }

  getJumpCooldownMultiplier() {
    const passive = this._ctx("passive").stats || {};
    const mult = Number(passive.jumpCooldownMult);
    return Number.isFinite(mult) && mult > 0 ? mult : 1;
  }

  onPlayerJump() {
    this._addLocalRage(4);
  }

  isPedestrianBumpImmune() {
    const now = Date.now();
    if (now < this.trafficImmuneUntil || now < this.stunImmuneUntil) return true;
    const passive = this._ctx("passive").stats || {};
    return Boolean(passive.pedestrianBumpImmune);
  }

  isTrafficStunImmune() {
    const now = Date.now();
    return now < this.trafficImmuneUntil || now < this.stunImmuneUntil;
  }

  tryConsumeShield(actor) {
    const now = Date.now();
    if (this.shieldHits <= 0 || now >= this.shieldUntil) {
      this.shieldHits = 0;
      this.shieldUntil = 0;
      return false;
    }
    this.shieldHits = Math.max(0, this.shieldHits - 1);
    if (this.shieldHits === 0) {
      this.shieldUntil = 0;
    }
    if (actor) actor.pause = 1.4;
    this.game.collisionCooldown = 1.8;

    if (this.shieldSkillId) {
      const def = getSkillDefinition(this.shieldSkillId);
      const rank = def ? getSkillRankFromList(this.accountSkills, def.id) : 1;
      const stats = def ? getSkillRankStats(def, rank, this.modeId) : null;
      if (stats?.counterSpeedPct > 0) {
        const nextMult = 1 + Math.min(40, stats.counterSpeedPct) / 100;
        this.speedBuffMult = Math.max(this.speedBuffMult, nextMult);
        this.speedBuffUntil = Math.max(
          this.speedBuffUntil,
          now + (stats.counterDurationMs || 1800),
        );
      }
    }
    this._setFeedback("🛡️ Lá chắn đã đỡ đòn va chạm!", "success", 1800, now);
    this.game?.audio?.playSkillCast?.("active2", "shield", this.avatarId);
    return true;
  }

  getStunDurationMultiplier() {
    const now = Date.now();
    if (now < this.stunImmuneUntil) return 0.2;
    const passive = this._ctx("passive").stats || {};
    const mult = Number(passive.stunDurationMult);
    return Number.isFinite(mult) && mult > 0 ? mult : 1;
  }

  getPickupRadiusBonus() {
    const now = Date.now();
    const passive = this._ctx("passive").stats || {};
    let bonus = Number(passive.pickupBonus) || 0;
    if (now < this.pickupBonusUntil) {
      bonus += Number(this.pickupBonusRadius) || 0;
    }
    if (now < this.autoCollectUntil) {
      bonus += Number(this.autoCollectRadius) || 0;
    }
    if (this._isRageActive(now)) {
      const rage = this._ctx("rage").stats || {};
      bonus += Number(rage.magnetRadius) || Number(rage.pickupBonus) || 0;
    }
    const maxCap = this.modeId === "tag-chase" ? 4.0 : 9.0;
    return Math.max(0, Math.min(maxCap, bonus));
  }

  onCharmCollected(tier) {
    this._addLocalRage(RAGE_CONFIG.charmGains[String(tier)] || 6);
  }

  getCharmDurationMultiplier() {
    const passive = this._ctx("passive").stats || {};
    return 1 + Math.max(0, Number(passive.charmBonusPct) || 0) / 100;
  }

  getRewardBonusMultipliers(source = "orb") {
    const now = Date.now();
    const passive = this._ctx("passive").stats || {};
    let expPct = Number(passive.expBonusPct) || 0;
    let coinPct = 0;
    if (source === "landmark" || source === "river") {
      coinPct += Number(passive.landmarkCoinPct) || 0;
    }
    if (this._isRageActive(now)) {
      const rage = this._ctx("rage").stats || {};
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

  onOrbCollected(tier) {
    this._addLocalRage(RAGE_CONFIG.orbGains[tier] || 6);
  }

  onInteractionReward(_source) {
    this._addLocalRage(RAGE_CONFIG.interactionGain);
  }

  _applyEffectsLocally({ slot, def, stats, durationMs }, now = Date.now()) {
    if (!def || !stats) return;

    if (stats.speedPct > 0) {
      const nextMult = 1 + Math.min(40, stats.speedPct) / 100;
      if (now >= this.speedBuffUntil || nextMult >= this.speedBuffMult) {
        this.speedBuffMult = nextMult;
      }
      this.speedBuffUntil = Math.max(this.speedBuffUntil, now + durationMs);
    }

    if (stats.cleanseHalf && (this.game?.stun || 0) > 0) {
      this.game.stun = Math.max(0, this.game.stun * 0.5);
    }
    if (stats.cleanseAll || stats.cleanseSelfAndAllies) {
      if (this.game) this.game.stun = 0;
    }

    if (stats.shieldHits > 0) {
      this.shieldHits = Math.max(this.shieldHits, stats.shieldHits);
      this.shieldUntil = Math.max(this.shieldUntil, now + durationMs);
      this.shieldSkillId = def.id;
    }
    if (stats.slowImmune) {
      this.slowImmuneUntil = Math.max(this.slowImmuneUntil, now + durationMs);
    }
    if (stats.stunImmune || stats.stunImmuneMs) {
      this.stunImmuneUntil = Math.max(
        this.stunImmuneUntil,
        now + (stats.stunImmuneMs || durationMs),
      );
    }
    if (stats.trafficImmune) {
      this.trafficImmuneUntil = Math.max(this.trafficImmuneUntil, now + durationMs);
    }
    if (stats.pickupBonus > 0 && slot !== "rage") {
      this.pickupBonusRadius = Math.max(this.pickupBonusRadius, stats.pickupBonus);
      this.pickupBonusUntil = Math.max(this.pickupBonusUntil, now + durationMs);
    }
    if (stats.autoCollectRadius > 0) {
      this.autoCollectRadius = Math.max(this.autoCollectRadius, stats.autoCollectRadius);
      this.autoCollectUntil = Math.max(this.autoCollectUntil, now + 1800);
    }

    this.activeFxType = def.fxType;
    this.activeFxUntil = Math.max(
      this.activeFxUntil,
      now + Math.max(1200, Math.min(durationMs, 9000)),
    );

    const pos = this.game?.bike?.position;
    if (pos) {
      this.fx.spawnSkillBurst({
        slot,
        fxType: def.fxType,
        x: pos.x,
        y: pos.y,
        z: pos.z,
        zoneRadius:
          stats.zoneRadius ||
          stats.shockwaveRadius ||
          stats.allyRadius ||
          stats.sonicRadius ||
          3.4,
      });
    }
    this.game?.audio?.playSkillCast?.(slot, def.fxType, this.avatarId);
    this._setFeedback(`✨ ${def.name}`, slot === "rage" ? "rage" : "info", 1800, now);
  }

  _performLocalDash(stats) {
    const game = this.game;
    const bike = game?.bike;
    const world = game?.world;
    if (!bike || !world || !Number.isFinite(stats?.dashMeters) || stats.dashMeters <= 0) {
      return;
    }
    const steer = Number(game?.input?.steer) || 0;
    const yaw =
      stats.lateralEvade && steer
        ? bike.motion.heading + Math.sign(steer) * (Math.PI * 0.42)
        : bike.motion.heading;
    const steps = 6;
    let bestX = bike.position.x;
    let bestZ = bike.position.z;
    for (let i = 1; i <= steps; i++) {
      const d = (stats.dashMeters * i) / steps;
      const nx = bike.position.x + Math.sin(yaw) * d;
      const nz = bike.position.z + Math.cos(yaw) * d;
      const gy = world.groundAt(nx, nz, bike.position.y);
      if (!world.canRide(nx, nz, gy)) break;
      bestX = nx;
      bestZ = nz;
    }
    bike.position.x = bestX;
    bike.position.z = bestZ;
    const newY = world.groundAt(bestX, bestZ, bike.position.y);
    if (Number.isFinite(newY)) bike.position.y = newY;
    const kick = bike.transportMode === "bike" ? 6.2 : 4.2;
    if (bike.motion.speed < kick) bike.motion.speed = kick;
  }

  useSkill(slotKey) {
    if (!ACTIVE_SKILL_SLOTS.includes(slotKey)) return false;
    const now = Date.now();
    const game = this.game;
    const stance = cleanStance(game?.bike?.stance, game?.bike?.motion?.speed || 0);
    if (BUSY_STANCES.has(stance)) {
      this._pulseInvalid(slotKey, "Đang tham gia hoạt động · Tạm khóa kỹ năng", now);
      return false;
    }

    const { def, rank, stats } = this._ctx(slotKey);
    if (!def || !stats) return false;
    if(stats.combatSkill && (!game.combat?.available?.() || game.combat.state.action || game.bike.motion.jumpHeight>.03))return false;

    const canBypassStun = Boolean(
      stats.cleanseAll || stats.cleanseHalf || stats.cleanseSelfAndAllies,
    );
    if ((game?.stun || 0) > 0 && !canBypassStun) {
      this._pulseInvalid(slotKey, "Đang bị choáng · Chưa thể dùng chiêu", now);
      return false;
    }

    if (slotKey === "rage") {
      if (this._isRageActive(now)) {
        this._pulseInvalid(slotKey, "Nộ đang kích hoạt!", now);
        return false;
      }
      if (this.rage < RAGE_CONFIG.max) {
        this._pulseInvalid(slotKey, `Chưa đủ 100% Nộ (${Math.floor(this.rage)}%)`, now);
        return false;
      }
    } else if (now < (this.cooldownEnds[slotKey] || 0)) {
      const rem = ((this.cooldownEnds[slotKey] - now) / 1000).toFixed(1);
      this._pulseInvalid(slotKey, `Đang hồi chiêu (${rem}s)`, now);
      return false;
    }

    if (game?.online) {
      if (this.pendingSlot === slotKey && now < this.pendingUntil) {
        return false;
      }
      this.pendingSlot = slotKey;
      this.pendingUntil = now + 400;
      game.online.sendUseSkill(slotKey, {
        heading: game.bike?.motion?.heading || 0,
        steerDir: game.input?.steer || 0,
      });
      return true;
    }

    // Offline / Solo simulation
    if(stats.combatSkill && !game.combat.beginSkill(stats,def.id))return false;
    const passive = this._ctx("passive").stats || {};
    const durationMs = stats.durationMs || 2500;
    if (slotKey === "rage") {
      this.rage = 0;
      this.rageActiveUntil = now + durationMs;
      this.rageFxType = def.fxType;
    } else {
      const cdMs = computeEffectiveCooldownMs(stats.cooldownMs, passive);
      this.cooldownTotals[slotKey] = cdMs;
      this.cooldownEnds[slotKey] = now + cdMs;
      this._addLocalRage(RAGE_CONFIG.activeCastGain, now);
    }

    this._performLocalDash(stats);
    this._applyEffectsLocally({ slot: slotKey, def, rank, stats, durationMs }, now);

    if (stats.bonusCoinOnCast > 0 && this.modeId === "free-roam") {
      game?.handleLocalProgressionGain?.({
        coins: stats.bonusCoinOnCast,
        exp: 15,
        source: "skill",
        label: def.name,
      });
    }
    return true;
  }

  applyServerSkillAck(detail) {
    if (!detail) return;
    const now = Date.now();
    this.pendingSlot = null;
    this.pendingUntil = 0;

    if (Number.isFinite(detail.rage)) {
      this.rage = Math.max(0, Math.min(RAGE_CONFIG.max, Number(detail.rage)));
    }
    if (Number.isFinite(detail.rageActiveRemainingMs)) {
      this.rageActiveUntil =
        detail.rageActiveRemainingMs > 0 ? now + detail.rageActiveRemainingMs : 0;
    }

    if (detail.rejected) {
      const slot = ACTIVE_SKILL_SLOTS.includes(detail.slot) ? detail.slot : "active1";
      if (detail.reason === "COOLDOWN" && Number.isFinite(detail.remainingCdMs)) {
        this.cooldownEnds[slot] = now + detail.remainingCdMs;
      }
      const msgMap = {
        BUSY_STANCE: "Đang bận hoạt động · Tạm khóa kỹ năng",
        STUNNED: "Đang choáng · Chưa thể thi triển",
        COOLDOWN: "Kỹ năng đang hồi chiêu",
        NO_RAGE: "Chưa đủ 100% Nộ",
        RAGE_ACTIVE: "Tuyệt kỹ Nộ đang hiệu lực",
      };
      this._pulseInvalid(slot, msgMap[detail.reason] || "Không thể dùng kỹ năng lúc này", now);
      return;
    }
    if(this.game.combat && 'combatBuff' in detail){
      const offset=Date.now()-detail.serverTime;
      this.game.combat.buff=detail.combatBuff?{...detail.combatBuff,endsAt:detail.combatBuff.endsAt+offset,effects:detail.combatBuff.effects.map(b=>({...b,endsAt:b.endsAt+offset}))}:null;
    }

    const slot = detail.slot;
    const def = getSkillDefinition(detail.skillId) || this._ctx(slot).def;
    const rank = def ? getSkillRankFromList(this.accountSkills, def.id) : detail.rank || 1;
    const stats = def ? getSkillRankStats(def, rank, this.modeId) : {};
    const durationMs = Number(detail.durationMs) || stats?.durationMs || 2500;

    if (slot === "rage") {
      this.rage = 0;
      this.rageActiveUntil = now + durationMs;
      this.rageFxType = def?.fxType || detail.fxType || null;
    } else if (slot === "active1" || slot === "active2") {
      const cdMs = Number(detail.cooldownMs) || stats?.cooldownMs || 9000;
      this.cooldownTotals[slot] = cdMs;
      this.cooldownEnds[slot] = now + cdMs;
    }

    this._applyEffectsLocally({ slot, def, rank, stats, durationMs }, now);
  }

  applyServerRageSync(detail) {
    if (!detail) return;
    const now = Date.now();
    const prev = this.rage;
    if (Number.isFinite(detail.rage)) {
      this.rage = Math.max(0, Math.min(RAGE_CONFIG.max, Number(detail.rage)));
    }
    if (Number.isFinite(detail.rageActiveRemainingMs)) {
      this.rageActiveUntil =
        detail.rageActiveRemainingMs > 0 ? now + detail.rageActiveRemainingMs : 0;
    }
    if (detail.cooldowns && typeof detail.cooldowns === "object") {
      if (Number.isFinite(detail.cooldowns.active1Ms)) {
        this.cooldownEnds.active1 =
          detail.cooldowns.active1Ms > 0 ? now + detail.cooldowns.active1Ms : 0;
      }
      if (Number.isFinite(detail.cooldowns.active2Ms)) {
        this.cooldownEnds.active2 =
          detail.cooldowns.active2Ms > 0 ? now + detail.cooldowns.active2Ms : 0;
      }
    }
    if (prev < RAGE_CONFIG.max && this.rage >= RAGE_CONFIG.max) {
      this.game?.audio?.playRageReady?.();
      this._setFeedback("🔥 Nộ đã đầy! Nhấn [R] để bùng nổ", "rage", 2600, now);
    }
  }

  update(dt, elapsed) {
    const now = Date.now();
    if (this.shieldHits > 0 && now >= this.shieldUntil) {
      this.shieldHits = 0;
      this.shieldUntil = 0;
    }
    if (this.feedback && now >= this.feedback.until) {
      this.feedback = null;
    }
    for (const k of ACTIVE_SKILL_SLOTS) {
      if (this.invalidPulses[k] && now >= this.invalidPulses[k]) {
        this.invalidPulses[k] = 0;
      }
    }

    const speed = Math.abs(this.game?.bike?.motion?.speed || 0);
    if (
      this.game?.sessionActive !== false &&
      (!this.game?.online || this.game.online.canMove) &&
      speed >= RAGE_CONFIG.minMoveSpeed
    ) {
      this.sustainedMoveMs = Math.min(10000, this.sustainedMoveMs + dt * 1000);
      if (!this.game?.online) {
        const passive = this._ctx("passive").stats || {};
        const moveMult = 1 + (Number(passive.moveRagePct) || 0) / 100;
        this._addLocalRage(dt * RAGE_CONFIG.moveRatePerSec * moveMult, now);
      }
    } else if (speed < 1.2) {
      this.sustainedMoveMs = 0;
    }

    const rageActive = this._isRageActive(now);
    const activeFxType = rageActive
      ? this.rageFxType || this._ctx("rage").def?.fxType
      : now < this.activeFxUntil
        ? this.activeFxType
        : null;

    this.fx.update(dt, elapsed, this.game?.bike?.position, {
      rageActive,
      shielded: this.shieldHits > 0 && now < this.shieldUntil,
      activeFxType,
    });
  }

  getHudSummary() {
    const now = Date.now();
    const passiveCtx = this._ctx("passive");
    const passiveStats = passiveCtx.stats || {};
    const passiveActive =
      this.avatarId === "boy"
        ? this.sustainedMoveMs >= (Number(passiveStats.sustainedDelayMs) || 2400)
        : true;

    const slotSummary = (slotKey) => {
      const { def, rank, stats } = this._ctx(slotKey);
      const isRage = slotKey === "rage";
      const remainingCdMs = isRage
        ? 0
        : Math.max(0, (this.cooldownEnds[slotKey] || 0) - now);
      const totalCdMs = isRage
        ? 1
        : Math.max(1, this.cooldownTotals[slotKey] || stats?.cooldownMs || 9000);
      const rageActive = isRage && this._isRageActive(now);
      const activeRemainingMs = rageActive
        ? Math.max(0, this.rageActiveUntil - now)
        : 0;
      const ready = isRage
        ? !rageActive && this.rage >= RAGE_CONFIG.max
        : remainingCdMs <= 0;

      return {
        id: def?.id || `${this.avatarId}-${slotKey}`,
        name: def?.name || slotKey,
        shortLabel: def?.shortLabel || def?.name || slotKey,
        rank,
        fxType: def?.fxType || "",
        keyLabel: def?.keyLabel || (isRage ? "R" : slotKey === "active1" ? "Q" : "E"),
        ready,
        remainingCdMs,
        totalCdMs,
        activeRemainingMs,
        rageActive,
        invalidPulse: now < (this.invalidPulses[slotKey] || 0),
      };
    };

    const rageValue = Math.max(0, Math.min(100, Math.floor(this.rage)));
    const rageProgress = Math.max(0, Math.min(1, this.rage / RAGE_CONFIG.max));

    return {
      accentColor: getAvatarAccentColor(this.avatarId),
      rageValue,
      rageProgress,
      rageReady: !this._isRageActive(now) && this.rage >= RAGE_CONFIG.max,
      passive: {
        name: passiveCtx.def?.name || "Bị động",
        shortLabel: passiveCtx.def?.shortLabel || "Bị động",
        rank: passiveCtx.rank || 1,
        active: passiveActive,
      },
      active1: slotSummary("active1"),
      active2: slotSummary("active2"),
      rage: slotSummary("rage"),
      feedback: this.feedback && now < this.feedback.until ? this.feedback : null,
    };
  }

  dispose() {
    this.fx?.dispose?.();
  }
}
