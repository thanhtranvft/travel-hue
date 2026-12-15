import { handleRiverRewardAction } from "../../../server/riverActivity.js";
import { createTagChaseRoomState } from "./tag-chase/serverRoomState.js";

export const DEFAULT_GAME_MODE_ID = "free-roam";
export const SPECIAL_MODE_REGIONS = ["quoc-hoc", "quang-trung"];

function createRiverOnlyRoomState() {
  return {
    tick() {},
    onJoin() {},
    onLeave() {},
    onCollision() {},
    onAction(p, message, room, now) {
      if (handleRiverRewardAction(p, message, room, now)) {
        room.snapshot();
      }
    },
    publicSummary() {
      return null;
    },
  };
}

const SERVER_GAME_MODES = [
  {
    id: "free-roam",
    kind: "default",
    regions: "*",
    enabled: true,
    createServerRoomState: createRiverOnlyRoomState,
  },
  {
    id: "tag-chase",
    kind: "special",
    regions: ["quoc-hoc", "quang-trung"],
    enabled: true,
    createServerRoomState(room, roomKey) {
      return createTagChaseRoomState(room, roomKey);
    },
  },
  {
    id: "checkpoint-race",
    kind: "special",
    regions: ["quoc-hoc", "quang-trung"],
    enabled: false,
    createServerRoomState: createRiverOnlyRoomState,
  },
];

const SERVER_MODE_BY_ID = new Map(SERVER_GAME_MODES.map((m) => [m.id, m]));

export function regionSupportsSpecialModes(regionId) {
  return SPECIAL_MODE_REGIONS.includes(regionId);
}

export function modeSupportsRegion(mode, regionId) {
  if (!mode) return false;
  if (mode.regions === "*") return true;
  return Array.isArray(mode.regions) && mode.regions.includes(regionId);
}

export function getGameMode(modeId) {
  return SERVER_MODE_BY_ID.get(modeId) || SERVER_GAME_MODES[0];
}

export function cleanGameModeId(modeId, regionId = null) {
  const mode = typeof modeId === "string" ? SERVER_MODE_BY_ID.get(modeId) : null;
  if (!mode || mode.enabled !== true) return DEFAULT_GAME_MODE_ID;
  if (regionId && !modeSupportsRegion(mode, regionId)) {
    return DEFAULT_GAME_MODE_ID;
  }
  if (mode.kind === "special" && regionId && !regionSupportsSpecialModes(regionId)) {
    return DEFAULT_GAME_MODE_ID;
  }
  return mode.id;
}

export function roomKeyFor(regionId, gameModeId = DEFAULT_GAME_MODE_ID) {
  const cleanMode = cleanGameModeId(gameModeId, regionId);
  return cleanMode === DEFAULT_GAME_MODE_ID
    ? regionId
    : `${regionId}::${cleanMode}`;
}
