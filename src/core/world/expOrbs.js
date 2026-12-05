import { PROGRESSION_CONFIG } from "../progression/progressionCatalog.js";
import { collectCandidateAnchors } from "./speedCharms.js";

export const ORB_TIER_LIST = Object.freeze(
  (PROGRESSION_CONFIG.orbTiers || []).map((t) => Object.freeze({ ...t })),
);

export const ORB_TIERS = Object.freeze(
  Object.fromEntries(ORB_TIER_LIST.map((t) => [t.id, t])),
);

export const ORB_PICKUP_RADIUS = 2.8;
export const ORB_REFRESH_MIN_MS = 25000;
export const ORB_REFRESH_MAX_MS = 45000;

export function cleanOrbTier(value) {
  const key = String(value ?? "");
  return Object.hasOwn(ORB_TIERS, key) ? key : null;
}

export function randomOrbRefreshMs(rng = Math.random) {
  return Math.round(
    ORB_REFRESH_MIN_MS + rng() * (ORB_REFRESH_MAX_MS - ORB_REFRESH_MIN_MS),
  );
}

export function generateRegionExpOrbs(
  region,
  {
    idPrefix = "orb",
    extraRoads = [],
    canPlace = () => true,
    groundAt = () => 0.25,
    rng = Math.random,
    minSpacing,
    countMultiplier,
  } = {},
) {
  const anchors = collectCandidateAnchors(region, extraRoads);
  if (!anchors.length) return [];

  const multiplier = Number.isFinite(countMultiplier)
    ? Math.max(1, countMultiplier)
    : region?.id === "quoc-hoc"
      ? 2
      : 1;
  const spacingFloor = Number.isFinite(minSpacing)
    ? minSpacing
    : multiplier > 1
      ? 9
      : 13;

  const spawned = [];
  let seq = 0;

  // Spawn rarest orbs first so Ấn Vàng Di Sản & Đèn Lồng get clean spread across landmarks & roads
  const tiers = [...ORB_TIER_LIST].reverse();
  for (const tier of tiers) {
    let placed = 0;
    let attempts = 0;
    const targetCount = Math.max(1, Math.round((tier.count || 1) * multiplier));
    const maxAttempts = targetCount * 120;
    while (placed < targetCount && attempts < maxAttempts) {
      attempts++;
      const anchor = anchors[Math.floor(rng() * anchors.length)];
      const spread = attempts > maxAttempts * 0.45 ? 0.38 : 0.78;
      const lateral = (rng() * 2 - 1) * anchor.halfWidth * spread;
      const jitterAlong = (rng() * 2 - 1) * 5;
      const tx = -anchor.nz;
      const tz = anchor.nx;
      const x = Number((anchor.x + anchor.nx * lateral + tx * jitterAlong).toFixed(2));
      const z = Number((anchor.z + anchor.nz * lateral + tz * jitterAlong).toFixed(2));
      if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
      if (!canPlace(x, z)) continue;
      const spacing = attempts > maxAttempts * 0.65 ? spacingFloor * 0.45 : spacingFloor;
      if (spawned.some((other) => Math.hypot(other.x - x, other.z - z) < spacing)) {
        continue;
      }
      const y = Number(groundAt(x, z)) || 0.25;
      spawned.push({
        id: `${idPrefix}-${tier.id}-${++seq}`,
        tier: tier.id,
        exp: tier.exp,
        coins: tier.coins,
        x,
        y,
        z,
      });
      placed++;
    }
  }

  return spawned;
}
