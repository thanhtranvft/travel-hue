import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { SqliteAccountStore } from "../server/progression/AccountStore.js";
import { sha256Hex } from "../server/progression/restoreCode.js";
import { HueOnlineRoomController } from "../worker/roomController.js";
import { createWorkerAreasMap } from "../worker/areasData.js";

function createDoSqlAdapter(db, { blockPragma = false, blockBegin = true } = {}) {
  return {
    exec(sqlText, ...params) {
      const text = String(sqlText || "").trim();
      if (blockBegin && /^(BEGIN|COMMIT|ROLLBACK)\b/i.test(text)) {
        throw new Error(
          "To execute a transaction, please use the state.storage.transaction() API instead of SQL BEGIN TRANSACTION.",
        );
      }
      if (blockPragma && (/^PRAGMA\b/i.test(text) || /pragma_table_info/i.test(text))) {
        throw new Error("PRAGMA is disabled in restricted mode");
      }
      if (params.length === 0) {
        if (/^(SELECT|PRAGMA|WITH)\b/i.test(text)) {
          const rows = db.prepare(text).all();
          return {
            toArray: () => rows,
            one: () => {
              if (rows.length !== 1) throw new Error("Expected single row");
              return rows[0];
            },
            [Symbol.iterator]: () => rows[Symbol.iterator](),
          };
        }
        db.exec(text);
        return { toArray: () => [], one: () => { throw new Error("No rows"); }, [Symbol.iterator]: () => [][Symbol.iterator]() };
      }
      const stmt = db.prepare(text);
      if (/^(SELECT|PRAGMA|WITH)\b/i.test(text)) {
        const rows = stmt.all(...params);
        return {
          toArray: () => rows,
          one: () => {
            if (rows.length !== 1) throw new Error("Expected single row");
            return rows[0];
          },
          [Symbol.iterator]: () => rows[Symbol.iterator](),
        };
      }
      stmt.run(...params);
      return { toArray: () => [], one: () => { throw new Error("No rows"); }, [Symbol.iterator]: () => [][Symbol.iterator]() };
    },
  };
}

function seedLegacySchema(db) {
  db.exec(`
    CREATE TABLE accounts (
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
    CREATE TABLE account_inventory (
      account_id TEXT NOT NULL,
      item_id TEXT NOT NULL,
      qty INTEGER NOT NULL DEFAULT 0,
      unlocked INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (account_id, item_id)
    );
    CREATE TABLE account_characters (
      account_id TEXT NOT NULL,
      avatar_id TEXT NOT NULL,
      level INTEGER NOT NULL DEFAULT 1,
      exp INTEGER NOT NULL DEFAULT 0,
      unlocked INTEGER NOT NULL DEFAULT 0,
      unlocked_via TEXT NOT NULL DEFAULT 'level',
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (account_id, avatar_id)
    );
  `);
}

test("SqliteAccountStore migrates legacy DO SQLite schemas cleanly even when BEGIN and PRAGMA throw", async () => {
  for (const blockPragma of [false, true]) {
    const db = new DatabaseSync(":memory:");
    seedLegacySchema(db);

    const sessionToken = "tok_legacy_worker_test_1234567890";
    const restoreCode = "ABCD2345EF";
    const sessionHash = await sha256Hex(`session:${sessionToken}`);
    const restoreLookup = await sha256Hex(`restore::${restoreCode}`);
    const now = 1700000000000;

    db.prepare(
      `INSERT INTO accounts (
        id, restore_lookup, session_token_hash, name, exp, level, coins,
        selected_avatar, equipped_json, visited_landmarks_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run("acc_legacy", restoreLookup, sessionHash, "CunLegacy", 250, 2, 88, "boy", "{}", "[]", now, now);

    db.prepare(
      `INSERT INTO account_characters (account_id, avatar_id, level, exp, unlocked, unlocked_via, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run("acc_legacy", "boy", 2, 250, 1, "starter", now);

    db.prepare(
      `INSERT INTO account_inventory (account_id, item_id, qty, unlocked, updated_at)
       VALUES (?, ?, ?, ?, ?)`,
    ).run("acc_legacy", "potion_hp_small", 3, 1, now);

    const sql = createDoSqlAdapter(db, { blockPragma, blockBegin: true });
    const store = new SqliteAccountStore(sql, { now: () => now + 1000 });

    await store.ensureSchema();
    assert.equal(store._supportsSqlBegin, false);

    // /api/account/me path
    const me = await store.getBySessionToken({ sessionToken });
    assert.ok(me?.account);
    assert.equal(me.account.name, "CunLegacy");
    assert.equal(me.account.coins, 88);
    assert.equal(me.bossKills, 0);

    // Missing token returns null without cursor.one() throwing
    const missing = await store.getBySessionToken({
      sessionToken: "tok_nonexistent_1234567890",
    });
    assert.equal(missing, null);

    // Sync & batch save with _supportsSqlBegin === false
    const synced = await store.syncAccountSnapshot({
      sessionToken,
      exp: 420,
      level: 3,
      coins: 120,
      selectedAvatar: "boy",
    });
    assert.ok(synced?.account);

    const savedCount = await store.saveProgressionBatch([
      {
        id: "acc_legacy",
        exp: 450,
        level: 3,
        coins: 135,
        bossKills: 2,
        selectedAvatar: "boy",
        lastPose: { region: "quoc-hoc", x: 1, y: 0, z: 2, heading: 0.5 },
      },
    ]);
    assert.equal(savedCount, 1);

    // Restore by code
    const restored = await store.restoreByCode({ restoreCode });
    assert.ok(restored?.account);
    assert.ok(restored?.sessionToken);
    assert.equal(restored.bossKills, 2);

    db.close();
  }
});

test("HueOnlineRoomController returns structured CORS JSON 500 if accountStore fails unexpectedly", async () => {
  const failingStore = {
    async getBySessionToken() {
      throw new Error("Simulated DO SQLite failure");
    },
  };
  const controller = new HueOnlineRoomController({ accountStore: failingStore });
  const req = new Request("https://travel-hue.thanhtran-470.workers.dev/api/account/me", {
    method: "GET",
    headers: {
      Origin: "https://travel-hue.thanhtran-470.workers.dev",
      Authorization: "Bearer tok_1234567890123456",
    },
  });
  const res = await controller.fetch(req);
  assert.equal(res.status, 500);
  assert.equal(
    res.headers.get("Access-Control-Allow-Origin"),
    "https://travel-hue.thanhtran-470.workers.dev",
  );
  const body = await res.json();
  assert.equal(body.ok, false);
  assert.equal(body.error, "INTERNAL_ERROR");
});

test("createWorkerAreasMap loads areas lazily and server/worker code avoids Three.js imports", () => {
  const areas = createWorkerAreasMap();
  assert.equal(areas.size, 4);
  assert.equal(areas.has("quoc-hoc"), true);
  assert.equal(areas.has("south-bank"), false);
  const quocHoc = areas.get("quoc-hoc");
  assert.ok(quocHoc?.spawn);
  assert.ok(quocHoc?.region);

  const checkDirs = ["server", "worker"];
  for (const dir of checkDirs) {
    const walk = (p) => {
      for (const entry of fs.readdirSync(p, { withFileTypes: true })) {
        const full = path.join(p, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith(".js")) {
          const src = fs.readFileSync(full, "utf8");
          assert.equal(
            /from\s+["']three["']/.test(src),
            false,
            `${full} must not import three`,
          );
        }
      }
    };
    walk(path.resolve(dir));
  }
});
