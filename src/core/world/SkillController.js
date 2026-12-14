import { cleanAvatarId, cleanStance, DEFAULT_AVATAR_ID } from "../network/protocol.js";
import { DEFAULT_GAME_MODE_ID } from "../../modules/game-modes/registry.js";
import { isAvatarUnlockedForAccount } from "../progression/progressionCatalog.js";
import {
  BATTLE_SLOT_KEYS,
  BATTLE_SLOT_LABELS,
  computeEffectiveCooldownMs,
  getAvatarAccentColor,
  getSkillByAvatarAndSlot,
  getSkillDefinition,
  getSkillRankFromList,
  getSkillRankStats,
  isSkillUnlockedForCharacter,
  RAGE_CONFIG,
  resolveEquippedSkillId,
  resolveSkillSlotAlias,
  sanitizeAccountLoadouts,
} from "../progression/skillsCatalog.js";
import { resolveRangedAimTarget } from "../combat/rules.js";
import { SkillSceneFX } from "./SkillSceneFX.js";

const BUSY_STANCES = new Set(["cafe", "snack", "fish", "ride"]);

export class SkillController {
  constructor(game) {
    this.game = game;
    this.fx = new SkillSceneFX(game?.scene || null);
    this.accountSkills = [];
    this.accountCharacters = [];
    this.accountLoadouts = {};

    this.rage = 0;
    this.rageActiveUntil = 0;
    this.rageFxType = null;

    this.cooldownEndsBySkill = {};
    this.cooldownTotalsBySkill = {};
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
    this.invalidPulses = {
      slot1: 0,
      slot2: 0,
      slot3: 0,
      slot4: 0,
      slot5: 0,
      active1: 0,
      active2: 0,
      rage: 0,
    };
  }

  get avatarId() {
    return cleanAvatarId(this.game?.bike?.avatarId || DEFAULT_AVATAR_ID);
  }

  get modeId() {
    return this.game?.gameMode?.modeId || DEFAULT_GAME_MODE_ID;
  }

  getCharacterLevel(avatarId = this.avatarId) {
    const cleanId = cleanAvatarId(avatarId);
    const chars =
      this.accountCharacters?.length > 0
        ? this.accountCharacters
        : Array.isArray(this.game?.session?.account?.characters)
          ? this.game.session.account.characters
          : [];
    const found = chars.find((c) => c.avatarId === cleanId);
    if (found && Number.isFinite(Number(found.level))) {
      return Math.max(1, Math.floor(Number(found.level)));
    }
    const activeSelected = cleanAvatarId(
      this.game?.session?.account?.selectedAvatar || this.avatarId,
    );
    if (cleanId === activeSelected) {
      return Math.max(
        1,
        Math.floor(
          Number(this.game?.combatStats?.level) ||
            Number(this.game?.session?.account?.level) ||
            1,
        ),
      );
    }
    return 1;
  }

  isAvatarUnlocked(avatarId = this.avatarId) {
    const cleanId = cleanAvatarId(avatarId);
    const chars =
      this.accountCharacters?.length > 0
        ? this.accountCharacters
        : Array.isArray(this.game?.session?.account?.characters)
          ? this.game.session.account.characters
          : [];
    if (chars.length === 0) return true;
    return isAvatarUnlockedForAccount(cleanId, {
      characters: chars,
      level: this.getCharacterLevel(cleanId),
    });
  }

  _ctx(slotInput) {
    if (slotInput === "passive") {
      const def = getSkillByAvatarAndSlot(this.avatarId, "passive");
      const rank = def ? getSkillRankFromList(this.accountSkills, def.id) : 1;
      const stats = def ? getSkillRankStats(def, rank, this.modeId) : null;
      return {
        slotKey: "passive",
        def,
        rank,
        stats,
        unlocked: true,
        equipped: Boolean(def),
      };
    }
    const charLevel = this.getCharacterLevel(this.avatarId);
    const avatarUnlocked = this.isAvatarUnlocked(this.avatarId);
    const loadout = this.accountLoadouts?.[this.avatarId] || null;
    const resolved = resolveEquippedSkillId(loadout, this.avatarId, slotInput, {
      characterLevel: charLevel,
      avatarUnlocked,
    });
    const def = resolved.def;
    const rank = def ? getSkillRankFromList(this.accountSkills, def.id) : 1;
    const unlocked = Boolean(
      def && isSkillUnlockedForCharacter(def, charLevel, avatarUnlocked),
    );
    const stats = def ? getSkillRankStats(def, rank, this.modeId) : null;
    return {
      slotKey: resolved.slotKey,
      def,
      rank,
      stats,
      unlocked,
      equipped: Boolean(def),
    };
  }

  syncAccountSkills(skillsList = []) {
    this.accountSkills = Array.isArray(skillsList) ? [...skillsList] : [];
  }

  syncAccountLoadouts(loadouts = null, characters = null) {
    if (Array.isArray(characters)) {
      this.accountCharacters = [...characters];
    }
    if (loadouts && typeof loadouts === "object") {
      const chars =
        this.accountCharacters?.length > 0
          ? this.accountCharacters
          : Array.isArray(this.game?.session?.account?.characters)
            ? this.game.session.account.characters
            : [];
      this.accountLoadouts = sanitizeAccountLoadouts(loadouts, {
        characters: chars,
      });
    }
    // Intentionally never clears cooldownEndsBySkill or rage when swapping slots.
  }

  getCooldownRemainingMs(skillId, now = Date.now()) {
    if (!skillId) return 0;
    return Math.max(0, (this.cooldownEndsBySkill[skillId] || 0) - now);
  }

  _getEquippedRageKeyLabel() {
    for (const key of BATTLE_SLOT_KEYS) {
      const ctx = this._ctx(key);
      if (ctx.def?.category === "rage") {
        return BATTLE_SLOT_LABELS[key] || "R";
      }
    }
    return "R";
  }

  resetSessionBuffs({ keepRage = true } = {}) {
    if (!keepRage) {
      this.rage = 0;
    }
    this.rageActiveUntil = 0;
    this.rageFxType = null;
    this.cooldownEndsBySkill = {};
    this.cooldownTotalsBySkill = {};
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
    this.invalidPulses = {
      slot1: 0,
      slot2: 0,
      slot3: 0,
      slot4: 0,
      slot5: 0,
      active1: 0,
      active2: 0,
      rage: 0,
    };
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
    const prev = this.rage;
    const next = Math.min(RAGE_CONFIG.max, prev + amount);
    this.rage = next;
    if (prev < RAGE_CONFIG.max && next >= RAGE_CONFIG.max) {
      this.game?.audio?.playRageReady?.();
      const rageKey = this._getEquippedRageKeyLabel();
      this._setFeedback(
        `🔥 Nộ đã đầy! Nhấn [${rageKey}] để kích hoạt`,
        "rage",
        2600,
        now,
      );
    }
  }

  get speedMultiplier() {
    const now = Date.now();
    let mult = 1;
    if (now < this.speedBuffUntil && Number.isFinite(this.speedBuffMult)) {
      mult = Math.max(1, this.speedBuffMult);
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

  isSlowImmune() {
    return Date.now() < this.slowImmuneUntil;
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
    if (this.game) this.game.collisionCooldown = 1.8;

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
    return 0;
  }

  onCharmCollected(tier) {
    this._addLocalRage(RAGE_CONFIG.charmGains[String(tier)] || 6);
  }

  getCharmDurationMultiplier() {
    return 1;
  }

  getRewardBonusMultipliers(_source = "orb") {
    return { expMult: 1, coinMult: 1 };
  }

  onOrbCollected(tier) {
    this._addLocalRage(RAGE_CONFIG.orbGains[tier] || 6);
  }

  onInteractionReward(_source) {
    this._addLocalRage(RAGE_CONFIG.interactionGain);
  }

  _resolveSkillDestination(pos, heading, stats) {
    if (!pos) return null;
    const range = Math.max(3, Number(stats?.range) || 12);
    const arcRad = ((Number(stats?.arc) || 105) * Math.PI) / 180;
    const game = this.game;
    const targets = [];
    const pvpOpp = game?.pvp?.getOpponentTarget?.();
    if (pvpOpp && (pvpOpp.hp || 0) > 0) {
      targets.push(pvpOpp);
    }
    for (const entry of game?.monsters?.entries?.values?.() || []) {
      const mob = entry?.data || entry?.mob;
      if (mob && mob.alive !== false && (mob.hp || 0) > 0) {
        targets.push(mob);
      }
    }
    if (game?.combat?.dummy && game.combat.dummy.hp > 0) {
      targets.push(game.combat.dummy);
    }
    const canStand = game?.combat?.canStand
      ? (x, z, y) => game.combat.canStand(x, z, y)
      : null;
    return resolveRangedAimTarget(pos, heading, targets, range, arcRad, canStand);
  }

  _applyEffectsLocally({ slot, def, stats, durationMs, dest = null, heading = null }, now = Date.now()) {
    if (!def || !stats) return;
    const isRage = def.category === "rage" || slot === "rage";
    const isRangedSpell =
      !stats.selfAura &&
      (Boolean(stats.rangedCast) ||
        ["scholar", "ao-dai-woman"].includes(this.avatarId));

    const speedBonus = Math.max(
      Number(stats.speedPct) || 0,
      Number(stats.allySpeedPct) || 0,
    );
    if (speedBonus > 0) {
      const nextMult = 1 + Math.min(40, speedBonus) / 100;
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

    const showCasterAura =
      isRage ||
      Boolean(stats.shieldHits > 0) ||
      Boolean(stats.selfAura) ||
      (!isRangedSpell &&
        Boolean(stats.defPct > 0 || stats.atkPct > 0 || stats.speedPct > 0 || stats.allySpeedPct > 0));
    if (showCasterAura) {
      this.activeFxType = def.fxType;
      this.activeFxUntil = Math.max(
        this.activeFxUntil,
        now + Math.max(1200, Math.min(durationMs, 9000)),
      );
    } else if (now >= (this.activeFxUntil || 0)) {
      this.activeFxType = null;
      this.activeFxUntil = 0;
    }

    const pos = this.game?.bike?.position;
    if (pos) {
      const targetPt =
        dest ||
        (isRangedSpell
          ? this._resolveSkillDestination(
              pos,
              Number.isFinite(heading) ? heading : (this.game?.bike?.motion?.heading || 0),
              stats,
            )?.targetPoint
          : null);
      if (isRangedSpell && targetPt && Number.isFinite(targetPt.x) && Number.isFinite(targetPt.z)) {
          const destGroundY = this.game?.world?.groundAt?.(targetPt.x, targetPt.z, pos.y);
          this.fx.spawnSkillProjectile({
            slot,
            category: def.category,
            isRage,
            fxType: def.fxType,
            animStyle: stats.animStyle,
            martialStyle: stats.martialStyle || def.martialStyle,
            skillTier: stats.skillTier || def.skillTier || 1,
            originX: pos.x,
            originY: pos.y,
            originZ: pos.z,
            destX: targetPt.x,
            destY: Number.isFinite(destGroundY) ? destGroundY : pos.y,
            destZ: targetPt.z,
            burstRadius:
              Number(stats.aoeRadius) ||
              (isRage ? 4.8 : 3.0),
          });
      } else {
        this.fx.spawnSkillBurst({
          slot,
          category: def.category,
          isRage,
          fxType: def.fxType,
          animStyle: stats.animStyle,
          martialStyle: stats.martialStyle || def.martialStyle,
          skillTier: stats.skillTier || def.skillTier || 1,
          x: pos.x,
          y: pos.y,
          z: pos.z,
          zoneRadius:
            stats.zoneRadius ||
            stats.shockwaveRadius ||
            stats.allyRadius ||
            stats.range ||
            3.4,
        });
      }
    }
    this.game?.audio?.playSkillCast?.(isRage ? "rage" : slot, def.fxType, this.avatarId);
    const formTitle = stats.martialFormName || def.martialFormName;
    this._setFeedback(
      formTitle ? `✨ ${def.name} · ${formTitle}` : `✨ ${def.name}`,
      isRage ? "rage" : "info",
      1800,
      now,
    );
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

  useSkill(slotInput) {
    const alias = resolveSkillSlotAlias(slotInput);
    if (!alias) return false;

    const now = Date.now();
    const game = this.game;
    if (game?.pvp?.isCountdownActive?.()) {
      this._pulseInvalid(
        alias,
        "Đang đếm ngược bắt đầu trận PvP…",
        now,
      );
      return false;
    }
    const stance = cleanStance(game?.bike?.stance, game?.bike?.motion?.speed || 0);
    if (BUSY_STANCES.has(stance)) {
      this._pulseInvalid(
        alias,
        "Đang tham gia hoạt động · Tạm khóa kỹ năng",
        now,
      );
      return false;
    }

    const { slotKey, def, rank, stats, unlocked, equipped } = this._ctx(slotInput);
    const uiSlot = slotKey || alias;
    if (!equipped || !def || !stats) {
      this._pulseInvalid(
        uiSlot,
        "Ô kỹ năng đang trống · Mở Kỹ năng để trang bị",
        now,
      );
      return false;
    }
    if (!unlocked) {
      this._pulseInvalid(
        uiSlot,
        `Cần Lv.${def.unlockLevel} để mở khóa ${def.name}`,
        now,
      );
      return false;
    }

    const canBypassStun = Boolean(
      stats.cleanseAll || stats.cleanseHalf || stats.cleanseSelfAndAllies,
    );
    if (
      stats.combatSkill &&
      game?.combat &&
      (!game.combat.available?.(canBypassStun) ||
        game.combat.state?.action ||
        (game.bike?.motion?.jumpHeight || 0) > 0.03)
    ) {
      return false;
    }

    if ((game?.stun || 0) > 0 && !canBypassStun) {
      this._pulseInvalid(uiSlot, "Đang bị choáng · Chưa thể dùng chiêu", now);
      return false;
    }

    const isRage = def.category === "rage";
    if (isRage) {
      if (this._isRageActive(now)) {
        this._pulseInvalid(uiSlot, "Nộ đang kích hoạt!", now);
        return false;
      }
      if (this.rage < RAGE_CONFIG.max) {
        this._pulseInvalid(
          uiSlot,
          `Chưa đủ 100% Nộ (${Math.floor(this.rage)}%)`,
          now,
        );
        return false;
      }
    } else {
      const remMs = this.getCooldownRemainingMs(def.id, now);
      if (remMs > 0) {
        const rem = (remMs / 1000).toFixed(1);
        this._pulseInvalid(uiSlot, `Đang hồi chiêu (${rem}s)`, now);
        return false;
      }
    }

    const rawHeading = game?.bike?.motion?.heading || 0;
    const isRangedSkill =
      !stats.selfAura &&
      (Boolean(stats.rangedCast) ||
        ["scholar", "ao-dai-woman"].includes(this.avatarId));
    const aim = isRangedSkill && game?.bike?.position
      ? this._resolveSkillDestination(game.bike.position, rawHeading, stats)
      : null;
    const castHeading = aim && Number.isFinite(aim.heading) ? aim.heading : rawHeading;
    if (aim?.target && game?.bike) {
      game.bike.motion.heading = castHeading;
      game.bike.rotation.y = castHeading;
    }

    if (game?.online) {
      if (this.pendingSlot === uiSlot && now < this.pendingUntil) {
        return false;
      }
      this.pendingSlot = uiSlot;
      this.pendingUntil = now + 400;
      game.online.sendUseSkill(uiSlot, {
        heading: castHeading,
        steerDir: game.input?.steer || 0,
        targetPoint: aim?.targetPoint || null,
      });
      return true;
    }

    // Offline / Solo simulation
    this._performLocalDash(stats);
    const postDashAim = isRangedSkill && game?.bike?.position
      ? this._resolveSkillDestination(game.bike.position, castHeading, stats)
      : aim;
    const targetPoint = postDashAim?.targetPoint || aim?.targetPoint || null;
    if (stats.combatSkill && game?.combat) {
      if (
        !game.combat.beginSkill(
          {
            ...stats,
            fxType: def.fxType,
            martialStyle: stats.martialStyle || def.martialStyle,
            martialFormName: stats.martialFormName || def.martialFormName,
            skillTier: stats.skillTier || def.skillTier || 1,
            targetPoint,
          },
          def.id,
        )
      ) {
        return false;
      }
    } else if (stats.healPct > 0 && game?.combatStats) {
      game.combatStats.hp = Math.min(
        game.combatStats.maxHp,
        game.combatStats.hp +
          Math.round((game.combatStats.maxHp * stats.healPct) / 100),
      );
    }

    const passive = this._ctx("passive").stats || {};
    const durationMs = stats.durationMs || 2500;
    if (isRage) {
      this.rage = 0;
      this.rageActiveUntil = now + durationMs;
      this.rageFxType = def.fxType;
    } else {
      const cdMs = computeEffectiveCooldownMs(stats.cooldownMs, passive);
      this.cooldownTotalsBySkill[def.id] = cdMs;
      this.cooldownEndsBySkill[def.id] = now + cdMs;
      if (uiSlot === "slot1" || uiSlot === "active1") {
        this.cooldownTotals.active1 = cdMs;
        this.cooldownEnds.active1 = now + cdMs;
      } else if (uiSlot === "slot2" || uiSlot === "active2") {
        this.cooldownTotals.active2 = cdMs;
        this.cooldownEnds.active2 = now + cdMs;
      }
      this._addLocalRage(RAGE_CONFIG.activeCastGain, now);
    }

    this._applyEffectsLocally(
      { slot: uiSlot, def, rank, stats, durationMs, dest: targetPoint, heading: castHeading },
      now,
    );
    return true;
  }

  _syncServerCooldownMap(cooldowns, now = Date.now()) {
    if (!cooldowns || typeof cooldowns !== "object") return;
    if (cooldowns.bySkill && typeof cooldowns.bySkill === "object") {
      for (const [skillId, remMs] of Object.entries(cooldowns.bySkill)) {
        const cleanRem = Math.max(0, Number(remMs) || 0);
        this.cooldownEndsBySkill[skillId] = cleanRem > 0 ? now + cleanRem : 0;
      }
    }
    if (Number.isFinite(cooldowns.active1Ms)) {
      this.cooldownEnds.active1 =
        cooldowns.active1Ms > 0 ? now + cooldowns.active1Ms : 0;
    }
    if (Number.isFinite(cooldowns.active2Ms)) {
      this.cooldownEnds.active2 =
        cooldowns.active2Ms > 0 ? now + cooldowns.active2Ms : 0;
    }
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
        detail.rageActiveRemainingMs > 0
          ? now + detail.rageActiveRemainingMs
          : 0;
    }
    this._syncServerCooldownMap(detail.cooldowns, now);

    if (detail.rejected) {
      const slot =
        resolveSkillSlotAlias(detail.slot) || detail.slot || "slot1";
      if (
        detail.reason === "COOLDOWN" &&
        Number.isFinite(detail.remainingCdMs)
      ) {
        const cdSkillId = detail.skillId || this._ctx(slot).def?.id;
        if (cdSkillId) {
          this.cooldownEndsBySkill[cdSkillId] = now + detail.remainingCdMs;
        }
        if (slot === "slot1" || slot === "active1") {
          this.cooldownEnds.active1 = now + detail.remainingCdMs;
        } else if (slot === "slot2" || slot === "active2") {
          this.cooldownEnds.active2 = now + detail.remainingCdMs;
        }
      }
      const msgMap = {
        BUSY_STANCE: "Đang bận hoạt động · Tạm khóa kỹ năng",
        STUNNED: "Đang choáng · Chưa thể thi triển",
        COOLDOWN: "Kỹ năng đang hồi chiêu",
        NO_RAGE: "Chưa đủ 100% Nộ",
        RAGE_ACTIVE: "Tuyệt kỹ Nộ đang hiệu lực",
        NOT_EQUIPPED: "Ô kỹ năng đang trống · Mở Kỹ năng để trang bị",
        SKILL_LOCKED: detail.unlockLevel
          ? `Cần Lv.${detail.unlockLevel} để dùng kỹ năng này`
          : "Kỹ năng chưa mở khóa",
      };
      this._pulseInvalid(
        slot,
        msgMap[detail.reason] || "Không thể dùng kỹ năng lúc này",
        now,
      );
      return;
    }

    if (this.game?.combat && "combatBuff" in detail) {
      const offset = Date.now() - detail.serverTime;
      this.game.combat.buff = detail.combatBuff
        ? {
            ...detail.combatBuff,
            endsAt: detail.combatBuff.endsAt + offset,
            effects: detail.combatBuff.effects.map((b) => ({
              ...b,
              endsAt: b.endsAt + offset,
            })),
          }
        : null;
    }

    const slot = resolveSkillSlotAlias(detail.slot) || detail.slot || "slot1";
    const def = getSkillDefinition(detail.skillId) || this._ctx(slot).def;
    const rank = def
      ? getSkillRankFromList(this.accountSkills, def.id)
      : detail.rank || 1;
    const stats = def ? getSkillRankStats(def, rank, this.modeId) : {};
    const durationMs = Number(detail.durationMs) || stats?.durationMs || 2500;
    const isRage =
      def?.category === "rage" ||
      detail.category === "rage" ||
      detail.slot === "rage";

    if (isRage) {
      this.rage = 0;
      this.rageActiveUntil = now + durationMs;
      this.rageFxType = def?.fxType || detail.fxType || null;
    } else if (def?.id) {
      const cdMs = Number(detail.cooldownMs) || stats?.cooldownMs || 9000;
      this.cooldownTotalsBySkill[def.id] = cdMs;
      this.cooldownEndsBySkill[def.id] = now + cdMs;
      if (slot === "slot1" || slot === "active1") {
        this.cooldownTotals.active1 = cdMs;
        this.cooldownEnds.active1 = now + cdMs;
      } else if (slot === "slot2" || slot === "active2") {
        this.cooldownTotals.active2 = cdMs;
        this.cooldownEnds.active2 = now + cdMs;
      }
    }

    const dest =
      Number.isFinite(detail.destX) && Number.isFinite(detail.destZ)
        ? {
            x: Number(detail.destX),
            y: Number.isFinite(detail.destY) ? Number(detail.destY) : undefined,
            z: Number(detail.destZ),
          }
        : null;
    this._applyEffectsLocally({ slot, def, rank, stats, durationMs, dest, heading: detail.heading }, now);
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
        detail.rageActiveRemainingMs > 0
          ? now + detail.rageActiveRemainingMs
          : 0;
    }
    this._syncServerCooldownMap(detail.cooldowns, now);
    if (prev < RAGE_CONFIG.max && this.rage >= RAGE_CONFIG.max) {
      this.game?.audio?.playRageReady?.();
      const rageKey = this._getEquippedRageKeyLabel();
      this._setFeedback(
        `🔥 Nộ đã đầy! Nhấn [${rageKey}] để bùng nổ`,
        "rage",
        2600,
        now,
      );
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
    for (const k of Object.keys(this.invalidPulses)) {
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

    const shielded = this.shieldHits > 0 && now < this.shieldUntil;
    this.fx.update(dt, elapsed, this.game?.bike?.position, {
      rageActive,
      shielded,
      showCasterAura: rageActive || shielded || now < this.activeFxUntil,
      activeFxType,
    });
  }

  getAutoCombatSkills() {
    if (this.pendingSlot && Date.now() < this.pendingUntil) return [];
    return Object.values(this.getHudSummary().slots)
      .filter(slot => slot.ready)
      .map(slot => ({ slotKey: slot.slotKey, stats: this._ctx(slot.slotKey).stats }))
      .filter(slot => slot.stats?.combatSkill);
  }

  getHudSummary() {
    const now = Date.now();
    const passiveCtx = this._ctx("passive");
    const slots = {};

    for (const slotKey of BATTLE_SLOT_KEYS) {
      const { def, rank, stats, unlocked } = this._ctx(slotKey);
      const equipped = Boolean(def);
      const isRage = def?.category === "rage";
      const remainingCdMs =
        equipped && !isRage ? this.getCooldownRemainingMs(def.id, now) : 0;
      const totalCdMs =
        equipped && !isRage
          ? Math.max(
              1,
              this.cooldownTotalsBySkill[def.id] || stats?.cooldownMs || 9000,
            )
          : 1;
      const rageActive = isRage && this._isRageActive(now);
      const activeRemainingMs = rageActive
        ? Math.max(0, this.rageActiveUntil - now)
        : 0;
      const ready =
        equipped &&
        unlocked &&
        (isRage
          ? !rageActive && this.rage >= RAGE_CONFIG.max
          : remainingCdMs <= 0);

      slots[slotKey] = {
        slotKey,
        id: def?.id || null,
        name: def?.name || "Ô trống",
        shortLabel: def ? def.shortLabel || def.name : "Trống",
        rank: equipped ? rank : 0,
        fxType: def?.fxType || "",
        keyLabel: BATTLE_SLOT_LABELS[slotKey],
        equipped,
        unlocked: Boolean(equipped && unlocked),
        unlockLevel: def?.unlockLevel || 1,
        isRage: Boolean(isRage),
        category: def?.category || "empty",
        ready,
        remainingCdMs,
        totalCdMs,
        activeRemainingMs,
        rageActive,
        invalidPulse: now < (this.invalidPulses[slotKey] || 0),
      };
    }

    const rageValue = Math.max(0, Math.min(100, Math.floor(this.rage)));
    const rageProgress = Math.max(0, Math.min(1, this.rage / RAGE_CONFIG.max));
    const equippedRageSlot =
      Object.values(slots).find((s) => s.isRage) || slots.slot3;

    return {
      accentColor: getAvatarAccentColor(this.avatarId),
      characterLevel: this.getCharacterLevel(this.avatarId),
      rageValue,
      rageProgress,
      rageReady: !this._isRageActive(now) && this.rage >= RAGE_CONFIG.max,
      passive: {
        name: passiveCtx.def?.name || "Bị động",
        shortLabel: passiveCtx.def?.shortLabel || "Bị động",
        rank: passiveCtx.rank || 1,
        active: true,
      },
      slots,
      active1: slots.slot1,
      active2: slots.slot2,
      rage: equippedRageSlot,
      feedback: this.feedback && now < this.feedback.until ? this.feedback : null,
    };
  }

  dispose() {
    this.fx?.dispose?.();
  }
}
