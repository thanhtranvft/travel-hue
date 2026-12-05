export const SAFE_RESTORE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const RESTORE_CODE_LENGTH = 10;

const SAFE_CHAR_SET = new Set(SAFE_RESTORE_ALPHABET.split(""));

function getCrypto() {
  const c = globalThis.crypto;
  if (!c || typeof c.getRandomValues !== "function") {
    throw new Error("Web Crypto getRandomValues unavailable");
  }
  return c;
}

export function generateRestoreCode() {
  const len = SAFE_RESTORE_ALPHABET.length;
  const maxValid = Math.floor(256 / len) * len;
  const buf = new Uint8Array(RESTORE_CODE_LENGTH * 2);
  let out = "";
  while (out.length < RESTORE_CODE_LENGTH) {
    getCrypto().getRandomValues(buf);
    for (let i = 0; i < buf.length && out.length < RESTORE_CODE_LENGTH; i++) {
      if (buf[i] < maxValid) {
        out += SAFE_RESTORE_ALPHABET[buf[i] % len];
      }
    }
  }
  return out;
}

export function normalizeRestoreCode(raw) {
  if (typeof raw !== "string") return "";
  const cleaned = raw.trim().toUpperCase().replace(/[\s-]+/g, "");
  if (cleaned.length !== RESTORE_CODE_LENGTH) return "";
  for (const ch of cleaned) {
    if (!SAFE_CHAR_SET.has(ch)) return "";
  }
  return cleaned;
}

export function formatRestoreCode(code) {
  const norm = normalizeRestoreCode(code);
  if (!norm) return "";
  return `${norm.slice(0, 5)}-${norm.slice(5)}`;
}

export function generateSessionToken() {
  const bytes = new Uint8Array(32);
  getCrypto().getRandomValues(bytes);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function isValidSessionToken(token) {
  return typeof token === "string" && /^[A-Za-z0-9_-]{16,128}$/.test(token);
}

export async function sha256Hex(value) {
  const c = getCrypto();
  if (!c.subtle || typeof c.subtle.digest !== "function") {
    throw new Error("Web Crypto subtle.digest unavailable");
  }
  const encoded = new TextEncoder().encode(String(value ?? ""));
  const digest = await c.subtle.digest("SHA-256", encoded);
  const bytes = new Uint8Array(digest);
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}

export class RestoreRateLimiter {
  constructor({
    maxFailures = 5,
    windowMs = 60_000,
    maxKeys = 1000,
    now = () => Date.now(),
  } = {}) {
    this.maxFailures = maxFailures;
    this.windowMs = windowMs;
    this.maxKeys = maxKeys;
    this.now = now;
    this.buckets = new Map();
  }

  _prune(currentNow) {
    for (const [k, entry] of this.buckets) {
      if (currentNow >= entry.resetAt) {
        this.buckets.delete(k);
      }
    }
    while (this.buckets.size > this.maxKeys) {
      const oldestKey = this.buckets.keys().next().value;
      if (oldestKey === undefined) break;
      this.buckets.delete(oldestKey);
    }
  }

  check(key = "anonymous") {
    const currentNow = this.now();
    this._prune(currentNow);
    const entry = this.buckets.get(key);
    if (!entry || currentNow >= entry.resetAt) {
      return { allowed: true, remaining: this.maxFailures, retryAfterMs: 0 };
    }
    const remaining = Math.max(0, this.maxFailures - entry.failures);
    if (entry.failures >= this.maxFailures) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs: Math.max(0, entry.resetAt - currentNow),
      };
    }
    return { allowed: true, remaining, retryAfterMs: 0 };
  }

  recordFailure(key = "anonymous") {
    const currentNow = this.now();
    this._prune(currentNow);
    const existing = this.buckets.get(key);
    if (!existing || currentNow >= existing.resetAt) {
      this.buckets.set(key, {
        failures: 1,
        resetAt: currentNow + this.windowMs,
      });
      return;
    }
    existing.failures += 1;
  }

  clear(key = "anonymous") {
    this.buckets.delete(key);
  }
}
