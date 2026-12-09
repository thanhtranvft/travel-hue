import progressionConfig from "../../data/progression-config.json" with { type: "json" };
import { AVATAR_CATALOG, cleanAvatarId, DEFAULT_AVATAR_ID } from "../network/protocol.js";

export const PROGRESSION_CONFIG = progressionConfig;

export const AVATAR_MIN_LEVELS = Object.freeze({
  ...progressionConfig.avatarMinLevels,
});

export const AVATAR_UNLOCK_COINS = Object.freeze({
  ...progressionConfig.avatarUnlockCoins,
});

export const BINOCULARS_RENTAL_COST_COINS =
  Number(progressionConfig?.rewards?.binocularsKiss?.rentalCostCoins) || 100;

export function computeBinocularsKissExp(level = 1) {
  const cfg = progressionConfig?.rewards?.binocularsKiss || {};
  const minExp = Number.isFinite(cfg.minExp)
    ? cfg.minExp
    : Number.isFinite(cfg.exp)
      ? cfg.exp
      : 100;
  const maxExp = Number.isFinite(cfg.maxExp) ? cfg.maxExp : 500;
  const step = Number.isFinite(cfg.expPerLevel) ? cfg.expPerLevel : 25;
  const lvl = Math.max(1, Math.floor(Number(level) || 1));
  return Math.min(maxExp, Math.max(minExp, Math.round(minExp + (lvl - 1) * step)));
}

export function expRequiredForLevel(level = 1) {
  const lvl = Math.max(1, Math.floor(Number(level) || 1));
  const base = Number(progressionConfig?.expFormula?.base) || 100;
  const step = Number(progressionConfig?.expFormula?.step) || 80;
  return base + (lvl - 1) * step;
}

export function getAvatarMinLevel(avatarId) {
  const cleaned = cleanAvatarId(avatarId);
  const raw = Number(AVATAR_MIN_LEVELS[cleaned]);
  return Number.isFinite(raw) && raw >= 1 ? Math.floor(raw) : 1;
}

export function getAvatarUnlockCost(avatarId) {
  const cleaned = cleanAvatarId(avatarId);
  const raw = Number(AVATAR_UNLOCK_COINS[cleaned]);
  return Number.isFinite(raw) && raw >= 0 ? Math.floor(raw) : 0;
}

export function isAvatarUnlockedForLevel(avatarId, level = 1) {
  const safeLevel = Math.max(1, Math.floor(Number(level) || 1));
  return safeLevel >= getAvatarMinLevel(avatarId);
}

export function getFirstUnlockedAvatarForLevel(level = 1) {
  for (const item of AVATAR_CATALOG) {
    if (isAvatarUnlockedForLevel(item.id, level)) return item.id;
  }
  return DEFAULT_AVATAR_ID;
}

export function getUnlockedAvatarsInLevelRange(prevLevel = 1, nextLevel = 1) {
  const prev = Math.max(1, Math.floor(Number(prevLevel) || 1));
  const next = Math.max(prev, Math.floor(Number(nextLevel) || prev));
  if (next <= prev) return [];
  return AVATAR_CATALOG.filter((item) => {
    const req = getAvatarMinLevel(item.id);
    return req > prev && req <= next;
  }).map((item) => ({
    id: item.id,
    label: item.label,
    minLevel: getAvatarMinLevel(item.id),
  }));
}

export function getLevelTitle(level = 1) {
  const safeLevel = Math.max(1, Math.floor(Number(level) || 1));
  const entries = Object.entries(progressionConfig.levelTitles || {})
    .map(([lvl, title]) => [Number(lvl), String(title)])
    .filter(([lvl, title]) => Number.isFinite(lvl) && title)
    .sort((a, b) => a[0] - b[0]);
  let resolved = "Du khách mới";
  for (const [lvl, title] of entries) {
    if (safeLevel >= lvl) resolved = title;
  }
  return resolved;
}

function cleanUnlockedVia(raw) {
  if (raw === "coins" || raw === "migration" || raw === "level") return raw;
  return "level";
}

export function buildAccountCharacters({
  selectedAvatar = DEFAULT_AVATAR_ID,
  legacyLevel = 1,
  legacyExp = 0,
  legacyCoins = 0,
  existing = null,
  isMigration = false,
} = {}) {
  const safeSelected = cleanAvatarId(selectedAvatar);
  const safeLegacyLvl = Math.max(1, Math.floor(Number(legacyLevel) || 1));
  const safeLegacyExp = Math.max(0, Math.floor(Number(legacyExp) || 0));
  const safeLegacyCoins = Math.max(0, Math.floor(Number(legacyCoins) || 0));

  const byId = new Map();
  let anyExplicitCoins = false;
  if (Array.isArray(existing)) {
    for (const item of existing) {
      if (!item || typeof item !== "object") continue;
      const rawId = item.avatarId ?? item.avatar_id;
      if (typeof rawId !== "string" || !rawId) continue;
      const cleaned = cleanAvatarId(rawId);
      if (!AVATAR_CATALOG.some((a) => a.id === cleaned)) continue;
      const lvl = Math.max(1, Math.floor(Number(item.level) || 1));
      const exp = Math.max(0, Math.floor(Number(item.exp) || 0));
      const hasCoins =
        item.coins !== undefined &&
        item.coins !== null &&
        Number.isFinite(Number(item.coins));
      if (hasCoins) anyExplicitCoins = true;
      const coins = hasCoins ? Math.max(0, Math.floor(Number(item.coins))) : null;
      byId.set(cleaned, {
        avatarId: cleaned,
        level: lvl,
        exp,
        coins,
        unlocked: Boolean(item.unlocked),
        unlockedVia: cleanUnlockedVia(item.unlockedVia ?? item.unlocked_via),
      });
    }
  }

  const hasExisting = byId.size > 0;
  let maxLevel = hasExisting ? 1 : safeLegacyLvl;
  for (const entry of byId.values()) {
    if (entry.level > maxLevel) maxLevel = entry.level;
  }

  return AVATAR_CATALOG.map((item) => {
    const found = byId.get(item.id);
    if (found) {
      const unlockedByLevel = isAvatarUnlockedForLevel(item.id, maxLevel);
      const unlocked = Boolean(found.unlocked || unlockedByLevel);
      const coins =
        found.coins !== null
          ? found.coins
          : !anyExplicitCoins && item.id === safeSelected
            ? safeLegacyCoins
            : 0;
      return {
        avatarId: item.id,
        level: found.level,
        exp: found.exp,
        coins,
        nextLevelExp: expRequiredForLevel(found.level),
        unlocked,
        unlockedVia: found.unlocked
          ? found.unlockedVia
          : unlockedByLevel
            ? "level"
            : found.unlockedVia,
        title: getLevelTitle(found.level),
      };
    }

    if (!hasExisting && isMigration && item.id === safeSelected) {
      return {
        avatarId: item.id,
        level: safeLegacyLvl,
        exp: safeLegacyExp,
        coins: safeLegacyCoins,
        nextLevelExp: expRequiredForLevel(safeLegacyLvl),
        unlocked: true,
        unlockedVia: "migration",
        title: getLevelTitle(safeLegacyLvl),
      };
    }

    const levelForUnlock = hasExisting ? maxLevel : isMigration ? safeLegacyLvl : 1;
    const unlocked = isAvatarUnlockedForLevel(item.id, levelForUnlock);
    return {
      avatarId: item.id,
      level: 1,
      exp: 0,
      coins: 0,
      nextLevelExp: expRequiredForLevel(1),
      unlocked,
      unlockedVia: "level",
      title: getLevelTitle(1),
    };
  });
}

export function getMaxCharacterLevel(characters = [], fallbackLevel = 1) {
  let maxLvl = Math.max(1, Math.floor(Number(fallbackLevel) || 1));
  if (Array.isArray(characters)) {
    for (const c of characters) {
      const lvl = Math.max(1, Math.floor(Number(c?.level) || 1));
      if (lvl > maxLvl) maxLvl = lvl;
    }
  }
  return maxLvl;
}

export function isAvatarUnlockedForAccount(
  avatarId,
  { characters = [], level = 1 } = {},
) {
  const cleaned = cleanAvatarId(avatarId);
  if (Array.isArray(characters) && characters.length > 0) {
    const match = characters.find((c) => c?.avatarId === cleaned);
    if (match?.unlocked) return true;
    const maxLvl = getMaxCharacterLevel(characters, level);
    return isAvatarUnlockedForLevel(cleaned, maxLvl);
  }
  return isAvatarUnlockedForLevel(cleaned, level);
}

export function getFirstUnlockedAvatarForAccount({ characters = [], level = 1 } = {}) {
  for (const item of AVATAR_CATALOG) {
    if (isAvatarUnlockedForAccount(item.id, { characters, level })) {
      return item.id;
    }
  }
  return DEFAULT_AVATAR_ID;
}

export function applyExpGain(
  { level = 1, exp = 0, coins = 0 } = {},
  { expDelta = 0, coinsDelta = 0 } = {},
) {
  const previousLevel = Math.max(1, Math.floor(Number(level) || 1));
  let curLevel = previousLevel;
  const gainedExp = Number.isFinite(expDelta) ? Math.max(0, Math.floor(expDelta)) : 0;
  const gainedCoins = Number.isFinite(coinsDelta) ? Math.max(0, Math.floor(coinsDelta)) : 0;
  let curExp = Math.max(0, Math.floor(Number(exp) || 0)) + gainedExp;
  const nextCoins = Math.max(0, Math.floor(Number(coins) || 0)) + gainedCoins;

  let guard = 0;
  while (curExp >= expRequiredForLevel(curLevel) && guard < 200) {
    curExp -= expRequiredForLevel(curLevel);
    curLevel += 1;
    guard += 1;
  }

  return {
    previousLevel,
    level: curLevel,
    exp: curExp,
    nextLevelExp: expRequiredForLevel(curLevel),
    coins: nextCoins,
    gainedExp,
    gainedCoins,
    levelUp: curLevel > previousLevel,
    title: getLevelTitle(curLevel),
    newlyUnlockedAvatars: getUnlockedAvatarsInLevelRange(previousLevel, curLevel),
  };
}

export function applyCharacterExpGain(
  {
    characters = [],
    activeAvatarId = DEFAULT_AVATAR_ID,
    coins = undefined,
    fallbackLevel = 1,
    fallbackExp = 0,
  } = {},
  { expDelta = 0, coinsDelta = 0 } = {},
) {
  const safeAvatar = cleanAvatarId(activeAvatarId);
  const safeFallbackCoins =
    coins !== undefined && coins !== null && Number.isFinite(Number(coins))
      ? Math.max(0, Math.floor(Number(coins)))
      : 0;
  const baseChars = buildAccountCharacters({
    selectedAvatar: safeAvatar,
    legacyLevel: fallbackLevel,
    legacyExp: fallbackExp,
    legacyCoins: safeFallbackCoins,
    existing: Array.isArray(characters) && characters.length > 0 ? characters : null,
    isMigration: !Array.isArray(characters) || characters.length === 0,
  });
  const activeEntry = baseChars.find((c) => c.avatarId === safeAvatar) || {
    avatarId: safeAvatar,
    level: Math.max(1, Math.floor(Number(fallbackLevel) || 1)),
    exp: Math.max(0, Math.floor(Number(fallbackExp) || 0)),
    coins: safeFallbackCoins,
  };
  const startingCoins =
    coins !== undefined && coins !== null && Number.isFinite(Number(coins))
      ? Math.max(0, Math.floor(Number(coins)))
      : Math.max(0, Math.floor(Number(activeEntry.coins) || 0));

  const result = applyExpGain(
    {
      level: activeEntry.level,
      exp: activeEntry.exp,
      coins: startingCoins,
    },
    { expDelta, coinsDelta },
  );

  const maxAfter = Math.max(
    result.level,
    ...baseChars.map((c) => (c.avatarId === safeAvatar ? result.level : c.level)),
  );

  const newlyUnlockedAvatars = [];
  const nextCharacters = baseChars.map((c) => {
    const nextLvl = c.avatarId === safeAvatar ? result.level : c.level;
    const nextExp = c.avatarId === safeAvatar ? result.exp : c.exp;
    const nextCoins =
      c.avatarId === safeAvatar
        ? result.coins
        : Math.max(0, Math.floor(Number(c.coins) || 0));
    const shouldUnlockByLevel = isAvatarUnlockedForLevel(c.avatarId, maxAfter);
    const unlockedNow = Boolean(c.unlocked || shouldUnlockByLevel);
    if (!c.unlocked && unlockedNow) {
      const cat = AVATAR_CATALOG.find((a) => a.id === c.avatarId);
      newlyUnlockedAvatars.push({
        id: c.avatarId,
        label: cat?.label || c.avatarId,
        minLevel: getAvatarMinLevel(c.avatarId),
      });
    }
    return {
      avatarId: c.avatarId,
      level: nextLvl,
      exp: nextExp,
      coins: nextCoins,
      nextLevelExp: expRequiredForLevel(nextLvl),
      unlocked: unlockedNow,
      unlockedVia: c.unlocked
        ? c.unlockedVia
        : shouldUnlockByLevel
          ? "level"
          : c.unlockedVia,
      title: getLevelTitle(nextLvl),
    };
  });

  return {
    ...result,
    activeAvatarId: safeAvatar,
    characters: nextCharacters,
    newlyUnlockedAvatars,
  };
}
