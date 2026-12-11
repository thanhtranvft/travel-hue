import {
  CHARM_PICKUP_RADIUS,
  CHARM_TIERS,
  CHARM_TIER_LIST,
  cleanCharmTier,
  emptyCharmInventory,
  generateRegionCharms,
  randomCharmRefreshMs,
  sanitizeCharmInventory,
} from "./speedCharms.js";
import { SpeedCharmWorldView } from "./CharmSceneFX.js";
import {
  DEFAULT_QUICK_SLOTS,
  deriveLegacyCharmInventory,
  getItemDefinition,
  inventoryListToMap,
  inventoryMapToList,
  isConsumableCharm,
  migrateLegacyCharmInventory,
  PVP_HEAL_MAX_USES,
  RARITY_META,
  sanitizeAccountInventory,
  sanitizeInventoryByAvatar,
  sanitizeQuickSlots,
  speedItemIdForTier,
  tierForSpeedItemId,
} from "../progression/itemsCatalog.js";
import { cleanAvatarId, DEFAULT_AVATAR_ID } from "../network/protocol.js";

const QUICK_KEY_LABELS = ["1", "2", "3", "4"];

export class CharmController {
  constructor(game) {
    this.game = game;
    this.inventory = emptyCharmInventory();
    this.accountInventory = [];
    this.inventoryByAvatar = {};
    this.quickSlotsByAvatar = {};
    this.quickSlots = [...DEFAULT_QUICK_SLOTS];
    this.itemCooldowns = {};
    this.pvpHealUses = 0;
    this.pvpHealMaxUses = PVP_HEAL_MAX_USES;
    this.quickFeedback = null;
    this.charms = [];
    this.pendingPickups = new Set();
    this.nextRefreshAt = Date.now() + randomCharmRefreshMs();
    this.activeBoost = null; // { tier, percent, multiplier, expiresAt, durationMs }
    this.worldView = new SpeedCharmWorldView(game.scene);
    this.refreshNoticeUntil = 0;
  }

  get speedMultiplier() {
    if (!this.activeBoost) return 1;
    if (Date.now() >= this.activeBoost.expiresAt) {
      this.activeBoost = null;
      return 1;
    }
    return this.activeBoost.multiplier || 1;
  }

  get boostRemainingMs() {
    if (!this.activeBoost) return 0;
    return Math.max(0, this.activeBoost.expiresAt - Date.now());
  }

  _activeAvatarId() {
    return cleanAvatarId(this.game?.bike?.avatarId || DEFAULT_AVATAR_ID);
  }

  _syncActiveAvatarBag(now = Date.now(), avatarId = null) {
    const avId = cleanAvatarId(avatarId || this._activeAvatarId());
    const bag = sanitizeAccountInventory(this.inventoryByAvatar?.[avId] || [], now, {
      avatarId: avId,
    });
    this.inventoryByAvatar[avId] = bag;
    this.accountInventory = bag;
    this.inventory = deriveLegacyCharmInventory(bag);
    const avSlots = this.quickSlotsByAvatar?.[avId];
    this.quickSlots = Array.isArray(avSlots)
      ? sanitizeQuickSlots(avSlots)
      : [...DEFAULT_QUICK_SLOTS];
    return avId;
  }

  _setAvatarBag(list, avatarId = null, now = Date.now()) {
    const avId = cleanAvatarId(avatarId || this._activeAvatarId());
    const clean = sanitizeAccountInventory(list, now, { avatarId: avId });
    this.inventoryByAvatar[avId] = clean;
    if (avId === this._activeAvatarId()) {
      this.accountInventory = clean;
      this.inventory = deriveLegacyCharmInventory(clean);
    }
    return clean;
  }

  setActiveAvatar(avatarId) {
    const avId = this._syncActiveAvatarBag(Date.now(), avatarId);
    return avId;
  }

  _setFeedback(text, tone = "info", durationMs = 2200) {
    if (!text) return;
    this.quickFeedback = {
      text: String(text),
      tone,
      until: Date.now() + durationMs,
    };
  }

  _emitLocalSync() {
    const avId = this._activeAvatarId();
    this.game?.onLocalInventoryChanged?.({
      avatarId: avId,
      inventory: this.accountInventory,
      inventoryByAvatar: { ...this.inventoryByAvatar },
      legacyCharmInventory: this.inventory,
      quickSlots: this.getActiveQuickSlots(),
      quickSlotsByAvatar: this.quickSlotsByAvatar,
    });
  }

  attachScene(scene) {
    this.worldView.attachScene(scene);
  }

  onRegionChanged() {
    this.pendingPickups.clear();
    if (this.game.online) {
      this.charms = [];
      this.worldView.sync([]);
      return;
    }
    this.spawnLocalCharms();
  }

  spawnLocalCharms({ notify = false } = {}) {
    const world = this.game.world;
    if (!world?.region) return;
    const region = world.region;
    this.charms = generateRegionCharms(region, {
      idPrefix: `${region.id}-${Date.now()}`,
      extraRoads: world.renderRoads || [],
      canPlace: (x, z) =>
        typeof world.canPlaceCharm === "function"
          ? world.canPlaceCharm(x, z)
          : world.canRide(x, z),
      groundAt: (x, z) => world.groundAt(x, z),
    });
    this.nextRefreshAt = Date.now() + randomCharmRefreshMs();
    this.worldView.sync(this.charms);
    if (notify) this.refreshNoticeUntil = Date.now() + 3000;
  }

  applyServerCharms(message) {
    if (!message || message.region !== this.game.world?.region?.id) return;
    this.pendingPickups.clear();
    this.charms = Array.isArray(message.charms) ? message.charms : [];
    if (Number.isFinite(message.nextRefreshAt)) {
      this.nextRefreshAt = message.nextRefreshAt;
    }
    this.worldView.sync(this.charms);
    if (message.refreshed) {
      this.refreshNoticeUntil = Date.now() + 3000;
    }
  }

  applyServerInventory(message) {
    if (!message) return;
    const now = Date.now();
    const avId = this._activeAvatarId();
    const nextLegacy = sanitizeCharmInventory(message.inventory);
    const merged = migrateLegacyCharmInventory(
      nextLegacy,
      this.inventoryByAvatar?.[avId] || this.accountInventory,
      now,
    );
    this._setAvatarBag(merged, avId, now);
    this.inventory = nextLegacy;
    if (message.picked) {
      const wasOptimistic = this.pendingPickups.delete(message.picked.id);
      if (!wasOptimistic) {
        this.worldView.spawnPickupBurst(
          message.picked.x,
          message.picked.y,
          message.picked.z,
          message.picked.tier,
        );
        this.game.audio?.playCharmPickup?.(message.picked.percent);
      }
    }
  }

  applyInventorySync(payload = {}) {
    if (!payload || typeof payload !== "object") return;
    const now = Date.now();
    const activeId = cleanAvatarId(
      payload.avatarId || payload.selectedAvatar || this._activeAvatarId(),
    );
    if (payload.inventoryByAvatar && typeof payload.inventoryByAvatar === "object") {
      this.inventoryByAvatar = sanitizeInventoryByAvatar(payload.inventoryByAvatar, {
        fallbackInventory: Array.isArray(payload.inventory) ? payload.inventory : undefined,
        fallbackAvatarId: activeId,
        updatedAt: now,
      });
    }
    if (Array.isArray(payload.inventory)) {
      this._setAvatarBag(payload.inventory, activeId, now);
    } else if (payload.legacyCharmInventory) {
      const merged = migrateLegacyCharmInventory(
        payload.legacyCharmInventory,
        this.inventoryByAvatar?.[activeId] || this.accountInventory,
        now,
      );
      this._setAvatarBag(merged, activeId, now);
    }
    if (payload.quickSlotsByAvatar && typeof payload.quickSlotsByAvatar === "object") {
      this.quickSlotsByAvatar = { ...payload.quickSlotsByAvatar };
    }
    if (Array.isArray(payload.quickSlots)) {
      const sanitized = sanitizeQuickSlots(payload.quickSlots);
      this.quickSlots = sanitized;
      this.quickSlotsByAvatar[activeId] = sanitized;
    }
    this._syncActiveAvatarBag(now);
    if (payload.cooldowns && typeof payload.cooldowns === "object") {
      this.itemCooldowns = { ...payload.cooldowns };
    }
    if (Number.isFinite(payload.pvpHealUses)) {
      this.pvpHealUses = Math.max(0, Math.floor(payload.pvpHealUses));
    }
    if (Number.isFinite(payload.pvpHealMaxUses)) {
      this.pvpHealMaxUses = Math.max(1, Math.floor(payload.pvpHealMaxUses));
    }
  }

  getActiveQuickSlots() {
    const avId = this._activeAvatarId();
    const raw = this.quickSlotsByAvatar?.[avId] || this.quickSlots || DEFAULT_QUICK_SLOTS;
    return sanitizeQuickSlots(raw);
  }

  setQuickSlots(slots, avatarId = null) {
    const avId = cleanAvatarId(avatarId || this._activeAvatarId());
    const sanitized = sanitizeQuickSlots(slots);
    this.quickSlotsByAvatar[avId] = sanitized;
    if (avId === this._activeAvatarId()) {
      this.quickSlots = sanitized;
    }
    return sanitized;
  }

  applyServerBoostAck(message) {
    if (!message) return;
    const now = Date.now();
    const avId = this._activeAvatarId();
    const nextLegacy = sanitizeCharmInventory(message.inventory);
    const merged = migrateLegacyCharmInventory(
      nextLegacy,
      this.inventoryByAvatar?.[avId] || this.accountInventory,
      now,
    );
    this._setAvatarBag(merged, avId, now);
    this.inventory = nextLegacy;
    if (message.rejected) return;
    const tier = CHARM_TIERS[cleanCharmTier(message.boostTier)];
    if (tier && Number.isFinite(message.remainingMs) && message.remainingMs > 0) {
      this.activeBoost = {
        tier: tier.id,
        percent: tier.percent,
        multiplier: tier.multiplier,
        durationMs: tier.durationMs,
        expiresAt: now + message.remainingMs,
      };
    }
  }

  applyQuickItemAck(message) {
    if (!message || typeof message !== "object") return;
    const now = Date.now();
    const activeId = this._activeAvatarId();
    if (message.inventoryByAvatar && typeof message.inventoryByAvatar === "object") {
      this.inventoryByAvatar = sanitizeInventoryByAvatar(message.inventoryByAvatar, {
        fallbackInventory: Array.isArray(message.inventory) ? message.inventory : undefined,
        fallbackAvatarId: activeId,
        updatedAt: now,
      });
      this._syncActiveAvatarBag(now, activeId);
    } else if (Array.isArray(message.inventory)) {
      this._setAvatarBag(message.inventory, activeId, now);
    }
    if (Number.isFinite(message.pvpHealUses)) {
      this.pvpHealUses = Math.max(0, Math.floor(message.pvpHealUses));
    }
    if (Number.isFinite(message.pvpHealMaxUses)) {
      this.pvpHealMaxUses = Math.max(1, Math.floor(message.pvpHealMaxUses));
    }
    if (message.itemId && Number.isFinite(message.cooldownUntil)) {
      this.itemCooldowns[message.itemId] = message.cooldownUntil;
    }
    if (message.rejected) {
      this._setFeedback(message.message || "Chưa thể dùng vật phẩm lúc này.", "warn");
      return;
    }
    const def = message.itemId ? getItemDefinition(message.itemId) : null;
    if (message.category === "healing_charm") {
      if (this.game?.combatStats) {
        if (Number.isFinite(message.maxHp)) {
          this.game.combatStats.maxHp = Math.max(50, Math.round(message.maxHp));
        }
        if (Number.isFinite(message.hp)) {
          this.game.combatStats.hp = Math.max(
            0,
            Math.min(this.game.combatStats.maxHp, Math.round(message.hp)),
          );
        }
        this.game.combatStats._syncOverhead?.();
      }
      const healed = Math.max(0, Math.round(Number(message.healAmount) || 0));
      const pos = this.game?.bike?.position;
      if (pos) {
        this.game?.combat?.fx?.show?.(
          healed > 0 ? `+${healed} HP` : "Hồi phục!",
          { x: pos.x, y: (pos.y || 0.25) + 0.9, z: pos.z },
          "#6cffaa",
        );
      }
      this.game?.audio?.playCharmPickup?.(30);
      const pvpTag = message.inPvp
        ? ` · PvP ${this.pvpHealUses}/${this.pvpHealMaxUses}`
        : "";
      this._setFeedback(
        `💚 ${def?.shortName || "Hồi máu"}: +${healed} HP${pvpTag}`,
        "heal",
        2400,
      );
      return;
    }
    if (message.category === "speed_charm" && message.boostTier) {
      const tier = CHARM_TIERS[cleanCharmTier(message.boostTier)];
      if (tier && Number.isFinite(message.remainingMs) && message.remainingMs > 0) {
        this.activeBoost = {
          tier: tier.id,
          percent: tier.percent,
          multiplier: tier.multiplier,
          durationMs: tier.durationMs,
          expiresAt: Date.now() + message.remainingMs,
        };
      }
    }
  }

  collectNearby() {
    if (this.game.gameMode?.charmsEnabled === false) return;
    const pos = this.game.bike?.position;
    if (!pos) return;
    const now = Date.now();
    const pickupRadius =
      CHARM_PICKUP_RADIUS + (this.game.skills?.getPickupRadiusBonus?.() || 0);
    let localPicked = false;
    for (let i = this.charms.length - 1; i >= 0; i--) {
      const charm = this.charms[i];
      if (this.pendingPickups.has(charm.id)) continue;
      const d = Math.hypot(charm.x - pos.x, charm.z - pos.z);
      if (d > pickupRadius) continue;

      if (this.game.online) {
        this.pendingPickups.add(charm.id);
        this.game.online.sendPickup(charm.id);
        this.charms.splice(i, 1);
        this.worldView.sync(this.charms);
        this.worldView.spawnPickupBurst(charm.x, charm.y, charm.z, charm.tier);
        this.game.audio?.playCharmPickup?.(charm.percent);
      } else {
        this.charms.splice(i, 1);
        const key = cleanCharmTier(charm.tier);
        if (key) {
          const avId = this._activeAvatarId();
          const itemId = speedItemIdForTier(key);
          const invMap = inventoryListToMap(this.accountInventory);
          invMap[itemId] = Math.min(99, (invMap[itemId] || this.inventory[key] || 0) + 1);
          this._setAvatarBag(inventoryMapToList(invMap, now), avId, now);
          localPicked = true;
        }
        this.worldView.sync(this.charms);
        this.worldView.spawnPickupBurst(charm.x, charm.y, charm.z, charm.tier);
        this.game.audio?.playCharmPickup?.(charm.percent);
        this.game.skills?.onCharmCollected?.(charm.tier);
      }
    }
    if (localPicked) {
      this._emitLocalSync();
    }

    if (!this.game.online && now >= this.nextRefreshAt) {
      this.spawnLocalCharms({ notify: true });
    }
  }

  useCharm(tierInput, { slotIndex = null, viaQuickItem = false } = {}) {
    const key = cleanCharmTier(tierInput);
    if (!key) return false;
    const avId = this._activeAvatarId();
    const itemId = speedItemIdForTier(key);
    const invMap = inventoryListToMap(this.accountInventory);
    const available = Math.max(this.inventory[key] || 0, invMap[itemId] || 0);
    if (available <= 0) {
      this._setFeedback("Đã hết Bùa Tốc Độ này.", "warn");
      return false;
    }
    const tier = CHARM_TIERS[key];
    const now = Date.now();

    const durationMult = this.game.skills?.getCharmDurationMultiplier?.() || 1;
    const effectiveDurationMs = Math.round(tier.durationMs * durationMult);
    const nextQty = available - 1;
    if (nextQty > 0) invMap[itemId] = nextQty;
    else delete invMap[itemId];
    this._setAvatarBag(inventoryMapToList(invMap, now), avId, now);

    if (this.activeBoost && this.activeBoost.tier === tier.id && this.activeBoost.expiresAt > now) {
      const remaining = Math.min(
        effectiveDurationMs * 2,
        this.activeBoost.expiresAt - now + effectiveDurationMs,
      );
      this.activeBoost.expiresAt = now + remaining;
      this.activeBoost.durationMs = Math.max(effectiveDurationMs, remaining);
    } else {
      this.activeBoost = {
        tier: tier.id,
        percent: tier.percent,
        multiplier: tier.multiplier,
        durationMs: effectiveDurationMs,
        expiresAt: now + effectiveDurationMs,
      };
    }

    if (this.game.online) {
      if (viaQuickItem && typeof this.game.online.sendUseQuickItem === "function") {
        this.game.online.sendUseQuickItem({ slotIndex, itemId });
      } else {
        this.game.online.sendUseCharm(tier.id);
      }
    } else {
      this._emitLocalSync();
    }

    const bike = this.game.bike;
    if (bike && !this.game.input?.brake && bike.motion.speed >= 0) {
      const kick = bike.transportMode === "bike" ? 5.5 : 3.6;
      if (bike.motion.speed < kick) bike.motion.speed = kick;
    }

    this.game.audio?.playSpeedBoost?.(tier.percent);
    return true;
  }

  useQuickSlot(slotIndex) {
    const idx = Math.floor(Number(slotIndex));
    if (!Number.isInteger(idx) || idx < 0 || idx > 3) return false;
    const slots = this.getActiveQuickSlots();
    const itemId = slots[idx];
    if (!itemId) {
      this._setFeedback(`Ô phím ${idx + 1} chưa gắn vật phẩm.`, "warn");
      return false;
    }
    return this.useQuickItem(itemId, { slotIndex: idx });
  }

  useQuickItem(itemId, { slotIndex = null } = {}) {
    const def = getItemDefinition(itemId);
    if (!def || !isConsumableCharm(def)) {
      this._setFeedback("Vật phẩm này không dùng trực tiếp trên thanh nhanh.", "warn");
      return false;
    }

    if (def.category === "speed_charm") {
      const speedTier = def.legacyTier || tierForSpeedItemId(def.id);
      return this.useCharm(speedTier, { slotIndex, viaQuickItem: true });
    }

    // Healing charm path
    const now = Date.now();
    const invMap = inventoryListToMap(this.accountInventory);
    const qty = invMap[def.id] || 0;
    if (qty <= 0) {
      this._setFeedback(`Đã hết ${def.shortName || def.name}.`, "warn");
      return false;
    }
    const cdUntil = this.itemCooldowns[def.id] || 0;
    if (now < cdUntil) {
      const rem = ((cdUntil - now) / 1000).toFixed(1);
      this._setFeedback(`${def.shortName || def.name} đang hồi (${rem}s).`, "warn");
      return false;
    }
    if (this.game?.combatStats?.isKoActive?.(now)) {
      this._setFeedback("Không thể dùng Bùa Hồi Máu khi đang bị choáng KO.", "warn");
      return false;
    }

    if (this.game?.online) {
      this.game.online.sendUseQuickItem({ slotIndex, itemId: def.id });
      return true;
    }

    const healRes = this.game?.combatStats?.applyLocalHeal?.({
      healPct: def.healPct,
      healMin: def.healMin,
      cleanseSlow: def.cleanseSlow,
    });
    if (!healRes?.ok) {
      this._setFeedback(healRes?.message || "Máu đang đầy, chưa cần dùng bùa.", "warn");
      return false;
    }

    const avId = this._activeAvatarId();
    const nextQty = qty - 1;
    if (nextQty > 0) invMap[def.id] = nextQty;
    else delete invMap[def.id];
    this._setAvatarBag(inventoryMapToList(invMap, now), avId, now);
    this.itemCooldowns[def.id] = now + (def.cooldownMs || 10000);
    if ((def.rageGain || 0) > 0) {
      this.game?.skills?._addLocalRage?.(def.rageGain, now);
    }

    const pos = this.game?.bike?.position;
    if (pos) {
      this.game?.combat?.fx?.show?.(
        healRes.healAmount > 0 ? `+${healRes.healAmount} HP` : "Hồi phục!",
        { x: pos.x, y: (pos.y || 0.25) + 0.9, z: pos.z },
        "#6cffaa",
      );
    }
    this.game?.audio?.playCharmPickup?.(30);
    this._setFeedback(
      `💚 ${def.shortName || def.name}: +${healRes.healAmount} HP`,
      "heal",
      2400,
    );
    this._emitLocalSync();
    return true;
  }

  update(dt, elapsed) {
    const now = Date.now();
    if (this.activeBoost && now >= this.activeBoost.expiresAt) {
      this.activeBoost = null;
    }
    if (this.quickFeedback && now >= this.quickFeedback.until) {
      this.quickFeedback = null;
    }
    if (this.game.sessionActive !== false) {
      this.collectNearby();
    }
    this.worldView.update(dt, elapsed, this.game.bike?.position);
  }

  restoreState({
    inventory,
    accountInventory,
    inventoryByAvatar,
    quickSlotsByAvatar,
    activeBoost,
  } = {}) {
    const now = Date.now();
    const avId = this._activeAvatarId();
    if (inventoryByAvatar && typeof inventoryByAvatar === "object") {
      this.inventoryByAvatar = sanitizeInventoryByAvatar(inventoryByAvatar, {
        fallbackInventory: Array.isArray(accountInventory) ? accountInventory : undefined,
        fallbackAvatarId: avId,
        updatedAt: now,
      });
    } else if (Array.isArray(accountInventory)) {
      this._setAvatarBag(accountInventory, avId, now);
    }
    if (inventory) {
      const legacy = sanitizeCharmInventory(inventory);
      const merged = migrateLegacyCharmInventory(
        legacy,
        this.inventoryByAvatar?.[avId] || this.accountInventory,
        now,
      );
      this._setAvatarBag(merged, avId, now);
    }
    if (quickSlotsByAvatar && typeof quickSlotsByAvatar === "object") {
      this.quickSlotsByAvatar = { ...quickSlotsByAvatar };
    }
    this._syncActiveAvatarBag(now, avId);
    if (
      activeBoost &&
      typeof activeBoost === "object" &&
      Number.isFinite(activeBoost.expiresAt) &&
      activeBoost.expiresAt > now
    ) {
      const tier = CHARM_TIERS[cleanCharmTier(activeBoost.tier)];
      if (tier) {
        this.activeBoost = {
          tier: tier.id,
          percent: tier.percent,
          multiplier: tier.multiplier,
          durationMs: Number.isFinite(activeBoost.durationMs)
            ? activeBoost.durationMs
            : tier.durationMs,
          expiresAt: activeBoost.expiresAt,
        };
      }
    }
  }

  exportState() {
    const active =
      this.activeBoost && this.activeBoost.expiresAt > Date.now()
        ? { ...this.activeBoost }
        : null;
    const invByAvatarCopy = {};
    for (const [k, list] of Object.entries(this.inventoryByAvatar || {})) {
      invByAvatarCopy[k] = Array.isArray(list) ? list.map((x) => ({ ...x })) : [];
    }
    return {
      inventory: { ...this.inventory },
      accountInventory: this.accountInventory.map((x) => ({ ...x })),
      inventoryByAvatar: invByAvatarCopy,
      quickSlotsByAvatar: { ...this.quickSlotsByAvatar },
      activeBoost: active,
    };
  }

  getSummary() {
    const now = Date.now();
    const remainingMs = this.boostRemainingMs;
    const invMap = inventoryListToMap(this.accountInventory);
    const activeQuickSlots = this.getActiveQuickSlots();
    const quickSlotEntries = activeQuickSlots.map((itemId, slotIndex) => {
      const def = itemId ? getItemDefinition(itemId) : null;
      const qty = def ? invMap[def.id] || 0 : 0;
      const isSpeed = def?.category === "speed_charm";
      const isHeal = def?.category === "healing_charm";
      const speedTier = isSpeed ? def.legacyTier || tierForSpeedItemId(def.id) : null;
      const isActiveBoost = Boolean(
        isSpeed &&
          speedTier &&
          this.activeBoost &&
          String(this.activeBoost.tier) === String(speedTier) &&
          remainingMs > 0,
      );
      const cdUntil = def && isHeal ? this.itemCooldowns[def.id] || 0 : 0;
      const cooldownRemainingMs = Math.max(0, cdUntil - now);
      const cooldownTotalMs = def?.cooldownMs || 10000;
      let ringProgress = 0;
      if (isActiveBoost) {
        ringProgress = Math.max(
          0,
          Math.min(1, remainingMs / (this.activeBoost.durationMs || 6000)),
        );
      } else if (isHeal && cooldownRemainingMs > 0) {
        ringProgress = Math.max(0, Math.min(1, cooldownRemainingMs / cooldownTotalMs));
      }
      const rarityColor = def
        ? RARITY_META[def.rarity]?.color || "#2ee59d"
        : "#687d73";
      return {
        slotIndex,
        keyLabel: QUICK_KEY_LABELS[slotIndex] || String(slotIndex + 1),
        itemId: def?.id || null,
        def,
        qty,
        category: def?.category || null,
        tier: speedTier,
        isSpeed,
        isHeal,
        isActiveBoost,
        cooldownRemainingMs,
        cooldownTotalMs,
        ringProgress,
        accentColor: isSpeed
          ? { 10: "#2ee59d", 20: "#38d9ff", 30: "#b86bff", 100: "#ffb838" }[speedTier] ||
            "#2ee59d"
          : isHeal
            ? "#4be39a"
            : rarityColor,
        disabled: qty <= 0 || cooldownRemainingMs > 0,
      };
    });

    return {
      inventory: { ...this.inventory },
      accountInventory: this.accountInventory,
      quickSlots: activeQuickSlots,
      quickSlotEntries,
      tiers: CHARM_TIER_LIST,
      activeBoost: this.activeBoost
        ? {
            ...this.activeBoost,
            remainingMs,
            progress: Math.max(
              0,
              Math.min(1, remainingMs / (this.activeBoost.durationMs || 6000)),
            ),
          }
        : null,
      refreshNoticeActive: now < this.refreshNoticeUntil,
      quickFeedback:
        this.quickFeedback && now < this.quickFeedback.until
          ? this.quickFeedback
          : null,
      pvpHealUses: this.pvpHealUses,
      pvpHealMaxUses: this.pvpHealMaxUses,
      charms: this.charms,
    };
  }

  dispose() {
    this.worldView.dispose();
  }
}
