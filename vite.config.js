import { rm } from "node:fs/promises";
import { defineConfig } from "vite";
import { dirname, resolve as resolvePath } from "node:path";
import { fileURLToPath } from "node:url";
import {
  attachOnlineServer,
  corsHeadersForHealth,
  handleNodeAccountRequest,
} from "./server/index.js";
import {
  MemoryAccountStore,
  SqliteAccountStore,
} from "./server/progression/AccountStore.js";

async function createDevAccountStore() {
  try {
    const { DatabaseSync } = await import("node:sqlite");
    const db = new DatabaseSync("/tmp/hue-dev-accounts.sqlite");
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
    const store = new SqliteAccountStore(sql);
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
    return {
      accountStore: new MemoryAccountStore(),
      close: () => {},
    };
  }
}

const areaModelPath = fileURLToPath(
  new URL("./src/modules/areas/AreaModel.js", import.meta.url),
).replaceAll("\\", "/");
const fallbackMapPath = fileURLToPath(
  new URL("./src/core/shared/geography/map.js", import.meta.url),
).replaceAll("\\", "/");

function aliasFallbackMapPlugin() {
  return {
    name: "hue-alias-fallback-map",
    enforce: "pre",
    resolveId(source, importer) {
      const cleanSource = source.split("?")[0].replaceAll("\\", "/");
      if (
        cleanSource === fallbackMapPath ||
        cleanSource.endsWith("/geography/map.js")
      ) {
        return areaModelPath;
      }
      if (importer && cleanSource.startsWith(".")) {
        const cleanImporter = importer.split("?")[0];
        const candidate = resolvePath(
          dirname(cleanImporter),
          cleanSource,
        ).replaceAll("\\", "/");
        if (candidate === fallbackMapPath) {
          return areaModelPath;
        }
      }
      return null;
    },
  };
}

function onlineWebSocketPlugin() {
  const mountHealth = (server, online) => {
    server.middlewares.use("/health", (req, res) => {
      const corsHeaders = corsHeadersForHealth(
        req,
        online.config,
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
      res.end(JSON.stringify(online.room.summary()));
    });
  };
  const mountAccountApi = (server, online) => {
    server.middlewares.use("/api/account", (req, res, next) => {
      const rawPath = new URL(req.url || "/", "http://local").pathname;
      const pathname = `/api/account${rawPath === "/" ? "" : rawPath}`;
      void handleNodeAccountRequest(req, res, online, pathname).catch(next);
    });
  };
  return {
    name: "hue-online-ws",
    async configureServer(server) {
      if (!server.httpServer) return;
      const devStore = await createDevAccountStore();
      const online = await attachOnlineServer(server.httpServer, {
        accountStore: devStore.accountStore,
      });
      mountHealth(server, online);
      mountAccountApi(server, online);
      server.httpServer.once("close", () => {
        void online.close().finally(() => devStore.close());
      });
    },
    async configurePreviewServer(server) {
      if (!server.httpServer) return;
      const devStore = await createDevAccountStore();
      const online = await attachOnlineServer(server.httpServer, {
        accountStore: devStore.accountStore,
      });
      mountHealth(server, online);
      mountAccountApi(server, online);
      server.httpServer.once("close", () => {
        void online.close().finally(() => devStore.close());
      });
    },
  };
}

function pruneAiStudioArtifactsPlugin() {
  return {
    name: "hue-prune-aistudio-dist",
    apply: "build",
    async closeBundle() {
      const target = fileURLToPath(
        new URL("./dist/assets/aistudio", import.meta.url),
      );
      await rm(target, { recursive: true, force: true }).catch(() => {});
    },
  };
}

export default defineConfig({
  plugins: [
    aliasFallbackMapPlugin(),
    onlineWebSocketPlugin(),
    pruneAiStudioArtifactsPlugin(),
  ],
  resolve: {
    alias: [
      {
        find: /^.*\/geography\/map\.js$/,
        replacement: areaModelPath,
      },
    ],
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("/node_modules/three/examples/jsm/")) {
            return "three-addons";
          }
          if (id.includes("/node_modules/three/")) {
            return "three-core";
          }
        },
      },
    },
  },
  server: {
    host: "0.0.0.0",
    port: 3000,
    allowedHosts: true,
    watch: { ignored: ["**/tool/**", "**/dist/**"] },
  },
  preview: {
    host: "0.0.0.0",
    port: 4173,
    allowedHosts: true,
  },
});
