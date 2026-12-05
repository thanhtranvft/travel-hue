import progressionConfig from "../../data/progression-config.json" with { type: "json" };
import { AVATAR_CATALOG, cleanAvatarId, DEFAULT_AVATAR_ID } from "../network/protocol.js";

export const PROGRESSION_CONFIG = progressionConfig;

export const AVATAR_MIN_LEVELS = Object.freeze({
  ...progressionConfig.avatarMinLevels,
});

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
