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

export function toPublicAccount(row, characters = null) {
  if (!row) return null;
  const selectedAvatar = cleanAvatarId(row.selected_avatar ?? row.selectedAvatar);
  const normalizedChars = Array.isArray(characters) && characters.length > 0
    ? buildAccountCharacters({
        selectedAvatar,
        legacyLevel: row.level,
        legacyExp: row.exp,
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

  return {
    id: row.id,
    name: row.name,
    level,
    exp,
    nextLevelExp: expRequiredForLevel(level),
    coins: Math.max(0, Math.floor(Number(row.coins) || 0)),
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
}) {
  const map = new Map(existingChars.map((c) => [c.avatarId, { ...c }]));

  if (Array.isArray(incomingChars) && incomingChars.length > 0) {
    for (const raw of incomingChars) {
      if (!raw || typeof raw !== "object") continue;
      const rawId = raw.avatarId ?? raw.avatar_id;
      if (typeof rawId !== "string" || !VALID_AVATAR_IDS.has(rawId)) continue;
      const prev = map.get(rawId) || {
        avatarId: rawId,
        level: 1,
        exp: 0,
        unlocked: false,
        unlockedVia: "level",
      };
      const lvl = Number.isFinite(raw.level)
        ? Math.max(1, Math.floor(raw.level))
        : prev.level;
      const exp = Number.isFinite(raw.exp)
        ? Math.max(0, Math.floor(raw.exp))
        : prev.exp;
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
        unlocked,
        unlockedVia,
      });
    }
  } else if (Number.isFinite(incomingLevel) || Number.isFinite(incomingExp)) {
    const prev = map.get(selectedAvatar) || {
      avatarId: selectedAvatar,
      level: 1,
      exp: 0,
      unlocked: true,
      unlockedVia: "level",
    };
    map.set(selectedAvatar, {
      ...prev,
      level: Number.isFinite(incomingLevel)
        ? Math.max(1, Math.floor(incomingLevel))
        : prev.level,
      exp: Number.isFinite(incomingExp)
        ? Math.max(0, Math.floor(incomingExp))
        : prev.exp,
    });
  }

  return buildAccountCharacters({
    selectedAvatar,
    existing: [...map.values()],
  });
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

  async ensureSchema() {}

  _ensureCharacters(record) {
    const existing = this.charactersByAccountId.get(record.id) || null;
    const chars = buildAccountCharacters({
      selectedAvatar: record.selectedAvatar,
      legacyLevel: record.level,
      legacyExp: record.exp,
      existing,
      isMigration: !existing,
    });
    this.charactersByAccountId.set(record.id, chars);
    const active = chars.find((c) => c.avatarId === cleanAvatarId(record.selectedAvatar));
    if (active) {
      record.level = active.level;
      record.exp = active.exp;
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
      existing: null,
      isMigration: false,
    });

    this.accountsById.set(id, record);
    this.accountIdByRestoreLookup.set(restoreLookup, id);
    this.accountIdBySessionHash.set(sessionTokenHash, id);
    this.inventoryByAccountId.set(id, []);
    this.skillsByAccountId.set(id, []);
    this.charactersByAccountId.set(id, characters);
    const loadouts = this._ensureLoadouts(id, characters);

    return {
      account: toPublicAccount(record, characters),
      sessionToken,
      restoreCode: formatRestoreCode(restoreCode),
      inventory: [],
      skills: [],
      characters: structuredClone(characters),
      loadouts,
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
    return {
      account: toPublicAccount(record, characters),
      sessionToken: nextToken,
      inventory: structuredClone(this.inventoryByAccountId.get(record.id) || []),
      skills: structuredClone(this.skillsByAccountId.get(record.id) || []),
      characters,
      loadouts,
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
    return {
      account: toPublicAccount(record, characters),
      inventory: structuredClone(this.inventoryByAccountId.get(record.id) || []),
      skills: structuredClone(this.skillsByAccountId.get(record.id) || []),
      characters,
      loadouts,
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
      }
      const loadouts = this._ensureLoadouts(record.id, characters);
      return {
        account: toPublicAccount(record, characters),
        characters,
        loadouts,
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
      if (Number.isFinite(coinsOverride)) {
        record.coins = Math.max(0, Math.floor(coinsOverride));
      }
      let characters = this._ensureCharacters(record);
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
      const currentCoins = Math.max(0, Math.floor(Number(record.coins) || 0));
      if (currentCoins < cost) {
        return {
          error: "INSUFFICIENT_COINS",
          status: 400,
          message: `Cần ${cost} Xu để mở khóa sớm (bạn hiện có ${currentCoins} Xu).`,
        };
      }
      record.coins = currentCoins - cost;
      record.updatedAt = now;
      characters = characters.map((c) =>
        c.avatarId === avatarId
          ? { ...c, unlocked: true, unlockedVia: cost > 0 ? "coins" : "level" }
          : c,
      );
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
      if (Number.isFinite(coinsOverride)) {
        record.coins = Math.max(0, Math.floor(coinsOverride));
      }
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
      const currentCoins = Math.max(0, Math.floor(Number(record.coins) || 0));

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

      record.coins = currentCoins - check.cost;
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
        if (Number.isFinite(item.coins)) {
          record.coins = Math.max(0, Math.floor(item.coins));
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
        });
        this.charactersByAccountId.set(record.id, mergedChars);
        const activeChar = mergedChars.find((c) => c.avatarId === nextSelectedAvatar);
        if (activeChar) {
          record.level = activeChar.level;
          record.exp = activeChar.exp;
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
        record.updatedAt = Number.isFinite(item.updatedAt)
          ? item.updatedAt
          : currentNow;
        return true;
      });
      if (didSave) saved++;
    }
    return saved;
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
    this._accountLocks = new Map();
  }

  async _withAccountLock(accountId, fn) {
    const prev = this._accountLocks.get(accountId) || Promise.resolve();
    const run = prev.then(fn, fn);
    this._accountLocks.set(accountId, run.catch(() => {}));
    return run;
  }

  async ensureSchema() {
    if (this.schemaReady) return;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS accounts (
        id TEXT PRIMARY KEY,
        restore_lookup TEXT NOT NULL UNIQUE,
        session_token_hash TEXT NOT NULL,
        name TEXT NOT NULL,
        exp INTEGER NOT NULL DEFAULT 0,
        level INTEGER NOT NULL DEFAULT 1,
        coins INTEGER NOT NULL DEFAULT 0,
        selected_avatar TEXT NOT NULL DEFAULT 'boy',
        equipped_json TEXT NOT NULL DEFAULT '{}',
        visited_landmarks_json TEXT NOT NULL DEFAULT '[]',
        last_pose_json TEXT NOT NULL DEFAULT 'null',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_accounts_session_hash ON accounts(session_token_hash);
      CREATE TABLE IF NOT EXISTS account_inventory (
        account_id TEXT NOT NULL,
        item_id TEXT NOT NULL,
        qty INTEGER NOT NULL DEFAULT 0,
        unlocked INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (account_id, item_id)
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
    `);
    try {
      const cols = this._allRows(this.sql.exec("PRAGMA table_info(accounts)"));
      if (cols.length > 0 && !cols.some((c) => c?.name === "last_pose_json")) {
        this.sql.exec(
          "ALTER TABLE accounts ADD COLUMN last_pose_json TEXT NOT NULL DEFAULT 'null'",
        );
      }
    } catch {}
    this.schemaReady = true;
  }

  _firstRow(cursor) {
    if (!cursor) return null;
    if (typeof cursor.one === "function") {
      try {
        return cursor.one();
      } catch {
        return null;
      }
    }
    if (typeof cursor.toArray === "function") {
      const rows = cursor.toArray();
      return rows[0] || null;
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
          account_id, avatar_id, level, exp, unlocked, unlocked_via, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(account_id, avatar_id) DO UPDATE SET
          level = excluded.level,
          exp = excluded.exp,
          unlocked = excluded.unlocked,
          unlocked_via = excluded.unlocked_via,
          updated_at = excluded.updated_at`,
        accountId,
        char.avatarId,
        char.level,
        char.exp,
        char.unlocked ? 1 : 0,
        char.unlockedVia || "level",
        now,
      );
    }
  }

  _ensureAccountCharacters(accountRow, now = this.now()) {
    const existingRows = this._allRows(
      this.sql.exec(
        "SELECT avatar_id, level, exp, unlocked, unlocked_via, updated_at FROM account_characters WHERE account_id = ?",
        accountRow.id,
      ),
    );
    const normalized = buildAccountCharacters({
      selectedAvatar: accountRow.selected_avatar,
      legacyLevel: accountRow.level,
      legacyExp: accountRow.exp,
      existing: existingRows.length > 0 ? existingRows : null,
      isMigration: existingRows.length === 0,
    });

    if (existingRows.length < normalized.length) {
      this._upsertCharacters(accountRow.id, normalized, now);
    } else {
      const byId = new Map(existingRows.map((r) => [r.avatar_id, r]));
      const needsSync = normalized.filter((c) => {
        const r = byId.get(c.avatarId);
        return !r || Boolean(r.unlocked) !== Boolean(c.unlocked);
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

    const created = this._firstRow(
      this.sql.exec("SELECT * FROM accounts WHERE id = ? LIMIT 1", id),
    );

    return {
      account: toPublicAccount(created, characters),
      sessionToken,
      restoreCode: formatRestoreCode(restoreCode),
      inventory: [],
      skills: [],
      characters,
      loadouts,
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

  async _loadRelations(accountRow) {
    const accountId = typeof accountRow === "string" ? accountRow : accountRow.id;
    const inventoryRows = this._allRows(
      this.sql.exec(
        "SELECT item_id, qty, unlocked, updated_at FROM account_inventory WHERE account_id = ?",
        accountId,
      ),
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
    return {
      inventory: inventoryRows.map((r) => ({
        itemId: r.item_id,
        qty: Number(r.qty) || 0,
        unlocked: Boolean(r.unlocked),
      })),
      skills: skillRows.map((r) => ({
        skillId: r.skill_id,
        skillLevel: Number(r.skill_level) || 1,
        slot: r.slot,
      })),
      characters,
      loadouts,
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
      account: toPublicAccount(updatedRow, rel.characters),
      sessionToken: nextToken,
      inventory: rel.inventory,
      skills: rel.skills,
      characters: rel.characters,
      loadouts: rel.loadouts,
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
      account: toPublicAccount(row, rel.characters),
      inventory: rel.inventory,
      skills: rel.skills,
      characters: rel.characters,
      loadouts: rel.loadouts,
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

      this.sql.exec(
        "UPDATE accounts SET selected_avatar = ?, name = ?, level = ?, exp = ?, updated_at = ? WHERE id = ?",
        nextAvatar,
        nextName,
        nextLevel,
        nextExp,
        now,
        row.id,
      );
      const updatedRow = {
        ...row,
        selected_avatar: nextAvatar,
        name: nextName,
        level: nextLevel,
        exp: nextExp,
        updated_at: now,
      };
      const loadouts = this._ensureAccountLoadouts(row.id, characters, now);
      return {
        account: toPublicAccount(updatedRow, characters),
        characters,
        loadouts,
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
      const effectiveCoins = Number.isFinite(coinsOverride)
        ? Math.max(0, Math.floor(coinsOverride))
        : Math.max(0, Math.floor(Number(row.coins) || 0));
      let characters = this._ensureAccountCharacters(row, now);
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
      this.sql.exec(
        "UPDATE accounts SET coins = ?, updated_at = ? WHERE id = ?",
        nextCoins,
        now,
        row.id,
      );
      const targetChar = characters.find((c) => c.avatarId === avatarId) || {
        avatarId,
        level: 1,
        exp: 0,
      };
      const nextVia = cost > 0 ? "coins" : "level";
      this.sql.exec(
        `INSERT INTO account_characters (
          account_id, avatar_id, level, exp, unlocked, unlocked_via, updated_at
        ) VALUES (?, ?, ?, ?, 1, ?, ?)
        ON CONFLICT(account_id, avatar_id) DO UPDATE SET
          unlocked = 1,
          unlocked_via = excluded.unlocked_via,
          updated_at = excluded.updated_at`,
        row.id,
        avatarId,
        targetChar.level,
        targetChar.exp,
        nextVia,
        now,
      );
      characters = characters.map((c) =>
        c.avatarId === avatarId
          ? { ...c, unlocked: true, unlockedVia: nextVia }
          : c,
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
      const effectiveCoins = Number.isFinite(coinsOverride)
        ? Math.max(0, Math.floor(coinsOverride))
        : Math.max(0, Math.floor(Number(row.coins) || 0));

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

      const nextCoins = effectiveCoins - check.cost;
      this.sql.exec(
        "UPDATE accounts SET coins = ?, level = ?, updated_at = ? WHERE id = ?",
        nextCoins,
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
        coins: nextCoins,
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

  async saveProgressionBatch(entries = []) {
    await this.ensureSchema();
    if (!Array.isArray(entries) || entries.length === 0) return 0;
    let saved = 0;
    const currentNow = this.now();
    for (const item of entries) {
      if (!item?.id) continue;
      const didSave = await this._withAccountLock(item.id, async () => {
        const existing = this._firstRow(
          this.sql.exec("SELECT * FROM accounts WHERE id = ? LIMIT 1", item.id),
        );
        if (!existing) return false;
        const existingChars = this._ensureAccountCharacters(existing, currentNow);
        const name =
          typeof item.name === "string" && cleanPlayerName(item.name)
            ? cleanPlayerName(item.name)
            : existing.name;
        const coins = Number.isFinite(item.coins)
          ? Math.max(0, Math.floor(item.coins))
          : Number(existing.coins) || 0;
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

        this._upsertCharacters(item.id, mergedChars, updatedAt);
        this.sql.exec(
          `UPDATE accounts
           SET name = ?, level = ?, exp = ?, coins = ?,
               selected_avatar = ?, equipped_json = ?,
               visited_landmarks_json = ?, last_pose_json = ?, updated_at = ?
           WHERE id = ?`,
          name,
          level,
          exp,
          coins,
          selectedAvatar,
          equippedJson,
          visitedJson,
          lastPoseJson,
          updatedAt,
          item.id,
        );
        return true;
      });
      if (didSave) saved++;
    }
    return saved;
  }
}
