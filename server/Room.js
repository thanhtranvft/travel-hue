import { randomUUID } from "node:crypto";
import { boatHull, boatHullsOverlap } from "../src/core/world/boatCollision.js";
import {
  cleanAvatarId,
  cleanBoatIndex,
  cleanCharmTier,
  cleanPlayerName,
  cleanStance,
  MAX_PLAYERS,
  PEDAL_BOAT_COUNT,
  PLAYER_COLORS,
  PROTOCOL_VERSION,
  sweptContact,
} from "../src/core/network/protocol.js";
import {
  applyCharacterExpGain,
  BINOCULARS_RENTAL_COST_COINS,
  buildAccountCharacters,
  computeBinocularsKissExp,
  expRequiredForLevel,
  getFirstUnlockedAvatarForAccount,
  getLevelTitle,
  getMaxCharacterLevel,
  isAvatarUnlockedForAccount,
  PROGRESSION_CONFIG,
} from "../src/core/progression/progressionCatalog.js";
import {
  BATTLE_SLOT_KEYS,
  computeEffectiveCooldownMs,
  getSkillByAvatarAndSlot,
  getSkillLevelMilestonesForLevel,
  getSkillRankFromList,
  getSkillRankStats,
  RAGE_CONFIG,
  resolveEquippedSkillId,
  resolveSkillSlotAlias,
  sanitizeAccountLoadouts,
} from "../src/core/progression/skillsCatalog.js";
import {
  calculateCombatDamage,
  computeCharacterStats,
  computePvpCharacterStats,
  getClassArchetypeForAvatar,
  getTrafficCollisionDamage,
  HP_RULES,
  normalizeTrafficActorType,
} from "../src/core/progression/statsCatalog.js";
import {
  DEFAULT_QUICK_SLOTS,
  GEAR_SLOTS,
  PVP_HEAL_EFFICIENCY,
  PVP_HEAL_MAX_USES,
  deriveLegacyCharmInventory,
  emptyGearLoadout,
  getItemDefinition,
  inventoryListToMap,
  inventoryMapToList,
  isConsumableCharm,
  isItemOwnedByAvatar,
  migrateLegacyCharmInventory,
  sanitizeAccountInventory,
  sanitizeAccountQuickSlotsMap,
  sanitizeCharacterGear,
  sanitizeGearEnhancementsMap,
  sanitizeInventoryByAvatar,
  sanitizeQuickSlots,
  speedItemIdForTier,
  tierForSpeedItemId,
} from "../src/core/progression/itemsCatalog.js";
import {
  getTalentMilestonesOnGain,
  sanitizeTalentResetState,
  sanitizeTalentsByAvatar,
} from "../src/core/progression/talentsCatalog.js";
import { getMonsterSpec, rollMonsterLoot } from "../src/core/combat/monstersCatalog.js";
import {
  generateRegionExpOrbs,
  ORB_TIERS,
  randomOrbRefreshMs,
} from "../src/core/world/expOrbs.js";
import {
  CHARM_TIERS,
  emptyCharmInventory,
  generateRegionCharms,
  randomCharmRefreshMs,
} from "../src/core/world/speedCharms.js";
import {
  nearestPoint,
  inside,
  insideBoxed,
  polyBox,
  polyHits,
} from "../src/core/shared/geography/geometry.js";
const regionPathCache = new WeakMap();
const RECENT_POSE_TTL_MS = 30 * 60 * 1000;
const RECENT_POSE_MAX_ENTRIES = 1000;
import { roadWidth } from "../src/core/world/roadProfile.js";
import { resolveStreetRespawnPoint } from "../src/core/world/streetPlacement.js";
import {
  BOARDWALK_Y,
  TRUONG_TIEN_ID,
  roadSurfaceHeight,
} from "../src/core/world/roadSurface.js";
import {
  TRUONG_TIEN_ROAD_HALF,
  TRUONG_TIEN_WALK_INNER,
  TRUONG_TIEN_WALK_OUTER,
  truongTienDeckQuery,
} from "../src/modules/areas/truong-tien/model/deckGeometry.js";
import {
  lateralBridgeHeight,
  stitchMainBoardwalk,
} from "../src/modules/areas/south-bank/model/boardwalkGeometry.js";
import { spacedSpawn } from './spawn.js';

import {
  cleanGameModeId,
  DEFAULT_GAME_MODE_ID,
  getGameMode,
  roomKeyFor,
} from "../src/modules/game-modes/serverRegistry.js";

import onlineConfig from "../src/data/online-config.json" with { type: "json" };

const BOARDWALK_WAY_IDS = new Set([683633953, 1167513733, 1167513732]);
const LATERAL_BOARDWALK_IDS = new Set([1473289702, 1493443035, 1493443034, 1493443036]);

// One server room manager per process. Each (region, gameMode) room allows up to 10 players independently.
import { handleCombat, tickCombat, publicCombat, combatPath, castCombatSkill, combatAllowed, ensureRoomMonsters, tickRoomMonsters } from './combat.js';
import {
  challengePvp,
  forfeitPvp,
  getActivePvpOpponent,
  hasPendingPvpInvite,
  onPlayerLeavePvp,
  onPvpPlayerDefeated,
  respondPvp,
  tickPvpDuels,
} from './pvp.js';
import {effectiveCombatStats} from '../src/core/progression/combatSkills.js';
import { sweepMove, footStance as footStanceForCombat } from '../src/core/combat/rules.js';

export class Room {
  combatAction(p, message) { return handleCombat(this,p,message); }
  pvpChallenge(p, message) { return challengePvp(this, p, message); }
  pvpRespond(p, message) { return respondPvp(this, p, message); }
  pvpForfeit(p, message) { return forfeitPvp(this, p, message); }
  getActivePvpOpponent(p, now = this.now()) { return getActivePvpOpponent(this, p, now); }
  hasPendingPvpInvite(playerId, now = this.now()) { return hasPendingPvpInvite(this, playerId, now); }
  onPvpPlayerDefeated(loser, winner) { return onPvpPlayerDefeated(this, loser, winner); }
  tickPvpDuels(now = this.now()) { return tickPvpDuels(this, now); }
  constructor(
    areas,
    {
      now = () => Date.now(),
      reconnectMs = 15000,
      maxPlayersPerRegion = onlineConfig.maxPlayersPerRegion || MAX_PLAYERS,
      maxTotalPlayers = onlineConfig.maxTotalPlayers || 80,
      onFlushProfile = null,
      combatTrainingEnabled = false,
    } = {},
  ) {
    this.areas = areas;
    this.combatTrainingEnabled = combatTrainingEnabled === true;
    this.players = new Map();
    this.regionCharms = new Map();
    this.regionOrbs = new Map();
    this.modeStates = new Map();
    this.roomSkillZones = new Map();
    this.roomMonsters = new Map();
    this.pvpInvites = new Map();
    this.pvpDuels = new Map();
    this.recentPoses = new Map();
    this._roadSamplers = new Map();
    this._flushTimers = new Map();
    this.now = now;
    this.reconnectMs = reconnectMs;
    this.maxPlayersPerRegion = maxPlayersPerRegion;
    this.maxTotalPlayers = maxTotalPlayers;
    this.onFlushProfile = typeof onFlushProfile === "function" ? onFlushProfile : null;
  }
  scheduleFlushProfile(p, immediate = false) {
    if (!p?.accountId || !this.onFlushProfile) return;
    const key = p.accountId || p.id;
    const existing = this._flushTimers.get(key);
    if (immediate) {
      if (existing) {
        clearTimeout(existing);
        this._flushTimers.delete(key);
      }
      this.onFlushProfile(p, { immediate: true });
      return;
    }
    if (existing) return;
    const timer = setTimeout(() => {
      this._flushTimers.delete(key);
      if (!p.evicted && (p.profileDirty || p.poseDirty)) {
        this.onFlushProfile(p, { immediate: false });
      }
    }, 800);
    timer.unref?.();
    this._flushTimers.set(key, timer);
  }
  clearFlushTimers(p = null) {
    if (p) {
      for (const key of [p.accountId, p.id]) {
        if (!key) continue;
        const timer = this._flushTimers.get(key);
        if (timer) {
          clearTimeout(timer);
          this._flushTimers.delete(key);
        }
      }
      return;
    }
    for (const timer of this._flushTimers.values()) {
      clearTimeout(timer);
    }
    this._flushTimers.clear();
  }
  roomKeyForPlayer(p) {
    return roomKeyFor(p?.region, p?.gameMode || DEFAULT_GAME_MODE_ID);
  }
  roomPlayers(roomKey, exclude = null) {
    return [...this.players.values()].filter(
      (p) => p !== exclude && this.roomKeyForPlayer(p) === roomKey,
    );
  }
  roomCount(roomKey, exclude = null) {
    let count = 0;
    for (const p of this.players.values()) {
      if (p !== exclude && this.roomKeyForPlayer(p) === roomKey) count++;
    }
    return count;
  }
  regionPlayers(regionId, exclude = null) {
    return [...this.players.values()].filter(
      (p) => p !== exclude && p.region === regionId,
    );
  }
  regionCount(regionId, exclude = null) {
    let count = 0;
    for (const p of this.players.values()) {
      if (p !== exclude && p.region === regionId) count++;
    }
    return count;
  }
  pickRoomColor(roomKey, exclude = null) {
    const used = new Set(
      this.roomPlayers(roomKey, exclude).map((p) => p.color),
    );
    return PLAYER_COLORS.find((c) => !used.has(c)) || PLAYER_COLORS[0];
  }
  ensureModeState(roomKey, gameMode = DEFAULT_GAME_MODE_ID) {
    let entry = this.modeStates.get(roomKey);
    if (!entry) {
      const def = getGameMode(gameMode);
      entry = {
        modeId: def.id,
        state: def.createServerRoomState?.(this, roomKey) || {},
      };
      this.modeStates.set(roomKey, entry);
    }
    return entry.state;
  }
  send(player, message) {
    player.send?.(message);
  }
  publish(message) {
    for (const p of this.players.values()) this.send(p, message);
  }
  publishToRoom(roomKey, message) {
    for (const p of this.players.values()) {
      if (p.send && this.roomKeyForPlayer(p) === roomKey) {
        this.send(p, message);
      }
    }
  }
  _pruneRecentPoses(now = this.now()) {
    if (!this.recentPoses || this.recentPoses.size === 0) return;
    for (const [key, entry] of this.recentPoses.entries()) {
      if (!entry || now - (entry.updatedAt || 0) > RECENT_POSE_TTL_MS) {
        this.recentPoses.delete(key);
      }
    }
    if (this.recentPoses.size > RECENT_POSE_MAX_ENTRIES) {
      const overflow = this.recentPoses.size - 800;
      let removed = 0;
      for (const key of this.recentPoses.keys()) {
        this.recentPoses.delete(key);
        if (++removed >= overflow) break;
      }
    }
  }
  _isSafeResumePose(regionId, pose) {
    if (!pose || pose.region !== regionId) return false;
    if (!Number.isFinite(pose.x) || !Number.isFinite(pose.z)) return false;
    const area = this.areas.get(regionId);
    if (!area || !this.contains(area.region, pose.x, pose.z)) return false;
    const point = { x: pose.x, z: pose.z };
    if (
      Array.isArray(area.combatBuildings) &&
      area.combatBuildings.some((r) => insideBoxed(point, r))
    ) {
      return false;
    }
    if (
      Array.isArray(area.riverRings) &&
      area.riverRings.some((r) => polyHits(point, r, 0.5))
    ) {
      const sampler = this.createRoadSampler(regionId);
      if (!sampler?.canPlace(pose.x, pose.z)) return false;
    }
    return true;
  }
  _recordPlayerPose(p, now = this.now()) {
    if (!p || !p.region || !Number.isFinite(p.x) || !Number.isFinite(p.z)) {
      return;
    }
    if (p.stance === "boat" || p.stance === "cruise") return;
    if (!this._isSafeResumePose(p.region, p)) return;
    const entry = {
      region: p.region,
      gameMode: p.gameMode || DEFAULT_GAME_MODE_ID,
      x: p.x,
      y: Number.isFinite(p.y) ? p.y : 0,
      z: p.z,
      heading: Number.isFinite(p.heading) ? p.heading : 0,
      updatedAt: now,
    };
    if (p.token) this.recentPoses.set(`tok:${p.token}`, entry);
    if (p.accountId) this.recentPoses.set(`acc:${p.accountId}`, entry);
    if (this.recentPoses.size > RECENT_POSE_MAX_ENTRIES) {
      this._pruneRecentPoses(now);
    }
  }
  _resolveResumePose(message, accountData) {
    if (message?.freshSpawn === true) return null;
    const regionId = message?.region;
    if (!regionId || !this.areas.has(regionId)) return null;
    const targetMode = cleanGameModeId(message.gameMode, regionId);
    const now = this.now();
    this._pruneRecentPoses(now);
    const candidates = [
      message.token ? this.recentPoses.get(`tok:${message.token}`) : null,
      accountData?.account?.id
        ? this.recentPoses.get(`acc:${accountData.account.id}`)
        : null,
      accountData?.account?.lastPose || null,
    ];
    for (const candidate of candidates) {
      if (!candidate || candidate.region !== regionId) continue;
      if (candidate.gameMode && candidate.gameMode !== targetMode) continue;
      if (!this._isSafeResumePose(regionId, candidate)) continue;
      return candidate;
    }
    return null;
  }
  expire() {
    const now = this.now();
    for (const [id, p] of this.players) {
      if (!p.send && p.expires <= now) {
        onPlayerLeavePvp(this, p, "disconnect");
        this._recordPlayerPose(p, now);
        this.modeStates.get(this.roomKeyForPlayer(p))?.state?.onLeave?.(p, this);
        this.players.delete(id);
      }
    }
    this._pruneRecentPoses(now);
  }
  isAccountOnline(accountId) {
    if (!accountId) return false;
    this.expire();
    for (const p of this.players.values()) {
      if (p.accountId === accountId && !p.evicted) return true;
    }
    return false;
  }
  evictAccount(
    accountId,
    {
      exclude = null,
      excludeToken = null,
      code = "SESSION_REPLACED",
      message = "Nhân vật này vừa đăng nhập ở một nơi khác.",
    } = {},
  ) {
    if (!accountId) return [];
    const evicted = [];
    for (const [id, p] of this.players.entries()) {
      if (p === exclude) continue;
      if (excludeToken && p.token === excludeToken) continue;
      if (p.accountId !== accountId) continue;
      this.clearFlushTimers(p);
      onPlayerLeavePvp(this, p, "evict");
      this._recordPlayerPose(p);
      p.evicted = true;
      const roomKey = this.roomKeyForPlayer(p);
      this.modeStates.get(roomKey)?.state?.onLeave?.(p, this);
      this.players.delete(id);
      const kickFn = p.kick;
      if (p.send) {
        this.send(p, { type: "error", code, message });
      }
      p.send = null;
      p.kick = null;
      kickFn?.(4009, code);
      evicted.push(p);
    }
    if (evicted.length > 0) {
      this.snapshot();
    }
    return evicted;
  }
  join(message, send, { accountData = null, kick = null } = {}) {
    this.expire();
    if (message.version !== PROTOCOL_VERSION)
      return {
        error: "VERSION",
        message: "Bản game đã đổi. Hãy tải lại trang.",
      };
    const name = cleanPlayerName(message.name);
    if (!name)
      return { error: "NAME", message: "Hãy nhập tên từ 1 đến 18 ký tự." };
    if (!this.areas.has(message.region))
      return { error: "AREA", message: "Khu vực này chưa mở." };
    const avatar = cleanAvatarId(message.avatar);
    const gameMode = cleanGameModeId(message.gameMode, message.region);
    const targetRoomKey = roomKeyFor(message.region, gameMode);
    let p =
      message.token &&
      [...this.players.values()].find((p) => !p.evicted && p.token === message.token);
    if (p?.send) {
      if (accountData?.account?.id && p.accountId === accountData.account.id) {
        const oldSend = p.send;
        const oldKick = p.kick;
        p.send = null;
        p.kick = null;
        oldSend?.({
          type: "error",
          code: "SESSION_REPLACED",
          message: "Nhân vật này vừa kết nối lại ở phiên mới hơn.",
        });
        oldKick?.(4009, "SESSION_REPLACED", { evict: false });
      } else {
        return {
          error: "SESSION",
          message: "Phiên này đang kết nối ở nơi khác.",
        };
      }
    }
    if (accountData?.account?.id) {
      const evictedOthers = this.evictAccount(accountData.account.id, {
        exclude: p || null,
        code: "SESSION_REPLACED",
        message: "Nhân vật này vừa đăng nhập ở một tab hoặc trình duyệt khác.",
      });
      for (const oldPlayer of evictedOthers) {
        if (this.onFlushProfile) {
          oldPlayer.profileDirty = true;
          this.onFlushProfile(oldPlayer);
        }
      }
    }
    const hadLivePlayer = Boolean(p);
    let resumedPose = null;
    if (!p) {
      if (this.players.size >= this.maxTotalPlayers) {
        return {
          error: "FULL",
          message:
            "Máy chủ hiện đang đủ tải. Vui lòng thử lại sau ít phút.",
        };
      }
      if (this.roomCount(targetRoomKey) >= this.maxPlayersPerRegion)
        return {
          error: "FULL",
          message:
            "Phòng chơi này đã đủ 10 người. Hãy chọn khu vực hoặc chế độ khác.",
        };
      p = {
        id: randomUUID(),
        token: randomUUID(),
        name,
        avatar,
        stance: "idle",
        boatIndex: -1,
        riverScore: 0,
        fishCount: 0,
        color: this.pickRoomColor(targetRoomKey),
        region: message.region,
        gameMode,
        roomKey: targetRoomKey,
        inventory: emptyCharmInventory(),
        accountInventory: [],
        accountInventoryByAvatar: {},
        accountGearByAvatar: {},
        accountQuickSlotsByAvatar: {},
        accountBossKills: 0,
        accountTalentsByAvatar: {},
        accountTalentResetState: null,
        quickItemCooldowns: {},
        pvpHealUses: 0,
        boostTier: null,
        boostMultiplier: 1,
        boostUntil: 0,
        boostGraceUntil: 0,
        rage: 0,
        skillCooldowns: { active1: 0, active2: 0 },
        skillCooldownsBySkill: {},
        accountLoadouts: {},
        skillSpeedMult: 1,
        skillSpeedUntil: 0,
        skillSpeedGraceUntil: 0,
        skillRageUntil: 0,
        skillRageFxType: null,
        skillActiveFxUntil: 0,
        skillActiveFxType: null,
        skillShieldHits: 0,
        skillShieldUntil: 0,
        skillShieldSkillId: null,
        skillSlowImmuneUntil: 0,
        skillStunImmuneUntil: 0,
        skillAutoCollectUntil: 0,
        skillAutoCollectRadius: 0,
        skillSustainedMs: 0,
        lastRageSyncAt: 0,
        hp: null,
        maxHp: 150,
        rpgStats: null,
        lastCombatAt: 0,
        lastHpRegenAt: 0,
        lastHpSyncAt: 0,
        _regenCarry: 0,
        koUntil: 0,
        koKind: null,
      };
      this.players.set(p.id, p);
      resumedPose = this._resolveResumePose(message, accountData);
      if (resumedPose) {
        Object.assign(p, {
          region: message.region,
          roomKey: targetRoomKey,
          x: resumedPose.x,
          y: Number.isFinite(resumedPose.y) ? resumedPose.y : 0,
          z: resumedPose.z,
          heading: Number.isFinite(resumedPose.heading) ? resumedPose.heading : 0,
          speed: 0,
          lean: 0,
          ready: false,
          paused: false,
          stance: "idle",
          boatIndex: -1,
          seq: -1,
          stamp: this.now(),
          activeAt: this.now(),
          credit: 1.2,
          stunnedUntil: 0,
          immuneUntil: this.now() + 2000,
        });
      } else {
        this.spawn(p, message.region, targetRoomKey);
      }
    } else {
      const prevRoomKey = this.roomKeyForPlayer(p);
      if (
        targetRoomKey !== prevRoomKey &&
        this.roomCount(targetRoomKey, p) >= this.maxPlayersPerRegion
      ) {
        return {
          error: "FULL",
          message:
            "Phòng chơi này đã đủ 10 người. Hãy chọn khu vực hoặc chế độ khác.",
        };
      }
      if (targetRoomKey !== prevRoomKey) {
        this.modeStates.get(prevRoomKey)?.state?.onLeave?.(p, this);
      }
      p.name = name;
      p.avatar = avatar;
      p.gameMode = gameMode;
      p.roomKey = targetRoomKey;
      p.inventory ||= emptyCharmInventory();
      p.accountInventory ||= [];
      p.accountInventoryByAvatar ||= {};
      p.accountGearByAvatar ||= {};
      p.accountQuickSlotsByAvatar ||= {};
      p.accountBossKills = Math.max(0, Math.floor(Number(p.accountBossKills) || 0));
      p.accountTalentsByAvatar ||= {};
      p.accountTalentResetState ||= null;
      p.quickItemCooldowns ||= {};
      if (!Number.isFinite(p.pvpHealUses)) p.pvpHealUses = 0;
      p.skillCooldowns ||= { active1: 0, active2: 0 };
      p.skillCooldownsBySkill ||= {};
      p.accountLoadouts ||= {};
      if (!Number.isFinite(p.rage)) p.rage = 0;
      if (
        targetRoomKey === prevRoomKey &&
        Number.isFinite(p.x) &&
        Number.isFinite(p.z) &&
        this.contains(this.areas.get(p.region).region, p.x, p.z)
      ) {
        Object.assign(p, {
          speed: 0,
          lean: 0,
          ready: false,
          paused: false,
          seq: -1,
          stamp: this.now(),
          activeAt: this.now(),
          credit: 1.2,
          stunnedUntil: 0,
          immuneUntil: this.now() + 2000,
        });
      } else {
        p.color = this.pickRoomColor(targetRoomKey, p);
        this.spawn(p, message.region, targetRoomKey);
      }
    }
    if (accountData?.account) {
      this.applyAccountData(p, accountData);
      if (!this.isPlayerAvatarUnlocked(p, p.avatar)) {
        p.avatar = getFirstUnlockedAvatarForAccount({
          characters: p.accountCharacters,
          level: p.accountLevel || 1,
        });
        this.syncPlayerActiveCharacterStats(p);
      }
      if (cleanAvatarId(message.avatar) !== cleanAvatarId(accountData.account.selectedAvatar)) {
        p.profileDirty = true;
        p.profileUpdatedAt = this.now();
        this.scheduleFlushProfile(p, true);
      }
    }
    this.syncPlayerCombatStats(p, { resetHp: !Number.isFinite(p.hp) });
    p.send = send;
    p.kick = typeof kick === "function" ? kick : null;
    p.evicted = false;
    const now = this.now();
    const charmEntry = this.ensureRegionCharms(message.region, false, gameMode);
    const orbEntry = this.ensureRegionOrbs(message.region, false, gameMode);
    this.send(p, {
      type: "welcome",
      id: p.id,
      token: p.token,
      reconnected: Boolean(
        ((hadLivePlayer && message.token && p.token === message.token) ||
          resumedPose) &&
          Number.isFinite(p.x),
      ),
      player: this.publicPlayer(p),
      limit: this.maxPlayersPerRegion,
      ...(p.accountId ? { profile: this.publicProfile(p) } : {}),
    });
    const modeState = this.ensureModeState(targetRoomKey, gameMode);
    modeState?.onJoin?.(p, this);
    this.send(p, {
      type: "charms",
      region: message.region,
      gameMode,
      charms: charmEntry.charms,
      nextRefreshAt: charmEntry.nextRefreshAt,
      refreshed: false,
    });
    this.send(p, {
      type: "exp_orbs",
      region: message.region,
      gameMode,
      orbs: orbEntry.orbs,
      nextRefreshAt: orbEntry.nextRefreshAt,
      refreshed: false,
    });
    this.send(p, {
      type: "inventory",
      inventory: { ...p.inventory },
    });
    this.sendInventorySync(p, "join");
    if (p.boostUntil > now && p.boostTier && (p.boostMultiplier || 1) > 1) {
      this.send(p, {
        type: "boost_ack",
        rejected: false,
        inventory: { ...p.inventory },
        boostTier: p.boostTier,
        boostMultiplier: p.boostMultiplier,
        remainingMs: Math.max(0, p.boostUntil - now),
      });
    }
    this.send(p, {
      type: "rage_sync",
      rage: Math.round((p.rage || 0) * 10) / 10,
      rageActiveRemainingMs: Math.max(0, (p.skillRageUntil || 0) - now),
      cooldowns: this.buildClientCooldownSnapshot(p, now),
    });
    this.sendStatsSync(p, "join");
    const monsterSim = ensureRoomMonsters(this, targetRoomKey, message.region, gameMode);
    if (monsterSim) {
      this.send(p, {
        type: "monsters_sync",
        region: message.region,
        gameMode,
        monsters: monsterSim.publicList(now),
      });
      p._skipNextSnapshotMonsters = true;
    }
    const modeSummary = modeState?.publicSummary?.(this);
    if (modeSummary) {
      this.send(p, { type: "mode_event", ...modeSummary });
    }
    this.snapshot();
    return { player: p };
  }
  regionPathPoints(region) {
    if (!region || !Array.isArray(region.path)) return [];
    let pts = regionPathCache.get(region.path);
    if (!pts) {
      pts = region.path.map(([x, z]) => ({ x, z }));
      regionPathCache.set(region.path, pts);
    }
    return pts;
  }
  contains(region, x, z) {
    if (!region) return true;
    let pts = regionPathCache.get(region.path);
    if (!pts && Array.isArray(region.path)) {
      pts = region.path.map(([px, pz]) => ({ x: px, z: pz }));
      regionPathCache.set(region.path, pts);
    }
    const r = Number(region.radius) || 0;
    const rSq = r * r;
    if (pts && pts.length > 1) {
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        const minX = (a.x < b.x ? a.x : b.x) - r;
        const maxX = (a.x > b.x ? a.x : b.x) + r;
        if (x < minX || x > maxX) continue;
        const minZ = (a.z < b.z ? a.z : b.z) - r;
        const maxZ = (a.z > b.z ? a.z : b.z) + r;
        if (z < minZ || z > maxZ) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const lenSq = dx * dx + dz * dz || 1;
        let t = ((x - a.x) * dx + (z - a.z) * dz) / lenSq;
        if (t < 0) t = 0;
        else if (t > 1) t = 1;
        const ex = a.x + t * dx - x;
        const ez = a.z + t * dz - z;
        if (ex * ex + ez * ez <= rSq) return true;
      }
    }
    return (region.extensions || []).some((ext) => insideBoxed({ x, z }, ext));
  }
  spawn(p, id, targetRoomKey = this.roomKeyForPlayer(p)) {
    p.combatState?.cancel();p.combatDummy=null;
    const area = this.areas.get(id),
      { spawn } = area;
    // Try spaced positions on the route; no user-provided spawn coordinates.
    let x = spawn.x,
      z = spawn.z,
      heading = spawn.heading;
    for (let i = 0; i < MAX_PLAYERS; i++) {
      const candidate = area.spawnSlots?.[i] || spacedSpawn(area, i * 8);
      if (
        this.contains(area.region, candidate.x, candidate.z) &&
        ![...this.players.values()].some(
          (o) =>
            o !== p &&
            this.roomKeyForPlayer(o) === targetRoomKey &&
            Math.hypot(o.x - candidate.x, o.z - candidate.z) < 2,
        )
      ) {
        x = candidate.x;
        z = candidate.z;
        heading = candidate.heading;
        break;
      }
    }
    Object.assign(p, {
      region: id,
      roomKey: targetRoomKey,
      x,
      z,
      y: 0,
      heading,
      speed: 0,
      lean: 0,
      ready: false,
      paused: false,
      stance: "idle",
      boatIndex: -1,
      seq: -1,
      stamp: this.now(),
      activeAt: this.now(),
      credit: 1.2,
      stunnedUntil: 0,
      immuneUntil: this.now() + 2000,
    });
  }
  region(p, id) {
    if (!this.areas.has(id))
      return this.send(p, {
        type: "error",
        code: "AREA",
        message: "Khu vực này chưa mở.",
      });
    const nextGameMode = cleanGameModeId(
      p.gameMode || DEFAULT_GAME_MODE_ID,
      id,
    );
    const nextRoomKey = roomKeyFor(id, nextGameMode);
    const prevRoomKey = this.roomKeyForPlayer(p);
    if (
      nextRoomKey !== prevRoomKey &&
      this.roomCount(nextRoomKey, p) >= this.maxPlayersPerRegion
    )
      return this.send(p, {
        type: "error",
        code: "FULL",
        message: "Khu vực này đã đủ 10 người. Hãy chọn khu vực khác.",
      });
    if (nextRoomKey !== prevRoomKey) {
      onPlayerLeavePvp(this, p, "region_leave");
      this.modeStates.get(prevRoomKey)?.state?.onLeave?.(p, this);
      p.color = this.pickRoomColor(nextRoomKey, p);
    }
    p.gameMode = nextGameMode;
    p.roomKey = nextRoomKey;
    this.spawn(p, id, nextRoomKey);
    p.koUntil = 0;
    p.koKind = null;
    p.hp = p.maxHp || 150;
    p.lastCombatAt = 0;
    const charmEntry = this.ensureRegionCharms(id, false, nextGameMode);
    const orbEntry = this.ensureRegionOrbs(id, false, nextGameMode);
    this.send(p, { type: "relocate", player: this.publicPlayer(p) });
    this.sendStatsSync(p, "region");
    this.ensureModeState(nextRoomKey, nextGameMode)?.onJoin?.(p, this);
    this.send(p, {
      type: "charms",
      region: id,
      gameMode: nextGameMode,
      charms: charmEntry.charms,
      nextRefreshAt: charmEntry.nextRefreshAt,
      refreshed: false,
    });
    this.send(p, {
      type: "exp_orbs",
      region: id,
      gameMode: nextGameMode,
      orbs: orbEntry.orbs,
      nextRefreshAt: orbEntry.nextRefreshAt,
      refreshed: false,
    });
    const monsterSim = ensureRoomMonsters(this, nextRoomKey, id, nextGameMode);
    this.send(p, {
      type: "monsters_sync",
      region: id,
      gameMode: nextGameMode,
      monsters: monsterSim ? monsterSim.publicList(this.now()) : [],
    });
    p._skipNextSnapshotMonsters = true;
    this.snapshot();
  }
  createRoadSampler(regionId) {
    const area = this.areas.get(regionId);
    if (!area) return null;
    const cached = this._roadSamplers?.get(regionId);
    if (cached && cached.area === area) return cached;
    const areaRoads = Array.isArray(area.roads) ? area.roads : [];
    const riverRings = Array.isArray(area.riverRings) ? area.riverRings : [];
    const truongTienRoad = areaRoads.find((r) => r.id === TRUONG_TIEN_ID);
    const boardwalkMainPoints = stitchMainBoardwalk(areaRoads);
    const roadEntries = [];
    const roadGrid = new Map();
    const ROAD_CELL = 64;
    for (let i = 0; i < areaRoads.length; i++) {
      const road = areaRoads[i];
      if (!road?.points?.length) continue;
      const box = polyBox(road.points);
      const entry = { road, box };
      roadEntries.push(entry);
      if (box) {
        const pad = 48;
        const gx0 = Math.floor((box.minX - pad) / ROAD_CELL);
        const gx1 = Math.floor((box.maxX + pad) / ROAD_CELL);
        const gz0 = Math.floor((box.minZ - pad) / ROAD_CELL);
        const gz1 = Math.floor((box.maxZ + pad) / ROAD_CELL);
        for (let gx = gx0; gx <= gx1; gx++) {
          for (let gz = gz0; gz <= gz1; gz++) {
            const key = `${gx},${gz}`;
            let bucket = roadGrid.get(key);
            if (!bucket) {
              bucket = [];
              roadGrid.set(key, bucket);
            }
            bucket.push(entry);
          }
        }
      }
    }
    const nearestAreaRoad = (x, z) => {
      const cellList = roadGrid.get(`${Math.floor(x / ROAD_CELL)},${Math.floor(z / ROAD_CELL)}`);
      const list = cellList && cellList.length > 0 ? cellList : roadEntries;
      let best = { distance: Infinity, road: null, index: 1, t: 0 };
      for (let i = 0; i < list.length; i++) {
        const { road, box } = list[i];
        if (
          box &&
          best.distance < Infinity &&
          (x < box.minX - best.distance ||
            x > box.maxX + best.distance ||
            z < box.minZ - best.distance ||
            z > box.maxZ + best.distance)
        ) {
          continue;
        }
        const hit = nearestPoint({ x, z }, road.points);
        if (hit.distance < best.distance) {
          best = { ...hit, road };
        }
      }
      if (best.road || list === roadEntries) return best;
      for (let i = 0; i < roadEntries.length; i++) {
        const { road, box } = roadEntries[i];
        if (
          box &&
          best.distance < Infinity &&
          (x < box.minX - best.distance ||
            x > box.maxX + best.distance ||
            z < box.minZ - best.distance ||
            z > box.maxZ + best.distance)
        ) {
          continue;
        }
        const hit = nearestPoint({ x, z }, road.points);
        if (hit.distance < best.distance) {
          best = { ...hit, road };
        }
      }
      return best;
    };
    const roadHeightAtHit = (hit) => {
      if (!hit.road) return 0.25;
      if (BOARDWALK_WAY_IDS.has(hit.road.id)) return BOARDWALK_Y + 0.008;
      const i = Math.max(1, hit.index || 1);
      if (LATERAL_BOARDWALK_IDS.has(hit.road.id) && boardwalkMainPoints.length) {
        const y0 = lateralBridgeHeight(hit.road, i - 1, boardwalkMainPoints);
        const y1 = lateralBridgeHeight(hit.road, i, boardwalkMainPoints);
        return y0 * (1 - (hit.t || 0)) + y1 * (hit.t || 0) + 0.008;
      }
      const y0 = roadSurfaceHeight(hit.road, i - 1);
      const y1 = roadSurfaceHeight(hit.road, i);
      return y0 * (1 - (hit.t || 0)) + y1 * (hit.t || 0);
    };
    const canPlace = (x, z) => {
      if (!this.contains(area.region, x, z)) return false;
      if (!areaRoads.length) return true;
      if (truongTienRoad) {
        const q = truongTienDeckQuery(truongTienRoad, x, z);
        if (q.onBridge) {
          if (!q.allowed) return false;
          const absLat = Math.abs(q.lat);
          return (
            absLat <= TRUONG_TIEN_ROAD_HALF - 0.65 ||
            (absLat >= TRUONG_TIEN_WALK_INNER + 0.25 &&
              absLat <= TRUONG_TIEN_WALK_OUTER - 0.45)
          );
        }
      }
      const hit = nearestAreaRoad(x, z);
      if (!hit.road) return false;
      const inRiver = riverRings.some((r) => insideBoxed({ x, z }, r));
      if (inRiver) {
        const isBridgeOrBoardwalk =
          hit.road.tags?.name === "Cầu Phú Xuân" ||
          hit.road.tags?.bridge === "yes" ||
          BOARDWALK_WAY_IDS.has(hit.road.id) ||
          LATERAL_BOARDWALK_IDS.has(hit.road.id);
        if (!isBridgeOrBoardwalk) return false;
        if (roadHeightAtHit(hit) < 0.32) return false;
      }
      const half = roadWidth(hit.road) / 2;
      return hit.distance <= Math.max(0.45, half - 0.5);
    };
    const groundAt = (x, z) => {
      if (!areaRoads.length) return 0.25;
      if (truongTienRoad) {
        const q = truongTienDeckQuery(truongTienRoad, x, z);
        if (q.onBridge) return q.deckY;
      }
      return roadHeightAtHit(nearestAreaRoad(x, z));
    };
    const sampler = { area, areaRoads, canPlace, groundAt };
    this._roadSamplers?.set(regionId, sampler);
    return sampler;
  }
  sampleRoadPoints(regionId, count = 8, idPrefix = "pt") {
    const sampler = this.createRoadSampler(regionId);
    if (!sampler) return [];
    const pool = generateRegionCharms(sampler.area.region, {
      idPrefix,
      extraRoads: sampler.areaRoads,
      canPlace: sampler.canPlace,
      groundAt: sampler.groundAt,
    });
    if (!pool.length) return [];
    const step = Math.max(1, Math.floor(pool.length / Math.max(1, count)));
    const result = [];
    for (let i = 0; i < pool.length && result.length < count; i += step) {
      const c = pool[i];
      result.push({ x: c.x, y: c.y, z: c.z });
    }
    let idx = 1;
    while (result.length < count && idx < pool.length) {
      const c = pool[idx];
      if (!result.some((r) => Math.hypot(r.x - c.x, r.z - c.z) < 6)) {
        result.push({ x: c.x, y: c.y, z: c.z });
      }
      idx++;
    }
    return result;
  }
  ensureRegionCharms(
    regionId,
    forceRefresh = false,
    gameMode = DEFAULT_GAME_MODE_ID,
  ) {
    let baseRegionId = regionId;
    let modeId = gameMode;
    if (typeof regionId === "string" && regionId.includes("::")) {
      const [reg, mode] = regionId.split("::");
      baseRegionId = reg;
      modeId = mode || gameMode;
    }
    const cleanMode = cleanGameModeId(modeId, baseRegionId);
    const roomKey = roomKeyFor(baseRegionId, cleanMode);
    const sampler = this.createRoadSampler(baseRegionId);
    if (!sampler) {
      return {
        region: baseRegionId,
        gameMode: cleanMode,
        charms: [],
        nextRefreshAt: this.now() + 30000,
      };
    }
    const existing = this.regionCharms.get(roomKey);
    const now = this.now();
    if (existing && !forceRefresh) return existing;
    const seq = (existing?.seq || 0) + 1;
    const charms = generateRegionCharms(sampler.area.region, {
      idPrefix: `${roomKey}-${seq}`,
      extraRoads: sampler.areaRoads,
      canPlace: sampler.canPlace,
      groundAt: sampler.groundAt,
    });
    const entry = {
      seq,
      region: baseRegionId,
      gameMode: cleanMode,
      charms,
      nextRefreshAt: now + randomCharmRefreshMs(),
    };
    this.regionCharms.set(roomKey, entry);
    return entry;
  }
  publishRegionCharms(roomKey, entry, refreshed = false) {
    const region =
      entry?.region || (roomKey.includes("::") ? roomKey.split("::")[0] : roomKey);
    const payload = {
      type: "charms",
      region,
      gameMode: entry?.gameMode || DEFAULT_GAME_MODE_ID,
      charms: entry.charms,
      nextRefreshAt: entry.nextRefreshAt,
      refreshed,
    };
    for (const player of this.players.values()) {
      if (player.send && this.roomKeyForPlayer(player) === roomKey) {
        this.send(player, payload);
      }
    }
  }
  tickCharms() {
    const now = this.now();
    for (const [roomKey, entry] of this.regionCharms.entries()) {
      if (now < entry.nextRefreshAt) continue;
      const hasPlayers = [...this.players.values()].some(
        (p) => p.send && this.roomKeyForPlayer(p) === roomKey,
      );
      if (!hasPlayers) continue;
      const refreshedEntry = this.ensureRegionCharms(
        entry.region || roomKey,
        true,
        entry.gameMode || DEFAULT_GAME_MODE_ID,
      );
      this.publishRegionCharms(roomKey, refreshedEntry, true);
    }
  }
  pickup(p, charmId) {
    if (this.now() < (p?.koUntil || 0)) return;
    if (typeof charmId !== "string" || !charmId || charmId.length > 64) return;
    const roomKey = this.roomKeyForPlayer(p);
    const gameMode = p.gameMode || DEFAULT_GAME_MODE_ID;
    const entry = this.ensureRegionCharms(p.region, false, gameMode);
    const idx = entry.charms.findIndex((c) => c.id === charmId);
    if (idx === -1) {
      return this.send(p, {
        type: "charms",
        region: p.region,
        gameMode,
        charms: entry.charms,
        nextRefreshAt: entry.nextRefreshAt,
        refreshed: false,
      });
    }
    const charm = entry.charms[idx];
    const pickupRange = 5.5 + this.pickupRangeBonusFor(p);
    if (Math.hypot(p.x - charm.x, p.z - charm.z) > pickupRange) {
      return this.send(p, {
        type: "charms",
        region: p.region,
        gameMode,
        charms: entry.charms,
        nextRefreshAt: entry.nextRefreshAt,
        refreshed: false,
      });
    }
    entry.charms.splice(idx, 1);
    const now = this.now();
    if (!p.accountId && p.inventory) {
      const guestAvId = cleanAvatarId(p.avatar);
      p.accountInventoryByAvatar ||= {};
      p.accountInventoryByAvatar[guestAvId] = migrateLegacyCharmInventory(
        p.inventory,
        p.accountInventoryByAvatar[guestAvId] || [],
        now,
      );
    }
    this._syncPlayerActiveInventory(p, now);
    const speedItemId = speedItemIdForTier(charm.tier);
    if (speedItemId) {
      const invMap = inventoryListToMap(p.accountInventory || []);
      invMap[speedItemId] = Math.min(
        99,
        Math.max((invMap[speedItemId] || 0) + 1, (p.inventory?.[charm.tier] || 0) + 1),
      );
      this._setPlayerAvatarInventory(p, inventoryMapToList(invMap, now), p.avatar, now);
      if (p.accountId) {
        p.profileDirty = true;
        p.profileUpdatedAt = now;
        this.scheduleFlushProfile(p, false);
      }
    } else {
      p.inventory[charm.tier] = Math.min(99, (p.inventory[charm.tier] || 0) + 1);
    }
    this.send(p, {
      type: "inventory",
      inventory: { ...p.inventory },
      picked: charm,
    });
    this.sendInventorySync(p, "pickup", { picked: charm });
    this.addRage(p, RAGE_CONFIG.charmGains[charm.tier] || 6, "charm");
    this.publishRegionCharms(roomKey, entry, false);
  }
  ensureRegionOrbs(
    regionId,
    forceRefresh = false,
    gameMode = DEFAULT_GAME_MODE_ID,
  ) {
    let baseRegionId = regionId;
    let modeId = gameMode;
    if (typeof regionId === "string" && regionId.includes("::")) {
      const [reg, mode] = regionId.split("::");
      baseRegionId = reg;
      modeId = mode || gameMode;
    }
    const cleanMode = cleanGameModeId(modeId, baseRegionId);
    const roomKey = roomKeyFor(baseRegionId, cleanMode);
    const sampler = this.createRoadSampler(baseRegionId);
    if (!sampler) {
      return {
        region: baseRegionId,
        gameMode: cleanMode,
        orbs: [],
        nextRefreshAt: this.now() + 30000,
      };
    }
    const existing = this.regionOrbs.get(roomKey);
    const now = this.now();
    if (existing && !forceRefresh) return existing;
    const seq = (existing?.seq || 0) + 1;
    const orbs = generateRegionExpOrbs(sampler.area.region, {
      idPrefix: `${roomKey}-orb-${seq}`,
      extraRoads: sampler.areaRoads,
      canPlace: sampler.canPlace,
      groundAt: sampler.groundAt,
    });
    const entry = {
      seq,
      region: baseRegionId,
      gameMode: cleanMode,
      orbs,
      nextRefreshAt: now + randomOrbRefreshMs(),
    };
    this.regionOrbs.set(roomKey, entry);
    return entry;
  }
  publishRegionOrbs(roomKey, entry, refreshed = false) {
    const region =
      entry?.region || (roomKey.includes("::") ? roomKey.split("::")[0] : roomKey);
    const payload = {
      type: "exp_orbs",
      region,
      gameMode: entry?.gameMode || DEFAULT_GAME_MODE_ID,
      orbs: entry.orbs,
      nextRefreshAt: entry.nextRefreshAt,
      refreshed,
    };
    for (const player of this.players.values()) {
      if (player.send && this.roomKeyForPlayer(player) === roomKey) {
        this.send(player, payload);
      }
    }
  }
  tickOrbs() {
    const now = this.now();
    for (const [roomKey, entry] of this.regionOrbs.entries()) {
      if (now < entry.nextRefreshAt) continue;
      const hasPlayers = [...this.players.values()].some(
        (p) => p.send && this.roomKeyForPlayer(p) === roomKey,
      );
      if (!hasPlayers) continue;
      const refreshedEntry = this.ensureRegionOrbs(
        entry.region || roomKey,
        true,
        entry.gameMode || DEFAULT_GAME_MODE_ID,
      );
      this.publishRegionOrbs(roomKey, refreshedEntry, true);
    }
  }
  grantProgression(
    p,
    {
      exp = 0,
      coins = 0,
      source = "activity",
      label = "",
      landmarkId = null,
      bossKillCounted = false,
      flushImmediate = false,
    } = {},
  ) {
    if (!p?.accountId || onlineConfig.progressionEnabled === false) return null;
    const expDelta = Math.max(0, Math.min(1000, Math.floor(Number(exp) || 0)));
    const coinsDelta = Math.max(0, Math.min(500, Math.floor(Number(coins) || 0)));
    let addedLandmark = false;
    if (typeof landmarkId === "string" && landmarkId && landmarkId.length <= 64) {
      p.visitedLandmarks ||= [];
      if (!p.visitedLandmarks.includes(landmarkId)) {
        p.visitedLandmarks.push(landmarkId);
        addedLandmark = true;
      }
    }
    const prevBossKills = Math.max(0, Math.floor(Number(p.accountBossKills) || 0));
    const nextBossKills = bossKillCounted ? prevBossKills + 1 : prevBossKills;
    if (bossKillCounted) {
      p.accountBossKills = nextBossKills;
    }
    if (expDelta === 0 && coinsDelta === 0 && !addedLandmark && !bossKillCounted) return null;

    const activeAvatar = cleanAvatarId(p.avatar);
    const result = applyCharacterExpGain(
      {
        characters: p.accountCharacters,
        activeAvatarId: activeAvatar,
        coins: p.accountCoins || 0,
        fallbackLevel: p.accountLevel || 1,
        fallbackExp: p.accountExp || 0,
      },
      { expDelta, coinsDelta },
    );
    p.accountLevel = result.level;
    p.accountExp = result.exp;
    p.accountCoins = result.coins;
    p.accountCharacters = result.characters;
    p.profileDirty = true;
    p.profileUpdatedAt = this.now();
    this.syncPlayerCombatStats(p, { fullHeal: result.levelUp });
    const skillMilestones = result.levelUp
      ? getSkillLevelMilestonesForLevel(activeAvatar, result.previousLevel, result.level)
      : { newlyUnlockedSkills: [], newlyEligibleRanks: [] };
    const talentMilestone = getTalentMilestonesOnGain({
      prevLevel: result.previousLevel,
      newLevel: result.level,
      prevBossKills,
      newBossKills: nextBossKills,
    });

    this.send(p, {
      type: "progression",
      source,
      label,
      gainedExp: result.gainedExp,
      gainedCoins: result.gainedCoins,
      levelUp: result.levelUp,
      previousLevel: result.previousLevel,
      newLevel: result.level,
      title: result.title,
      newlyUnlockedAvatars: result.newlyUnlockedAvatars,
      newlyUnlockedSkills: skillMilestones.newlyUnlockedSkills,
      newlyEligibleSkillRanks: skillMilestones.newlyEligibleRanks,
      talentMilestone,
      ...(addedLandmark ? { landmarkId } : {}),
      profile: this.publicProfile(p),
    });
    if (result.levelUp) {
      this.sendStatsSync(p, "level_up");
    }

    this.scheduleFlushProfile(
      p,
      Boolean(result.levelUp || addedLandmark || bossKillCounted || flushImmediate),
    );
    return result;
  }
  pickupOrb(p, orbId) {
    if (this.now() < (p?.koUntil || 0)) return false;
    if (typeof orbId !== "string" || !orbId || orbId.length > 64) return false;
    const roomKey = this.roomKeyForPlayer(p);
    const gameMode = p.gameMode || DEFAULT_GAME_MODE_ID;
    const entry = this.ensureRegionOrbs(p.region, false, gameMode);
    const idx = entry.orbs.findIndex((o) => o.id === orbId);
    if (idx === -1) {
      this.send(p, {
        type: "exp_orbs",
        region: p.region,
        gameMode,
        orbs: entry.orbs,
        nextRefreshAt: entry.nextRefreshAt,
        refreshed: false,
      });
      return false;
    }
    const orb = entry.orbs[idx];
    const pickupRange = 5.5 + this.pickupRangeBonusFor(p);
    if (Math.hypot((p.x || 0) - orb.x, (p.z || 0) - orb.z) > pickupRange) {
      this.send(p, {
        type: "exp_orbs",
        region: p.region,
        gameMode,
        orbs: entry.orbs,
        nextRefreshAt: entry.nextRefreshAt,
        refreshed: false,
      });
      return false;
    }
    entry.orbs.splice(idx, 1);
    const tier = ORB_TIERS[orb.tier] || ORB_TIERS.lotus;
    const bonus = this.getSkillRewardMultipliers(p, "orb");
    const finalExp = Math.round((tier?.exp || 10) * bonus.expMult);
    const finalCoins = Math.round((tier?.coins || 2) * bonus.coinMult);
    this.send(p, {
      type: "orb_pickup_ack",
      picked: orb,
    });
    this.publishRegionOrbs(roomKey, entry, false);
    this.grantProgression(p, {
      exp: finalExp,
      coins: finalCoins,
      source: "orb",
      label: tier?.title || "Ngọc Di Sản",
    });
    this.addRage(p, RAGE_CONFIG.orbGains[orb.tier] || 6, "orb");
    return true;
  }
  visitLandmark(p, landmarkId) {
    if (this.now() < (p?.koUntil || 0)) return false;
    if (!p?.accountId || onlineConfig.progressionEnabled === false) return false;
    if (typeof landmarkId !== "string" || !landmarkId || landmarkId.length > 64) {
      return false;
    }
    p.visitedLandmarks ||= [];
    if (p.visitedLandmarks.includes(landmarkId)) return false;
    const area = this.areas.get(p.region);
    const lm = area?.landmarks?.find((item) => item.id === landmarkId);
    if (!lm) return false;
    const dist = Math.hypot((p.x || 0) - lm.x, (p.z || 0) - lm.z);
    if (dist > (lm.radius || 120)) return false;
    const cfg = PROGRESSION_CONFIG.rewards?.landmarkVisit || {};
    const bonus = this.getSkillRewardMultipliers(p, "landmark");
    this.grantProgression(p, {
      exp: Math.round((cfg.exp || 40) * bonus.expMult),
      coins: Math.round((cfg.coins || 10) * bonus.coinMult),
      source: "landmark",
      label: lm.title || landmarkId,
      landmarkId: lm.id,
      flushImmediate: true,
    });
    this.addRage(p, RAGE_CONFIG.interactionGain, "landmark", { forceSync: true });
    return true;
  }
  youthRideReward(p, rideId) {
    if (!p?.accountId || onlineConfig.progressionEnabled === false) return false;
    if (p.region !== "quoc-hoc") return false;
    if (typeof rideId !== "string" || !rideId || rideId.length > 48) return false;
    const now = this.now();
    const cfg = PROGRESSION_CONFIG.rewards?.youthRide || {};
    const cooldownMs = cfg.cooldownMs || 15000;
    if (now - (p.lastYouthRewardAt || 0) < cooldownMs) return false;
    const area = this.areas.get(p.region);
    const yc = area?.youthCenter || { x: 449, z: -311 };
    if (Math.hypot((p.x || 0) - yc.x, (p.z || 0) - yc.z) > 140) return false;
    p.lastYouthRewardAt = now;
    const bonus = this.getSkillRewardMultipliers(p, "youth_ride");
    this.grantProgression(p, {
      exp: Math.round((cfg.exp || 15) * bonus.expMult),
      coins: Math.round((cfg.coins || 5) * bonus.coinMult),
      source: "youth_ride",
      label: "Trung tâm Thanh Thiếu Nhi Huế",
    });
    this.addRage(p, RAGE_CONFIG.interactionGain, "youth_ride", { forceSync: true });
    return true;
  }
  binocularsRent(p) {
    if (!p?.accountId || onlineConfig.progressionEnabled === false) return false;
    if (p.region !== "quoc-hoc") return false;
    const BIA_DECK_CENTER = { x: 480.44, z: -498.06 };
    if (
      Math.hypot((p.x || 0) - BIA_DECK_CENTER.x, (p.z || 0) - BIA_DECK_CENTER.z) >
      140
    ) {
      return false;
    }
    const now = this.now();
    const cost = Math.max(0, Math.floor(Number(BINOCULARS_RENTAL_COST_COINS) || 100));
    const curCoins = Math.max(0, Math.floor(Number(p.accountCoins) || 0));
    if (curCoins < cost) {
      this.send(p, {
        type: "binoculars_rent_ack",
        ok: false,
        error: "INSUFFICIENT_COINS",
        coins: curCoins,
        cost,
      });
      this.sendInventorySync(p, "binoculars_rent_denied");
      return false;
    }
    p.accountCoins = curCoins - cost;
    this.syncActiveAvatarToCharacters(p);
    p.binocularsRentalUntil = now + 75_000;
    p.profileDirty = true;
    p.profileUpdatedAt = now;
    this.scheduleFlushProfile(p, true);
    this.sendInventorySync(p, "binoculars_rent");
    this.send(p, {
      type: "binoculars_rent_ack",
      ok: true,
      coins: p.accountCoins,
      spent: cost,
    });
    return true;
  }
  binocularsReward(p, spotId, spotKind = "grass") {
    if (!p?.accountId || onlineConfig.progressionEnabled === false) return false;
    if (p.region !== "quoc-hoc") return false;
    if (typeof spotId !== "string" || !spotId || spotId.length > 48) return false;
    const now = this.now();
    if (!Number.isFinite(p.binocularsRentalUntil) || now > p.binocularsRentalUntil) {
      return false;
    }
    const cfg = PROGRESSION_CONFIG.rewards?.binocularsKiss || {};
    const cooldownMs = cfg.cooldownMs || 3000;
    if (
      Number.isFinite(p.lastBinocularsRewardAt) &&
      now - p.lastBinocularsRewardAt < cooldownMs
    ) {
      return false;
    }
    p.binocularsSpotClaims ??= new Map();
    const lastSpotAt = p.binocularsSpotClaims.get(spotId);
    if (Number.isFinite(lastSpotAt) && now - lastSpotAt < 16000) return false;
    const BIA_DECK_CENTER = { x: 480.44, z: -498.06 };
    if (
      Math.hypot((p.x || 0) - BIA_DECK_CENTER.x, (p.z || 0) - BIA_DECK_CENTER.z) >
      140
    ) {
      return false;
    }
    p.lastBinocularsRewardAt = now;
    p.binocularsSpotClaims.set(spotId, now);
    const cleanKind = ["grass", "behind-bush", "behind-tree"].includes(spotKind)
      ? spotKind
      : "grass";
    const coverLabel =
      cleanKind === "behind-bush"
        ? "Sau lùm cây Bến Me"
        : cleanKind === "behind-tree"
          ? "Sau thân cây Bến Me"
          : "Bãi cỏ Bến Me";
    const rewardExp = computeBinocularsKissExp(p.accountLevel || 1);
    this.grantProgression(p, {
      exp: rewardExp,
      coins: Number.isFinite(cfg.coins) ? cfg.coins : 0,
      source: "binoculars",
      label: `Ống nhòm · ${coverLabel}`,
      flushImmediate: true,
    });
    this.addRage(p, RAGE_CONFIG.interactionGain, "binoculars", { forceSync: true });
    return true;
  }
  isPlayerInPvp(p, now = this.now()) {
    return Boolean(
      p &&
        (p.pvpDuelId ||
          p.inPvp ||
          (p.koKind === "pvp" && (p.koUntil || 0) > now) ||
          p.modeData?.inPvp),
    );
  }
  _syncPlayerActiveInventory(p, now = this.now()) {
    if (!p) return [];
    const activeId = cleanAvatarId(p.avatar);
    p.accountInventoryByAvatar = sanitizeInventoryByAvatar(
      p.accountInventoryByAvatar || {},
      {
        characters: p.accountCharacters || [],
        fallbackInventory:
          (!p.accountInventoryByAvatar || Object.keys(p.accountInventoryByAvatar).length === 0) &&
          Array.isArray(p.accountInventory) &&
          p.accountInventory.length > 0
            ? p.accountInventory
            : null,
        fallbackAvatarId: activeId,
        updatedAt: now,
      },
    );
    p.accountInventory = structuredClone(p.accountInventoryByAvatar[activeId] || []);
    p.inventory = deriveLegacyCharmInventory(p.accountInventory);
    return p.accountInventory;
  }
  _setPlayerAvatarInventory(p, nextInvList, avatarId = p?.avatar, now = this.now()) {
    if (!p) return [];
    const targetId = cleanAvatarId(avatarId || p.avatar);
    const activeId = cleanAvatarId(p.avatar);
    p.accountInventoryByAvatar = sanitizeInventoryByAvatar(
      p.accountInventoryByAvatar || {},
      {
        characters: p.accountCharacters || [],
        fallbackAvatarId: activeId,
        updatedAt: now,
      },
    );
    p.accountInventoryByAvatar[targetId] = sanitizeAccountInventory(nextInvList, now, {
      avatarId: targetId,
    });
    if (targetId === activeId) {
      p.accountInventory = structuredClone(p.accountInventoryByAvatar[targetId]);
      p.inventory = deriveLegacyCharmInventory(p.accountInventory);
    }
    return p.accountInventoryByAvatar[targetId];
  }
  sendInventorySync(p, reason = "sync", extra = {}) {
    if (!p?.send) return;
    const avatarId = cleanAvatarId(p.avatar);
    this._syncPlayerActiveInventory(p);
    const equippedGear = p.accountGearByAvatar?.[avatarId] || emptyGearLoadout();
    const quickSlots = sanitizeQuickSlots(
      p.accountQuickSlotsByAvatar?.[avatarId] || DEFAULT_QUICK_SLOTS,
    );
    this.send(p, {
      type: "inventory_sync",
      reason,
      avatarId,
      coins: Math.max(0, Math.floor(Number(p.accountCoins) || 0)),
      inventory: Array.isArray(p.accountInventory)
        ? structuredClone(p.accountInventory)
        : [],
      inventoryByAvatar: p.accountInventoryByAvatar
        ? structuredClone(p.accountInventoryByAvatar)
        : {},
      legacyCharmInventory: { ...(p.inventory || emptyCharmInventory()) },
      equippedGear,
      equippedGearByAvatar: p.accountGearByAvatar
        ? structuredClone(p.accountGearByAvatar)
        : {},
      gearEnhancementsByAvatar: p.accountGearEnhancementsByAvatar
        ? structuredClone(p.accountGearEnhancementsByAvatar)
        : {},
      quickSlots,
      quickSlotsByAvatar: p.accountQuickSlotsByAvatar
        ? structuredClone(p.accountQuickSlotsByAvatar)
        : {},
      cooldowns: p.quickItemCooldowns ? { ...p.quickItemCooldowns } : {},
      pvpHealUses: Math.max(0, Math.floor(Number(p.pvpHealUses) || 0)),
      pvpHealMaxUses: PVP_HEAL_MAX_USES,
      ...extra,
    });
  }
  useCharm(p, tierInput, { slotIndex = null, sendQuickAck = false } = {}) {
    const tierId = cleanCharmTier(tierInput);
    const now = this.now();
    if (!p?.accountId && p?.inventory) {
      const guestAvId = cleanAvatarId(p.avatar);
      p.accountInventoryByAvatar ||= {};
      p.accountInventoryByAvatar[guestAvId] = migrateLegacyCharmInventory(
        p.inventory,
        p.accountInventoryByAvatar[guestAvId] || [],
        now,
      );
    }
    this._syncPlayerActiveInventory(p, now);
    const speedItemId = tierId ? speedItemIdForTier(tierId) : null;
    const invMap = inventoryListToMap(p.accountInventory || []);
    const bagCount = speedItemId ? invMap[speedItemId] || 0 : 0;
    const legacyCount = tierId ? p.inventory[tierId] || 0 : 0;
    const available = Math.max(legacyCount, bagCount);
    if (!tierId || available <= 0) {
      this.send(p, {
        type: "boost_ack",
        rejected: true,
        inventory: { ...p.inventory },
      });
      if (sendQuickAck) {
        this.send(p, {
          type: "quick_item_ack",
          rejected: true,
          reason: "EMPTY",
          message: "Hết Bùa Tốc Độ trong kho đồ.",
          avatarId: cleanAvatarId(p.avatar),
          slotIndex,
          itemId: speedItemId,
          category: "speed_charm",
          qtyAfter: 0,
          inventory: Array.isArray(p.accountInventory)
            ? structuredClone(p.accountInventory)
            : [],
          inventoryByAvatar: p.accountInventoryByAvatar
            ? structuredClone(p.accountInventoryByAvatar)
            : {},
        });
      }
      return false;
    }
    const tier = CHARM_TIERS[tierId];
    const passive = this.playerPassiveStats(p);
    const durationMult = 1 + Math.max(0, Number(passive?.charmBonusPct) || 0) / 100;
    const effectiveDurationMs = Math.round(tier.durationMs * durationMult);
    const nextQty = Math.max(0, available - 1);
    p.inventory[tierId] = nextQty;
    if (speedItemId) {
      if (nextQty > 0) invMap[speedItemId] = nextQty;
      else delete invMap[speedItemId];
      this._setPlayerAvatarInventory(p, inventoryMapToList(invMap, now), p.avatar, now);
      if (p.accountId) {
        p.profileDirty = true;
        p.profileUpdatedAt = now;
        this.scheduleFlushProfile(p, false);
      }
    }
    if (p.boostTier === tier.id && p.boostUntil > now) {
      const remaining = Math.min(effectiveDurationMs * 2, p.boostUntil - now + effectiveDurationMs);
      p.boostUntil = now + remaining;
    } else {
      if ((p.boostMultiplier || 1) > tier.multiplier && now < (p.boostGraceUntil || 0)) {
        p.prevBoostMultiplier = p.boostMultiplier;
        p.prevBoostGraceUntil = now + 1200;
      }
      p.boostTier = tier.id;
      p.boostMultiplier = tier.multiplier;
      p.boostUntil = now + effectiveDurationMs;
    }
    p.boostGraceUntil = p.boostUntil + 1200;
    const remainingMs = Math.max(0, p.boostUntil - now);
    this.send(p, {
      type: "boost_ack",
      rejected: false,
      inventory: { ...p.inventory },
      boostTier: p.boostTier,
      boostMultiplier: p.boostMultiplier,
      remainingMs,
    });
    if (sendQuickAck) {
      this.send(p, {
        type: "quick_item_ack",
        rejected: false,
        slotIndex,
        itemId: speedItemId,
        category: "speed_charm",
        qtyAfter: nextQty,
        boostTier: p.boostTier,
        boostMultiplier: p.boostMultiplier,
        remainingMs,
        inventory: Array.isArray(p.accountInventory)
          ? structuredClone(p.accountInventory)
          : [],
      });
    }
    this.sendInventorySync(p, "use_charm");
    this.modeStates
      .get(this.roomKeyForPlayer(p))
      ?.state?.onCharmUsed?.(p, tier, this, now);
    this.snapshot();
    return true;
  }
  useQuickItem(p, payload = {}) {
    if (!p || p.evicted) return false;
    const now = this.now();
    const avatarId = cleanAvatarId(p.avatar);
    const quickSlots = sanitizeQuickSlots(
      p.accountQuickSlotsByAvatar?.[avatarId] || DEFAULT_QUICK_SLOTS,
    );
    const slotIndex =
      Number.isInteger(payload.slotIndex) &&
      payload.slotIndex >= 0 &&
      payload.slotIndex < 4
        ? payload.slotIndex
        : null;
    const rawItemId =
      slotIndex !== null
        ? quickSlots[slotIndex]
        : typeof payload.itemId === "string" && payload.itemId
          ? payload.itemId
          : payload.tier
            ? speedItemIdForTier(payload.tier)
            : null;
    const def = rawItemId ? getItemDefinition(rawItemId) : null;
    if (!def || !isConsumableCharm(def)) {
      this.send(p, {
        type: "quick_item_ack",
        rejected: true,
        reason: "INVALID_ITEM",
        message: "Ô phím tắt này chưa gắn bùa sử dụng.",
        slotIndex,
        itemId: rawItemId || null,
      });
      return false;
    }

    if (def.category === "speed_charm") {
      return this.useCharm(p, def.tier || tierForSpeedItemId(def.id), {
        slotIndex,
        sendQuickAck: true,
      });
    }

    if (now < (p.koUntil || 0)) {
      this.send(p, {
        type: "quick_item_ack",
        rejected: true,
        reason: "KO",
        message: "Không thể dùng Bùa Hồi Máu khi đang bị choáng KO.",
        slotIndex,
        itemId: def.id,
        category: def.category,
      });
      return false;
    }

    const invMap = inventoryListToMap(this._syncPlayerActiveInventory(p, now));
    const ownedQty = invMap[def.id] || 0;
    if (ownedQty <= 0) {
      this.send(p, {
        type: "quick_item_ack",
        rejected: true,
        reason: "EMPTY",
        message: `Đã hết ${def.shortName || def.name}.`,
        slotIndex,
        itemId: def.id,
        category: def.category,
        qtyAfter: 0,
      });
      return false;
    }

    p.quickItemCooldowns ||= {};
    const cdUntil = p.quickItemCooldowns[def.id] || 0;
    if (now < cdUntil) {
      this.send(p, {
        type: "quick_item_ack",
        rejected: true,
        reason: "COOLDOWN",
        message: `${def.shortName || def.name} đang hồi chiêu.`,
        slotIndex,
        itemId: def.id,
        category: def.category,
        cooldownUntil: cdUntil,
      });
      return false;
    }

    const inPvp = this.isPlayerInPvp(p, now);
    if (inPvp && (p.pvpHealUses || 0) >= PVP_HEAL_MAX_USES) {
      this.send(p, {
        type: "quick_item_ack",
        rejected: true,
        reason: "PVP_HEAL_LIMIT",
        message: `Trong trận PvP chỉ được dùng tối đa ${PVP_HEAL_MAX_USES} Bùa Hồi Máu.`,
        slotIndex,
        itemId: def.id,
        category: def.category,
        pvpHealUses: p.pvpHealUses || 0,
        pvpHealMaxUses: PVP_HEAL_MAX_USES,
      });
      return false;
    }

    const stats =
      p.rpgStats ||
      this.syncPlayerCombatStats(p, { resetHp: !Number.isFinite(p.hp) });
    const maxHp = Math.max(50, Math.round(Number(p.maxHp ?? stats.maxHp) || 150));
    const prevHp = Math.max(
      0,
      Math.min(maxHp, Math.round(Number(p.hp ?? maxHp) || 0)),
    );
    const hasSlowToCleanse = Boolean(def.cleanseSlow && now < (p.slowedUntil || 0));
    if (prevHp >= maxHp && !hasSlowToCleanse) {
      this.send(p, {
        type: "quick_item_ack",
        rejected: true,
        reason: "FULL_HP",
        message: "Máu đang đầy, chưa cần dùng Bùa Hồi Máu.",
        slotIndex,
        itemId: def.id,
        category: def.category,
        hp: prevHp,
        maxHp,
      });
      return false;
    }

    const pctHeal = Math.round((maxHp * (def.healPct || 0)) / 100);
    let rawHeal = Math.max(def.healMin || def.minHeal || 0, pctHeal);
    const healEffPct = Math.max(
      0,
      Math.min(60, Number(p.rpgStats?.talentBonus?.healEfficiencyPct) || 0),
    );
    if (healEffPct > 0 && rawHeal > 0) {
      rawHeal = Math.max(1, Math.round(rawHeal * (1 + healEffPct / 100)));
    }
    if (inPvp) {
      rawHeal = Math.round(rawHeal * PVP_HEAL_EFFICIENCY);
      p.pvpHealUses = (p.pvpHealUses || 0) + 1;
    }
    const nextHp = Math.min(maxHp, prevHp + rawHeal);
    const healAmount = Math.max(0, nextHp - prevHp);
    p.hp = nextHp;
    p.maxHp = maxHp;

    if (def.cleanseSlow && (p.slowedUntil || 0) > now) {
      p.slowedUntil = 0;
    }
    if ((def.rageGain || 0) > 0) {
      this.addRage(p, def.rageGain, "item", { now, forceSync: true });
    }

    const nextQty = ownedQty - 1;
    if (nextQty > 0) invMap[def.id] = nextQty;
    else delete invMap[def.id];
    this._setPlayerAvatarInventory(p, inventoryMapToList(invMap, now), p.avatar, now);
    const nextCdUntil = now + (def.cooldownMs || 10000);
    p.quickItemCooldowns[def.id] = nextCdUntil;
    if (p.accountId) {
      p.profileDirty = true;
      p.profileUpdatedAt = now;
      this.scheduleFlushProfile(p, false);
    }

    this.send(p, {
      type: "quick_item_ack",
      rejected: false,
      avatarId,
      slotIndex,
      itemId: def.id,
      category: def.category,
      qtyAfter: nextQty,
      hp: p.hp,
      maxHp,
      healAmount,
      rawHeal,
      inPvp,
      pvpHealUses: p.pvpHealUses || 0,
      pvpHealMaxUses: PVP_HEAL_MAX_USES,
      cooldownUntil: nextCdUntil,
      cooldownMs: def.cooldownMs || 10000,
      inventory: structuredClone(p.accountInventory),
      inventoryByAvatar: structuredClone(p.accountInventoryByAvatar || {}),
    });
    this.publishToRoom(this.roomKeyForPlayer(p), {
      type: "combat_heal",
      playerId: p.id,
      itemId: def.id,
      healAmount,
      hp: p.hp,
      maxHp,
    });
    this.sendStatsSync(p, "item_heal");
    this.sendInventorySync(p, "quick_item");
    return true;
  }
  modeAction(p, message) {
    if (!p || !message || typeof message !== "object") return;
    const roomKey = this.roomKeyForPlayer(p);
    this.modeStates
      .get(roomKey)
      ?.state?.onAction?.(p, message, this, this.now());
  }
  getPlayerCharacterLevel(p, avatarId = cleanAvatarId(p?.avatar)) {
    const cleaned = cleanAvatarId(avatarId);
    const char = Array.isArray(p?.accountCharacters)
      ? p.accountCharacters.find((c) => c.avatarId === cleaned)
      : null;
    if (char && Number.isFinite(char.level)) {
      return Math.max(1, Math.floor(char.level));
    }
    if (cleaned === cleanAvatarId(p?.avatar) && Number.isFinite(p?.accountLevel)) {
      return Math.max(1, Math.floor(p.accountLevel));
    }
    return 1;
  }
  buildClientCooldownSnapshot(p, now = this.now()) {
    const avatarId = cleanAvatarId(p?.avatar);
    const charLevel = this.getPlayerCharacterLevel(p, avatarId);
    const avatarUnlocked = this.isPlayerAvatarUnlocked(p, avatarId);
    const loadout = p?.accountLoadouts?.[avatarId] || null;
    const bySkill = {};
    if (p?.skillCooldownsBySkill && typeof p.skillCooldownsBySkill === "object") {
      for (const [skillId, readyAt] of Object.entries(p.skillCooldownsBySkill)) {
        const rem = Math.max(0, (Number(readyAt) || 0) - now);
        if (rem > 0) bySkill[skillId] = rem;
      }
    }
    const slotMs = {};
    for (const sKey of BATTLE_SLOT_KEYS) {
      const resolved = resolveEquippedSkillId(loadout, avatarId, sKey, {
        characterLevel: charLevel,
        avatarUnlocked,
      });
      const skillRem = resolved.skillId ? (bySkill[resolved.skillId] || 0) : 0;
      slotMs[`${sKey}Ms`] = skillRem;
    }
    const active1Ms = Math.max(
      slotMs.slot1Ms || 0,
      Math.max(0, (p?.skillCooldowns?.active1 || 0) - now),
    );
    const active2Ms = Math.max(
      slotMs.slot2Ms || 0,
      Math.max(0, (p?.skillCooldowns?.active2 || 0) - now),
    );
    return {
      active1Ms,
      active2Ms,
      ...slotMs,
      bySkill,
    };
  }
  playerSkillContext(p, slotInput, _now = this.now()) {
    const avatarId = cleanAvatarId(p?.avatar);
    const modeId = p?.gameMode || DEFAULT_GAME_MODE_ID;
    const charLevel = this.getPlayerCharacterLevel(p, avatarId);
    const avatarUnlocked = this.isPlayerAvatarUnlocked(p, avatarId);
    if (slotInput === "passive") {
      const def = getSkillByAvatarAndSlot(avatarId, "passive");
      const rank = def ? getSkillRankFromList(p?.accountSkills || [], def.id) : 1;
      const stats = def ? getSkillRankStats(def, rank, modeId) : null;
      return {
        avatarId,
        modeId,
        slotKey: "passive",
        def,
        rank,
        stats,
        unlocked: Boolean(def && avatarUnlocked && charLevel >= def.unlockLevel),
        charLevel,
      };
    }
    const loadout = p?.accountLoadouts?.[avatarId] || null;
    const resolved = resolveEquippedSkillId(loadout, avatarId, slotInput, {
      characterLevel: charLevel,
      avatarUnlocked,
    });
    const def = resolved.def;
    const rank = def ? getSkillRankFromList(p?.accountSkills || [], def.id) : 1;
    let stats = def ? getSkillRankStats(def, rank, modeId) : null;
    if (stats && this.isPlayerInPvp(p, _now)) {
      const baseRank2 = getSkillRankStats(def, 2, modeId) || stats;
      const normalized = { ...stats };
      if (Number.isFinite(normalized.damageMultiplier) && Number.isFinite(baseRank2.damageMultiplier)) {
        const edge = Math.max(-0.04, Math.min(0.08, (normalized.damageMultiplier - baseRank2.damageMultiplier) * 0.2));
        normalized.damageMultiplier = Math.round((baseRank2.damageMultiplier + edge) * 100) / 100;
      }
      if (Number.isFinite(normalized.armorPiercePct)) {
        normalized.armorPiercePct = Math.min(12, normalized.armorPiercePct);
      }
      if (Number.isFinite(normalized.enemySlowMs)) {
        normalized.enemySlowMs = Math.min(1800, normalized.enemySlowMs);
      }
      if (Number.isFinite(normalized.healPct)) {
        normalized.healPct = Math.min(12, normalized.healPct);
      }
      if (Number.isFinite(normalized.shieldHits)) {
        normalized.shieldHits = Math.min(2, normalized.shieldHits);
      }
      stats = normalized;
    }
    return {
      avatarId,
      modeId,
      slotKey: resolved.slotKey,
      def,
      rank,
      stats,
      unlocked: Boolean(def && avatarUnlocked && charLevel >= def.unlockLevel),
      charLevel,
    };
  }
  playerPassiveStats(p) {
    return this.playerSkillContext(p, "passive").stats || {};
  }
  isRageActive(p, now = this.now()) {
    return (p?.skillRageUntil || 0) > now;
  }
  addRage(
    p,
    amount,
    reason = "activity",
    { now = this.now(), forceSync = false } = {},
  ) {
    if (!p || !Number.isFinite(amount) || amount <= 0) return p?.rage || 0;
    if (this.isRageActive(p, now)) return p.rage || 0;
    let delta = amount;
    if (reason === "move") {
      const passive = this.playerPassiveStats(p);
      delta *= 1 + (Number(passive.moveRagePct) || 0) / 100;
    }
    const prev = Math.max(0, Number(p.rage) || 0);
    const next = Math.min(RAGE_CONFIG.max, prev + delta);
    p.rage = next;
    const reachedFull = prev < RAGE_CONFIG.max && next >= RAGE_CONFIG.max;
    if (forceSync || reachedFull || now - (p.lastRageSyncAt || 0) >= 400) {
      p.lastRageSyncAt = now;
      this.send(p, {
        type: "rage_sync",
        rage: Math.round(next * 10) / 10,
        rageActiveRemainingMs: Math.max(0, (p.skillRageUntil || 0) - now),
        reason,
      });
    }
    return next;
  }
  grantSkillSpeed(p, speedPct, durationMs, now = this.now()) {
    if (!p || !Number.isFinite(speedPct) || speedPct <= 0) return;
    const mult = 1 + Math.min(40, Math.max(0, speedPct)) / 100;
    const endsAt = now + Math.max(400, Number(durationMs) || 2000);
    if (now >= (p.skillSpeedUntil || 0) || mult >= (p.skillSpeedMult || 1)) {
      p.skillSpeedMult = mult;
      p.skillSpeedUntil = Math.max(p.skillSpeedUntil || 0, endsAt);
    } else {
      p.skillSpeedUntil = Math.max(p.skillSpeedUntil || 0, endsAt);
    }
    p.skillSpeedGraceUntil = Math.max(
      p.skillSpeedGraceUntil || 0,
      p.skillSpeedUntil + 1200,
    );
  }
  skillSpeedMultiplierFor(p, now = this.now()) {
    if (!p) return 1;
    const activeMult =
      now < (p.skillSpeedGraceUntil || 0)
        ? Math.max(1, Number(p.skillSpeedMult) || 1)
        : 1;
    const passive = this.playerPassiveStats(p);
    const sustainedDelay = Number(passive.sustainedDelayMs) || 2500;
    const sustainedMult =
      cleanAvatarId(p.avatar) === "boy" &&
      (p.skillSustainedMs || 0) >= sustainedDelay &&
      now >= (p.stunnedUntil || 0)
        ? 1 + (Number(passive.speedBonusPct) || 0) / 100
        : 1;
    return Math.min(1.5, activeMult * sustainedMult);
  }
  pickupRangeBonusFor(p, now = this.now()) {
    if (!p) return 0;
    const modeId = p.gameMode || DEFAULT_GAME_MODE_ID;
    const passive = this.playerPassiveStats(p);
    let bonus = Number(passive.pickupBonus) || 0;
    if (now < (p.skillAutoCollectUntil || 0)) {
      bonus += Number(p.skillAutoCollectRadius) || 0;
    }
    if (now < (p.skillRageUntil || 0)) {
      const rageCtx = this.playerSkillContext(p, "rage", now);
      bonus +=
        Number(rageCtx.stats?.magnetRadius) ||
        Number(rageCtx.stats?.pickupBonus) ||
        0;
    }
    if (now < (p.skillActivePickupUntil || 0)) {
      bonus += Number(p.skillActivePickupBonus) || 0;
    }
    const maxCap = modeId === "tag-chase" ? 4.0 : 9.0;
    return Math.max(0, Math.min(maxCap, bonus));
  }
  getSkillRewardMultipliers(p, source = "orb", now = this.now()) {
    if (!p) return { expMult: 1, coinMult: 1 };
    const passive = this.playerPassiveStats(p);
    let expPct = Number(passive.expBonusPct) || 0;
    let coinPct = 0;
    if (source === "landmark" || source === "river") {
      coinPct += Number(passive.landmarkCoinPct) || 0;
    }
    if (this.isRageActive(p, now)) {
      const rage = this.playerSkillContext(p, "rage", now).stats || {};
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
  isAllyForSkill(caster, target) {
    if (!caster || !target) return false;
    if (
      (caster.pvpDuelId && caster.pvpDuelId === target.pvpDuelId) ||
      (caster.pvpDuelId && caster !== target)
    ) {
      return false;
    }
    if ((caster.gameMode || DEFAULT_GAME_MODE_ID) !== "tag-chase") return true;
    const r1 = caster.tagStats?.role;
    const r2 = target.tagStats?.role;
    return r1 && r2 ? r1 === r2 : true;
  }
  safeDashTarget(p, meters, heading, lateral = false, steerDir = 0) {
    const area = this.areas.get(p.region);
    if (!area || !Number.isFinite(meters) || meters <= 0) return null;
    const yaw =
      lateral && steerDir
        ? heading + Math.sign(steerDir) * (Math.PI * 0.42)
        : heading;
    const steps = 6;
    let bestX = p.x || 0;
    let bestZ = p.z || 0;
    for (let i = 1; i <= steps; i++) {
      const dist = (meters * i) / steps;
      const nx = (p.x || 0) + Math.sin(yaw) * dist;
      const nz = (p.z || 0) + Math.cos(yaw) * dist;
      if (!this.contains(area.region, nx, nz)) break;
      const inRiver =
        Array.isArray(area.riverRings) &&
        area.riverRings.some((r) => inside({ x: nx, z: nz }, r));
      if (inRiver) {
        const sampler = this.createRoadSampler(p.region);
        if (sampler && !sampler.canPlace(nx, nz)) break;
      }
      bestX = nx;
      bestZ = nz;
    }
    return { x: bestX, z: bestZ };
  }
  tickSkillZones(now = this.now()) {
    for (const [roomKey, zones] of this.roomSkillZones.entries()) {
      const active = zones.filter((z) => z.expiresAt > now);
      if (active.length === 0) {
        this.roomSkillZones.delete(roomKey);
        continue;
      }
      this.roomSkillZones.set(roomKey, active);
      for (const p of this.roomPlayers(roomKey)) {
        if (!p.send || !p.ready) continue;
        for (const z of active) {
          if (Math.hypot((p.x || 0) - z.x, (p.z || 0) - z.z) > z.radius) continue;
          const pvpEnemy = Boolean(z.casterPvpDuelId && p.pvpDuelId === z.casterPvpDuelId && z.casterId !== p.id);
          const isAlly =
            !pvpEnemy &&
            (z.modeId !== "tag-chase" ||
              !z.casterRole ||
              !p.tagStats?.role ||
              z.casterRole === p.tagStats.role);
          if (isAlly && z.allySpeedPct > 0) {
            this.grantSkillSpeed(p, z.allySpeedPct, 900, now);
          } else if (
            !isAlly &&
            z.enemySlowMs > 0 &&
            (p.skillSlowImmuneUntil || 0) <= now &&
            (p.shieldUntil || 0) <= now
          ) {
            const tenacityMult = 1 - Math.min(45, p.rpgStats?.talentBonus?.tenacityPct || 0) / 100;
            p.slowedUntil = Math.max(
              p.slowedUntil || 0,
              now + Math.max(150, Math.round(z.enemySlowMs * tenacityMult)),
            );
          }
        }
      }
    }
  }
  useSkill(p, slotInput, options = {}) {
    const resolvedAlias = resolveSkillSlotAlias(slotInput);
    if (!p || p.evicted || !resolvedAlias) return false;
    const now = this.now();
    if (now < (p.koUntil || 0)) {
      this.send(p, {
        type: "skill_ack",
        rejected: true,
        reason: "KO",
        slot: slotInput,
        rage: Math.round((p.rage || 0) * 10) / 10,
      });
      return false;
    }
    if (p.pvpCountdownUntil && now < p.pvpCountdownUntil) {
      this.send(p, {
        type: "skill_ack",
        rejected: true,
        reason: "PVP_COUNTDOWN",
        slot: slotInput,
        rage: Math.round((p.rage || 0) * 10) / 10,
      });
      return false;
    }
    const stance = cleanStance(p.stance, p.speed);
    if (["cafe", "snack", "fish", "ride"].includes(stance)) {
      this.send(p, {
        type: "skill_ack",
        rejected: true,
        reason: "BUSY_STANCE",
        slot: slotInput,
        rage: Math.round((p.rage || 0) * 10) / 10,
      });
      return false;
    }
    const ctx = this.playerSkillContext(p, slotInput, now);
    if (!ctx.def || !ctx.stats) {
      this.send(p, {
        type: "skill_ack",
        rejected: true,
        reason: "NOT_EQUIPPED",
        slot: ctx.slotKey || slotInput,
        rage: Math.round((p.rage || 0) * 10) / 10,
      });
      return false;
    }
    if (!ctx.unlocked) {
      this.send(p, {
        type: "skill_ack",
        rejected: true,
        reason: "SKILL_LOCKED",
        slot: ctx.slotKey || slotInput,
        requiredLevel: ctx.def.unlockLevel,
        rage: Math.round((p.rage || 0) * 10) / 10,
      });
      return false;
    }
    const canBypassStun = Boolean(
      ctx.stats.cleanseAll || ctx.stats.cleanseHalf || ctx.stats.cleanseSelfAndAllies,
    );
    if (
      ctx.stats.combatSkill &&
      (!combatAllowed(p, now, { ignoreStun: canBypassStun }) ||
        (p.combatState?.action && now < p.combatState.action.endsAt))
    ) {
      this.send(p, {
        type: "skill_ack",
        rejected: true,
        reason: "BUSY_STANCE",
        slot: ctx.slotKey || slotInput,
      });
      return false;
    }
    const passive = this.playerPassiveStats(p);
    if (now < (p.stunnedUntil || 0) && !canBypassStun) {
      this.send(p, {
        type: "skill_ack",
        rejected: true,
        reason: "STUNNED",
        slot: ctx.slotKey || slotInput,
        rage: Math.round((p.rage || 0) * 10) / 10,
      });
      return false;
    }

    p.skillCooldowns ||= { active1: 0, active2: 0 };
    p.skillCooldownsBySkill ||= {};
    let effectiveCdMs = 0;
    const isRageSkill = ctx.def.category === "rage";

    if (isRageSkill) {
      if (this.isRageActive(p, now) || (p.rage || 0) < RAGE_CONFIG.max) {
        this.send(p, {
          type: "skill_ack",
          rejected: true,
          reason: this.isRageActive(p, now) ? "RAGE_ACTIVE" : "NO_RAGE",
          slot: ctx.slotKey || slotInput,
          skillId: ctx.def.id,
          rage: Math.round((p.rage || 0) * 10) / 10,
          rageActiveRemainingMs: Math.max(0, (p.skillRageUntil || 0) - now),
        });
        return false;
      }
      p.rage = 0;
      p.skillRageUntil = now + (ctx.stats.durationMs || 6000);
      p.skillRageFxType = ctx.def.fxType;
      p.lastRageSyncAt = now;
    } else {
      const legacyKey =
        slotInput === "active1" || ctx.slotKey === "slot1"
          ? "active1"
          : slotInput === "active2" || ctx.slotKey === "slot2"
            ? "active2"
            : null;
      const readyAt = p.skillCooldownsBySkill[ctx.def.id] || 0;
      if (now < readyAt) {
        this.send(p, {
          type: "skill_ack",
          rejected: true,
          reason: "COOLDOWN",
          slot: ctx.slotKey || slotInput,
          skillId: ctx.def.id,
          remainingCdMs: Math.max(0, readyAt - now),
          rage: Math.round((p.rage || 0) * 10) / 10,
        });
        return false;
      }
      effectiveCdMs = computeEffectiveCooldownMs(ctx.stats.cooldownMs, passive);
      p.skillCooldownsBySkill[ctx.def.id] = now + effectiveCdMs;
      if (legacyKey) {
        p.skillCooldowns[legacyKey] = now + effectiveCdMs;
      }
      this.addRage(p, RAGE_CONFIG.activeCastGain, "skill", {
        now,
        forceSync: true,
      });
    }

    if (ctx.stats.combatSkill) {
      return castCombatSkill(this, p, ctx, now, effectiveCdMs, ctx.slotKey || slotInput, options);
    }
    const durationMs = ctx.stats.durationMs || 2500;
    if (ctx.stats.speedPct) {
      this.grantSkillSpeed(p, ctx.stats.speedPct, durationMs, now);
    }

    if (ctx.stats.cleanseHalf) {
      if ((p.stunnedUntil || 0) > now) {
        p.stunnedUntil = now + Math.round((p.stunnedUntil - now) * 0.5);
      }
      if ((p.slowedUntil || 0) > now) {
        p.slowedUntil = now + Math.round((p.slowedUntil - now) * 0.5);
      }
    }
    if (ctx.stats.cleanseAll || ctx.stats.cleanseSelfAndAllies) {
      p.stunnedUntil = 0;
      p.slowedUntil = 0;
    }

    if (ctx.stats.shieldHits > 0) {
      p.skillShieldHits = Math.max(p.skillShieldHits || 0, ctx.stats.shieldHits);
      p.skillShieldUntil = Math.max(p.skillShieldUntil || 0, now + durationMs);
      p.skillShieldSkillId = ctx.def.id;
    }
    if (ctx.stats.slowImmune) {
      p.skillSlowImmuneUntil = Math.max(
        p.skillSlowImmuneUntil || 0,
        now + durationMs,
      );
    }
    if (ctx.stats.stunImmune || ctx.stats.trafficImmune || ctx.stats.stunImmuneMs) {
      const immDur = ctx.stats.stunImmuneMs || durationMs;
      p.skillStunImmuneUntil = Math.max(p.skillStunImmuneUntil || 0, now + immDur);
    }
    if (ctx.stats.pickupBonus && slotInput !== "rage") {
      p.skillActivePickupBonus = Math.max(
        p.skillActivePickupBonus || 0,
        ctx.stats.pickupBonus,
      );
      p.skillActivePickupUntil = Math.max(
        p.skillActivePickupUntil || 0,
        now + durationMs,
      );
    }
    if (ctx.stats.autoCollectRadius > 0) {
      p.skillAutoCollectRadius = Math.max(
        p.skillAutoCollectRadius || 0,
        ctx.stats.autoCollectRadius,
      );
      p.skillAutoCollectUntil = Math.max(
        p.skillAutoCollectUntil || 0,
        now + 1800,
      );
    }

    let relocate = null;
    if (ctx.stats.dashMeters > 0) {
      const heading = Number.isFinite(options?.heading)
        ? options.heading
        : p.heading || 0;
      const steerDir = Number(options?.steerDir) || 0;
      const landed = this.safeDashTarget(
        p,
        ctx.stats.dashMeters,
        heading,
        Boolean(ctx.stats.lateralEvade),
        steerDir,
      );
      if (landed) {
        p.x = landed.x;
        p.z = landed.z;
        p.credit = Math.max(p.credit || 0, ctx.stats.dashMeters + 2.5);
        relocate = { x: p.x, z: p.z, heading: p.heading };
      }
    }

    const pRoomKey = this.roomKeyForPlayer(p);
    const allyRadius =
      ctx.stats.allyRadius || ctx.stats.zoneRadius || ctx.stats.daisyTrailRadius || 0;
    if (allyRadius > 0) {
      for (const other of this.roomPlayers(pRoomKey, p)) {
        if (!other.send) continue;
        if (Math.hypot((other.x || 0) - (p.x || 0), (other.z || 0) - (p.z || 0)) > allyRadius) {
          continue;
        }
        if (!this.isAllyForSkill(p, other)) continue;
        if (ctx.stats.allySpeedPct) {
          this.grantSkillSpeed(
            other,
            ctx.stats.allySpeedPct,
            Math.min(4500, durationMs),
            now,
          );
        }
        if (ctx.stats.cleanseSelfAndAllies) {
          other.stunnedUntil = 0;
          other.slowedUntil = 0;
        }
        if (ctx.stats.allyRageGain) {
          this.addRage(other, ctx.stats.allyRageGain, "ally", {
            now,
            forceSync: true,
          });
        }
        if (ctx.stats.allyCooldownTrimMs > 0) {
          other.skillCooldowns ||= { active1: 0, active2: 0 };
          for (const sKey of ["active1", "active2"]) {
            if ((other.skillCooldowns[sKey] || 0) > now) {
              other.skillCooldowns[sKey] = Math.max(
                now,
                other.skillCooldowns[sKey] - ctx.stats.allyCooldownTrimMs,
              );
            }
          }
          this.send(other, {
            type: "rage_sync",
            rage: Math.round((other.rage || 0) * 10) / 10,
            rageActiveRemainingMs: Math.max(0, (other.skillRageUntil || 0) - now),
            cooldowns: {
              active1Ms: Math.max(0, (other.skillCooldowns.active1 || 0) - now),
              active2Ms: Math.max(0, (other.skillCooldowns.active2 || 0) - now),
            },
            reason: "ally_trim",
          });
        }
      }
    }

    if (
      ctx.modeId === "tag-chase" &&
      (ctx.stats.enemySlowMs > 0 || ctx.stats.pushRadius > 0 || ctx.stats.shockwaveRadius > 0)
    ) {
      const hitRadius = ctx.stats.shockwaveRadius || ctx.stats.pushRadius || 0;
      if (hitRadius > 0) {
        for (const other of this.roomPlayers(pRoomKey, p)) {
          if (!other.send || this.isAllyForSkill(p, other)) continue;
          const dx = (other.x || 0) - (p.x || 0);
          const dz = (other.z || 0) - (p.z || 0);
          const d = Math.hypot(dx, dz);
          if (d > hitRadius) continue;
          if (
            ctx.stats.enemySlowMs > 0 &&
            (other.skillSlowImmuneUntil || 0) <= now &&
            (other.shieldUntil || 0) <= now
          ) {
            const tenacityMult =
              1 - Math.min(45, other.rpgStats?.talentBonus?.tenacityPct || 0) / 100;
            other.slowedUntil = Math.max(
              other.slowedUntil || 0,
              now + Math.max(150, Math.round(ctx.stats.enemySlowMs * tenacityMult)),
            );
          }
          const area = this.areas.get(p.region);
          const len = d || 1;
          const nx = (other.x || 0) + (dx / len) * 1.4;
          const nz = (other.z || 0) + (dz / len) * 1.4;
          if (area && this.contains(area.region, nx, nz)) {
            other.x = nx;
            other.z = nz;
            this.send(other, {
              type: "mode_event",
              event: "tag_bump",
              relocate: { x: other.x, z: other.z, speed: other.speed || 0 },
              otherName: p.name,
            });
          }
        }
      }
    }

    if (ctx.stats.bonusCoinOnCast > 0 && ctx.modeId === "free-roam") {
      this.grantProgression(p, {
        coins: ctx.stats.bonusCoinOnCast,
        exp: 15,
        source: "skill",
        label: ctx.def.name,
      });
    }

    if (ctx.stats.zoneDurationMs > 0 && ctx.stats.zoneRadius > 0) {
      const list = this.roomSkillZones.get(pRoomKey) || [];
      list.push({
        id: `${p.id}-${now}`,
        casterId: p.id,
        casterRole: p.tagStats?.role || null,
        casterPvpDuelId: p.pvpDuelId || null,
        modeId: ctx.modeId,
        fxType: ctx.def.fxType,
        x: p.x || 0,
        z: p.z || 0,
        radius: ctx.stats.zoneRadius,
        expiresAt: now + ctx.stats.zoneDurationMs,
        allySpeedPct: ctx.stats.allySpeedPct || 0,
        enemySlowMs: ctx.stats.enemySlowMs || 0,
      });
      if (list.length > 16) list.shift();
      this.roomSkillZones.set(pRoomKey, list);
    }

    p.skillActiveFxType = ctx.def.fxType;
    p.skillActiveFxUntil = now + Math.max(1200, Math.min(durationMs, 9000));

    this.send(p, {
      type: "skill_ack",
      rejected: false,
      slot: slotInput,
      skillId: ctx.def.id,
      rank: ctx.rank,
      fxType: ctx.def.fxType,
      cooldownMs: effectiveCdMs,
      durationMs,
      rage: Math.round((p.rage || 0) * 10) / 10,
      rageActiveRemainingMs: Math.max(0, (p.skillRageUntil || 0) - now),
      relocate,
    });
    this.publishToRoom(pRoomKey, {
      type: "skill_fx",
      casterId: p.id,
      avatarId: ctx.avatarId,
      slot: slotInput,
      skillId: ctx.def.id,
      fxType: ctx.def.fxType,
      x: p.x || 0,
      y: p.y || 0.25,
      z: p.z || 0,
      heading: p.heading || 0,
      durationMs,
      zoneRadius:
        ctx.stats.zoneRadius ||
        ctx.stats.shockwaveRadius ||
        ctx.stats.allyRadius ||
        ctx.stats.sonicRadius ||
        0,
      relocate,
    });
    this.snapshot();
    return true;
  }
  getLiveAccountSnapshot(accountId) {
    if (!accountId) return null;
    for (const p of this.players.values()) {
      if (p.accountId === accountId && !p.evicted) {
        const syncedChars = this.syncActiveAvatarToCharacters(p);
        const characterLevels = {};
        for (const c of syncedChars) {
          characterLevels[c.avatarId] = Math.max(1, Math.floor(Number(c.level) || 1));
        }
        return {
          coins: Math.max(0, Math.floor(Number(p.accountCoins) || 0)),
          level: Math.max(1, Math.floor(Number(p.accountLevel) || 1)),
          maxLevel: getMaxCharacterLevel(syncedChars, p.accountLevel || 1),
          bossKills: Math.max(0, Math.floor(Number(p.accountBossKills) || 0)),
          characters: structuredClone(syncedChars),
          characterLevels,
          inventory: structuredClone(p.accountInventory || []),
          inventoryByAvatar: structuredClone(p.accountInventoryByAvatar || {}),
          equippedGearByAvatar: structuredClone(p.accountGearByAvatar || {}),
          gearEnhancementsByAvatar: structuredClone(p.accountGearEnhancementsByAvatar || {}),
          quickSlotsByAvatar: structuredClone(p.accountQuickSlotsByAvatar || {}),
          talentsByAvatar: structuredClone(p.accountTalentsByAvatar || {}),
          talentResetState: p.accountTalentResetState
            ? structuredClone(p.accountTalentResetState)
            : null,
        };
      }
    }
    return null;
  }
  isPlayerInCombatOrBusy(accountId, nowOrOptions = this.now(), maybeOptions = {}) {
    if (!accountId) return null;
    let now = this.now();
    let actionLabel = "đổi bộ kỹ năng";
    if (typeof nowOrOptions === "number") {
      now = nowOrOptions;
      if (maybeOptions?.actionLabel) actionLabel = maybeOptions.actionLabel;
    } else if (nowOrOptions && typeof nowOrOptions === "object") {
      if (Number.isFinite(nowOrOptions.now)) now = nowOrOptions.now;
      if (nowOrOptions.actionLabel) actionLabel = nowOrOptions.actionLabel;
    }
    for (const p of this.players.values()) {
      if (p.accountId !== accountId || p.evicted) continue;
      if (p.pvpDuelId || p.inPvp) {
        return { error: "IN_COMBAT", message: `Không thể ${actionLabel} khi đang trong trận PvP.` };
      }
      if (now < (p.koUntil || 0)) {
        return { error: "IN_COMBAT", message: `Không thể ${actionLabel} khi đang bị hạ gục.` };
      }
      if (now < (p.stunnedUntil || 0)) {
        return { error: "IN_COMBAT", message: `Không thể ${actionLabel} khi đang bị choáng.` };
      }
      if (p.combatState?.action && now < p.combatState.action.endsAt) {
        return { error: "IN_COMBAT", message: `Đang tung chiêu, hãy đợi kết thúc đòn đánh rồi ${actionLabel}.` };
      }
      if ((p.lastCombatAt || 0) > 0 && now - p.lastCombatAt < HP_RULES.regenDelayMs) {
        return { error: "IN_COMBAT", message: `Vừa giao tranh xong, hãy đợi vài giây ngoài giao tranh để ${actionLabel}.` };
      }
      const stance = cleanStance(p.stance, p.speed);
      if (["cafe", "snack", "fish", "ride"].includes(stance)) {
        return { error: "BUSY_STANCE", message: `Hãy kết thúc hoạt động hiện tại trước khi ${actionLabel}.` };
      }
    }
    return null;
  }
  applyAvatarUnlock(accountId, { avatarId, coins, characters, loadouts } = {}) {
    if (!accountId) return false;
    let updated = false;
    for (const p of this.players.values()) {
      if (p.accountId !== accountId || p.evicted) continue;
      if (Number.isFinite(coins)) {
        p.accountCoins = Math.max(0, Math.floor(coins));
      }
      if (Array.isArray(characters) && characters.length > 0) {
        p.accountCharacters = buildAccountCharacters({
          selectedAvatar: cleanAvatarId(p.avatar),
          legacyLevel: p.accountLevel || 1,
          legacyExp: p.accountExp || 0,
          legacyCoins: p.accountCoins || 0,
          existing: characters,
        });
        this.syncPlayerActiveCharacterStats(p);
      } else {
        this.syncActiveAvatarToCharacters(p);
      }
      if (loadouts && typeof loadouts === "object") {
        p.accountLoadouts = structuredClone(loadouts);
      }
      p.profileUpdatedAt = this.now();
      p.profileDirty = false;
      this.send(p, {
        type: "progression",
        source: "avatar_unlock",
        label: avatarId || "Mở khóa nhân vật",
        gainedExp: 0,
        gainedCoins: 0,
        levelUp: false,
        profile: this.publicProfile(p),
      });
      updated = true;
    }
    return updated;
  }
  applyCharacterSelection(
    accountId,
    {
      selectedAvatar,
      name,
      characters,
      inventory,
      inventoryByAvatar,
      equippedGearByAvatar,
      gearEnhancementsByAvatar,
      quickSlotsByAvatar,
    } = {},
  ) {
    if (!accountId) return false;
    let updated = false;
    const now = this.now();
    for (const p of this.players.values()) {
      if (p.accountId !== accountId || p.evicted) continue;
      if (typeof name === "string" && cleanPlayerName(name)) {
        p.name = cleanPlayerName(name);
      }
      if (Array.isArray(characters) && characters.length > 0) {
        p.accountCharacters = buildAccountCharacters({
          selectedAvatar: cleanAvatarId(selectedAvatar || p.avatar),
          legacyLevel: p.accountLevel || 1,
          legacyExp: p.accountExp || 0,
          legacyCoins: p.accountCoins || 0,
          existing: characters,
        });
      } else {
        this.syncActiveAvatarToCharacters(p);
      }
      if (inventoryByAvatar && typeof inventoryByAvatar === "object") {
        p.accountInventoryByAvatar = sanitizeInventoryByAvatar(inventoryByAvatar, {
          characters: p.accountCharacters || [],
          fallbackAvatarId: cleanAvatarId(selectedAvatar || p.avatar),
          updatedAt: now,
        });
      } else if (Array.isArray(inventory)) {
        this._setPlayerAvatarInventory(p, inventory, selectedAvatar || p.avatar, now);
      }
      if (equippedGearByAvatar && typeof equippedGearByAvatar === "object") {
        p.accountGearByAvatar = structuredClone(equippedGearByAvatar);
      }
      if (gearEnhancementsByAvatar && typeof gearEnhancementsByAvatar === "object") {
        p.accountGearEnhancementsByAvatar = sanitizeGearEnhancementsMap(
          gearEnhancementsByAvatar,
          {
            characters: p.accountCharacters || [],
            inventoryByAvatar: p.accountInventoryByAvatar || undefined,
          },
        );
      }
      if (quickSlotsByAvatar && typeof quickSlotsByAvatar === "object") {
        p.accountQuickSlotsByAvatar = sanitizeAccountQuickSlotsMap(
          quickSlotsByAvatar,
          p.accountCharacters || [],
        );
      }
      if (typeof selectedAvatar === "string") {
        const nextAv = cleanAvatarId(selectedAvatar);
        if (this.isPlayerAvatarUnlocked(p, nextAv)) {
          p.avatar = nextAv;
          this.syncPlayerActiveCharacterStats(p);
          this.syncPlayerCombatStats(p, { resetHp: false });
        }
      }
      this._syncPlayerActiveInventory(p, now);
      p.profileUpdatedAt = now;
      p.profileDirty = false;
      this.send(p, {
        type: "inventory",
        inventory: { ...p.inventory },
      });
      this.send(p, {
        type: "progression",
        source: "character_switch",
        label: p.avatar,
        gainedExp: 0,
        gainedCoins: 0,
        levelUp: false,
        profile: this.publicProfile(p),
      });
      this.sendStatsSync(p, "avatar_switch");
      this.sendInventorySync(p, "avatar_switch");
      updated = true;
    }
    if (updated) this.snapshot();
    return updated;
  }
  applyAccountSync(accountId, synced = {}) {
    if (!accountId || !synced || typeof synced !== "object") return false;
    let updated = false;
    const now = this.now();
    for (const p of this.players.values()) {
      if (p.accountId !== accountId || p.evicted) continue;
      if (Array.isArray(synced.characters) && synced.characters.length > 0) {
        p.accountCharacters = buildAccountCharacters({
          selectedAvatar: cleanAvatarId(synced.account?.selectedAvatar || p.avatar),
          legacyLevel: synced.account?.level || p.accountLevel || 1,
          legacyExp: synced.account?.exp || p.accountExp || 0,
          legacyCoins: synced.account?.coins || p.accountCoins || 0,
          existing: synced.characters,
        });
        this.syncPlayerActiveCharacterStats(p);
      }
      if (Array.isArray(synced.skills)) {
        p.accountSkills = structuredClone(synced.skills);
      }
      if (synced.loadouts && typeof synced.loadouts === "object") {
        p.accountLoadouts = structuredClone(synced.loadouts);
      }
      if (synced.inventoryByAvatar && typeof synced.inventoryByAvatar === "object") {
        p.accountInventoryByAvatar = sanitizeInventoryByAvatar(synced.inventoryByAvatar, {
          characters: p.accountCharacters || [],
          fallbackAvatarId: cleanAvatarId(p.avatar),
          updatedAt: now,
        });
      }
      if (synced.equippedGearByAvatar && typeof synced.equippedGearByAvatar === "object") {
        p.accountGearByAvatar = structuredClone(synced.equippedGearByAvatar);
      }
      if (synced.gearEnhancementsByAvatar && typeof synced.gearEnhancementsByAvatar === "object") {
        p.accountGearEnhancementsByAvatar = sanitizeGearEnhancementsMap(
          synced.gearEnhancementsByAvatar,
          {
            characters: p.accountCharacters || [],
            inventoryByAvatar: p.accountInventoryByAvatar || undefined,
          },
        );
      }
      if (synced.quickSlotsByAvatar && typeof synced.quickSlotsByAvatar === "object") {
        p.accountQuickSlotsByAvatar = sanitizeAccountQuickSlotsMap(
          synced.quickSlotsByAvatar,
          p.accountCharacters || [],
        );
      }
      if (synced.talentsByAvatar && typeof synced.talentsByAvatar === "object") {
        p.accountTalentsByAvatar = sanitizeTalentsByAvatar(synced.talentsByAvatar);
      }
      if (synced.talentResetState && typeof synced.talentResetState === "object") {
        p.accountTalentResetState = sanitizeTalentResetState(synced.talentResetState, now);
      }
      if (Number.isFinite(Number(synced.bossKills))) {
        p.accountBossKills = Math.max(
          Math.max(0, Math.floor(Number(p.accountBossKills) || 0)),
          Math.floor(Number(synced.bossKills)),
        );
      }
      if (Array.isArray(synced.account?.visitedLandmarks)) {
        p.visitedLandmarks = new Set(synced.account.visitedLandmarks);
      }
      this._syncPlayerActiveInventory(p, now);
      this.syncPlayerCombatStats(p, { resetHp: false });
      p.profileUpdatedAt = now;
      p.profileDirty = false;
      this.send(p, {
        type: "progression",
        source: "account_sync",
        label: "Đồng bộ tiến trình",
        gainedExp: 0,
        gainedCoins: 0,
        levelUp: false,
        profile: this.publicProfile(p),
      });
      this.sendStatsSync(p, "account_sync");
      this.sendInventorySync(p, "account_sync");
      updated = true;
    }
    return updated;
  }
  applySkillUpgrade(accountId, { skill, coins, skills, characters, loadouts } = {}) {
    if (!accountId) return false;
    let updated = false;
    for (const p of this.players.values()) {
      if (p.accountId !== accountId || p.evicted) continue;
      if (Array.isArray(characters) && characters.length > 0) {
        p.accountCharacters = buildAccountCharacters({
          selectedAvatar: cleanAvatarId(p.avatar),
          legacyLevel: p.accountLevel || 1,
          legacyExp: p.accountExp || 0,
          legacyCoins: p.accountCoins || 0,
          existing: characters,
        });
        this.syncPlayerActiveCharacterStats(p);
      } else if (Number.isFinite(coins)) {
        const nextCoins = Math.max(0, Math.floor(coins));
        const targetAv = cleanAvatarId(skill?.avatarId || p.avatar);
        if (targetAv === cleanAvatarId(p.avatar)) {
          p.accountCoins = nextCoins;
          this.syncActiveAvatarToCharacters(p);
        } else if (Array.isArray(p.accountCharacters)) {
          p.accountCharacters = p.accountCharacters.map((c) =>
            c.avatarId === targetAv ? { ...c, coins: nextCoins } : c,
          );
        }
      }
      if (Array.isArray(skills)) {
        p.accountSkills = structuredClone(skills);
      }
      if (loadouts && typeof loadouts === "object") {
        p.accountLoadouts = structuredClone(loadouts);
      }
      this.syncPlayerCombatStats(p, { resetHp: false });
      p.profileUpdatedAt = this.now();
      p.profileDirty = false;
      this.send(p, {
        type: "progression",
        source: "skill_upgrade",
        label: skill?.skillId || "Nâng cấp kỹ năng",
        gainedExp: 0,
        gainedCoins: 0,
        levelUp: false,
        profile: this.publicProfile(p),
      });
      this.sendStatsSync(p, "skill_upgrade");
      updated = true;
    }
    return updated;
  }
  applySkillLoadout(accountId, { avatarId, loadout, loadouts } = {}) {
    if (!accountId) return false;
    let updated = false;
    const now = this.now();
    for (const p of this.players.values()) {
      if (p.accountId !== accountId || p.evicted) continue;
      if (loadouts && typeof loadouts === "object") {
        p.accountLoadouts = structuredClone(loadouts);
      } else if (avatarId && loadout && typeof loadout === "object") {
        p.accountLoadouts ||= {};
        p.accountLoadouts[cleanAvatarId(avatarId)] = structuredClone(loadout);
      }
      p.profileUpdatedAt = now;
      p.profileDirty = false;
      this.send(p, {
        type: "progression",
        source: "skill_loadout",
        label: avatarId || "Cập nhật bộ kỹ năng",
        gainedExp: 0,
        gainedCoins: 0,
        levelUp: false,
        profile: this.publicProfile(p),
      });
      this.send(p, {
        type: "rage_sync",
        rage: Math.round((p.rage || 0) * 10) / 10,
        rageActiveRemainingMs: Math.max(0, (p.skillRageUntil || 0) - now),
        cooldowns: this.buildClientCooldownSnapshot(p, now),
        reason: "loadout_update",
      });
      updated = true;
    }
    return updated;
  }
  applyTalentUpdate(
    accountId,
    {
      avatarId,
      coins = null,
      characters = null,
      talentsByAvatar,
      talentResetState,
      bossKills = null,
      reason = "talent_update",
      label = "",
    } = {},
  ) {
    if (!accountId) return false;
    let updated = false;
    const now = this.now();
    for (const p of this.players.values()) {
      if (p.accountId !== accountId || p.evicted) continue;
      if (Array.isArray(characters) && characters.length > 0) {
        p.accountCharacters = buildAccountCharacters({
          selectedAvatar: cleanAvatarId(p.avatar),
          legacyLevel: p.accountLevel || 1,
          legacyExp: p.accountExp || 0,
          legacyCoins: p.accountCoins || 0,
          existing: characters,
        });
        this.syncPlayerActiveCharacterStats(p);
      } else if (Number.isFinite(coins)) {
        const nextCoins = Math.max(0, Math.floor(coins));
        const targetAv = cleanAvatarId(avatarId || p.avatar);
        if (targetAv === cleanAvatarId(p.avatar)) {
          p.accountCoins = nextCoins;
          this.syncActiveAvatarToCharacters(p);
        } else if (Array.isArray(p.accountCharacters)) {
          p.accountCharacters = p.accountCharacters.map((c) =>
            c.avatarId === targetAv ? { ...c, coins: nextCoins } : c,
          );
        }
      }
      if (talentsByAvatar && typeof talentsByAvatar === "object") {
        p.accountTalentsByAvatar = sanitizeTalentsByAvatar(talentsByAvatar);
      }
      if (talentResetState && typeof talentResetState === "object") {
        p.accountTalentResetState = sanitizeTalentResetState(talentResetState, now);
      }
      if (Number.isFinite(Number(bossKills))) {
        p.accountBossKills = Math.max(0, Math.floor(Number(bossKills)));
      }
      this.syncPlayerCombatStats(p, { resetHp: false });
      p.profileUpdatedAt = now;
      p.profileDirty = false;
      this.send(p, {
        type: "progression",
        source: reason,
        label: label || avatarId || "Cập nhật Thiên Phú",
        gainedExp: 0,
        gainedCoins: 0,
        levelUp: false,
        profile: this.publicProfile(p),
      });
      this.sendStatsSync(p, reason);
      updated = true;
    }
    return updated;
  }
  applyInventoryShop(
    accountId,
    {
      avatarId = null,
      coins,
      characters,
      inventory,
      inventoryByAvatar,
      equippedGearByAvatar,
      gearEnhancementsByAvatar,
      quickSlotsByAvatar,
      reason = "shop",
      label = "",
    } = {},
  ) {
    if (!accountId) return false;
    let updated = false;
    const now = this.now();
    for (const p of this.players.values()) {
      if (p.accountId !== accountId || p.evicted) continue;
      if (Array.isArray(characters) && characters.length > 0) {
        p.accountCharacters = buildAccountCharacters({
          selectedAvatar: cleanAvatarId(p.avatar),
          legacyLevel: p.accountLevel || 1,
          legacyExp: p.accountExp || 0,
          legacyCoins: p.accountCoins || 0,
          existing: characters,
        });
        this.syncPlayerActiveCharacterStats(p);
      } else if (Number.isFinite(coins)) {
        p.accountCoins = Math.max(0, Math.floor(coins));
        this.syncActiveAvatarToCharacters(p);
      }
      if (inventoryByAvatar && typeof inventoryByAvatar === "object") {
        p.accountInventoryByAvatar = sanitizeInventoryByAvatar(inventoryByAvatar, {
          characters: p.accountCharacters || [],
          fallbackInventory: p.accountInventory || [],
          fallbackAvatarId: cleanAvatarId(p.avatar),
          updatedAt: now,
        });
        this._syncPlayerActiveInventory(p, now);
      } else if (Array.isArray(inventory)) {
        const targetId = cleanAvatarId(avatarId || p.avatar);
        this._setPlayerAvatarInventory(p, inventory, targetId, now);
      }
      if (equippedGearByAvatar && typeof equippedGearByAvatar === "object") {
        p.accountGearByAvatar = structuredClone(equippedGearByAvatar);
      }
      if (gearEnhancementsByAvatar && typeof gearEnhancementsByAvatar === "object") {
        p.accountGearEnhancementsByAvatar = sanitizeGearEnhancementsMap(
          gearEnhancementsByAvatar,
          {
            characters: p.accountCharacters || [],
            inventoryByAvatar: p.accountInventoryByAvatar || undefined,
          },
        );
      }
      if (quickSlotsByAvatar && typeof quickSlotsByAvatar === "object") {
        p.accountQuickSlotsByAvatar = sanitizeAccountQuickSlotsMap(
          quickSlotsByAvatar,
          p.accountCharacters || [],
        );
      }
      this.syncPlayerCombatStats(p, { resetHp: false });
      p.profileUpdatedAt = now;
      p.profileDirty = false;
      this.send(p, {
        type: "inventory",
        inventory: { ...p.inventory },
      });
      this.send(p, {
        type: "progression",
        source: reason,
        label,
        gainedExp: 0,
        gainedCoins: 0,
        levelUp: false,
        profile: this.publicProfile(p),
      });
      this.sendStatsSync(p, reason);
      this.sendInventorySync(p, reason);
      updated = true;
    }
    return updated;
  }
  applyEquipmentChange(
    accountId,
    {
      avatarId,
      equippedGearByAvatar,
      gearEnhancementsByAvatar,
      inventory,
      inventoryByAvatar,
      characters,
      reason = "equipment",
      label = "",
    } = {},
  ) {
    if (!accountId) return false;
    let updated = false;
    const now = this.now();
    for (const p of this.players.values()) {
      if (p.accountId !== accountId || p.evicted) continue;
      if (Array.isArray(characters) && characters.length > 0) {
        p.accountCharacters = buildAccountCharacters({
          selectedAvatar: cleanAvatarId(p.avatar),
          legacyLevel: p.accountLevel || 1,
          legacyExp: p.accountExp || 0,
          existing: characters,
        });
      }
      if (inventoryByAvatar && typeof inventoryByAvatar === "object") {
        p.accountInventoryByAvatar = sanitizeInventoryByAvatar(inventoryByAvatar, {
          characters: p.accountCharacters || [],
          fallbackInventory: p.accountInventory || [],
          fallbackAvatarId: cleanAvatarId(p.avatar),
          updatedAt: now,
        });
        this._syncPlayerActiveInventory(p, now);
      } else if (Array.isArray(inventory)) {
        const targetId = cleanAvatarId(avatarId || p.avatar);
        this._setPlayerAvatarInventory(p, inventory, targetId, now);
      }
      if (equippedGearByAvatar && typeof equippedGearByAvatar === "object") {
        const cleanGearMap = {};
        for (const [rawAv, rawLoadout] of Object.entries(equippedGearByAvatar)) {
          const avId = cleanAvatarId(rawAv);
          const ch = (p.accountCharacters || []).find((c) => c.avatarId === avId);
          const hasAuthoritativeInv =
            (inventoryByAvatar && typeof inventoryByAvatar === "object") ||
            Array.isArray(inventory) ||
            (Array.isArray(p.accountInventoryByAvatar?.[avId]) &&
              p.accountInventoryByAvatar[avId].length > 0);
          const avInvMap = hasAuthoritativeInv
            ? inventoryListToMap(p.accountInventoryByAvatar?.[avId] || [])
            : null;
          cleanGearMap[avId] = sanitizeCharacterGear(rawLoadout, {
            inventoryMap: avInvMap,
            characterLevel: ch?.level || p.accountLevel || 1,
            classId: getClassArchetypeForAvatar(avId).id,
            avatarId: avId,
          });
        }
        p.accountGearByAvatar = cleanGearMap;
      }
      if (gearEnhancementsByAvatar && typeof gearEnhancementsByAvatar === "object") {
        p.accountGearEnhancementsByAvatar = sanitizeGearEnhancementsMap(
          gearEnhancementsByAvatar,
          {
            characters: p.accountCharacters || [],
            inventoryByAvatar: p.accountInventoryByAvatar || undefined,
          },
        );
      }
      this.syncPlayerCombatStats(p, { resetHp: false });
      p.profileUpdatedAt = now;
      p.profileDirty = false;
      this.send(p, {
        type: "progression",
        source: reason,
        label: label || avatarId || "Cập nhật trang bị",
        gainedExp: 0,
        gainedCoins: 0,
        levelUp: false,
        profile: this.publicProfile(p),
      });
      this.sendStatsSync(p, reason);
      this.sendInventorySync(p, reason);
      updated = true;
    }
    if (updated) this.snapshot();
    return updated;
  }
  applyQuickSlotsChange(accountId, { avatarId, quickSlotsByAvatar } = {}) {
    if (!accountId) return false;
    let updated = false;
    const now = this.now();
    for (const p of this.players.values()) {
      if (p.accountId !== accountId || p.evicted) continue;
      if (quickSlotsByAvatar && typeof quickSlotsByAvatar === "object") {
        p.accountQuickSlotsByAvatar = sanitizeAccountQuickSlotsMap(
          quickSlotsByAvatar,
          p.accountCharacters || [],
        );
      }
      p.profileUpdatedAt = now;
      p.profileDirty = false;
      this.send(p, {
        type: "progression",
        source: "quick_slots",
        label: avatarId || "Phím tắt dùng nhanh",
        gainedExp: 0,
        gainedCoins: 0,
        levelUp: false,
        profile: this.publicProfile(p),
      });
      this.sendInventorySync(p, "quick_slots");
      updated = true;
    }
    return updated;
  }
  grantMonsterLoot(p, mob, preRolledDrops = null) {
    if (!p || p.evicted) return [];
    const now = this.now();
    const spec = getMonsterSpec(mob?.kind);
    const drops = Array.isArray(preRolledDrops)
      ? preRolledDrops
      : rollMonsterLoot(spec, Math.random, { level: mob?.level, avatarId: p?.avatar });
    if (!Array.isArray(drops) || drops.length === 0) return [];
    const invMap = inventoryListToMap(this._syncPlayerActiveInventory(p, now));
    const applied = [];
    for (const d of drops) {
      const def = getItemDefinition(d?.itemId);
      const qty = Math.max(1, Math.floor(Number(d?.qty) || 1));
      if (!def || !isItemOwnedByAvatar(def, p.avatar)) continue;
      const cur = invMap[def.id] || 0;
      const next = Math.min(def.maxStack || 99, cur + qty);
      const actualQty = next - cur;
      if (actualQty <= 0) continue;
      invMap[def.id] = next;
      applied.push({
        itemId: def.id,
        name: def.name,
        shortName: def.shortName || def.name,
        rarity: def.rarity,
        category: def.category,
        qty: actualQty,
      });
    }
    if (applied.length === 0) return [];
    this._setPlayerAvatarInventory(p, inventoryMapToList(invMap, now), p.avatar, now);
    if (p.accountId) {
      p.profileDirty = true;
      p.profileUpdatedAt = now;
      this.scheduleFlushProfile(p, Boolean(mob?.isBoss));
    }
    this.send(p, {
      type: "inventory",
      inventory: { ...p.inventory },
    });
    this.send(p, {
      type: "loot_drop",
      monsterId: mob?.id || null,
      monsterName: mob?.name || spec?.name || "Quái vật",
      kind: mob?.kind || spec?.kind || null,
      isBoss: Boolean(mob?.isBoss),
      x: mob?.x ?? p.x,
      y: mob?.y ?? p.y,
      z: mob?.z ?? p.z,
      drops: applied,
    });
    this.sendInventorySync(p, "loot_drop");
    return applied;
  }
  state(p, m) {
    // Combat movement is integrated by the server; attacks hold their origin.
    if (p.combatState?.action && this.now() < p.combatState.action.endsAt) return;
    if (m.region !== p.region || !Number.isSafeInteger(m.seq) || m.seq <= p.seq)
      return;
    if (
      !["x", "y", "z", "heading", "speed", "lean"].every((k) =>
        Number.isFinite(m[k]),
      )
    )
      return;
    const now = this.now();
    const pRoomKey = this.roomKeyForPlayer(p);
    const modeState = this.modeStates.get(pRoomKey)?.state;
    const boostMult =
      now < (p.boostGraceUntil || 0) && Number.isFinite(p.boostMultiplier)
        ? Math.max(1, p.boostMultiplier)
        : 1;
    const prevMult =
      now < (p.prevBoostGraceUntil || 0) && Number.isFinite(p.prevBoostMultiplier)
        ? Math.max(1, p.prevBoostMultiplier)
        : 1;
    const modeMult = Math.max(1, modeState?.speedMultiplierFor?.(p, now) ?? 1);
    const skillMult = this.skillSpeedMultiplierFor(p, now);
    const agileMoveMult =
      (p.gameMode || DEFAULT_GAME_MODE_ID) !== "tag-chase"
        ? 1 + Math.max(0, Number(p.rpgStats?.moveSpeedBonusPct) || 0) / 100
        : 1;
    const activeMult = Math.max(boostMult, prevMult) * modeMult * skillMult * agileMoveMult;
    const elapsed = Math.max(0, now - p.stamp) / 1000;
    // Allow up to one second of buffered movement. A 2 m burst cap rejected
    // ordinary running whenever rendering/network stalled for a few frames,
    // repeatedly correcting a healthy player back toward their old spawn pose.
    // The refill rate still limits total movement; long teleports remain invalid.
    const movementRate = 9.5 * activeMult;
    p.credit = Math.min(movementRate, p.credit + elapsed * movementRate);
    p.stamp = now;
    p.seq = m.seq;
    const distance = Math.hypot(m.x - p.x, m.z - p.z);
    const prevStance = cleanStance(p.stance, p.speed);
    const nextStance = cleanStance(m.stance, m.speed);
    const FOUNTAIN_DOCK_CENTER = { x: 678.5, z: -714.0 };
    const DRAGON_DOCK_CENTER = { x: 570.96, z: -629.48 };
    const BIA_DECK_CENTER = { x: 480.44, z: -498.06 };
    const allowBoatBoard =
      p.region === "quoc-hoc" &&
      prevStance !== "boat" &&
      nextStance === "boat" &&
      Math.hypot(p.x - FOUNTAIN_DOCK_CENTER.x, p.z - FOUNTAIN_DOCK_CENTER.z) <= 45 &&
      Math.hypot(m.x - FOUNTAIN_DOCK_CENTER.x, m.z - FOUNTAIN_DOCK_CENTER.z) <= 45;
    const allowBoatExit =
      p.region === "quoc-hoc" &&
      prevStance === "boat" &&
      nextStance !== "boat" &&
      Math.hypot(m.x - FOUNTAIN_DOCK_CENTER.x, m.z - FOUNTAIN_DOCK_CENTER.z) <= 28;
    const allowCruiseBoard =
      p.region === "quoc-hoc" &&
      prevStance !== "cruise" &&
      nextStance === "cruise" &&
      Math.hypot(p.x - DRAGON_DOCK_CENTER.x, p.z - DRAGON_DOCK_CENTER.z) <= 85 &&
      Math.hypot(m.x - DRAGON_DOCK_CENTER.x, m.z - DRAGON_DOCK_CENTER.z) <= 85;
    const allowCruiseExit =
      p.region === "quoc-hoc" &&
      prevStance === "cruise" &&
      nextStance !== "cruise" &&
      Math.hypot(m.x - DRAGON_DOCK_CENTER.x, m.z - DRAGON_DOCK_CENTER.z) <= 85;
    const allowFishTransition =
      p.region === "quoc-hoc" &&
      ((prevStance !== "fish" && nextStance === "fish") ||
        (prevStance === "fish" && nextStance !== "fish")) &&
      distance <= 16 &&
      Math.hypot(m.x - BIA_DECK_CENTER.x, m.z - BIA_DECK_CENTER.z) <= 85;
    const allowCafeTransition =
      ((prevStance !== "cafe" && nextStance === "cafe") ||
        (prevStance === "cafe" && nextStance !== "cafe")) &&
      distance <= 12;
    const allowSnackTransition =
      ((prevStance !== "snack" && nextStance === "snack") ||
        (prevStance === "snack" && nextStance !== "snack")) &&
      distance <= 12;
    const allowActivityTeleport =
      allowBoatBoard ||
      allowBoatExit ||
      allowCruiseBoard ||
      allowCruiseExit ||
      allowFishTransition ||
      allowCafeTransition ||
      allowSnackTransition;
    const currentArea = this.areas.get(p.region);
    const isWaterStance = nextStance === "boat" || nextStance === "cruise";
    const invalidWaterRegion =
      (isWaterStance || nextStance === "fish") && p.region !== "quoc-hoc";
    const invalidWaterPos =
      isWaterStance &&
      Array.isArray(currentArea?.riverRings) &&
      currentArea.riverRings.length > 0 &&
      !currentArea.riverRings.some((r) => inside({ x: m.x, z: m.z }, r));
    if (
      now < p.stunnedUntil ||
      now < (p.koUntil || 0) ||
      Math.abs(m.speed) > 9.1 * activeMult ||
      m.y < -5 ||
      m.y > 40 ||
      Math.abs(m.lean) > 0.5 ||
      invalidWaterRegion ||
      invalidWaterPos ||
      (!allowActivityTeleport && distance > p.credit) ||
      !this.contains(currentArea.region, m.x, m.z)
    ) {
      if (invalidWaterRegion || invalidWaterPos) {
        p.stance = "idle";
        p.boatIndex = -1;
        p.speed = 0;
      }
      return this.send(p, { type: "correct", player: this.publicPlayer(p) });
    }
    if (nextStance === "cruise") {
      const nextHull = boatHull(m);
      const occupied = this.roomPlayers(pRoomKey, p).some(other =>
        other.send && other.ready && other.stance === "cruise" &&
        !other.paused && now - other.activeAt <= 2000 &&
        boatHullsOverlap(nextHull, boatHull(other)) &&
        (prevStance !== "cruise" || !boatHullsOverlap(boatHull(p),boatHull(other)) ||
          Math.hypot(m.x-other.x,m.z-other.z)<=Math.hypot(p.x-other.x,p.z-other.z))
      );
      if (occupied) {
        p.speed = 0;
        return this.send(p,{type:"correct",player:this.publicPlayer(p)});
      }
    }
    const old = { x: p.x, z: p.z };
    p.credit = allowActivityTeleport
      ? 2 * activeMult
      : Math.max(0, p.credit - distance);
    let nextBoatIndex = cleanBoatIndex(m.boatIndex, nextStance);
    if (nextStance === "boat") {
      const takenBoats = new Set(
        this.roomPlayers(pRoomKey, p)
          .filter(
            (other) =>
              other.send &&
              other.ready &&
              cleanStance(other.stance, other.speed) === "boat" &&
              other.boatIndex >= 0,
          )
          .map((other) => other.boatIndex),
      );
      if (nextBoatIndex < 0 || takenBoats.has(nextBoatIndex)) {
        let free = -1;
        for (let bi = 0; bi < PEDAL_BOAT_COUNT; bi++) {
          if (!takenBoats.has(bi)) {
            free = bi;
            break;
          }
        }
        nextBoatIndex = free;
      }
      if (nextBoatIndex < 0) {
        p.boatIndex = -1;
        p.stance = "idle";
        p.speed = 0;
        return this.send(p, { type: "correct", player: this.publicPlayer(p) });
      }
    } else {
      nextBoatIndex = -1;
    }
    const prevAvatar = cleanAvatarId(p.avatar);
    const requestedAvatar = m.avatar ? cleanAvatarId(m.avatar) : prevAvatar;
    const pvpLockedAvatar = Boolean(p.pvpDuelId || this.hasPendingPvpInvite(p.id, now));
    const nextAvatar =
      pvpLockedAvatar || (p.accountId && !this.isPlayerAvatarUnlocked(p, requestedAvatar))
        ? prevAvatar
        : requestedAvatar;
    const avatarSwitched = Boolean(p.accountId && nextAvatar !== prevAvatar);
    if(nextAvatar!==prevAvatar){p.combatBuff=null;p.combatState?.cancel();}
    if (avatarSwitched) {
      this.syncActiveAvatarToCharacters(p);
    }
    Object.assign(p, {
      x: m.x,
      y: m.y,
      z: m.z,
      heading: Math.atan2(Math.sin(m.heading), Math.cos(m.heading)),
      speed: m.speed,
      lean: m.lean,
      avatar: nextAvatar,
      stance: nextStance,
      jumpHeight: ["idle","walk","run"].includes(nextStance) && Number.isFinite(m.jumpHeight) ? Math.max(0,Math.min(1.85,m.jumpHeight)) : 0,
      boatIndex: nextBoatIndex,
      ready: true,
      paused: false,
      activeAt: now,
    });
    if (p.accountId) {
      const movedDist = Math.hypot(
        (m.x || 0) - (old.x || 0),
        (m.z || 0) - (old.z || 0),
      );
      if (movedDist > 0.05 || !p.poseUpdatedAt) {
        p.poseDirty = true;
        p.poseUpdatedAt = now;
      }
    }
    if (avatarSwitched) {
      this.syncPlayerActiveCharacterStats(p);
      this._syncPlayerActiveInventory(p, now);
      this.syncPlayerCombatStats(p, { resetHp: false });
      p.profileDirty = true;
      p.profileUpdatedAt = now;
      this.scheduleFlushProfile(p, true);
      this.send(p, {
        type: "progression",
        source: "character_switch",
        label: nextAvatar,
        gainedExp: 0,
        gainedCoins: 0,
        levelUp: false,
        profile: this.publicProfile(p),
      });
      this.sendInventorySync(p, "avatar_switch");
      this.sendStatsSync(p, "avatar_switch");
    }
    if (distance > 0.05 && Math.abs(m.speed) >= RAGE_CONFIG.minMoveSpeed) {
      p.skillSustainedMs = Math.min(10000, (p.skillSustainedMs || 0) + elapsed * 1000);
      const moveSec = Math.min(0.25, distance / Math.max(RAGE_CONFIG.minMoveSpeed, Math.abs(m.speed)));
      this.addRage(p, moveSec * RAGE_CONFIG.moveRatePerSec, "move", { now });
    } else if (Math.abs(m.speed) < 1.2) {
      p.skillSustainedMs = 0;
    }
    if (now < p.immuneUntil) return;
    for (const other of this.players.values()) {
      if (
        other === p ||
        !other.send ||
        !other.ready ||
        this.roomKeyForPlayer(other) !== pRoomKey ||
        now < other.immuneUntil ||
        (!other.paused && now - other.activeAt > 2000)
      )
        continue;
      const pActivity = cleanStance(p.stance, p.speed);
      const oActivity = cleanStance(other.stance, other.speed);
      if (
        (p.pvpDuelId && p.pvpDuelId === other.pvpDuelId) ||
        pActivity === "fish" ||
        oActivity === "fish" ||
        pActivity === "cruise" ||
        oActivity === "cruise" ||
        (pActivity === "boat") !== (oActivity === "boat") ||
        Math.abs(p.speed) + Math.abs(other.speed) < 0.5 ||
        !sweptContact(old, p, other)
      )
        continue;
      const handled = modeState?.onCollision?.(p, other, this, now, old);
      if (!handled) {
        p.x = old.x;
        p.z = old.z;
        for (const rider of [p, other]) {
          rider.speed = 0;
          rider.lean = 0;
          rider.stunnedUntil = now + 700;
          rider.immuneUntil = now + 3000;
        }
        const event = {
          type: "collision",
          eventId: randomUUID(),
          players: [this.publicPlayer(p), this.publicPlayer(other)],
        };
        this.publishToRoom(pRoomKey, event);
      }
      break;
    }
  }
  pause(p, reason = 'background') {
    p.combatState?.cancel();
    p.combatDummy=null;
    // Background tabs stop sending motion, but their loaded avatar stays present.
    // Only unloading a region makes its last pose unavailable for rendering.
    p.paused = true;
    p.speed = 0;
    p.lean = 0;
    if (reason === 'region') {
      onPlayerLeavePvp(this, p, "region_leave");
      p.ready = false;
      p.boatIndex = -1;
    }
    this.snapshot();
  }
  disconnect(p, intentional = false) {
    this.clearFlushTimers(p);
    this._recordPlayerPose(p);
    if (intentional) {
      onPlayerLeavePvp(this, p, "disconnect");
      this.modeStates.get(this.roomKeyForPlayer(p))?.state?.onLeave?.(p, this);
      this.players.delete(p.id);
    } else {
      p.send = null;
      p.ready = false;
      p.boatIndex = -1;
      p.expires = this.now() + this.reconnectMs;
    }
    this.snapshot();
  }
  publicPlayer(p) {
    const now = this.now();
    const boosted = now < (p.boostUntil || 0) && (p.boostMultiplier || 1) > 1;
    const skillRage = now < (p.skillRageUntil || 0);
    const skillFx = skillRage
      ? p.skillRageFxType
      : now < (p.skillActiveFxUntil || 0)
        ? p.skillActiveFxType
        : null;
    const modeData =
      this.modeStates
        .get(this.roomKeyForPlayer(p))
        ?.state?.publicPlayerData?.(p, now) || null;
    const {
      id,
      name,
      color,
      avatar,
      stance,
      boatIndex,
      riverScore,
      fishCount,
      region,
      x,
      y,
      z,
      heading,
      speed,
      lean,
      ready,
      paused,
    } = p;
    const cleanS = cleanStance(stance, speed);
    const cleanAv = cleanAvatarId(avatar);
    const rawGear = p.accountGearByAvatar?.[cleanAv] || null;
    let gear = null;
    if (rawGear && typeof rawGear === "object") {
      const compactGear = {};
      let hasEquipped = false;
      for (const slot of GEAR_SLOTS) {
        if (typeof rawGear[slot] === "string" && rawGear[slot]) {
          compactGear[slot] = rawGear[slot];
          hasEquipped = true;
        }
      }
      if (hasEquipped) gear = compactGear;
    }
    return {
      id,
      name,
      color,
      avatar: cleanAv,
      stance: cleanS,
      combat: publicCombat(p, now),
      jumpHeight: ["idle","walk","run"].includes(cleanS) ? p.jumpHeight || 0 : 0,
      boatIndex: cleanBoatIndex(boatIndex, cleanS),
      riverScore: riverScore || 0,
      fishCount: fishCount || 0,
      region,
      gameMode: p.gameMode || DEFAULT_GAME_MODE_ID,
      x,
      y,
      z,
      heading,
      speed,
      lean,
      ready,
      paused,
      boostTier: boosted ? p.boostTier : null,
      boostMultiplier: boosted ? p.boostMultiplier : 1,
      skillRage,
      ...(skillFx ? { skillFxType: skillFx } : {}),
      skillShielded: (p.skillShieldHits || 0) > 0 && now < (p.skillShieldUntil || 0),
      connected: !!p.send,
      hp: Math.max(0, Math.round(Number(p.hp ?? p.maxHp ?? 150) || 0)),
      maxHp: Math.max(50, Math.round(Number(p.maxHp ?? p.rpgStats?.maxHp ?? 150) || 150)),
      ko: now < (p.koUntil || 0),
      ...(p.accountId ? { level: p.accountLevel || 1 } : {}),
      ...(p.pvpDuelId ? { pvpDuelId: p.pvpDuelId } : {}),
      ...(gear ? { gear } : {}),
      ...(modeData ? { modeData } : {}),
    };
  }
  syncPlayerCombatStats(p, { resetHp = false, healDiff = false, fullHeal = false } = {}) {
    if (!p) return null;
    const avatarId = cleanAvatarId(p.avatar);
    const level = Math.max(1, Math.floor(Number(p.accountLevel) || 1));
    const equippedGear = p.accountGearByAvatar?.[avatarId] || emptyGearLoadout();
    const gearEnhancements = p.accountGearEnhancementsByAvatar?.[avatarId] || null;
    const talents = p.accountTalentsByAvatar?.[avatarId] || null;
    const statFn = (p.pvpDuelId || p.inPvp) ? computePvpCharacterStats : computeCharacterStats;
    const stats = statFn({
      avatarId,
      level,
      skills: Array.isArray(p.accountSkills) ? p.accountSkills : [],
      equippedGear,
      gearEnhancements,
      talents,
    });
    const prevMaxHp =
      Number.isFinite(p.maxHp) && p.maxHp > 0 ? p.maxHp : stats.maxHp;
    p.rpgStats = stats;
    p.maxHp = stats.maxHp;
    if (resetHp || fullHeal || !Number.isFinite(p.hp)) {
      p.hp = p.maxHp;
      if (fullHeal) {
        p.koUntil = 0;
        p.koKind = null;
      }
    } else if (healDiff && p.maxHp > prevMaxHp) {
      p.hp = Math.min(p.maxHp, p.hp + (p.maxHp - prevMaxHp));
    } else {
      p.hp = Math.max(0, Math.min(p.maxHp, p.hp));
    }
    return stats;
  }
  sendStatsSync(p, reason = "sync") {
    if (!p?.send) return;
    const now = this.now();
    const stats =
      p.rpgStats ||
      this.syncPlayerCombatStats(p, { resetHp: !Number.isFinite(p.hp) });
    const maxHp = Math.max(50, Math.round(Number(p.maxHp ?? stats.maxHp) || 150));
    const hp = Math.max(0, Math.min(maxHp, Math.round(Number(p.hp ?? maxHp) || 0)));
    this.send(p, {
      type: "stats_sync",
      reason,
      hp,
      maxHp,
      koUntil: p.koUntil || 0,
      koRemainingMs: Math.max(0, (p.koUntil || 0) - now),
      koKind: p.koKind || null,
      lastCombatAt: p.lastCombatAt || 0,
      stats,
    });
  }
  applyDamageToPlayer(
    targetPlayer,
    {
      attackerStats = null,
      attackerName = "",
      attackerId = null,
      rawDamage = null,
      rawMultiplier = 1,
      bonusFlat = 0,
      isSkill = false,
      skillPowerPct = 0,
      critRoll = Math.random(),
      allowCrit = true,
      kind = "pve",
      respectShield = false,
      knockback = false,
      isBossAttacker = false,
      isMonsterAttacker = false,
      isPvp = false,
    } = {},
  ) {
    if (!targetPlayer || targetPlayer.evicted) return null;
    const now = this.now();
    if(now < (targetPlayer.combatState?.invulnerableUntil || 0)) {
      this.publishToRoom(this.roomKeyForPlayer(targetPlayer),{type:'combat_evade',playerId:targetPlayer.id,x:targetPlayer.x,y:targetPlayer.y,z:targetPlayer.z});
      return {ignored:true,reason:'DODGE',damage:0,hp:targetPlayer.hp};
    }
    if (now < (targetPlayer.koUntil || 0)) {
      return { ignored: true, reason: "KO", hp: 0, maxHp: targetPlayer.maxHp || 150, ko: true };
    }
    if (
      respectShield &&
      (targetPlayer.skillShieldHits || 0) > 0 &&
      now < (targetPlayer.skillShieldUntil || 0)
    ) {
      targetPlayer.skillShieldHits -= 1;
      if (targetPlayer.skillShieldHits <= 0) {
        targetPlayer.skillShieldUntil = 0;
      }
      return {
        ignored: true,
        shieldBlocked: true,
        damage: 0,
        isCrit: false,
        hp: targetPlayer.hp,
        maxHp: targetPlayer.maxHp,
        ko: false,
      };
    }
    const defenderStats =
      targetPlayer.rpgStats ||
      this.syncPlayerCombatStats(targetPlayer, {
        resetHp: !Number.isFinite(targetPlayer.hp),
      });
    const hit = calculateCombatDamage({
      attackerStats,
      defenderStats:effectiveCombatStats(defenderStats,targetPlayer.combatBuff,now),
      rawDamage,
      rawMultiplier,
      bonusFlat,
      isSkill,
      skillPowerPct,
      critRoll,
      allowCrit,
      isBossAttacker,
      isMonsterAttacker,
      isPvp: Boolean(isPvp || kind === "pvp"),
    });
    const maxHp = Math.max(50, Math.round(Number(targetPlayer.maxHp ?? defenderStats.maxHp) || 150));
    const prevHp = Math.max(0, Math.min(maxHp, Math.round(Number(targetPlayer.hp ?? maxHp) || 0)));
    const nextHp = Math.max(0, prevHp - hit.damage);
    targetPlayer.hp = nextHp;
    targetPlayer.maxHp = maxHp;
    targetPlayer.lastCombatAt = now;
    if(knockback && hit.damage>0 && nextHp>0 && footStanceForCombat(targetPlayer.stance)){
      const pushed=sweepMove(targetPlayer,{x:targetPlayer.x-Math.sin(targetPlayer.heading)*.18,z:targetPlayer.z-Math.cos(targetPlayer.heading)*.18},combatPath(this,targetPlayer));
      targetPlayer.x=pushed.x;targetPlayer.z=pushed.z;
    }
    targetPlayer.lastHpRegenAt = now;
    targetPlayer._regenCarry = 0;
    const triggeredKo = nextHp <= 0;
    if (triggeredKo) {
      if (targetPlayer.combatState) {
        targetPlayer.combatState.action = null;
        targetPlayer.combatState.comboUntil = 0;
      }
      const koMs = kind === "pvp" ? HP_RULES.pvpTimeoutMs : HP_RULES.pveStunMs;
      targetPlayer.koKind = kind === "pvp" ? "pvp" : "pve";
      targetPlayer.koUntil = now + koMs;
      targetPlayer.stunnedUntil = Math.max(targetPlayer.stunnedUntil || 0, targetPlayer.koUntil);
      targetPlayer.speed = 0;
      targetPlayer.lean = 0;
    }
    const hitEvent = {
      type: "combat_hit",
      targetId: targetPlayer.id,
      attackerId: attackerId || null,
      attackerName: attackerName || "",
      x:targetPlayer.x,y:targetPlayer.y,z:targetPlayer.z,
      damage: hit.damage,
      rawDamage: hit.rawDamage,
      mitigation: hit.mitigation,
      isCrit: hit.isCrit,
      hp: nextHp,
      maxHp,
      ko: triggeredKo,
      koUntil: targetPlayer.koUntil || 0,
      stunnedUntil: targetPlayer.stunnedUntil || 0,
      koKind: targetPlayer.koKind || null,
      kind,
    };
    this.publishToRoom(this.roomKeyForPlayer(targetPlayer), hitEvent);
    this.sendStatsSync(targetPlayer, triggeredKo ? "ko" : "damage");
    return {
      ...hit,
      hp: nextHp,
      maxHp,
      ko: triggeredKo,
      koUntil: targetPlayer.koUntil || 0,
    };
  }
  trafficCrash(p, msg = {}) {
    if (!p || p.evicted) return null;
    const now = this.now();
    if (now < (p.lastTrafficCrashAt || 0) + 2200) {
      return null;
    }
    if (now < (p.koUntil || 0)) {
      return {
        ignored: true,
        reason: "KO",
        hp: 0,
        maxHp: p.maxHp || 150,
        ko: true,
      };
    }
    const actorType = normalizeTrafficActorType(msg?.actorType);
    if (actorType === "player") {
      return null;
    }
    p.lastTrafficCrashAt = now;
    const defenderStats =
      p.rpgStats ||
      this.syncPlayerCombatStats(p, {
        resetHp: !Number.isFinite(p.hp),
      });
    const maxHp = Math.max(
      50,
      Math.round(Number(p.maxHp ?? defenderStats.maxHp) || 150),
    );
    const prevHp = Math.max(
      0,
      Math.min(maxHp, Math.round(Number(p.hp ?? maxHp) || 0)),
    );
    const baseDamage = getTrafficCollisionDamage(maxHp, actorType);
    const guardPct = Math.max(
      0,
      Math.min(30, Number(defenderStats?.talentBonus?.pveTrafficGuardPct) || 0),
    );
    const damage = Math.max(1, Math.round(baseDamage * (1 - guardPct / 100)));
    const nextHp = Math.max(0, prevHp - damage);
    p.hp = nextHp;
    p.maxHp = maxHp;
    p.lastCombatAt = now;
    p.lastHpRegenAt = now;
    p._regenCarry = 0;
    if (p.combatState) {
      p.combatState.action = null;
      p.combatState.comboUntil = 0;
    }
    const tenacityMult =
      1 - Math.min(45, Number(defenderStats?.talentBonus?.tenacityPct) || 0) / 100;
    p.stunnedUntil = Math.max(
      p.stunnedUntil || 0,
      now + Math.max(250, Math.round(1000 * tenacityMult)),
    );
    p.speed = 0;
    const triggeredKo = nextHp <= 0;
    if (triggeredKo) {
      p.koKind = "pve";
      p.koUntil = now + HP_RULES.pveStunMs;
      p.stunnedUntil = Math.max(p.stunnedUntil || 0, p.koUntil);
      p.lean = 0;
    }
    const hitEvent = {
      type: "combat_hit",
      targetId: p.id,
      attackerId: null,
      attackerName: actorType,
      x: p.x,
      y: p.y,
      z: p.z,
      damage,
      rawDamage: damage,
      mitigation: 1,
      isCrit: false,
      hp: nextHp,
      maxHp,
      ko: triggeredKo,
      koUntil: p.koUntil || 0,
      koKind: p.koKind || null,
      kind: "traffic",
      actorType,
    };
    this.publishToRoom(this.roomKeyForPlayer(p), hitEvent);
    this.sendStatsSync(p, triggeredKo ? "ko" : "traffic_crash");
    return {
      actorType,
      damage,
      hp: nextHp,
      maxHp,
      ko: triggeredKo,
      koUntil: p.koUntil || 0,
    };
  }
  respawnPlayerSafely(p, now = this.now()) {
    if (!p) return null;
    const area = this.areas.get(p.region);
    const sampler = area ? this.createRoadSampler(p.region) : null;
    const pathFn = area ? combatPath(this, p) : null;
    const safeSpot = resolveStreetRespawnPoint({
      x: p.x || 0,
      z: p.z || 0,
      heading: p.heading || 0,
      roads: area?.roads || null,
      riverRings: area?.riverRings || null,
      contains: area ? (x, z) => this.contains(area.region, x, z) : null,
      groundAt: sampler ? (x, z) => sampler.groundAt(x, z) : null,
      canStand: pathFn ? (x, z, gy) => Boolean(pathFn(x, z, gy)) : null,
      extraAnchors: [
        area?.spawn,
        ...(Array.isArray(area?.spawnSlots) ? area.spawnSlots : []),
      ],
    });

    const groundY = sampler ? sampler.groundAt(safeSpot.x, safeSpot.z) : safeSpot.y;
    const safeY = Number.isFinite(groundY) ? groundY : 0.25;
    const stats =
      p.rpgStats || this.syncPlayerCombatStats(p, { resetHp: false });
    const fullHp = Math.max(50, Math.round(Number(p.maxHp ?? stats?.maxHp ?? 150)));
    p.combatState?.cancel();
    Object.assign(p, {
      x: safeSpot.x,
      z: safeSpot.z,
      y: safeY,
      heading: Number.isFinite(safeSpot.heading) ? safeSpot.heading : p.heading || 0,
      speed: 0,
      lean: 0,
      stance: "idle",
      jumpHeight: 0,
      boatIndex: -1,
      koUntil: 0,
      koKind: null,
      stunnedUntil: 0,
      immuneUntil: now + 2000,
      credit: 2,
      stamp: now,
      hp: fullHp,
      maxHp: fullHp,
      lastCombatAt: 0,
      lastHpRegenAt: now,
      _regenCarry: 0,
    });
    this.send(p, {
      type: "relocate",
      reason: "pve_respawn",
      player: this.publicPlayer(p),
    });
    this.sendStatsSync(p, "respawn");
    return { ...safeSpot, y: safeY };
  }
  tickCombatHealth(now = this.now()) {
    for (const p of this.players.values()) {
      if (p.evicted) continue;
      if (!p.rpgStats || !Number.isFinite(p.maxHp)) {
        this.syncPlayerCombatStats(p, { resetHp: !Number.isFinite(p.hp) });
      }
      if ((p.koUntil || 0) > 0 && now >= p.koUntil) {
        if (p.koKind !== "pvp") {
          this.respawnPlayerSafely(p, now);
        } else {
          p.koUntil = 0;
          p.koKind = null;
          p.stunnedUntil = 0;
          p.hp = p.maxHp;
          p.lastCombatAt = 0;
          p.lastHpRegenAt = now;
          p._regenCarry = 0;
          this.sendStatsSync(p, "respawn");
        }
        continue;
      }
      if ((p.koUntil || 0) > now) continue;
      if (p.hp >= p.maxHp) {
        p.lastHpRegenAt = now;
        p._regenCarry = 0;
        continue;
      }
      const combatClearAt = (p.lastCombatAt || 0) + HP_RULES.regenDelayMs;
      if (now < combatClearAt) {
        p.lastHpRegenAt = now;
        continue;
      }
      const regenFrom = Math.max(p.lastHpRegenAt || 0, p.lastCombatAt ? combatClearAt : now);
      const dtSec = Math.max(0, Math.min(30, (now - regenFrom) / 1000));
      p.lastHpRegenAt = now;
      if (dtSec <= 0) continue;
      const extraRegen = Math.max(
        0,
        Math.min(0.06, (Number(p.rpgStats?.talentBonus?.regenPerSecBonusPct) || 0) / 100),
      );
      p._regenCarry =
        (p._regenCarry || 0) +
        p.maxHp * (HP_RULES.regenRatePerSecPct + extraRegen) * dtSec;
      const wholeHeal = Math.floor(p._regenCarry);
      if (wholeHeal >= 1) {
        p._regenCarry -= wholeHeal;
        p.hp = Math.min(p.maxHp, p.hp + wholeHeal);
        if (p.hp >= p.maxHp) {
          p._regenCarry = 0;
          p.lastHpSyncAt = now;
          this.sendStatsSync(p, "regen");
        } else if (now - (p.lastHpSyncAt || 0) >= 400) {
          p.lastHpSyncAt = now;
          this.sendStatsSync(p, "regen");
        }
      }
    }
  }
  isPlayerAvatarUnlocked(p, avatarId) {
    if (!p?.accountId) return true;
    return isAvatarUnlockedForAccount(avatarId, {
      characters: p.accountCharacters,
      level: p.accountLevel || 1,
    });
  }
  syncActiveAvatarToCharacters(p) {
    if (!p?.accountId) return [];
    const activeId = cleanAvatarId(p.avatar);
    const nextCoins = Math.max(0, Math.floor(Number(p.accountCoins) || 0));
    const base = buildAccountCharacters({
      selectedAvatar: activeId,
      legacyLevel: p.accountLevel || 1,
      legacyExp: p.accountExp || 0,
      legacyCoins: nextCoins,
      existing: Array.isArray(p.accountCharacters) && p.accountCharacters.length > 0
        ? p.accountCharacters
        : null,
      isMigration: !Array.isArray(p.accountCharacters) || p.accountCharacters.length === 0,
    });
    const nextLevel = Math.max(1, Math.floor(Number(p.accountLevel) || 1));
    const nextExp = Math.max(0, Math.floor(Number(p.accountExp) || 0));
    const updated = base.map((c) =>
      c.avatarId === activeId
        ? { ...c, level: nextLevel, exp: nextExp, coins: nextCoins }
        : c,
    );
    p.accountCharacters = buildAccountCharacters({
      selectedAvatar: activeId,
      existing: updated,
    });
    return p.accountCharacters;
  }
  syncPlayerActiveCharacterStats(p) {
    if (!p?.accountId || !Array.isArray(p.accountCharacters)) return;
    const active = p.accountCharacters.find(
      (c) => c.avatarId === cleanAvatarId(p.avatar),
    );
    if (active) {
      p.accountLevel = Math.max(1, Math.floor(Number(active.level) || 1));
      p.accountExp = Math.max(0, Math.floor(Number(active.exp) || 0));
      p.accountCoins = Math.max(0, Math.floor(Number(active.coins) || 0));
    }
  }
  applyAccountData(p, accountData) {
    const acc = accountData?.account;
    if (!p || !acc?.id) return;
    p.accountId = acc.id;
    const activeAvatar = cleanAvatarId(p.avatar || acc.selectedAvatar);
    const incomingChars =
      Array.isArray(accountData.characters) && accountData.characters.length > 0
        ? accountData.characters
        : Array.isArray(acc.characters) && acc.characters.length > 0
          ? acc.characters
          : null;
    const rawAccCoins = Math.max(0, Math.floor(Number(acc.coins) || 0));
    p.accountCharacters = buildAccountCharacters({
      selectedAvatar: cleanAvatarId(acc.selectedAvatar || activeAvatar),
      legacyLevel: Math.max(1, Math.floor(Number(acc.level) || 1)),
      legacyExp: Math.max(0, Math.floor(Number(acc.exp) || 0)),
      legacyCoins: rawAccCoins,
      existing: incomingChars,
      isMigration: !incomingChars,
    });
    const activeChar = p.accountCharacters.find((c) => c.avatarId === activeAvatar);
    p.accountLevel = activeChar
      ? activeChar.level
      : Math.max(1, Math.floor(Number(acc.level) || 1));
    p.accountExp = activeChar
      ? activeChar.exp
      : Math.max(0, Math.floor(Number(acc.exp) || 0));
    p.accountCoins = activeChar
      ? Math.max(0, Math.floor(Number(activeChar.coins) || 0))
      : rawAccCoins;
    p.accountEquipped = acc.equipped || {};
    p.visitedLandmarks = Array.isArray(acc.visitedLandmarks)
      ? [...acc.visitedLandmarks]
      : [];
    const baseInv = Array.isArray(accountData.inventory)
      ? accountData.inventory
      : Array.isArray(acc.inventory)
        ? acc.inventory
        : [];
    const rawInvByAvatar =
      accountData.inventoryByAvatar || acc.inventoryByAvatar || {};
    const invByAvatar = sanitizeInventoryByAvatar(rawInvByAvatar, {
      characters: p.accountCharacters,
      fallbackInventory: baseInv,
      fallbackAvatarId: activeAvatar,
      updatedAt: Number(acc.updatedAt) || this.now(),
    });
    if (p.inventory && Object.values(p.inventory).some((v) => (Number(v) || 0) > 0)) {
      invByAvatar[activeAvatar] = migrateLegacyCharmInventory(
        p.inventory,
        invByAvatar[activeAvatar] || [],
      );
    }
    p.accountInventoryByAvatar = invByAvatar;
    p.accountInventory = structuredClone(invByAvatar[activeAvatar] || []);
    p.inventory = deriveLegacyCharmInventory(p.accountInventory);
    const rawGearByAvatar =
      accountData.equippedGearByAvatar || acc.equippedGearByAvatar || {};
    const gearByAvatar = {};
    for (const c of p.accountCharacters) {
      const avId = cleanAvatarId(c.avatarId);
      const classId = getClassArchetypeForAvatar(avId).id;
      const avInvMap = inventoryListToMap(invByAvatar[avId] || []);
      gearByAvatar[avId] = sanitizeCharacterGear(rawGearByAvatar[avId], {
        inventoryMap: avInvMap,
        characterLevel: c.level || 1,
        classId,
        avatarId: avId,
      });
    }
    p.accountGearByAvatar = gearByAvatar;
    p.accountGearEnhancementsByAvatar = sanitizeGearEnhancementsMap(
      accountData.gearEnhancementsByAvatar || acc.gearEnhancementsByAvatar || {},
      {
        characters: p.accountCharacters,
        inventoryByAvatar: invByAvatar,
      },
    );
    p.accountQuickSlotsByAvatar = sanitizeAccountQuickSlotsMap(
      accountData.quickSlotsByAvatar || acc.quickSlotsByAvatar || {},
      p.accountCharacters,
    );
    p.accountSkills = Array.isArray(accountData.skills)
      ? structuredClone(accountData.skills)
      : [];
    const unlockedAvatars = p.accountCharacters.filter((c) => c.unlocked).map((c) => c.avatarId);
    p.accountLoadouts = sanitizeAccountLoadouts(
      accountData.loadouts || acc.loadouts || {},
      { characters: p.accountCharacters, unlockedAvatars },
    );
    p.accountBossKills = Math.max(
      0,
      Math.floor(Number(accountData.bossKills ?? acc.bossKills) || 0),
    );
    p.accountTalentsByAvatar = sanitizeTalentsByAvatar(
      accountData.talentsByAvatar || acc.talentsByAvatar || {},
    );
    p.accountTalentResetState = sanitizeTalentResetState(
      accountData.talentResetState || acc.talentResetState || null,
      this.now(),
    );
    p.profileDirty = false;
    p.profileUpdatedAt = Number(acc.updatedAt) || this.now();
  }
  publicProfile(p) {
    if (!p?.accountId) return null;
    const characters = this.syncActiveAvatarToCharacters(p);
    const avatarId = cleanAvatarId(p.avatar);
    const level = Math.max(1, Math.floor(Number(p.accountLevel) || 1));
    const equippedGear = p.accountGearByAvatar?.[avatarId] || emptyGearLoadout();
    const gearEnhancements = p.accountGearEnhancementsByAvatar?.[avatarId] || null;
    const quickSlots = sanitizeQuickSlots(
      p.accountQuickSlotsByAvatar?.[avatarId] || DEFAULT_QUICK_SLOTS,
    );
    const talents = p.accountTalentsByAvatar?.[avatarId] || null;
    const stats =
      p.rpgStats ||
      computeCharacterStats({
        avatarId,
        level,
        skills: Array.isArray(p.accountSkills) ? p.accountSkills : [],
        equippedGear,
        gearEnhancements,
        talents,
      });
    const maxHp = Math.max(50, Math.round(Number(p.maxHp ?? stats.maxHp) || 150));
    const hp = Math.max(0, Math.min(maxHp, Math.round(Number(p.hp ?? maxHp) || 0)));
    const unlockedAvatars = characters.filter((c) => c.unlocked).map((c) => c.avatarId);
    const loadouts = sanitizeAccountLoadouts(p.accountLoadouts || {}, {
      characters,
      unlockedAvatars,
    });
    return {
      id: p.accountId,
      name: p.name,
      level,
      exp: Math.max(0, Math.floor(Number(p.accountExp) || 0)),
      nextLevelExp: expRequiredForLevel(level),
      coins: Math.max(0, Math.floor(Number(p.accountCoins) || 0)),
      title: getLevelTitle(level),
      selectedAvatar: avatarId,
      equipped: p.accountEquipped || {},
      equippedGear: structuredClone(equippedGear),
      equippedGearByAvatar: p.accountGearByAvatar
        ? structuredClone(p.accountGearByAvatar)
        : {},
      gearEnhancementsByAvatar: p.accountGearEnhancementsByAvatar
        ? structuredClone(p.accountGearEnhancementsByAvatar)
        : {},
      quickSlots,
      quickSlotsByAvatar: p.accountQuickSlotsByAvatar
        ? structuredClone(p.accountQuickSlotsByAvatar)
        : {},
      visitedLandmarks: p.visitedLandmarks || [],
      inventory: p.accountInventory || [],
      inventoryByAvatar: p.accountInventoryByAvatar
        ? structuredClone(p.accountInventoryByAvatar)
        : {},
      skills: p.accountSkills || [],
      loadouts,
      bossKills: Math.max(0, Math.floor(Number(p.accountBossKills) || 0)),
      talentsByAvatar: p.accountTalentsByAvatar
        ? structuredClone(p.accountTalentsByAvatar)
        : {},
      talentResetState: p.accountTalentResetState
        ? sanitizeTalentResetState(p.accountTalentResetState, this.now())
        : sanitizeTalentResetState(null, this.now()),
      characters: structuredClone(characters),
      hp,
      maxHp,
      koUntil: p.koUntil || 0,
      stats,
    };
  }
  exportPlayerProfile(p) {
    if (!p?.accountId) return null;
    const characters = this.syncActiveAvatarToCharacters(p);
    const hasSafePose =
      p.stance !== "boat" &&
      p.stance !== "cruise" &&
      this._isSafeResumePose(p.region, p);
    return {
      id: p.accountId,
      name: p.name,
      level: Math.max(1, Math.floor(Number(p.accountLevel) || 1)),
      exp: Math.max(0, Math.floor(Number(p.accountExp) || 0)),
      coins: Math.max(0, Math.floor(Number(p.accountCoins) || 0)),
      selectedAvatar: cleanAvatarId(p.avatar),
      equipped: p.accountEquipped || {},
      visitedLandmarks: p.visitedLandmarks || [],
      characters: structuredClone(characters),
      inventory: structuredClone(p.accountInventory || []),
      inventoryByAvatar: structuredClone(p.accountInventoryByAvatar || {}),
      legacyCharmInventory: { ...(p.inventory || emptyCharmInventory()) },
      equippedGearByAvatar: structuredClone(p.accountGearByAvatar || {}),
      gearEnhancementsByAvatar: structuredClone(p.accountGearEnhancementsByAvatar || {}),
      quickSlotsByAvatar: structuredClone(p.accountQuickSlotsByAvatar || {}),
      bossKills: Math.max(0, Math.floor(Number(p.accountBossKills) || 0)),
      talentsByAvatar: structuredClone(p.accountTalentsByAvatar || {}),
      talentResetState: p.accountTalentResetState
        ? sanitizeTalentResetState(p.accountTalentResetState, this.now())
        : null,
      ...(hasSafePose
        ? {
            lastPose: {
              region: p.region,
              gameMode: p.gameMode || DEFAULT_GAME_MODE_ID,
              x: p.x,
              y: Number.isFinite(p.y) ? p.y : 0,
              z: p.z,
              heading: Number.isFinite(p.heading) ? p.heading : 0,
              updatedAt: p.poseUpdatedAt || this.now(),
            },
          }
        : {}),
      updatedAt: p.profileUpdatedAt || this.now(),
    };
  }
  collectDirtyProfiles() {
    const dirty = [];
    for (const p of this.players.values()) {
      if (p.accountId && (p.profileDirty || p.poseDirty)) {
        const snapshot = this.exportPlayerProfile(p);
        if (snapshot) dirty.push({ player: p, snapshot });
      }
    }
    return dirty;
  }
  summary() {
    this.expire();
    const regions = {};
    const rooms = {};
    let connected = 0;
    for (const p of this.players.values()) {
      if (p.send) connected++;
      if (p.region) regions[p.region] = (regions[p.region] || 0) + 1;
      const roomKey = this.roomKeyForPlayer(p);
      if (roomKey) rooms[roomKey] = (rooms[roomKey] || 0) + 1;
    }
    return {
      ok: true,
      players: this.players.size,
      connected,
      limit: this.maxPlayersPerRegion,
      maxTotalPlayers: this.maxTotalPlayers,
      regions,
      rooms,
    };
  }
  snapshot() {
    this.expire();
    this.tickCharms();
    this.tickOrbs();
    const time = this.now();
    this.tickPvpDuels(time);
    this.tickCombatHealth(time);
    tickCombat(this, time);
    tickRoomMonsters(this, time);
    this.tickSkillZones(time);
    const byRoom = new Map();
    for (const p of this.players.values()) {
      const roomKey = this.roomKeyForPlayer(p);
      let list = byRoom.get(roomKey);
      if (!list) {
        list = [];
        byRoom.set(roomKey, list);
      }
      list.push(this.publicPlayer(p));
    }
    for (const [roomKey, list] of byRoom.entries()) {
      this.modeStates.get(roomKey)?.state?.tick?.(this, list, time);
    }
    for (const p of this.players.values()) {
      if (!p.send) continue;
      const roomKey = this.roomKeyForPlayer(p);
      const list = byRoom.get(roomKey) || [];
      const modeId = p.gameMode || DEFAULT_GAME_MODE_ID;
      const monsterSim =
        modeId === "free-roam"
          ? ensureRoomMonsters(this, roomKey, p.region, modeId)
          : null;
      let monsterPayload = {};
      if (monsterSim) {
        if (p._skipNextSnapshotMonsters) {
          p._skipNextSnapshotMonsters = false;
        } else {
          monsterPayload = {
            monsters: monsterSim.publicList(time, {
              near: p,
              radius: 225,
              includeBosses: true,
            }),
            monstersPartial: true,
          };
        }
      }
      this.send(p, {
        type: "snapshot",
        time,
        region: p.region,
        gameMode: modeId,
        limit: this.maxPlayersPerRegion,
        occupied: list.length,
        players: list,
        ...monsterPayload,
      });
    }
  }
}
