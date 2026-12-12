import onlineConfig from "../../data/online-config.json" with { type: "json" };
import { resolveAccountApiBaseUrl } from "./endpoint.js";
import {
  cleanAvatarId,
  cleanPlayerName,
  DEFAULT_AVATAR_ID,
} from "./protocol.js";
import {
  canUpgradeSkill,
  clampSkillRank,
  getSkillDefinition,
  sanitizeAccountLoadouts,
  SKILL_MIN_RANK,
  validateSkillLoadoutUpdate,
} from "../progression/skillsCatalog.js";
import {
  buildAccountCharacters,
  expRequiredForLevel,
  getLevelTitle,
  isAvatarUnlockedForAccount,
} from "../progression/progressionCatalog.js";
import {
  canCharacterEquipItem,
  canEnhanceEquipment,
  computeQuickSellEquipmentPlan,
  countEquippedCopiesForAvatar,
  GEAR_SLOTS,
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
} from "../progression/itemsCatalog.js";
import {
  canNpcSellItem,
  getNpcMerchant,
} from "../progression/npcShopCatalog.js";
import { getClassArchetypeForAvatar } from "../progression/statsCatalog.js";
import {
  canResetTalents,
  canUpgradeTalent,
  computeTalentPointSummary,
  sanitizeTalentAllocations,
  sanitizeTalentResetState,
  sanitizeTalentsByAvatar,
} from "../progression/talentsCatalog.js";

export const ACCOUNT_STORAGE_KEY = "hue-character-account-v1";
export const CLIENT_RESTORE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const CLIENT_RESTORE_SET = new Set(CLIENT_RESTORE_ALPHABET.split(""));

export function normalizeClientRestoreCode(raw) {
  if (typeof raw !== "string") return "";
  const cleaned = raw.trim().toUpperCase().replace(/[\s-]+/g, "");
  if (cleaned.length !== 10) return "";
  for (const ch of cleaned) {
    if (!CLIENT_RESTORE_SET.has(ch)) return "";
  }
  return cleaned;
}

export function formatClientRestoreCode(raw) {
  const norm = normalizeClientRestoreCode(raw);
  if (!norm) return "";
  return `${norm.slice(0, 5)}-${norm.slice(5)}`;
}

export function sanitizeAccountCharacters(
  raw,
  {
    selectedAvatar = DEFAULT_AVATAR_ID,
    fallbackLevel = 1,
    fallbackExp = 0,
    fallbackCoins = 0,
  } = {},
) {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  return buildAccountCharacters({
    selectedAvatar: cleanAvatarId(selectedAvatar),
    legacyLevel: Math.max(1, Math.floor(Number(fallbackLevel) || 1)),
    legacyExp: Math.max(0, Math.floor(Number(fallbackExp) || 0)),
    legacyCoins: Math.max(0, Math.floor(Number(fallbackCoins) || 0)),
    existing: raw,
    isMigration: false,
  });
}

export function sanitizeEquippedGearMap(
  rawGearMap = {},
  { characters = [], inventory = [], inventoryByAvatar = null } = {},
) {
  const result = {};
  const fallbackInvMap = inventoryListToMap(inventory || []);
  const charByAvatar = new Map(
    (Array.isArray(characters) ? characters : []).map((c) => [
      cleanAvatarId(c?.avatarId || DEFAULT_AVATAR_ID),
      c,
    ]),
  );
  if (rawGearMap && typeof rawGearMap === "object") {
    for (const [rawAvatar, rawLoadout] of Object.entries(rawGearMap)) {
      const avId = cleanAvatarId(rawAvatar);
      const ch = charByAvatar.get(avId);
      const classId = getClassArchetypeForAvatar(avId)?.id || null;
      const avInvMap =
        inventoryByAvatar && typeof inventoryByAvatar === "object"
          ? inventoryListToMap(inventoryByAvatar[avId] || [])
          : fallbackInvMap;
      result[avId] = sanitizeCharacterGear(rawLoadout, {
        inventoryMap: avInvMap,
        characterLevel: ch?.level || 99,
        classId,
        avatarId: avId,
      });
    }
  }
  return result;
}

export function sanitizePublicAccount(raw) {
  if (!raw || typeof raw !== "object") return null;
  const name = cleanPlayerName(raw.name || "");
  if (!name) return null;
  const selectedAvatar = cleanAvatarId(raw.selectedAvatar || DEFAULT_AVATAR_ID);
  const rawLevel = Math.max(1, Math.floor(Number(raw.level) || 1));
  const rawExp = Math.max(0, Math.floor(Number(raw.exp) || 0));
  const rawCoins = Math.max(0, Math.floor(Number(raw.coins) || 0));
  const characters = sanitizeAccountCharacters(raw.characters, {
    selectedAvatar,
    fallbackLevel: rawLevel,
    fallbackExp: rawExp,
    fallbackCoins: rawCoins,
  });
  const activeChar = characters.find((c) => c.avatarId === selectedAvatar) || null;
  const level = activeChar ? activeChar.level : rawLevel;
  const exp = activeChar ? activeChar.exp : rawExp;
  const coins = activeChar ? Math.max(0, Math.floor(Number(activeChar.coins) || 0)) : rawCoins;
  const nextLevelExp = Math.max(
    1,
    Math.floor(Number(raw.nextLevelExp) || expRequiredForLevel(level)),
  );
  const visitedLandmarks = Array.isArray(raw.visitedLandmarks)
    ? [...new Set(raw.visitedLandmarks.filter((x) => typeof x === "string" && x.length <= 64))].slice(0, 200)
    : [];
  const loadouts =
    raw.loadouts && typeof raw.loadouts === "object"
      ? sanitizeAccountLoadouts(raw.loadouts, { characters })
      : null;
  const rawFlatInventory =
    Array.isArray(raw.inventory) || (raw.inventory && typeof raw.inventory === "object")
      ? sanitizeAccountInventory(raw.inventory, 0, { avatarId: selectedAvatar })
      : null;
  const hasInvByAvatar =
    (raw.inventoryByAvatar && typeof raw.inventoryByAvatar === "object") ||
    rawFlatInventory !== null;
  const inventoryByAvatar = hasInvByAvatar
    ? sanitizeInventoryByAvatar(raw.inventoryByAvatar || {}, {
        characters,
        fallbackInventory: rawFlatInventory || [],
        fallbackAvatarId: selectedAvatar,
      })
    : null;
  const inventory = inventoryByAvatar
    ? inventoryByAvatar[selectedAvatar] || rawFlatInventory || []
    : rawFlatInventory;
  const equippedGearByAvatar =
    raw.equippedGearByAvatar && typeof raw.equippedGearByAvatar === "object"
      ? sanitizeEquippedGearMap(raw.equippedGearByAvatar, {
          characters,
          inventory: inventory || [],
          inventoryByAvatar,
        })
      : null;
  const gearEnhancementsByAvatar =
    raw.gearEnhancementsByAvatar && typeof raw.gearEnhancementsByAvatar === "object"
      ? sanitizeGearEnhancementsMap(raw.gearEnhancementsByAvatar, {
          characters,
          ...(inventoryByAvatar ? { inventoryByAvatar } : {}),
        })
      : null;
  const quickSlotsByAvatar =
    raw.quickSlotsByAvatar && typeof raw.quickSlotsByAvatar === "object"
      ? sanitizeAccountQuickSlotsMap(raw.quickSlotsByAvatar, characters)
      : null;
  const bossKills = Math.max(0, Math.floor(Number(raw.bossKills) || 0));
  const talentsByAvatar =
    raw.talentsByAvatar && typeof raw.talentsByAvatar === "object"
      ? sanitizeTalentsByAvatar(raw.talentsByAvatar)
      : null;
  const talentResetState =
    raw.talentResetState && typeof raw.talentResetState === "object"
      ? sanitizeTalentResetState(raw.talentResetState)
      : null;
  return {
    id: typeof raw.id === "string" && raw.id.length <= 128 ? raw.id : null,
    name,
    level,
    exp,
    nextLevelExp,
    coins,
    bossKills,
    ...(typeof raw.title === "string" && raw.title.length <= 64
      ? { title: raw.title }
      : { title: getLevelTitle(level) }),
    visitedLandmarks,
    selectedAvatar,
    ...(characters.length > 0 ? { characters } : {}),
    ...(loadouts ? { loadouts } : {}),
    ...(inventory ? { inventory } : {}),
    ...(inventoryByAvatar ? { inventoryByAvatar } : {}),
    ...(equippedGearByAvatar ? { equippedGearByAvatar } : {}),
    ...(gearEnhancementsByAvatar ? { gearEnhancementsByAvatar } : {}),
    ...(quickSlotsByAvatar ? { quickSlotsByAvatar } : {}),
    ...(talentsByAvatar ? { talentsByAvatar } : {}),
    ...(talentResetState ? { talentResetState } : {}),
  };
}

export function sanitizeAccountSkills(raw) {
  if (!Array.isArray(raw)) return [];
  const byId = new Map();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const skillId = typeof item.skillId === "string" ? item.skillId : item.skill_id;
    const def = getSkillDefinition(skillId);
    if (!def) continue;
    byId.set(def.id, {
      skillId: def.id,
      skillLevel: clampSkillRank(item.skillLevel ?? item.skill_level ?? SKILL_MIN_RANK),
      slot: def.slot,
    });
  }
  return [...byId.values()];
}

export function loadStoredAccount(storage = globalThis.localStorage) {
  try {
    const rawText = storage?.getItem(ACCOUNT_STORAGE_KEY);
    if (!rawText) return null;
    const raw = JSON.parse(rawText);
    if (!raw || typeof raw !== "object") return null;
    const account = sanitizePublicAccount(raw.account);
    const sessionToken =
      typeof raw.sessionToken === "string" &&
      /^[A-Za-z0-9_-]{16,128}$/.test(raw.sessionToken)
        ? raw.sessionToken
        : null;
    const restoreCode = formatClientRestoreCode(raw.restoreCode || "");
    const skills = sanitizeAccountSkills(raw.skills);
    const characters = sanitizeAccountCharacters(
      Array.isArray(raw.characters) && raw.characters.length > 0
        ? raw.characters
        : account?.characters,
      {
        selectedAvatar: account?.selectedAvatar || DEFAULT_AVATAR_ID,
        fallbackLevel: account?.level || 1,
        fallbackExp: account?.exp || 0,
        fallbackCoins: account?.coins || 0,
      },
    );
    const loadouts = sanitizeAccountLoadouts(
      raw.loadouts || account?.loadouts || {},
      { characters },
    );
    const selectedAvatar = cleanAvatarId(account?.selectedAvatar || DEFAULT_AVATAR_ID);
    const fallbackFlatInv = sanitizeAccountInventory(
      raw.legacyCharmInventory
        ? migrateLegacyCharmInventory(
            raw.legacyCharmInventory,
            raw.inventory !== undefined ? raw.inventory : account?.inventory || [],
          )
        : raw.inventory !== undefined
          ? raw.inventory
          : account?.inventory || [],
      0,
      { avatarId: selectedAvatar },
    );
    const rawInvMap =
      raw.inventoryByAvatar && typeof raw.inventoryByAvatar === "object"
        ? raw.inventoryByAvatar
        : account?.inventoryByAvatar && typeof account.inventoryByAvatar === "object"
          ? account.inventoryByAvatar
          : {};
    const inventoryByAvatar = sanitizeInventoryByAvatar(rawInvMap, {
      characters,
      fallbackInventory: fallbackFlatInv,
      fallbackAvatarId: selectedAvatar,
    });
    if (raw.legacyCharmInventory) {
      inventoryByAvatar[selectedAvatar] = sanitizeAccountInventory(
        migrateLegacyCharmInventory(
          raw.legacyCharmInventory,
          inventoryByAvatar[selectedAvatar] || fallbackFlatInv,
        ),
        0,
        { avatarId: selectedAvatar },
      );
    }
    const inventory = inventoryByAvatar[selectedAvatar] || [];
    const equippedGearByAvatar = sanitizeEquippedGearMap(
      raw.equippedGearByAvatar || account?.equippedGearByAvatar || {},
      { characters, inventory, inventoryByAvatar },
    );
    const gearEnhancementsByAvatar = sanitizeGearEnhancementsMap(
      raw.gearEnhancementsByAvatar || account?.gearEnhancementsByAvatar || {},
      { characters, inventoryByAvatar },
    );
    const quickSlotsByAvatar = sanitizeAccountQuickSlotsMap(
      raw.quickSlotsByAvatar || account?.quickSlotsByAvatar || {},
      characters,
    );
    const bossKills = Math.max(
      0,
      Math.floor(Number(raw.bossKills ?? account?.bossKills) || 0),
    );
    const talentsByAvatar = sanitizeTalentsByAvatar(
      raw.talentsByAvatar || account?.talentsByAvatar || {},
    );
    const talentResetState = sanitizeTalentResetState(
      raw.talentResetState || account?.talentResetState || null,
    );
    if (!account && !sessionToken) return null;
    return {
      sessionToken,
      restoreCode,
      account:
        account && characters.length > 0
          ? {
              ...account,
              bossKills,
              characters,
              loadouts,
              inventory,
              inventoryByAvatar,
              equippedGearByAvatar,
              gearEnhancementsByAvatar,
              quickSlotsByAvatar,
              talentsByAvatar,
              talentResetState,
            }
          : account
            ? {
                ...account,
                bossKills,
                loadouts,
                inventory,
                inventoryByAvatar,
                equippedGearByAvatar,
                gearEnhancementsByAvatar,
                quickSlotsByAvatar,
                talentsByAvatar,
                talentResetState,
              }
            : account,
      skills,
      characters,
      loadouts,
      inventory,
      inventoryByAvatar,
      equippedGearByAvatar,
      gearEnhancementsByAvatar,
      quickSlotsByAvatar,
      bossKills,
      talentsByAvatar,
      talentResetState,
      pendingOfflineSync: Boolean(raw.pendingOfflineSync),
      savedAt: Number(raw.savedAt) || Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveStoredAccount(patch, storage = globalThis.localStorage) {
  const existing = loadStoredAccount(storage) || {
    sessionToken: null,
    restoreCode: "",
    account: null,
    skills: [],
    characters: [],
    loadouts: {},
    inventory: [],
    inventoryByAvatar: {},
    equippedGearByAvatar: {},
    gearEnhancementsByAvatar: {},
    quickSlotsByAvatar: {},
    bossKills: 0,
    talentsByAvatar: {},
    talentResetState: sanitizeTalentResetState(null),
    pendingOfflineSync: false,
  };
  let nextAccount =
    patch.account !== undefined
      ? sanitizePublicAccount(patch.account)
      : existing.account;
  const nextToken =
    patch.sessionToken !== undefined
      ? typeof patch.sessionToken === "string" &&
        /^[A-Za-z0-9_-]{16,128}$/.test(patch.sessionToken)
        ? patch.sessionToken
        : null
      : existing.sessionToken;
  const nextCode =
    patch.restoreCode !== undefined
      ? formatClientRestoreCode(patch.restoreCode || "")
      : existing.restoreCode;
  const nextSkills =
    patch.skills !== undefined
      ? sanitizeAccountSkills(patch.skills)
      : existing.skills || [];
  const rawChars =
    patch.characters !== undefined
      ? patch.characters
      : patch.account?.characters !== undefined
        ? patch.account.characters
        : existing.characters || [];
  const nextCharacters = sanitizeAccountCharacters(rawChars, {
    selectedAvatar: nextAccount?.selectedAvatar || DEFAULT_AVATAR_ID,
    fallbackLevel: nextAccount?.level || 1,
    fallbackExp: nextAccount?.exp || 0,
    fallbackCoins: nextAccount?.coins || 0,
  });
  const rawLoadouts =
    patch.loadouts !== undefined
      ? patch.loadouts
      : patch.account?.loadouts !== undefined
        ? patch.account.loadouts
        : existing.loadouts || {};
  const nextLoadouts = sanitizeAccountLoadouts(rawLoadouts, {
    characters: nextCharacters,
  });
  const activeAvatarId = cleanAvatarId(
    nextAccount?.selectedAvatar || existing.account?.selectedAvatar || DEFAULT_AVATAR_ID,
  );
  const rawInvMap =
    patch.inventoryByAvatar !== undefined
      ? patch.inventoryByAvatar
      : patch.account?.inventoryByAvatar !== undefined
        ? patch.account.inventoryByAvatar
        : existing.inventoryByAvatar || {};
  const hasExplicitFlatInv =
    patch.inventory !== undefined || patch.account?.inventory !== undefined;
  const explicitFlatInv =
    patch.inventory !== undefined
      ? sanitizeAccountInventory(patch.inventory, 0, { avatarId: activeAvatarId })
      : patch.account?.inventory !== undefined
        ? sanitizeAccountInventory(patch.account.inventory, 0, { avatarId: activeAvatarId })
        : null;
  const hasExplicitMap =
    patch.inventoryByAvatar !== undefined ||
    patch.account?.inventoryByAvatar !== undefined;
  const nextInventoryByAvatar = sanitizeInventoryByAvatar(rawInvMap, {
    characters: nextCharacters,
    fallbackInventory:
      !hasExplicitMap && hasExplicitFlatInv
        ? explicitFlatInv
        : existing.inventory || [],
    fallbackAvatarId: activeAvatarId,
  });
  if (hasExplicitFlatInv && !hasExplicitMap) {
    nextInventoryByAvatar[activeAvatarId] = explicitFlatInv;
  }
  const nextInventory = nextInventoryByAvatar[activeAvatarId] || [];
  const rawGear =
    patch.equippedGearByAvatar !== undefined
      ? patch.equippedGearByAvatar
      : patch.account?.equippedGearByAvatar !== undefined
        ? patch.account.equippedGearByAvatar
        : existing.equippedGearByAvatar || {};
  const nextEquippedGearByAvatar = sanitizeEquippedGearMap(rawGear, {
    characters: nextCharacters,
    inventory: nextInventory,
    inventoryByAvatar: nextInventoryByAvatar,
  });
  const rawEnhancements =
    patch.gearEnhancementsByAvatar !== undefined
      ? patch.gearEnhancementsByAvatar
      : patch.account?.gearEnhancementsByAvatar !== undefined
        ? patch.account.gearEnhancementsByAvatar
        : existing.gearEnhancementsByAvatar || {};
  const nextGearEnhancementsByAvatar = sanitizeGearEnhancementsMap(rawEnhancements, {
    characters: nextCharacters,
    inventoryByAvatar: nextInventoryByAvatar,
  });
  const rawQuickSlots =
    patch.quickSlotsByAvatar !== undefined
      ? patch.quickSlotsByAvatar
      : patch.account?.quickSlotsByAvatar !== undefined
        ? patch.account.quickSlotsByAvatar
        : existing.quickSlotsByAvatar || {};
  const nextQuickSlotsByAvatar = sanitizeAccountQuickSlotsMap(
    rawQuickSlots,
    nextCharacters,
  );
  const nextBossKills = Math.max(
    0,
    Math.floor(
      Number(
        patch.bossKills !== undefined
          ? patch.bossKills
          : patch.account?.bossKills !== undefined
            ? patch.account.bossKills
            : existing.bossKills,
      ) || 0,
    ),
  );
  const rawTalents =
    patch.talentsByAvatar !== undefined
      ? patch.talentsByAvatar
      : patch.account?.talentsByAvatar !== undefined
        ? patch.account.talentsByAvatar
        : existing.talentsByAvatar || {};
  const nextTalentsByAvatar = sanitizeTalentsByAvatar(rawTalents);
  const rawTalentReset =
    patch.talentResetState !== undefined
      ? patch.talentResetState
      : patch.account?.talentResetState !== undefined
        ? patch.account.talentResetState
        : existing.talentResetState || null;
  const nextTalentResetState = sanitizeTalentResetState(rawTalentReset);

  if (nextAccount) {
    nextAccount = {
      ...nextAccount,
      bossKills: nextBossKills,
      ...(nextCharacters.length > 0 ? { characters: nextCharacters } : {}),
      loadouts: nextLoadouts,
      inventory: nextInventory,
      inventoryByAvatar: nextInventoryByAvatar,
      equippedGearByAvatar: nextEquippedGearByAvatar,
      gearEnhancementsByAvatar: nextGearEnhancementsByAvatar,
      quickSlotsByAvatar: nextQuickSlotsByAvatar,
      talentsByAvatar: nextTalentsByAvatar,
      talentResetState: nextTalentResetState,
    };
  }

  const nextPendingOfflineSync =
    typeof patch.pendingOfflineSync === "boolean"
      ? patch.pendingOfflineSync
      : Boolean(existing.pendingOfflineSync);

  const next = {
    sessionToken: nextToken,
    restoreCode: nextCode,
    account: nextAccount,
    skills: nextSkills,
    characters: nextCharacters,
    loadouts: nextLoadouts,
    inventory: nextInventory,
    inventoryByAvatar: nextInventoryByAvatar,
    equippedGearByAvatar: nextEquippedGearByAvatar,
    gearEnhancementsByAvatar: nextGearEnhancementsByAvatar,
    quickSlotsByAvatar: nextQuickSlotsByAvatar,
    bossKills: nextBossKills,
    talentsByAvatar: nextTalentsByAvatar,
    talentResetState: nextTalentResetState,
    pendingOfflineSync: nextPendingOfflineSync,
    savedAt: Date.now(),
  };
  try {
    storage?.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

export function clearStoredAccount(storage = globalThis.localStorage) {
  try {
    storage?.removeItem(ACCOUNT_STORAGE_KEY);
  } catch {}
}

export function getAccountApiBaseUrl() {
  return resolveAccountApiBaseUrl({
    envUrl: import.meta?.env?.VITE_ONLINE_URL,
    configEndpoint: onlineConfig.endpoint,
    configPath: onlineConfig.path,
  });
}

async function readJsonSafe(res) {
  const ct = String(res.headers?.get?.("content-type") || "").toLowerCase();
  if (ct.includes("text/html")) return { isHtmlFallback: true, data: null };
  try {
    const data = await res.json();
    return { isHtmlFallback: false, data };
  } catch {
    return { isHtmlFallback: false, data: null };
  }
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

function sumTalentRanks(allocations) {
  if (!allocations || typeof allocations !== "object") return 0;
  let total = 0;
  for (const val of Object.values(allocations)) {
    total += Math.max(0, Math.floor(Number(val) || 0));
  }
  return total;
}

function isSameAccountIdentity(localStored, serverPayload) {
  const localId = localStored?.account?.id || localStored?.id || null;
  const serverId = serverPayload?.account?.id || serverPayload?.id || null;
  if (localId && serverId && localId !== serverId) return false;
  return true;
}

export function hasHigherLocalProgress(localStored, serverPayload) {
  if (!localStored?.account || !serverPayload) return false;
  if (!isSameAccountIdentity(localStored, serverPayload)) return false;
  if (localStored.pendingOfflineSync) return true;

  const serverAcct = serverPayload.account || serverPayload;
  const localChars = sanitizeAccountCharacters(
    localStored.characters || localStored.account?.characters,
    {
      selectedAvatar: localStored.account?.selectedAvatar || DEFAULT_AVATAR_ID,
      fallbackLevel: localStored.account?.level || 1,
      fallbackExp: localStored.account?.exp || 0,
      fallbackCoins: localStored.account?.coins || 0,
    },
  );
  const serverChars = sanitizeAccountCharacters(
    serverPayload.characters || serverAcct?.characters,
    {
      selectedAvatar: serverAcct?.selectedAvatar || DEFAULT_AVATAR_ID,
      fallbackLevel: serverAcct?.level || 1,
      fallbackExp: serverAcct?.exp || 0,
      fallbackCoins: serverAcct?.coins || 0,
    },
  );
  const serverCharMap = new Map(serverChars.map((c) => [c.avatarId, c]));
  const localEffectiveChars =
    localChars.length > 0
      ? localChars
      : [
          {
            avatarId: cleanAvatarId(localStored.account?.selectedAvatar || DEFAULT_AVATAR_ID),
            level: Math.max(1, Math.floor(Number(localStored.account?.level) || 1)),
            exp: Math.max(0, Math.floor(Number(localStored.account?.exp) || 0)),
            coins: Math.max(0, Math.floor(Number(localStored.account?.coins) || 0)),
          },
        ];
  for (const lc of localEffectiveChars) {
    const sc = serverCharMap.get(lc.avatarId);
    const sLvl = sc ? sc.level : lc.avatarId === cleanAvatarId(serverAcct?.selectedAvatar || DEFAULT_AVATAR_ID) ? serverAcct?.level || 1 : 1;
    const sExp = sc ? sc.exp : lc.avatarId === cleanAvatarId(serverAcct?.selectedAvatar || DEFAULT_AVATAR_ID) ? serverAcct?.exp || 0 : 0;
    if (compareLevelExp(lc.level, lc.exp, sLvl, sExp) > 0) {
      return true;
    }
  }

  const localBossKills = Math.max(
    0,
    Math.floor(Number(localStored.bossKills ?? localStored.account?.bossKills) || 0),
  );
  const serverBossKills = Math.max(
    0,
    Math.floor(Number(serverPayload.bossKills ?? serverAcct?.bossKills) || 0),
  );
  if (localBossKills > serverBossKills) return true;

  const localSkills = sanitizeAccountSkills(localStored.skills || localStored.account?.skills || []);
  const serverSkills = sanitizeAccountSkills(serverPayload.skills || serverAcct?.skills || []);
  const serverSkillMap = new Map(serverSkills.map((s) => [s.skillId, s.skillLevel]));
  for (const s of localSkills) {
    if (s.skillLevel > (serverSkillMap.get(s.skillId) ?? SKILL_MIN_RANK)) {
      return true;
    }
  }

  const localTalents = sanitizeTalentsByAvatar(
    localStored.talentsByAvatar || localStored.account?.talentsByAvatar || {},
  );
  const serverTalents = sanitizeTalentsByAvatar(
    serverPayload.talentsByAvatar || serverAcct?.talentsByAvatar || {},
  );
  for (const [avId, alloc] of Object.entries(localTalents)) {
    if (sumTalentRanks(alloc) > sumTalentRanks(serverTalents[avId])) {
      return true;
    }
  }

  return false;
}

export function mergeAccountSnapshots(localStored, serverPayload) {
  const serverAcctRaw = serverPayload?.account || serverPayload;
  const serverAcct = sanitizePublicAccount(serverAcctRaw);
  const localAcct = sanitizePublicAccount(localStored?.account || localStored);
  if (!serverAcct) return localStored || null;
  if (!localAcct) {
    const fallbackChars = sanitizeAccountCharacters(
      serverPayload?.characters || serverAcct.characters,
      {
        selectedAvatar: serverAcct.selectedAvatar,
        fallbackLevel: serverAcct.level,
        fallbackExp: serverAcct.exp,
        fallbackCoins: serverAcct.coins,
      },
    );
    return {
      ...serverPayload,
      account: serverAcct,
      characters: fallbackChars,
      pendingOfflineSync: false,
    };
  }
  if (!isSameAccountIdentity(localStored, serverPayload)) {
    const serverChars = sanitizeAccountCharacters(
      serverPayload?.characters || serverAcct.characters,
      {
        selectedAvatar: serverAcct.selectedAvatar,
        fallbackLevel: serverAcct.level,
        fallbackExp: serverAcct.exp,
        fallbackCoins: serverAcct.coins,
      },
    );
    return {
      ...serverPayload,
      account: serverAcct,
      characters: serverChars,
      pendingOfflineSync: false,
    };
  }

  const isLocalDirty = Boolean(localStored?.pendingOfflineSync);
  const localSelected = cleanAvatarId(localAcct.selectedAvatar || DEFAULT_AVATAR_ID);
  const serverSelected = cleanAvatarId(serverAcct.selectedAvatar || DEFAULT_AVATAR_ID);
  const localChars = sanitizeAccountCharacters(
    localStored?.characters || localAcct.characters,
    {
      selectedAvatar: localSelected,
      fallbackLevel: localAcct.level,
      fallbackExp: localAcct.exp,
      fallbackCoins: localAcct.coins,
    },
  );
  const serverChars = sanitizeAccountCharacters(
    serverPayload?.characters || serverAcct.characters,
    {
      selectedAvatar: serverSelected,
      fallbackLevel: serverAcct.level,
      fallbackExp: serverAcct.exp,
      fallbackCoins: serverAcct.coins,
    },
  );
  const localCharMap = new Map(localChars.map((c) => [c.avatarId, c]));
  const serverCharMap = new Map(serverChars.map((c) => [c.avatarId, c]));
  const allAvatars = new Set([...localCharMap.keys(), ...serverCharMap.keys()]);
  if (allAvatars.size === 0) {
    allAvatars.add(localSelected);
    allAvatars.add(serverSelected);
  }

  let anyLocalHigher = false;
  const mergedRawChars = [];
  for (const avId of allAvatars) {
    const lc = localCharMap.get(avId) || (avId === localSelected
      ? {
          avatarId: avId,
          level: localAcct.level,
          exp: localAcct.exp,
          coins: localAcct.coins,
          unlocked: true,
          unlockedVia: "level",
        }
      : null);
    const sc = serverCharMap.get(avId) || (avId === serverSelected
      ? {
          avatarId: avId,
          level: serverAcct.level,
          exp: serverAcct.exp,
          coins: serverAcct.coins,
          unlocked: true,
          unlockedVia: "level",
        }
      : null);
    if (!lc && !sc) continue;
    if (!lc) {
      mergedRawChars.push({ ...sc });
      continue;
    }
    if (!sc) {
      anyLocalHigher = true;
      mergedRawChars.push({ ...lc });
      continue;
    }
    const cmp = compareLevelExp(lc.level, lc.exp, sc.level, sc.exp);
    if (cmp > 0) anyLocalHigher = true;
    const coins =
      isLocalDirty || cmp > 0
        ? Math.max(0, Math.floor(Number(lc.coins) || 0))
        : !localAcct.id
          ? Math.max(
              Math.max(0, Math.floor(Number(lc.coins) || 0)),
              Math.max(0, Math.floor(Number(sc.coins) || 0)),
            )
          : Math.max(0, Math.floor(Number(sc.coins) || 0));
    if (coins !== Math.max(0, Math.floor(Number(sc.coins) || 0))) {
      anyLocalHigher = true;
    }
    const unlocked = Boolean(lc.unlocked || sc.unlocked);
    const unlockedVia = sc.unlocked
      ? sc.unlockedVia
      : lc.unlocked
        ? lc.unlockedVia || "level"
        : sc.unlockedVia;
    mergedRawChars.push({
      avatarId: avId,
      level: cmp >= 0 ? lc.level : sc.level,
      exp: cmp >= 0 ? lc.exp : sc.exp,
      coins,
      unlocked,
      unlockedVia,
    });
  }

  const maxLvl = mergedRawChars.reduce((m, c) => Math.max(m, Number(c.level) || 1), 1);
  const selectedAvatar =
    (isLocalDirty || (!localAcct.id && Boolean(serverAcct.id))) &&
    isAvatarUnlockedForAccount(localSelected, { characters: mergedRawChars, level: maxLvl })
      ? localSelected
      : serverSelected;

  const mergedCharacters = buildAccountCharacters({
    selectedAvatar,
    existing: mergedRawChars,
  });

  const localBossKills = Math.max(
    0,
    Math.floor(Number(localStored?.bossKills ?? localAcct.bossKills) || 0),
  );
  const serverBossKills = Math.max(
    0,
    Math.floor(Number(serverPayload?.bossKills ?? serverAcct.bossKills) || 0),
  );
  const bossKills = Math.max(localBossKills, serverBossKills);

  const localSkills = sanitizeAccountSkills(localStored?.skills || localAcct.skills || []);
  const serverSkills = sanitizeAccountSkills(serverPayload?.skills || serverAcct.skills || []);
  const skillMap = new Map();
  let anyLocalSkillHigher = false;
  for (const s of serverSkills) {
    skillMap.set(s.skillId, { ...s });
  }
  for (const s of localSkills) {
    const prev = skillMap.get(s.skillId);
    if (!prev || s.skillLevel > prev.skillLevel) {
      skillMap.set(s.skillId, { ...s });
      anyLocalSkillHigher = true;
    }
  }
  const mergedSkills = [...skillMap.values()];

  const serverLoadouts = sanitizeAccountLoadouts(
    serverPayload?.loadouts || serverAcct.loadouts || {},
    { characters: mergedCharacters },
  );
  const localLoadouts = sanitizeAccountLoadouts(
    localStored?.loadouts || localAcct.loadouts || {},
    { characters: mergedCharacters },
  );
  const mergedLoadouts =
    isLocalDirty || anyLocalHigher ? localLoadouts : serverLoadouts;

  const visitedLandmarks = [
    ...new Set([
      ...(Array.isArray(serverAcct.visitedLandmarks) ? serverAcct.visitedLandmarks : []),
      ...(Array.isArray(localAcct.visitedLandmarks) ? localAcct.visitedLandmarks : []),
    ]),
  ].slice(0, 200);

  const serverInvByAvatar = sanitizeInventoryByAvatar(
    serverPayload?.inventoryByAvatar || serverAcct.inventoryByAvatar || {},
    {
      characters: mergedCharacters,
      fallbackInventory: serverPayload?.inventory || serverAcct.inventory || [],
      fallbackAvatarId: serverSelected,
    },
  );
  const localInvByAvatar = sanitizeInventoryByAvatar(
    localStored?.inventoryByAvatar || localAcct.inventoryByAvatar || {},
    {
      characters: mergedCharacters,
      fallbackInventory: localStored?.inventory || localAcct.inventory || [],
      fallbackAvatarId: localSelected,
    },
  );
  const useLocalInventory = isLocalDirty || anyLocalHigher;
  const mergedInventoryByAvatar = {};
  for (const c of mergedCharacters) {
    const avId = c.avatarId;
    const lInv = localInvByAvatar[avId] || [];
    const sInv = serverInvByAvatar[avId] || [];
    if (useLocalInventory) {
      mergedInventoryByAvatar[avId] = lInv.length > 0 || sInv.length === 0 ? lInv : sInv;
    } else {
      mergedInventoryByAvatar[avId] = sInv.length > 0 || lInv.length === 0 ? sInv : lInv;
    }
  }
  const mergedInventory = mergedInventoryByAvatar[selectedAvatar] || [];

  const mergedEquippedGearByAvatar = sanitizeEquippedGearMap(
    useLocalInventory
      ? localStored?.equippedGearByAvatar || localAcct.equippedGearByAvatar || serverPayload?.equippedGearByAvatar || serverAcct.equippedGearByAvatar || {}
      : serverPayload?.equippedGearByAvatar || serverAcct.equippedGearByAvatar || localStored?.equippedGearByAvatar || localAcct.equippedGearByAvatar || {},
    {
      characters: mergedCharacters,
      inventory: mergedInventory,
      inventoryByAvatar: mergedInventoryByAvatar,
    },
  );
  const mergedGearEnhancementsByAvatar = sanitizeGearEnhancementsMap(
    useLocalInventory
      ? localStored?.gearEnhancementsByAvatar || localAcct.gearEnhancementsByAvatar || serverPayload?.gearEnhancementsByAvatar || serverAcct.gearEnhancementsByAvatar || {}
      : serverPayload?.gearEnhancementsByAvatar || serverAcct.gearEnhancementsByAvatar || localStored?.gearEnhancementsByAvatar || localAcct.gearEnhancementsByAvatar || {},
    {
      characters: mergedCharacters,
      inventoryByAvatar: mergedInventoryByAvatar,
    },
  );
  const mergedQuickSlotsByAvatar = sanitizeAccountQuickSlotsMap(
    useLocalInventory
      ? localStored?.quickSlotsByAvatar || localAcct.quickSlotsByAvatar || serverPayload?.quickSlotsByAvatar || serverAcct.quickSlotsByAvatar || {}
      : serverPayload?.quickSlotsByAvatar || serverAcct.quickSlotsByAvatar || localStored?.quickSlotsByAvatar || localAcct.quickSlotsByAvatar || {},
    mergedCharacters,
  );

  const localTalents = sanitizeTalentsByAvatar(
    localStored?.talentsByAvatar || localAcct.talentsByAvatar || {},
  );
  const serverTalents = sanitizeTalentsByAvatar(
    serverPayload?.talentsByAvatar || serverAcct.talentsByAvatar || {},
  );
  const mergedTalentsByAvatar = {};
  let anyLocalTalentHigher = false;
  for (const c of mergedCharacters) {
    const avId = c.avatarId;
    const lAlloc = localTalents[avId] || {};
    const sAlloc = serverTalents[avId] || {};
    const lSum = sumTalentRanks(lAlloc);
    const sSum = sumTalentRanks(sAlloc);
    if (isLocalDirty || lSum > sSum) {
      if (lSum > sSum) anyLocalTalentHigher = true;
      if (Object.keys(lAlloc).length > 0) mergedTalentsByAvatar[avId] = lAlloc;
    } else if (Object.keys(sAlloc).length > 0) {
      mergedTalentsByAvatar[avId] = sAlloc;
    }
  }
  const mergedTalentResetState = sanitizeTalentResetState(
    isLocalDirty || anyLocalTalentHigher
      ? localStored?.talentResetState || localAcct.talentResetState || serverPayload?.talentResetState || serverAcct.talentResetState
      : serverPayload?.talentResetState || serverAcct.talentResetState || localStored?.talentResetState || localAcct.talentResetState,
  );

  const activeChar = mergedCharacters.find((c) => c.avatarId === selectedAvatar) || null;
  const level = activeChar ? activeChar.level : Math.max(localAcct.level, serverAcct.level);
  const exp = activeChar ? activeChar.exp : serverAcct.exp;
  const coins = activeChar ? activeChar.coins : serverAcct.coins;

  const mergedAccount = {
    ...serverAcct,
    id: serverAcct.id || localAcct.id || null,
    name: serverAcct.name || localAcct.name,
    selectedAvatar,
    level,
    exp,
    nextLevelExp: activeChar?.nextLevelExp || expRequiredForLevel(level),
    coins,
    title: activeChar?.title || getLevelTitle(level),
    bossKills,
    visitedLandmarks,
    characters: mergedCharacters,
    skills: mergedSkills,
    loadouts: mergedLoadouts,
    inventory: mergedInventory,
    inventoryByAvatar: mergedInventoryByAvatar,
    equippedGearByAvatar: mergedEquippedGearByAvatar,
    gearEnhancementsByAvatar: mergedGearEnhancementsByAvatar,
    quickSlotsByAvatar: mergedQuickSlotsByAvatar,
    talentsByAvatar: mergedTalentsByAvatar,
    talentResetState: mergedTalentResetState,
  };

  const pendingOfflineSync = Boolean(
    isLocalDirty ||
      anyLocalHigher ||
      localBossKills > serverBossKills ||
      anyLocalSkillHigher ||
      anyLocalTalentHigher ||
      (!localAcct.id && Boolean(serverAcct.id)),
  );

  return {
    account: mergedAccount,
    characters: mergedCharacters,
    skills: mergedSkills,
    loadouts: mergedLoadouts,
    inventory: mergedInventory,
    inventoryByAvatar: mergedInventoryByAvatar,
    equippedGearByAvatar: mergedEquippedGearByAvatar,
    gearEnhancementsByAvatar: mergedGearEnhancementsByAvatar,
    quickSlotsByAvatar: mergedQuickSlotsByAvatar,
    bossKills,
    talentsByAvatar: mergedTalentsByAvatar,
    talentResetState: mergedTalentResetState,
    pendingOfflineSync,
  };
}

export async function syncAccountProgress({
  sessionToken,
  fetchImpl = globalThis.fetch,
  apiBaseUrl = getAccountApiBaseUrl(),
  storage = globalThis.localStorage,
  timeoutMs = 5000,
} = {}) {
  const stored = loadStoredAccount(storage);
  if (!sessionToken || !stored?.account || typeof fetchImpl !== "function") {
    return { ok: false, offline: true };
  }
  const reqTimeoutMs = Math.max(400, Number(timeoutMs) || 5000);
  const controller =
    typeof AbortController === "function" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), reqTimeoutMs) : null;
  try {
    const payload = {
      selectedAvatar: stored.account.selectedAvatar,
      characters: stored.characters || stored.account.characters || [],
      skills: stored.skills || stored.account.skills || [],
      loadouts: stored.loadouts || stored.account.loadouts || {},
      inventoryByAvatar: stored.inventoryByAvatar || stored.account.inventoryByAvatar || {},
      equippedGearByAvatar: stored.equippedGearByAvatar || stored.account.equippedGearByAvatar || {},
      gearEnhancementsByAvatar:
        stored.gearEnhancementsByAvatar || stored.account.gearEnhancementsByAvatar || {},
      quickSlotsByAvatar: stored.quickSlotsByAvatar || stored.account.quickSlotsByAvatar || {},
      bossKills: stored.bossKills ?? stored.account.bossKills ?? 0,
      talentsByAvatar: stored.talentsByAvatar || stored.account.talentsByAvatar || {},
      talentResetState: stored.talentResetState || stored.account.talentResetState || null,
      visitedLandmarks: stored.account.visitedLandmarks || [],
      pendingOfflineSync: Boolean(stored.pendingOfflineSync),
    };
    const res = await fetchImpl(`${apiBaseUrl}/api/account/sync`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify(payload),
      ...(controller ? { signal: controller.signal } : {}),
    });
    const { isHtmlFallback, data } = await readJsonSafe(res);
    if (res.status === 401) {
      return {
        ok: false,
        unauthorized: true,
        message: data?.message || "Phiên nhân vật đã hết hạn hoặc đã khôi phục ở máy khác.",
      };
    }
    if (isHtmlFallback || res.status === 404 || res.status === 405 || res.status >= 500) {
      return { ok: false, offline: true };
    }
    if (!res.ok || !data?.ok || !data.account) {
      return { ok: false, offline: true };
    }
    const saved = saveStoredAccount(
      {
        sessionToken,
        account: data.account,
        skills: Array.isArray(data.skills) ? data.skills : undefined,
        characters: Array.isArray(data.characters)
          ? data.characters
          : data.account?.characters || undefined,
        loadouts: data.loadouts || data.account?.loadouts || undefined,
        inventory: Array.isArray(data.inventory)
          ? data.inventory
          : data.account?.inventory || undefined,
        inventoryByAvatar:
          data.inventoryByAvatar || data.account?.inventoryByAvatar || undefined,
        equippedGearByAvatar:
          data.equippedGearByAvatar || data.account?.equippedGearByAvatar || undefined,
        gearEnhancementsByAvatar:
          data.gearEnhancementsByAvatar || data.account?.gearEnhancementsByAvatar || undefined,
        quickSlotsByAvatar:
          data.quickSlotsByAvatar || data.account?.quickSlotsByAvatar || undefined,
        bossKills: data.bossKills ?? data.account?.bossKills ?? 0,
        talentsByAvatar: data.talentsByAvatar || data.account?.talentsByAvatar || undefined,
        talentResetState:
          data.talentResetState || data.account?.talentResetState || undefined,
        pendingOfflineSync: false,
      },
      storage,
    );
    return {
      ok: true,
      account: saved.account,
      inventory: saved.inventory,
      inventoryByAvatar: saved.inventoryByAvatar,
      equippedGearByAvatar: saved.equippedGearByAvatar,
      gearEnhancementsByAvatar: saved.gearEnhancementsByAvatar,
      quickSlotsByAvatar: saved.quickSlotsByAvatar,
      skills: saved.skills,
      characters: saved.characters,
      loadouts: saved.loadouts,
      bossKills: saved.bossKills,
      talentsByAvatar: saved.talentsByAvatar,
      talentResetState: saved.talentResetState,
    };
  } catch {
    return { ok: false, offline: true };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function createCharacterAccount({
  name,
  selectedAvatar = DEFAULT_AVATAR_ID,
  fetchImpl = globalThis.fetch,
  apiBaseUrl = getAccountApiBaseUrl(),
  storage = globalThis.localStorage,
  timeoutMs = 5000,
  maxAttempts = 3,
} = {}) {
  const cleanName = cleanPlayerName(name || "");
  const avatarId = cleanAvatarId(selectedAvatar);
  if (!cleanName) {
    return {
      ok: false,
      error: "NAME",
      message: "Hãy nhập tên nhân vật từ 1 đến 18 ký tự.",
    };
  }

  const localFallbackCharacters = buildAccountCharacters({
    selectedAvatar: avatarId,
    legacyLevel: 1,
    legacyExp: 0,
    existing: null,
    isMigration: false,
  });

  const localFallbackAccount = {
    id: null,
    name: cleanName,
    level: 1,
    exp: 0,
    nextLevelExp: 100,
    coins: 0,
    selectedAvatar: avatarId,
    characters: localFallbackCharacters,
  };

  if (typeof fetchImpl !== "function") {
    saveStoredAccount(
      {
        sessionToken: null,
        restoreCode: "",
        account: localFallbackAccount,
        characters: localFallbackCharacters,
      },
      storage,
    );
    return {
      ok: true,
      localOnly: true,
      account: localFallbackAccount,
      sessionToken: null,
      restoreCode: "",
      characters: localFallbackCharacters,
    };
  }

  const saveLocalFallback = () => {
    saveStoredAccount(
      {
        sessionToken: null,
        restoreCode: "",
        account: localFallbackAccount,
        skills: [],
        characters: localFallbackCharacters,
      },
      storage,
    );
    return {
      ok: true,
      localOnly: true,
      account: localFallbackAccount,
      sessionToken: null,
      restoreCode: "",
      skills: [],
      characters: localFallbackCharacters,
    };
  };

  const totalAttempts = Math.max(1, Math.floor(Number(maxAttempts) || 3));
  const reqTimeoutMs = Math.max(400, Number(timeoutMs) || 5000);
  for (let attempt = 0; attempt < totalAttempts; attempt++) {
    const controller =
      typeof AbortController === "function" ? new AbortController() : null;
    const timer = controller
      ? setTimeout(() => controller.abort(), reqTimeoutMs)
      : null;
    try {
      const res = await fetchImpl(`${apiBaseUrl}/api/account/guest`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: cleanName, selectedAvatar: avatarId }),
        ...(controller ? { signal: controller.signal } : {}),
      });
      const ct = String(res.headers?.get?.("content-type") || "").toLowerCase();
      let isHtmlFallback = false;
      let isWarmupHtml = false;
      let data = null;
      if (ct.includes("text/html")) {
        isHtmlFallback = true;
        const htmlText =
          typeof res.text === "function"
            ? await res.text().catch(() => "")
            : "";
        isWarmupHtml =
          /warmup|warming|starting|initializing|please wait|khởi động|đang bật/i.test(
            htmlText,
          );
      } else {
        ({ isHtmlFallback, data } = await readJsonSafe(res));
      }
      if (res.status === 404 || res.status === 405 || (isHtmlFallback && !isWarmupHtml)) {
        return saveLocalFallback();
      }
      if (isWarmupHtml || res.status >= 500 || res.status === 429) {
        if (attempt < totalAttempts - 1) {
          await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
          continue;
        }
        return saveLocalFallback();
      }
      if (!res.ok || !data?.ok || !data.account) {
        return {
          ok: false,
          error: data?.error || "CREATE_FAILED",
          message: data?.message || "Không thể tạo nhân vật. Vui lòng thử lại.",
        };
      }
      const sanitized = sanitizePublicAccount(data.account) || localFallbackAccount;
      const saved = saveStoredAccount(
        {
          sessionToken: data.sessionToken || null,
          restoreCode: data.restoreCode || "",
          account: sanitized,
          skills: Array.isArray(data.skills) ? data.skills : [],
          characters: Array.isArray(data.characters)
            ? data.characters
            : sanitized.characters || localFallbackCharacters,
          loadouts:
            data.loadouts ||
            data.account?.loadouts ||
            sanitized.loadouts ||
            undefined,
          inventory: Array.isArray(data.inventory)
            ? data.inventory
            : sanitized.inventory || [],
          inventoryByAvatar:
            data.inventoryByAvatar ||
            data.account?.inventoryByAvatar ||
            sanitized.inventoryByAvatar ||
            undefined,
          equippedGearByAvatar:
            data.equippedGearByAvatar ||
            data.account?.equippedGearByAvatar ||
            sanitized.equippedGearByAvatar ||
            {},
          gearEnhancementsByAvatar:
            data.gearEnhancementsByAvatar ||
            data.account?.gearEnhancementsByAvatar ||
            sanitized.gearEnhancementsByAvatar ||
            {},
          quickSlotsByAvatar:
            data.quickSlotsByAvatar ||
            data.account?.quickSlotsByAvatar ||
            sanitized.quickSlotsByAvatar ||
            {},
          bossKills: data.bossKills ?? sanitized.bossKills ?? 0,
          talentsByAvatar:
            data.talentsByAvatar ||
            data.account?.talentsByAvatar ||
            sanitized.talentsByAvatar ||
            {},
          talentResetState:
            data.talentResetState ||
            data.account?.talentResetState ||
            sanitized.talentResetState ||
            undefined,
          pendingOfflineSync: false,
        },
        storage,
      );
      return {
        ok: true,
        localOnly: false,
        account: saved.account,
        sessionToken: saved.sessionToken,
        restoreCode: saved.restoreCode,
        skills: saved.skills,
        characters: saved.characters,
        loadouts: saved.loadouts,
        inventory: saved.inventory,
        inventoryByAvatar: saved.inventoryByAvatar,
        equippedGearByAvatar: saved.equippedGearByAvatar,
        gearEnhancementsByAvatar: saved.gearEnhancementsByAvatar,
        quickSlotsByAvatar: saved.quickSlotsByAvatar,
        bossKills: saved.bossKills,
        talentsByAvatar: saved.talentsByAvatar,
        talentResetState: saved.talentResetState,
      };
    } catch {
      if (attempt < totalAttempts - 1 && attempt < 1) {
        await new Promise((r) => setTimeout(r, 250));
        continue;
      }
      return saveLocalFallback();
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  return saveLocalFallback();
}

export async function restoreCharacterAccount({
  restoreCode,
  force = false,
  fetchImpl = globalThis.fetch,
  apiBaseUrl = getAccountApiBaseUrl(),
  storage = globalThis.localStorage,
} = {}) {
  const normalized = normalizeClientRestoreCode(restoreCode || "");
  if (!normalized) {
    return {
      ok: false,
      error: "INVALID_CODE",
      message:
        "Mã khôi phục nhân vật phải gồm đúng 10 ký tự hợp lệ (không dùng 0, O, 1, I, L).",
    };
  }
  if (typeof fetchImpl !== "function") {
    return {
      ok: false,
      offline: true,
      error: "OFFLINE",
      message: "Máy chủ chưa sẵn sàng để khôi phục mã.",
    };
  }

  try {
    const res = await fetchImpl(`${apiBaseUrl}/api/account/restore`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        restoreCode: normalized,
        ...(force ? { force: true } : {}),
      }),
    });
    const { isHtmlFallback, data } = await readJsonSafe(res);
    if (isHtmlFallback || res.status === 405 || res.status >= 500) {
      return {
        ok: false,
        offline: true,
        error: "OFFLINE",
        message: "Máy chủ tài khoản tạm thời chưa kết nối được.",
      };
    }
    if (res.ok && data?.ok && data.requiresConfirm) {
      return {
        ok: false,
        requiresConfirm: true,
        accountOnline: Boolean(data.accountOnline),
        account: data.account || null,
        message:
          data.message ||
          "Nhân vật này đang online. Bạn vẫn muốn đăng nhập và đăng xuất phiên cũ?",
      };
    }
    if (!res.ok || !data?.ok || !data.account) {
      return {
        ok: false,
        error: data?.error || "NOT_FOUND",
        message:
          data?.message || "Không tìm thấy nhân vật khớp với mã khôi phục này.",
      };
    }
    const formattedCode = formatClientRestoreCode(normalized);
    const saved = saveStoredAccount(
      {
        sessionToken: data.sessionToken || null,
        restoreCode: formattedCode,
        account: data.account,
        skills: Array.isArray(data.skills) ? data.skills : [],
        characters: Array.isArray(data.characters)
          ? data.characters
          : data.account?.characters || [],
        loadouts: data.loadouts || data.account?.loadouts || undefined,
        inventory: Array.isArray(data.inventory)
          ? data.inventory
          : data.account?.inventory || [],
        inventoryByAvatar:
          data.inventoryByAvatar || data.account?.inventoryByAvatar || undefined,
        equippedGearByAvatar:
          data.equippedGearByAvatar || data.account?.equippedGearByAvatar || {},
        gearEnhancementsByAvatar:
          data.gearEnhancementsByAvatar || data.account?.gearEnhancementsByAvatar || {},
        quickSlotsByAvatar:
          data.quickSlotsByAvatar || data.account?.quickSlotsByAvatar || {},
        bossKills: data.bossKills ?? data.account?.bossKills ?? 0,
        talentsByAvatar:
          data.talentsByAvatar || data.account?.talentsByAvatar || {},
        talentResetState:
          data.talentResetState || data.account?.talentResetState || undefined,
        pendingOfflineSync: false,
      },
      storage,
    );
    return {
      ok: true,
      account: saved.account,
      sessionToken: saved.sessionToken,
      restoreCode: saved.restoreCode,
      inventory: saved.inventory,
      inventoryByAvatar: saved.inventoryByAvatar,
      equippedGearByAvatar: saved.equippedGearByAvatar,
      gearEnhancementsByAvatar: saved.gearEnhancementsByAvatar,
      quickSlotsByAvatar: saved.quickSlotsByAvatar,
      skills: saved.skills,
      characters: saved.characters,
      loadouts: saved.loadouts,
      bossKills: saved.bossKills,
      talentsByAvatar: saved.talentsByAvatar,
      talentResetState: saved.talentResetState,
    };
  } catch {
    return {
      ok: false,
      offline: true,
      error: "OFFLINE",
      message: "Không kết nối được tới máy chủ để kiểm tra mã.",
    };
  }
}

export async function fetchCurrentAccount({
  sessionToken,
  fetchImpl = globalThis.fetch,
  apiBaseUrl = getAccountApiBaseUrl(),
  storage = globalThis.localStorage,
  timeoutMs = 5000,
} = {}) {
  if (!sessionToken || typeof fetchImpl !== "function") {
    return { ok: false, offline: true };
  }
  const reqTimeoutMs = Math.max(400, Number(timeoutMs) || 5000);
  const controller =
    typeof AbortController === "function" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), reqTimeoutMs) : null;
  try {
    const res = await fetchImpl(`${apiBaseUrl}/api/account/me`, {
      method: "GET",
      headers: { Authorization: `Bearer ${sessionToken}` },
      cache: "no-store",
      ...(controller ? { signal: controller.signal } : {}),
    });
    const { isHtmlFallback, data } = await readJsonSafe(res);
    if (isHtmlFallback || res.status === 404 || res.status === 405 || res.status >= 500) {
      return { ok: false, offline: true };
    }
    if (res.status === 401) {
      return {
        ok: false,
        unauthorized: true,
        message: "Phiên nhân vật cũ đã hết hạn hoặc đã khôi phục ở máy khác.",
      };
    }
    if (!res.ok || !data?.ok || !data.account) {
      return { ok: false, offline: true };
    }
    const existing = loadStoredAccount(storage);
    if (hasHigherLocalProgress(existing, data)) {
      const merged = mergeAccountSnapshots(existing, data);
      const mergedSaved = saveStoredAccount(
        {
          sessionToken,
          account: merged.account,
          skills: merged.skills,
          characters: merged.characters,
          loadouts: merged.loadouts,
          inventory: merged.inventory,
          inventoryByAvatar: merged.inventoryByAvatar,
          equippedGearByAvatar: merged.equippedGearByAvatar,
          gearEnhancementsByAvatar: merged.gearEnhancementsByAvatar,
          quickSlotsByAvatar: merged.quickSlotsByAvatar,
          bossKills: merged.bossKills,
          talentsByAvatar: merged.talentsByAvatar,
          talentResetState: merged.talentResetState,
          pendingOfflineSync: true,
        },
        storage,
      );
      const synced = await syncAccountProgress({
        sessionToken,
        fetchImpl,
        apiBaseUrl,
        storage,
        timeoutMs: reqTimeoutMs,
      });
      if (synced?.ok && synced.account) {
        return { ...synced, syncedFromLocal: true };
      }
      if (synced?.unauthorized) {
        return {
          ok: false,
          unauthorized: true,
          message:
            synced.message ||
            "Phiên nhân vật cũ đã hết hạn hoặc đã khôi phục ở máy khác.",
        };
      }
      return {
        ok: true,
        offlineFallback: true,
        account: mergedSaved.account,
        inventory: mergedSaved.inventory,
        inventoryByAvatar: mergedSaved.inventoryByAvatar,
        equippedGearByAvatar: mergedSaved.equippedGearByAvatar,
        gearEnhancementsByAvatar: mergedSaved.gearEnhancementsByAvatar,
        quickSlotsByAvatar: mergedSaved.quickSlotsByAvatar,
        skills: mergedSaved.skills,
        characters: mergedSaved.characters,
        loadouts: mergedSaved.loadouts,
        bossKills: mergedSaved.bossKills,
        talentsByAvatar: mergedSaved.talentsByAvatar,
        talentResetState: mergedSaved.talentResetState,
      };
    }
    const saved = saveStoredAccount(
      {
        sessionToken,
        account: data.account,
        ...(Array.isArray(data.skills) ? { skills: data.skills } : {}),
        ...(Array.isArray(data.characters)
          ? { characters: data.characters }
          : Array.isArray(data.account?.characters)
            ? { characters: data.account.characters }
            : {}),
        ...(data.loadouts || data.account?.loadouts
          ? { loadouts: data.loadouts || data.account?.loadouts }
          : {}),
        ...(Array.isArray(data.inventory) || Array.isArray(data.account?.inventory)
          ? { inventory: data.inventory || data.account?.inventory }
          : {}),
        ...(data.inventoryByAvatar || data.account?.inventoryByAvatar
          ? { inventoryByAvatar: data.inventoryByAvatar || data.account?.inventoryByAvatar }
          : {}),
        ...(data.equippedGearByAvatar || data.account?.equippedGearByAvatar
          ? {
              equippedGearByAvatar:
                data.equippedGearByAvatar || data.account?.equippedGearByAvatar,
            }
          : {}),
        ...(data.gearEnhancementsByAvatar || data.account?.gearEnhancementsByAvatar
          ? {
              gearEnhancementsByAvatar:
                data.gearEnhancementsByAvatar || data.account?.gearEnhancementsByAvatar,
            }
          : {}),
        ...(data.quickSlotsByAvatar || data.account?.quickSlotsByAvatar
          ? {
              quickSlotsByAvatar:
                data.quickSlotsByAvatar || data.account?.quickSlotsByAvatar,
            }
          : {}),
        ...(Number.isFinite(Number(data.bossKills ?? data.account?.bossKills))
          ? {
              bossKills: Math.max(
                0,
                Math.floor(Number(data.bossKills ?? data.account?.bossKills)),
              ),
            }
          : {}),
        ...(data.talentsByAvatar || data.account?.talentsByAvatar
          ? {
              talentsByAvatar:
                data.talentsByAvatar || data.account?.talentsByAvatar,
            }
          : {}),
        ...(data.talentResetState || data.account?.talentResetState
          ? {
              talentResetState:
                data.talentResetState || data.account?.talentResetState,
            }
          : {}),
        pendingOfflineSync: false,
      },
      storage,
    );
    return {
      ok: true,
      account: saved.account,
      inventory: saved.inventory,
      inventoryByAvatar: saved.inventoryByAvatar,
      equippedGearByAvatar: saved.equippedGearByAvatar,
      gearEnhancementsByAvatar: saved.gearEnhancementsByAvatar,
      quickSlotsByAvatar: saved.quickSlotsByAvatar,
      skills: saved.skills,
      characters: saved.characters,
      loadouts: saved.loadouts,
      bossKills: saved.bossKills,
      talentsByAvatar: saved.talentsByAvatar,
      talentResetState: saved.talentResetState,
    };
  } catch {
    return { ok: false, offline: true };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function updateCharacterSelection({
  sessionToken,
  selectedAvatar,
  name,
  fetchImpl = globalThis.fetch,
  apiBaseUrl = getAccountApiBaseUrl(),
  storage = globalThis.localStorage,
} = {}) {
  const existing = loadStoredAccount(storage);
  if (existing?.account) {
    const nextAvatar =
      typeof selectedAvatar === "string"
        ? cleanAvatarId(selectedAvatar)
        : existing.account.selectedAvatar;
    const chars = existing.characters || existing.account.characters || [];
    const matchedChar = chars.find((c) => c.avatarId === nextAvatar) || null;
    const nextInv = existing.inventoryByAvatar?.[nextAvatar] || [];
    const updatedLocal = {
      ...existing.account,
      selectedAvatar: nextAvatar,
      inventory: nextInv,
      ...(matchedChar
        ? {
            level: matchedChar.level,
            exp: matchedChar.exp,
            nextLevelExp: matchedChar.nextLevelExp,
            coins: Math.max(0, Math.floor(Number(matchedChar.coins) || 0)),
            title: matchedChar.title,
          }
        : {}),
      ...(typeof name === "string" && cleanPlayerName(name)
        ? { name: cleanPlayerName(name) }
        : {}),
    };
    saveStoredAccount(
      {
        account: updatedLocal,
        inventoryByAvatar: existing.inventoryByAvatar || {},
      },
      storage,
    );
  }
  if (!sessionToken || typeof fetchImpl !== "function") {
    const afterLocal = loadStoredAccount(storage);
    return {
      ok: true,
      localOnly: true,
      account: afterLocal?.account || null,
      characters: afterLocal?.characters || [],
      inventory: afterLocal?.inventory || [],
      inventoryByAvatar: afterLocal?.inventoryByAvatar || {},
    };
  }
  try {
    const res = await fetchImpl(`${apiBaseUrl}/api/account/character`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({ selectedAvatar, name }),
    });
    const { data } = await readJsonSafe(res);
    if (res.ok && data?.ok && data.account) {
      const saved = saveStoredAccount(
        {
          account: data.account,
          ...(Array.isArray(data.characters)
            ? { characters: data.characters }
            : Array.isArray(data.account?.characters)
              ? { characters: data.account.characters }
              : {}),
          ...(Array.isArray(data.inventory) || Array.isArray(data.account?.inventory)
            ? { inventory: data.inventory || data.account?.inventory }
            : {}),
          ...(data.inventoryByAvatar || data.account?.inventoryByAvatar
            ? { inventoryByAvatar: data.inventoryByAvatar || data.account?.inventoryByAvatar }
            : {}),
          ...(data.equippedGearByAvatar || data.account?.equippedGearByAvatar
            ? { equippedGearByAvatar: data.equippedGearByAvatar || data.account?.equippedGearByAvatar }
            : {}),
          ...(data.gearEnhancementsByAvatar || data.account?.gearEnhancementsByAvatar
            ? { gearEnhancementsByAvatar: data.gearEnhancementsByAvatar || data.account?.gearEnhancementsByAvatar }
            : {}),
          ...(data.quickSlotsByAvatar || data.account?.quickSlotsByAvatar
            ? { quickSlotsByAvatar: data.quickSlotsByAvatar || data.account?.quickSlotsByAvatar }
            : {}),
        },
        storage,
      );
      return {
        ok: true,
        account: saved.account,
        characters: saved.characters,
        inventory: saved.inventory,
        inventoryByAvatar: saved.inventoryByAvatar,
      };
    }
    return { ok: false };
  } catch {
    return { ok: false };
  }
}

export async function unlockAvatarWithCoins({
  avatarId,
  sessionToken,
  fetchImpl = globalThis.fetch,
  apiBaseUrl = getAccountApiBaseUrl(),
  storage = globalThis.localStorage,
} = {}) {
  if (!sessionToken || typeof fetchImpl !== "function") {
    return {
      ok: false,
      error: "UNAUTHORIZED",
      message: "Cần đăng nhập tài khoản nhân vật để mở khóa bằng Xu.",
    };
  }
  const cleanId = cleanAvatarId(avatarId);
  try {
    const res = await fetchImpl(`${apiBaseUrl}/api/account/unlock-avatar`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({ avatarId: cleanId }),
    });
    const { isHtmlFallback, data } = await readJsonSafe(res);
    if (isHtmlFallback || res.status === 404 || res.status === 405 || res.status >= 500) {
      return {
        ok: false,
        offline: true,
        error: "OFFLINE",
        message: "Máy chủ tài khoản tạm thời chưa kết nối được.",
      };
    }
    if (!res.ok || !data?.ok || !data.account) {
      return {
        ok: false,
        error: data?.error || "UNLOCK_FAILED",
        message: data?.message || "Không thể mở khóa nhân vật lúc này.",
      };
    }
    const saved = saveStoredAccount(
      {
        account: data.account,
        characters: Array.isArray(data.characters)
          ? data.characters
          : data.account?.characters || [],
        ...(data.loadouts || data.account?.loadouts
          ? { loadouts: data.loadouts || data.account?.loadouts }
          : {}),
      },
      storage,
    );
    return {
      ok: true,
      account: saved.account,
      character: data.character || null,
      characters: saved.characters,
      loadouts: saved.loadouts,
      cost: data.cost,
    };
  } catch {
    return {
      ok: false,
      offline: true,
      error: "OFFLINE",
      message: "Lỗi kết nối khi mở khóa nhân vật.",
    };
  }
}

export async function rotateCharacterRestoreCode({
  sessionToken,
  fetchImpl = globalThis.fetch,
  apiBaseUrl = getAccountApiBaseUrl(),
  storage = globalThis.localStorage,
} = {}) {
  if (!sessionToken || typeof fetchImpl !== "function") {
    return {
      ok: false,
      message: "Cần kết nối máy chủ tài khoản để đổi mã mới.",
    };
  }
  try {
    const res = await fetchImpl(`${apiBaseUrl}/api/account/rotate-code`, {
      method: "POST",
      headers: { Authorization: `Bearer ${sessionToken}` },
    });
    const { data } = await readJsonSafe(res);
    if (!res.ok || !data?.ok || !data.restoreCode) {
      return {
        ok: false,
        message: data?.message || "Không thể tạo mã khôi phục mới lúc này.",
      };
    }
    const saved = saveStoredAccount(
      { restoreCode: data.restoreCode, account: data.account },
      storage,
    );
    return {
      ok: true,
      restoreCode: saved.restoreCode,
      account: saved.account,
    };
  } catch {
    return {
      ok: false,
      message: "Lỗi kết nối khi đổi mã khôi phục.",
    };
  }
}

export async function upgradeCharacterSkill({
  skillId,
  avatarId = null,
  characterLevel = null,
  avatarUnlocked = null,
  sessionToken,
  fetchImpl = globalThis.fetch,
  apiBaseUrl = getAccountApiBaseUrl(),
  storage = globalThis.localStorage,
} = {}) {
  const def = getSkillDefinition(skillId);
  if (!def) {
    return {
      ok: false,
      error: "UNKNOWN_SKILL",
      message: "Kỹ năng không tồn tại.",
    };
  }

  const readLocalSkillContext = () => {
    const existing = loadStoredAccount(storage);
    const fallbackAvatar = cleanAvatarId(def.avatarId || avatarId || DEFAULT_AVATAR_ID);
    const baseAccount = existing?.account || {
      name: "Khách Huế",
      level: 1,
      exp: 0,
      coins: 0,
      selectedAvatar: fallbackAvatar,
    };
    const targetAvatarId = cleanAvatarId(def.avatarId || avatarId || baseAccount.selectedAvatar);
    const rawChars = existing?.characters || baseAccount.characters || [];
    const chars =
      Array.isArray(rawChars) && rawChars.length > 0
        ? sanitizeAccountCharacters(rawChars, {
            selectedAvatar: cleanAvatarId(baseAccount.selectedAvatar || targetAvatarId),
            fallbackLevel: baseAccount.level || 1,
            fallbackExp: baseAccount.exp || 0,
            fallbackCoins: baseAccount.coins || 0,
          })
        : buildAccountCharacters({
            selectedAvatar: cleanAvatarId(baseAccount.selectedAvatar || targetAvatarId),
            legacyLevel: Number.isFinite(Number(characterLevel))
              ? Math.max(1, Math.floor(Number(characterLevel)))
              : Math.max(1, Math.floor(Number(baseAccount.level) || 1)),
            legacyExp: Math.max(0, Math.floor(Number(baseAccount.exp) || 0)),
            legacyCoins: Math.max(0, Math.floor(Number(baseAccount.coins) || 0)),
            existing: null,
            isMigration: false,
          });
    const targetChar = chars.find((c) => c.avatarId === targetAvatarId) || null;
    const isTargetActive = targetAvatarId === cleanAvatarId(baseAccount.selectedAvatar);
    const charLevel = Number.isFinite(Number(characterLevel))
      ? Math.max(1, Math.floor(Number(characterLevel)))
      : targetChar?.level || (isTargetActive ? Math.max(1, Math.floor(Number(baseAccount.level) || 1)) : 1);
    const resolvedUnlocked =
      typeof avatarUnlocked === "boolean"
        ? avatarUnlocked
        : isAvatarUnlockedForAccount(targetAvatarId, {
            characters: chars,
            level: charLevel,
          });
    const currentCoins = targetChar
      ? Math.max(0, Math.floor(Number(targetChar.coins) || 0))
      : isTargetActive
        ? Math.max(0, Math.floor(Number(baseAccount.coins) || 0))
        : 0;
    const skills = sanitizeAccountSkills(existing?.skills || baseAccount.skills || []);
    const existingSkill = skills.find((s) => s.skillId === def.id);
    const currentRank = existingSkill ? existingSkill.skillLevel : SKILL_MIN_RANK;
    const check = canUpgradeSkill({
      def,
      currentRank,
      characterLevel: charLevel,
      avatarUnlocked: resolvedUnlocked,
      coins: currentCoins,
    });
    return {
      existing,
      baseAccount,
      targetAvatarId,
      chars,
      isTargetActive,
      currentCoins,
      skills,
      check,
    };
  };

  const commitLocal = () => {
    const {
      baseAccount,
      targetAvatarId,
      chars,
      isTargetActive,
      currentCoins,
      skills,
      check,
    } = readLocalSkillContext();
    if (!check.ok) {
      return {
        ok: false,
        error: check.error,
        message: check.message,
        requiredLevel: check.requiredLevel ?? null,
        unlockLevel: check.unlockLevel ?? null,
        nextRank: check.nextRank ?? null,
        cost: check.cost ?? null,
        shortfall: check.shortfall ?? null,
      };
    }
    const nextCoins = Math.max(0, currentCoins - check.cost);
    const nextCharacters = chars.map((c) =>
      c.avatarId === targetAvatarId ? { ...c, coins: nextCoins } : c,
    );
    const nextSkills = [
      ...skills.filter((s) => s.skillId !== def.id),
      { skillId: def.id, skillLevel: check.nextRank, slot: def.slot },
    ];
    const nextAccount = isTargetActive
      ? { ...baseAccount, coins: nextCoins, characters: nextCharacters, skills: nextSkills }
      : { ...baseAccount, characters: nextCharacters, skills: nextSkills };
    const saved = saveStoredAccount(
      {
        account: nextAccount,
        skills: nextSkills,
        characters: nextCharacters,
        pendingOfflineSync: true,
      },
      storage,
    );
    return {
      ok: true,
      localOnly: true,
      account: saved.account,
      skill: { skillId: def.id, skillLevel: check.nextRank, slot: def.slot },
      skills: saved.skills,
      characters: saved.characters,
      loadouts: saved.loadouts,
      cost: check.cost,
    };
  };

  if (!sessionToken || typeof fetchImpl !== "function") {
    return commitLocal();
  }

  const existingBefore = loadStoredAccount(storage);
  if (existingBefore?.pendingOfflineSync) {
    const syncRes = await syncAccountProgress({
      sessionToken,
      fetchImpl,
      apiBaseUrl,
      storage,
      timeoutMs: 3500,
    });
    if (syncRes?.offline) {
      return commitLocal();
    }
  }

  const postSkillUpgrade = () =>
    fetchImpl(`${apiBaseUrl}/api/account/skills/upgrade`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({ skillId: def.id }),
    });

  try {
    let res = await postSkillUpgrade();
    let { isHtmlFallback, data } = await readJsonSafe(res);
    if (isHtmlFallback || res.status === 404 || res.status === 405 || res.status >= 500) {
      return commitLocal();
    }
    if (res.status === 400 && !data?.ok) {
      const localCtx = readLocalSkillContext();
      if (localCtx.check.ok) {
        const syncRes = await syncAccountProgress({
          sessionToken,
          fetchImpl,
          apiBaseUrl,
          storage,
          timeoutMs: 3500,
        });
        if (syncRes?.offline) {
          return commitLocal();
        }
        if (syncRes?.ok) {
          res = await postSkillUpgrade();
          ({ isHtmlFallback, data } = await readJsonSafe(res));
          if (isHtmlFallback || res.status === 404 || res.status === 405 || res.status >= 500) {
            return commitLocal();
          }
        }
      }
    }
    if (!res.ok || !data?.ok || !data.account) {
      return {
        ok: false,
        error: data?.error || "UPGRADE_FAILED",
        message: data?.message || "Không thể nâng cấp kỹ năng lúc này.",
        requiredLevel: data?.requiredLevel ?? null,
        unlockLevel: data?.unlockLevel ?? null,
        nextRank: data?.nextRank ?? null,
        cost: data?.cost ?? null,
        shortfall: data?.shortfall ?? null,
      };
    }
    const saved = saveStoredAccount(
      {
        account: data.account,
        skills: Array.isArray(data.skills) ? data.skills : undefined,
        characters: Array.isArray(data.characters)
          ? data.characters
          : data.account?.characters || undefined,
        ...(data.loadouts || data.account?.loadouts
          ? { loadouts: data.loadouts || data.account?.loadouts }
          : {}),
        pendingOfflineSync: false,
      },
      storage,
    );
    return {
      ok: true,
      localOnly: false,
      account: saved.account,
      skill: data.skill,
      skills: saved.skills,
      characters: saved.characters,
      loadouts: saved.loadouts,
      cost: data.cost,
    };
  } catch {
    return commitLocal();
  }
}

export async function updateCharacterSkillLoadout({
  avatarId,
  loadout,
  characterLevel = null,
  avatarUnlocked = null,
  sessionToken,
  fetchImpl = globalThis.fetch,
  apiBaseUrl = getAccountApiBaseUrl(),
  storage = globalThis.localStorage,
} = {}) {
  const cleanId = cleanAvatarId(avatarId || DEFAULT_AVATAR_ID);
  const existing = loadStoredAccount(storage);
  const chars = existing?.characters || existing?.account?.characters || [];
  const matchedChar = chars.find((c) => c.avatarId === cleanId) || null;
  const resolvedLevel = Number.isFinite(Number(characterLevel))
    ? Math.max(1, Math.floor(Number(characterLevel)))
    : matchedChar
      ? matchedChar.level
      : cleanId === cleanAvatarId(existing?.account?.selectedAvatar || cleanId)
        ? Math.max(1, Math.floor(Number(existing?.account?.level) || 1))
        : 1;
  const resolvedUnlocked =
    typeof avatarUnlocked === "boolean"
      ? avatarUnlocked
      : chars.length > 0
        ? isAvatarUnlockedForAccount(cleanId, {
            characters: chars,
            level: resolvedLevel,
          })
        : true;

  const localCheck = validateSkillLoadoutUpdate({
    loadout,
    avatarId: cleanId,
    characterLevel: resolvedLevel,
    avatarUnlocked: resolvedUnlocked,
  });

  const commitLocal = () => {
    if (!localCheck.ok) {
      return {
        ok: false,
        error: localCheck.error,
        message: localCheck.message,
        requiredLevel: localCheck.requiredLevel ?? null,
      };
    }
    const nextLoadouts = {
      ...(existing?.loadouts || {}),
      [cleanId]: localCheck.loadout,
    };
    const saved = saveStoredAccount(
      { loadouts: nextLoadouts, pendingOfflineSync: true },
      storage,
    );
    return {
      ok: true,
      localOnly: true,
      account: saved.account,
      loadouts: saved.loadouts,
      loadout: saved.loadouts?.[cleanId] || localCheck.loadout,
    };
  };

  if (!sessionToken || typeof fetchImpl !== "function") {
    return commitLocal();
  }
  if (existing?.pendingOfflineSync) {
    const syncRes = await syncAccountProgress({
      sessionToken,
      fetchImpl,
      apiBaseUrl,
      storage,
      timeoutMs: 3500,
    });
    if (syncRes?.offline) return commitLocal();
  }

  try {
    const res = await fetchImpl(`${apiBaseUrl}/api/account/skills/loadout`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({ avatarId: cleanId, loadout }),
    });
    const { isHtmlFallback, data } = await readJsonSafe(res);
    if (isHtmlFallback || res.status === 404 || res.status === 405 || res.status >= 500) {
      return commitLocal();
    }
    if (!res.ok || !data?.ok || !data.account) {
      return {
        ok: false,
        error: data?.error || "LOADOUT_UPDATE_FAILED",
        message: data?.message || "Không thể cập nhật bộ kỹ năng lúc này.",
        requiredLevel: data?.requiredLevel ?? null,
      };
    }
    const saved = saveStoredAccount(
      {
        account: data.account,
        characters: Array.isArray(data.characters)
          ? data.characters
          : data.account?.characters || undefined,
        loadouts: data.loadouts || data.account?.loadouts || undefined,
        pendingOfflineSync: false,
      },
      storage,
    );
    return {
      ok: true,
      localOnly: false,
      account: saved.account,
      characters: saved.characters,
      loadouts: saved.loadouts,
      loadout: data.loadout || saved.loadouts?.[cleanId] || null,
    };
  } catch {
    return commitLocal();
  }
}

export async function buyShopItem({
  npcId,
  itemId,
  qty = 1,
  avatarId = null,
  sessionToken,
  fetchImpl = globalThis.fetch,
  apiBaseUrl = getAccountApiBaseUrl(),
  storage = globalThis.localStorage,
} = {}) {
  const npc = getNpcMerchant(npcId);
  const def = getItemDefinition(itemId);
  const cleanQty = Math.floor(Number(qty) || 0);
  if (!npc) {
    return { ok: false, error: "UNKNOWN_NPC", message: "Không tìm thấy NPC bán hàng này." };
  }
  if (!def || !canNpcSellItem(npc, def.id) || def.buyPrice <= 0) {
    return { ok: false, error: "NOT_IN_STOCK", message: "Mặt hàng này không có tại quầy." };
  }
  if (cleanQty < 1 || cleanQty > 50) {
    return { ok: false, error: "BAD_QTY", message: "Số lượng mua phải từ 1 đến 50." };
  }

  const targetAvatarParam = typeof avatarId === "string" && avatarId ? cleanAvatarId(avatarId) : null;
  if (targetAvatarParam && def.category === "equipment" && !isItemOwnedByAvatar(def, targetAvatarParam)) {
    const mismatch = canCharacterEquipItem(def, {
      avatarId: targetAvatarParam,
      characterLevel: 99,
      classId: getClassArchetypeForAvatar(targetAvatarParam)?.id || null,
      unlocked: true,
    });
    return {
      ok: false,
      error: mismatch.reason || "AVATAR_MISMATCH",
      message: mismatch.message || "Trang bị này thuộc về nhân vật khác.",
    };
  }

  const commitLocal = () => {
    const existing = loadStoredAccount(storage);
    const baseAccount = existing?.account || {
      name: "Khách Huế",
      level: 1,
      exp: 0,
      coins: 0,
      selectedAvatar: targetAvatarParam || DEFAULT_AVATAR_ID,
    };
    const activeAvatarId = cleanAvatarId(
      targetAvatarParam || baseAccount.selectedAvatar || DEFAULT_AVATAR_ID,
    );
    if (def.category === "equipment" && !isItemOwnedByAvatar(def, activeAvatarId)) {
      const mismatch = canCharacterEquipItem(def, {
        avatarId: activeAvatarId,
        characterLevel: 99,
        classId: getClassArchetypeForAvatar(activeAvatarId)?.id || null,
        unlocked: true,
      });
      return {
        ok: false,
        error: mismatch.reason || "AVATAR_MISMATCH",
        message: mismatch.message || "Trang bị này thuộc về nhân vật khác.",
      };
    }
    const existingChars = sanitizeAccountCharacters(
      existing?.characters || baseAccount.characters,
      {
        selectedAvatar: cleanAvatarId(baseAccount.selectedAvatar || activeAvatarId),
        fallbackLevel: baseAccount.level || 1,
        fallbackExp: baseAccount.exp || 0,
        fallbackCoins: baseAccount.coins || 0,
      },
    );
    const invByAvatar = sanitizeInventoryByAvatar(
      existing?.inventoryByAvatar || baseAccount.inventoryByAvatar || {},
      {
        characters: existingChars,
        fallbackInventory: existing?.inventory || baseAccount.inventory || [],
        fallbackAvatarId: cleanAvatarId(baseAccount.selectedAvatar || activeAvatarId),
      },
    );
    const invMap = inventoryListToMap(invByAvatar[activeAvatarId] || []);
    const currentQty = invMap[def.id] || 0;
    if (currentQty + cleanQty > def.maxStack) {
      return {
        ok: false,
        error: "STACK_FULL",
        message: `Balo nhân vật chỉ chứa tối đa ${def.maxStack} ${def.shortName || def.name}.`,
      };
    }
    const activeChar = existingChars.find((c) => c.avatarId === activeAvatarId) || null;
    const cost = def.buyPrice * cleanQty;
    const curCoins = activeChar
      ? Math.max(0, Math.floor(Number(activeChar.coins) || 0))
      : Math.max(0, Math.floor(Number(baseAccount.coins) || 0));
    if (curCoins < cost) {
      return {
        ok: false,
        error: "INSUFFICIENT_COINS",
        message: `Chưa đủ Xu (${cost} Xu · thiếu ${cost - curCoins} Xu).`,
      };
    }
    const nextCoins = curCoins - cost;
    const nextChars = existingChars.map((c) =>
      c.avatarId === activeAvatarId ? { ...c, coins: nextCoins } : c,
    );
    invMap[def.id] = currentQty + cleanQty;
    const now = Date.now();
    invByAvatar[activeAvatarId] = inventoryMapToList(invMap, now);
    const selectedId = cleanAvatarId(baseAccount.selectedAvatar || activeAvatarId);
    const selectedChar = nextChars.find((c) => c.avatarId === selectedId) || null;
    const nextAccount = {
      ...baseAccount,
      coins: selectedChar ? selectedChar.coins : nextCoins,
      inventory: invByAvatar[selectedId] || [],
      inventoryByAvatar: invByAvatar,
      ...(nextChars.length > 0 ? { characters: nextChars } : {}),
    };
    const saved = saveStoredAccount(
      {
        account: nextAccount,
        inventory: invByAvatar[selectedId] || [],
        inventoryByAvatar: invByAvatar,
        ...(nextChars.length > 0 ? { characters: nextChars } : {}),
        pendingOfflineSync: true,
      },
      storage,
    );
    return {
      ok: true,
      localOnly: true,
      account: saved.account,
      coins: saved.account?.coins ?? curCoins - cost,
      inventory: saved.inventory,
      inventoryByAvatar: saved.inventoryByAvatar,
      equippedGearByAvatar: saved.equippedGearByAvatar,
      gearEnhancementsByAvatar: saved.gearEnhancementsByAvatar,
      quickSlotsByAvatar: saved.quickSlotsByAvatar,
      characters: saved.characters,
      npcId: npc.id,
      item: def,
      qty: cleanQty,
      cost,
    };
  };

  if (!sessionToken || typeof fetchImpl !== "function") {
    return commitLocal();
  }
  const existingBeforeBuy = loadStoredAccount(storage);
  if (existingBeforeBuy?.pendingOfflineSync) {
    const syncRes = await syncAccountProgress({
      sessionToken,
      fetchImpl,
      apiBaseUrl,
      storage,
      timeoutMs: 3500,
    });
    if (syncRes?.offline) return commitLocal();
  }

  try {
    const res = await fetchImpl(`${apiBaseUrl}/api/account/shop/buy`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({
        npcId: npc.id,
        itemId: def.id,
        qty: cleanQty,
        ...(targetAvatarParam ? { avatarId: targetAvatarParam } : {}),
      }),
    });
    const { isHtmlFallback, data } = await readJsonSafe(res);
    if (isHtmlFallback || res.status === 404 || res.status === 405 || res.status >= 500) {
      return commitLocal();
    }
    if (!res.ok || !data?.ok || !data.account) {
      return {
        ok: false,
        error: data?.error || "SHOP_BUY_FAILED",
        message: data?.message || "Không thể mua vật phẩm lúc này.",
      };
    }
    const saved = saveStoredAccount(
      {
        account: data.account,
        inventory: Array.isArray(data.inventory) ? data.inventory : data.account?.inventory,
        inventoryByAvatar: data.inventoryByAvatar || data.account?.inventoryByAvatar,
        equippedGearByAvatar: data.equippedGearByAvatar || data.account?.equippedGearByAvatar,
        gearEnhancementsByAvatar:
          data.gearEnhancementsByAvatar || data.account?.gearEnhancementsByAvatar,
        quickSlotsByAvatar: data.quickSlotsByAvatar || data.account?.quickSlotsByAvatar,
        characters: Array.isArray(data.characters) ? data.characters : data.account?.characters,
        pendingOfflineSync: false,
      },
      storage,
    );
    return {
      ok: true,
      localOnly: false,
      account: saved.account,
      coins: saved.account?.coins ?? data.coins,
      inventory: saved.inventory,
      inventoryByAvatar: saved.inventoryByAvatar,
      equippedGearByAvatar: saved.equippedGearByAvatar,
      gearEnhancementsByAvatar: saved.gearEnhancementsByAvatar,
      quickSlotsByAvatar: saved.quickSlotsByAvatar,
      characters: saved.characters,
      npcId: data.npcId || npc.id,
      item: data.item || def,
      qty: data.qty ?? cleanQty,
      cost: data.cost ?? def.buyPrice * cleanQty,
    };
  } catch {
    return commitLocal();
  }
}

export async function sellShopItem({
  npcId,
  itemId = null,
  qty = 1,
  mode = "single",
  avatarId = null,
  sessionToken,
  fetchImpl = globalThis.fetch,
  apiBaseUrl = getAccountApiBaseUrl(),
  storage = globalThis.localStorage,
} = {}) {
  const npc = getNpcMerchant(npcId);
  if (!npc) {
    return { ok: false, error: "UNKNOWN_NPC", message: "Không tìm thấy NPC thu mua này." };
  }
  const sellMode =
    mode === "quick-sell-loot" || mode === "quick-sell-gear-epic" ? mode : "single";
  const targetAvatarParam = typeof avatarId === "string" && avatarId ? cleanAvatarId(avatarId) : null;

  const commitLocal = () => {
    const existing = loadStoredAccount(storage);
    const baseAccount = existing?.account || {
      name: "Khách Huế",
      level: 1,
      exp: 0,
      coins: 0,
      selectedAvatar: targetAvatarParam || DEFAULT_AVATAR_ID,
    };
    const activeAvatarId = cleanAvatarId(
      targetAvatarParam || baseAccount.selectedAvatar || DEFAULT_AVATAR_ID,
    );
    const existingChars = sanitizeAccountCharacters(
      existing?.characters || baseAccount.characters,
      {
        selectedAvatar: cleanAvatarId(baseAccount.selectedAvatar || activeAvatarId),
        fallbackLevel: baseAccount.level || 1,
        fallbackExp: baseAccount.exp || 0,
        fallbackCoins: baseAccount.coins || 0,
      },
    );
    const invByAvatar = sanitizeInventoryByAvatar(
      existing?.inventoryByAvatar || baseAccount.inventoryByAvatar || {},
      {
        characters: existingChars,
        fallbackInventory: existing?.inventory || baseAccount.inventory || [],
        fallbackAvatarId: cleanAvatarId(baseAccount.selectedAvatar || activeAvatarId),
      },
    );
    const invMap = inventoryListToMap(invByAvatar[activeAvatarId] || []);
    const gearMap = existing?.equippedGearByAvatar || {};
    const enhMap = sanitizeGearEnhancementsMap(
      existing?.gearEnhancementsByAvatar || baseAccount.gearEnhancementsByAvatar || {},
      { characters: existingChars, inventoryByAvatar: invByAvatar },
    );
    let gainedCoins = 0;
    const soldItems = [];

    if (sellMode === "quick-sell-loot") {
      for (const [id, curQty] of Object.entries(invMap)) {
        const def = getItemDefinition(id);
        if (!def || def.category !== "loot_material" || def.sellPrice <= 0 || curQty <= 0) {
          continue;
        }
        const value = def.sellPrice * curQty;
        gainedCoins += value;
        soldItems.push({ itemId: def.id, name: def.name, qty: curQty, coins: value });
        delete invMap[id];
      }
      if (soldItems.length === 0) {
        return {
          ok: false,
          error: "NO_LOOT_TO_SELL",
          message: "Không có chiến lợi phẩm nào trong balo để bán nhanh.",
        };
      }
    } else if (sellMode === "quick-sell-gear-epic") {
      const plan = computeQuickSellEquipmentPlan(invMap, {
        equippedGear: gearMap[activeAvatarId] || {},
        gearEnhancements: enhMap[activeAvatarId] || {},
      });
      if (plan.soldItems.length === 0) {
        return {
          ok: false,
          error: "NO_GEAR_TO_SELL",
          message: "Không có trang bị từ Sử thi trở về trước nào dư để bán nhanh.",
        };
      }
      for (const sold of plan.soldItems) {
        const nextQty = (invMap[sold.itemId] || 0) - sold.qty;
        if (nextQty > 0) invMap[sold.itemId] = nextQty;
        else delete invMap[sold.itemId];
        soldItems.push(sold);
      }
      gainedCoins = plan.gainedCoins;
    } else {
      const def = getItemDefinition(itemId);
      const cleanQty = Math.floor(Number(qty) || 0);
      if (!def || def.sellPrice <= 0 || cleanQty < 1 || cleanQty > 99) {
        return {
          ok: false,
          error: "INVALID_SELL",
          message: "Vật phẩm hoặc số lượng bán không hợp lệ.",
        };
      }
      const owned = invMap[def.id] || 0;
      if (owned < cleanQty) {
        return {
          ok: false,
          error: "INSUFFICIENT_ITEMS",
          message: `Bạn chỉ có ${owned} ${def.shortName || def.name}.`,
        };
      }
      const equippedCopies = countEquippedCopiesForAvatar(gearMap[activeAvatarId], def.id);
      if (owned - cleanQty < equippedCopies) {
        return {
          ok: false,
          error: "ITEM_EQUIPPED",
          message: `${def.name} đang được nhân vật trang bị. Hãy tháo ra trước khi bán.`,
        };
      }
      gainedCoins = def.sellPrice * cleanQty;
      const nextQty = owned - cleanQty;
      if (nextQty > 0) {
        invMap[def.id] = nextQty;
      } else {
        delete invMap[def.id];
        if (enhMap[activeAvatarId]?.[def.id]) {
          const nextAvEnh = { ...enhMap[activeAvatarId] };
          delete nextAvEnh[def.id];
          enhMap[activeAvatarId] = nextAvEnh;
        }
      }
      soldItems.push({ itemId: def.id, name: def.name, qty: cleanQty, coins: gainedCoins });
    }

    const activeChar = existingChars.find((c) => c.avatarId === activeAvatarId) || null;
    const curCoins = activeChar
      ? Math.max(0, Math.floor(Number(activeChar.coins) || 0))
      : Math.max(0, Math.floor(Number(baseAccount.coins) || 0));
    const now = Date.now();
    invByAvatar[activeAvatarId] = inventoryMapToList(invMap, now);
    const nextCoins = curCoins + gainedCoins;
    const nextChars = existingChars.map((c) =>
      c.avatarId === activeAvatarId ? { ...c, coins: nextCoins } : c,
    );
    const selectedId = cleanAvatarId(baseAccount.selectedAvatar || activeAvatarId);
    const selectedChar = nextChars.find((c) => c.avatarId === selectedId) || null;
    const cleanEnhMap = sanitizeGearEnhancementsMap(enhMap, {
      characters: nextChars,
      inventoryByAvatar: invByAvatar,
    });
    const saved = saveStoredAccount(
      {
        account: {
          ...baseAccount,
          coins: selectedChar ? selectedChar.coins : nextCoins,
          inventory: invByAvatar[selectedId] || [],
          inventoryByAvatar: invByAvatar,
          gearEnhancementsByAvatar: cleanEnhMap,
          ...(nextChars.length > 0 ? { characters: nextChars } : {}),
        },
        inventory: invByAvatar[selectedId] || [],
        inventoryByAvatar: invByAvatar,
        gearEnhancementsByAvatar: cleanEnhMap,
        ...(nextChars.length > 0 ? { characters: nextChars } : {}),
        pendingOfflineSync: true,
      },
      storage,
    );
    return {
      ok: true,
      localOnly: true,
      account: saved.account,
      coins: saved.account?.coins ?? nextCoins,
      inventory: saved.inventory,
      inventoryByAvatar: saved.inventoryByAvatar,
      equippedGearByAvatar: saved.equippedGearByAvatar,
      gearEnhancementsByAvatar: saved.gearEnhancementsByAvatar,
      quickSlotsByAvatar: saved.quickSlotsByAvatar,
      characters: saved.characters,
      npcId: npc.id,
      gainedCoins,
      soldItems,
    };
  };

  if (!sessionToken || typeof fetchImpl !== "function") {
    return commitLocal();
  }
  const existingBeforeSell = loadStoredAccount(storage);
  if (existingBeforeSell?.pendingOfflineSync) {
    const syncRes = await syncAccountProgress({
      sessionToken,
      fetchImpl,
      apiBaseUrl,
      storage,
      timeoutMs: 3500,
    });
    if (syncRes?.offline) return commitLocal();
  }

  try {
    const res = await fetchImpl(`${apiBaseUrl}/api/account/shop/sell`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({
        npcId: npc.id,
        ...(targetAvatarParam ? { avatarId: targetAvatarParam } : {}),
        ...(sellMode !== "single" ? { mode: sellMode } : { itemId, qty, mode: "single" }),
      }),
    });
    const { isHtmlFallback, data } = await readJsonSafe(res);
    if (isHtmlFallback || res.status === 404 || res.status === 405 || res.status >= 500) {
      return commitLocal();
    }
    if (!res.ok || !data?.ok || !data.account) {
      return {
        ok: false,
        error: data?.error || "SHOP_SELL_FAILED",
        message: data?.message || "Không thể bán vật phẩm lúc này.",
      };
    }
    const saved = saveStoredAccount(
      {
        account: data.account,
        inventory: Array.isArray(data.inventory) ? data.inventory : data.account?.inventory,
        inventoryByAvatar: data.inventoryByAvatar || data.account?.inventoryByAvatar,
        equippedGearByAvatar: data.equippedGearByAvatar || data.account?.equippedGearByAvatar,
        gearEnhancementsByAvatar:
          data.gearEnhancementsByAvatar || data.account?.gearEnhancementsByAvatar,
        quickSlotsByAvatar: data.quickSlotsByAvatar || data.account?.quickSlotsByAvatar,
        characters: Array.isArray(data.characters) ? data.characters : data.account?.characters,
        pendingOfflineSync: false,
      },
      storage,
    );
    return {
      ok: true,
      localOnly: false,
      account: saved.account,
      coins: saved.account?.coins ?? data.coins,
      inventory: saved.inventory,
      inventoryByAvatar: saved.inventoryByAvatar,
      equippedGearByAvatar: saved.equippedGearByAvatar,
      gearEnhancementsByAvatar: saved.gearEnhancementsByAvatar,
      quickSlotsByAvatar: saved.quickSlotsByAvatar,
      characters: saved.characters,
      npcId: data.npcId || npc.id,
      gainedCoins: data.gainedCoins || 0,
      soldItems: data.soldItems || [],
    };
  } catch {
    return commitLocal();
  }
}

export async function equipCharacterGear({
  avatarId,
  slot,
  itemId = null,
  characterLevel = null,
  sessionToken,
  fetchImpl = globalThis.fetch,
  apiBaseUrl = getAccountApiBaseUrl(),
  storage = globalThis.localStorage,
} = {}) {
  const cleanId = cleanAvatarId(avatarId || DEFAULT_AVATAR_ID);
  if (!GEAR_SLOTS.includes(slot)) {
    return { ok: false, error: "INVALID_SLOT", message: "Ô trang bị không hợp lệ." };
  }

  const commitLocal = () => {
    const existing = loadStoredAccount(storage);
    const baseAccount = existing?.account || {
      name: "Khách Huế",
      level: 1,
      exp: 0,
      coins: 0,
      selectedAvatar: cleanId,
    };
    const chars = existing?.characters || baseAccount.characters || [];
    const charEntry = chars.find((c) => c.avatarId === cleanId);
    const charLevel = Number.isFinite(Number(characterLevel))
      ? Math.max(1, Math.floor(Number(characterLevel)))
      : charEntry?.level || (cleanId === baseAccount.selectedAvatar ? baseAccount.level || 1 : 1);
    const invByAvatar = sanitizeInventoryByAvatar(
      existing?.inventoryByAvatar || baseAccount.inventoryByAvatar || {},
      {
        characters: chars,
        fallbackInventory: existing?.inventory || baseAccount.inventory || [],
        fallbackAvatarId: cleanAvatarId(baseAccount.selectedAvatar || cleanId),
      },
    );
    const invMap = inventoryListToMap(invByAvatar[cleanId] || []);
    const classId = getClassArchetypeForAvatar(cleanId)?.id || null;

    let nextItemId = null;
    if (itemId !== null && itemId !== "") {
      const def = getItemDefinition(itemId);
      if (!def || def.category !== "equipment") {
        return { ok: false, error: "INVALID_GEAR", message: "Trang bị không tồn tại." };
      }
      if (def.slot !== slot) {
        return { ok: false, error: "WRONG_SLOT", message: "Vật phẩm không khớp ô trang bị này." };
      }
      if (!isItemOwnedByAvatar(def, cleanId)) {
        const mismatch = canCharacterEquipItem(def, {
          avatarId: cleanId,
          characterLevel: charLevel,
          classId,
          unlocked: true,
        });
        return {
          ok: false,
          error: mismatch.reason || "AVATAR_MISMATCH",
          message: mismatch.message,
        };
      }
      if ((invMap[def.id] || 0) <= 0) {
        return { ok: false, error: "NOT_OWNED", message: "Nhân vật này chưa sở hữu trang bị này." };
      }
      const equipCheck = canCharacterEquipItem(def, {
        avatarId: cleanId,
        characterLevel: charLevel,
        classId,
        unlocked: true,
      });
      if (!equipCheck.ok) {
        return {
          ok: false,
          error: equipCheck.reason || "AVATAR_MISMATCH",
          requiredLevel: equipCheck.reason === "LEVEL_LOCKED" ? equipCheck.minLevel : undefined,
          message: equipCheck.message,
        };
      }
      nextItemId = def.id;
    }

    const prevMap = existing?.equippedGearByAvatar || {};
    const nextGear = sanitizeCharacterGear(
      { ...(prevMap[cleanId] || {}), [slot]: nextItemId },
      { inventoryMap: invMap, characterLevel: charLevel, classId, avatarId: cleanId },
    );
    const nextMap = { ...prevMap, [cleanId]: nextGear };
    const saved = saveStoredAccount(
      {
        equippedGearByAvatar: nextMap,
        inventoryByAvatar: invByAvatar,
        pendingOfflineSync: true,
      },
      storage,
    );
    return {
      ok: true,
      localOnly: true,
      account: saved.account,
      avatarId: cleanId,
      slot,
      itemId: nextGear[slot],
      equippedGear: saved.equippedGearByAvatar?.[cleanId] || nextGear,
      equippedGearByAvatar: saved.equippedGearByAvatar,
      gearEnhancementsByAvatar: saved.gearEnhancementsByAvatar,
      quickSlotsByAvatar: saved.quickSlotsByAvatar,
      inventory: saved.inventory,
      inventoryByAvatar: saved.inventoryByAvatar,
      characters: saved.characters,
    };
  };

  if (!sessionToken || typeof fetchImpl !== "function") {
    return commitLocal();
  }
  const existingBeforeEquip = loadStoredAccount(storage);
  if (existingBeforeEquip?.pendingOfflineSync) {
    const syncRes = await syncAccountProgress({
      sessionToken,
      fetchImpl,
      apiBaseUrl,
      storage,
      timeoutMs: 3500,
    });
    if (syncRes?.offline) return commitLocal();
  }

  try {
    const res = await fetchImpl(`${apiBaseUrl}/api/account/equipment/equip`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({ avatarId: cleanId, slot, itemId: itemId ?? null }),
    });
    const { isHtmlFallback, data } = await readJsonSafe(res);
    if (isHtmlFallback || res.status === 404 || res.status === 405 || res.status >= 500) {
      return commitLocal();
    }
    if (!res.ok || !data?.ok || !data.account) {
      return {
        ok: false,
        error: data?.error || "EQUIP_FAILED",
        message: data?.message || "Không thể thay đổi trang bị lúc này.",
        requiredLevel: data?.requiredLevel ?? null,
      };
    }
    const saved = saveStoredAccount(
      {
        account: data.account,
        inventory: Array.isArray(data.inventory) ? data.inventory : data.account?.inventory,
        inventoryByAvatar: data.inventoryByAvatar || data.account?.inventoryByAvatar,
        equippedGearByAvatar: data.equippedGearByAvatar || data.account?.equippedGearByAvatar,
        gearEnhancementsByAvatar:
          data.gearEnhancementsByAvatar || data.account?.gearEnhancementsByAvatar,
        quickSlotsByAvatar: data.quickSlotsByAvatar || data.account?.quickSlotsByAvatar,
        characters: Array.isArray(data.characters) ? data.characters : data.account?.characters,
        pendingOfflineSync: false,
      },
      storage,
    );
    return {
      ok: true,
      localOnly: false,
      account: saved.account,
      avatarId: cleanId,
      slot,
      itemId: data.itemId ?? null,
      equippedGear: data.equippedGear || saved.equippedGearByAvatar?.[cleanId] || null,
      equippedGearByAvatar: saved.equippedGearByAvatar,
      gearEnhancementsByAvatar: saved.gearEnhancementsByAvatar,
      quickSlotsByAvatar: saved.quickSlotsByAvatar,
      inventory: saved.inventory,
      inventoryByAvatar: saved.inventoryByAvatar,
      characters: saved.characters,
    };
  } catch {
    return commitLocal();
  }
}

export async function enhanceCharacterGear({
  avatarId,
  itemId,
  sessionToken,
  fetchImpl = globalThis.fetch,
  apiBaseUrl = getAccountApiBaseUrl(),
  storage = globalThis.localStorage,
} = {}) {
  const cleanId = cleanAvatarId(avatarId || DEFAULT_AVATAR_ID);
  const def = getItemDefinition(itemId);
  if (!def || def.category !== "equipment") {
    return {
      ok: false,
      error: "INVALID_GEAR",
      message: "Trang bị cường hóa không hợp lệ.",
    };
  }

  const commitLocal = () => {
    const existing = loadStoredAccount(storage);
    const baseAccount = existing?.account || {
      name: "Khách Huế",
      level: 1,
      exp: 0,
      coins: 0,
      selectedAvatar: cleanId,
    };
    const chars = existing?.characters || baseAccount.characters || [];
    const invByAvatar = sanitizeInventoryByAvatar(
      existing?.inventoryByAvatar || baseAccount.inventoryByAvatar || {},
      {
        characters: chars,
        fallbackInventory: existing?.inventory || baseAccount.inventory || [],
        fallbackAvatarId: cleanAvatarId(baseAccount.selectedAvatar || cleanId),
      },
    );
    const invMap = inventoryListToMap(invByAvatar[cleanId] || []);
    const enhMap = sanitizeGearEnhancementsMap(
      existing?.gearEnhancementsByAvatar || baseAccount.gearEnhancementsByAvatar || {},
      { characters: chars, inventoryByAvatar: invByAvatar },
    );
    const avEnh = { ...(enhMap[cleanId] || {}) };
    const currentLevel = avEnh[def.id] || 0;
    const check = canEnhanceEquipment({
      itemId: def.id,
      inventoryMap: invMap,
      currentLevel,
    });
    if (!check.ok) {
      return {
        ok: false,
        error: check.error,
        message: check.message,
        currentLevel: check.currentLevel,
        requiredDuplicates: check.requiredDuplicates,
        spareCopies: check.spareCopies,
      };
    }

    const nextQty = Math.max(1, (invMap[def.id] || 0) - check.requiredDuplicates);
    invMap[def.id] = nextQty;
    const now = Date.now();
    invByAvatar[cleanId] = inventoryMapToList(invMap, now);
    avEnh[def.id] = check.nextLevel;
    enhMap[cleanId] = avEnh;
    const cleanEnhMap = sanitizeGearEnhancementsMap(enhMap, {
      characters: chars,
      inventoryByAvatar: invByAvatar,
    });
    const selectedId = cleanAvatarId(baseAccount.selectedAvatar || cleanId);
    const saved = saveStoredAccount(
      {
        account: {
          ...baseAccount,
          inventory: invByAvatar[selectedId] || [],
          inventoryByAvatar: invByAvatar,
          gearEnhancementsByAvatar: cleanEnhMap,
        },
        inventory: invByAvatar[selectedId] || [],
        inventoryByAvatar: invByAvatar,
        gearEnhancementsByAvatar: cleanEnhMap,
        characters: chars,
        pendingOfflineSync: true,
      },
      storage,
    );
    return {
      ok: true,
      localOnly: true,
      account: saved.account,
      avatarId: cleanId,
      itemId: def.id,
      item: def,
      previousLevel: check.currentLevel,
      enhanceLevel: check.nextLevel,
      consumedDuplicates: check.requiredDuplicates,
      equippedGear: saved.equippedGearByAvatar?.[cleanId] || null,
      equippedGearByAvatar: saved.equippedGearByAvatar,
      gearEnhancementsByAvatar: saved.gearEnhancementsByAvatar,
      quickSlotsByAvatar: saved.quickSlotsByAvatar,
      inventory: saved.inventory,
      inventoryByAvatar: saved.inventoryByAvatar,
      characters: saved.characters,
    };
  };

  if (!sessionToken || typeof fetchImpl !== "function") {
    return commitLocal();
  }
  const existingBeforeEnhance = loadStoredAccount(storage);
  if (existingBeforeEnhance?.pendingOfflineSync) {
    const syncRes = await syncAccountProgress({
      sessionToken,
      fetchImpl,
      apiBaseUrl,
      storage,
      timeoutMs: 3500,
    });
    if (syncRes?.offline) return commitLocal();
  }

  try {
    const res = await fetchImpl(`${apiBaseUrl}/api/account/equipment/enhance`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({ avatarId: cleanId, itemId: def.id }),
    });
    const { isHtmlFallback, data } = await readJsonSafe(res);
    if (isHtmlFallback || res.status === 404 || res.status === 405 || res.status >= 500) {
      return commitLocal();
    }
    if (!res.ok || !data?.ok || !data.account) {
      return {
        ok: false,
        error: data?.error || "ENHANCE_FAILED",
        message: data?.message || "Không thể cường hóa trang bị lúc này.",
      };
    }
    const saved = saveStoredAccount(
      {
        account: data.account,
        inventory: Array.isArray(data.inventory) ? data.inventory : data.account?.inventory,
        inventoryByAvatar: data.inventoryByAvatar || data.account?.inventoryByAvatar,
        equippedGearByAvatar: data.equippedGearByAvatar || data.account?.equippedGearByAvatar,
        gearEnhancementsByAvatar:
          data.gearEnhancementsByAvatar || data.account?.gearEnhancementsByAvatar,
        quickSlotsByAvatar: data.quickSlotsByAvatar || data.account?.quickSlotsByAvatar,
        characters: Array.isArray(data.characters) ? data.characters : data.account?.characters,
        pendingOfflineSync: false,
      },
      storage,
    );
    return {
      ok: true,
      localOnly: false,
      account: saved.account,
      avatarId: cleanId,
      itemId: data.itemId || def.id,
      item: data.item || def,
      previousLevel: data.previousLevel ?? 0,
      enhanceLevel: data.enhanceLevel ?? 1,
      consumedDuplicates: data.consumedDuplicates ?? 0,
      equippedGear: data.equippedGear || saved.equippedGearByAvatar?.[cleanId] || null,
      equippedGearByAvatar: saved.equippedGearByAvatar,
      gearEnhancementsByAvatar: saved.gearEnhancementsByAvatar,
      quickSlotsByAvatar: saved.quickSlotsByAvatar,
      inventory: saved.inventory,
      inventoryByAvatar: saved.inventoryByAvatar,
      characters: saved.characters,
    };
  } catch {
    return commitLocal();
  }
}

export async function updateAccountQuickSlots({
  avatarId,
  slots,
  sessionToken,
  fetchImpl = globalThis.fetch,
  apiBaseUrl = getAccountApiBaseUrl(),
  storage = globalThis.localStorage,
} = {}) {
  const cleanId = cleanAvatarId(avatarId || DEFAULT_AVATAR_ID);
  if (!Array.isArray(slots) || slots.length !== 4) {
    return {
      ok: false,
      error: "BAD_SLOTS",
      message: "Thanh dùng nhanh phải gồm đúng 4 ô.",
    };
  }
  const seen = new Set();
  for (const entry of slots) {
    if (entry === null || entry === "") continue;
    const def = getItemDefinition(entry);
    if (!def || !isConsumableCharm(def)) {
      return {
        ok: false,
        error: "INVALID_QUICK_ITEM",
        message: "Chỉ có thể gắn Bùa Hồi Máu hoặc Bùa Tốc Độ vào phím 1–4.",
      };
    }
    if (seen.has(def.id)) {
      return {
        ok: false,
        error: "DUPLICATE_QUICK_ITEM",
        message: "Không thể gắn cùng một loại bùa ở 2 phím khác nhau.",
      };
    }
    seen.add(def.id);
  }
  const sanitizedSlots = sanitizeQuickSlots(slots);

  const commitLocal = () => {
    const existing = loadStoredAccount(storage);
    const nextMap = {
      ...(existing?.quickSlotsByAvatar || {}),
      [cleanId]: sanitizedSlots,
    };
    const saved = saveStoredAccount(
      { quickSlotsByAvatar: nextMap, pendingOfflineSync: true },
      storage,
    );
    return {
      ok: true,
      localOnly: true,
      account: saved.account,
      avatarId: cleanId,
      quickSlots: saved.quickSlotsByAvatar?.[cleanId] || sanitizedSlots,
      quickSlotsByAvatar: saved.quickSlotsByAvatar,
    };
  };

  if (!sessionToken || typeof fetchImpl !== "function") {
    return commitLocal();
  }
  const existingBeforeQuick = loadStoredAccount(storage);
  if (existingBeforeQuick?.pendingOfflineSync) {
    const syncRes = await syncAccountProgress({
      sessionToken,
      fetchImpl,
      apiBaseUrl,
      storage,
      timeoutMs: 3500,
    });
    if (syncRes?.offline) return commitLocal();
  }

  try {
    const res = await fetchImpl(`${apiBaseUrl}/api/account/quick-slots`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({ avatarId: cleanId, slots: sanitizedSlots }),
    });
    const { isHtmlFallback, data } = await readJsonSafe(res);
    if (isHtmlFallback || res.status === 404 || res.status === 405 || res.status >= 500) {
      return commitLocal();
    }
    if (!res.ok || !data?.ok || !data.account) {
      return {
        ok: false,
        error: data?.error || "QUICK_SLOTS_FAILED",
        message: data?.message || "Không thể lưu phím tắt dùng nhanh.",
      };
    }
    const saved = saveStoredAccount(
      {
        account: data.account,
        quickSlotsByAvatar: data.quickSlotsByAvatar || data.account?.quickSlotsByAvatar,
        characters: Array.isArray(data.characters) ? data.characters : data.account?.characters,
        pendingOfflineSync: false,
      },
      storage,
    );
    return {
      ok: true,
      localOnly: false,
      account: saved.account,
      avatarId: cleanId,
      quickSlots: data.quickSlots || saved.quickSlotsByAvatar?.[cleanId] || sanitizedSlots,
      quickSlotsByAvatar: saved.quickSlotsByAvatar,
    };
  } catch {
    return commitLocal();
  }
}

export async function upgradeCharacterTalent({
  avatarId,
  talentId,
  characterLevel = null,
  avatarUnlocked = true,
  sessionToken,
  fetchImpl = globalThis.fetch,
  apiBaseUrl = getAccountApiBaseUrl(),
  storage = globalThis.localStorage,
} = {}) {
  const cleanId = cleanAvatarId(avatarId || DEFAULT_AVATAR_ID);
  if (typeof talentId !== "string" || !talentId) {
    return { ok: false, error: "INVALID_TALENT", message: "Mã thiên phú không hợp lệ." };
  }

  const commitLocal = () => {
    const existing = loadStoredAccount(storage);
    const baseAccount = existing?.account || {
      name: "Khách Huế",
      level: 1,
      exp: 0,
      coins: 0,
      selectedAvatar: cleanId,
    };
    const chars = Array.isArray(existing?.characters)
      ? existing.characters
      : Array.isArray(baseAccount.characters)
        ? baseAccount.characters
        : [];
    const charEntry = chars.find((c) => cleanAvatarId(c?.avatarId) === cleanId) || null;
    const isTargetActive = cleanId === cleanAvatarId(baseAccount.selectedAvatar);
    const charLevel = Number.isFinite(Number(characterLevel))
      ? Math.max(1, Math.floor(Number(characterLevel)))
      : charEntry?.level || (isTargetActive ? baseAccount.level || 1 : 1);
    const currentCoins = Math.max(
      0,
      Math.floor(
        Number(
          charEntry?.coins !== undefined
            ? charEntry.coins
            : isTargetActive
              ? baseAccount.coins
              : 0,
        ) || 0,
      ),
    );
    const bossKills = Math.max(
      0,
      Math.floor(Number(existing?.bossKills ?? baseAccount.bossKills) || 0),
    );
    const talentsMap = sanitizeTalentsByAvatar(
      existing?.talentsByAvatar || baseAccount.talentsByAvatar || {},
    );
    const allocations = sanitizeTalentAllocations(talentsMap[cleanId] || {});
    const resetState = sanitizeTalentResetState(
      existing?.talentResetState || baseAccount.talentResetState || null,
    );
    const check = canUpgradeTalent({
      talentId,
      allocations,
      level: charLevel,
      bossKills,
      coins: currentCoins,
      avatarUnlocked,
    });
    if (!check.ok) {
      return {
        ok: false,
        error: check.error,
        message: check.message,
        requiredLevel: check.requiredLevel ?? null,
        costPoints: check.costPoints ?? null,
        costCoins: check.costCoins ?? null,
      };
    }
    const nextCoins = Math.max(0, currentCoins - check.costCoins);
    const nextCharacters = chars.length > 0
      ? chars.some((c) => cleanAvatarId(c?.avatarId) === cleanId)
        ? chars.map((c) =>
            cleanAvatarId(c?.avatarId) === cleanId ? { ...c, coins: nextCoins } : c,
          )
        : [
            ...chars,
            {
              avatarId: cleanId,
              level: charLevel,
              exp: 0,
              coins: nextCoins,
              unlocked: avatarUnlocked,
            },
          ]
      : [
          {
            avatarId: cleanId,
            level: charLevel,
            exp: Number(baseAccount.exp) || 0,
            coins: nextCoins,
            unlocked: avatarUnlocked,
          },
        ];
    const nextAccount = isTargetActive
      ? { ...baseAccount, coins: nextCoins, characters: nextCharacters }
      : { ...baseAccount, characters: nextCharacters };
    const nextAllocations = sanitizeTalentAllocations({
      ...allocations,
      [talentId]: check.nextRank,
    });
    const nextTalentsMap = sanitizeTalentsByAvatar({
      ...talentsMap,
      [cleanId]: nextAllocations,
    });
    const saved = saveStoredAccount(
      {
        account: nextAccount,
        characters: nextCharacters,
        talentsByAvatar: nextTalentsMap,
        talentResetState: resetState,
        bossKills,
        pendingOfflineSync: true,
      },
      storage,
    );
    const talentSummary = computeTalentPointSummary({
      level: charLevel,
      bossKills,
      allocations: nextAllocations,
      resetState,
    });
    return {
      ok: true,
      localOnly: true,
      account: saved.account,
      coins: saved.account.coins,
      avatarId: cleanId,
      talentId,
      nextRank: check.nextRank,
      costPoints: check.costPoints,
      costCoins: check.costCoins,
      allocations: nextAllocations,
      talentsByAvatar: saved.talentsByAvatar,
      talentResetState: saved.talentResetState,
      bossKills: saved.bossKills,
      talentSummary,
      characters: saved.characters,
    };
  };

  if (!sessionToken || typeof fetchImpl !== "function") {
    return commitLocal();
  }

  const existingBeforeTalent = loadStoredAccount(storage);
  if (existingBeforeTalent?.pendingOfflineSync) {
    const syncRes = await syncAccountProgress({
      sessionToken,
      fetchImpl,
      apiBaseUrl,
      storage,
      timeoutMs: 3500,
    });
    if (syncRes?.offline) return commitLocal();
  }

  const postTalentUpgrade = () =>
    fetchImpl(`${apiBaseUrl}/api/account/talents/upgrade`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({ avatarId: cleanId, talentId }),
    });

  try {
    let res = await postTalentUpgrade();
    let { isHtmlFallback, data } = await readJsonSafe(res);
    if (isHtmlFallback || res.status === 404 || res.status === 405 || res.status >= 500) {
      return commitLocal();
    }
    if (res.status === 400 && !data?.ok) {
      const latestStored = loadStoredAccount(storage);
      const baseAcct = latestStored?.account || {};
      const chars = latestStored?.characters || baseAcct.characters || [];
      const charEntry = chars.find((c) => cleanAvatarId(c?.avatarId) === cleanId) || null;
      const isTargetActive = cleanId === cleanAvatarId(baseAcct.selectedAvatar);
      const resolvedLevel = Number.isFinite(Number(characterLevel))
        ? Math.max(1, Math.floor(Number(characterLevel)))
        : charEntry?.level || (isTargetActive ? baseAcct.level || 1 : 1);
      const currentCoins = Math.max(
        0,
        Math.floor(
          Number(
            charEntry?.coins !== undefined
              ? charEntry.coins
              : isTargetActive
                ? baseAcct.coins
                : 0,
          ) || 0,
        ),
      );
      const localBossKills = Math.max(
        0,
        Math.floor(Number(latestStored?.bossKills ?? baseAcct.bossKills) || 0),
      );
      const talentsMap = sanitizeTalentsByAvatar(
        latestStored?.talentsByAvatar || baseAcct.talentsByAvatar || {},
      );
      const allocations = sanitizeTalentAllocations(talentsMap[cleanId] || {});
      const localTalentCheck = canUpgradeTalent({
        talentId,
        allocations,
        level: resolvedLevel,
        bossKills: localBossKills,
        coins: currentCoins,
        avatarUnlocked,
      });
      if (localTalentCheck.ok) {
        const syncRes = await syncAccountProgress({
          sessionToken,
          fetchImpl,
          apiBaseUrl,
          storage,
          timeoutMs: 3500,
        });
        if (syncRes?.offline) return commitLocal();
        if (syncRes?.ok) {
          res = await postTalentUpgrade();
          ({ isHtmlFallback, data } = await readJsonSafe(res));
          if (isHtmlFallback || res.status === 404 || res.status === 405 || res.status >= 500) {
            return commitLocal();
          }
        }
      }
    }
    if (!res.ok || !data?.ok || !data.account) {
      return {
        ok: false,
        error: data?.error || "TALENT_UPGRADE_FAILED",
        message: data?.message || "Không thể cộng điểm thiên phú lúc này.",
        requiredLevel: data?.requiredLevel ?? null,
        costPoints: data?.costPoints ?? null,
        costCoins: data?.costCoins ?? null,
      };
    }
    const saved = saveStoredAccount(
      {
        account: data.account,
        bossKills: data.bossKills ?? data.account?.bossKills,
        talentsByAvatar: data.talentsByAvatar || data.account?.talentsByAvatar,
        talentResetState: data.talentResetState || data.account?.talentResetState,
        characters: Array.isArray(data.characters) ? data.characters : data.account?.characters,
        pendingOfflineSync: false,
      },
      storage,
    );
    return {
      ok: true,
      localOnly: false,
      account: saved.account,
      coins: saved.account.coins,
      avatarId: cleanId,
      talentId: data.talentId || talentId,
      nextRank: data.nextRank,
      costPoints: data.costPoints ?? null,
      costCoins: data.costCoins ?? null,
      allocations: data.allocations || saved.talentsByAvatar?.[cleanId] || {},
      talentsByAvatar: saved.talentsByAvatar,
      talentResetState: saved.talentResetState,
      bossKills: saved.bossKills,
      talentSummary: data.talentSummary || null,
      characters: saved.characters,
    };
  } catch {
    return commitLocal();
  }
}

export async function resetCharacterTalents({
  avatarId,
  characterLevel = null,
  sessionToken,
  fetchImpl = globalThis.fetch,
  apiBaseUrl = getAccountApiBaseUrl(),
  storage = globalThis.localStorage,
} = {}) {
  const cleanId = cleanAvatarId(avatarId || DEFAULT_AVATAR_ID);

  const commitLocal = () => {
    const existing = loadStoredAccount(storage);
    const baseAccount = existing?.account || {
      name: "Khách Huế",
      level: 1,
      exp: 0,
      coins: 0,
      selectedAvatar: cleanId,
    };
    const chars = existing?.characters || baseAccount.characters || [];
    const charEntry = chars.find((c) => cleanAvatarId(c?.avatarId) === cleanId) || null;
    const charLevel = Number.isFinite(Number(characterLevel))
      ? Math.max(1, Math.floor(Number(characterLevel)))
      : charEntry?.level || (cleanId === cleanAvatarId(baseAccount.selectedAvatar) ? baseAccount.level || 1 : 1);
    const bossKills = Math.max(
      0,
      Math.floor(Number(existing?.bossKills ?? baseAccount.bossKills) || 0),
    );
    const talentsMap = sanitizeTalentsByAvatar(
      existing?.talentsByAvatar || baseAccount.talentsByAvatar || {},
    );
    const allocations = sanitizeTalentAllocations(talentsMap[cleanId] || {});
    const resetState = sanitizeTalentResetState(
      existing?.talentResetState || baseAccount.talentResetState || null,
    );
    const check = canResetTalents({
      allocations,
      level: charLevel,
      resetState,
    });
    if (!check.ok) {
      return {
        ok: false,
        error: check.error,
        message: check.message,
        resetsUsedToday: check.resetsUsedToday,
        dailyResetLimit: check.dailyResetLimit,
      };
    }
    const nextTalentsMap = { ...talentsMap };
    delete nextTalentsMap[cleanId];
    const cleanTalents = sanitizeTalentsByAvatar(nextTalentsMap);
    const saved = saveStoredAccount(
      {
        talentsByAvatar: cleanTalents,
        talentResetState: check.nextResetState,
        bossKills,
        pendingOfflineSync: true,
      },
      storage,
    );
    const talentSummary = computeTalentPointSummary({
      level: charLevel,
      bossKills,
      allocations: {},
      resetState: check.nextResetState,
    });
    return {
      ok: true,
      localOnly: true,
      account: saved.account,
      avatarId: cleanId,
      refundedPoints: check.refundedPoints,
      allocations: {},
      talentsByAvatar: saved.talentsByAvatar,
      talentResetState: saved.talentResetState,
      bossKills: saved.bossKills,
      talentSummary,
      characters: saved.characters,
    };
  };

  if (!sessionToken || typeof fetchImpl !== "function") {
    return commitLocal();
  }
  const existingBeforeReset = loadStoredAccount(storage);
  if (existingBeforeReset?.pendingOfflineSync) {
    const syncRes = await syncAccountProgress({
      sessionToken,
      fetchImpl,
      apiBaseUrl,
      storage,
      timeoutMs: 3500,
    });
    if (syncRes?.offline) return commitLocal();
  }

  try {
    const res = await fetchImpl(`${apiBaseUrl}/api/account/talents/reset`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({ avatarId: cleanId }),
    });
    const { isHtmlFallback, data } = await readJsonSafe(res);
    if (isHtmlFallback || res.status === 404 || res.status === 405 || res.status >= 500) {
      return commitLocal();
    }
    if (!res.ok || !data?.ok || !data.account) {
      return {
        ok: false,
        error: data?.error || "TALENT_RESET_FAILED",
        message: data?.message || "Không thể đặt lại điểm thiên phú lúc này.",
        resetsUsedToday: data?.resetsUsedToday,
        dailyResetLimit: data?.dailyResetLimit,
      };
    }
    const saved = saveStoredAccount(
      {
        account: data.account,
        bossKills: data.bossKills ?? data.account?.bossKills,
        talentsByAvatar: data.talentsByAvatar || data.account?.talentsByAvatar,
        talentResetState: data.talentResetState || data.account?.talentResetState,
        characters: Array.isArray(data.characters) ? data.characters : data.account?.characters,
        pendingOfflineSync: false,
      },
      storage,
    );
    return {
      ok: true,
      localOnly: false,
      account: saved.account,
      avatarId: cleanId,
      refundedPoints: data.refundedPoints || 0,
      allocations: data.allocations || {},
      talentsByAvatar: saved.talentsByAvatar,
      talentResetState: saved.talentResetState,
      bossKills: saved.bossKills,
      talentSummary: data.talentSummary || null,
      characters: saved.characters,
    };
  } catch {
    return commitLocal();
  }
}
