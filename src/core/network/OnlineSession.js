import { OnlineClient } from "./OnlineClient.js";
import { RemotePlayers } from "./RemotePlayers.js";
import { setRiderIdentity } from "../vehicle/RiderIdentity.js";
import { proximityGain, sourcePan } from "../audio/spatial.js";
import {
  cleanGameModeId,
  DEFAULT_GAME_MODE_ID,
} from "../../modules/game-modes/registry.js";

export class OnlineSession {
  constructor(
    game,
    name,
    panel,
    areas,
    {
      token = null,
      sessionToken = null,
      onToken = null,
      onProfile = null,
      onMissingProfile = null,
      onSessionReplaced = null,
      gameMode = DEFAULT_GAME_MODE_ID,
      freshSpawn = false,
    } = {},
  ) {
    this.game = game;
    this.panel = panel;
    this.areas = areas;
    this.onToken = onToken;
    this.onProfile = onProfile;
    this.onMissingProfile = onMissingProfile;
    this.onSessionReplaced = onSessionReplaced;
    this.hasServerProfile = false;
    this.avatars = new RemotePlayers({ mobile: !!game.quality?.mobile });
    this.attachScene(game.scene);
    game.monsters?.onRegionChanged?.();
    this.client = new OnlineClient(
      name,
      game.world.region.id,
      game.bike.avatarId,
      token,
      gameMode,
      { sessionToken, freshSpawn },
    );
    this.seq = 0;
    this.nextSend = 0;
    this.client.addEventListener("status", ({ detail }) => {
      if (this.disposed) return;
      panel.status(
        {
          connecting: "Đang vào phòng…",
          connected: "Đã kết nối",
          reconnecting: "Mất kết nối · Đang nối lại…",
          error: "Chưa vào được phòng",
          closed: "",
        }[detail],
      );
      if (detail !== "connected") {
        this.combatReady = false;
        game.combat?.reset();
        game.input.reset();
        game.bike.motion.speed = 0;
        this.avatars.root.visible = false;
      } else this.avatars.root.visible = true;
    });
    this.client.addEventListener("welcome", ({ detail }) => {
      this.awaitingRegion = false;
      this.awaitingRegionSince = 0;
      game.onlineResetRequested = false;
      this.onToken?.(detail.token, detail.player, Boolean(detail.reconnected));
      if (detail?.profile) {
        this.hasServerProfile = true;
        this.onProfile?.(detail.profile);
        const effectiveProfile = game.session?.account || detail.profile;
        this.game.combatStats?.syncProfile?.(effectiveProfile);
        this.game.charms?.applyInventorySync?.({
          ...effectiveProfile,
          avatarId: effectiveProfile.selectedAvatar || game.bike?.avatarId,
        });
        this.game.skills?.syncAccountSkills?.(effectiveProfile.skills);
        this.game.skills?.syncAccountLoadouts?.(
          effectiveProfile.loadouts,
          effectiveProfile.characters,
        );
      } else {
        this.hasServerProfile = false;
        this.onMissingProfile?.(detail);
      }
      setRiderIdentity(game.bike, name, detail.player.color, false);
      game.combatStats?._syncOverhead?.();
      if (detail.reconnected && detail.player.stance === "bike") {
        game.riverActivities?.reset?.();
        game.cafeLounge?.reset?.();
        game.snackStalls?.reset?.();
        game.bike.setTransportMode("bike");
        game.syncMode?.();
      } else if (detail.reconnected && detail.player.stance === "boat") {
        game.riverActivities?.restoreOnlineBoat?.(detail.player);
      } else if (detail.reconnected && detail.player.stance === "cruise") {
        game.riverActivities?.restoreOnlineCruise?.(detail.player);
      } else {
        game.riverActivities?.reset?.();
        game.cafeLounge?.reset?.();
        game.snackStalls?.reset?.();
      }
      const nextRegion = detail.player?.region || game.world.region.id;
      const nextMode = cleanGameModeId(
        detail.player?.gameMode || gameMode,
        nextRegion,
      );
      if (
        game.gameMode &&
        (game.gameMode.modeId !== nextMode || !game.gameMode.runtime)
      ) {
        game.gameMode.activate?.(nextMode, nextRegion);
      }
      this.applyPose(detail.player, true);
      this.client.region = detail.player.region;
    });
    this.client.addEventListener("relocate", ({ detail }) => {
      this.awaitingRegion = false;
      this.awaitingRegionSince = 0;
      this.applyPose(detail.player, true);
      if (detail?.reason === "pve_respawn") {
        game.combatStats?.onServerRespawn?.();
        game.bike?.motion?.resetJump?.();
        this.nextSend = 0;
      }
    });
    this.client.addEventListener("correct", ({ detail }) =>
      this.applyPose(detail.player, false),
    );
    this.client.addEventListener("snapshot", ({ detail }) => {
      this.combatReady = Boolean(detail.players?.find(p=>p.id===this.client.id)?.ready);
      this.avatars.sync(detail.players, this.client.id);
      if (Array.isArray(detail.monsters)) {
        game.monsters?.applyServerMonsters?.(detail.monsters, {
          partial: Boolean(detail.monstersPartial),
        });
      }
      panel.snapshot(detail, this.client.id, areas);
      game.gameMode?.onSnapshot?.(detail, this.client.id);
      game.riverActivities?.onServerSnapshot?.(detail, this.client.id);
    });
    this.client.addEventListener("monsters_sync", ({ detail }) => {
      game.monsters?.applyServerMonsters?.(detail?.monsters || [], {
        partial: false,
      });
    });
    this.client.addEventListener("monster_hit", ({ detail }) => {
      game.monsters?.onServerMonsterHit?.(detail);
    });
    this.client.addEventListener("monster_defeated", ({ detail }) => {
      game.monsters?.onServerMonsterDefeated?.(detail);
    });
    this.client.addEventListener("charms", ({ detail }) => {
      game.charms?.applyServerCharms?.(detail);
    });
    this.client.addEventListener("exp_orbs", ({ detail }) => {
      game.expOrbs?.applyServerOrbs?.(detail);
    });
    this.client.addEventListener("orb_pickup_ack", ({ detail }) => {
      game.expOrbs?.applyServerOrbAck?.(detail);
    });
    this.client.addEventListener("progression", ({ detail }) => {
      if (detail?.profile) {
        this.game.skills?.syncAccountSkills?.(detail.profile.skills);
        this.game.skills?.syncAccountLoadouts?.(
          detail.profile.loadouts,
          detail.profile.characters,
        );
        if (detail.levelUp || detail.source === "talent_update" || detail.talentMilestone?.gainedBossPoints > 0 || Number.isFinite(detail.profile.bossKills)) {
          this.game.combatStats?.syncProfile?.({
            ...detail.profile,
            ...(detail.levelUp ? { levelUp: true } : {}),
          });
        }
        this.onProfile?.(detail.profile);
      }
      game.handleProgressionEvent?.(detail);
    });
    this.client.addEventListener("inventory", ({ detail }) => {
      game.charms?.applyServerInventory?.(detail);
    });
    this.client.addEventListener("inventory_sync", ({ detail }) => {
      if (!detail) return;
      game.charms?.applyInventorySync?.({
        ...detail,
        avatarId: game.bike?.avatarId || game.session?.account?.selectedAvatar,
      });
      if (
        detail.equippedGearByAvatar ||
        detail.equippedGear ||
        detail.gearEnhancementsByAvatar
      ) {
        game.combatStats?.syncGear?.(
          detail.equippedGearByAvatar || detail.equippedGear || null,
          detail.gearEnhancementsByAvatar,
        );
      }
      if (game.session?.account) {
        const activeAv = game.bike?.avatarId || game.session.account.selectedAvatar || "boy";
        const nextCoins = Number.isFinite(detail.coins)
          ? Math.max(0, Math.floor(detail.coins))
          : null;
        const nextChars =
          nextCoins !== null && Array.isArray(game.session.account.characters)
            ? game.session.account.characters.map((c) =>
                c.avatarId === activeAv ? { ...c, coins: nextCoins } : c,
              )
            : game.session.account.characters;
        game.session.account = {
          ...game.session.account,
          ...(nextCoins !== null ? { coins: nextCoins } : {}),
          ...(nextChars ? { characters: nextChars } : {}),
          ...(Array.isArray(detail.inventory) ? { inventory: detail.inventory } : {}),
          ...(detail.inventoryByAvatar && typeof detail.inventoryByAvatar === "object"
            ? { inventoryByAvatar: detail.inventoryByAvatar }
            : {}),
          ...(detail.equippedGearByAvatar
            ? { equippedGearByAvatar: detail.equippedGearByAvatar }
            : {}),
          ...(detail.gearEnhancementsByAvatar &&
          typeof detail.gearEnhancementsByAvatar === "object"
            ? { gearEnhancementsByAvatar: detail.gearEnhancementsByAvatar }
            : {}),
          ...(detail.quickSlotsByAvatar
            ? { quickSlotsByAvatar: detail.quickSlotsByAvatar }
            : {}),
        };
      }
      this.onProfile?.(game.session?.account || null, {
        inventoryOnly: true,
        inventoryDetail: detail,
      });
      game.pvp?.onCoinsUpdated?.(game.session?.account?.coins);
      game.updateHud?.();
    });
    this.client.addEventListener("pvp_invite", ({ detail }) => {
      game.pvp?.onServerInvite?.(detail);
    });
    this.client.addEventListener("pvp_state", ({ detail }) => {
      game.pvp?.onServerState?.(detail);
    });
    this.client.addEventListener("pvp_result", ({ detail }) => {
      game.pvp?.onServerResult?.(detail);
    });
    this.client.addEventListener("binoculars_rent_ack", ({ detail }) => {
      if (!detail || detail.ok) return;
      game.binoculars?.handleServerRentRejected?.(detail);
    });
    this.client.addEventListener("quick_item_ack", ({ detail }) => {
      if (!detail) return;
      game.charms?.applyQuickItemAck?.(detail);
      if (game.session?.account) {
        const activeAv = game.bike?.avatarId || game.session.account.selectedAvatar || "boy";
        const nextInvByAvatar =
          detail.inventoryByAvatar && typeof detail.inventoryByAvatar === "object"
            ? detail.inventoryByAvatar
            : Array.isArray(detail.inventory)
              ? {
                  ...(game.session.account.inventoryByAvatar || {}),
                  [activeAv]: detail.inventory,
                }
              : game.session.account.inventoryByAvatar;
        game.session.account = {
          ...game.session.account,
          ...(Array.isArray(detail.inventory) ? { inventory: detail.inventory } : {}),
          ...(nextInvByAvatar ? { inventoryByAvatar: nextInvByAvatar } : {}),
          ...(Number.isFinite(detail.hp) ? { hp: detail.hp } : {}),
          ...(Number.isFinite(detail.maxHp) ? { maxHp: detail.maxHp } : {}),
        };
      }
      this.onProfile?.(game.session?.account || null, {
        statsOnly: true,
        statsDetail: detail,
      });
      game.updateHud?.();
    });
    this.client.addEventListener("loot_drop", ({ detail }) => {
      game.monsters?.onServerLootDrop?.(detail);
    });
    this.client.addEventListener("boost_ack", ({ detail }) => {
      game.charms?.applyServerBoostAck?.(detail);
    });
    this.client.addEventListener("skill_ack", ({ detail }) => {
      if (detail?.relocate) {
        this.applyPose(
          {
            region: game.world.region.id,
            y: game.bike.position.y,
            heading: game.bike.motion.heading,
            ...detail.relocate,
          },
          false,
        );
      }
      game.skills?.applyServerSkillAck?.(detail);
    });
    this.client.addEventListener("rage_sync", ({ detail }) => {
      game.skills?.applyServerRageSync?.(detail);
    });
    this.client.addEventListener("stats_sync", ({ detail }) => {
      game.combatStats?.applyServerStatsSync?.(detail);
      if (game.session?.account && detail?.stats) {
        game.session.account = {
          ...game.session.account,
          hp: detail.hp,
          maxHp: detail.maxHp,
          koUntil: detail.koUntil || 0,
          stats: detail.stats,
        };
      }
      this.onProfile?.(game.session?.account || null, { statsOnly: true, statsDetail: detail });
    });
    this.client.addEventListener("combat_hit", ({ detail }) => {
      game.combatStats?.applyCombatHit?.(detail);
      game.combat?.receive({type:'combat_hit',...detail});
    });
    for(const type of ['combat_action','combat_training','combat_evade','combat_contact'])this.client.addEventListener(type,({detail})=>game.combat?.receive({type,...detail}));
    this.client.addEventListener("skill_fx", ({ detail }) => {
      if (detail?.casterId && detail.casterId !== this.client.id) {
        if (
          detail.rangedCast &&
          !detail.selfAura &&
          Number.isFinite(detail.destX) &&
          Number.isFinite(detail.destZ)
        ) {
          game.skillFx?.spawnSkillProjectile?.(detail);
        } else {
          game.skillFx?.spawnSkillBurst?.(detail);
        }
        const p = game.bike?.position;
        if (p && Number.isFinite(detail.x) && Number.isFinite(detail.z)) {
          const dist = Math.hypot(detail.x - p.x, detail.z - p.z);
          if (dist <= 45) {
            const heading = game.cameraYaw ?? game.bike.motion?.heading ?? 0;
            const gainScale = proximityGain(dist, 45) * 0.8;
            const pan = sourcePan(detail.x - p.x, detail.z - p.z, heading);
            if (gainScale > 0.03) {
              game.audio?.playSkillCast?.(
                detail.slot || "active1",
                detail.fxType || "",
                detail.avatarId || "boy",
                { pan, gainScale },
              );
            }
          }
        }
      }
    });
    this.client.addEventListener("mode_event", ({ detail }) => {
      if (detail?.relocate) {
        this.applyPose(
          {
            region: game.world.region.id,
            y: game.bike.position.y,
            heading: game.bike.motion.heading,
            ...detail.relocate,
          },
          false,
        );
      }
      game.gameMode?.onServerEvent?.(detail);
      game.riverActivities?.onServerEvent?.(detail);
    });
    this.client.addEventListener("error", ({ detail }) => {
      this.awaitingRegion = false;
      this.awaitingRegionSince = 0;
      if (detail?.code === "SESSION_REPLACED") {
        if (!this.disposed) {
          this.dispose({ keepPanel: false });
        }
        this.onSessionReplaced?.(detail);
        return;
      }
      if (detail?.code === "UNAVAILABLE") {
        this.fallbackToSolo(
          "Máy chủ Online chưa sẵn sàng · Đang chơi chế độ Một mình.",
        );
        return;
      }
      if (
        !this.client.hasJoined ||
        this.client.stopped ||
        this.client.status === "error" ||
        detail?.code === "FULL" ||
        detail?.code === "AREA"
      ) {
        this.fallbackToSolo(
          `${detail?.message || "Không thể kết nối phòng Online"} · Đang chơi chế độ Một mình.`,
        );
        return;
      }
      panel.status(
        (detail?.message || "Lỗi kết nối phòng Online.") +
          " Chọn Về Trang chủ / Đổi chế độ để thử lại hoặc đổi khu vực.",
      );
    });
    this.client.addEventListener("collision", ({ detail }) => {
      if (!detail?.players || game.isLoadingRegion) return;
      for (const p of detail.players)
        if (p.id === this.client.id) {
          const other = detail.players.find((o) => o.id !== p.id) || {};
          this.applyPose(p);
          game.crash(
            {
              type: "player",
              name: other.name || "người chơi khác",
              heading: Number.isFinite(other.heading)
                ? other.heading
                : game.bike.motion.heading,
              speed: 0,
            },
            Number.isFinite(p.x) ? p.x : game.bike.position.x,
            Number.isFinite(p.z) ? p.z : game.bike.position.z,
          );
        }
    });
    this.client.connect();
    this.onVisibility = () => {
      if (document.hidden) {
        this.client.send({ type: "pause", reason: "background" });
        game.bike.motion.speed = 0;
      }
    };
    this.onHide = () => this.client.disconnectForReload();
    document.addEventListener("visibilitychange", this.onVisibility);
    addEventListener("pagehide", this.onHide);
  }
  get canMove() {
    return this.client.status === "connected" && !this.awaitingRegion;
  }
  attachScene(scene) {
    scene.add(this.avatars.root);
  }
  applyPose(p, snapCamera = false) {
    const { game } = this;
    if (!p || game.world.region.id !== p.region) return;
    if (!Number.isFinite(p.x) || !Number.isFinite(p.z)) return;
    const refY = Number.isFinite(p.y) ? p.y : game.bike.position.y;
    const isBoat = p.stance === "boat" || p.stance === "cruise";
    if (
      !isBoat &&
      (game.riverActivities?.mode === "boating" ||
        game.riverActivities?.mode === "cruise")
    ) {
      game.riverActivities.handleServerRejectBoat?.(p);
    }
    const y = isBoat
      ? (game.world.riverSurfaceAt?.(p.x, p.z) ?? refY)
      : game.world.groundAt(p.x, p.z, refY);
    game.bike.position.set(p.x, y, p.z);
    if (Number.isFinite(p.speed)) game.bike.motion.speed = p.speed;
    if (Number.isFinite(p.heading)) {
      game.bike.motion.heading = p.heading;
      game.bike.rotation.y = p.heading;
      if (snapCamera) {
        game.cameraYaw = p.heading;
        game.input.drag.yaw = 0;
        game.input.recenterRequested = true;
      }
    }
    if (Number.isFinite(p.lean)) game.bike.motion.lean = p.lean;
  }
  update(dt) {
    const game = this.game,
      region = game.world.region.id;
    this.avatars.update(dt, region, game.bike.position);
    if (this.client.status !== "connected" || document.hidden) return;
    if (this.client.region !== region || game.onlineResetRequested) {
      this.client.region = region;
      this.awaitingRegion = true;
      this.awaitingRegionSince = performance.now();
      game.onlineResetRequested = false;
      this.client.send({ type: "region", region });
      return;
    }
    if (this.awaitingRegion) {
      if (
        this.awaitingRegionSince > 0 &&
        performance.now() - this.awaitingRegionSince > 6000
      ) {
        this.awaitingRegion = false;
        this.awaitingRegionSince = 0;
      } else {
        return;
      }
    }
    if (performance.now() < this.nextSend) return;
    this.nextSend = performance.now() + 50;
    const p = game.bike.position,
      m = game.bike.motion;
    this.client.send({
      type: "state",
      seq: ++this.seq,
      region,
      x: p.x,
      y: p.y,
      z: p.z,
      heading: m.heading,
      speed: m.speed,
      lean: m.lean,
      avatar: game.bike.avatarId,
      stance: game.bike.stance,
      jumpHeight: m.jumpHeight || 0,
      boatIndex: game.bike.stance === "boat" ? game.bike.boatIndex : -1,
    });
  }
  sendPickup(charmId) {
    this.client.send({ type: "pickup", charmId });
  }
  sendPickupOrb(orbId) {
    this.client.send({ type: "pickup_orb", orbId });
  }
  sendVisitLandmark(landmarkId) {
    this.client.send({ type: "visit_landmark", landmarkId });
  }
  sendYouthReward(rideId) {
    this.client.send({ type: "youth_reward", rideId });
  }
  sendBinocularsRent() {
    this.client.send({ type: "binoculars_rent" });
  }
  sendBinocularsReward(spotId, spotKind = "grass") {
    this.client.send({ type: "binoculars_reward", spotId, spotKind });
  }
  sendUseCharm(tier) {
    this.client.send({ type: "use_charm", tier });
  }
  sendUseQuickItem({ slotIndex = null, itemId = null } = {}) {
    this.client.send({
      type: "use_quick_item",
      ...(Number.isInteger(slotIndex) ? { slotIndex } : {}),
      ...(typeof itemId === "string" && itemId ? { itemId } : {}),
    });
  }
  sendUseSkill(slot, payload = {}) {
    this.client.send({ type: "use_skill", slot, ...payload });
  }
  sendTrafficCrash(actorType = "pedestrian") {
    this.client.send({ type: "traffic_crash", actorType });
  }
  sendPvpChallenge(targetId, wagerCoins = 0) {
    this.client.send({
      type: "pvp_challenge",
      targetId,
      wagerCoins: Math.max(0, Math.floor(Number(wagerCoins) || 0)),
    });
  }
  sendPvpRespond(duelId, accept = false) {
    this.client.send({
      type: "pvp_respond",
      duelId,
      accept: Boolean(accept),
    });
  }
  sendPvpForfeit(duelId = null) {
    this.client.send({
      type: "pvp_forfeit",
      ...(duelId ? { duelId } : {}),
    });
  }
  sendModeAction(action, payload = {}) {
    this.client.send({ type: "mode_action", action, ...payload });
  }
  pauseRegion() {
    this.awaitingRegion = true;
    this.awaitingRegionSince = performance.now();
    this.client.send({ type: "pause", reason: "region" });
  }
  fallbackToSolo(message = "Đang chơi chế độ Một mình.") {
    if (this.disposed) return;
    const { game, panel } = this;
    const hadJoined = Boolean(this.client?.hasJoined);
    this.awaitingRegion = false;
    this.awaitingRegionSince = 0;
    this.dispose({ keepPanel: true });
    if (game.online === this) {
      game.online = null;
    }
    game.onlinePending = false;
    game.onlineResetRequested = false;
    if (game.session) {
      game.session.mode = "explore";
    }
    if (
      !hadJoined &&
      game.session?.restored &&
      game.session?.pose &&
      game.world?.region?.id &&
      game.session.region === game.world.region.id &&
      typeof game.setPose === "function"
    ) {
      game.setPose(
        game.session.pose.x,
        game.session.pose.z,
        game.session.pose.heading,
        game.session.pose.y,
      );
    }
    game.charms?.onRegionChanged?.();
    game.expOrbs?.onRegionChanged?.();
    game.monsters?.onRegionChanged?.();
    game.input?.reset?.();
    panel?.fallback?.(message);
  }
  dispose({ keepPanel = false } = {}) {
    if (this.disposed) {
      if (!keepPanel) this.panel?.remove?.();
      return;
    }
    this.disposed = true;
    this.client.leave();
    document.removeEventListener("visibilitychange", this.onVisibility);
    removeEventListener("pagehide", this.onHide);
    this.avatars.root.removeFromParent();
    this.avatars.clear();
    if (!keepPanel) this.panel.remove();
  }
}
