import onlineConfig from "../../data/online-config.json" with { type: "json" };
import { resolveAccountApiBaseUrl } from "./endpoint.js";
import {
  cleanAvatarId,
  cleanPlayerName,
  DEFAULT_AVATAR_ID,
} from "./protocol.js";
import {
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
  { selectedAvatar = DEFAULT_AVATAR_ID, fallbackLevel = 1, fallbackExp = 0 } = {},
) {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  return buildAccountCharacters({
    selectedAvatar: cleanAvatarId(selectedAvatar),
    legacyLevel: Math.max(1, Math.floor(Number(fallbackLevel) || 1)),
    legacyExp: Math.max(0, Math.floor(Number(fallbackExp) || 0)),
    existing: raw,
    isMigration: false,
  });
}

export function sanitizePublicAccount(raw) {
  if (!raw || typeof raw !== "object") return null;
  const name = cleanPlayerName(raw.name || "");
  if (!name) return null;
  const selectedAvatar = cleanAvatarId(raw.selectedAvatar || DEFAULT_AVATAR_ID);
  const rawLevel = Math.max(1, Math.floor(Number(raw.level) || 1));
  const rawExp = Math.max(0, Math.floor(Number(raw.exp) || 0));
  const characters = sanitizeAccountCharacters(raw.characters, {
    selectedAvatar,
    fallbackLevel: rawLevel,
    fallbackExp: rawExp,
  });
  const activeChar = characters.find((c) => c.avatarId === selectedAvatar) || null;
  const level = activeChar ? activeChar.level : rawLevel;
  const exp = activeChar ? activeChar.exp : rawExp;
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
  return {
    id: typeof raw.id === "string" && raw.id.length <= 128 ? raw.id : null,
    name,
    level,
    exp,
    nextLevelExp,
    coins: Math.max(0, Math.floor(Number(raw.coins) || 0)),
    ...(typeof raw.title === "string" && raw.title.length <= 64
      ? { title: raw.title }
      : { title: getLevelTitle(level) }),
    visitedLandmarks,
    selectedAvatar,
    ...(characters.length > 0 ? { characters } : {}),
    ...(loadouts ? { loadouts } : {}),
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
      },
    );
    const loadouts = sanitizeAccountLoadouts(
      raw.loadouts || account?.loadouts || {},
      { characters },
    );
    if (!account && !sessionToken) return null;
    return {
      sessionToken,
      restoreCode,
      account:
        account && characters.length > 0
          ? { ...account, characters, loadouts }
          : account
            ? { ...account, loadouts }
            : account,
      skills,
      characters,
      loadouts,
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
  if (nextAccount) {
    nextAccount = {
      ...nextAccount,
      ...(nextCharacters.length > 0 ? { characters: nextCharacters } : {}),
      loadouts: nextLoadouts,
    };
  }

  const next = {
    sessionToken: nextToken,
    restoreCode: nextCode,
    account: nextAccount,
    skills: nextSkills,
    characters: nextCharacters,
    loadouts: nextLoadouts,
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

export async function createCharacterAccount({
  name,
  selectedAvatar = DEFAULT_AVATAR_ID,
  fetchImpl = globalThis.fetch,
  apiBaseUrl = getAccountApiBaseUrl(),
  storage = globalThis.localStorage,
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

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetchImpl(`${apiBaseUrl}/api/account/guest`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: cleanName, selectedAvatar: avatarId }),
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
        if (attempt < 2) {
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
      };
    } catch {
      if (attempt < 1) {
        await new Promise((r) => setTimeout(r, 250));
        continue;
      }
      return saveLocalFallback();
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
      },
      storage,
    );
    return {
      ok: true,
      account: saved.account,
      sessionToken: saved.sessionToken,
      restoreCode: saved.restoreCode,
      inventory: data.inventory || [],
      skills: saved.skills,
      characters: saved.characters,
      loadouts: saved.loadouts,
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
} = {}) {
  if (!sessionToken || typeof fetchImpl !== "function") {
    return { ok: false, offline: true };
  }
  try {
    const res = await fetchImpl(`${apiBaseUrl}/api/account/me`, {
      method: "GET",
      headers: { Authorization: `Bearer ${sessionToken}` },
      cache: "no-store",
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
      },
      storage,
    );
    return {
      ok: true,
      account: saved.account,
      inventory: data.inventory || [],
      skills: saved.skills,
      characters: saved.characters,
      loadouts: saved.loadouts,
    };
  } catch {
    return { ok: false, offline: true };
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
    const updatedLocal = {
      ...existing.account,
      selectedAvatar: nextAvatar,
      ...(matchedChar
        ? {
            level: matchedChar.level,
            exp: matchedChar.exp,
            nextLevelExp: matchedChar.nextLevelExp,
            title: matchedChar.title,
          }
        : {}),
      ...(typeof name === "string" && cleanPlayerName(name)
        ? { name: cleanPlayerName(name) }
        : {}),
    };
    saveStoredAccount({ account: updatedLocal }, storage);
  }
  if (!sessionToken || typeof fetchImpl !== "function") {
    const afterLocal = loadStoredAccount(storage);
    return {
      ok: true,
      localOnly: true,
      account: afterLocal?.account || null,
      characters: afterLocal?.characters || [],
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
        },
        storage,
      );
      return { ok: true, account: saved.account, characters: saved.characters };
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
  sessionToken,
  fetchImpl = globalThis.fetch,
  apiBaseUrl = getAccountApiBaseUrl(),
  storage = globalThis.localStorage,
} = {}) {
  if (!sessionToken || typeof fetchImpl !== "function") {
    return {
      ok: false,
      error: "UNAUTHORIZED",
      message: "Cần đăng nhập tài khoản nhân vật để nâng cấp kỹ năng bằng Xu.",
    };
  }
  try {
    const res = await fetchImpl(`${apiBaseUrl}/api/account/skills/upgrade`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({ skillId }),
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
      },
      storage,
    );
    return {
      ok: true,
      account: saved.account,
      skill: data.skill,
      skills: saved.skills,
      characters: saved.characters,
      loadouts: saved.loadouts,
      cost: data.cost,
    };
  } catch {
    return {
      ok: false,
      offline: true,
      error: "OFFLINE",
      message: "Lỗi kết nối khi nâng cấp kỹ năng.",
    };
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
    const saved = saveStoredAccount({ loadouts: nextLoadouts }, storage);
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
