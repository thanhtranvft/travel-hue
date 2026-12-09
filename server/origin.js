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
  const getHeader = (name) =>
    typeof headers.get === "function" ? headers.get(name) : headers[name];

  pushHost(getHeader("host"));
  for (const headerName of ["x-forwarded-host", "x-original-host"]) {
    const raw = getHeader(headerName);
    if (typeof raw === "string" && raw) {
      for (const part of raw.split(",")) pushHost(part);
    }
  }
  const forwarded = getHeader("forwarded");
  if (typeof forwarded === "string" && forwarded) {
    for (const item of forwarded.split(",")) {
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

function expandAiStudioSiblingOrigins(origins) {
  const expanded = [];
  for (const raw of origins) {
    expanded.push(raw);
    try {
      const parsed = new URL(String(raw).trim());
      const match = /^ais-(dev|pre)-([a-z0-9-]+)\.([a-z0-9.-]+\.run\.app)$/i.exec(
        parsed.hostname,
      );
      if (match) {
        const siblingPrefix = match[1].toLowerCase() === "dev" ? "pre" : "dev";
        const siblingHost = `ais-${siblingPrefix}-${match[2]}.${match[3]}`;
        const portSuffix = parsed.port ? `:${parsed.port}` : "";
        expanded.push(`${parsed.protocol}//${siblingHost}${portSuffix}`);
      }
    } catch {}
  }
  return expanded;
}

export function isAllowedOrigin(req, config = {}, env = {}) {
  const headers = req?.headers || {};
  const origin =
    typeof headers.get === "function" ? headers.get("origin") : headers.origin;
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
      (candidate) =>
        normalizeHostPort(candidate, originUrl.protocol) === originHost,
    )
  ) {
    return true;
  }

  const envRules = String(env?.ALLOWED_ORIGINS || "")
    .split(/[,\s]+/)
    .filter(Boolean);
  const extraEnvOrigins = expandAiStudioSiblingOrigins(
    [env?.PUBLIC_ORIGIN, env?.APP_URL, env?.FRONTEND_URL].filter(Boolean),
  );
  const configRules = Array.isArray(config?.allowedOrigins)
    ? config.allowedOrigins
    : [];

  return [...configRules, ...envRules, ...extraEnvOrigins].some((rule) =>
    matchesOriginRule(originUrl, rule),
  );
}

export function corsHeadersForHealth(req, config = {}, env = {}) {
  const headers = req?.headers || {};
  const origin =
    typeof headers.get === "function" ? headers.get("origin") : headers.origin;
  if (!origin || !isAllowedOrigin(req, config, env)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
    Vary: "Origin",
  };
}
