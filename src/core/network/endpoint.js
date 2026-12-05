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
