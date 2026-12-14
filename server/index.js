import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { pipeline } from "node:stream";
import { fileURLToPath } from "node:url";
import {
  createBrotliCompress,
  createGzip,
  constants as zlibConstants,
} from "node:zlib";
import { WebSocketServer, WebSocket } from "ws";
import { normalizeEndpointPath } from "../src/core/network/endpoint.js";
import { buildAreaRecord } from "./areas.js";
import {
  corsHeadersForHealth,
  extractRequestHosts,
  isAllowedOrigin,
} from "./origin.js";
import { Room } from "./Room.js";
import {
  getProgressionSaveIntervalMs,
  MemoryAccountStore,
  SqliteAccountStore,
} from "./progression/AccountStore.js";
import { RestoreRateLimiter } from "./progression/restoreCode.js";
import {
  extractClientIp,
  handleAccountApiRequest,
} from "./progression/accountApi.js";

export { corsHeadersForHealth, extractRequestHosts, isAllowedOrigin };

const root = fileURLToPath(new URL("../", import.meta.url));
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css",
  ".json": "application/json",
  ".glb": "model/gltf-binary",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".woff2": "font/woff2",
  ".webmanifest": "application/manifest+json",
};
const compressibleExts = new Set([
  ".html",
  ".js",
  ".css",
  ".json",
  ".svg",
  ".glb",
  ".wav",
  ".webmanifest",
]);
function pickEncoding(req, ext, size) {
  if (req.method !== "GET" || size < 1024 || !compressibleExts.has(ext))
    return null;
  const accept = String(req.headers["accept-encoding"] || "");
  if (/\bbr\b/i.test(accept)) return "br";
  if (/\bgzip\b/i.test(accept)) return "gzip";
  return null;
}
function cacheControlFor(path, ext) {
  if (ext === ".html" || path === "/sw.js") return "no-cache";
  if (path.startsWith("/assets/")) return "public, max-age=31536000, immutable";
  return "public, max-age=3600";
}
async function readNodeJsonBody(req, maxBytes = 2048) {
  try {
    const chunks = [];
    let total = 0;
    for await (const chunk of req) {
      const buf = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
      total += buf.length;
      if (total > maxBytes) return null;
      chunks.push(buf);
    }
    if (total === 0) return null;
    const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed
      : null;
  } catch {
    return null;
  }
}

export async function handleNodeAccountRequest(req, res, online, pathnameOverride = "") {
  if (!online?.accountStore) {
    res.writeHead(503, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify({ ok: false, error: "STARTING" }));
    return;
  }
  const rawPathname =
    pathnameOverride ||
    new URL(req.originalUrl || req.url || "/", "http://local").pathname;
  const pathname = normalizeEndpointPath(rawPathname, "/");
  const maxBodyBytes = pathname === "/api/account/sync" ? 65536 : 2048;
  const resSpec = await handleAccountApiRequest({
    method: req.method,
    pathname,
    headers: req.headers,
    readJsonBody: () => readNodeJsonBody(req, maxBodyBytes),
    clientIp: extractClientIp(req.headers, req.socket?.remoteAddress),
    store: online.accountStore,
    rateLimiter: online.restoreLimiter,
    sessionHooks: online.sessionHooks || null,
    config: online.config,
    env: process.env,
  });
  res.writeHead(resSpec.status, resSpec.headers);
  res.end(resSpec.body);
}

export async function attachOnlineServer(
  server,
  {
    now,
    reconnectMs,
    rejectUnknownUpgrade = false,
    accountStore = null,
    pepper = process.env.RESTORE_PEPPER || "",
  } = {},
) {
  const catalog = JSON.parse(
    await readFile(resolve(root, "src/data/app-config.json"), "utf8"),
  );
  const config = JSON.parse(
    await readFile(resolve(root, "src/data/online-config.json"), "utf8"),
  );
  const areas = new Map();
  for (const area of catalog.areas.items.filter(
    (a) => a.enabled !== false && a.disabled !== true,
  )) {
    if (!/^[a-z0-9-]+$/.test(area.id)) throw new Error("Invalid area id");
    const data = JSON.parse(
      await readFile(
        resolve(root, `src/modules/areas/${area.id}/model/osm.json`),
        "utf8",
      ),
    );
    areas.set(area.id, buildAreaRecord(area, data));
  }
  const clock = typeof now === "function" ? now : () => Date.now();
  const store =
    accountStore || new MemoryAccountStore({ pepper, now: clock });
  const restoreLimiter = new RestoreRateLimiter({ now: clock });
  let room;
  const inFlightFlushes = new Map();
  async function flushPlayerSerialized(player) {
    if (
      !store ||
      !room ||
      !player?.accountId ||
      (!player.profileDirty && !player.poseDirty)
    ) {
      return 0;
    }
    const accountId = player.accountId;
    const prev = inFlightFlushes.get(accountId) || Promise.resolve();
    const run = prev
      .catch(() => 0)
      .then(async () => {
        if (!player.profileDirty && !player.poseDirty) return 0;
        const flushedProfileAt = player.profileUpdatedAt || 0;
        const flushedPoseAt = player.poseUpdatedAt || 0;
        const snapshot = room.exportPlayerProfile(player);
        if (!snapshot) return 0;
        const saved = await store.saveProgressionBatch([snapshot]);
        if (saved > 0) {
          if ((player.profileUpdatedAt || 0) <= flushedProfileAt) {
            player.profileDirty = false;
          }
          if ((player.poseUpdatedAt || 0) <= flushedPoseAt) {
            player.poseDirty = false;
          }
        }
        return saved;
      });
    inFlightFlushes.set(accountId, run);
    try {
      return await run;
    } finally {
      if (inFlightFlushes.get(accountId) === run) {
        inFlightFlushes.delete(accountId);
      }
    }
  }
  async function flushDirtyProfiles(specificPlayer = null) {
    if (!store || !room) return 0;
    if (specificPlayer) {
      return flushPlayerSerialized(specificPlayer);
    }
    const dirty = room.collectDirtyProfiles();
    if (dirty.length === 0) return 0;
    let totalSaved = 0;
    for (const item of dirty) {
      totalSaved += await flushPlayerSerialized(item.player);
    }
    return totalSaved;
  }
  async function flushAccountProfile(accountId) {
    if (!accountId || !room) return 0;
    const inflight = inFlightFlushes.get(accountId);
    if (inflight) {
      await inflight.catch(() => 0);
    }
    let total = 0;
    for (const p of room.players.values()) {
      if (
        p.accountId === accountId &&
        !p.evicted &&
        (p.profileDirty || p.poseDirty)
      ) {
        total += await flushPlayerSerialized(p);
      }
    }
    return total;
  }
  const joiningAccountKicks = new Map();
  async function kickAccountSession(
    accountId,
    {
      excludeToken = null,
      excludePending = null,
      code = "SESSION_REPLACED",
      message = "Nhân vật này vừa đăng nhập ở trình duyệt/thiết bị khác. Tiến trình đã được lưu và phiên này đã đăng xuất.",
    } = {},
  ) {
    if (!room || !accountId) return 0;
    const pendingSet = joiningAccountKicks.get(accountId);
    let pendingKicked = 0;
    if (pendingSet && pendingSet.size > 0) {
      for (const pending of [...pendingSet]) {
        if (excludePending && pending === excludePending) {
          continue;
        }
        if (excludeToken && pending.token && pending.token === excludeToken) {
          continue;
        }
        pending.sendError?.(code, message);
        pending.kick?.(4009, code);
        pendingSet.delete(pending);
        pendingKicked++;
      }
      if (pendingSet.size === 0) joiningAccountKicks.delete(accountId);
    }
    const evicted = room.evictAccount(accountId, {
      excludeToken,
      code,
      message,
    });
    for (const oldPlayer of evicted) {
      if (oldPlayer.accountId) {
        oldPlayer.profileDirty = true;
        await flushDirtyProfiles(oldPlayer).catch(() => {});
      }
    }
    return evicted.length + pendingKicked;
  }
  room = new Room(areas, {
    now,
    reconnectMs: reconnectMs ?? config.reconnectSeconds * 1000,
    maxPlayersPerRegion: config.maxPlayersPerRegion,
    maxTotalPlayers: config.maxTotalPlayers,
    combatTrainingEnabled: process.env.COMBAT_TRAINING === '1',
    onFlushProfile: (p) => {
      void flushDirtyProfiles(p).catch(() => {});
    },
  });
  const sessionHooks = {
    isAccountOnline: (accountId) =>
      room.isAccountOnline(accountId) ||
      (joiningAccountKicks.get(accountId)?.size || 0) > 0,
    kickAccountSession: (accountId) => kickAccountSession(accountId),
    flushAccountProfile: (accountId) => flushAccountProfile(accountId),
    getLiveAccountSnapshot: (accountId) =>
      room.getLiveAccountSnapshot?.(accountId) || null,
    isPlayerInCombatOrBusy: (accountId, opts) =>
      room.isPlayerInCombatOrBusy?.(accountId, opts) || null,
    applyCharacterSelectionToRoom: async (accountId, payload) => {
      room.applyCharacterSelection?.(accountId, payload);
    },
    applySkillUpgradeToRoom: async (accountId, payload) => {
      room.applySkillUpgrade?.(accountId, payload);
    },
    applySkillLoadoutToRoom: async (accountId, payload) => {
      room.applySkillLoadout?.(accountId, payload);
    },
    applyAvatarUnlockToRoom: async (accountId, payload) => {
      room.applyAvatarUnlock?.(accountId, payload);
    },
    applyInventoryShopToRoom: async (accountId, payload) => {
      room.applyInventoryShop?.(accountId, payload);
    },
    applyEquipmentToRoom: async (accountId, payload) => {
      room.applyEquipmentChange?.(accountId, payload);
    },
    applyQuickSlotsToRoom: async (accountId, payload) => {
      room.applyQuickSlotsChange?.(accountId, payload);
    },
    applyTalentUpdateToRoom: async (accountId, payload) => {
      room.applyTalentUpdate?.(accountId, payload);
    },
    applyAccountSyncToRoom: async (accountId, payload) => {
      room.applyAccountSync?.(accountId, payload);
    },
  };
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 2048,
    perMessageDeflate: false,
  });
  const expectedPath = normalizeEndpointPath(config.path, "/online");
  server.on("upgrade", (req, socket, head) => {
    let pathname = "/";
    try {
      pathname = normalizeEndpointPath(
        new URL(req.url, "http://local").pathname,
        "/",
      );
    } catch {
      if (rejectUnknownUpgrade) {
        socket.end("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n");
      }
      return;
    }
    if (pathname !== expectedPath) {
      if (rejectUnknownUpgrade) {
        socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
      }
      return;
    }
    const validOrigin = isAllowedOrigin(req, config, process.env);
    if (!config.enabled || !validOrigin) {
      socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) =>
      wss.emit("connection", ws, req),
    );
  });
  wss.on("connection", (ws) => {
    let player,
      joining = false,
      closed = false,
      windowAt = Date.now(),
      messages = 0;
    ws.alive = true;
    ws.missedPongs = 0;
    ws.on("pong", () => {
      ws.alive = true;
      ws.missedPongs = 0;
    });
    ws.on("error", () => {});
    const send = (message) => {
      if (ws.readyState === WebSocket.OPEN) {
        if (ws.bufferedAmount > 1024 * 1024) return ws.terminate();
        ws.send(JSON.stringify(message));
      }
    };
    const kick = (wsCode = 4009, reason = "SESSION_REPLACED", { evict = true } = {}) => {
      closed = true;
      clearTimeout(deadline);
      if (player) {
        if (evict) player.evicted = true;
        player = null;
      }
      try {
        if (
          ws.readyState === WebSocket.OPEN ||
          ws.readyState === WebSocket.CONNECTING
        ) {
          ws.close(wsCode, reason);
        }
      } catch {}
    };
    const deadline = setTimeout(() => {
      if (!player) ws.close(4001, "Join timeout");
    }, 8000);
    ws.on("message", async (data) => {
      if (closed || player?.evicted) return;
      if (Date.now() - windowAt > 1000) {
        windowAt = Date.now();
        messages = 0;
      }
      if (++messages > 60) return ws.close(4008, "Too many messages");
      let m;
      try {
        m = JSON.parse(data);
      } catch {
        return ws.close(4002, "Invalid JSON");
      }
      if (!m || typeof m !== "object") return ws.close(4002, "Invalid message");
      if (!player) {
        if (m.type !== "join" || joining) return;
        joining = true;
        let pendingEntry = null;
        let pendingAccountId = null;
        try {
          const hasSessionToken =
            m.sessionToken !== undefined &&
            m.sessionToken !== null &&
            m.sessionToken !== "";
          let accountData = null;
          if (hasSessionToken) {
            if (typeof m.sessionToken === "string") {
              accountData = await store.getBySessionToken({
                sessionToken: m.sessionToken,
              });
            }
            if (closed || ws.readyState !== WebSocket.OPEN) return;
            if (!accountData?.account?.id) {
              send({
                type: "error",
                code: "SESSION_REPLACED",
                message:
                  "Phiên nhân vật đã hết hạn hoặc vừa được đăng nhập ở trình duyệt/thiết bị khác.",
              });
              kick(4009, "SESSION_REPLACED");
              return;
            }
            pendingAccountId = accountData.account.id;
            pendingEntry = {
              token: typeof m.token === "string" ? m.token : null,
              sendError: (code, message) => send({ type: "error", code, message }),
              kick,
            };
            let pendingSet = joiningAccountKicks.get(pendingAccountId);
            if (!pendingSet) {
              pendingSet = new Set();
              joiningAccountKicks.set(pendingAccountId, pendingSet);
            }
            pendingSet.add(pendingEntry);

            await kickAccountSession(pendingAccountId, {
              excludeToken: m.token || null,
              excludePending: pendingEntry,
              code: "SESSION_REPLACED",
              message:
                "Nhân vật này vừa đăng nhập ở một tab hoặc trình duyệt khác.",
            });
            if (closed || ws.readyState !== WebSocket.OPEN) return;
            accountData = await store.getBySessionToken({
              sessionToken: m.sessionToken,
            });
            if (closed || ws.readyState !== WebSocket.OPEN) return;
            if (!accountData?.account?.id) {
              send({
                type: "error",
                code: "SESSION_REPLACED",
                message:
                  "Phiên nhân vật đã hết hạn hoặc vừa được đăng nhập ở trình duyệt/thiết bị khác.",
              });
              kick(4009, "SESSION_REPLACED");
              return;
            }
          }
          const result = room.join(m, send, { accountData, kick });
          if (result.error) {
            send({ type: "error", code: result.error, message: result.message });
            ws.close(4003, result.error);
            return;
          }
          player = result.player;
          clearTimeout(deadline);
        } finally {
          if (pendingAccountId && pendingEntry) {
            const set = joiningAccountKicks.get(pendingAccountId);
            if (set) {
              set.delete(pendingEntry);
              if (set.size === 0) joiningAccountKicks.delete(pendingAccountId);
            }
          }
          joining = false;
        }
      } else if (m.type === "state") room.state(player, m);
      else if (m.type === "pickup") room.pickup(player, m.charmId);
      else if (m.type === "pickup_orb") room.pickupOrb(player, m.orbId);
      else if (m.type === "visit_landmark") room.visitLandmark(player, m.landmarkId);
      else if (m.type === "youth_reward") room.youthRideReward(player, m.rideId);
      else if (m.type === "binoculars_rent") room.binocularsRent(player);
      else if (m.type === "binoculars_reward") room.binocularsReward(player, m.spotId, m.spotKind);
      else if (m.type === "use_charm") room.useCharm(player, m.tier);
      else if (m.type === "use_quick_item") room.useQuickItem?.(player, m);
      else if (m.type === "use_skill") room.useSkill?.(player, m.slot, m);
      else if (m.type === "traffic_crash") room.trafficCrash?.(player, m);
      else if (m.type === "combat") room.combatAction(player, m);
      else if (m.type === "pvp_challenge") room.pvpChallenge?.(player, m);
      else if (m.type === "pvp_respond") room.pvpRespond?.(player, m);
      else if (m.type === "pvp_forfeit") room.pvpForfeit?.(player, m);
      else if (m.type === "mode_action") room.modeAction(player, m);
      else if (m.type === "region") room.region(player, m.region);
      else if (m.type === "pause") {
        room.pause(player, m.reason);
      } else if (m.type === "leave") ws.close(1000, "Leaving");
    });
    ws.on("close", (code) => {
      closed = true;
      clearTimeout(deadline);
      if (player) {
        const closingPlayer = player;
        player = null;
        if (!closingPlayer.evicted) {
          if (closingPlayer.accountId) {
            closingPlayer.profileDirty = true;
            void flushDirtyProfiles(closingPlayer).catch(() => {});
          }
          room.disconnect(closingPlayer, code === 1000);
        }
      }
    });
  });
  const tick = setInterval(() => room.snapshot(), 50);
  const flushIntervalMs = getProgressionSaveIntervalMs(config);
  const flushTimer = setInterval(() => {
    void flushDirtyProfiles().catch(() => {});
  }, flushIntervalMs);
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) {
        ws.missedPongs = (ws.missedPongs || 0) + 1;
        if (ws.missedPongs >= 2) {
          ws.terminate();
          continue;
        }
      } else {
        ws.missedPongs = 0;
      }
      ws.alive = false;
      try {
        ws.ping();
      } catch {}
    }
  }, 10000);
  return {
    room,
    wss,
    config,
    accountStore: store,
    restoreLimiter,
    sessionHooks,
    kickAccountSession,
    flushDirtyProfiles,
    async close() {
      clearInterval(tick);
      clearInterval(flushTimer);
      clearInterval(heartbeat);
      room.clearFlushTimers?.();
      await Promise.allSettled([...inFlightFlushes.values()]);
      await flushDirtyProfiles().catch(() => {});
      for (const ws of wss.clients) ws.terminate();
      await new Promise((r) => wss.close(r));
    },
  };
}

export async function createGameServer({
  dist = resolve(root, "dist"),
  now,
  reconnectMs,
  accountStore = null,
  pepper = process.env.RESTORE_PEPPER || "",
} = {}) {
  let online;
  const server = createServer(async (req, res) => {
    try {
      const path = normalizeEndpointPath(
        decodeURIComponent(new URL(req.url, "http://local").pathname),
        "/",
      );
      if (path.startsWith("/api/account/")) {
        await handleNodeAccountRequest(req, res, online, path);
        return;
      }
      if (path === "/health") {
        const corsHeaders = corsHeadersForHealth(
          req,
          online?.config,
          process.env,
        );
        if (req.method === "OPTIONS") {
          res.writeHead(204, {
            ...corsHeaders,
            "Cache-Control": "no-store",
          });
          res.end();
          return;
        }
        res.writeHead(200, {
          ...corsHeaders,
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        });
        res.end(
          JSON.stringify(
            online?.room.summary() ?? {
              ok: true,
              players: 0,
              connected: 0,
              limit: 10,
              maxTotalPlayers: 80,
              regions: {},
              rooms: {},
            },
          ),
        );
        return;
      }
      if (!["GET", "HEAD"].includes(req.method)) {
        res.writeHead(405);
        res.end();
        return;
      }
      let file = resolve(dist, "." + (path === "/" ? "/index.html" : path));
      if (!file.startsWith(resolve(dist) + sep)) {
        res.writeHead(403);
        res.end();
        return;
      }
      let info;
      try {
        info = await stat(file);
      } catch {
        if (extname(path)) {
          res.writeHead(404);
          res.end();
          return;
        }
        file = resolve(dist, "index.html");
        info = await stat(file);
      }
      if (!info.isFile()) {
        res.writeHead(404);
        res.end();
        return;
      }
      const ext = extname(file);
      const encoding = pickEncoding(req, ext, info.size);
      const headers = {
        "Content-Type": types[ext] || "application/octet-stream",
        "Cache-Control": cacheControlFor(path, ext),
        "X-Content-Type-Options": "nosniff",
      };
      if (compressibleExts.has(ext)) {
        headers.Vary = "Accept-Encoding";
      }
      if (encoding) {
        headers["Content-Encoding"] = encoding;
      } else {
        headers["Content-Length"] = info.size;
      }
      res.writeHead(200, headers);
      if (req.method === "HEAD") {
        res.end();
        return;
      }
      const source = createReadStream(file);
      if (encoding === "br") {
        const compressor = createBrotliCompress({
          params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 4 },
        });
        pipeline(source, compressor, res, () => {});
      } else if (encoding === "gzip") {
        const compressor = createGzip({ level: 6 });
        pipeline(source, compressor, res, () => {});
      } else {
        pipeline(source, res, () => {});
      }
    } catch {
      res.writeHead(404);
      res.end("Build frontend first: npm run build");
    }
  });
  online = await attachOnlineServer(server, {
    now,
    reconnectMs,
    rejectUnknownUpgrade: true,
    accountStore,
    pepper,
  });
  return {
    server,
    room: online.room,
    accountStore: online.accountStore,
    flushDirtyProfiles: online.flushDirtyProfiles,
    async close() {
      await online.close();
      await new Promise((r) => server.close(r));
    },
  };
}
async function createStandaloneSqliteStore(dbPath) {
  try {
    const { DatabaseSync } = await import("node:sqlite");
    const db = new DatabaseSync(dbPath);
    const sql = {
      exec(query, ...params) {
        if (params.length === 0 && !/^\s*(SELECT|WITH|PRAGMA)\b/i.test(query)) {
          db.exec(query);
          return [];
        }
        const stmt = db.prepare(query);
        if (/^\s*(SELECT|WITH|PRAGMA)\b/i.test(query)) {
          return stmt.all(...params);
        }
        stmt.run(...params);
        return [];
      },
    };
    const store = new SqliteAccountStore(sql, {
      pepper: process.env.RESTORE_PEPPER || "",
    });
    await store.ensureSchema();
    return {
      accountStore: store,
      close: () => {
        try {
          db.close();
        } catch {}
      },
    };
  } catch {
    return null;
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const dbPath = process.env.ACCOUNTS_DB_PATH || "/tmp/hue-accounts.sqlite";
  const sqliteBacking = await createStandaloneSqliteStore(dbPath);
  const app = await createGameServer({
    accountStore: sqliteBacking?.accountStore || null,
  });
  app.server.listen(Number(process.env.PORT) || 3000, "0.0.0.0", () =>
    console.log(
      `Hue game + online: http://localhost:${app.server.address().port}`,
    ),
  );
  for (const signal of ["SIGINT", "SIGTERM"])
    process.on(signal, () =>
      app
        .close()
        .finally(() => sqliteBacking?.close?.())
        .then(() => process.exit(0)),
    );
}
