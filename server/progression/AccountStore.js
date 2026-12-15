import {
  AVATAR_CATALOG,
  cleanAvatarId,
  cleanPlayerName,
  DEFAULT_AVATAR_ID,
} from "../../src/core/network/protocol.js";
import {
  formatRestoreCode,
  generateRestoreCode,
  generateSessionToken,
  isValidSessionToken,
  normalizeRestoreCode,
  sha256Hex,
} from "./restoreCode.js";
import {
  buildAccountCharacters,
  expRequiredForLevel as catalogExpRequiredForLevel,
  getAvatarUnlockCost,
  getLevelTitle,
  isAvatarUnlockedForAccount,
  isAvatarUnlockedForLevel,
} from "../../src/core/progression/progressionCatalog.js";
import {
  canUpgradeSkill,
  clampSkillRank,
  getSkillDefinition,
  sanitizeAccountLoadouts,
  sanitizeSkillLoadout,
  SKILL_MIN_RANK,
  validateSkillLoadoutUpdate,
} from "../../src/core/progression/skillsCatalog.js";
import {
  canCharacterEquipItem,
  canEnhanceEquipment,
  computeQuickSellEquipmentPlan,
  countEquippedCopiesForAvatar,
  emptyGearLoadout,
  GEAR_SLOTS,
  getItemDefinition,
  inventoryListToMap,
  inventoryMapToList,
  isConsumableCharm,
  isItemOwnedByAvatar,
  migrateLegacyCharmInventory,
  QUICK_SELL_MAX_EQUIPMENT_RARITY_ORDER,
  sanitizeAccountInventory,
  sanitizeAccountQuickSlotsMap,
  sanitizeCharacterGear,
  sanitizeCharacterGearEnhancements,
  sanitizeGearEnhancementsMap,
  sanitizeInventoryByAvatar,
} from "../../src/core/progression/itemsCatalog.js";
import {
  canNpcSellItem,
  getNpcMerchant,
} from "../../src/core/progression/npcShopCatalog.js";
import {
  getClassArchetypeForAvatar,
} from "../../src/core/progression/statsCatalog.js";
import {
  canResetTalents,
  canUpgradeTalent,
  computeTalentPointSummary,
  getTalentDefinition,
  sanitizeTalentAllocations,
  sanitizeTalentResetState,
  sanitizeTalentsByAvatar,
} from "../../src/core/progression/talentsCatalog.js";

const VALID_AVATAR_IDS = new Set(AVATAR_CATALOG.map((a) => a.id));

export function expRequiredForLevel(level = 1) {
  return catalogExpRequiredForLevel(level);
}

export function getProgressionSaveIntervalMs(config = {}) {
  const sec = Number(config?.progressionSaveIntervalSeconds);
  const safeSec = Number.isFinite(sec) ? Math.max(15, Math.min(600, sec)) : 90;
  return Math.round(safeSec * 1000);
}

export function sanitizeEquipped(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {};
  }
  const out = {};
  if (typeof raw.trail === "string" && /^[a-z0-9-]{1,32}$/.test(raw.trail)) {
    out.trail = raw.trail;
  }
  if (typeof raw.title === "string" && /^[a-z0-9-]{1,32}$/.test(raw.title)) {
    out.title = raw.title;
  }
  if (Array.isArray(raw.quickSlots)) {
    out.quickSlots = raw.quickSlots
      .filter((id) => typeof id === "string" && /^[a-z0-9-]{1,32}$/.test(id))
      .slice(0, 4);
  }
  return out;
}

export function sanitizeVisitedLandmarks(raw) {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((x) => typeof x === "string" && x.length <= 64))].slice(
    0,
    200,
  );
}

export function sanitizeLastPose(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const region =
    typeof raw.region === "string" && /^[a-z0-9-]{1,32}$/.test(raw.region)
      ? raw.region
      : null;
  const x = Number(raw.x);
  const y = Number(raw.y ?? 0);
  const z = Number(raw.z);
  const heading = Number(raw.heading ?? 0);
  if (
    !region ||
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(z) ||
    !Number.isFinite(heading) ||
    Math.abs(x) > 20000 ||
    Math.abs(z) > 20000 ||
    y < -5 ||
    y > 60
  ) {
    return null;
  }
  const gameMode =
    typeof raw.gameMode === "string" && /^[a-z0-9-]{1,32}$/.test(raw.gameMode)
      ? raw.gameMode
      : "free-roam";
  const updatedAt = Number(raw.updatedAt);
  return {
    region,
    gameMode,
    x: Math.round(x * 100) / 100,
    y: Math.round(y * 100) / 100,
    z: Math.round(z * 100) / 100,
    heading: Math.round(heading * 1000) / 1000,
    updatedAt: Number.isFinite(updatedAt) && updatedAt > 0 ? updatedAt : 0,
  };
}

export function sanitizeSkillsList(raw) {
  if (!Array.isArray(raw)) return [];
  const byId = new Map();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const skillId = typeof item.skillId === "string" ? item.skillId : item.skill_id;
    const def = getSkillDefinition(skillId);
    if (!def) continue;
    const skillLevel = clampSkillRank(item.skillLevel ?? item.skill_level ?? SKILL_MIN_RANK);
    byId.set(def.id, {
      skillId: def.id,
      skillLevel,
      slot: def.slot,
    });
  }
  return [...byId.values()];
}

export function toPublicAccount(row, characters = null, extra = null) {
  if (!row) return null;
  const selectedAvatar = cleanAvatarId(row.selected_avatar ?? row.selectedAvatar);
  const normalizedChars = Array.isArray(characters) && characters.length > 0
    ? buildAccountCharacters({
        selectedAvatar,
        legacyLevel: row.level,
        legacyExp: row.exp,
        legacyCoins: row.coins,
        existing: characters,
      })
    : null;
  const activeChar = normalizedChars?.find((c) => c.avatarId === selectedAvatar) || null;
  const level = activeChar
    ? Math.max(1, Math.floor(Number(activeChar.level) || 1))
    : Math.max(1, Math.floor(Number(row.level) || 1));
  const exp = activeChar
    ? Math.max(0, Math.floor(Number(activeChar.exp) || 0))
    : Math.max(0, Math.floor(Number(row.exp) || 0));
  const coins = activeChar
    ? Math.max(0, Math.floor(Number(activeChar.coins) || 0))
    : Math.max(0, Math.floor(Number(row.coins) || 0));
  const bossKills = Math.max(
    0,
    Math.floor(Number(extra?.bossKills ?? row.boss_kills ?? row.bossKills) || 0),
  );
  const rawTalentsByAvatar =
    extra?.talentsByAvatar !== undefined
      ? extra.talentsByAvatar
      : row.talentsByAvatar;
  const talentsByAvatar =
    rawTalentsByAvatar && typeof rawTalentsByAvatar === "object"
      ? sanitizeTalentsByAvatar(rawTalentsByAvatar)
      : null;
  const rawTalentReset =
    extra?.talentResetState !== undefined
      ? extra.talentResetState
      : typeof row.talent_reset_json === "string"
        ? safeParseJsonAnyObject(row.talent_reset_json)
        : row.talentResetState;
  const talentResetState =
    rawTalentReset !== undefined && rawTalentReset !== null
      ? sanitizeTalentResetState(rawTalentReset)
      : null;

  const rawInvByAvatar =
    extra?.inventoryByAvatar !== undefined
      ? extra.inventoryByAvatar
      : row.inventoryByAvatar;
  const inventoryByAvatar =
    rawInvByAvatar && typeof rawInvByAvatar === "object"
      ? sanitizeInventoryByAvatar(rawInvByAvatar, {
          characters: normalizedChars || [],
          fallbackAvatarId: selectedAvatar,
        })
      : null;

  const rawEnhByAvatar =
    extra?.gearEnhancementsByAvatar !== undefined
      ? extra.gearEnhancementsByAvatar
      : row.gearEnhancementsByAvatar;
  const gearEnhancementsByAvatar =
    rawEnhByAvatar !== undefined && rawEnhByAvatar !== null && typeof rawEnhByAvatar === "object"
      ? sanitizeGearEnhancementsMap(rawEnhByAvatar, {
          characters: normalizedChars || [],
          ...(inventoryByAvatar ? { inventoryByAvatar } : {}),
        })
      : null;

  return {
    id: row.id,
    name: row.name,
    level,
    exp,
    nextLevelExp: expRequiredForLevel(level),
    coins,
    bossKills,
    title: getLevelTitle(level),
    selectedAvatar,
    equipped:
      typeof row.equipped_json === "string"
        ? safeParseJsonObject(row.equipped_json, {})
        : sanitizeEquipped(row.equipped),
    visitedLandmarks:
      typeof row.visited_landmarks_json === "string"
        ? sanitizeVisitedLandmarks(safeParseJsonArray(row.visited_landmarks_json, []))
        : sanitizeVisitedLandmarks(row.visitedLandmarks),
    lastPose:
      typeof row.last_pose_json === "string"
        ? sanitizeLastPose(safeParseJsonAnyObject(row.last_pose_json))
        : sanitizeLastPose(row.lastPose),
    ...(normalizedChars ? { characters: normalizedChars } : {}),
    ...(inventoryByAvatar ? { inventory: inventoryByAvatar[selectedAvatar] || [], inventoryByAvatar } : {}),
    ...(gearEnhancementsByAvatar ? { gearEnhancementsByAvatar } : {}),
    ...(talentsByAvatar ? { talentsByAvatar } : {}),
    ...(talentResetState ? { talentResetState } : {}),
    createdAt: Number(row.created_at ?? row.createdAt ?? 0),
    updatedAt: Number(row.updated_at ?? row.updatedAt ?? 0),
  };
}

function mergeCharactersForSave({
  existingChars,
  incomingChars = null,
  selectedAvatar,
  incomingLevel = null,
  incomingExp = null,
  incomingCoins = null,
}) {
  const map = new Map(existingChars.map((c) => [c.avatarId, { ...c }]));
  let incomingCoinsSpecifiedForSelected = false;

  if (Array.isArray(incomingChars) && incomingChars.length > 0) {
    for (const raw of incomingChars) {
      if (!raw || typeof raw !== "object") continue;
      const rawId = raw.avatarId ?? raw.avatar_id;
      if (typeof rawId !== "string" || !VALID_AVATAR_IDS.has(rawId)) continue;
      const prev = map.get(rawId) || {
        avatarId: rawId,
        level: 1,
        exp: 0,
        coins: 0,
        unlocked: false,
        unlockedVia: "level",
      };
      const lvl = Number.isFinite(raw.level)
        ? Math.max(1, Math.floor(raw.level))
        : prev.level;
      const exp = Number.isFinite(raw.exp)
        ? Math.max(0, Math.floor(raw.exp))
        : prev.exp;
      const hasRawCoins =
        raw.coins !== undefined &&
        raw.coins !== null &&
        Number.isFinite(Number(raw.coins));
      if (hasRawCoins && rawId === selectedAvatar) {
        incomingCoinsSpecifiedForSelected = true;
      }
      const coins = hasRawCoins
        ? Math.max(0, Math.floor(Number(raw.coins)))
        : Math.max(0, Math.floor(Number(prev.coins) || 0));
      const unlocked = Boolean(prev.unlocked || raw.unlocked);
      const unlockedVia = prev.unlocked
        ? prev.unlockedVia
        : raw.unlocked
          ? raw.unlockedVia || "level"
          : prev.unlockedVia;
      map.set(rawId, {
        avatarId: rawId,
        level: lvl,
        exp,
        coins,
        unlocked,
        unlockedVia,
      });
    }
  }

  if (
    Number.isFinite(incomingLevel) ||
    Number.isFinite(incomingExp) ||
    (!incomingCoinsSpecifiedForSelected && Number.isFinite(incomingCoins))
  ) {
    const prev = map.get(selectedAvatar) || {
      avatarId: selectedAvatar,
      level: 1,
      exp: 0,
      coins: 0,
      unlocked: true,
      unlockedVia: "level",
    };
    const hasIncomingCharStats = Array.isArray(incomingChars) && incomingChars.length > 0;
    map.set(selectedAvatar, {
      ...prev,
      level:
        !hasIncomingCharStats && Number.isFinite(incomingLevel)
          ? Math.max(1, Math.floor(incomingLevel))
          : prev.level,
      exp:
        !hasIncomingCharStats && Number.isFinite(incomingExp)
          ? Math.max(0, Math.floor(incomingExp))
          : prev.exp,
      coins:
        !incomingCoinsSpecifiedForSelected && Number.isFinite(incomingCoins)
          ? Math.max(0, Math.floor(incomingCoins))
          : Math.max(0, Math.floor(Number(prev.coins) || 0)),
    });
  }

  return buildAccountCharacters({
    selectedAvatar,
    existing: [...map.values()],
  });
}

function compareLevelExp(aLevel, aExp, bLevel, bExp) {
  const al = Math.max(1, Math.floor(Number(aLevel) || 1));
  const bl = Math.max(1, Math.floor(Number(bLevel) || 1));
  if (al !== bl) return al > bl ? 1 : -1;
  const ae = Math.max(0, Math.floor(Number(aExp) || 0));
  const be = Math.max(0, Math.floor(Number(bExp) || 0));
  if (ae === be) return 0;
  return ae > be ? 1 : -1;
}

function mergeAccountSyncPayload({
  existingCharacters = [],
  existingSelectedAvatar = DEFAULT_AVATAR_ID,
  existingBossKills = 0,
  existingSkills = [],
  existingLoadouts = {},
  existingInventoryByAvatar = {},
  existingEquippedGearByAvatar = {},
  existingGearEnhancementsByAvatar = {},
  existingQuickSlotsByAvatar = {},
  existingTalentsByAvatar = {},
  existingTalentResetState = null,
  existingVisitedLandmarks = [],
  payload = {},
  now = Date.now(),
}) {
  const pendingOfflineSync = Boolean(payload?.pendingOfflineSync);
  const existingCharMap = new Map(
    (Array.isArray(existingCharacters) ? existingCharacters : []).map((c) => [
      cleanAvatarId(c.avatarId),
      { ...c },
    ]),
  );
  const incomingCharsRaw = Array.isArray(payload?.characters) ? payload.characters : [];
  let anyIncomingHigher = false;
  for (const raw of incomingCharsRaw) {
    if (!raw || typeof raw !== "object") continue;
    const rawId = raw.avatarId ?? raw.avatar_id;
    if (typeof rawId !== "string" || !VALID_AVATAR_IDS.has(rawId)) continue;
    const prev = existingCharMap.get(rawId) || {
      avatarId: rawId,
      level: 1,
      exp: 0,
      coins: 0,
      unlocked: false,
      unlockedVia: "level",
    };
    const incLevel = Number.isFinite(Number(raw.level))
      ? Math.max(1, Math.min(200, Math.floor(Number(raw.level))))
      : prev.level;
    const incExp = Number.isFinite(Number(raw.exp))
      ? Math.max(0, Math.floor(Number(raw.exp)))
      : prev.exp;
    const cmp = compareLevelExp(incLevel, incExp, prev.level, prev.exp);
    if (cmp > 0) anyIncomingHigher = true;
    const hasRawCoins =
      raw.coins !== undefined &&
      raw.coins !== null &&
      Number.isFinite(Number(raw.coins));
    const incCoins = hasRawCoins
      ? Math.max(0, Math.floor(Number(raw.coins)))
      : Math.max(0, Math.floor(Number(prev.coins) || 0));
    const prevCoins = Math.max(0, Math.floor(Number(prev.coins) || 0));
    const coins =
      hasRawCoins && (pendingOfflineSync || cmp > 0)
        ? incCoins
        : Math.max(prevCoins, incCoins);
    const unlocked = Boolean(prev.unlocked || raw.unlocked);
    const unlockedVia = prev.unlocked
      ? prev.unlockedVia
      : raw.unlocked
        ? raw.unlockedVia || "level"
        : prev.unlockedVia;
    existingCharMap.set(rawId, {
      avatarId: rawId,
      level: cmp > 0 ? incLevel : prev.level,
      exp: cmp > 0 ? incExp : prev.exp,
      coins,
      unlocked,
      unlockedVia,
    });
  }

  let selectedAvatar = cleanAvatarId(existingSelectedAvatar || DEFAULT_AVATAR_ID);
  if (typeof payload?.selectedAvatar === "string" && VALID_AVATAR_IDS.has(payload.selectedAvatar)) {
    const candidate = cleanAvatarId(payload.selectedAvatar);
    const maxLvl = [...existingCharMap.values()].reduce(
      (m, c) => Math.max(m, Number(c.level) || 1),
      1,
    );
    if (
      isAvatarUnlockedForAccount(candidate, {
        characters: [...existingCharMap.values()],
        level: maxLvl,
      })
    ) {
      selectedAvatar = candidate;
    }
  }

  const mergedCharacters = buildAccountCharacters({
    selectedAvatar,
    existing: [...existingCharMap.values()],
  });
  const bossKills = Math.max(
    Math.max(0, Math.floor(Number(existingBossKills) || 0)),
    Number.isFinite(Number(payload?.bossKills))
      ? Math.max(0, Math.floor(Number(payload.bossKills)))
      : 0,
  );

  // Merge skills monotonically by max skillLevel
  const skillMap = new Map();
  for (const s of sanitizeSkillsList(existingSkills)) {
    skillMap.set(s.skillId, { ...s });
  }
  for (const s of sanitizeSkillsList(payload?.skills)) {
    const prev = skillMap.get(s.skillId);
    if (!prev || s.skillLevel > prev.skillLevel) {
      skillMap.set(s.skillId, { ...s });
    }
  }
  const mergedSkills = [...skillMap.values()];

  // Merge loadouts
  const baseLoadouts = sanitizeAccountLoadouts(existingLoadouts, {
    characters: mergedCharacters,
  });
  const mergedLoadouts = { ...baseLoadouts };
  if (payload?.loadouts && typeof payload.loadouts === "object") {
    const maxLvl = mergedCharacters.reduce((m, c) => Math.max(m, Number(c.level) || 1), 1);
    for (const c of mergedCharacters) {
      const incLoadout = payload.loadouts[c.avatarId];
      if (!incLoadout || typeof incLoadout !== "object") continue;
      if (!pendingOfflineSync && !anyIncomingHigher) continue;
      const check = validateSkillLoadoutUpdate({
        loadout: incLoadout,
        avatarId: c.avatarId,
        characterLevel: c.level || 1,
        avatarUnlocked: isAvatarUnlockedForAccount(c.avatarId, {
          characters: mergedCharacters,
          level: maxLvl,
        }),
      });
      if (check.ok) {
        mergedLoadouts[c.avatarId] = check.loadout;
      }
    }
  }

  // Merge visited landmarks
  const visitedLandmarks = sanitizeVisitedLandmarks([
    ...(Array.isArray(existingVisitedLandmarks) ? existingVisitedLandmarks : []),
    ...(Array.isArray(payload?.visitedLandmarks) ? payload.visitedLandmarks : []),
  ]);

  // Merge inventory
  let mergedInventoryByAvatar = sanitizeInventoryByAvatar(existingInventoryByAvatar || {}, {
    characters: mergedCharacters,
    fallbackAvatarId: selectedAvatar,
    updatedAt: now,
  });
  if (
    (pendingOfflineSync || anyIncomingHigher) &&
    payload?.inventoryByAvatar &&
    typeof payload.inventoryByAvatar === "object"
  ) {
    const incomingInv = sanitizeInventoryByAvatar(payload.inventoryByAvatar, {
      characters: mergedCharacters,
      fallbackAvatarId: selectedAvatar,
      updatedAt: now,
    });
    for (const c of mergedCharacters) {
      const avId = cleanAvatarId(c.avatarId);
      if (Object.prototype.hasOwnProperty.call(payload.inventoryByAvatar, avId)) {
        mergedInventoryByAvatar[avId] = incomingInv[avId] || [];
      }
    }
  }

  // Merge equipped gear per avatar
  const mergedGearByAvatar = {};
  for (const c of mergedCharacters) {
    const avId = cleanAvatarId(c.avatarId);
    const invMap = inventoryListToMap(mergedInventoryByAvatar[avId] || []);
    const classId = getClassArchetypeForAvatar(avId).id;
    const rawGear =
      (pendingOfflineSync || anyIncomingHigher) &&
      payload?.equippedGearByAvatar &&
      typeof payload.equippedGearByAvatar === "object" &&
      payload.equippedGearByAvatar[avId]
        ? payload.equippedGearByAvatar[avId]
        : existingEquippedGearByAvatar?.[avId];
    mergedGearByAvatar[avId] = sanitizeCharacterGear(rawGear, {
      inventoryMap: invMap,
      characterLevel: c.level || 1,
      classId,
      avatarId: avId,
    });
  }

  // Merge gear enhancements (max enhance level per owned gear item)
  const rawEnhMerged = sanitizeGearEnhancementsMap(existingGearEnhancementsByAvatar || {}, {
    characters: mergedCharacters,
    inventoryByAvatar: mergedInventoryByAvatar,
  });
  if (payload?.gearEnhancementsByAvatar && typeof payload.gearEnhancementsByAvatar === "object") {
    const incEnh = sanitizeGearEnhancementsMap(payload.gearEnhancementsByAvatar, {
      characters: mergedCharacters,
      inventoryByAvatar: mergedInventoryByAvatar,
    });
    for (const c of mergedCharacters) {
      const avId = cleanAvatarId(c.avatarId);
      const mergedAv = { ...(rawEnhMerged[avId] || {}) };
      for (const [itemId, lv] of Object.entries(incEnh[avId] || {})) {
        mergedAv[itemId] = Math.max(mergedAv[itemId] || 0, lv);
      }
      rawEnhMerged[avId] = mergedAv;
    }
  }
  const mergedGearEnhancementsByAvatar = sanitizeGearEnhancementsMap(rawEnhMerged, {
    characters: mergedCharacters,
    inventoryByAvatar: mergedInventoryByAvatar,
  });

  // Merge quick slots
  const mergedQuickSlotsByAvatar = sanitizeAccountQuickSlotsMap(
    (pendingOfflineSync || anyIncomingHigher) &&
      payload?.quickSlotsByAvatar &&
      typeof payload.quickSlotsByAvatar === "object"
      ? { ...(existingQuickSlotsByAvatar || {}), ...payload.quickSlotsByAvatar }
      : existingQuickSlotsByAvatar || {},
    mergedCharacters,
  );

  // Merge talent reset state & talents
  const prevReset = sanitizeTalentResetState(existingTalentResetState || null, now);
  const incReset = payload?.talentResetState
    ? sanitizeTalentResetState(payload.talentResetState, now)
    : prevReset;
  const mergedTalentResetState =
    incReset.dayKey > prevReset.dayKey
      ? incReset
      : incReset.dayKey === prevReset.dayKey
        ? { dayKey: prevReset.dayKey, count: Math.max(prevReset.count, incReset.count) }
        : prevReset;

  const prevTalents = sanitizeTalentsByAvatar(existingTalentsByAvatar || {});
  const incTalents = sanitizeTalentsByAvatar(payload?.talentsByAvatar || {});
  const mergedTalentsRaw = { ...prevTalents };
  for (const c of mergedCharacters) {
    const avId = cleanAvatarId(c.avatarId);
    const hasIncomingForAvatar = Boolean(
      payload?.talentsByAvatar &&
        typeof payload.talentsByAvatar === "object" &&
        Object.prototype.hasOwnProperty.call(payload.talentsByAvatar, avId),
    );
    if (!hasIncomingForAvatar) continue;
    const incAlloc = incTalents[avId] || {};
    const prevAlloc = prevTalents[avId] || {};
    const incSummary = computeTalentPointSummary({
      level: c.level || 1,
      bossKills,
      allocations: incAlloc,
      resetState: mergedTalentResetState,
      now,
    });
    if (incSummary.availablePoints < 0) continue;
    if (pendingOfflineSync) {
      mergedTalentsRaw[avId] = incAlloc;
    } else {
      const combined = { ...prevAlloc };
      for (const [tid, r] of Object.entries(incAlloc)) {
        combined[tid] = Math.max(combined[tid] || 0, r);
      }
      const combSummary = computeTalentPointSummary({
        level: c.level || 1,
        bossKills,
        allocations: combined,
        resetState: mergedTalentResetState,
        now,
      });
      if (combSummary.availablePoints >= 0) {
        mergedTalentsRaw[avId] = combined;
      }
    }
  }
  const mergedTalentsByAvatar = sanitizeTalentsByAvatar(mergedTalentsRaw);

  return {
    selectedAvatar,
    characters: mergedCharacters,
    bossKills,
    skills: mergedSkills,
    loadouts: mergedLoadouts,
    visitedLandmarks,
    inventoryByAvatar: mergedInventoryByAvatar,
    equippedGearByAvatar: mergedGearByAvatar,
    gearEnhancementsByAvatar: mergedGearEnhancementsByAvatar,
    quickSlotsByAvatar: mergedQuickSlotsByAvatar,
    talentsByAvatar: mergedTalentsByAvatar,
    talentResetState: mergedTalentResetState,
  };
}

function safeParseJsonObject(text, fallback = {}) {
  try {
    const v = JSON.parse(text);
    return v && typeof v === "object" && !Array.isArray(v)
      ? sanitizeEquipped(v)
      : fallback;
  } catch {
    return fallback;
  }
}

function safeParseJsonAnyObject(text) {
  if (!text || text === "null") return null;
  try {
    const v = JSON.parse(text);
    return v && typeof v === "object" && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

function safeParseJsonArray(text, fallback = []) {
  try {
    const v = JSON.parse(text);
    return Array.isArray(v) ? v : fallback;
  } catch {
    return fallback;
  }
}

function makeAccountId() {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  return `acc-${generateSessionToken().slice(0, 16)}`;
}

async function computeRestoreLookup(normalizedCode, pepper = "") {
  return sha256Hex(`restore:${pepper}:${normalizedCode}`);
}

async function computeSessionTokenHash(token) {
  return sha256Hex(`session:${token}`);
}

export class MemoryAccountStore {
  constructor({ pepper = "", now = () => Date.now() } = {}) {
    this.pepper = String(pepper || "");
    this.now = now;
    this.accountsById = new Map();
    this.accountIdByRestoreLookup = new Map();
    this.accountIdBySessionHash = new Map();
    this.inventoryByAccountId = new Map();
    this.skillsByAccountId = new Map();
    this.charactersByAccountId = new Map();
    this.loadoutsByAccountId = new Map();
    this.gearByAccountId = new Map();
    this.gearEnhancementsByAccountId = new Map();
    this.quickSlotsByAccountId = new Map();
    this.talentsByAccountId = new Map();
    this.talentResetByAccountId = new Map();
    this._accountLocks = new Map();
  }

  async _withAccountLock(accountId, fn) {
    const prev = this._accountLocks.get(accountId) || Promise.resolve();
    const run = prev.then(fn, fn);
    this._accountLocks.set(accountId, run.catch(() => {}));
    return run;
  }

  _ensureLoadouts(accountId, characters) {
    const raw = this.loadoutsByAccountId.get(accountId) || {};
    const unlockedAvatars = characters.filter((c) => c.unlocked).map((c) => c.avatarId);
    const sanitized = sanitizeAccountLoadouts(raw, { characters, unlockedAvatars });
    this.loadoutsByAccountId.set(accountId, sanitized);
    return structuredClone(sanitized);
  }

  _ensureInventoryByAvatar(
    accountId,
    characters,
    fallbackAvatarId = DEFAULT_AVATAR_ID,
  ) {
    const raw = this.inventoryByAccountId.get(accountId);
    const cleanFallback = cleanAvatarId(fallbackAvatarId || DEFAULT_AVATAR_ID);
    const sanitized = Array.isArray(raw)
      ? sanitizeInventoryByAvatar({}, {
          characters,
          fallbackInventory: raw,
          fallbackAvatarId: cleanFallback,
        })
      : sanitizeInventoryByAvatar(raw || {}, {
          characters,
          fallbackAvatarId: cleanFallback,
        });
    this.inventoryByAccountId.set(accountId, sanitized);
    return structuredClone(sanitized);
  }

  _ensureGearByAvatar(accountId, characters, inventoryByAvatar = null) {
    const activeFallback = characters?.[0]?.avatarId || DEFAULT_AVATAR_ID;
    const invByAvatar =
      inventoryByAvatar && typeof inventoryByAvatar === "object" && !Array.isArray(inventoryByAvatar)
        ? inventoryByAvatar
        : this._ensureInventoryByAvatar(accountId, characters, activeFallback);
    const rawMap = this.gearByAccountId.get(accountId) || {};
    const out = {};
    for (const c of characters) {
      const avId = cleanAvatarId(c.avatarId);
      const classId = getClassArchetypeForAvatar(avId).id;
      const inventoryMap = inventoryListToMap(invByAvatar[avId] || []);
      out[avId] = sanitizeCharacterGear(rawMap[avId], {
        inventoryMap,
        characterLevel: c.level || 1,
        classId,
        avatarId: avId,
      });
    }
    this.gearByAccountId.set(accountId, out);
    return structuredClone(out);
  }

  _ensureGearEnhancementsByAvatar(accountId, characters, inventoryByAvatar = null) {
    const activeFallback = characters?.[0]?.avatarId || DEFAULT_AVATAR_ID;
    const invByAvatar =
      inventoryByAvatar && typeof inventoryByAvatar === "object" && !Array.isArray(inventoryByAvatar)
        ? inventoryByAvatar
        : this._ensureInventoryByAvatar(accountId, characters, activeFallback);
    const rawMap = this.gearEnhancementsByAccountId.get(accountId) || {};
    const sanitized = sanitizeGearEnhancementsMap(rawMap, {
      characters,
      inventoryByAvatar: invByAvatar,
    });
    this.gearEnhancementsByAccountId.set(accountId, sanitized);
    return structuredClone(sanitized);
  }

  _ensureQuickSlotsByAvatar(accountId, characters) {
    const rawMap = this.quickSlotsByAccountId.get(accountId) || {};
    const sanitized = sanitizeAccountQuickSlotsMap(rawMap, characters);
    this.quickSlotsByAccountId.set(accountId, sanitized);
    return structuredClone(sanitized);
  }

  _ensureTalentsByAvatar(accountId) {
    const raw = this.talentsByAccountId.get(accountId) || {};
    const sanitized = sanitizeTalentsByAvatar(raw);
    this.talentsByAccountId.set(accountId, sanitized);
    return structuredClone(sanitized);
  }

  _ensureTalentResetState(accountId, now = this.now()) {
    const raw = this.talentResetByAccountId.get(accountId) || null;
    const sanitized = sanitizeTalentResetState(raw, now);
    this.talentResetByAccountId.set(accountId, sanitized);
    return structuredClone(sanitized);
  }

  async ensureSchema() {}

  _ensureCharacters(record) {
    const existing = this.charactersByAccountId.get(record.id) || null;
    const chars = buildAccountCharacters({
      selectedAvatar: record.selectedAvatar,
      legacyLevel: record.level,
      legacyExp: record.exp,
      legacyCoins: record.coins,
      existing,
      isMigration: !existing,
    });
    this.charactersByAccountId.set(record.id, chars);
    const active = chars.find((c) => c.avatarId === cleanAvatarId(record.selectedAvatar));
    if (active) {
      record.level = active.level;
      record.exp = active.exp;
      record.coins = active.coins;
    }
    return structuredClone(chars);
  }

  async createGuestAccount({ name, selectedAvatar, now = this.now() } = {}) {
    const cleanName = cleanPlayerName(name);
    if (!cleanName) {
      return { error: "NAME", message: "Hãy nhập tên từ 1 đến 18 ký tự." };
    }
    const avatarId = selectedAvatar ? cleanAvatarId(selectedAvatar) : DEFAULT_AVATAR_ID;

    let restoreCode = "";
    let restoreLookup = "";
    for (let attempt = 0; attempt < 5; attempt++) {
      const candidate = generateRestoreCode();
      const lookup = await computeRestoreLookup(candidate, this.pepper);
      if (!this.accountIdByRestoreLookup.has(lookup)) {
        restoreCode = candidate;
        restoreLookup = lookup;
        break;
      }
    }
    if (!restoreCode) {
      throw new Error("Could not allocate unique restore code");
    }

    const sessionToken = generateSessionToken();
    const sessionTokenHash = await computeSessionTokenHash(sessionToken);
    const id = makeAccountId();

    const record = {
      id,
      restoreLookup,
      sessionTokenHash,
      name: cleanName,
      exp: 0,
      level: 1,
      coins: 0,
      bossKills: 0,
      selectedAvatar: avatarId,
      equipped: {},
      visitedLandmarks: [],
      lastPose: null,
      createdAt: now,
      updatedAt: now,
    };

    const characters = buildAccountCharacters({
      selectedAvatar: avatarId,
      legacyLevel: 1,
      legacyExp: 0,
      legacyCoins: 0,
      existing: null,
      isMigration: false,
    });

    const initialInvByAvatar = sanitizeInventoryByAvatar({}, {
      characters,
      fallbackAvatarId: avatarId,
      updatedAt: now,
    });
    this.accountsById.set(id, record);
    this.accountIdByRestoreLookup.set(restoreLookup, id);
    this.accountIdBySessionHash.set(sessionTokenHash, id);
    this.inventoryByAccountId.set(id, initialInvByAvatar);
    this.skillsByAccountId.set(id, []);
    this.charactersByAccountId.set(id, characters);
    this.talentsByAccountId.set(id, {});
    this.gearEnhancementsByAccountId.set(id, {});
    const talentResetState = sanitizeTalentResetState(null, now);
    this.talentResetByAccountId.set(id, talentResetState);
    const loadouts = this._ensureLoadouts(id, characters);
    const equippedGearByAvatar = this._ensureGearByAvatar(id, characters, initialInvByAvatar);
    const gearEnhancementsByAvatar = this._ensureGearEnhancementsByAvatar(id, characters, initialInvByAvatar);
    const quickSlotsByAvatar = this._ensureQuickSlotsByAvatar(id, characters);

    return {
      account: toPublicAccount(record, characters, {
        talentsByAvatar: {},
        talentResetState,
        gearEnhancementsByAvatar,
      }),
      sessionToken,
      restoreCode: formatRestoreCode(restoreCode),
      inventory: [],
      inventoryByAvatar: structuredClone(initialInvByAvatar),
      skills: [],
      characters: structuredClone(characters),
      loadouts,
      equippedGearByAvatar,
      gearEnhancementsByAvatar,
      quickSlotsByAvatar,
      bossKills: 0,
      talentsByAvatar: {},
      talentResetState,
    };
  }

  async peekRestoreByCode({ restoreCode } = {}) {
    const normalized = normalizeRestoreCode(restoreCode);
    if (!normalized) {
      return {
        error: "INVALID_CODE",
        message: "Mã khôi phục phải gồm đúng 10 ký tự hợp lệ.",
      };
    }
    const lookup = await computeRestoreLookup(normalized, this.pepper);
    const id = this.accountIdByRestoreLookup.get(lookup);
    const record = id ? this.accountsById.get(id) : null;
    if (!record) {
      return {
        error: "NOT_FOUND",
        message: "Không tìm thấy tài khoản với mã khôi phục này.",
      };
    }
    const characters = this._ensureCharacters(record);
    return {
      account: toPublicAccount(record, characters),
      characters,
    };
  }

  async restoreByCode({ restoreCode, now = this.now() } = {}) {
    const normalized = normalizeRestoreCode(restoreCode);
    if (!normalized) {
      return {
        error: "INVALID_CODE",
        message: "Mã khôi phục phải gồm đúng 10 ký tự hợp lệ.",
      };
    }
    const lookup = await computeRestoreLookup(normalized, this.pepper);
    const id = this.accountIdByRestoreLookup.get(lookup);
    const record = id ? this.accountsById.get(id) : null;
    if (!record) {
      return {
        error: "NOT_FOUND",
        message: "Không tìm thấy tài khoản với mã khôi phục này.",
      };
    }

    const oldSessionHash = record.sessionTokenHash;
    if (oldSessionHash) {
      this.accountIdBySessionHash.delete(oldSessionHash);
    }
    const nextToken = generateSessionToken();
    const nextSessionHash = await computeSessionTokenHash(nextToken);
    if (record.sessionTokenHash) {
      this.accountIdBySessionHash.delete(record.sessionTokenHash);
    }
    record.sessionTokenHash = nextSessionHash;
    record.updatedAt = now;
    this.accountIdBySessionHash.set(nextSessionHash, record.id);

    const characters = this._ensureCharacters(record);
    const loadouts = this._ensureLoadouts(record.id, characters);
    const activeId = cleanAvatarId(record.selectedAvatar);
    const inventoryByAvatar = this._ensureInventoryByAvatar(record.id, characters, activeId);
    const inventory = structuredClone(inventoryByAvatar[activeId] || []);
    const equippedGearByAvatar = this._ensureGearByAvatar(record.id, characters, inventoryByAvatar);
    const gearEnhancementsByAvatar = this._ensureGearEnhancementsByAvatar(record.id, characters, inventoryByAvatar);
    const quickSlotsByAvatar = this._ensureQuickSlotsByAvatar(record.id, characters);
    const talentsByAvatar = this._ensureTalentsByAvatar(record.id);
    const talentResetState = this._ensureTalentResetState(record.id, now);
    const bossKills = Math.max(0, Math.floor(Number(record.bossKills) || 0));
    return {
      account: toPublicAccount(record, characters, {
        talentsByAvatar,
        talentResetState,
        bossKills,
        gearEnhancementsByAvatar,
      }),
      sessionToken: nextToken,
      inventory,
      inventoryByAvatar,
      skills: structuredClone(this.skillsByAccountId.get(record.id) || []),
      characters,
      loadouts,
      equippedGearByAvatar,
      gearEnhancementsByAvatar,
      quickSlotsByAvatar,
      bossKills,
      talentsByAvatar,
      talentResetState,
    };
  }

  async getBySessionToken({ sessionToken } = {}) {
    if (!isValidSessionToken(sessionToken)) return null;
    const tokenHash = await computeSessionTokenHash(sessionToken);
    const id = this.accountIdBySessionHash.get(tokenHash);
    const record = id ? this.accountsById.get(id) : null;
    if (!record) return null;
    const characters = this._ensureCharacters(record);
    const loadouts = this._ensureLoadouts(record.id, characters);
    const activeId = cleanAvatarId(record.selectedAvatar);
    const inventoryByAvatar = this._ensureInventoryByAvatar(record.id, characters, activeId);
    const inventory = structuredClone(inventoryByAvatar[activeId] || []);
    const equippedGearByAvatar = this._ensureGearByAvatar(record.id, characters, inventoryByAvatar);
    const gearEnhancementsByAvatar = this._ensureGearEnhancementsByAvatar(record.id, characters, inventoryByAvatar);
    const quickSlotsByAvatar = this._ensureQuickSlotsByAvatar(record.id, characters);
    const talentsByAvatar = this._ensureTalentsByAvatar(record.id);
    const talentResetState = this._ensureTalentResetState(record.id);
    const bossKills = Math.max(0, Math.floor(Number(record.bossKills) || 0));
    return {
      account: toPublicAccount(record, characters, {
        talentsByAvatar,
        talentResetState,
        bossKills,
        gearEnhancementsByAvatar,
      }),
      inventory,
      inventoryByAvatar,
      skills: structuredClone(this.skillsByAccountId.get(record.id) || []),
      characters,
      loadouts,
      equippedGearByAvatar,
      gearEnhancementsByAvatar,
      quickSlotsByAvatar,
      bossKills,
      talentsByAvatar,
      talentResetState,
    };
  }

  async rotateRestoreCode({ sessionToken, now = this.now() } = {}) {
    if (!isValidSessionToken(sessionToken)) return null;
    const tokenHash = await computeSessionTokenHash(sessionToken);
    const id = this.accountIdBySessionHash.get(tokenHash);
    const record = id ? this.accountsById.get(id) : null;
    if (!record) return null;

    let nextCode = "";
    let nextLookup = "";
    for (let attempt = 0; attempt < 5; attempt++) {
      const candidate = generateRestoreCode();
      const lookup = await computeRestoreLookup(candidate, this.pepper);
      if (!this.accountIdByRestoreLookup.has(lookup)) {
        nextCode = candidate;
        nextLookup = lookup;
        break;
      }
    }
    if (!nextCode) throw new Error("Could not rotate restore code");

    this.accountIdByRestoreLookup.delete(record.restoreLookup);
    record.restoreLookup = nextLookup;
    record.updatedAt = now;
    this.accountIdByRestoreLookup.set(nextLookup, record.id);

    const characters = this._ensureCharacters(record);
    return {
      restoreCode: formatRestoreCode(nextCode),
      account: toPublicAccount(record, characters),
    };
  }

  async updateCharacter({ sessionToken, selectedAvatar, name, now = this.now() } = {}) {
    if (!isValidSessionToken(sessionToken)) return null;
    const tokenHash = await computeSessionTokenHash(sessionToken);
    const id = this.accountIdBySessionHash.get(tokenHash);
    const initialRecord = id ? this.accountsById.get(id) : null;
    if (!initialRecord) return null;
    return this._withAccountLock(initialRecord.id, async () => {
      const record = this.accountsById.get(initialRecord.id);
      if (!record) return null;
      if (typeof selectedAvatar === "string") {
        record.selectedAvatar = cleanAvatarId(selectedAvatar);
      }
      if (typeof name === "string") {
        const cleanName = cleanPlayerName(name);
        if (cleanName) record.name = cleanName;
      }
      record.updatedAt = now;
      const characters = this._ensureCharacters(record);
      const activeChar = characters.find((c) => c.avatarId === record.selectedAvatar);
      if (activeChar) {
        record.level = activeChar.level;
        record.exp = activeChar.exp;
        record.coins = activeChar.coins;
      }
      const loadouts = this._ensureLoadouts(record.id, characters);
      const activeId = cleanAvatarId(record.selectedAvatar);
      const inventoryByAvatar = this._ensureInventoryByAvatar(record.id, characters, activeId);
      const equippedGearByAvatar = this._ensureGearByAvatar(record.id, characters, inventoryByAvatar);
      const gearEnhancementsByAvatar = this._ensureGearEnhancementsByAvatar(record.id, characters, inventoryByAvatar);
      const quickSlotsByAvatar = this._ensureQuickSlotsByAvatar(record.id, characters);
      return {
        account: toPublicAccount(record, characters, { gearEnhancementsByAvatar }),
        characters,
        loadouts,
        inventory: structuredClone(inventoryByAvatar[activeId] || []),
        inventoryByAvatar,
        equippedGearByAvatar,
        gearEnhancementsByAvatar,
        quickSlotsByAvatar,
      };
    });
  }

  async unlockAvatar({
    sessionToken,
    avatarId,
    coinsOverride = null,
    maxLevelOverride = null,
    now = this.now(),
  } = {}) {
    if (!isValidSessionToken(sessionToken)) {
      return {
        error: "UNAUTHORIZED",
        status: 401,
        message: "Phiên đăng nhập không hợp lệ.",
      };
    }
    const tokenHash = await computeSessionTokenHash(sessionToken);
    const id = this.accountIdBySessionHash.get(tokenHash);
    const record = id ? this.accountsById.get(id) : null;
    if (!record) {
      return {
        error: "UNAUTHORIZED",
        status: 401,
        message: "Phiên đăng nhập không hợp lệ.",
      };
    }
    if (typeof avatarId !== "string" || !VALID_AVATAR_IDS.has(avatarId)) {
      return {
        error: "INVALID_AVATAR",
        status: 400,
        message: "Mã nhân vật không hợp lệ.",
      };
    }
    return this._withAccountLock(record.id, async () => {
      let characters = this._ensureCharacters(record);
      const activeId = cleanAvatarId(record.selectedAvatar);
      if (Number.isFinite(coinsOverride)) {
        const safeOv = Math.max(0, Math.floor(coinsOverride));
        characters = characters.map((c) =>
          c.avatarId === activeId ? { ...c, coins: safeOv } : c,
        );
        this.charactersByAccountId.set(record.id, characters);
        record.coins = safeOv;
      }
      const maxLvl = Number.isFinite(maxLevelOverride)
        ? Math.max(1, Math.floor(maxLevelOverride))
        : record.level || 1;
      if (
        isAvatarUnlockedForAccount(avatarId, {
          characters,
          level: maxLvl,
        })
      ) {
        return {
          error: "ALREADY_UNLOCKED",
          status: 400,
          message: "Nhân vật này đã được mở khóa rồi.",
        };
      }
      const cost = getAvatarUnlockCost(avatarId);
      const activeChar = characters.find((c) => c.avatarId === activeId);
      const currentCoins = Math.max(
        0,
        Math.floor(Number(activeChar ? activeChar.coins : record.coins) || 0),
      );
      if (currentCoins < cost) {
        return {
          error: "INSUFFICIENT_COINS",
          status: 400,
          message: `Cần ${cost} Xu để mở khóa sớm (bạn hiện có ${currentCoins} Xu).`,
        };
      }
      const remainingCoins = currentCoins - cost;
      record.coins = remainingCoins;
      record.updatedAt = now;
      characters = characters.map((c) => {
        const nextCoins = c.avatarId === activeId ? remainingCoins : c.coins;
        if (c.avatarId === avatarId) {
          return {
            ...c,
            coins: nextCoins,
            unlocked: true,
            unlockedVia: cost > 0 ? "coins" : "level",
          };
        }
        return c.avatarId === activeId ? { ...c, coins: nextCoins } : c;
      });
      this.charactersByAccountId.set(record.id, characters);
      const loadouts = this._ensureLoadouts(record.id, characters);
      const unlockedChar = characters.find((c) => c.avatarId === avatarId);
      return {
        account: toPublicAccount(record, characters),
        character: unlockedChar ? { ...unlockedChar } : null,
        characters: structuredClone(characters),
        loadouts,
        cost,
      };
    });
  }

  async upgradeSkill({
    sessionToken,
    skillId,
    coinsOverride = null,
    levelOverride = null,
    characterLevelsOverride = null,
    maxLevelOverride = null,
    now = this.now(),
  } = {}) {
    if (!isValidSessionToken(sessionToken)) {
      return {
        error: "UNAUTHORIZED",
        status: 401,
        message: "Phiên đăng nhập không hợp lệ.",
      };
    }
    const tokenHash = await computeSessionTokenHash(sessionToken);
    const id = this.accountIdBySessionHash.get(tokenHash);
    const record = id ? this.accountsById.get(id) : null;
    if (!record) {
      return {
        error: "UNAUTHORIZED",
        status: 401,
        message: "Phiên đăng nhập không hợp lệ.",
      };
    }
    const def = getSkillDefinition(skillId);
    if (!def) {
      return {
        error: "INVALID_SKILL",
        status: 400,
        message: "Mã kỹ năng không hợp lệ.",
      };
    }
    return this._withAccountLock(record.id, async () => {
      let characters = this._ensureCharacters(record);
      const activeId = cleanAvatarId(record.selectedAvatar);
      if (Number.isFinite(coinsOverride)) {
        const safeOv = Math.max(0, Math.floor(coinsOverride));
        characters = characters.map((c) =>
          c.avatarId === activeId ? { ...c, coins: safeOv } : c,
        );
        this.charactersByAccountId.set(record.id, characters);
        record.coins = safeOv;
      }
      if (characterLevelsOverride && typeof characterLevelsOverride === "object") {
        characters = characters.map((c) => {
          const ov = Number(characterLevelsOverride[c.avatarId]);
          return Number.isFinite(ov) && ov > c.level
            ? { ...c, level: Math.floor(ov) }
            : c;
        });
        characters = buildAccountCharacters({
          selectedAvatar: activeId,
          existing: characters,
        });
        this.charactersByAccountId.set(record.id, characters);
      } else if (Number.isFinite(levelOverride)) {
        const safeLvl = Math.max(1, Math.floor(levelOverride));
        characters = characters.map((c) =>
          c.avatarId === activeId && safeLvl > c.level ? { ...c, level: safeLvl } : c,
        );
        characters = buildAccountCharacters({
          selectedAvatar: activeId,
          existing: characters,
        });
        this.charactersByAccountId.set(record.id, characters);
      }
      const activeChar = characters.find((c) => c.avatarId === activeId);
      if (activeChar) {
        record.level = activeChar.level;
        record.exp = activeChar.exp;
        record.coins = activeChar.coins;
      }

      const maxCharLvl = characters.reduce((m, c) => Math.max(m, Number(c.level) || 1), 1);
      const unlockCheckLevel = Math.max(
        maxCharLvl,
        Number.isFinite(maxLevelOverride) ? Math.floor(maxLevelOverride) : 1,
        record.level || 1,
      );
      const avatarUnlocked = isAvatarUnlockedForAccount(def.avatarId, {
        characters,
        level: unlockCheckLevel,
      });
      const targetChar = characters.find((c) => c.avatarId === def.avatarId);
      const charLevel = targetChar
        ? Math.max(1, Math.floor(Number(targetChar.level) || 1))
        : 1;

      const list = sanitizeSkillsList(this.skillsByAccountId.get(record.id) || []);
      const existing = list.find((s) => s.skillId === def.id);
      const currentRank = existing ? existing.skillLevel : SKILL_MIN_RANK;
      const currentCoins = Math.max(
        0,
        Math.floor(Number(targetChar ? targetChar.coins : record.coins) || 0),
      );

      const check = canUpgradeSkill({
        def,
        currentRank,
        characterLevel: charLevel,
        avatarUnlocked,
        coins: currentCoins,
      });
      if (!check.ok) {
        return {
          error: check.error,
          status: 400,
          message: check.message,
          requiredLevel: check.requiredLevel,
          unlockLevel: check.unlockLevel,
          nextRank: check.nextRank,
        };
      }

      const nextTargetCoins = currentCoins - check.cost;
      characters = characters.map((c) =>
        c.avatarId === def.avatarId ? { ...c, coins: nextTargetCoins } : c,
      );
      this.charactersByAccountId.set(record.id, characters);
      if (def.avatarId === activeId) {
        record.coins = nextTargetCoins;
      }
      record.updatedAt = now;
      const updatedSkill = {
        skillId: def.id,
        skillLevel: check.nextRank,
        slot: def.slot,
      };
      const nextList = existing
        ? list.map((s) => (s.skillId === def.id ? updatedSkill : s))
        : [...list, updatedSkill];
      this.skillsByAccountId.set(record.id, nextList);
      const loadouts = this._ensureLoadouts(record.id, characters);
      return {
        account: toPublicAccount(record, characters),
        skill: { ...updatedSkill },
        skills: structuredClone(nextList),
        characters: structuredClone(characters),
        loadouts,
        cost: check.cost,
      };
    });
  }

  async updateSkillLoadout({
    sessionToken,
    avatarId,
    loadout,
    characterLevelsOverride = null,
    maxLevelOverride = null,
    now = this.now(),
  } = {}) {
    if (!isValidSessionToken(sessionToken)) {
      return {
        error: "UNAUTHORIZED",
        status: 401,
        message: "Phiên đăng nhập không hợp lệ.",
      };
    }
    const tokenHash = await computeSessionTokenHash(sessionToken);
    const id = this.accountIdBySessionHash.get(tokenHash);
    const record = id ? this.accountsById.get(id) : null;
    if (!record) {
      return {
        error: "UNAUTHORIZED",
        status: 401,
        message: "Phiên đăng nhập không hợp lệ.",
      };
    }
    if (typeof avatarId !== "string" || !VALID_AVATAR_IDS.has(avatarId)) {
      return {
        error: "INVALID_AVATAR",
        status: 400,
        message: "Mã nhân vật không hợp lệ.",
      };
    }
    return this._withAccountLock(record.id, async () => {
      let characters = this._ensureCharacters(record);
      const activeId = cleanAvatarId(record.selectedAvatar);
      if (characterLevelsOverride && typeof characterLevelsOverride === "object") {
        characters = characters.map((c) => {
          const ov = Number(characterLevelsOverride[c.avatarId]);
          return Number.isFinite(ov) && ov > c.level
            ? { ...c, level: Math.floor(ov) }
            : c;
        });
        characters = buildAccountCharacters({
          selectedAvatar: activeId,
          existing: characters,
        });
        this.charactersByAccountId.set(record.id, characters);
      }
      const targetChar = characters.find((c) => c.avatarId === avatarId);
      const charLevel = targetChar
        ? Math.max(1, Math.floor(Number(targetChar.level) || 1))
        : 1;
      const unlockCheckLevel = Math.max(
        characters.reduce((m, c) => Math.max(m, Number(c.level) || 1), 1),
        Number.isFinite(maxLevelOverride) ? Math.floor(maxLevelOverride) : 1,
        record.level || 1,
      );
      const avatarUnlocked = isAvatarUnlockedForAccount(avatarId, {
        characters,
        level: unlockCheckLevel,
      });
      const validation = validateSkillLoadoutUpdate({
        loadout,
        avatarId,
        characterLevel: charLevel,
        avatarUnlocked,
      });
      if (!validation.ok) {
        return {
          error: validation.error,
          status: 400,
          message: validation.message,
          requiredLevel: validation.requiredLevel,
        };
      }
      const existingLoadouts = this._ensureLoadouts(record.id, characters);
      existingLoadouts[avatarId] = validation.loadout;
      this.loadoutsByAccountId.set(record.id, existingLoadouts);
      record.updatedAt = now;
      return {
        account: toPublicAccount(record, characters),
        avatarId,
        loadout: structuredClone(validation.loadout),
        loadouts: structuredClone(existingLoadouts),
        characters: structuredClone(characters),
      };
    });
  }

  async buyItem({
    sessionToken,
    npcId,
    itemId,
    qty = 1,
    avatarId = null,
    coinsOverride = null,
    now = this.now(),
  } = {}) {
    if (!isValidSessionToken(sessionToken)) {
      return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
    }
    const tokenHash = await computeSessionTokenHash(sessionToken);
    const id = this.accountIdBySessionHash.get(tokenHash);
    const initialRecord = id ? this.accountsById.get(id) : null;
    if (!initialRecord) {
      return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
    }
    const npc = getNpcMerchant(npcId);
    if (!npc) {
      return { error: "INVALID_NPC", status: 400, message: "Cửa hàng NPC không tồn tại." };
    }
    const def = getItemDefinition(itemId);
    if (!def) {
      return { error: "INVALID_ITEM", status: 400, message: "Mã vật phẩm không hợp lệ." };
    }
    if (!canNpcSellItem(npc, def.id) || def.buyPrice <= 0) {
      return { error: "NOT_SOLD_BY_NPC", status: 400, message: "Cửa hàng này không bán vật phẩm đã chọn." };
    }
    const cleanQty = Math.floor(Number(qty));
    if (!Number.isFinite(cleanQty) || cleanQty < 1 || cleanQty > 50) {
      return { error: "INVALID_QTY", status: 400, message: "Số lượng mua phải từ 1 đến 50." };
    }
    if (avatarId !== null && avatarId !== undefined && (typeof avatarId !== "string" || !VALID_AVATAR_IDS.has(avatarId))) {
      return { error: "INVALID_AVATAR", status: 400, message: "Mã nhân vật không hợp lệ." };
    }
    return this._withAccountLock(initialRecord.id, async () => {
      const record = this.accountsById.get(initialRecord.id);
      if (!record) {
        return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
      }
      let characters = this._ensureCharacters(record);
      const activeId = cleanAvatarId(record.selectedAvatar);
      const targetId = avatarId ? cleanAvatarId(avatarId) : activeId;
      if (def.category === "equipment" && !isItemOwnedByAvatar(def, targetId)) {
        const mismatch = canCharacterEquipItem(def, {
          avatarId: targetId,
          characterLevel: 99,
          classId: getClassArchetypeForAvatar(targetId).id,
          unlocked: true,
        });
        return {
          error: mismatch.reason || "AVATAR_MISMATCH",
          status: 400,
          message: mismatch.message || "Trang bị này thuộc về nhân vật khác.",
        };
      }
      const targetChar = characters.find((c) => c.avatarId === targetId);
      const effectiveCoins =
        targetId === activeId && Number.isFinite(coinsOverride)
          ? Math.max(0, Math.floor(coinsOverride))
          : Math.max(0, Math.floor(Number(targetChar ? targetChar.coins : record.coins) || 0));
      const invByAvatar = this._ensureInventoryByAvatar(record.id, characters, activeId);
      const invMap = inventoryListToMap(invByAvatar[targetId] || []);
      const currentQty = invMap[def.id] || 0;
      if (currentQty + cleanQty > def.maxStack) {
        return {
          error: "STACK_LIMIT",
          status: 400,
          message: `Kho đồ chỉ chứa tối đa ${def.maxStack} ${def.shortName || def.name}.`,
        };
      }
      const totalCost = def.buyPrice * cleanQty;
      if (effectiveCoins < totalCost) {
        return {
          error: "INSUFFICIENT_COINS",
          status: 400,
          message: `Cần ${totalCost} Xu để mua (bạn hiện có ${effectiveCoins} Xu).`,
        };
      }
      const nextCoins = effectiveCoins - totalCost;
      if (targetId === activeId) {
        record.coins = nextCoins;
      }
      record.updatedAt = now;
      characters = characters.map((c) =>
        c.avatarId === targetId ? { ...c, coins: nextCoins } : c,
      );
      this.charactersByAccountId.set(record.id, characters);
      invMap[def.id] = currentQty + cleanQty;
      const nextTargetInv = inventoryMapToList(invMap, now);
      invByAvatar[targetId] = nextTargetInv;
      this.inventoryByAccountId.set(record.id, invByAvatar);
      const equippedGearByAvatar = this._ensureGearByAvatar(record.id, characters, invByAvatar);
      const gearEnhancementsByAvatar = this._ensureGearEnhancementsByAvatar(record.id, characters, invByAvatar);
      const quickSlotsByAvatar = this._ensureQuickSlotsByAvatar(record.id, characters);
      return {
        account: toPublicAccount(record, characters, { gearEnhancementsByAvatar }),
        avatarId: targetId,
        inventory: structuredClone(invByAvatar[activeId] || []),
        inventoryByAvatar: structuredClone(invByAvatar),
        equippedGearByAvatar,
        gearEnhancementsByAvatar,
        quickSlotsByAvatar,
        characters: structuredClone(characters),
        npcId: npc.id,
        item: { ...def },
        qty: cleanQty,
        cost: totalCost,
      };
    });
  }

  async sellItem({
    sessionToken,
    npcId,
    itemId = null,
    qty = 1,
    mode = "single",
    avatarId = null,
    coinsOverride = null,
    now = this.now(),
  } = {}) {
    if (!isValidSessionToken(sessionToken)) {
      return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
    }
    const tokenHash = await computeSessionTokenHash(sessionToken);
    const id = this.accountIdBySessionHash.get(tokenHash);
    const initialRecord = id ? this.accountsById.get(id) : null;
    if (!initialRecord) {
      return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
    }
    const npc = getNpcMerchant(npcId);
    if (!npc) {
      return { error: "INVALID_NPC", status: 400, message: "Cửa hàng NPC không tồn tại." };
    }
    if (avatarId !== null && avatarId !== undefined && (typeof avatarId !== "string" || !VALID_AVATAR_IDS.has(avatarId))) {
      return { error: "INVALID_AVATAR", status: 400, message: "Mã nhân vật không hợp lệ." };
    }
    return this._withAccountLock(initialRecord.id, async () => {
      const record = this.accountsById.get(initialRecord.id);
      if (!record) {
        return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
      }
      let characters = this._ensureCharacters(record);
      const activeId = cleanAvatarId(record.selectedAvatar);
      const targetId = avatarId ? cleanAvatarId(avatarId) : activeId;
      const targetChar = characters.find((c) => c.avatarId === targetId);
      const effectiveCoins =
        targetId === activeId && Number.isFinite(coinsOverride)
          ? Math.max(0, Math.floor(coinsOverride))
          : Math.max(0, Math.floor(Number(targetChar ? targetChar.coins : record.coins) || 0));
      const invByAvatar = this._ensureInventoryByAvatar(record.id, characters, activeId);
      const invList = sanitizeAccountInventory(invByAvatar[targetId] || [], 0, {
        avatarId: targetId,
      });
      const invMap = inventoryListToMap(invList);
      const equippedGearByAvatar = this._ensureGearByAvatar(record.id, characters, invByAvatar);
      let gearEnhancementsByAvatar = this._ensureGearEnhancementsByAvatar(record.id, characters, invByAvatar);
      const soldItems = [];
      let gainedCoins = 0;

      if (mode === "quick-sell-loot") {
        for (const [entryId, entryQty] of Object.entries(invMap)) {
          const def = getItemDefinition(entryId);
          if (!def || def.category !== "loot_material" || def.sellPrice <= 0 || entryQty <= 0) {
            continue;
          }
          gainedCoins += def.sellPrice * entryQty;
          soldItems.push({ itemId: def.id, name: def.name, qty: entryQty, coins: def.sellPrice * entryQty });
          delete invMap[def.id];
        }
        if (soldItems.length === 0) {
          return {
            error: "NOTHING_TO_SELL",
            status: 400,
            message: "Không có chiến lợi phẩm nào trong balo để bán nhanh.",
          };
        }
      } else if (mode === "quick-sell-gear-epic") {
        const plan = computeQuickSellEquipmentPlan(invMap, {
          equippedGear: equippedGearByAvatar[targetId],
          gearEnhancements: gearEnhancementsByAvatar[targetId],
          maxRarityOrder: QUICK_SELL_MAX_EQUIPMENT_RARITY_ORDER,
        });
        if (!plan.soldItems.length || plan.gainedCoins <= 0) {
          return {
            error: "NOTHING_TO_SELL",
            status: 400,
            message: "Không có trang bị chưa mặc từ Sử thi trở về trước để bán nhanh.",
          };
        }
        for (const sold of plan.soldItems) {
          const curQty = invMap[sold.itemId] || 0;
          const nextQty = Math.max(0, curQty - sold.qty);
          if (nextQty > 0) invMap[sold.itemId] = nextQty;
          else delete invMap[sold.itemId];
          soldItems.push(sold);
        }
        gainedCoins += plan.gainedCoins;
      } else {
        const def = getItemDefinition(itemId);
        if (!def) {
          return { error: "INVALID_ITEM", status: 400, message: "Mã vật phẩm không hợp lệ." };
        }
        if (def.sellPrice <= 0) {
          return { error: "CANNOT_SELL", status: 400, message: "Vật phẩm này không thể bán." };
        }
        const cleanQty = Math.floor(Number(qty));
        if (!Number.isFinite(cleanQty) || cleanQty < 1 || cleanQty > 99) {
          return { error: "INVALID_QTY", status: 400, message: "Số lượng bán không hợp lệ." };
        }
        const ownedQty = invMap[def.id] || 0;
        if (ownedQty < cleanQty) {
          return {
            error: "INSUFFICIENT_ITEM",
            status: 400,
            message: `Bạn chỉ có ${ownedQty} ${def.shortName || def.name}.`,
          };
        }
        const equippedCopies = countEquippedCopiesForAvatar(equippedGearByAvatar[targetId], def.id);
        if (ownedQty - cleanQty < equippedCopies) {
          return {
            error: "ITEM_EQUIPPED",
            status: 400,
            message: "Vật phẩm đang được trang bị trên nhân vật, hãy tháo ra trước khi bán.",
          };
        }
        gainedCoins = def.sellPrice * cleanQty;
        const nextQty = ownedQty - cleanQty;
        if (nextQty > 0) invMap[def.id] = nextQty;
        else delete invMap[def.id];
        if (nextQty <= 0 && gearEnhancementsByAvatar[targetId]?.[def.id]) {
          delete gearEnhancementsByAvatar[targetId][def.id];
        }
        soldItems.push({ itemId: def.id, name: def.name, qty: cleanQty, coins: gainedCoins });
      }

      const nextCoins = effectiveCoins + gainedCoins;
      if (targetId === activeId) {
        record.coins = nextCoins;
      }
      record.updatedAt = now;
      characters = characters.map((c) =>
        c.avatarId === targetId ? { ...c, coins: nextCoins } : c,
      );
      this.charactersByAccountId.set(record.id, characters);
      invByAvatar[targetId] = inventoryMapToList(invMap, now);
      this.inventoryByAccountId.set(record.id, invByAvatar);
      gearEnhancementsByAvatar = sanitizeGearEnhancementsMap(gearEnhancementsByAvatar, {
        characters,
        inventoryByAvatar: invByAvatar,
      });
      this.gearEnhancementsByAccountId.set(record.id, gearEnhancementsByAvatar);
      const quickSlotsByAvatar = this._ensureQuickSlotsByAvatar(record.id, characters);
      return {
        account: toPublicAccount(record, characters, { gearEnhancementsByAvatar }),
        avatarId: targetId,
        inventory: structuredClone(invByAvatar[activeId] || []),
        inventoryByAvatar: structuredClone(invByAvatar),
        equippedGearByAvatar,
        gearEnhancementsByAvatar: structuredClone(gearEnhancementsByAvatar),
        quickSlotsByAvatar,
        characters: structuredClone(characters),
        npcId: npc.id,
        gainedCoins,
        soldItems,
      };
    });
  }

  async equipGear({
    sessionToken,
    avatarId,
    slot,
    itemId = null,
    characterLevelsOverride = null,
    maxLevelOverride = null,
    now = this.now(),
  } = {}) {
    if (!isValidSessionToken(sessionToken)) {
      return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
    }
    const tokenHash = await computeSessionTokenHash(sessionToken);
    const id = this.accountIdBySessionHash.get(tokenHash);
    const initialRecord = id ? this.accountsById.get(id) : null;
    if (!initialRecord) {
      return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
    }
    if (typeof avatarId !== "string" || !VALID_AVATAR_IDS.has(avatarId)) {
      return { error: "INVALID_AVATAR", status: 400, message: "Mã nhân vật không hợp lệ." };
    }
    if (typeof slot !== "string" || !GEAR_SLOTS.includes(slot)) {
      return { error: "INVALID_SLOT", status: 400, message: "Ô trang bị không hợp lệ." };
    }
    return this._withAccountLock(initialRecord.id, async () => {
      const record = this.accountsById.get(initialRecord.id);
      if (!record) {
        return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
      }
      let characters = this._ensureCharacters(record);
      const activeId = cleanAvatarId(record.selectedAvatar);
      if (characterLevelsOverride && typeof characterLevelsOverride === "object") {
        characters = characters.map((c) => {
          const ov = Number(characterLevelsOverride[c.avatarId]);
          return Number.isFinite(ov) && ov > c.level ? { ...c, level: Math.floor(ov) } : c;
        });
        characters = buildAccountCharacters({ selectedAvatar: activeId, existing: characters });
        this.charactersByAccountId.set(record.id, characters);
      }
      const targetChar = characters.find((c) => c.avatarId === avatarId);
      const charLevel = targetChar ? Math.max(1, Math.floor(Number(targetChar.level) || 1)) : 1;
      const unlockCheckLevel = Math.max(
        characters.reduce((m, c) => Math.max(m, Number(c.level) || 1), 1),
        Number.isFinite(maxLevelOverride) ? Math.floor(maxLevelOverride) : 1,
        record.level || 1,
      );
      if (!isAvatarUnlockedForAccount(avatarId, { characters, level: unlockCheckLevel })) {
        return {
          error: "AVATAR_LOCKED",
          status: 400,
          message: "Cần mở khóa nhân vật trước khi mặc trang bị.",
        };
      }
      const invByAvatar = this._ensureInventoryByAvatar(record.id, characters, activeId);
      const targetInvList = sanitizeAccountInventory(invByAvatar[avatarId] || [], 0, {
        avatarId,
      });
      const invMap = inventoryListToMap(targetInvList);
      const equippedGearByAvatar = this._ensureGearByAvatar(record.id, characters, invByAvatar);
      const gearEnhancementsByAvatar = this._ensureGearEnhancementsByAvatar(record.id, characters, invByAvatar);
      const nextGearForAvatar = { ...(equippedGearByAvatar[avatarId] || emptyGearLoadout()) };
      let equippedItemId = null;

      if (itemId !== null && itemId !== "") {
        const def = getItemDefinition(itemId);
        if (!def || def.category !== "equipment") {
          return { error: "INVALID_ITEM", status: 400, message: "Trang bị không tồn tại." };
        }
        if (def.slot !== slot) {
          return { error: "WRONG_SLOT", status: 400, message: "Trang bị không đúng loại ô." };
        }
        const classId = getClassArchetypeForAvatar(avatarId).id;
        if (!isItemOwnedByAvatar(def, avatarId)) {
          const mismatch = canCharacterEquipItem(def, {
            avatarId,
            characterLevel: charLevel,
            classId,
            unlocked: true,
          });
          return {
            error: mismatch.reason || "AVATAR_MISMATCH",
            status: 400,
            message: mismatch.message,
          };
        }
        if ((invMap[def.id] || 0) <= 0) {
          return { error: "NOT_OWNED", status: 400, message: "Nhân vật này chưa sở hữu trang bị này." };
        }
        const equipCheck = canCharacterEquipItem(def, {
          avatarId,
          characterLevel: charLevel,
          classId,
          unlocked: true,
        });
        if (!equipCheck.ok) {
          return {
            error: equipCheck.reason || "AVATAR_MISMATCH",
            status: 400,
            requiredLevel: equipCheck.reason === "LEVEL_LOCKED" ? equipCheck.minLevel : undefined,
            message: equipCheck.message,
          };
        }
        equippedItemId = def.id;
      }

      nextGearForAvatar[slot] = equippedItemId;
      equippedGearByAvatar[avatarId] = nextGearForAvatar;
      this.gearByAccountId.set(record.id, equippedGearByAvatar);
      record.updatedAt = now;
      const quickSlotsByAvatar = this._ensureQuickSlotsByAvatar(record.id, characters);

      return {
        account: toPublicAccount(record, characters, { gearEnhancementsByAvatar }),
        avatarId,
        slot,
        itemId: equippedItemId,
        equippedGear: structuredClone(nextGearForAvatar),
        equippedGearByAvatar: structuredClone(equippedGearByAvatar),
        gearEnhancementsByAvatar: structuredClone(gearEnhancementsByAvatar),
        quickSlotsByAvatar,
        inventory: structuredClone(invByAvatar[activeId] || []),
        inventoryByAvatar: structuredClone(invByAvatar),
        characters: structuredClone(characters),
      };
    });
  }

  async enhanceEquipment({
    sessionToken,
    avatarId,
    itemId,
    characterLevelsOverride = null,
    now = this.now(),
  } = {}) {
    if (!isValidSessionToken(sessionToken)) {
      return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
    }
    const tokenHash = await computeSessionTokenHash(sessionToken);
    const id = this.accountIdBySessionHash.get(tokenHash);
    const initialRecord = id ? this.accountsById.get(id) : null;
    if (!initialRecord) {
      return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
    }
    if (typeof avatarId !== "string" || !VALID_AVATAR_IDS.has(avatarId)) {
      return { error: "INVALID_AVATAR", status: 400, message: "Mã nhân vật không hợp lệ." };
    }
    const def = getItemDefinition(itemId);
    if (!def || def.category !== "equipment") {
      return { error: "INVALID_ITEM", status: 400, message: "Trang bị cần cường hoá không hợp lệ." };
    }
    return this._withAccountLock(initialRecord.id, async () => {
      const record = this.accountsById.get(initialRecord.id);
      if (!record) {
        return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
      }
      let characters = this._ensureCharacters(record);
      const activeId = cleanAvatarId(record.selectedAvatar);
      if (characterLevelsOverride && typeof characterLevelsOverride === "object") {
        characters = characters.map((c) => {
          const ov = Number(characterLevelsOverride[c.avatarId]);
          return Number.isFinite(ov) && ov > c.level ? { ...c, level: Math.floor(ov) } : c;
        });
        characters = buildAccountCharacters({ selectedAvatar: activeId, existing: characters });
        this.charactersByAccountId.set(record.id, characters);
      }
      const invByAvatar = this._ensureInventoryByAvatar(record.id, characters, activeId);
      const targetInvList = sanitizeAccountInventory(invByAvatar[avatarId] || [], 0, {
        avatarId,
      });
      const invMap = inventoryListToMap(targetInvList);
      const equippedGearByAvatar = this._ensureGearByAvatar(record.id, characters, invByAvatar);
      let gearEnhancementsByAvatar = this._ensureGearEnhancementsByAvatar(record.id, characters, invByAvatar);
      const curLevel = gearEnhancementsByAvatar[avatarId]?.[def.id] || 0;
      const check = canEnhanceEquipment({
        itemId: def.id,
        inventoryMap: invMap,
        currentLevel: curLevel,
      });
      if (!check.ok) {
        return {
          error: check.error,
          status: 400,
          message: check.message,
          currentLevel: check.currentLevel,
          nextLevel: check.nextLevel,
          requiredDuplicates: check.requiredDuplicates,
          spareCopies: check.spareCopies,
        };
      }
      const nextQty = Math.max(1, (invMap[def.id] || 0) - check.requiredDuplicates);
      invMap[def.id] = nextQty;
      invByAvatar[avatarId] = inventoryMapToList(invMap, now);
      this.inventoryByAccountId.set(record.id, invByAvatar);
      gearEnhancementsByAvatar[avatarId] = {
        ...(gearEnhancementsByAvatar[avatarId] || {}),
        [def.id]: check.nextLevel,
      };
      gearEnhancementsByAvatar = sanitizeGearEnhancementsMap(gearEnhancementsByAvatar, {
        characters,
        inventoryByAvatar: invByAvatar,
      });
      this.gearEnhancementsByAccountId.set(record.id, gearEnhancementsByAvatar);
      record.updatedAt = now;
      const quickSlotsByAvatar = this._ensureQuickSlotsByAvatar(record.id, characters);

      return {
        account: toPublicAccount(record, characters, { gearEnhancementsByAvatar }),
        avatarId,
        itemId: def.id,
        item: { ...def },
        previousLevel: check.currentLevel,
        enhanceLevel: check.nextLevel,
        consumedDuplicates: check.requiredDuplicates,
        inventory: structuredClone(invByAvatar[activeId] || []),
        inventoryByAvatar: structuredClone(invByAvatar),
        equippedGear: structuredClone(equippedGearByAvatar[avatarId] || emptyGearLoadout()),
        equippedGearByAvatar: structuredClone(equippedGearByAvatar),
        gearEnhancementsByAvatar: structuredClone(gearEnhancementsByAvatar),
        quickSlotsByAvatar,
        characters: structuredClone(characters),
      };
    });
  }

  async updateQuickSlots({
    sessionToken,
    avatarId,
    slots,
    now = this.now(),
  } = {}) {
    if (!isValidSessionToken(sessionToken)) {
      return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
    }
    const tokenHash = await computeSessionTokenHash(sessionToken);
    const id = this.accountIdBySessionHash.get(tokenHash);
    const initialRecord = id ? this.accountsById.get(id) : null;
    if (!initialRecord) {
      return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
    }
    if (typeof avatarId !== "string" || !VALID_AVATAR_IDS.has(avatarId)) {
      return { error: "INVALID_AVATAR", status: 400, message: "Mã nhân vật không hợp lệ." };
    }
    if (!Array.isArray(slots) || slots.length !== 4) {
      return { error: "INVALID_QUICK_SLOTS", status: 400, message: "Thanh dùng nhanh phải gồm đúng 4 ô." };
    }
    const normalized = [];
    const seen = new Set();
    for (const raw of slots) {
      if (raw === null || raw === "") {
        normalized.push(null);
        continue;
      }
      if (typeof raw !== "string") {
        return { error: "INVALID_ITEM", status: 400, message: "Mã vật phẩm ô dùng nhanh không hợp lệ." };
      }
      const def = getItemDefinition(raw.trim());
      if (!def || !isConsumableCharm(def)) {
        return { error: "NOT_CONSUMABLE", status: 400, message: "Chỉ có thể gắn Bùa Hồi Máu hoặc Bùa Tốc Độ vào phím 1–4." };
      }
      if (seen.has(def.id)) {
        return { error: "DUPLICATE_QUICK_SLOT", status: 400, message: "Không thể gắn trùng vật phẩm ở hai ô phím tắt." };
      }
      seen.add(def.id);
      normalized.push(def.id);
    }
    return this._withAccountLock(initialRecord.id, async () => {
      const record = this.accountsById.get(initialRecord.id);
      if (!record) {
        return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
      }
      const characters = this._ensureCharacters(record);
      const quickSlotsByAvatar = this._ensureQuickSlotsByAvatar(record.id, characters);
      quickSlotsByAvatar[avatarId] = normalized;
      this.quickSlotsByAccountId.set(record.id, quickSlotsByAvatar);
      record.updatedAt = now;
      return {
        account: toPublicAccount(record, characters),
        avatarId,
        quickSlots: [...normalized],
        quickSlotsByAvatar: structuredClone(quickSlotsByAvatar),
        characters: structuredClone(characters),
      };
    });
  }

  async upgradeTalent({
    sessionToken,
    avatarId,
    talentId,
    coinsOverride = null,
    bossKillsOverride = null,
    characterLevelsOverride = null,
    maxLevelOverride = null,
    now = this.now(),
  } = {}) {
    if (!isValidSessionToken(sessionToken)) {
      return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
    }
    const tokenHash = await computeSessionTokenHash(sessionToken);
    const id = this.accountIdBySessionHash.get(tokenHash);
    const initialRecord = id ? this.accountsById.get(id) : null;
    if (!initialRecord) {
      return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
    }
    if (typeof avatarId !== "string" || !VALID_AVATAR_IDS.has(avatarId)) {
      return { error: "INVALID_AVATAR", status: 400, message: "Mã nhân vật không hợp lệ." };
    }
    if (!getTalentDefinition(talentId)) {
      return { error: "INVALID_TALENT", status: 400, message: "Mã thiên phú không hợp lệ." };
    }
    return this._withAccountLock(initialRecord.id, async () => {
      const record = this.accountsById.get(initialRecord.id);
      if (!record) {
        return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
      }
      let characters = this._ensureCharacters(record);
      const activeId = cleanAvatarId(record.selectedAvatar);
      if (Number.isFinite(coinsOverride)) {
        const safeOv = Math.max(0, Math.floor(coinsOverride));
        characters = characters.map((c) =>
          c.avatarId === activeId ? { ...c, coins: safeOv } : c,
        );
        this.charactersByAccountId.set(record.id, characters);
        record.coins = safeOv;
      }
      if (characterLevelsOverride && typeof characterLevelsOverride === "object") {
        characters = characters.map((c) => {
          const ov = Number(characterLevelsOverride[c.avatarId]);
          return Number.isFinite(ov) && ov > c.level ? { ...c, level: Math.floor(ov) } : c;
        });
        characters = buildAccountCharacters({ selectedAvatar: activeId, existing: characters });
        this.charactersByAccountId.set(record.id, characters);
        const activeChar = characters.find((c) => c.avatarId === activeId);
        if (activeChar) record.level = activeChar.level;
      }
      const effectiveBossKills = Math.max(
        Math.max(0, Math.floor(Number(record.bossKills) || 0)),
        Number.isFinite(Number(bossKillsOverride)) ? Math.max(0, Math.floor(Number(bossKillsOverride))) : 0,
      );
      record.bossKills = effectiveBossKills;
      const targetChar = characters.find((c) => c.avatarId === avatarId);
      const charLevel = targetChar ? Math.max(1, Math.floor(Number(targetChar.level) || 1)) : 1;
      const currentCoins = Math.max(
        0,
        Math.floor(Number(targetChar ? targetChar.coins : record.coins) || 0),
      );
      const unlockCheckLevel = Math.max(
        characters.reduce((m, c) => Math.max(m, Number(c.level) || 1), 1),
        Number.isFinite(maxLevelOverride) ? Math.floor(maxLevelOverride) : 1,
        record.level || 1,
      );
      const avatarUnlocked = isAvatarUnlockedForAccount(avatarId, {
        characters,
        level: unlockCheckLevel,
      });
      const talentsByAvatar = this._ensureTalentsByAvatar(record.id);
      const allocations = sanitizeTalentAllocations(talentsByAvatar[avatarId] || {});
      const resetState = this._ensureTalentResetState(record.id, now);
      const check = canUpgradeTalent({
        talentId,
        allocations,
        level: charLevel,
        bossKills: effectiveBossKills,
        coins: currentCoins,
        avatarUnlocked,
      });
      if (!check.ok) {
        return {
          error: check.error,
          status: 400,
          message: check.message,
          requiredLevel: check.requiredLevel ?? null,
          costPoints: check.costPoints ?? null,
          costCoins: check.costCoins ?? null,
          shortfallCoins: check.shortfallCoins ?? null,
        };
      }
      const nextTargetCoins = currentCoins - check.costCoins;
      characters = characters.map((c) =>
        c.avatarId === avatarId ? { ...c, coins: nextTargetCoins } : c,
      );
      this.charactersByAccountId.set(record.id, characters);
      if (avatarId === activeId) {
        record.coins = nextTargetCoins;
      }
      const nextAllocations = sanitizeTalentAllocations({
        ...allocations,
        [talentId]: check.nextRank,
      });
      talentsByAvatar[avatarId] = nextAllocations;
      const cleanTalents = sanitizeTalentsByAvatar(talentsByAvatar);
      this.talentsByAccountId.set(record.id, cleanTalents);
      record.updatedAt = now;
      const talentSummary = computeTalentPointSummary({
        level: charLevel,
        bossKills: effectiveBossKills,
        allocations: nextAllocations,
        resetState,
        now,
      });
      return {
        account: toPublicAccount(record, characters, {
          talentsByAvatar: cleanTalents,
          talentResetState: resetState,
          bossKills: effectiveBossKills,
        }),
        avatarId,
        talentId,
        nextRank: check.nextRank,
        costPoints: check.costPoints,
        costCoins: check.costCoins,
        allocations: nextAllocations,
        talentsByAvatar: structuredClone(cleanTalents),
        talentResetState: resetState,
        bossKills: effectiveBossKills,
        talentSummary,
        characters: structuredClone(characters),
      };
    });
  }

  async resetTalents({
    sessionToken,
    avatarId,
    bossKillsOverride = null,
    characterLevelsOverride = null,
    now = this.now(),
  } = {}) {
    if (!isValidSessionToken(sessionToken)) {
      return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
    }
    const tokenHash = await computeSessionTokenHash(sessionToken);
    const id = this.accountIdBySessionHash.get(tokenHash);
    const initialRecord = id ? this.accountsById.get(id) : null;
    if (!initialRecord) {
      return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
    }
    if (typeof avatarId !== "string" || !VALID_AVATAR_IDS.has(avatarId)) {
      return { error: "INVALID_AVATAR", status: 400, message: "Mã nhân vật không hợp lệ." };
    }
    return this._withAccountLock(initialRecord.id, async () => {
      const record = this.accountsById.get(initialRecord.id);
      if (!record) {
        return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
      }
      let characters = this._ensureCharacters(record);
      const activeId = cleanAvatarId(record.selectedAvatar);
      if (characterLevelsOverride && typeof characterLevelsOverride === "object") {
        characters = characters.map((c) => {
          const ov = Number(characterLevelsOverride[c.avatarId]);
          return Number.isFinite(ov) && ov > c.level ? { ...c, level: Math.floor(ov) } : c;
        });
        characters = buildAccountCharacters({ selectedAvatar: activeId, existing: characters });
        this.charactersByAccountId.set(record.id, characters);
        const activeChar = characters.find((c) => c.avatarId === activeId);
        if (activeChar) record.level = activeChar.level;
      }
      const effectiveBossKills = Math.max(
        Math.max(0, Math.floor(Number(record.bossKills) || 0)),
        Number.isFinite(Number(bossKillsOverride)) ? Math.max(0, Math.floor(Number(bossKillsOverride))) : 0,
      );
      record.bossKills = effectiveBossKills;
      const targetChar = characters.find((c) => c.avatarId === avatarId);
      const charLevel = targetChar ? Math.max(1, Math.floor(Number(targetChar.level) || 1)) : 1;
      const talentsByAvatar = this._ensureTalentsByAvatar(record.id);
      const allocations = sanitizeTalentAllocations(talentsByAvatar[avatarId] || {});
      const resetState = this._ensureTalentResetState(record.id, now);
      const check = canResetTalents({
        allocations,
        level: charLevel,
        resetState,
        now,
      });
      if (!check.ok) {
        return {
          error: check.error,
          status: 400,
          message: check.message,
          resetsUsedToday: check.resetsUsedToday,
          dailyResetLimit: check.dailyResetLimit,
        };
      }
      delete talentsByAvatar[avatarId];
      const cleanTalents = sanitizeTalentsByAvatar(talentsByAvatar);
      this.talentsByAccountId.set(record.id, cleanTalents);
      this.talentResetByAccountId.set(record.id, check.nextResetState);
      record.updatedAt = now;
      const talentSummary = computeTalentPointSummary({
        level: charLevel,
        bossKills: effectiveBossKills,
        allocations: {},
        resetState: check.nextResetState,
        now,
      });
      return {
        account: toPublicAccount(record, characters, {
          talentsByAvatar: cleanTalents,
          talentResetState: check.nextResetState,
          bossKills: effectiveBossKills,
        }),
        avatarId,
        refundedPoints: check.refundedPoints,
        allocations: {},
        talentsByAvatar: structuredClone(cleanTalents),
        talentResetState: check.nextResetState,
        bossKills: effectiveBossKills,
        talentSummary,
        characters: structuredClone(characters),
      };
    });
  }

  async saveProgressionBatch(entries = []) {
    if (!Array.isArray(entries) || entries.length === 0) return 0;
    let saved = 0;
    const currentNow = this.now();
    for (const item of entries) {
      if (!item?.id) continue;
      const didSave = await this._withAccountLock(item.id, async () => {
        const record = this.accountsById.get(item.id);
        if (!record) return false;
        const existingChars = this._ensureCharacters(record);

        if (typeof item.name === "string") {
          const clean = cleanPlayerName(item.name);
          if (clean) record.name = clean;
        }
        const nextSelectedAvatar =
          typeof item.selectedAvatar === "string"
            ? cleanAvatarId(item.selectedAvatar)
            : cleanAvatarId(record.selectedAvatar);
        record.selectedAvatar = nextSelectedAvatar;

        const mergedChars = mergeCharactersForSave({
          existingChars,
          incomingChars: item.characters,
          selectedAvatar: nextSelectedAvatar,
          incomingLevel: item.level,
          incomingExp: item.exp,
          incomingCoins: item.coins,
        });
        this.charactersByAccountId.set(record.id, mergedChars);
        const activeChar = mergedChars.find((c) => c.avatarId === nextSelectedAvatar);
        if (activeChar) {
          record.level = activeChar.level;
          record.exp = activeChar.exp;
          record.coins = activeChar.coins;
        } else if (Number.isFinite(item.coins)) {
          record.coins = Math.max(0, Math.floor(item.coins));
        }

        if (Number.isFinite(Number(item.bossKills))) {
          record.bossKills = Math.max(
            Math.max(0, Math.floor(Number(record.bossKills) || 0)),
            Math.max(0, Math.floor(Number(item.bossKills))),
          );
        }

        if (item.equipped && typeof item.equipped === "object") {
          record.equipped = sanitizeEquipped(item.equipped);
        }
        if (Array.isArray(item.visitedLandmarks)) {
          record.visitedLandmarks = sanitizeVisitedLandmarks(item.visitedLandmarks);
        }
        if (item.lastPose !== undefined) {
          const cleanPose = sanitizeLastPose(item.lastPose);
          if (cleanPose) record.lastPose = cleanPose;
        }
        const updatedAt = Number.isFinite(item.updatedAt)
          ? item.updatedAt
          : currentNow;
        const invByAvatar = this._ensureInventoryByAvatar(
          record.id,
          mergedChars,
          nextSelectedAvatar,
        );
        if (item.inventoryByAvatar && typeof item.inventoryByAvatar === "object") {
          const cleanMap = sanitizeInventoryByAvatar(item.inventoryByAvatar, {
            characters: mergedChars,
            fallbackAvatarId: nextSelectedAvatar,
            updatedAt,
          });
          for (const [avId, list] of Object.entries(cleanMap)) {
            invByAvatar[avId] = list.map((row) => ({ ...row, updatedAt }));
          }
          if (item.legacyCharmInventory && typeof item.legacyCharmInventory === "object") {
            invByAvatar[nextSelectedAvatar] = migrateLegacyCharmInventory(
              item.legacyCharmInventory,
              invByAvatar[nextSelectedAvatar] || [],
            ).map((row) => ({ ...row, updatedAt }));
          }
          this.inventoryByAccountId.set(record.id, invByAvatar);
        } else if (
          Array.isArray(item.inventory) ||
          (item.legacyCharmInventory && typeof item.legacyCharmInventory === "object")
        ) {
          const baseInv = Array.isArray(item.inventory)
            ? item.inventory
            : invByAvatar[nextSelectedAvatar] || [];
          const migrated = sanitizeAccountInventory(
            item.legacyCharmInventory
              ? migrateLegacyCharmInventory(item.legacyCharmInventory, baseInv)
              : baseInv,
            updatedAt,
            { avatarId: nextSelectedAvatar },
          );
          invByAvatar[nextSelectedAvatar] = migrated.map((row) => ({ ...row, updatedAt }));
          this.inventoryByAccountId.set(record.id, invByAvatar);
        }
        if (item.equippedGearByAvatar && typeof item.equippedGearByAvatar === "object") {
          this.gearByAccountId.set(record.id, structuredClone(item.equippedGearByAvatar));
          this._ensureGearByAvatar(record.id, mergedChars, invByAvatar);
        }
        if (item.gearEnhancementsByAvatar && typeof item.gearEnhancementsByAvatar === "object") {
          this.gearEnhancementsByAccountId.set(
            record.id,
            sanitizeGearEnhancementsMap(item.gearEnhancementsByAvatar, {
              characters: mergedChars,
              inventoryByAvatar: invByAvatar,
            }),
          );
        }
        if (item.quickSlotsByAvatar && typeof item.quickSlotsByAvatar === "object") {
          this.quickSlotsByAccountId.set(
            record.id,
            sanitizeAccountQuickSlotsMap(item.quickSlotsByAvatar, mergedChars),
          );
        }
        if (item.talentsByAvatar && typeof item.talentsByAvatar === "object") {
          this.talentsByAccountId.set(record.id, sanitizeTalentsByAvatar(item.talentsByAvatar));
        }
        if (item.talentResetState && typeof item.talentResetState === "object") {
          this.talentResetByAccountId.set(
            record.id,
            sanitizeTalentResetState(item.talentResetState, updatedAt),
          );
        }
        record.updatedAt = updatedAt;
        return true;
      });
      if (didSave) saved++;
    }
    return saved;
  }

  async syncAccountSnapshot({ sessionToken, payload = {}, now = this.now() } = {}) {
    if (!isValidSessionToken(sessionToken)) {
      return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
    }
    const tokenHash = await computeSessionTokenHash(sessionToken);
    const id = this.accountIdBySessionHash.get(tokenHash);
    const initialRecord = id ? this.accountsById.get(id) : null;
    if (!initialRecord) {
      return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
    }
    return this._withAccountLock(initialRecord.id, async () => {
      const record = this.accountsById.get(initialRecord.id);
      if (!record) {
        return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
      }
      const existingChars = this._ensureCharacters(record);
      const activeId = cleanAvatarId(record.selectedAvatar);
      const existingLoadouts = this._ensureLoadouts(record.id, existingChars);
      const existingInvByAvatar = this._ensureInventoryByAvatar(record.id, existingChars, activeId);
      const existingGearByAvatar = this._ensureGearByAvatar(record.id, existingChars, existingInvByAvatar);
      const existingEnhByAvatar = this._ensureGearEnhancementsByAvatar(
        record.id,
        existingChars,
        existingInvByAvatar,
      );
      const existingQuickSlotsByAvatar = this._ensureQuickSlotsByAvatar(record.id, existingChars);
      const existingTalentsByAvatar = this._ensureTalentsByAvatar(record.id);
      const existingTalentResetState = this._ensureTalentResetState(record.id, now);
      const existingSkills = sanitizeSkillsList(this.skillsByAccountId.get(record.id) || []);

      const merged = mergeAccountSyncPayload({
        existingCharacters: existingChars,
        existingSelectedAvatar: activeId,
        existingBossKills: record.bossKills || 0,
        existingSkills,
        existingLoadouts,
        existingInventoryByAvatar: existingInvByAvatar,
        existingEquippedGearByAvatar: existingGearByAvatar,
        existingGearEnhancementsByAvatar: existingEnhByAvatar,
        existingQuickSlotsByAvatar: existingQuickSlotsByAvatar,
        existingTalentsByAvatar: existingTalentsByAvatar,
        existingTalentResetState: existingTalentResetState,
        existingVisitedLandmarks: record.visitedLandmarks || [],
        payload,
        now,
      });

      record.selectedAvatar = merged.selectedAvatar;
      this.charactersByAccountId.set(record.id, merged.characters);
      const activeChar = merged.characters.find((c) => c.avatarId === merged.selectedAvatar);
      if (activeChar) {
        record.level = activeChar.level;
        record.exp = activeChar.exp;
        record.coins = activeChar.coins;
      }
      record.bossKills = merged.bossKills;
      record.visitedLandmarks = merged.visitedLandmarks;
      this.skillsByAccountId.set(record.id, merged.skills);
      this.loadoutsByAccountId.set(record.id, merged.loadouts);
      this.inventoryByAccountId.set(record.id, merged.inventoryByAvatar);
      this.gearByAccountId.set(record.id, merged.equippedGearByAvatar);
      this.gearEnhancementsByAccountId.set(record.id, merged.gearEnhancementsByAvatar);
      this.quickSlotsByAccountId.set(record.id, merged.quickSlotsByAvatar);
      this.talentsByAccountId.set(record.id, merged.talentsByAvatar);
      this.talentResetByAccountId.set(record.id, merged.talentResetState);
      record.updatedAt = now;

      return {
        account: toPublicAccount(record, merged.characters, {
          talentsByAvatar: merged.talentsByAvatar,
          talentResetState: merged.talentResetState,
          bossKills: merged.bossKills,
          gearEnhancementsByAvatar: merged.gearEnhancementsByAvatar,
          inventoryByAvatar: merged.inventoryByAvatar,
        }),
        characters: structuredClone(merged.characters),
        skills: structuredClone(merged.skills),
        loadouts: structuredClone(merged.loadouts),
        inventory: structuredClone(merged.inventoryByAvatar[merged.selectedAvatar] || []),
        inventoryByAvatar: structuredClone(merged.inventoryByAvatar),
        equippedGearByAvatar: structuredClone(merged.equippedGearByAvatar),
        gearEnhancementsByAvatar: structuredClone(merged.gearEnhancementsByAvatar),
        quickSlotsByAvatar: structuredClone(merged.quickSlotsByAvatar),
        bossKills: merged.bossKills,
        talentsByAvatar: structuredClone(merged.talentsByAvatar),
        talentResetState: merged.talentResetState,
      };
    });
  }
}

export class SqliteAccountStore {
  constructor(sql, { pepper = "", now = () => Date.now() } = {}) {
    if (!sql || typeof sql.exec !== "function") {
      throw new Error("SqliteAccountStore requires Durable Object sql.exec");
    }
    this.sql = sql;
    this.pepper = String(pepper || "");
    this.now = now;
    this.schemaReady = false;
    this._schemaPromise = null;
    this._supportsSqlBegin = null;
    this._accountLocks = new Map();
  }

  async _withAccountLock(accountId, fn) {
    const prev = this._accountLocks.get(accountId) || Promise.resolve();
    const run = prev.then(fn, fn);
    this._accountLocks.set(accountId, run.catch(() => {}));
    return run;
  }

  _getTableColumns(tableName) {
    try {
      const rows = this._allRows(this.sql.exec(`PRAGMA table_info(${tableName})`));
      if (rows.length > 0) {
        return new Set(rows.map((c) => c?.name).filter(Boolean));
      }
    } catch {}
    try {
      const rows = this._allRows(
        this.sql.exec("SELECT name FROM pragma_table_info(?)", tableName),
      );
      if (rows.length > 0) {
        return new Set(rows.map((c) => c?.name).filter(Boolean));
      }
    } catch {}
    return null;
  }

  _tableHasColumn(tableName, colName, cachedCols = null) {
    if (cachedCols && cachedCols.size > 0) {
      return cachedCols.has(colName);
    }
    try {
      this.sql.exec(`SELECT ${colName} FROM ${tableName} LIMIT 0`);
      return true;
    } catch (err) {
      const msg = String(err?.message || err || "");
      if (/no such column/i.test(msg)) return false;
      throw err;
    }
  }

  _ensureTableColumn(tableName, colName, alterSql, cachedCols = null) {
    if (this._tableHasColumn(tableName, colName, cachedCols)) {
      return false;
    }
    try {
      this.sql.exec(alterSql);
      if (cachedCols) cachedCols.add(colName);
      return true;
    } catch (err) {
      const msg = String(err?.message || err || "");
      if (/duplicate column name/i.test(msg)) {
        if (cachedCols) cachedCols.add(colName);
        return false;
      }
      throw err;
    }
  }

  async ensureSchema() {
    if (this.schemaReady) return;
    if (this._schemaPromise) return this._schemaPromise;
    this._schemaPromise = (async () => {
      try {
        this.sql.exec(`
          CREATE TABLE IF NOT EXISTS accounts (
            id TEXT PRIMARY KEY,
            restore_lookup TEXT NOT NULL UNIQUE,
            session_token_hash TEXT NOT NULL,
            name TEXT NOT NULL,
            exp INTEGER NOT NULL DEFAULT 0,
            level INTEGER NOT NULL DEFAULT 1,
            coins INTEGER NOT NULL DEFAULT 0,
            boss_kills INTEGER NOT NULL DEFAULT 0,
            selected_avatar TEXT NOT NULL DEFAULT 'boy',
            equipped_json TEXT NOT NULL DEFAULT '{}',
            visited_landmarks_json TEXT NOT NULL DEFAULT '[]',
            last_pose_json TEXT NOT NULL DEFAULT 'null',
            talent_reset_json TEXT NOT NULL DEFAULT 'null',
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL
          );
          CREATE INDEX IF NOT EXISTS idx_accounts_session_hash ON accounts(session_token_hash);
          CREATE TABLE IF NOT EXISTS account_inventory (
            account_id TEXT NOT NULL,
            avatar_id TEXT NOT NULL DEFAULT 'boy',
            item_id TEXT NOT NULL,
            qty INTEGER NOT NULL DEFAULT 0,
            unlocked INTEGER NOT NULL DEFAULT 0,
            updated_at INTEGER NOT NULL,
            PRIMARY KEY (account_id, avatar_id, item_id)
          );
          CREATE TABLE IF NOT EXISTS account_skills (
            account_id TEXT NOT NULL,
            skill_id TEXT NOT NULL,
            skill_level INTEGER NOT NULL DEFAULT 1,
            slot INTEGER NOT NULL DEFAULT 0,
            updated_at INTEGER NOT NULL,
            PRIMARY KEY (account_id, skill_id)
          );
          CREATE TABLE IF NOT EXISTS account_characters (
            account_id TEXT NOT NULL,
            avatar_id TEXT NOT NULL,
            level INTEGER NOT NULL DEFAULT 1,
            exp INTEGER NOT NULL DEFAULT 0,
            coins INTEGER NOT NULL DEFAULT 0,
            quick_slots_json TEXT NOT NULL DEFAULT '[]',
            unlocked INTEGER NOT NULL DEFAULT 0,
            unlocked_via TEXT NOT NULL DEFAULT 'level',
            updated_at INTEGER NOT NULL,
            PRIMARY KEY (account_id, avatar_id)
          );
          CREATE TABLE IF NOT EXISTS account_loadouts (
            account_id TEXT NOT NULL,
            avatar_id TEXT NOT NULL,
            loadout_json TEXT NOT NULL DEFAULT '{}',
            updated_at INTEGER NOT NULL,
            PRIMARY KEY (account_id, avatar_id)
          );
          CREATE TABLE IF NOT EXISTS account_character_gear (
            account_id TEXT NOT NULL,
            avatar_id TEXT NOT NULL,
            slot TEXT NOT NULL,
            item_id TEXT NOT NULL,
            updated_at INTEGER NOT NULL,
            PRIMARY KEY (account_id, avatar_id, slot)
          );
          CREATE TABLE IF NOT EXISTS account_talents (
            account_id TEXT NOT NULL,
            avatar_id TEXT NOT NULL,
            talent_id TEXT NOT NULL,
            rank INTEGER NOT NULL DEFAULT 0,
            updated_at INTEGER NOT NULL,
            PRIMARY KEY (account_id, avatar_id, talent_id)
          );
          CREATE TABLE IF NOT EXISTS account_gear_enhancements (
            account_id TEXT NOT NULL,
            avatar_id TEXT NOT NULL,
            item_id TEXT NOT NULL,
            enhance_level INTEGER NOT NULL DEFAULT 0,
            updated_at INTEGER NOT NULL,
            PRIMARY KEY (account_id, avatar_id, item_id)
          );
        `);

        const accountCols = this._getTableColumns("accounts");
        this._ensureTableColumn(
          "accounts",
          "last_pose_json",
          "ALTER TABLE accounts ADD COLUMN last_pose_json TEXT NOT NULL DEFAULT 'null'",
          accountCols,
        );
        this._ensureTableColumn(
          "accounts",
          "boss_kills",
          "ALTER TABLE accounts ADD COLUMN boss_kills INTEGER NOT NULL DEFAULT 0",
          accountCols,
        );
        this._ensureTableColumn(
          "accounts",
          "talent_reset_json",
          "ALTER TABLE accounts ADD COLUMN talent_reset_json TEXT NOT NULL DEFAULT 'null'",
          accountCols,
        );

        const charCols = this._getTableColumns("account_characters");
        this._ensureTableColumn(
          "account_characters",
          "quick_slots_json",
          "ALTER TABLE account_characters ADD COLUMN quick_slots_json TEXT NOT NULL DEFAULT '[]'",
          charCols,
        );
        const addedCharCoins = this._ensureTableColumn(
          "account_characters",
          "coins",
          "ALTER TABLE account_characters ADD COLUMN coins INTEGER NOT NULL DEFAULT 0",
          charCols,
        );
        if (addedCharCoins) {
          this.sql.exec(`
            UPDATE account_characters
            SET coins = COALESCE(
              (SELECT a.coins FROM accounts a WHERE a.id = account_characters.account_id),
              0
            )
            WHERE EXISTS (
              SELECT 1 FROM accounts a
              WHERE a.id = account_characters.account_id
                AND a.selected_avatar = account_characters.avatar_id
            )
          `);
        }

        const invCols = this._getTableColumns("account_inventory");
        if (!this._tableHasColumn("account_inventory", "avatar_id", invCols)) {
          this._runAtomic(() => {
            this.sql.exec("DROP TABLE IF EXISTS account_inventory_v2");
            this.sql.exec(`
              CREATE TABLE account_inventory_v2 (
                account_id TEXT NOT NULL,
                avatar_id TEXT NOT NULL DEFAULT 'boy',
                item_id TEXT NOT NULL,
                qty INTEGER NOT NULL DEFAULT 0,
                unlocked INTEGER NOT NULL DEFAULT 0,
                updated_at INTEGER NOT NULL,
                PRIMARY KEY (account_id, avatar_id, item_id)
              )
            `);
            this.sql.exec(`
              INSERT OR REPLACE INTO account_inventory_v2 (account_id, avatar_id, item_id, qty, unlocked, updated_at)
              SELECT ai.account_id,
                     COALESCE(NULLIF((SELECT a.selected_avatar FROM accounts a WHERE a.id = ai.account_id), ''), 'boy'),
                     ai.item_id,
                     ai.qty,
                     ai.unlocked,
                     ai.updated_at
              FROM account_inventory ai
            `);
            this.sql.exec("DROP TABLE account_inventory");
            this.sql.exec("ALTER TABLE account_inventory_v2 RENAME TO account_inventory");
          });
        }

        try {
          const stalePairs = new Set();
          const checkRows = [
            ...this._allRows(this.sql.exec("SELECT DISTINCT avatar_id, item_id FROM account_inventory")),
            ...this._allRows(this.sql.exec("SELECT DISTINCT avatar_id, item_id FROM account_gear_enhancements")),
            ...this._allRows(this.sql.exec("SELECT DISTINCT avatar_id, item_id FROM account_character_gear")),
          ];
          for (const r of checkRows) {
            if (!r?.avatar_id || !r?.item_id) continue;
            if (!isItemOwnedByAvatar(r.item_id, r.avatar_id)) {
              stalePairs.add(`${r.avatar_id}\0${r.item_id}`);
            }
          }
          if (stalePairs.size > 0) {
            this._runAtomic(() => {
              for (const key of stalePairs) {
                const sep = key.indexOf("\0");
                const avId = key.slice(0, sep);
                const itemId = key.slice(sep + 1);
                this.sql.exec(
                  "DELETE FROM account_inventory WHERE avatar_id = ? AND item_id = ?",
                  avId,
                  itemId,
                );
                this.sql.exec(
                  "DELETE FROM account_gear_enhancements WHERE avatar_id = ? AND item_id = ?",
                  avId,
                  itemId,
                );
                this.sql.exec(
                  "DELETE FROM account_character_gear WHERE avatar_id = ? AND item_id = ?",
                  avId,
                  itemId,
                );
              }
            });
          }
        } catch {}

        this.schemaReady = true;
      } catch (err) {
        this.schemaReady = false;
        this._schemaPromise = null;
        throw err;
      }
    })();
    return this._schemaPromise;
  }

  _runAtomic(fn) {
    let started = false;
    if (this._supportsSqlBegin !== false) {
      try {
        this.sql.exec("BEGIN");
        this._supportsSqlBegin = true;
        started = true;
      } catch {
        this._supportsSqlBegin = false;
        started = false;
      }
    }
    if (!started) {
      return fn();
    }
    let result;
    try {
      result = fn();
    } catch (err) {
      try {
        this.sql.exec("ROLLBACK");
      } catch {}
      throw err;
    }
    if (result && typeof result.then === "function") {
      return result.then(
        (resolved) => {
          this.sql.exec("COMMIT");
          return resolved;
        },
        (err) => {
          try {
            this.sql.exec("ROLLBACK");
          } catch {}
          throw err;
        },
      );
    }
    this.sql.exec("COMMIT");
    return result;
  }

  _firstRow(cursor) {
    if (!cursor) return null;
    if (typeof cursor.toArray === "function") {
      const rows = cursor.toArray();
      return rows[0] || null;
    }
    if (typeof cursor.one === "function") {
      try {
        return cursor.one();
      } catch {
        return null;
      }
    }
    for (const row of cursor) return row;
    return null;
  }

  _allRows(cursor) {
    if (!cursor) return [];
    if (typeof cursor.toArray === "function") return cursor.toArray();
    return [...cursor];
  }

  _upsertCharacters(accountId, characters, now = this.now()) {
    for (const char of characters) {
      this.sql.exec(
        `INSERT INTO account_characters (
          account_id, avatar_id, level, exp, coins, unlocked, unlocked_via, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(account_id, avatar_id) DO UPDATE SET
          level = excluded.level,
          exp = excluded.exp,
          coins = excluded.coins,
          unlocked = excluded.unlocked,
          unlocked_via = excluded.unlocked_via,
          updated_at = excluded.updated_at`,
        accountId,
        char.avatarId,
        char.level,
        char.exp,
        Math.max(0, Math.floor(Number(char.coins) || 0)),
        char.unlocked ? 1 : 0,
        char.unlockedVia || "level",
        now,
      );
    }
  }

  _ensureAccountCharacters(accountRow, now = this.now()) {
    const existingRows = this._allRows(
      this.sql.exec(
        "SELECT avatar_id, level, exp, coins, unlocked, unlocked_via, updated_at FROM account_characters WHERE account_id = ?",
        accountRow.id,
      ),
    );
    const normalized = buildAccountCharacters({
      selectedAvatar: accountRow.selected_avatar,
      legacyLevel: accountRow.level,
      legacyExp: accountRow.exp,
      legacyCoins: accountRow.coins,
      existing: existingRows.length > 0 ? existingRows : null,
      isMigration: existingRows.length === 0,
    });

    if (existingRows.length < normalized.length) {
      this._upsertCharacters(accountRow.id, normalized, now);
    } else {
      const byId = new Map(existingRows.map((r) => [r.avatar_id, r]));
      const needsSync = normalized.filter((c) => {
        const r = byId.get(c.avatarId);
        return (
          !r ||
          Boolean(r.unlocked) !== Boolean(c.unlocked) ||
          Number(r.coins ?? 0) !== Number(c.coins ?? 0)
        );
      });
      if (needsSync.length > 0) {
        this._upsertCharacters(accountRow.id, needsSync, now);
      }
    }
    return normalized;
  }

  async createGuestAccount({ name, selectedAvatar, now = this.now() } = {}) {
    await this.ensureSchema();
    const cleanName = cleanPlayerName(name);
    if (!cleanName) {
      return { error: "NAME", message: "Hãy nhập tên từ 1 đến 18 ký tự." };
    }
    const avatarId = selectedAvatar ? cleanAvatarId(selectedAvatar) : DEFAULT_AVATAR_ID;

    let restoreCode = "";
    let restoreLookup = "";
    for (let attempt = 0; attempt < 5; attempt++) {
      const candidate = generateRestoreCode();
      const lookup = await computeRestoreLookup(candidate, this.pepper);
      const existing = this._firstRow(
        this.sql.exec(
          "SELECT id FROM accounts WHERE restore_lookup = ? LIMIT 1",
          lookup,
        ),
      );
      if (!existing) {
        restoreCode = candidate;
        restoreLookup = lookup;
        break;
      }
    }
    if (!restoreCode) {
      throw new Error("Could not allocate unique restore code");
    }

    const id = makeAccountId();
    const sessionToken = generateSessionToken();
    const sessionTokenHash = await computeSessionTokenHash(sessionToken);

    this.sql.exec(
      `INSERT INTO accounts (
        id, restore_lookup, session_token_hash, name,
        exp, level, coins, selected_avatar,
        equipped_json, visited_landmarks_json, last_pose_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      restoreLookup,
      sessionTokenHash,
      cleanName,
      0,
      1,
      0,
      avatarId,
      "{}",
      "[]",
      "null",
      now,
      now,
    );

    const characters = buildAccountCharacters({
      selectedAvatar: avatarId,
      legacyLevel: 1,
      legacyExp: 0,
      existing: null,
      isMigration: false,
    });
    this._upsertCharacters(id, characters, now);
    const loadouts = this._ensureAccountLoadouts(id, characters, now);
    const equippedGearByAvatar = this._ensureAccountGear(id, characters, {});
    const quickSlotsByAvatar = this._ensureAccountQuickSlots(id, characters);
    const inventoryByAvatar = sanitizeInventoryByAvatar({}, {
      characters,
      fallbackAvatarId: avatarId,
      updatedAt: now,
    });
    const gearEnhancementsByAvatar = this._ensureAccountGearEnhancements(id, characters, inventoryByAvatar);

    const created = this._firstRow(
      this.sql.exec("SELECT * FROM accounts WHERE id = ? LIMIT 1", id),
    );
    const talentResetState = sanitizeTalentResetState(null, now);

    return {
      account: toPublicAccount(created, characters, {
        talentsByAvatar: {},
        talentResetState,
        bossKills: 0,
        gearEnhancementsByAvatar,
      }),
      sessionToken,
      restoreCode: formatRestoreCode(restoreCode),
      inventory: [],
      inventoryByAvatar,
      skills: [],
      characters,
      loadouts,
      equippedGearByAvatar,
      gearEnhancementsByAvatar,
      quickSlotsByAvatar,
      bossKills: 0,
      talentsByAvatar: {},
      talentResetState,
    };
  }

  _upsertLoadout(accountId, avatarId, loadout, now = this.now()) {
    this.sql.exec(
      `INSERT INTO account_loadouts (account_id, avatar_id, loadout_json, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(account_id, avatar_id) DO UPDATE SET
         loadout_json = excluded.loadout_json,
         updated_at = excluded.updated_at`,
      accountId,
      avatarId,
      JSON.stringify(loadout || {}),
      now,
    );
  }

  _ensureAccountLoadouts(accountId, characters, now = this.now()) {
    const rows = this._allRows(
      this.sql.exec(
        "SELECT avatar_id, loadout_json FROM account_loadouts WHERE account_id = ?",
        accountId,
      ),
    );
    const raw = {};
    for (const r of rows) {
      try {
        raw[r.avatar_id] = JSON.parse(r.loadout_json || "{}");
      } catch {
        raw[r.avatar_id] = null;
      }
    }
    const unlockedAvatars = characters.filter((c) => c.unlocked).map((c) => c.avatarId);
    const sanitized = sanitizeAccountLoadouts(raw, { characters, unlockedAvatars });
    const rowMap = new Map(rows.map((r) => [r.avatar_id, raw[r.avatar_id]]));
    for (const [avId, loadout] of Object.entries(sanitized)) {
      const prev = rowMap.get(avId);
      if (!prev || JSON.stringify(prev) !== JSON.stringify(loadout)) {
        this._upsertLoadout(accountId, avId, loadout, now);
      }
    }
    return sanitized;
  }

  _saveCharacterInventory(accountId, avatarId, inventoryList, now = this.now()) {
    const avId = cleanAvatarId(avatarId || DEFAULT_AVATAR_ID);
    const clean = sanitizeAccountInventory(inventoryList, now, { avatarId: avId });
    this.sql.exec(
      "DELETE FROM account_inventory WHERE account_id = ? AND avatar_id = ?",
      accountId,
      avId,
    );
    for (const row of clean) {
      if (row.qty <= 0) continue;
      this.sql.exec(
        `INSERT INTO account_inventory (account_id, avatar_id, item_id, qty, unlocked, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        accountId,
        avId,
        row.itemId,
        row.qty,
        row.unlocked ? 1 : 0,
        now,
      );
    }
    return clean;
  }

  _saveAllAccountInventory(accountId, inventoryByAvatar = {}, now = this.now()) {
    const cleanMap = sanitizeInventoryByAvatar(inventoryByAvatar, { updatedAt: now });
    this.sql.exec("DELETE FROM account_inventory WHERE account_id = ?", accountId);
    for (const [avId, list] of Object.entries(cleanMap)) {
      for (const row of list || []) {
        if (row.qty <= 0) continue;
        this.sql.exec(
          `INSERT INTO account_inventory (account_id, avatar_id, item_id, qty, unlocked, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          accountId,
          cleanAvatarId(avId),
          row.itemId,
          row.qty,
          row.unlocked ? 1 : 0,
          now,
        );
      }
    }
    return cleanMap;
  }

  _ensureAccountInventoryByAvatar(
    accountId,
    characters = [],
    fallbackAvatarId = DEFAULT_AVATAR_ID,
  ) {
    const inventoryRows = this._allRows(
      this.sql.exec(
        "SELECT avatar_id, item_id, qty, unlocked, updated_at FROM account_inventory WHERE account_id = ?",
        accountId,
      ),
    );
    const rawMap = {};
    for (const r of inventoryRows) {
      if (!r?.item_id) continue;
      const avId = cleanAvatarId(r.avatar_id || fallbackAvatarId);
      rawMap[avId] ||= [];
      rawMap[avId].push({
        itemId: r.item_id,
        qty: Number(r.qty) || 0,
        unlocked: Boolean(r.unlocked),
        updatedAt: Number(r.updated_at) || 0,
      });
    }
    return sanitizeInventoryByAvatar(rawMap, {
      characters,
      fallbackAvatarId: cleanAvatarId(fallbackAvatarId || DEFAULT_AVATAR_ID),
    });
  }

  _saveCharacterGearSlot(accountId, avatarId, slot, itemId, now = this.now()) {
    if (!itemId) {
      this.sql.exec(
        "DELETE FROM account_character_gear WHERE account_id = ? AND avatar_id = ? AND slot = ?",
        accountId,
        avatarId,
        slot,
      );
      return;
    }
    this.sql.exec(
      `INSERT INTO account_character_gear (account_id, avatar_id, slot, item_id, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(account_id, avatar_id, slot) DO UPDATE SET
         item_id = excluded.item_id,
         updated_at = excluded.updated_at`,
      accountId,
      avatarId,
      slot,
      itemId,
      now,
    );
  }

  _ensureAccountGear(accountId, characters, inventoryByAvatar = {}) {
    const rows = this._allRows(
      this.sql.exec(
        "SELECT avatar_id, slot, item_id FROM account_character_gear WHERE account_id = ?",
        accountId,
      ),
    );
    const rawByAvatar = {};
    for (const r of rows) {
      if (!r?.avatar_id || !r?.slot) continue;
      rawByAvatar[r.avatar_id] ||= {};
      rawByAvatar[r.avatar_id][r.slot] = r.item_id;
    }
    const isLegacyList = Array.isArray(inventoryByAvatar);
    const legacyMap = isLegacyList ? inventoryListToMap(inventoryByAvatar) : null;
    const out = {};
    for (const c of characters) {
      const avId = cleanAvatarId(c.avatarId);
      const classId = getClassArchetypeForAvatar(avId).id;
      const inventoryMap = isLegacyList
        ? legacyMap
        : inventoryListToMap(inventoryByAvatar?.[avId] || []);
      out[avId] = sanitizeCharacterGear(rawByAvatar[avId], {
        inventoryMap,
        characterLevel: c.level || 1,
        classId,
        avatarId: avId,
      });
    }
    return out;
  }

  _ensureAccountGearEnhancements(accountId, characters = [], inventoryByAvatar = {}) {
    const rows = this._allRows(
      this.sql.exec(
        "SELECT avatar_id, item_id, enhance_level FROM account_gear_enhancements WHERE account_id = ?",
        accountId,
      ),
    );
    const rawMap = {};
    for (const r of rows) {
      if (!r?.avatar_id || !r?.item_id) continue;
      rawMap[r.avatar_id] ||= {};
      rawMap[r.avatar_id][r.item_id] = Number(r.enhance_level) || 0;
    }
    return sanitizeGearEnhancementsMap(rawMap, {
      characters,
      inventoryByAvatar,
    });
  }

  _saveCharacterGearEnhancements(accountId, avatarId, mapForAvatar = {}, inventoryList = null, now = this.now()) {
    const avId = cleanAvatarId(avatarId || DEFAULT_AVATAR_ID);
    const inventoryMap = Array.isArray(inventoryList) ? inventoryListToMap(inventoryList) : undefined;
    const clean = sanitizeCharacterGearEnhancements(mapForAvatar, {
      ...(inventoryMap ? { inventoryMap } : {}),
    });
    this.sql.exec(
      "DELETE FROM account_gear_enhancements WHERE account_id = ? AND avatar_id = ?",
      accountId,
      avId,
    );
    for (const [itemId, level] of Object.entries(clean)) {
      if (level <= 0) continue;
      this.sql.exec(
        `INSERT INTO account_gear_enhancements (account_id, avatar_id, item_id, enhance_level, updated_at)
         VALUES (?, ?, ?, ?, ?)`,
        accountId,
        avId,
        itemId,
        level,
        now,
      );
    }
    return clean;
  }

  _saveAllAccountGearEnhancements(accountId, gearEnhancementsByAvatar = {}, characters = [], inventoryByAvatar = null, now = this.now()) {
    const cleanMap = sanitizeGearEnhancementsMap(gearEnhancementsByAvatar, {
      characters,
      ...(inventoryByAvatar ? { inventoryByAvatar } : {}),
    });
    this.sql.exec("DELETE FROM account_gear_enhancements WHERE account_id = ?", accountId);
    for (const [avId, enhMap] of Object.entries(cleanMap)) {
      for (const [itemId, level] of Object.entries(enhMap || {})) {
        if (level <= 0) continue;
        this.sql.exec(
          `INSERT INTO account_gear_enhancements (account_id, avatar_id, item_id, enhance_level, updated_at)
           VALUES (?, ?, ?, ?, ?)`,
          accountId,
          cleanAvatarId(avId),
          itemId,
          level,
          now,
        );
      }
    }
    return cleanMap;
  }

  _ensureAccountQuickSlots(accountId, characters) {
    const rows = this._allRows(
      this.sql.exec(
        "SELECT avatar_id, quick_slots_json FROM account_characters WHERE account_id = ?",
        accountId,
      ),
    );
    const rawMap = {};
    for (const r of rows) {
      if (!r?.avatar_id) continue;
      try {
        const parsed = JSON.parse(r.quick_slots_json || "[]");
        if (Array.isArray(parsed) && parsed.length > 0) {
          rawMap[r.avatar_id] = parsed;
        }
      } catch {}
    }
    return sanitizeAccountQuickSlotsMap(rawMap, characters);
  }

  _ensureAccountTalents(accountId) {
    const rows = this._allRows(
      this.sql.exec(
        "SELECT avatar_id, talent_id, rank FROM account_talents WHERE account_id = ?",
        accountId,
      ),
    );
    const raw = {};
    for (const r of rows) {
      if (!r?.avatar_id || !r?.talent_id) continue;
      raw[r.avatar_id] ||= {};
      raw[r.avatar_id][r.talent_id] = Number(r.rank) || 0;
    }
    return sanitizeTalentsByAvatar(raw);
  }

  _saveAllAccountTalents(accountId, talentsByAvatar, now = this.now()) {
    const clean = sanitizeTalentsByAvatar(talentsByAvatar);
    this.sql.exec("DELETE FROM account_talents WHERE account_id = ?", accountId);
    for (const [avId, allocs] of Object.entries(clean)) {
      for (const [talentId, rank] of Object.entries(allocs || {})) {
        if (rank <= 0) continue;
        this.sql.exec(
          `INSERT INTO account_talents (account_id, avatar_id, talent_id, rank, updated_at)
           VALUES (?, ?, ?, ?, ?)`,
          accountId,
          avId,
          talentId,
          rank,
          now,
        );
      }
    }
    return clean;
  }

  async _loadRelations(accountRow) {
    const accountId = typeof accountRow === "string" ? accountRow : accountRow.id;
    const selectedAvatar = cleanAvatarId(
      typeof accountRow === "object" && accountRow
        ? accountRow.selected_avatar
        : DEFAULT_AVATAR_ID,
    );
    const skillRows = this._allRows(
      this.sql.exec(
        "SELECT skill_id, skill_level, slot, updated_at FROM account_skills WHERE account_id = ?",
        accountId,
      ),
    );
    const characters =
      typeof accountRow === "object" && accountRow
        ? this._ensureAccountCharacters(accountRow)
        : [];
    const loadouts = this._ensureAccountLoadouts(accountId, characters);
    const inventoryByAvatar = this._ensureAccountInventoryByAvatar(
      accountId,
      characters,
      selectedAvatar,
    );
    const inventory = structuredClone(inventoryByAvatar[selectedAvatar] || []);
    const equippedGearByAvatar = this._ensureAccountGear(
      accountId,
      characters,
      inventoryByAvatar,
    );
    const gearEnhancementsByAvatar = this._ensureAccountGearEnhancements(
      accountId,
      characters,
      inventoryByAvatar,
    );
    const quickSlotsByAvatar = this._ensureAccountQuickSlots(accountId, characters);
    const talentsByAvatar = this._ensureAccountTalents(accountId);
    const talentResetState = sanitizeTalentResetState(
      typeof accountRow === "object" && accountRow
        ? safeParseJsonAnyObject(accountRow.talent_reset_json)
        : null,
      this.now(),
    );
    const bossKills =
      typeof accountRow === "object" && accountRow
        ? Math.max(0, Math.floor(Number(accountRow.boss_kills) || 0))
        : 0;
    return {
      inventory,
      inventoryByAvatar,
      skills: skillRows.map((r) => ({
        skillId: r.skill_id,
        skillLevel: Number(r.skill_level) || 1,
        slot: r.slot,
      })),
      characters,
      loadouts,
      equippedGearByAvatar,
      gearEnhancementsByAvatar,
      quickSlotsByAvatar,
      talentsByAvatar,
      talentResetState,
      bossKills,
    };
  }

  async peekRestoreByCode({ restoreCode } = {}) {
    await this.ensureSchema();
    const normalized = normalizeRestoreCode(restoreCode);
    if (!normalized) {
      return {
        error: "INVALID_CODE",
        message: "Mã khôi phục phải gồm đúng 10 ký tự hợp lệ.",
      };
    }
    const lookup = await computeRestoreLookup(normalized, this.pepper);
    const row = this._firstRow(
      this.sql.exec(
        "SELECT * FROM accounts WHERE restore_lookup = ? LIMIT 1",
        lookup,
      ),
    );
    if (!row) {
      return {
        error: "NOT_FOUND",
        message: "Không tìm thấy tài khoản với mã khôi phục này.",
      };
    }
    const characters = this._ensureAccountCharacters(row);
    return {
      account: toPublicAccount(row, characters),
      characters,
    };
  }

  async restoreByCode({ restoreCode, now = this.now() } = {}) {
    await this.ensureSchema();
    const normalized = normalizeRestoreCode(restoreCode);
    if (!normalized) {
      return {
        error: "INVALID_CODE",
        message: "Mã khôi phục phải gồm đúng 10 ký tự hợp lệ.",
      };
    }
    const lookup = await computeRestoreLookup(normalized, this.pepper);
    const row = this._firstRow(
      this.sql.exec(
        "SELECT * FROM accounts WHERE restore_lookup = ? LIMIT 1",
        lookup,
      ),
    );
    if (!row) {
      return {
        error: "NOT_FOUND",
        message: "Không tìm thấy tài khoản với mã khôi phục này.",
      };
    }

    const nextToken = generateSessionToken();
    const nextTokenHash = await computeSessionTokenHash(nextToken);
    this.sql.exec(
      "UPDATE accounts SET session_token_hash = ?, updated_at = ? WHERE id = ?",
      nextTokenHash,
      now,
      row.id,
    );
    const updatedRow = { ...row, updated_at: now };
    const rel = await this._loadRelations(updatedRow);

    return {
      account: toPublicAccount(updatedRow, rel.characters, {
        talentsByAvatar: rel.talentsByAvatar,
        talentResetState: rel.talentResetState,
        bossKills: rel.bossKills,
        gearEnhancementsByAvatar: rel.gearEnhancementsByAvatar,
      }),
      sessionToken: nextToken,
      inventory: rel.inventory,
      inventoryByAvatar: rel.inventoryByAvatar,
      skills: rel.skills,
      characters: rel.characters,
      loadouts: rel.loadouts,
      equippedGearByAvatar: rel.equippedGearByAvatar,
      gearEnhancementsByAvatar: rel.gearEnhancementsByAvatar,
      quickSlotsByAvatar: rel.quickSlotsByAvatar,
      bossKills: rel.bossKills,
      talentsByAvatar: rel.talentsByAvatar,
      talentResetState: rel.talentResetState,
    };
  }

  async getBySessionToken({ sessionToken } = {}) {
    await this.ensureSchema();
    if (!isValidSessionToken(sessionToken)) return null;
    const tokenHash = await computeSessionTokenHash(sessionToken);
    const row = this._firstRow(
      this.sql.exec(
        "SELECT * FROM accounts WHERE session_token_hash = ? LIMIT 1",
        tokenHash,
      ),
    );
    if (!row) return null;
    const rel = await this._loadRelations(row);
    return {
      account: toPublicAccount(row, rel.characters, {
        talentsByAvatar: rel.talentsByAvatar,
        talentResetState: rel.talentResetState,
        bossKills: rel.bossKills,
        gearEnhancementsByAvatar: rel.gearEnhancementsByAvatar,
      }),
      inventory: rel.inventory,
      inventoryByAvatar: rel.inventoryByAvatar,
      skills: rel.skills,
      characters: rel.characters,
      loadouts: rel.loadouts,
      equippedGearByAvatar: rel.equippedGearByAvatar,
      gearEnhancementsByAvatar: rel.gearEnhancementsByAvatar,
      quickSlotsByAvatar: rel.quickSlotsByAvatar,
      bossKills: rel.bossKills,
      talentsByAvatar: rel.talentsByAvatar,
      talentResetState: rel.talentResetState,
    };
  }

  async rotateRestoreCode({ sessionToken, now = this.now() } = {}) {
    await this.ensureSchema();
    if (!isValidSessionToken(sessionToken)) return null;
    const tokenHash = await computeSessionTokenHash(sessionToken);
    const row = this._firstRow(
      this.sql.exec(
        "SELECT * FROM accounts WHERE session_token_hash = ? LIMIT 1",
        tokenHash,
      ),
    );
    if (!row) return null;

    let nextCode = "";
    let nextLookup = "";
    for (let attempt = 0; attempt < 5; attempt++) {
      const candidate = generateRestoreCode();
      const lookup = await computeRestoreLookup(candidate, this.pepper);
      const existing = this._firstRow(
        this.sql.exec(
          "SELECT id FROM accounts WHERE restore_lookup = ? LIMIT 1",
          lookup,
        ),
      );
      if (!existing) {
        nextCode = candidate;
        nextLookup = lookup;
        break;
      }
    }
    if (!nextCode) throw new Error("Could not rotate restore code");

    this.sql.exec(
      "UPDATE accounts SET restore_lookup = ?, updated_at = ? WHERE id = ?",
      nextLookup,
      now,
      row.id,
    );

    const characters = this._ensureAccountCharacters(row, now);
    return {
      restoreCode: formatRestoreCode(nextCode),
      account: toPublicAccount({ ...row, updated_at: now }, characters),
    };
  }

  async updateCharacter({ sessionToken, selectedAvatar, name, now = this.now() } = {}) {
    await this.ensureSchema();
    if (!isValidSessionToken(sessionToken)) return null;
    const tokenHash = await computeSessionTokenHash(sessionToken);
    const initialRow = this._firstRow(
      this.sql.exec(
        "SELECT * FROM accounts WHERE session_token_hash = ? LIMIT 1",
        tokenHash,
      ),
    );
    if (!initialRow) return null;
    return this._withAccountLock(initialRow.id, async () => {
      const row =
        this._firstRow(
          this.sql.exec("SELECT * FROM accounts WHERE id = ? LIMIT 1", initialRow.id),
        ) || initialRow;
      const nextAvatar =
        typeof selectedAvatar === "string"
          ? cleanAvatarId(selectedAvatar)
          : cleanAvatarId(row.selected_avatar);
      const nextName =
        typeof name === "string" && cleanPlayerName(name)
          ? cleanPlayerName(name)
          : row.name;
      const characters = this._ensureAccountCharacters(row, now);
      const activeChar = characters.find((c) => c.avatarId === nextAvatar);
      const nextLevel = activeChar ? activeChar.level : Number(row.level) || 1;
      const nextExp = activeChar ? activeChar.exp : Number(row.exp) || 0;
      const nextCoins = activeChar ? activeChar.coins : Number(row.coins) || 0;

      this.sql.exec(
        "UPDATE accounts SET selected_avatar = ?, name = ?, level = ?, exp = ?, coins = ?, updated_at = ? WHERE id = ?",
        nextAvatar,
        nextName,
        nextLevel,
        nextExp,
        nextCoins,
        now,
        row.id,
      );
      const updatedRow = {
        ...row,
        selected_avatar: nextAvatar,
        name: nextName,
        level: nextLevel,
        exp: nextExp,
        coins: nextCoins,
        updated_at: now,
      };
      const loadouts = this._ensureAccountLoadouts(row.id, characters, now);
      const inventoryByAvatar = this._ensureAccountInventoryByAvatar(
        row.id,
        characters,
        nextAvatar,
      );
      const equippedGearByAvatar = this._ensureAccountGear(
        row.id,
        characters,
        inventoryByAvatar,
      );
      const gearEnhancementsByAvatar = this._ensureAccountGearEnhancements(
        row.id,
        characters,
        inventoryByAvatar,
      );
      const quickSlotsByAvatar = this._ensureAccountQuickSlots(row.id, characters);
      return {
        account: toPublicAccount(updatedRow, characters, { gearEnhancementsByAvatar }),
        characters,
        loadouts,
        inventory: structuredClone(inventoryByAvatar[nextAvatar] || []),
        inventoryByAvatar,
        equippedGearByAvatar,
        gearEnhancementsByAvatar,
        quickSlotsByAvatar,
      };
    });
  }

  async unlockAvatar({
    sessionToken,
    avatarId,
    coinsOverride = null,
    maxLevelOverride = null,
    now = this.now(),
  } = {}) {
    await this.ensureSchema();
    if (!isValidSessionToken(sessionToken)) {
      return {
        error: "UNAUTHORIZED",
        status: 401,
        message: "Phiên đăng nhập không hợp lệ.",
      };
    }
    const tokenHash = await computeSessionTokenHash(sessionToken);
    const initialRow = this._firstRow(
      this.sql.exec(
        "SELECT * FROM accounts WHERE session_token_hash = ? LIMIT 1",
        tokenHash,
      ),
    );
    if (!initialRow) {
      return {
        error: "UNAUTHORIZED",
        status: 401,
        message: "Phiên đăng nhập không hợp lệ.",
      };
    }
    if (typeof avatarId !== "string" || !VALID_AVATAR_IDS.has(avatarId)) {
      return {
        error: "INVALID_AVATAR",
        status: 400,
        message: "Mã nhân vật không hợp lệ.",
      };
    }
    return this._withAccountLock(initialRow.id, async () => {
      const row =
        this._firstRow(
          this.sql.exec("SELECT * FROM accounts WHERE id = ? LIMIT 1", initialRow.id),
        ) || initialRow;
      let characters = this._ensureAccountCharacters(row, now);
      const activeId = cleanAvatarId(row.selected_avatar);
      if (Number.isFinite(coinsOverride)) {
        const safeOv = Math.max(0, Math.floor(coinsOverride));
        characters = characters.map((c) =>
          c.avatarId === activeId ? { ...c, coins: safeOv } : c,
        );
      }
      const activeChar = characters.find((c) => c.avatarId === activeId);
      const effectiveCoins = Number.isFinite(coinsOverride)
        ? Math.max(0, Math.floor(coinsOverride))
        : Math.max(0, Math.floor(Number(activeChar ? activeChar.coins : row.coins) || 0));
      const maxLvl = Number.isFinite(maxLevelOverride)
        ? Math.max(1, Math.floor(maxLevelOverride))
        : Math.max(1, Math.floor(Number(row.level) || 1));

      if (
        isAvatarUnlockedForAccount(avatarId, {
          characters,
          level: maxLvl,
        })
      ) {
        return {
          error: "ALREADY_UNLOCKED",
          status: 400,
          message: "Nhân vật này đã được mở khóa rồi.",
        };
      }

      const cost = getAvatarUnlockCost(avatarId);
      if (effectiveCoins < cost) {
        return {
          error: "INSUFFICIENT_COINS",
          status: 400,
          message: `Cần ${cost} Xu để mở khóa sớm (bạn hiện có ${effectiveCoins} Xu).`,
        };
      }
      const nextCoins = effectiveCoins - cost;
      const nextVia = cost > 0 ? "coins" : "level";
      characters = characters.map((c) => {
        const cCoins = c.avatarId === activeId ? nextCoins : c.coins;
        if (c.avatarId === avatarId) {
          return { ...c, coins: cCoins, unlocked: true, unlockedVia: nextVia };
        }
        return c.avatarId === activeId ? { ...c, coins: cCoins } : c;
      });
      this._upsertCharacters(row.id, characters, now);
      this.sql.exec(
        "UPDATE accounts SET coins = ?, updated_at = ? WHERE id = ?",
        nextCoins,
        now,
        row.id,
      );
      const loadouts = this._ensureAccountLoadouts(row.id, characters, now);
      const unlockedChar = characters.find((c) => c.avatarId === avatarId);
      const updatedRow = { ...row, coins: nextCoins, updated_at: now };
      return {
        account: toPublicAccount(updatedRow, characters),
        character: unlockedChar ? { ...unlockedChar } : null,
        characters,
        loadouts,
        cost,
      };
    });
  }

  async upgradeSkill({
    sessionToken,
    skillId,
    coinsOverride = null,
    levelOverride = null,
    characterLevelsOverride = null,
    maxLevelOverride = null,
    now = this.now(),
  } = {}) {
    await this.ensureSchema();
    if (!isValidSessionToken(sessionToken)) {
      return {
        error: "UNAUTHORIZED",
        status: 401,
        message: "Phiên đăng nhập không hợp lệ.",
      };
    }
    const tokenHash = await computeSessionTokenHash(sessionToken);
    const initialRow = this._firstRow(
      this.sql.exec(
        "SELECT * FROM accounts WHERE session_token_hash = ? LIMIT 1",
        tokenHash,
      ),
    );
    if (!initialRow) {
      return {
        error: "UNAUTHORIZED",
        status: 401,
        message: "Phiên đăng nhập không hợp lệ.",
      };
    }
    const def = getSkillDefinition(skillId);
    if (!def) {
      return {
        error: "INVALID_SKILL",
        status: 400,
        message: "Mã kỹ năng không hợp lệ.",
      };
    }

    return this._withAccountLock(initialRow.id, async () => {
      const row =
        this._firstRow(
          this.sql.exec("SELECT * FROM accounts WHERE id = ? LIMIT 1", initialRow.id),
        ) || initialRow;
      let characters = this._ensureAccountCharacters(row, now);
      const activeId = cleanAvatarId(row.selected_avatar);
      if (Number.isFinite(coinsOverride)) {
        const safeOv = Math.max(0, Math.floor(coinsOverride));
        characters = characters.map((c) =>
          c.avatarId === activeId ? { ...c, coins: safeOv } : c,
        );
        this._upsertCharacters(row.id, characters, now);
      }
      if (characterLevelsOverride && typeof characterLevelsOverride === "object") {
        const nextChars = characters.map((c) => {
          const ov = Number(characterLevelsOverride[c.avatarId]);
          return Number.isFinite(ov) && ov > c.level ? { ...c, level: Math.floor(ov) } : c;
        });
        characters = buildAccountCharacters({
          selectedAvatar: activeId,
          existing: nextChars,
        });
        this._upsertCharacters(row.id, characters, now);
      } else if (Number.isFinite(levelOverride)) {
        const safeLvl = Math.max(1, Math.floor(levelOverride));
        const nextChars = characters.map((c) =>
          c.avatarId === activeId && safeLvl > c.level
            ? { ...c, level: safeLvl }
            : c,
        );
        characters = buildAccountCharacters({
          selectedAvatar: activeId,
          existing: nextChars,
        });
        this._upsertCharacters(row.id, characters, now);
      }

      const activeChar = characters.find((c) => c.avatarId === activeId);
      const effectiveActiveLevel = activeChar
        ? activeChar.level
        : Math.max(1, Math.floor(Number(row.level) || 1));

      const maxCharLvl = characters.reduce((m, c) => Math.max(m, Number(c.level) || 1), 1);
      const unlockCheckLevel = Math.max(
        maxCharLvl,
        Number.isFinite(maxLevelOverride) ? Math.floor(maxLevelOverride) : 1,
        effectiveActiveLevel,
      );
      const avatarUnlocked = isAvatarUnlockedForAccount(def.avatarId, {
        characters,
        level: unlockCheckLevel,
      });
      const targetChar = characters.find((c) => c.avatarId === def.avatarId);
      const charLevel = targetChar
        ? Math.max(1, Math.floor(Number(targetChar.level) || 1))
        : 1;

      const existingRow = this._firstRow(
        this.sql.exec(
          "SELECT skill_level FROM account_skills WHERE account_id = ? AND skill_id = ? LIMIT 1",
          row.id,
          def.id,
        ),
      );
      const currentRank = existingRow
        ? clampSkillRank(existingRow.skill_level)
        : SKILL_MIN_RANK;
      const effectiveCoins = Math.max(
        0,
        Math.floor(Number(targetChar ? targetChar.coins : row.coins) || 0),
      );

      const check = canUpgradeSkill({
        def,
        currentRank,
        characterLevel: charLevel,
        avatarUnlocked,
        coins: effectiveCoins,
      });
      if (!check.ok) {
        return {
          error: check.error,
          status: 400,
          message: check.message,
          requiredLevel: check.requiredLevel,
          unlockLevel: check.unlockLevel,
          nextRank: check.nextRank,
        };
      }

      const nextTargetCoins = effectiveCoins - check.cost;
      characters = characters.map((c) =>
        c.avatarId === def.avatarId ? { ...c, coins: nextTargetCoins } : c,
      );
      this._upsertCharacters(row.id, characters, now);
      const nextActiveCoins =
        def.avatarId === activeId
          ? nextTargetCoins
          : Math.max(0, Math.floor(Number(activeChar ? activeChar.coins : row.coins) || 0));
      this.sql.exec(
        "UPDATE accounts SET coins = ?, level = ?, updated_at = ? WHERE id = ?",
        nextActiveCoins,
        effectiveActiveLevel,
        now,
        row.id,
      );
      this.sql.exec(
        `INSERT INTO account_skills (account_id, skill_id, skill_level, slot, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(account_id, skill_id) DO UPDATE SET
           skill_level = excluded.skill_level,
           slot = excluded.slot,
           updated_at = excluded.updated_at`,
        row.id,
        def.id,
        check.nextRank,
        def.slot,
        now,
      );

      const updatedRow = {
        ...row,
        coins: nextActiveCoins,
        level: effectiveActiveLevel,
        updated_at: now,
      };
      const rel = await this._loadRelations(updatedRow);
      const sanitizedSkills = sanitizeSkillsList(rel.skills);
      return {
        account: toPublicAccount(updatedRow, rel.characters),
        skill: {
          skillId: def.id,
          skillLevel: check.nextRank,
          slot: def.slot,
        },
        skills: sanitizedSkills,
        characters: rel.characters,
        loadouts: rel.loadouts,
        cost: check.cost,
      };
    });
  }

  async updateSkillLoadout({
    sessionToken,
    avatarId,
    loadout,
    characterLevelsOverride = null,
    maxLevelOverride = null,
    now = this.now(),
  } = {}) {
    await this.ensureSchema();
    if (!isValidSessionToken(sessionToken)) {
      return {
        error: "UNAUTHORIZED",
        status: 401,
        message: "Phiên đăng nhập không hợp lệ.",
      };
    }
    const tokenHash = await computeSessionTokenHash(sessionToken);
    const initialRow = this._firstRow(
      this.sql.exec(
        "SELECT * FROM accounts WHERE session_token_hash = ? LIMIT 1",
        tokenHash,
      ),
    );
    if (!initialRow) {
      return {
        error: "UNAUTHORIZED",
        status: 401,
        message: "Phiên đăng nhập không hợp lệ.",
      };
    }
    if (typeof avatarId !== "string" || !VALID_AVATAR_IDS.has(avatarId)) {
      return {
        error: "INVALID_AVATAR",
        status: 400,
        message: "Mã nhân vật không hợp lệ.",
      };
    }
    return this._withAccountLock(initialRow.id, async () => {
      const row =
        this._firstRow(
          this.sql.exec("SELECT * FROM accounts WHERE id = ? LIMIT 1", initialRow.id),
        ) || initialRow;
      let characters = this._ensureAccountCharacters(row, now);
      const activeId = cleanAvatarId(row.selected_avatar);
      if (characterLevelsOverride && typeof characterLevelsOverride === "object") {
        const nextChars = characters.map((c) => {
          const ov = Number(characterLevelsOverride[c.avatarId]);
          return Number.isFinite(ov) && ov > c.level ? { ...c, level: Math.floor(ov) } : c;
        });
        characters = buildAccountCharacters({
          selectedAvatar: activeId,
          existing: nextChars,
        });
        this._upsertCharacters(row.id, characters, now);
      }
      const targetChar = characters.find((c) => c.avatarId === avatarId);
      const charLevel = targetChar
        ? Math.max(1, Math.floor(Number(targetChar.level) || 1))
        : 1;
      const unlockCheckLevel = Math.max(
        characters.reduce((m, c) => Math.max(m, Number(c.level) || 1), 1),
        Number.isFinite(maxLevelOverride) ? Math.floor(maxLevelOverride) : 1,
        Number(row.level) || 1,
      );
      const avatarUnlocked = isAvatarUnlockedForAccount(avatarId, {
        characters,
        level: unlockCheckLevel,
      });
      const validation = validateSkillLoadoutUpdate({
        loadout,
        avatarId,
        characterLevel: charLevel,
        avatarUnlocked,
      });
      if (!validation.ok) {
        return {
          error: validation.error,
          status: 400,
          message: validation.message,
          requiredLevel: validation.requiredLevel,
        };
      }
      this._upsertLoadout(row.id, avatarId, validation.loadout, now);
      this.sql.exec("UPDATE accounts SET updated_at = ? WHERE id = ?", now, row.id);
      const updatedRow = { ...row, updated_at: now };
      const loadouts = this._ensureAccountLoadouts(row.id, characters, now);
      return {
        account: toPublicAccount(updatedRow, characters),
        avatarId,
        loadout: structuredClone(validation.loadout),
        loadouts,
        characters,
      };
    });
  }

  async buyItem({
    sessionToken,
    npcId,
    itemId,
    qty = 1,
    avatarId = null,
    coinsOverride = null,
    now = this.now(),
  } = {}) {
    await this.ensureSchema();
    if (!isValidSessionToken(sessionToken)) {
      return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
    }
    const tokenHash = await computeSessionTokenHash(sessionToken);
    const initialRow = this._firstRow(
      this.sql.exec("SELECT * FROM accounts WHERE session_token_hash = ? LIMIT 1", tokenHash),
    );
    if (!initialRow) {
      return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
    }
    const npc = getNpcMerchant(npcId);
    if (!npc) {
      return { error: "INVALID_NPC", status: 400, message: "Cửa hàng NPC không tồn tại." };
    }
    const def = getItemDefinition(itemId);
    if (!def) {
      return { error: "INVALID_ITEM", status: 400, message: "Mã vật phẩm không hợp lệ." };
    }
    if (!canNpcSellItem(npc, def.id) || def.buyPrice <= 0) {
      return { error: "NOT_SOLD_BY_NPC", status: 400, message: "Cửa hàng này không bán vật phẩm đã chọn." };
    }
    const cleanQty = Math.floor(Number(qty));
    if (!Number.isFinite(cleanQty) || cleanQty < 1 || cleanQty > 50) {
      return { error: "INVALID_QTY", status: 400, message: "Số lượng mua phải từ 1 đến 50." };
    }
    if (avatarId !== null && avatarId !== undefined && (typeof avatarId !== "string" || !VALID_AVATAR_IDS.has(avatarId))) {
      return { error: "INVALID_AVATAR", status: 400, message: "Mã nhân vật không hợp lệ." };
    }
    return this._withAccountLock(initialRow.id, async () => {
      return this._runAtomic(() => {
        const row =
          this._firstRow(this.sql.exec("SELECT * FROM accounts WHERE id = ? LIMIT 1", initialRow.id)) ||
          initialRow;
        let characters = this._ensureAccountCharacters(row, now);
        const activeId = cleanAvatarId(row.selected_avatar);
        const targetId = avatarId ? cleanAvatarId(avatarId) : activeId;
        if (def.category === "equipment" && !isItemOwnedByAvatar(def, targetId)) {
          const mismatch = canCharacterEquipItem(def, {
            avatarId: targetId,
            characterLevel: 99,
            classId: getClassArchetypeForAvatar(targetId).id,
            unlocked: true,
          });
          return {
            error: mismatch.reason || "AVATAR_MISMATCH",
            status: 400,
            message: mismatch.message || "Trang bị này thuộc về nhân vật khác.",
          };
        }
        const targetChar = characters.find((c) => c.avatarId === targetId);
        const effectiveCoins =
          targetId === activeId && Number.isFinite(coinsOverride)
            ? Math.max(0, Math.floor(coinsOverride))
            : Math.max(0, Math.floor(Number(targetChar ? targetChar.coins : row.coins) || 0));
        const invByAvatar = this._ensureAccountInventoryByAvatar(row.id, characters, activeId);
        const invMap = inventoryListToMap(invByAvatar[targetId] || []);
        const currentQty = invMap[def.id] || 0;
        if (currentQty + cleanQty > def.maxStack) {
          return {
            error: "STACK_LIMIT",
            status: 400,
            message: `Kho đồ chỉ chứa tối đa ${def.maxStack} ${def.shortName || def.name}.`,
          };
        }
        const totalCost = def.buyPrice * cleanQty;
        if (effectiveCoins < totalCost) {
          return {
            error: "INSUFFICIENT_COINS",
            status: 400,
            message: `Cần ${totalCost} Xu để mua (bạn hiện có ${effectiveCoins} Xu).`,
          };
        }
        const nextCoins = effectiveCoins - totalCost;
        characters = characters.map((c) =>
          c.avatarId === targetId ? { ...c, coins: nextCoins } : c,
        );
        this._upsertCharacters(row.id, characters, now);
        invMap[def.id] = currentQty + cleanQty;
        const nextTargetInv = this._saveCharacterInventory(
          row.id,
          targetId,
          inventoryMapToList(invMap, now),
          now,
        );
        invByAvatar[targetId] = nextTargetInv;
        const nextActiveCoins =
          targetId === activeId ? nextCoins : Number(row.coins) || 0;
        if (targetId === activeId) {
          this.sql.exec("UPDATE accounts SET coins = ?, updated_at = ? WHERE id = ?", nextCoins, now, row.id);
        } else {
          this.sql.exec("UPDATE accounts SET updated_at = ? WHERE id = ?", now, row.id);
        }
        const updatedRow = { ...row, coins: nextActiveCoins, updated_at: now };
        const equippedGearByAvatar = this._ensureAccountGear(row.id, characters, invByAvatar);
        const gearEnhancementsByAvatar = this._ensureAccountGearEnhancements(row.id, characters, invByAvatar);
        const quickSlotsByAvatar = this._ensureAccountQuickSlots(row.id, characters);
        return {
          account: toPublicAccount(updatedRow, characters, { gearEnhancementsByAvatar }),
          avatarId: targetId,
          inventory: structuredClone(invByAvatar[activeId] || []),
          inventoryByAvatar: invByAvatar,
          equippedGearByAvatar,
          gearEnhancementsByAvatar,
          quickSlotsByAvatar,
          characters,
          npcId: npc.id,
          item: { ...def },
          qty: cleanQty,
          cost: totalCost,
        };
      });
    });
  }

  async sellItem({
    sessionToken,
    npcId,
    itemId = null,
    qty = 1,
    mode = "single",
    avatarId = null,
    coinsOverride = null,
    now = this.now(),
  } = {}) {
    await this.ensureSchema();
    if (!isValidSessionToken(sessionToken)) {
      return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
    }
    const tokenHash = await computeSessionTokenHash(sessionToken);
    const initialRow = this._firstRow(
      this.sql.exec("SELECT * FROM accounts WHERE session_token_hash = ? LIMIT 1", tokenHash),
    );
    if (!initialRow) {
      return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
    }
    const npc = getNpcMerchant(npcId);
    if (!npc) {
      return { error: "INVALID_NPC", status: 400, message: "Cửa hàng NPC không tồn tại." };
    }
    if (avatarId !== null && avatarId !== undefined && (typeof avatarId !== "string" || !VALID_AVATAR_IDS.has(avatarId))) {
      return { error: "INVALID_AVATAR", status: 400, message: "Mã nhân vật không hợp lệ." };
    }
    return this._withAccountLock(initialRow.id, async () => {
      return this._runAtomic(() => {
        const row =
          this._firstRow(this.sql.exec("SELECT * FROM accounts WHERE id = ? LIMIT 1", initialRow.id)) ||
          initialRow;
        let characters = this._ensureAccountCharacters(row, now);
        const activeId = cleanAvatarId(row.selected_avatar);
        const targetId = avatarId ? cleanAvatarId(avatarId) : activeId;
        const targetChar = characters.find((c) => c.avatarId === targetId);
        const effectiveCoins =
          targetId === activeId && Number.isFinite(coinsOverride)
            ? Math.max(0, Math.floor(coinsOverride))
            : Math.max(0, Math.floor(Number(targetChar ? targetChar.coins : row.coins) || 0));
        const invByAvatar = this._ensureAccountInventoryByAvatar(row.id, characters, activeId);
        const invList = sanitizeAccountInventory(invByAvatar[targetId] || [], 0, {
          avatarId: targetId,
        });
        const invMap = inventoryListToMap(invList);
        const equippedGearByAvatar = this._ensureAccountGear(row.id, characters, invByAvatar);
        const gearEnhancementsByAvatar = this._ensureAccountGearEnhancements(row.id, characters, invByAvatar);
        const soldItems = [];
        let gainedCoins = 0;

        if (mode === "quick-sell-loot") {
          for (const [entryId, entryQty] of Object.entries(invMap)) {
            const def = getItemDefinition(entryId);
            if (!def || def.category !== "loot_material" || def.sellPrice <= 0 || entryQty <= 0) {
              continue;
            }
            gainedCoins += def.sellPrice * entryQty;
            soldItems.push({ itemId: def.id, name: def.name, qty: entryQty, coins: def.sellPrice * entryQty });
            delete invMap[def.id];
          }
          if (soldItems.length === 0) {
            return {
              error: "NOTHING_TO_SELL",
              status: 400,
              message: "Không có chiến lợi phẩm nào trong balo để bán nhanh.",
            };
          }
        } else if (mode === "quick-sell-gear-epic") {
          const plan = computeQuickSellEquipmentPlan(invMap, {
            equippedGear: equippedGearByAvatar[targetId],
            gearEnhancements: gearEnhancementsByAvatar[targetId],
            maxRarityOrder: QUICK_SELL_MAX_EQUIPMENT_RARITY_ORDER,
          });
          if (!plan.soldItems.length || plan.gainedCoins <= 0) {
            return {
              error: "NOTHING_TO_SELL",
              status: 400,
              message: "Không có trang bị chưa mặc từ Sử thi trở về trước để bán nhanh.",
            };
          }
          for (const sold of plan.soldItems) {
            const curQty = invMap[sold.itemId] || 0;
            const nextQty = Math.max(0, curQty - sold.qty);
            if (nextQty > 0) invMap[sold.itemId] = nextQty;
            else delete invMap[sold.itemId];
            soldItems.push(sold);
          }
          gainedCoins += plan.gainedCoins;
        } else {
          const def = getItemDefinition(itemId);
          if (!def) {
            return { error: "INVALID_ITEM", status: 400, message: "Mã vật phẩm không hợp lệ." };
          }
          if (def.sellPrice <= 0) {
            return { error: "CANNOT_SELL", status: 400, message: "Vật phẩm này không thể bán." };
          }
          const cleanQty = Math.floor(Number(qty));
          if (!Number.isFinite(cleanQty) || cleanQty < 1 || cleanQty > 99) {
            return { error: "INVALID_QTY", status: 400, message: "Số lượng bán không hợp lệ." };
          }
          const ownedQty = invMap[def.id] || 0;
          if (ownedQty < cleanQty) {
            return {
              error: "INSUFFICIENT_ITEM",
              status: 400,
              message: `Bạn chỉ có ${ownedQty} ${def.shortName || def.name}.`,
            };
          }
          const equippedCopies = countEquippedCopiesForAvatar(equippedGearByAvatar[targetId], def.id);
          if (ownedQty - cleanQty < equippedCopies) {
            return {
              error: "ITEM_EQUIPPED",
              status: 400,
              message: "Vật phẩm đang được trang bị trên nhân vật, hãy tháo ra trước khi bán.",
            };
          }
          gainedCoins = def.sellPrice * cleanQty;
          const nextQty = ownedQty - cleanQty;
          if (nextQty > 0) invMap[def.id] = nextQty;
          else delete invMap[def.id];
          if (nextQty <= 0 && gearEnhancementsByAvatar[targetId]?.[def.id]) {
            delete gearEnhancementsByAvatar[targetId][def.id];
          }
          soldItems.push({ itemId: def.id, name: def.name, qty: cleanQty, coins: gainedCoins });
        }

        const nextCoins = effectiveCoins + gainedCoins;
        characters = characters.map((c) =>
          c.avatarId === targetId ? { ...c, coins: nextCoins } : c,
        );
        this._upsertCharacters(row.id, characters, now);
        const nextTargetInv = this._saveCharacterInventory(
          row.id,
          targetId,
          inventoryMapToList(invMap, now),
          now,
        );
        invByAvatar[targetId] = nextTargetInv;
        const cleanTargetEnh = this._saveCharacterGearEnhancements(
          row.id,
          targetId,
          gearEnhancementsByAvatar[targetId] || {},
          nextTargetInv,
          now,
        );
        if (Object.keys(cleanTargetEnh).length > 0) {
          gearEnhancementsByAvatar[targetId] = cleanTargetEnh;
        } else {
          delete gearEnhancementsByAvatar[targetId];
        }
        const nextActiveCoins =
          targetId === activeId ? nextCoins : Number(row.coins) || 0;
        if (targetId === activeId) {
          this.sql.exec("UPDATE accounts SET coins = ?, updated_at = ? WHERE id = ?", nextCoins, now, row.id);
        } else {
          this.sql.exec("UPDATE accounts SET updated_at = ? WHERE id = ?", now, row.id);
        }
        const updatedRow = { ...row, coins: nextActiveCoins, updated_at: now };
        const quickSlotsByAvatar = this._ensureAccountQuickSlots(row.id, characters);
        return {
          account: toPublicAccount(updatedRow, characters, { gearEnhancementsByAvatar }),
          avatarId: targetId,
          inventory: structuredClone(invByAvatar[activeId] || []),
          inventoryByAvatar: invByAvatar,
          equippedGearByAvatar,
          gearEnhancementsByAvatar,
          quickSlotsByAvatar,
          characters,
          npcId: npc.id,
          gainedCoins,
          soldItems,
        };
      });
    });
  }

  async equipGear({
    sessionToken,
    avatarId,
    slot,
    itemId = null,
    characterLevelsOverride = null,
    maxLevelOverride = null,
    now = this.now(),
  } = {}) {
    await this.ensureSchema();
    if (!isValidSessionToken(sessionToken)) {
      return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
    }
    const tokenHash = await computeSessionTokenHash(sessionToken);
    const initialRow = this._firstRow(
      this.sql.exec("SELECT * FROM accounts WHERE session_token_hash = ? LIMIT 1", tokenHash),
    );
    if (!initialRow) {
      return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
    }
    if (typeof avatarId !== "string" || !VALID_AVATAR_IDS.has(avatarId)) {
      return { error: "INVALID_AVATAR", status: 400, message: "Mã nhân vật không hợp lệ." };
    }
    if (typeof slot !== "string" || !GEAR_SLOTS.includes(slot)) {
      return { error: "INVALID_SLOT", status: 400, message: "Ô trang bị không hợp lệ." };
    }
    return this._withAccountLock(initialRow.id, async () => {
      return this._runAtomic(() => {
        const row =
          this._firstRow(this.sql.exec("SELECT * FROM accounts WHERE id = ? LIMIT 1", initialRow.id)) ||
          initialRow;
        let characters = this._ensureAccountCharacters(row, now);
        const activeId = cleanAvatarId(row.selected_avatar);
        if (characterLevelsOverride && typeof characterLevelsOverride === "object") {
          const nextChars = characters.map((c) => {
            const ov = Number(characterLevelsOverride[c.avatarId]);
            return Number.isFinite(ov) && ov > c.level ? { ...c, level: Math.floor(ov) } : c;
          });
          characters = buildAccountCharacters({ selectedAvatar: activeId, existing: nextChars });
          this._upsertCharacters(row.id, characters, now);
        }
        const targetChar = characters.find((c) => c.avatarId === avatarId);
        const charLevel = targetChar ? Math.max(1, Math.floor(Number(targetChar.level) || 1)) : 1;
        const unlockCheckLevel = Math.max(
          characters.reduce((m, c) => Math.max(m, Number(c.level) || 1), 1),
          Number.isFinite(maxLevelOverride) ? Math.floor(maxLevelOverride) : 1,
          Number(row.level) || 1,
        );
        if (!isAvatarUnlockedForAccount(avatarId, { characters, level: unlockCheckLevel })) {
          return {
            error: "AVATAR_LOCKED",
            status: 400,
            message: "Cần mở khóa nhân vật trước khi mặc trang bị.",
          };
        }
        const invByAvatar = this._ensureAccountInventoryByAvatar(row.id, characters, activeId);
        const targetInvList = sanitizeAccountInventory(invByAvatar[avatarId] || [], 0, {
          avatarId,
        });
        const invMap = inventoryListToMap(targetInvList);
        const equippedGearByAvatar = this._ensureAccountGear(row.id, characters, invByAvatar);
        const gearEnhancementsByAvatar = this._ensureAccountGearEnhancements(row.id, characters, invByAvatar);
        const nextGearForAvatar = { ...(equippedGearByAvatar[avatarId] || emptyGearLoadout()) };
        let equippedItemId = null;

        if (itemId !== null && itemId !== "") {
          const def = getItemDefinition(itemId);
          if (!def || def.category !== "equipment") {
            return { error: "INVALID_ITEM", status: 400, message: "Trang bị không tồn tại." };
          }
          if (def.slot !== slot) {
            return { error: "WRONG_SLOT", status: 400, message: "Trang bị không đúng loại ô." };
          }
          const classId = getClassArchetypeForAvatar(avatarId).id;
          if (!isItemOwnedByAvatar(def, avatarId)) {
            const mismatch = canCharacterEquipItem(def, {
              avatarId,
              characterLevel: charLevel,
              classId,
              unlocked: true,
            });
            return {
              error: mismatch.reason || "AVATAR_MISMATCH",
              status: 400,
              message: mismatch.message,
            };
          }
          if ((invMap[def.id] || 0) <= 0) {
            return { error: "NOT_OWNED", status: 400, message: "Nhân vật này chưa sở hữu trang bị này." };
          }
          const equipCheck = canCharacterEquipItem(def, {
            avatarId,
            characterLevel: charLevel,
            classId,
            unlocked: true,
          });
          if (!equipCheck.ok) {
            return {
              error: equipCheck.reason || "AVATAR_MISMATCH",
              status: 400,
              requiredLevel: equipCheck.reason === "LEVEL_LOCKED" ? equipCheck.minLevel : undefined,
              message: equipCheck.message,
            };
          }
          equippedItemId = def.id;
        }

        this._saveCharacterGearSlot(row.id, avatarId, slot, equippedItemId, now);
        this.sql.exec("UPDATE accounts SET updated_at = ? WHERE id = ?", now, row.id);
        nextGearForAvatar[slot] = equippedItemId;
        equippedGearByAvatar[avatarId] = nextGearForAvatar;
        const updatedRow = { ...row, updated_at: now };
        const quickSlotsByAvatar = this._ensureAccountQuickSlots(row.id, characters);
        return {
          account: toPublicAccount(updatedRow, characters, { gearEnhancementsByAvatar }),
          avatarId,
          slot,
          itemId: equippedItemId,
          equippedGear: nextGearForAvatar,
          equippedGearByAvatar,
          gearEnhancementsByAvatar,
          quickSlotsByAvatar,
          inventory: structuredClone(invByAvatar[activeId] || []),
          inventoryByAvatar: invByAvatar,
          characters,
        };
      });
    });
  }

  async enhanceEquipment({
    sessionToken,
    avatarId,
    itemId,
    characterLevelsOverride = null,
    now = this.now(),
  } = {}) {
    await this.ensureSchema();
    if (!isValidSessionToken(sessionToken)) {
      return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
    }
    const tokenHash = await computeSessionTokenHash(sessionToken);
    const initialRow = this._firstRow(
      this.sql.exec("SELECT * FROM accounts WHERE session_token_hash = ? LIMIT 1", tokenHash),
    );
    if (!initialRow) {
      return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
    }
    if (typeof avatarId !== "string" || !VALID_AVATAR_IDS.has(avatarId)) {
      return { error: "INVALID_AVATAR", status: 400, message: "Mã nhân vật không hợp lệ." };
    }
    const def = getItemDefinition(itemId);
    if (!def || def.category !== "equipment") {
      return { error: "INVALID_ITEM", status: 400, message: "Trang bị cần cường hoá không hợp lệ." };
    }
    return this._withAccountLock(initialRow.id, async () => {
      return this._runAtomic(() => {
        const row =
          this._firstRow(this.sql.exec("SELECT * FROM accounts WHERE id = ? LIMIT 1", initialRow.id)) ||
          initialRow;
        let characters = this._ensureAccountCharacters(row, now);
        const activeId = cleanAvatarId(row.selected_avatar);
        if (characterLevelsOverride && typeof characterLevelsOverride === "object") {
          const nextChars = characters.map((c) => {
            const ov = Number(characterLevelsOverride[c.avatarId]);
            return Number.isFinite(ov) && ov > c.level ? { ...c, level: Math.floor(ov) } : c;
          });
          characters = buildAccountCharacters({ selectedAvatar: activeId, existing: nextChars });
          this._upsertCharacters(row.id, characters, now);
        }
        const invByAvatar = this._ensureAccountInventoryByAvatar(row.id, characters, activeId);
        const targetInvList = sanitizeAccountInventory(invByAvatar[avatarId] || [], 0, {
          avatarId,
        });
        const invMap = inventoryListToMap(targetInvList);
        const equippedGearByAvatar = this._ensureAccountGear(row.id, characters, invByAvatar);
        const gearEnhancementsByAvatar = this._ensureAccountGearEnhancements(row.id, characters, invByAvatar);
        const curLevel = gearEnhancementsByAvatar[avatarId]?.[def.id] || 0;
        const check = canEnhanceEquipment({
          itemId: def.id,
          inventoryMap: invMap,
          currentLevel: curLevel,
        });
        if (!check.ok) {
          return {
            error: check.error,
            status: 400,
            message: check.message,
            currentLevel: check.currentLevel,
            nextLevel: check.nextLevel,
            requiredDuplicates: check.requiredDuplicates,
            spareCopies: check.spareCopies,
          };
        }
        const nextQty = Math.max(1, (invMap[def.id] || 0) - check.requiredDuplicates);
        invMap[def.id] = nextQty;
        const nextTargetInv = this._saveCharacterInventory(
          row.id,
          avatarId,
          inventoryMapToList(invMap, now),
          now,
        );
        invByAvatar[avatarId] = nextTargetInv;
        const nextEnhForAvatar = this._saveCharacterGearEnhancements(
          row.id,
          avatarId,
          {
            ...(gearEnhancementsByAvatar[avatarId] || {}),
            [def.id]: check.nextLevel,
          },
          nextTargetInv,
          now,
        );
        gearEnhancementsByAvatar[avatarId] = nextEnhForAvatar;
        const cleanEnhMap = sanitizeGearEnhancementsMap(gearEnhancementsByAvatar, {
          characters,
          inventoryByAvatar: invByAvatar,
        });
        this.sql.exec("UPDATE accounts SET updated_at = ? WHERE id = ?", now, row.id);
        const updatedRow = { ...row, updated_at: now };
        const quickSlotsByAvatar = this._ensureAccountQuickSlots(row.id, characters);
        return {
          account: toPublicAccount(updatedRow, characters, { gearEnhancementsByAvatar: cleanEnhMap }),
          avatarId,
          itemId: def.id,
          item: { ...def },
          previousLevel: check.currentLevel,
          enhanceLevel: check.nextLevel,
          consumedDuplicates: check.requiredDuplicates,
          inventory: structuredClone(invByAvatar[activeId] || []),
          inventoryByAvatar: invByAvatar,
          equippedGear: equippedGearByAvatar[avatarId] || emptyGearLoadout(),
          equippedGearByAvatar,
          gearEnhancementsByAvatar: cleanEnhMap,
          quickSlotsByAvatar,
          characters,
        };
      });
    });
  }

  async updateQuickSlots({
    sessionToken,
    avatarId,
    slots,
    now = this.now(),
  } = {}) {
    await this.ensureSchema();
    if (!isValidSessionToken(sessionToken)) {
      return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
    }
    const tokenHash = await computeSessionTokenHash(sessionToken);
    const initialRow = this._firstRow(
      this.sql.exec("SELECT * FROM accounts WHERE session_token_hash = ? LIMIT 1", tokenHash),
    );
    if (!initialRow) {
      return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
    }
    if (typeof avatarId !== "string" || !VALID_AVATAR_IDS.has(avatarId)) {
      return { error: "INVALID_AVATAR", status: 400, message: "Mã nhân vật không hợp lệ." };
    }
    if (!Array.isArray(slots) || slots.length !== 4) {
      return { error: "INVALID_QUICK_SLOTS", status: 400, message: "Thanh dùng nhanh phải gồm đúng 4 ô." };
    }
    const normalized = [];
    const seen = new Set();
    for (const raw of slots) {
      if (raw === null || raw === "") {
        normalized.push(null);
        continue;
      }
      if (typeof raw !== "string") {
        return { error: "INVALID_ITEM", status: 400, message: "Mã vật phẩm ô dùng nhanh không hợp lệ." };
      }
      const def = getItemDefinition(raw.trim());
      if (!def || !isConsumableCharm(def)) {
        return { error: "NOT_CONSUMABLE", status: 400, message: "Chỉ có thể gắn Bùa Hồi Máu hoặc Bùa Tốc Độ vào phím 1–4." };
      }
      if (seen.has(def.id)) {
        return { error: "DUPLICATE_QUICK_SLOT", status: 400, message: "Không thể gắn trùng vật phẩm ở hai ô phím tắt." };
      }
      seen.add(def.id);
      normalized.push(def.id);
    }
    return this._withAccountLock(initialRow.id, async () => {
      return this._runAtomic(() => {
        const row =
          this._firstRow(this.sql.exec("SELECT * FROM accounts WHERE id = ? LIMIT 1", initialRow.id)) ||
          initialRow;
        const characters = this._ensureAccountCharacters(row, now);
        this.sql.exec(
          "UPDATE account_characters SET quick_slots_json = ?, updated_at = ? WHERE account_id = ? AND avatar_id = ?",
          JSON.stringify(normalized),
          now,
          row.id,
          avatarId,
        );
        this.sql.exec("UPDATE accounts SET updated_at = ? WHERE id = ?", now, row.id);
        const updatedRow = { ...row, updated_at: now };
        const quickSlotsByAvatar = this._ensureAccountQuickSlots(row.id, characters);
        quickSlotsByAvatar[avatarId] = [...normalized];
        return {
          account: toPublicAccount(updatedRow, characters),
          avatarId,
          quickSlots: [...normalized],
          quickSlotsByAvatar,
          characters,
        };
      });
    });
  }

  async upgradeTalent({
    sessionToken,
    avatarId,
    talentId,
    coinsOverride = null,
    bossKillsOverride = null,
    characterLevelsOverride = null,
    maxLevelOverride = null,
    now = this.now(),
  } = {}) {
    await this.ensureSchema();
    if (!isValidSessionToken(sessionToken)) {
      return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
    }
    const tokenHash = await computeSessionTokenHash(sessionToken);
    const initialRow = this._firstRow(
      this.sql.exec("SELECT * FROM accounts WHERE session_token_hash = ? LIMIT 1", tokenHash),
    );
    if (!initialRow) {
      return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
    }
    if (typeof avatarId !== "string" || !VALID_AVATAR_IDS.has(avatarId)) {
      return { error: "INVALID_AVATAR", status: 400, message: "Mã nhân vật không hợp lệ." };
    }
    if (!getTalentDefinition(talentId)) {
      return { error: "INVALID_TALENT", status: 400, message: "Mã thiên phú không hợp lệ." };
    }
    return this._withAccountLock(initialRow.id, async () => {
      return this._runAtomic(() => {
        const row =
          this._firstRow(this.sql.exec("SELECT * FROM accounts WHERE id = ? LIMIT 1", initialRow.id)) ||
          initialRow;
        let characters = this._ensureAccountCharacters(row, now);
        const activeId = cleanAvatarId(row.selected_avatar);
        if (Number.isFinite(coinsOverride)) {
          const safeOv = Math.max(0, Math.floor(coinsOverride));
          characters = characters.map((c) =>
            c.avatarId === activeId ? { ...c, coins: safeOv } : c,
          );
          this._upsertCharacters(row.id, characters, now);
        }
        if (characterLevelsOverride && typeof characterLevelsOverride === "object") {
          const nextChars = characters.map((c) => {
            const ov = Number(characterLevelsOverride[c.avatarId]);
            return Number.isFinite(ov) && ov > c.level ? { ...c, level: Math.floor(ov) } : c;
          });
          characters = buildAccountCharacters({ selectedAvatar: activeId, existing: nextChars });
          this._upsertCharacters(row.id, characters, now);
        }
        const effectiveBossKills = Math.max(
          Math.max(0, Math.floor(Number(row.boss_kills) || 0)),
          Number.isFinite(Number(bossKillsOverride)) ? Math.max(0, Math.floor(Number(bossKillsOverride))) : 0,
        );
        const activeChar = characters.find((c) => c.avatarId === activeId);
        const effectiveActiveLevel = activeChar
          ? activeChar.level
          : Math.max(1, Math.floor(Number(row.level) || 1));
        const targetChar = characters.find((c) => c.avatarId === avatarId);
        const charLevel = targetChar ? Math.max(1, Math.floor(Number(targetChar.level) || 1)) : 1;
        const effectiveCoins = Math.max(
          0,
          Math.floor(Number(targetChar ? targetChar.coins : row.coins) || 0),
        );
        const unlockCheckLevel = Math.max(
          characters.reduce((m, c) => Math.max(m, Number(c.level) || 1), 1),
          Number.isFinite(maxLevelOverride) ? Math.floor(maxLevelOverride) : 1,
          effectiveActiveLevel,
        );
        const avatarUnlocked = isAvatarUnlockedForAccount(avatarId, {
          characters,
          level: unlockCheckLevel,
        });
        const talentsByAvatar = this._ensureAccountTalents(row.id);
        const allocations = sanitizeTalentAllocations(talentsByAvatar[avatarId] || {});
        const resetState = sanitizeTalentResetState(
          safeParseJsonAnyObject(row.talent_reset_json),
          now,
        );
        const check = canUpgradeTalent({
          talentId,
          allocations,
          level: charLevel,
          bossKills: effectiveBossKills,
          coins: effectiveCoins,
          avatarUnlocked,
        });
        if (!check.ok) {
          return {
            error: check.error,
            status: 400,
            message: check.message,
            requiredLevel: check.requiredLevel ?? null,
            costPoints: check.costPoints ?? null,
            costCoins: check.costCoins ?? null,
            shortfallCoins: check.shortfallCoins ?? null,
          };
        }
        const nextTargetCoins = effectiveCoins - check.costCoins;
        characters = characters.map((c) =>
          c.avatarId === avatarId ? { ...c, coins: nextTargetCoins } : c,
        );
        this._upsertCharacters(row.id, characters, now);
        const nextActiveCoins =
          avatarId === activeId
            ? nextTargetCoins
            : Math.max(0, Math.floor(Number(activeChar ? activeChar.coins : row.coins) || 0));
        const nextAllocations = sanitizeTalentAllocations({
          ...allocations,
          [talentId]: check.nextRank,
        });
        this.sql.exec(
          `INSERT INTO account_talents (account_id, avatar_id, talent_id, rank, updated_at)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(account_id, avatar_id, talent_id) DO UPDATE SET
             rank = excluded.rank,
             updated_at = excluded.updated_at`,
          row.id,
          avatarId,
          talentId,
          check.nextRank,
          now,
        );
        this.sql.exec(
          "UPDATE accounts SET boss_kills = ?, level = ?, coins = ?, updated_at = ? WHERE id = ?",
          effectiveBossKills,
          effectiveActiveLevel,
          nextActiveCoins,
          now,
          row.id,
        );
        talentsByAvatar[avatarId] = nextAllocations;
        const cleanTalents = sanitizeTalentsByAvatar(talentsByAvatar);
        const updatedRow = {
          ...row,
          boss_kills: effectiveBossKills,
          level: effectiveActiveLevel,
          coins: nextActiveCoins,
          updated_at: now,
        };
        const talentSummary = computeTalentPointSummary({
          level: charLevel,
          bossKills: effectiveBossKills,
          allocations: nextAllocations,
          resetState,
          now,
        });
        return {
          account: toPublicAccount(updatedRow, characters, {
            talentsByAvatar: cleanTalents,
            talentResetState: resetState,
            bossKills: effectiveBossKills,
          }),
          avatarId,
          talentId,
          nextRank: check.nextRank,
          costPoints: check.costPoints,
          costCoins: check.costCoins,
          allocations: nextAllocations,
          talentsByAvatar: cleanTalents,
          talentResetState: resetState,
          bossKills: effectiveBossKills,
          talentSummary,
          characters,
        };
      });
    });
  }

  async resetTalents({
    sessionToken,
    avatarId,
    bossKillsOverride = null,
    characterLevelsOverride = null,
    now = this.now(),
  } = {}) {
    await this.ensureSchema();
    if (!isValidSessionToken(sessionToken)) {
      return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
    }
    const tokenHash = await computeSessionTokenHash(sessionToken);
    const initialRow = this._firstRow(
      this.sql.exec("SELECT * FROM accounts WHERE session_token_hash = ? LIMIT 1", tokenHash),
    );
    if (!initialRow) {
      return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
    }
    if (typeof avatarId !== "string" || !VALID_AVATAR_IDS.has(avatarId)) {
      return { error: "INVALID_AVATAR", status: 400, message: "Mã nhân vật không hợp lệ." };
    }
    return this._withAccountLock(initialRow.id, async () => {
      return this._runAtomic(() => {
        const row =
          this._firstRow(this.sql.exec("SELECT * FROM accounts WHERE id = ? LIMIT 1", initialRow.id)) ||
          initialRow;
        let characters = this._ensureAccountCharacters(row, now);
        const activeId = cleanAvatarId(row.selected_avatar);
        if (characterLevelsOverride && typeof characterLevelsOverride === "object") {
          const nextChars = characters.map((c) => {
            const ov = Number(characterLevelsOverride[c.avatarId]);
            return Number.isFinite(ov) && ov > c.level ? { ...c, level: Math.floor(ov) } : c;
          });
          characters = buildAccountCharacters({ selectedAvatar: activeId, existing: nextChars });
          this._upsertCharacters(row.id, characters, now);
        }
        const effectiveBossKills = Math.max(
          Math.max(0, Math.floor(Number(row.boss_kills) || 0)),
          Number.isFinite(Number(bossKillsOverride)) ? Math.max(0, Math.floor(Number(bossKillsOverride))) : 0,
        );
        const activeChar = characters.find((c) => c.avatarId === activeId);
        const effectiveActiveLevel = activeChar
          ? activeChar.level
          : Math.max(1, Math.floor(Number(row.level) || 1));
        const targetChar = characters.find((c) => c.avatarId === avatarId);
        const charLevel = targetChar ? Math.max(1, Math.floor(Number(targetChar.level) || 1)) : 1;
        const talentsByAvatar = this._ensureAccountTalents(row.id);
        const allocations = sanitizeTalentAllocations(talentsByAvatar[avatarId] || {});
        const resetState = sanitizeTalentResetState(
          safeParseJsonAnyObject(row.talent_reset_json),
          now,
        );
        const check = canResetTalents({
          allocations,
          level: charLevel,
          resetState,
          now,
        });
        if (!check.ok) {
          return {
            error: check.error,
            status: 400,
            message: check.message,
            resetsUsedToday: check.resetsUsedToday,
            dailyResetLimit: check.dailyResetLimit,
          };
        }
        this.sql.exec(
          "DELETE FROM account_talents WHERE account_id = ? AND avatar_id = ?",
          row.id,
          avatarId,
        );
        const nextResetJson = JSON.stringify(check.nextResetState);
        this.sql.exec(
          "UPDATE accounts SET boss_kills = ?, level = ?, talent_reset_json = ?, updated_at = ? WHERE id = ?",
          effectiveBossKills,
          effectiveActiveLevel,
          nextResetJson,
          now,
          row.id,
        );
        delete talentsByAvatar[avatarId];
        const cleanTalents = sanitizeTalentsByAvatar(talentsByAvatar);
        const updatedRow = {
          ...row,
          boss_kills: effectiveBossKills,
          level: effectiveActiveLevel,
          talent_reset_json: nextResetJson,
          updated_at: now,
        };
        const talentSummary = computeTalentPointSummary({
          level: charLevel,
          bossKills: effectiveBossKills,
          allocations: {},
          resetState: check.nextResetState,
          now,
        });
        return {
          account: toPublicAccount(updatedRow, characters, {
            talentsByAvatar: cleanTalents,
            talentResetState: check.nextResetState,
            bossKills: effectiveBossKills,
          }),
          avatarId,
          refundedPoints: check.refundedPoints,
          allocations: {},
          talentsByAvatar: cleanTalents,
          talentResetState: check.nextResetState,
          bossKills: effectiveBossKills,
          talentSummary,
          characters,
        };
      });
    });
  }

  async saveProgressionBatch(entries = []) {
    await this.ensureSchema();
    if (!Array.isArray(entries) || entries.length === 0) return 0;
    let saved = 0;
    const currentNow = this.now();
    for (const item of entries) {
      if (!item?.id) continue;
      const didSave = await this._withAccountLock(item.id, async () => {
        return this._runAtomic(() => {
          const existing = this._firstRow(
            this.sql.exec("SELECT * FROM accounts WHERE id = ? LIMIT 1", item.id),
          );
          if (!existing) return false;
          const existingChars = this._ensureAccountCharacters(existing, currentNow);
          const name =
            typeof item.name === "string" && cleanPlayerName(item.name)
              ? cleanPlayerName(item.name)
              : existing.name;
          const selectedAvatar =
            typeof item.selectedAvatar === "string"
              ? cleanAvatarId(item.selectedAvatar)
              : cleanAvatarId(existing.selected_avatar);

          const mergedChars = mergeCharactersForSave({
            existingChars,
            incomingChars: item.characters,
            selectedAvatar,
            incomingLevel: item.level,
            incomingExp: item.exp,
            incomingCoins: item.coins,
          });
          const activeChar = mergedChars.find((c) => c.avatarId === selectedAvatar);
          const level = activeChar
            ? activeChar.level
            : Number.isFinite(item.level)
              ? Math.max(1, Math.floor(item.level))
              : Number(existing.level) || 1;
          const exp = activeChar
            ? activeChar.exp
            : Number.isFinite(item.exp)
              ? Math.max(0, Math.floor(item.exp))
              : Number(existing.exp) || 0;
          const coins = activeChar
            ? activeChar.coins
            : Number.isFinite(item.coins)
              ? Math.max(0, Math.floor(item.coins))
              : Number(existing.coins) || 0;
          const bossKills = Math.max(
            Math.max(0, Math.floor(Number(existing.boss_kills) || 0)),
            Number.isFinite(Number(item.bossKills))
              ? Math.max(0, Math.floor(Number(item.bossKills)))
              : 0,
          );

          const equippedJson =
            item.equipped && typeof item.equipped === "object"
              ? JSON.stringify(sanitizeEquipped(item.equipped))
              : existing.equipped_json || "{}";
          const visitedJson = Array.isArray(item.visitedLandmarks)
            ? JSON.stringify(sanitizeVisitedLandmarks(item.visitedLandmarks))
            : existing.visited_landmarks_json || "[]";
          const cleanPose = item.lastPose !== undefined ? sanitizeLastPose(item.lastPose) : null;
          const lastPoseJson = cleanPose
            ? JSON.stringify(cleanPose)
            : existing.last_pose_json || "null";
          const updatedAt = Number.isFinite(item.updatedAt)
            ? item.updatedAt
            : currentNow;
          const talentResetJson =
            item.talentResetState && typeof item.talentResetState === "object"
              ? JSON.stringify(sanitizeTalentResetState(item.talentResetState, updatedAt))
              : existing.talent_reset_json || "null";

          this._upsertCharacters(item.id, mergedChars, updatedAt);

          let currentInvByAvatar = this._ensureAccountInventoryByAvatar(
            item.id,
            mergedChars,
            selectedAvatar,
          );
          if (item.inventoryByAvatar && typeof item.inventoryByAvatar === "object") {
            const cleanMap = sanitizeInventoryByAvatar(item.inventoryByAvatar, {
              characters: mergedChars,
              fallbackAvatarId: selectedAvatar,
              updatedAt,
            });
            if (item.legacyCharmInventory && typeof item.legacyCharmInventory === "object") {
              cleanMap[selectedAvatar] = migrateLegacyCharmInventory(
                item.legacyCharmInventory,
                cleanMap[selectedAvatar] || [],
              );
            }
            currentInvByAvatar = this._saveAllAccountInventory(item.id, cleanMap, updatedAt);
          } else if (
            Array.isArray(item.inventory) ||
            (item.legacyCharmInventory && typeof item.legacyCharmInventory === "object")
          ) {
            const baseInv = Array.isArray(item.inventory)
              ? item.inventory
              : currentInvByAvatar[selectedAvatar] || [];
            const migrated = sanitizeAccountInventory(
              item.legacyCharmInventory
                ? migrateLegacyCharmInventory(item.legacyCharmInventory, baseInv)
                : baseInv,
              updatedAt,
              { avatarId: selectedAvatar },
            );
            currentInvByAvatar[selectedAvatar] = this._saveCharacterInventory(
              item.id,
              selectedAvatar,
              migrated,
              updatedAt,
            );
          }

          if (item.equippedGearByAvatar && typeof item.equippedGearByAvatar === "object") {
            for (const c of mergedChars) {
              const avId = cleanAvatarId(c.avatarId);
              if (!item.equippedGearByAvatar[avId]) continue;
              const invMap = inventoryListToMap(currentInvByAvatar[avId] || []);
              const classId = getClassArchetypeForAvatar(avId).id;
              const cleanGear = sanitizeCharacterGear(item.equippedGearByAvatar[avId], {
                inventoryMap: invMap,
                characterLevel: c.level || 1,
                classId,
                avatarId: avId,
              });
              for (const slot of GEAR_SLOTS) {
                this._saveCharacterGearSlot(item.id, avId, slot, cleanGear[slot], updatedAt);
              }
            }
          }

          if (item.quickSlotsByAvatar && typeof item.quickSlotsByAvatar === "object") {
            const sanitizedMap = sanitizeAccountQuickSlotsMap(item.quickSlotsByAvatar, mergedChars);
            for (const [avId, slots] of Object.entries(sanitizedMap)) {
              this.sql.exec(
                "UPDATE account_characters SET quick_slots_json = ?, updated_at = ? WHERE account_id = ? AND avatar_id = ?",
                JSON.stringify(slots),
                updatedAt,
                item.id,
                avId,
              );
            }
          }

          if (item.talentsByAvatar && typeof item.talentsByAvatar === "object") {
            this._saveAllAccountTalents(item.id, item.talentsByAvatar, updatedAt);
          }

          if (item.gearEnhancementsByAvatar && typeof item.gearEnhancementsByAvatar === "object") {
            this._saveAllAccountGearEnhancements(
              item.id,
              item.gearEnhancementsByAvatar,
              mergedChars,
              currentInvByAvatar,
              updatedAt,
            );
          }

          this.sql.exec(
            `UPDATE accounts
             SET name = ?, level = ?, exp = ?, coins = ?, boss_kills = ?,
                 selected_avatar = ?, equipped_json = ?,
                 visited_landmarks_json = ?, last_pose_json = ?,
                 talent_reset_json = ?, updated_at = ?
             WHERE id = ?`,
            name,
            level,
            exp,
            coins,
            bossKills,
            selectedAvatar,
            equippedJson,
            visitedJson,
            lastPoseJson,
            talentResetJson,
            updatedAt,
            item.id,
          );
          return true;
        });
      });
      if (didSave) saved++;
    }
    return saved;
  }

  async syncAccountSnapshot({ sessionToken, payload = {}, now = this.now() } = {}) {
    await this.ensureSchema();
    if (!isValidSessionToken(sessionToken)) {
      return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
    }
    const tokenHash = await computeSessionTokenHash(sessionToken);
    const initialRow = this._firstRow(
      this.sql.exec(
        "SELECT * FROM accounts WHERE session_token_hash = ? LIMIT 1",
        tokenHash,
      ),
    );
    if (!initialRow) {
      return { error: "UNAUTHORIZED", status: 401, message: "Phiên đăng nhập không hợp lệ." };
    }
    return this._withAccountLock(initialRow.id, async () => {
      return this._runAtomic(async () => {
        const row =
          this._firstRow(
            this.sql.exec("SELECT * FROM accounts WHERE id = ? LIMIT 1", initialRow.id),
          ) || initialRow;
        const rel = await this._loadRelations(row);
        const existingVisited = sanitizeVisitedLandmarks(
          safeParseJsonArray(row.visited_landmarks_json, []),
        );

        const merged = mergeAccountSyncPayload({
          existingCharacters: rel.characters,
          existingSelectedAvatar: cleanAvatarId(row.selected_avatar),
          existingBossKills: rel.bossKills || 0,
          existingSkills: rel.skills || [],
          existingLoadouts: rel.loadouts || {},
          existingInventoryByAvatar: rel.inventoryByAvatar || {},
          existingEquippedGearByAvatar: rel.equippedGearByAvatar || {},
          existingGearEnhancementsByAvatar: rel.gearEnhancementsByAvatar || {},
          existingQuickSlotsByAvatar: rel.quickSlotsByAvatar || {},
          existingTalentsByAvatar: rel.talentsByAvatar || {},
          existingTalentResetState: rel.talentResetState || null,
          existingVisitedLandmarks: existingVisited,
          payload,
          now,
        });

        this._upsertCharacters(row.id, merged.characters, now);
        for (const s of merged.skills) {
          this.sql.exec(
            `INSERT INTO account_skills (account_id, skill_id, skill_level, slot, updated_at)
             VALUES (?, ?, ?, ?, ?)
             ON CONFLICT(account_id, skill_id) DO UPDATE SET
               skill_level = excluded.skill_level,
               slot = excluded.slot,
               updated_at = excluded.updated_at`,
            row.id,
            s.skillId,
            s.skillLevel,
            s.slot,
            now,
          );
        }
        for (const [avId, loadout] of Object.entries(merged.loadouts)) {
          this._upsertLoadout(row.id, avId, loadout, now);
        }
        const savedInvByAvatar = this._saveAllAccountInventory(
          row.id,
          merged.inventoryByAvatar,
          now,
        );
        for (const c of merged.characters) {
          const avId = cleanAvatarId(c.avatarId);
          const gear = merged.equippedGearByAvatar[avId];
          if (!gear) continue;
          for (const slot of GEAR_SLOTS) {
            this._saveCharacterGearSlot(row.id, avId, slot, gear[slot] ?? null, now);
          }
        }
        const savedEnhByAvatar = this._saveAllAccountGearEnhancements(
          row.id,
          merged.gearEnhancementsByAvatar,
          merged.characters,
          savedInvByAvatar,
          now,
        );
        for (const [avId, slots] of Object.entries(merged.quickSlotsByAvatar)) {
          this.sql.exec(
            "UPDATE account_characters SET quick_slots_json = ?, updated_at = ? WHERE account_id = ? AND avatar_id = ?",
            JSON.stringify(slots),
            now,
            row.id,
            avId,
          );
        }
        const savedTalents = this._saveAllAccountTalents(
          row.id,
          merged.talentsByAvatar,
          now,
        );

        const activeChar = merged.characters.find((c) => c.avatarId === merged.selectedAvatar);
        const level = activeChar ? activeChar.level : Number(row.level) || 1;
        const exp = activeChar ? activeChar.exp : Number(row.exp) || 0;
        const coins = activeChar ? activeChar.coins : Number(row.coins) || 0;
        const visitedJson = JSON.stringify(merged.visitedLandmarks);
        const talentResetJson = JSON.stringify(merged.talentResetState);

        this.sql.exec(
          `UPDATE accounts
           SET selected_avatar = ?, level = ?, exp = ?, coins = ?, boss_kills = ?,
               visited_landmarks_json = ?, talent_reset_json = ?, updated_at = ?
           WHERE id = ?`,
          merged.selectedAvatar,
          level,
          exp,
          coins,
          merged.bossKills,
          visitedJson,
          talentResetJson,
          now,
          row.id,
        );

        const updatedRow = {
          ...row,
          selected_avatar: merged.selectedAvatar,
          level,
          exp,
          coins,
          boss_kills: merged.bossKills,
          visited_landmarks_json: visitedJson,
          talent_reset_json: talentResetJson,
          updated_at: now,
        };
        const afterRel = await this._loadRelations(updatedRow);
        return {
          account: toPublicAccount(updatedRow, afterRel.characters, {
            talentsByAvatar: savedTalents,
            talentResetState: merged.talentResetState,
            bossKills: merged.bossKills,
            gearEnhancementsByAvatar: savedEnhByAvatar,
            inventoryByAvatar: savedInvByAvatar,
          }),
          characters: afterRel.characters,
          skills: sanitizeSkillsList(afterRel.skills),
          loadouts: afterRel.loadouts,
          inventory: afterRel.inventory,
          inventoryByAvatar: savedInvByAvatar,
          equippedGearByAvatar: afterRel.equippedGearByAvatar,
          gearEnhancementsByAvatar: savedEnhByAvatar,
          quickSlotsByAvatar: afterRel.quickSlotsByAvatar,
          bossKills: merged.bossKills,
          talentsByAvatar: savedTalents,
          talentResetState: merged.talentResetState,
        };
      });
    });
  }
}
