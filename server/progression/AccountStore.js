import {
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
import { isAvatarUnlockedForLevel } from "../../src/core/progression/progressionCatalog.js";
import {
  clampSkillRank,
  getNextUpgradeCost,
  getSkillDefinition,
  SKILL_MAX_RANK,
  SKILL_MIN_RANK,
} from "../../src/core/progression/skillsCatalog.js";

export function expRequiredForLevel(level = 1) {
  const lvl = Math.max(1, Math.floor(Number(level) || 1));
  return 100 + (lvl - 1) * 80;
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

export function toPublicAccount(row) {
  if (!row) return null;
  const level = Math.max(1, Math.floor(Number(row.level) || 1));
  const exp = Math.max(0, Math.floor(Number(row.exp) || 0));
  return {
    id: row.id,
    name: row.name,
    level,
    exp,
    nextLevelExp: expRequiredForLevel(level),
    coins: Math.max(0, Math.floor(Number(row.coins) || 0)),
    selectedAvatar: cleanAvatarId(row.selected_avatar ?? row.selectedAvatar),
    equipped:
      typeof row.equipped_json === "string"
        ? safeParseJsonObject(row.equipped_json, {})
        : sanitizeEquipped(row.equipped),
    visitedLandmarks:
      typeof row.visited_landmarks_json === "string"
        ? sanitizeVisitedLandmarks(safeParseJsonArray(row.visited_landmarks_json, []))
        : sanitizeVisitedLandmarks(row.visitedLandmarks),
    createdAt: Number(row.created_at ?? row.createdAt ?? 0),
    updatedAt: Number(row.updated_at ?? row.updatedAt ?? 0),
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
  }

  async ensureSchema() {}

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
      createdAt: now,
      updatedAt: now,
    };

    this.accountsById.set(id, record);
    this.accountIdByRestoreLookup.set(restoreLookup, id);
    this.accountIdBySessionHash.set(sessionTokenHash, id);
    this.inventoryByAccountId.set(id, []);
    this.skillsByAccountId.set(id, []);

    return {
      account: toPublicAccount(record),
      sessionToken,
      restoreCode: formatRestoreCode(restoreCode),
      inventory: [],
      skills: [],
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
    return {
      account: toPublicAccount(record),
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
    record.sessionTokenHash = nextSessionHash;
    record.updatedAt = now;
    this.accountIdBySessionHash.set(nextSessionHash, record.id);

    return {
      account: toPublicAccount(record),
      sessionToken: nextToken,
      inventory: structuredClone(this.inventoryByAccountId.get(record.id) || []),
      skills: structuredClone(this.skillsByAccountId.get(record.id) || []),
    };
  }

  async getBySessionToken({ sessionToken } = {}) {
    if (!isValidSessionToken(sessionToken)) return null;
    const tokenHash = await computeSessionTokenHash(sessionToken);
    const id = this.accountIdBySessionHash.get(tokenHash);
    const record = id ? this.accountsById.get(id) : null;
    if (!record) return null;
    return {
      account: toPublicAccount(record),
      inventory: structuredClone(this.inventoryByAccountId.get(record.id) || []),
      skills: structuredClone(this.skillsByAccountId.get(record.id) || []),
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

    return {
      restoreCode: formatRestoreCode(nextCode),
      account: toPublicAccount(record),
    };
  }

  async updateCharacter({ sessionToken, selectedAvatar, name, now = this.now() } = {}) {
    if (!isValidSessionToken(sessionToken)) return null;
    const tokenHash = await computeSessionTokenHash(sessionToken);
    const id = this.accountIdBySessionHash.get(tokenHash);
    const record = id ? this.accountsById.get(id) : null;
    if (!record) return null;
    if (typeof selectedAvatar === "string") {
      record.selectedAvatar = cleanAvatarId(selectedAvatar);
    }
    if (typeof name === "string") {
      const cleanName = cleanPlayerName(name);
      if (cleanName) record.name = cleanName;
    }
    record.updatedAt = now;
    return { account: toPublicAccount(record) };
  }

  async upgradeSkill({
    sessionToken,
    skillId,
    coinsOverride = null,
    levelOverride = null,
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
    if (Number.isFinite(coinsOverride)) {
      record.coins = Math.max(0, Math.floor(coinsOverride));
    }
    if (Number.isFinite(levelOverride)) {
      record.level = Math.max(1, Math.floor(levelOverride));
    }
    if (!isAvatarUnlockedForLevel(def.avatarId, record.level || 1)) {
      return {
        error: "AVATAR_LOCKED",
        status: 400,
        message: "Cần mở khóa nhân vật này trước khi nâng cấp kỹ năng.",
      };
    }
    const list = sanitizeSkillsList(this.skillsByAccountId.get(record.id) || []);
    const existing = list.find((s) => s.skillId === def.id);
    const currentRank = existing ? existing.skillLevel : SKILL_MIN_RANK;
    if (currentRank >= SKILL_MAX_RANK) {
      return {
        error: "MAX_RANK",
        status: 400,
        message: "Kỹ năng này đã đạt Bậc tối đa (Bậc 5).",
      };
    }
    const cost = getNextUpgradeCost(currentRank);
    const currentCoins = Math.max(0, Math.floor(Number(record.coins) || 0));
    if (!Number.isFinite(cost) || currentCoins < cost) {
      return {
        error: "INSUFFICIENT_COINS",
        status: 400,
        message: `Cần ${cost} Xu để nâng cấp (bạn hiện có ${currentCoins} Xu).`,
      };
    }
    record.coins = currentCoins - cost;
    record.updatedAt = now;
    const nextRank = currentRank + 1;
    const updatedSkill = {
      skillId: def.id,
      skillLevel: nextRank,
      slot: def.slot,
    };
    const nextList = existing
      ? list.map((s) => (s.skillId === def.id ? updatedSkill : s))
      : [...list, updatedSkill];
    this.skillsByAccountId.set(record.id, nextList);
    return {
      account: toPublicAccount(record),
      skill: { ...updatedSkill },
      skills: structuredClone(nextList),
      cost,
    };
  }

  async saveProgressionBatch(entries = []) {
    if (!Array.isArray(entries) || entries.length === 0) return 0;
    let saved = 0;
    const currentNow = this.now();
    for (const item of entries) {
      if (!item?.id) continue;
      const record = this.accountsById.get(item.id);
      if (!record) continue;
      if (typeof item.name === "string") {
        const clean = cleanPlayerName(item.name);
        if (clean) record.name = clean;
      }
      if (Number.isFinite(item.level)) {
        record.level = Math.max(1, Math.floor(item.level));
      }
      if (Number.isFinite(item.exp)) {
        record.exp = Math.max(0, Math.floor(item.exp));
      }
      if (Number.isFinite(item.coins)) {
        record.coins = Math.max(0, Math.floor(item.coins));
      }
      if (typeof item.selectedAvatar === "string") {
        record.selectedAvatar = cleanAvatarId(item.selectedAvatar);
      }
      if (item.equipped && typeof item.equipped === "object") {
        record.equipped = sanitizeEquipped(item.equipped);
      }
      if (Array.isArray(item.visitedLandmarks)) {
        record.visitedLandmarks = sanitizeVisitedLandmarks(item.visitedLandmarks);
      }
      record.updatedAt = Number.isFinite(item.updatedAt)
        ? item.updatedAt
        : currentNow;
      saved++;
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
    `);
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
        equipped_json, visited_landmarks_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
      now,
      now,
    );

    const created = this._firstRow(
      this.sql.exec("SELECT * FROM accounts WHERE id = ? LIMIT 1", id),
    );

    return {
      account: toPublicAccount(created),
      sessionToken,
      restoreCode: formatRestoreCode(restoreCode),
      inventory: [],
      skills: [],
    };
  }

  async _loadRelations(accountId) {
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
    return {
      inventory: inventoryRows.map((r) => ({
        itemId: r.item_id,
        qty: Number(r.qty) || 0,
        unlocked: Boolean(r.unlocked),
      })),
      skills: skillRows.map((r) => ({
        skillId: r.skill_id,
        skillLevel: Number(r.skill_level) || 1,
        slot: Number(r.slot) || 0,
      })),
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
    return {
      account: toPublicAccount(row),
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
    const rel = await this._loadRelations(row.id);

    return {
      account: toPublicAccount(updatedRow),
      sessionToken: nextToken,
      inventory: rel.inventory,
      skills: rel.skills,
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
    const rel = await this._loadRelations(row.id);
    return {
      account: toPublicAccount(row),
      inventory: rel.inventory,
      skills: rel.skills,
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

    return {
      restoreCode: formatRestoreCode(nextCode),
      account: toPublicAccount({ ...row, updated_at: now }),
    };
  }

  async updateCharacter({ sessionToken, selectedAvatar, name, now = this.now() } = {}) {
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
    const nextAvatar =
      typeof selectedAvatar === "string"
        ? cleanAvatarId(selectedAvatar)
        : cleanAvatarId(row.selected_avatar);
    const nextName =
      typeof name === "string" && cleanPlayerName(name)
        ? cleanPlayerName(name)
        : row.name;
    this.sql.exec(
      "UPDATE accounts SET selected_avatar = ?, name = ?, updated_at = ? WHERE id = ?",
      nextAvatar,
      nextName,
      now,
      row.id,
    );
    return {
      account: toPublicAccount({
        ...row,
        selected_avatar: nextAvatar,
        name: nextName,
        updated_at: now,
      }),
    };
  }

  async upgradeSkill({
    sessionToken,
    skillId,
    coinsOverride = null,
    levelOverride = null,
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
    const row = this._firstRow(
      this.sql.exec(
        "SELECT * FROM accounts WHERE session_token_hash = ? LIMIT 1",
        tokenHash,
      ),
    );
    if (!row) {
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
    const effectiveCoins = Number.isFinite(coinsOverride)
      ? Math.max(0, Math.floor(coinsOverride))
      : Math.max(0, Math.floor(Number(row.coins) || 0));
    const effectiveLevel = Number.isFinite(levelOverride)
      ? Math.max(1, Math.floor(levelOverride))
      : Math.max(1, Math.floor(Number(row.level) || 1));

    if (!isAvatarUnlockedForLevel(def.avatarId, effectiveLevel)) {
      return {
        error: "AVATAR_LOCKED",
        status: 400,
        message: "Cần mở khóa nhân vật này trước khi nâng cấp kỹ năng.",
      };
    }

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
    if (currentRank >= SKILL_MAX_RANK) {
      return {
        error: "MAX_RANK",
        status: 400,
        message: "Kỹ năng này đã đạt Bậc tối đa (Bậc 5).",
      };
    }
    const cost = getNextUpgradeCost(currentRank);
    if (!Number.isFinite(cost) || effectiveCoins < cost) {
      return {
        error: "INSUFFICIENT_COINS",
        status: 400,
        message: `Cần ${cost} Xu để nâng cấp (bạn hiện có ${effectiveCoins} Xu).`,
      };
    }
    const nextCoins = effectiveCoins - cost;
    const nextRank = currentRank + 1;

    this.sql.exec(
      "UPDATE accounts SET coins = ?, level = ?, updated_at = ? WHERE id = ?",
      nextCoins,
      effectiveLevel,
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
      nextRank,
      def.slot,
      now,
    );

    const updatedRow = {
      ...row,
      coins: nextCoins,
      level: effectiveLevel,
      updated_at: now,
    };
    const rel = await this._loadRelations(row.id);
    const sanitizedSkills = sanitizeSkillsList(rel.skills);
    return {
      account: toPublicAccount(updatedRow),
      skill: {
        skillId: def.id,
        skillLevel: nextRank,
        slot: def.slot,
      },
      skills: sanitizedSkills,
      cost,
    };
  }

  async saveProgressionBatch(entries = []) {
    await this.ensureSchema();
    if (!Array.isArray(entries) || entries.length === 0) return 0;
    let saved = 0;
    const currentNow = this.now();
    for (const item of entries) {
      if (!item?.id) continue;
      const existing = this._firstRow(
        this.sql.exec("SELECT * FROM accounts WHERE id = ? LIMIT 1", item.id),
      );
      if (!existing) continue;
      const name =
        typeof item.name === "string" && cleanPlayerName(item.name)
          ? cleanPlayerName(item.name)
          : existing.name;
      const level = Number.isFinite(item.level)
        ? Math.max(1, Math.floor(item.level))
        : Number(existing.level) || 1;
      const exp = Number.isFinite(item.exp)
        ? Math.max(0, Math.floor(item.exp))
        : Number(existing.exp) || 0;
      const coins = Number.isFinite(item.coins)
        ? Math.max(0, Math.floor(item.coins))
        : Number(existing.coins) || 0;
      const selectedAvatar =
        typeof item.selectedAvatar === "string"
          ? cleanAvatarId(item.selectedAvatar)
          : cleanAvatarId(existing.selected_avatar);
      const equippedJson =
        item.equipped && typeof item.equipped === "object"
          ? JSON.stringify(sanitizeEquipped(item.equipped))
          : existing.equipped_json || "{}";
      const visitedJson = Array.isArray(item.visitedLandmarks)
        ? JSON.stringify(sanitizeVisitedLandmarks(item.visitedLandmarks))
        : existing.visited_landmarks_json || "[]";
      const updatedAt = Number.isFinite(item.updatedAt)
        ? item.updatedAt
        : currentNow;

      this.sql.exec(
        `UPDATE accounts
         SET name = ?, level = ?, exp = ?, coins = ?,
             selected_avatar = ?, equipped_json = ?,
             visited_landmarks_json = ?, updated_at = ?
         WHERE id = ?`,
        name,
        level,
        exp,
        coins,
        selectedAvatar,
        equippedJson,
        visitedJson,
        updatedAt,
        item.id,
      );
      saved++;
    }
    return saved;
  }
}
