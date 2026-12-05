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
import { joinLines, project } from "../src/core/shared/geography/geometry.js";
import { normalizeEndpointPath } from "../src/core/network/endpoint.js";
import { Room } from "./Room.js";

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
function normalizeHostPort(rawHost, protocol = "") {
  const cleaned = String(rawHost || "").trim().toLowerCase();
  if (!cleaned) return "";
  if (protocol === "https:" && cleaned.endsWith(":443")) {
    return cleaned.slice(0, -4);
  }
  if (protocol === "http:" && cleaned.endsWith(":80")) {
    return cleaned.slice(0, -3);
  }
  return cleaned;
}

export function extractRequestHosts(req) {
  const hosts = [];
  const pushHost = (value) => {
    const trimmed = String(value || "").trim().toLowerCase();
    if (trimmed) hosts.push(trimmed);
  };
  const headers = req?.headers || {};
  pushHost(headers.host);
  for (const headerName of ["x-forwarded-host", "x-original-host"]) {
    const raw = headers[headerName];
    if (typeof raw === "string" && raw) {
      for (const part of raw.split(",")) pushHost(part);
    }
  }
  if (typeof headers.forwarded === "string" && headers.forwarded) {
    for (const item of headers.forwarded.split(",")) {
      for (const param of item.split(";")) {
        const match = /^\s*host\s*=\s*(?:"([^"]+)"|([^;\s]+))\s*$/i.exec(param);
        if (match) pushHost(match[1] || match[2]);
      }
    }
  }
  return hosts;
}

function matchesOriginRule(originUrl, rule) {
  const raw = String(rule || "").trim();
  if (!raw) return false;
  if (raw === "*") return true;

  let expectedProtocol = null;
  let hostPattern = raw;
  const schemeIdx = raw.indexOf("://");
  if (schemeIdx !== -1) {
    expectedProtocol = `${raw.slice(0, schemeIdx).toLowerCase()}:`;
    if (expectedProtocol !== originUrl.protocol) return false;
    hostPattern = raw.slice(schemeIdx + 3).split("/")[0];
  }
  hostPattern = normalizeHostPort(hostPattern, originUrl.protocol);
  if (!hostPattern) return false;

  if (hostPattern.startsWith("*.")) {
    const suffix = hostPattern.slice(2);
    if (!suffix || suffix.includes("*") || !suffix.includes(".")) return false;
    const hostname = originUrl.hostname.toLowerCase();
    return hostname === suffix || hostname.endsWith(`.${suffix}`);
  }

  return normalizeHostPort(originUrl.host, originUrl.protocol) === hostPattern;
}

export function isAllowedOrigin(req, config = {}, env = process.env) {
  const origin = req?.headers?.origin;
  if (!origin) return true;
  let originUrl;
  try {
    originUrl = new URL(origin);
  } catch {
    return false;
  }
  if (originUrl.protocol !== "http:" && originUrl.protocol !== "https:") {
    return false;
  }

  const originHost = normalizeHostPort(originUrl.host, originUrl.protocol);
  const requestHosts = extractRequestHosts(req);
  if (
    requestHosts.some(
      (candidate) => normalizeHostPort(candidate, originUrl.protocol) === originHost,
    )
  ) {
    return true;
  }

  const envRules = String(env?.ALLOWED_ORIGINS || "")
    .split(/[,\s]+/)
    .filter(Boolean);
  const extraEnvOrigins = [
    env?.PUBLIC_ORIGIN,
    env?.APP_URL,
    env?.FRONTEND_URL,
  ].filter(Boolean);
  const configRules = Array.isArray(config?.allowedOrigins)
    ? config.allowedOrigins
    : [];

  return [...configRules, ...envRules, ...extraEnvOrigins].some((rule) =>
    matchesOriginRule(originUrl, rule),
  );
}

export function corsHeadersForHealth(req, config = {}, env = process.env) {
  const origin = req?.headers?.origin;
  if (!origin || !isAllowedOrigin(req, config, env)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
    Vary: "Origin",
  };
}

export async function attachOnlineServer(
  server,
  { now, reconnectMs, rejectUnknownUpgrade = false } = {},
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
    const pointsOf = (feature) =>
      (feature?.geometry || [])
        .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon))
        .map(project);
    const elements = data.elements || [];
    const roads = elements
      .filter(
        (f) =>
          f.type === "way" &&
          f.tags?.highway &&
          f.geometry?.length > 1 &&
          !["steps", "construction", "proposed"].includes(f.tags.highway),
      )
      .map((f) => ({ ...f, points: pointsOf(f) }));
    const riverFeature = elements.find((f) => f.id === 2393612);
    const riverRings = riverFeature
      ? riverFeature.type === "way"
        ? [pointsOf(riverFeature)]
        : joinLines(
            (riverFeature.members || [])
              .filter((m) => m.role === "outer" && m.geometry)
              .map(pointsOf),
          )
      : [];
    areas.set(area.id, { ...area, region: data.region, roads, riverRings });
  }
  const room = new Room(areas, {
    now,
    reconnectMs: reconnectMs ?? config.reconnectSeconds * 1000,
    maxPlayersPerRegion: config.maxPlayersPerRegion,
    maxTotalPlayers: config.maxTotalPlayers,
  });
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
      windowAt = Date.now(),
      messages = 0;
    ws.alive = true;
    ws.on("pong", () => {
      ws.alive = true;
    });
    ws.on("error", () => {});
    const send = (message) => {
      if (ws.readyState === WebSocket.OPEN) {
        if (ws.bufferedAmount > 128 * 1024) return ws.terminate();
        ws.send(JSON.stringify(message));
      }
    };
    const deadline = setTimeout(() => {
      if (!player) ws.close(4001, "Join timeout");
    }, 8000);
    ws.on("message", (data) => {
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
        if (m.type !== "join") return;
        const result = room.join(m, send);
        if (result.error) {
          send({ type: "error", code: result.error, message: result.message });
          ws.close(4003, result.error);
          return;
        }
        player = result.player;
        clearTimeout(deadline);
      } else if (m.type === "state") room.state(player, m);
      else if (m.type === "pickup") room.pickup(player, m.charmId);
      else if (m.type === "use_charm") room.useCharm(player, m.tier);
      else if (m.type === "mode_action") room.modeAction(player, m);
      else if (m.type === "region") room.region(player, m.region);
      else if (m.type === "pause") {
        room.pause(player, m.reason);
      } else if (m.type === "leave") ws.close(1000, "Leaving");
    });
    ws.on("close", (code) => {
      clearTimeout(deadline);
      if (player) room.disconnect(player, code === 1000);
    });
  });
  const tick = setInterval(() => room.snapshot(), 50);
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) {
        ws.terminate();
        continue;
      }
      ws.alive = false;
      ws.ping();
    }
  }, 5000);
  return {
    room,
    wss,
    config,
    async close() {
      clearInterval(tick);
      clearInterval(heartbeat);
      for (const ws of wss.clients) ws.terminate();
      await new Promise((r) => wss.close(r));
    },
  };
}

export async function createGameServer({
  dist = resolve(root, "dist"),
  now,
  reconnectMs,
} = {}) {
  let online;
  const server = createServer(async (req, res) => {
    try {
      const path = decodeURIComponent(
        new URL(req.url, "http://local").pathname,
      );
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
  });
  return {
    server,
    room: online.room,
    async close() {
      await online.close();
      await new Promise((r) => server.close(r));
    },
  };
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const app = await createGameServer();
  app.server.listen(Number(process.env.PORT) || 3000, "0.0.0.0", () =>
    console.log(
      `Hue game + online: http://localhost:${app.server.address().port}`,
    ),
  );
  for (const signal of ["SIGINT", "SIGTERM"])
    process.on(signal, () => app.close().then(() => process.exit(0)));
}
