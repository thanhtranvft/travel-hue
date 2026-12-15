import onlineConfig from "../src/data/online-config.json" with { type: "json" };
import { normalizeEndpointPath } from "../src/core/network/endpoint.js";
import { corsHeadersForHealth, isAllowedOrigin } from "../server/origin.js";
import { Room } from "../server/Room.js";
import {
  getProgressionSaveIntervalMs,
  MemoryAccountStore,
  SqliteAccountStore,
} from "../server/progression/AccountStore.js";
import { RestoreRateLimiter } from "../server/progression/restoreCode.js";
import {
  extractClientIp,
  handleAccountApiRequest,
} from "../server/progression/accountApi.js";
import { createWorkerAreasMap } from "./areasData.js";

async function readBoundedJson(request, maxBytes = 2048) {
  try {
    const text = await request.text();
    if (!text || text.length > maxBytes) return null;
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed
      : null;
  } catch {
    return null;
  }
}

const textDecoder = new TextDecoder();

function decodeMessagePayload(data) {
  if (typeof data === "string") {
    if (data.length > 2048) return { tooLarge: true };
    return { text: data };
  }
  if (data instanceof ArrayBuffer) {
    if (data.byteLength > 2048) return { tooLarge: true };
    return { text: textDecoder.decode(data) };
  }
  if (ArrayBuffer.isView(data)) {
    if (data.byteLength > 2048) return { tooLarge: true };
    return { text: textDecoder.decode(data) };
  }
  return { text: "" };
}

export class HueOnlineRoomController {
  constructor({
    env = {},
    sql = null,
    accountStore = null,
    now = () => Date.now(),
    areas = createWorkerAreasMap(),
    config = onlineConfig,
    WebSocketPairImpl = globalThis.WebSocketPair,
    createWebSocketResponse = (client) =>
      new Response(null, { status: 101, webSocket: client }),
  } = {}) {
    this.env = env;
    this.now = now;
    this.config = config;
    this.WebSocketPairImpl = WebSocketPairImpl;
    this.createWebSocketResponse = createWebSocketResponse;
    this.accountStore =
      accountStore ||
      (sql
        ? new SqliteAccountStore(sql, {
            pepper: env?.RESTORE_PEPPER || "",
            now,
          })
        : new MemoryAccountStore({
            pepper: env?.RESTORE_PEPPER || "",
            now,
          }));
    this.restoreLimiter = new RestoreRateLimiter({ now });
    this.room = new Room(areas, {
      now,
      reconnectMs: (config.reconnectSeconds || 60) * 1000,
      maxPlayersPerRegion: config.maxPlayersPerRegion,
      maxTotalPlayers: config.maxTotalPlayers,
      combatTrainingEnabled: config.combatTrainingEnabled === true,
      onFlushProfile: (p) => {
        void this.flushDirtyProfiles(p).catch(() => {});
      },
    });
    this.sessions = new Set();
    this.joiningAccountKicks = new Map();
    this.inFlightFlushes = new Map();
    this.tickTimer = null;
    this.expireTimer = null;
    this.flushTimer = null;
  }

  async flushPlayerSerialized(player) {
    if (
      !this.accountStore ||
      !player?.accountId ||
      (!player.profileDirty && !player.poseDirty)
    ) {
      return 0;
    }
    const accountId = player.accountId;
    const prev = this.inFlightFlushes.get(accountId) || Promise.resolve();
    const run = prev
      .catch(() => 0)
      .then(async () => {
        if (!player.profileDirty && !player.poseDirty) return 0;
        const flushedProfileAt = player.profileUpdatedAt || 0;
        const flushedPoseAt = player.poseUpdatedAt || 0;
        const snapshot = this.room.exportPlayerProfile(player);
        if (!snapshot) return 0;
        const saved = await this.accountStore.saveProgressionBatch([snapshot]);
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
    this.inFlightFlushes.set(accountId, run);
    try {
      return await run;
    } finally {
      if (this.inFlightFlushes.get(accountId) === run) {
        this.inFlightFlushes.delete(accountId);
      }
    }
  }

  async flushDirtyProfiles(specificPlayer = null) {
    if (!this.accountStore) return 0;
    if (specificPlayer) {
      return this.flushPlayerSerialized(specificPlayer);
    }
    const dirty = this.room.collectDirtyProfiles();
    if (dirty.length === 0) return 0;
    let saved = 0;
    for (const item of dirty) {
      saved += await this.flushPlayerSerialized(item.player);
    }
    return saved;
  }

  async flushAccountProfile(accountId) {
    if (!accountId || !this.room) return 0;
    const inflight = this.inFlightFlushes.get(accountId);
    if (inflight) {
      await inflight.catch(() => 0);
    }
    let total = 0;
    for (const p of this.room.players.values()) {
      if (
        p.accountId === accountId &&
        !p.evicted &&
        (p.profileDirty || p.poseDirty)
      ) {
        total += await this.flushPlayerSerialized(p);
      }
    }
    return total;
  }

  async kickAccountSession(
    accountId,
    {
      excludeToken = null,
      excludePending = null,
      code = "SESSION_REPLACED",
      message = "Nhân vật này vừa đăng nhập ở trình duyệt/thiết bị khác. Tiến trình đã được lưu và phiên này đã đăng xuất.",
    } = {},
  ) {
    if (!this.room || !accountId) return 0;
    const pendingSet = this.joiningAccountKicks.get(accountId);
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
      if (pendingSet.size === 0) this.joiningAccountKicks.delete(accountId);
    }
    const evicted = this.room.evictAccount(accountId, {
      excludeToken,
      code,
      message,
    });
    for (const oldPlayer of evicted) {
      if (oldPlayer.accountId) {
        oldPlayer.profileDirty = true;
        await this.flushDirtyProfiles(oldPlayer).catch(() => {});
      }
    }
    return evicted.length + pendingKicked;
  }

  startLoops() {
    if (!this.tickTimer) {
      this.tickTimer = setInterval(() => {
        try {
          this.room.snapshot();
        } catch (err) {
          console.error("[worker] room.snapshot tick error:", err);
        }
      }, 50);
    }
    if (!this.expireTimer) {
      this.expireTimer = setInterval(() => {
        try {
          this.room.expire();
          if (this.sessions.size === 0 && this.room.players.size === 0) {
            this.stopLoops();
          }
        } catch (err) {
          console.error("[worker] room.expire tick error:", err);
        }
      }, 1000);
    }
    if (!this.flushTimer) {
      const flushIntervalMs = getProgressionSaveIntervalMs(this.config);
      this.flushTimer = setInterval(() => {
        void this.flushDirtyProfiles().catch((err) => {
          console.error("[worker] periodic flush error:", err);
        });
      }, flushIntervalMs);
    }
  }

  stopLoops() {
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
    if (this.expireTimer) {
      clearInterval(this.expireTimer);
      this.expireTimer = null;
    }
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
      this.flushTimer = null;
    }
    this.room.clearFlushTimers?.();
  }

  attachSocket(ws) {
    ws.accept();
    this.sessions.add(ws);
    this.startLoops();

    let player = null;
    let joining = false;
    let windowAt = this.now();
    let messages = 0;
    let closed = false;

    const closeSocket = (code, reason) => {
      if (closed) return;
      try {
        ws.close(code, reason);
      } catch {}
    };

    const send = (message) => {
      if (closed) return;
      try {
        ws.send(JSON.stringify(message));
      } catch {}
    };

    const deadline = setTimeout(() => {
      if (!player && !closed) {
        closeSocket(4001, "Join timeout");
      }
    }, 8000);

    const kick = (code = 4009, reason = "SESSION_REPLACED", { evict = true } = {}) => {
      if (closed) return;
      closed = true;
      clearTimeout(deadline);
      this.sessions.delete(ws);
      if (player) {
        if (evict) player.evicted = true;
        player = null;
      }
      try {
        ws.close(code, reason);
      } catch {}
      if (this.sessions.size === 0 && this.room.players.size === 0) {
        this.stopLoops();
      }
    };

    const cleanup = (code = 1006) => {
      if (closed) return;
      closed = true;
      clearTimeout(deadline);
      this.sessions.delete(ws);
      if (player) {
        const disconnectingPlayer = player;
        player = null;
        if (!disconnectingPlayer.evicted) {
          if (disconnectingPlayer.accountId) {
            disconnectingPlayer.profileDirty = true;
            void this.flushDirtyProfiles(disconnectingPlayer).catch(() => {});
          }
          this.room.disconnect(disconnectingPlayer, code === 1000);
        }
      }
      if (this.sessions.size === 0 && this.room.players.size === 0) {
        this.stopLoops();
      }
    };

    ws.addEventListener("message", async (event) => {
      if (closed || player?.evicted) return;
      try {
        const currentNow = this.now();
        if (currentNow - windowAt > 1000) {
          windowAt = currentNow;
          messages = 0;
        }
        if (++messages > 60) {
          closeSocket(4008, "Too many messages");
          cleanup(4008);
          return;
        }

        const decoded = decodeMessagePayload(event?.data);
        if (decoded.tooLarge) {
          closeSocket(1009, "Message too big");
          cleanup(1009);
          return;
        }

        let m;
        try {
          m = JSON.parse(decoded.text);
        } catch {
          closeSocket(4002, "Invalid JSON");
          cleanup(4002);
          return;
        }
        if (!m || typeof m !== "object") {
          closeSocket(4002, "Invalid message");
          cleanup(4002);
          return;
        }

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
                accountData = await this.accountStore.getBySessionToken({
                  sessionToken: m.sessionToken,
                });
              }
              if (closed) return;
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
              let pendingSet = this.joiningAccountKicks.get(pendingAccountId);
              if (!pendingSet) {
                pendingSet = new Set();
                this.joiningAccountKicks.set(pendingAccountId, pendingSet);
              }
              pendingSet.add(pendingEntry);

              await this.kickAccountSession(pendingAccountId, {
                excludeToken: m.token || null,
                excludePending: pendingEntry,
                code: "SESSION_REPLACED",
                message:
                  "Nhân vật này vừa đăng nhập ở một tab hoặc trình duyệt khác.",
              });
              if (closed) return;
              accountData = await this.accountStore.getBySessionToken({
                sessionToken: m.sessionToken,
              });
              if (closed) return;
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
            const result = this.room.join(m, send, { accountData, kick });
            if (result.error) {
              send({ type: "error", code: result.error, message: result.message });
              closeSocket(4003, result.error);
              cleanup(4003);
              return;
            }
            player = result.player;
            clearTimeout(deadline);
          } finally {
            if (pendingAccountId && pendingEntry) {
              const set = this.joiningAccountKicks.get(pendingAccountId);
              if (set) {
                set.delete(pendingEntry);
                if (set.size === 0) this.joiningAccountKicks.delete(pendingAccountId);
              }
            }
            joining = false;
          }
        } else if (m.type === "state") {
          this.room.state(player, m);
        } else if (m.type === "pickup") {
          this.room.pickup(player, m.charmId);
        } else if (m.type === "pickup_orb") {
          this.room.pickupOrb(player, m.orbId);
        } else if (m.type === "visit_landmark") {
          this.room.visitLandmark(player, m.landmarkId);
        } else if (m.type === "youth_reward") {
          this.room.youthRideReward(player, m.rideId);
        } else if (m.type === "binoculars_rent") {
          this.room.binocularsRent(player);
        } else if (m.type === "binoculars_reward") {
          this.room.binocularsReward(player, m.spotId, m.spotKind);
        } else if (m.type === "use_charm") {
          this.room.useCharm(player, m.tier);
        } else if (m.type === "use_quick_item") {
          this.room.useQuickItem?.(player, m);
        } else if (m.type === "use_skill") {
          this.room.useSkill?.(player, m.slot, m);
        } else if (m.type === "traffic_crash") {
          this.room.trafficCrash?.(player, m);
        } else if (m.type === "combat") {
          this.room.combatAction(player, m);
        } else if (m.type === "pvp_challenge") {
          this.room.pvpChallenge?.(player, m);
        } else if (m.type === "pvp_respond") {
          this.room.pvpRespond?.(player, m);
        } else if (m.type === "pvp_forfeit") {
          this.room.pvpForfeit?.(player, m);
        } else if (m.type === "mode_action") {
          this.room.modeAction(player, m);
        } else if (m.type === "region") {
          this.room.region(player, m.region);
        } else if (m.type === "pause") {
          this.room.pause(player, m.reason);
        } else if (m.type === "leave") {
          closeSocket(1000, "Leaving");
          cleanup(1000);
        }
      } catch (err) {
        console.error("[worker] ws message handler error:", err);
        if (!player && !closed) {
          send({
            type: "error",
            code: "SERVER_ERROR",
            message: "Máy chủ vừa gặp sự cố tạm thời khi kết nối.",
          });
          closeSocket(1011, "Internal error");
          cleanup(1011);
        }
      }
    });

    ws.addEventListener("close", (event) => cleanup(event?.code ?? 1006));
    ws.addEventListener("error", () => cleanup(1006));
  }

  async fetch(request) {
    const url = new URL(request.url);
    const pathname = normalizeEndpointPath(url.pathname, "/");
    const expectedPath = normalizeEndpointPath(this.config.path, "/online");

    if (pathname.startsWith("/api/account/")) {
      try {
        const maxBodyBytes = pathname === "/api/account/sync" ? 65536 : 2048;
        const resSpec = await handleAccountApiRequest({
          method: request.method,
          pathname,
          headers: request.headers,
          readJsonBody: () => readBoundedJson(request, maxBodyBytes),
          clientIp: extractClientIp(request.headers),
          store: this.accountStore,
          rateLimiter: this.restoreLimiter,
          sessionHooks: {
            isAccountOnline: (accountId) =>
              this.room.isAccountOnline(accountId) ||
              (this.joiningAccountKicks.get(accountId)?.size || 0) > 0,
            kickAccountSession: (accountId) =>
              this.kickAccountSession(accountId, {
                code: "SESSION_REPLACED",
                message:
                  "Nhân vật này vừa đăng nhập ở trình duyệt/thiết bị khác. Tiến trình đã được lưu và phiên này đã đăng xuất.",
              }),
            flushAccountProfile: (accountId) =>
              this.flushAccountProfile(accountId),
            getLiveAccountSnapshot: (accountId) =>
              this.room.getLiveAccountSnapshot?.(accountId) || null,
            isPlayerInCombatOrBusy: (accountId, opts) =>
              this.room.isPlayerInCombatOrBusy?.(accountId, opts) || null,
            applyCharacterSelectionToRoom: async (accountId, payload) => {
              this.room.applyCharacterSelection?.(accountId, payload);
            },
            applySkillUpgradeToRoom: async (accountId, payload) => {
              this.room.applySkillUpgrade?.(accountId, payload);
            },
            applySkillLoadoutToRoom: async (accountId, payload) => {
              this.room.applySkillLoadout?.(accountId, payload);
            },
            applyAvatarUnlockToRoom: async (accountId, payload) => {
              this.room.applyAvatarUnlock?.(accountId, payload);
            },
            applyInventoryShopToRoom: async (accountId, payload) => {
              this.room.applyInventoryShop?.(accountId, payload);
            },
            applyEquipmentToRoom: async (accountId, payload) => {
              this.room.applyEquipmentChange?.(accountId, payload);
            },
            applyQuickSlotsToRoom: async (accountId, payload) => {
              this.room.applyQuickSlotsChange?.(accountId, payload);
            },
            applyTalentUpdateToRoom: async (accountId, payload) => {
              this.room.applyTalentUpdate?.(accountId, payload);
            },
            applyAccountSyncToRoom: async (accountId, payload) => {
              this.room.applyAccountSync?.(accountId, payload);
            },
          },
          config: this.config,
          env: this.env,
        });
        return new Response(resSpec.body, {
          status: resSpec.status,
          headers: resSpec.headers,
        });
      } catch (err) {
        console.error("[worker] /api/account error:", err?.stack || err);
        const origin = request.headers.get("origin");
        const corsHeaders =
          origin && isAllowedOrigin(request, this.config, this.env)
            ? {
                "Access-Control-Allow-Origin": origin,
                "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
                "Access-Control-Allow-Headers": "Content-Type, Authorization",
                Vary: "Origin",
              }
            : {};
        return new Response(
          JSON.stringify({
            ok: false,
            error: "INTERNAL_ERROR",
            message: "Máy chủ tạm thời gặp sự cố. Vui lòng thử lại.",
          }),
          {
            status: 500,
            headers: {
              "Content-Type": "application/json; charset=utf-8",
              "Cache-Control": "no-store",
              ...corsHeaders,
            },
          },
        );
      }
    }

    if (pathname === "/health") {
      const corsHeaders = corsHeadersForHealth(request, this.config, this.env);
      if (request.method === "OPTIONS") {
        return new Response(null, {
          status: 204,
          headers: { ...corsHeaders, "Cache-Control": "no-store" },
        });
      }
      try {
        this.room.expire();
      } catch (err) {
        console.error("[worker] health expire error:", err);
      }
      return new Response(JSON.stringify(this.room.summary()), {
        status: 200,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        },
      });
    }

    if (pathname === expectedPath) {
      const upgrade = String(request.headers.get("upgrade") || "").toLowerCase();
      if (upgrade !== "websocket") {
        return new Response("Expected WebSocket upgrade", { status: 426 });
      }
      if (!this.config.enabled || !isAllowedOrigin(request, this.config, this.env)) {
        return new Response("Forbidden", { status: 403 });
      }
      const Pair = this.WebSocketPairImpl;
      if (typeof Pair !== "function") {
        return new Response("WebSocketPair unavailable", { status: 500 });
      }
      const pair = new Pair();
      const client = pair[0];
      const server = pair[1];
      this.attachSocket(server);
      return this.createWebSocketResponse(client);
    }

    return new Response("Not Found", { status: 404 });
  }
}

export async function handleWorkerRequest(
  request,
  env,
  { config = onlineConfig } = {},
) {
  const url = new URL(request.url);
  const pathname = normalizeEndpointPath(url.pathname, "/");
  const expectedPath = normalizeEndpointPath(config.path, "/online");

  if (
    pathname === "/health" ||
    pathname === expectedPath ||
    pathname.startsWith("/api/account/")
  ) {
    if (pathname === expectedPath) {
      const upgrade = String(request.headers.get("upgrade") || "").toLowerCase();
      if (upgrade !== "websocket") {
        return new Response("Expected WebSocket upgrade", { status: 426 });
      }
      if (!config.enabled || !isAllowedOrigin(request, config, env)) {
        return new Response("Forbidden", { status: 403 });
      }
    }
    if (!env?.HUE_ROOM) {
      return new Response(JSON.stringify({ ok: false, error: "NO_ROOM_BINDING" }), {
        status: 503,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      });
    }
    try {
      const id = env.HUE_ROOM.idFromName("global-hue-room");
      const stub = env.HUE_ROOM.get(id);
      return await stub.fetch(request);
    } catch (err) {
      console.error("[worker] HUE_ROOM stub fetch error:", err?.stack || err);
      const origin = request.headers.get("origin");
      const corsHeaders =
        origin && isAllowedOrigin(request, config, env)
          ? {
              "Access-Control-Allow-Origin": origin,
              "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
              "Access-Control-Allow-Headers": "Content-Type, Authorization",
              Vary: "Origin",
            }
          : {};
      return new Response(
        JSON.stringify({
          ok: false,
          error: "ROOM_UNAVAILABLE",
          message: "Máy chủ phòng chơi tạm thời gián đoạn.",
        }),
        {
          status: 500,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store",
            ...corsHeaders,
          },
        },
      );
    }
  }

  if (env?.ASSETS && typeof env.ASSETS.fetch === "function") {
    return env.ASSETS.fetch(request);
  }
  return new Response("Not Found", { status: 404 });
}
