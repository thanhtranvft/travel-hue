export function getRuntimeConfiguredOnlineUrl(
  globalScope = globalThis,
  doc = globalThis.document,
) {
  const fromGlobal =
    typeof globalScope?.__HUE_ONLINE_URL__ === "string"
      ? globalScope.__HUE_ONLINE_URL__.trim()
      : "";
  if (fromGlobal) return fromGlobal;

  if (doc && typeof doc.querySelector === "function") {
    const meta = doc.querySelector('meta[name="hue-online-url"]');
    const fromMeta =
      typeof meta?.getAttribute === "function"
        ? String(meta.getAttribute("content") || "").trim()
        : String(meta?.content || "").trim();
    if (fromMeta) return fromMeta;
  }
  return "";
}

export function normalizeEndpointPath(pathValue, fallback = "/online") {
  const raw = String(pathValue || fallback).trim();
  if (!raw) return fallback;
  const withLeadingSlash = raw.startsWith("/") ? raw : `/${raw}`;
  const trimmed = withLeadingSlash.replace(/\/+$/, "");
  return trimmed || "/";
}

function toWebSocketProtocol(protocol) {
  if (protocol === "https:" || protocol === "wss:") return "wss:";
  if (protocol === "http:" || protocol === "ws:") return "ws:";
  return null;
}

function toHttpProtocol(protocol) {
  if (protocol === "https:" || protocol === "wss:") return "https:";
  if (protocol === "http:" || protocol === "ws:") return "http:";
  return null;
}

export function resolveOnlineEndpoints({
  runtimeUrl,
  envUrl,
  configEndpoint = "",
  configPath = "/online",
  locationLike = globalThis.location,
} = {}) {
  const normalizedPath = normalizeEndpointPath(configPath, "/online");
  const candidate = [
    runtimeUrl ?? getRuntimeConfiguredOnlineUrl(),
    envUrl,
    configEndpoint,
  ]
    .map((v) => (typeof v === "string" ? v.trim() : ""))
    .find(Boolean);

  const hasLocationHost = Boolean(locationLike?.host);
  const baseHttpProtocol =
    locationLike?.protocol === "https:" ? "https:" : "http:";
  const baseOrigin = hasLocationHost
    ? `${baseHttpProtocol}//${locationLike.host}`
    : "";

  if (!candidate) {
    if (!hasLocationHost) {
      return { wsUrl: "", healthUrl: "/health" };
    }
    const wsProto = baseHttpProtocol === "https:" ? "wss:" : "ws:";
    return {
      wsUrl: `${wsProto}//${locationLike.host}${normalizedPath}`,
      healthUrl: `${baseOrigin}/health`,
    };
  }

  try {
    const parsed = candidate.startsWith("/")
      ? baseOrigin
        ? new URL(candidate, baseOrigin)
        : null
      : new URL(candidate);

    if (!parsed) {
      return {
        wsUrl: "",
        healthUrl: "/health",
      };
    }

    const wsProtocol = toWebSocketProtocol(parsed.protocol);
    const httpProtocol = toHttpProtocol(parsed.protocol);
    if (!wsProtocol || !httpProtocol || !parsed.host) {
      return { wsUrl: "", healthUrl: "/health" };
    }

    const wsUrlObj = new URL(parsed.href);
    wsUrlObj.protocol = wsProtocol;
    if (!wsUrlObj.pathname || wsUrlObj.pathname === "/") {
      wsUrlObj.pathname = normalizedPath;
    }

    const healthUrlObj = new URL(`${httpProtocol}//${parsed.host}/health`);

    return {
      wsUrl: wsUrlObj.href,
      healthUrl: healthUrlObj.href,
    };
  } catch {
    return { wsUrl: "", healthUrl: "/health" };
  }
}

export function resolveAccountApiBaseUrl(options = {}) {
  const { healthUrl } = resolveOnlineEndpoints(options);
  if (!healthUrl || healthUrl === "/health") return "";
  try {
    return new URL(healthUrl).origin;
  } catch {
    return "";
  }
}

const probeCache = new Map();
const PROBE_CACHE_TTL_MS = 5000;
const WARMUP_HTML_RE =
  /warmup|warming|starting|initializing|please wait|khởi động|đang bật/i;

export function resetOnlineProbeCache() {
  probeCache.clear();
}

export async function probeOnlineAvailability(
  healthUrl,
  {
    fetchImpl = globalThis.fetch,
    timeoutMs = 2200,
    useCache = true,
  } = {},
) {
  if (typeof fetchImpl !== "function" || !healthUrl) {
    return { available: true, summary: null };
  }
  if (globalThis.navigator?.onLine === false) {
    return {
      available: false,
      reason: "offline",
      transient: false,
      summary: null,
    };
  }
  if (useCache && probeCache.has(healthUrl)) {
    const cached = probeCache.get(healthUrl);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.promise;
    }
    probeCache.delete(healthUrl);
  }

  const run = (async () => {
    const controller =
      typeof AbortController === "function" ? new AbortController() : null;
    const timer = controller
      ? setTimeout(() => controller.abort(), timeoutMs)
      : null;
    try {
      const res = await fetchImpl(healthUrl, {
        cache: "no-store",
        signal: controller?.signal,
      });
      const contentType = String(
        res.headers?.get?.("content-type") || "",
      ).toLowerCase();

      if (res.ok && contentType.includes("application/json")) {
        const data = await res.json();
        return {
          available: true,
          summary: data && typeof data === "object" ? data : null,
        };
      }
      if (res.status >= 500 || res.status === 429) {
        return {
          available: false,
          reason: "server-starting",
          transient: true,
          summary: null,
        };
      }
      if (res.ok && contentType.includes("text/html")) {
        const bodyText =
          typeof res.text === "function"
            ? await res.text().catch(() => "")
            : "";
        const isWarmup = WARMUP_HTML_RE.test(bodyText);
        return {
          available: false,
          reason: "static-host",
          ...(isWarmup ? { transient: true } : {}),
          summary: null,
        };
      }
      if (res.status === 404 || res.status === 405) {
        return { available: false, reason: "static-host", summary: null };
      }
      if (res.ok && !contentType) {
        const data = await res.json();
        return {
          available: true,
          summary: data && typeof data === "object" ? data : null,
        };
      }
      return { available: true, summary: null };
    } catch (err) {
      return {
        available: false,
        reason: err?.name === "AbortError" ? "timeout" : "unreachable",
        transient: true,
        summary: null,
      };
    } finally {
      if (timer) clearTimeout(timer);
    }
  })();

  if (useCache) {
    const entry = {
      promise: run,
      expiresAt: Date.now() + PROBE_CACHE_TTL_MS,
    };
    probeCache.set(healthUrl, entry);
    void run.then((result) => {
      const current = probeCache.get(healthUrl);
      if (current !== entry) return;
      if (!result?.available || !result?.summary) {
        probeCache.delete(healthUrl);
      }
    });
  }
  return run;
}

