import { PROGRESSION_CONFIG } from "../src/core/progression/progressionCatalog.js";
import { RAGE_CONFIG } from "../src/core/progression/skillsCatalog.js";

const BIA_DECK_CENTER = { x: 480.44, z: -498.06 };

export const RIVER_FISH_REWARDS = {
  "ca-bong": { title: "Cá bống sông Hương", points: 15 },
  "ca-diec": { title: "Cá diếc đồng", points: 25 },
  "ca-ro-phi": { title: "Cá rô phi sông Hương", points: 40 },
  "ca-chep": { title: "Cá chép vàng", points: 65 },
  "ca-koi": { title: "Cá Koi Hoàng Thành", points: 100 },
};

export const BOAT_CRUISE_REWARD = {
  title: "Du ngoạn sông Hương",
  points: 15,
};

export function handleRiverRewardAction(p, message, room, now = Date.now()) {
  if (!p || !message || message.action !== "river_reward") return false;
  if (p.region !== "quoc-hoc") return false;
  const area = room.areas?.get(p.region);
  if (!area || !room.contains(area.region, p.x, p.z)) return false;

  const kind = message.kind === "boat_cruise" ? "boat_cruise" : "fish_catch";
  let points = 0;
  let label = "";
  let speciesId = null;

  if (kind === "fish_catch") {
    if (now - (p.lastFishRewardAt || 0) < 2200) return false;
    const distFromBia = Math.hypot(
      (p.x || 0) - BIA_DECK_CENTER.x,
      (p.z || 0) - BIA_DECK_CENTER.z,
    );
    if (distFromBia > 105) return false;
    const spec = RIVER_FISH_REWARDS[message.speciesId] || RIVER_FISH_REWARDS["ca-bong"];
    speciesId = RIVER_FISH_REWARDS[message.speciesId] ? message.speciesId : "ca-bong";
    points = spec.points;
    label = spec.title;
    p.lastFishRewardAt = now;
    p.fishCount = (p.fishCount || 0) + 1;
  } else {
    if (p.stance !== "boat" && p.stance !== "cruise") return false;
    if (now - (p.lastBoatRewardAt || 0) < 6000) return false;
    points = BOAT_CRUISE_REWARD.points;
    label = BOAT_CRUISE_REWARD.title;
    p.lastBoatRewardAt = now;
  }

  p.riverScore = (p.riverScore || 0) + points;
  if (p.tagStats) {
    p.tagStats.score = (p.tagStats.score || 0) + points;
  }

  room.send(p, {
    type: "mode_event",
    event: "river_reward",
    kind,
    speciesId,
    label,
    points,
    riverScore: p.riverScore,
    fishCount: p.fishCount || 0,
  });

  const bonus = room.getSkillRewardMultipliers?.(p, "river", now) || {
    expMult: 1,
    coinMult: 1,
  };

  if (kind === "fish_catch") {
    const fishCfg = PROGRESSION_CONFIG.rewards?.riverFish || {};
    const expGain = Math.min(
      fishCfg.maxExp || 50,
      Math.round((fishCfg.baseExp || 15) + points * (fishCfg.bonusPerPoints ?? 0.4)),
    );
    const coinsGain = Math.min(
      fishCfg.maxCoins || 15,
      Math.max(fishCfg.baseCoins || 5, Math.round(points * 0.15)),
    );
    room.grantProgression?.(p, {
      exp: Math.round(expGain * bonus.expMult),
      coins: Math.round(coinsGain * bonus.coinMult),
      source: "river_fish",
      label,
    });
  } else {
    const cruiseCfg = PROGRESSION_CONFIG.rewards?.riverCruise || {};
    room.grantProgression?.(p, {
      exp: Math.round((cruiseCfg.exp || 15) * bonus.expMult),
      coins: Math.round((cruiseCfg.coins || 5) * bonus.coinMult),
      source: "river_cruise",
      label,
    });
  }
  room.addRage?.(p, RAGE_CONFIG.interactionGain, "river", { now, forceSync: true });
  return true;
}
