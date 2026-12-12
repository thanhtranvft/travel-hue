import { isAllowedOrigin } from "../origin.js";
import { isValidSessionToken } from "./restoreCode.js";

function readHeader(headers, name) {
  if (!headers) return "";
  if (typeof headers.get === "function") return headers.get(name) || "";
  return headers[name] || headers[name.toLowerCase()] || "";
}

const API_MUTATION_LOCKS = new Map();
async function withApiMutationLock(accountId, fn) {
  if (!accountId) return fn();
  const prev = API_MUTATION_LOCKS.get(accountId) || Promise.resolve();
  const next = prev.then(fn, fn);
  API_MUTATION_LOCKS.set(accountId, next.catch(() => {}));
  return next;
}

export function extractBearerToken(headers) {
  const auth = String(readHeader(headers, "authorization")).trim();
  if (!auth) return "";
  const match = /^Bearer\s+(.+)$/i.exec(auth);
  if (!match) return "";
  const token = match[1].trim();
  return isValidSessionToken(token) ? token : "";
}

export function extractClientIp(headers, fallbackAddress = "") {
  const cfIp = String(readHeader(headers, "cf-connecting-ip")).trim();
  if (cfIp) return cfIp;
  const xff = String(readHeader(headers, "x-forwarded-for"))
    .split(",")[0]
    .trim();
  if (xff) return xff;
  return String(fallbackAddress || "local");
}

function corsHeadersForAccountApi(req, config = {}, env = {}) {
  const origin = readHeader(req?.headers, "origin");
  if (!origin || !isAllowedOrigin(req, config, env)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    Vary: "Origin",
  };
}

function jsonResponse(status, body, extraHeaders = {}) {
  return {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  };
}

export async function handleAccountApiRequest({
  method,
  pathname,
  headers,
  readJsonBody,
  clientIp = "local",
  store,
  rateLimiter,
  sessionHooks = null,
  config = {},
  env = {},
}) {
  const reqLike = { headers };
  const origin = readHeader(headers, "origin");
  const originAllowed = !origin || isAllowedOrigin(reqLike, config, env);
  const corsHeaders = corsHeadersForAccountApi(reqLike, config, env);

  if (!originAllowed) {
    return jsonResponse(403, { ok: false, error: "FORBIDDEN" });
  }

  if (method === "OPTIONS") {
    return {
      status: 204,
      headers: {
        ...corsHeaders,
        "Cache-Control": "no-store",
      },
      body: "",
    };
  }

  if (pathname === "/api/account/guest" && method === "POST") {
    const body = await readJsonBody();
    if (body === null) {
      return jsonResponse(
        400,
        { ok: false, error: "BAD_JSON", message: "Dữ liệu gửi lên không hợp lệ." },
        corsHeaders,
      );
    }
    const created = await store.createGuestAccount({
      name: body.name,
      selectedAvatar: body.selectedAvatar,
    });
    if (created.error) {
      return jsonResponse(
        400,
        { ok: false, error: created.error, message: created.message },
        corsHeaders,
      );
    }
    return jsonResponse(
      201,
      {
        ok: true,
        account: created.account,
        sessionToken: created.sessionToken,
        restoreCode: created.restoreCode,
        inventory: created.inventory,
        inventoryByAvatar: created.inventoryByAvatar || {},
        skills: created.skills,
        characters: created.characters || created.account?.characters || [],
        loadouts: created.loadouts || {},
        equippedGearByAvatar: created.equippedGearByAvatar || {},
        gearEnhancementsByAvatar: created.gearEnhancementsByAvatar || {},
        quickSlotsByAvatar: created.quickSlotsByAvatar || {},
        bossKills: created.bossKills ?? 0,
        talentsByAvatar: created.talentsByAvatar || {},
        talentResetState: created.talentResetState || null,
      },
      corsHeaders,
    );
  }

  if (pathname === "/api/account/restore" && method === "POST") {
    const limitState = rateLimiter?.check(clientIp);
    if (limitState && !limitState.allowed) {
      return jsonResponse(
        429,
        {
          ok: false,
          error: "RATE_LIMITED",
          message: "Bạn nhập sai quá nhiều lần. Vui lòng thử lại sau 1 phút.",
          retryAfterMs: limitState.retryAfterMs,
        },
        corsHeaders,
      );
    }

    const body = await readJsonBody();
    if (body === null) {
      return jsonResponse(
        400,
        { ok: false, error: "BAD_JSON", message: "Dữ liệu gửi lên không hợp lệ." },
        corsHeaders,
      );
    }

    const force = body.force === true;
    if (typeof store.peekRestoreByCode === "function") {
      const preview = await store.peekRestoreByCode({
        restoreCode: body.restoreCode,
      });
      if (preview.error) {
        rateLimiter?.recordFailure(clientIp);
        const status = preview.error === "INVALID_CODE" ? 400 : 404;
        return jsonResponse(
          status,
          { ok: false, error: preview.error, message: preview.message },
          corsHeaders,
        );
      }
      rateLimiter?.clear(clientIp);
      if (
        preview.account?.id &&
        sessionHooks?.isAccountOnline?.(preview.account.id) &&
        !force
      ) {
        return jsonResponse(
          200,
          {
            ok: true,
            requiresConfirm: true,
            accountOnline: true,
            message: `Nhân vật ${preview.account.name} (Lv.${preview.account.level}) đang online. Bạn vẫn muốn đăng nhập và đăng xuất phiên kia?`,
            account: {
              name: preview.account.name,
              level: preview.account.level,
              coins: preview.account.coins,
              selectedAvatar: preview.account.selectedAvatar,
            },
          },
          corsHeaders,
        );
      }
      if (preview.account?.id && sessionHooks?.kickAccountSession) {
        await sessionHooks.kickAccountSession(preview.account.id);
      }
      if (preview.account?.id && sessionHooks?.flushAccountProfile) {
        await sessionHooks.flushAccountProfile(preview.account.id);
      }
    }

    const restored = await store.restoreByCode({
      restoreCode: body.restoreCode,
    });
    if (restored.error) {
      rateLimiter?.recordFailure(clientIp);
      const status = restored.error === "INVALID_CODE" ? 400 : 404;
      return jsonResponse(
        status,
        { ok: false, error: restored.error, message: restored.message },
        corsHeaders,
      );
    }

    rateLimiter?.clear(clientIp);
    return jsonResponse(
      200,
      {
        ok: true,
        account: restored.account,
        sessionToken: restored.sessionToken,
        inventory: restored.inventory,
        inventoryByAvatar: restored.inventoryByAvatar || {},
        skills: restored.skills,
        characters: restored.characters || restored.account?.characters || [],
        loadouts: restored.loadouts || {},
        equippedGearByAvatar: restored.equippedGearByAvatar || {},
        gearEnhancementsByAvatar: restored.gearEnhancementsByAvatar || {},
        quickSlotsByAvatar: restored.quickSlotsByAvatar || {},
        bossKills: restored.bossKills ?? 0,
        talentsByAvatar: restored.talentsByAvatar || {},
        talentResetState: restored.talentResetState || null,
      },
      corsHeaders,
    );
  }

  if (pathname === "/api/account/me" && method === "GET") {
    const token = extractBearerToken(headers);
    if (!token) {
      return jsonResponse(
        401,
        { ok: false, error: "UNAUTHORIZED", message: "Thiếu phiên đăng nhập." },
        corsHeaders,
      );
    }
    let found = await store.getBySessionToken({ sessionToken: token });
    if (!found) {
      return jsonResponse(
        401,
        { ok: false, error: "UNAUTHORIZED", message: "Phiên đăng nhập không hợp lệ." },
        corsHeaders,
      );
    }
    if (found.account?.id && sessionHooks?.flushAccountProfile) {
      await sessionHooks.flushAccountProfile(found.account.id);
      const refreshed = await store.getBySessionToken({ sessionToken: token });
      if (!refreshed) {
        return jsonResponse(
          401,
          { ok: false, error: "UNAUTHORIZED", message: "Phiên đăng nhập không hợp lệ." },
          corsHeaders,
        );
      }
      found = refreshed;
    }
    return jsonResponse(
      200,
      {
        ok: true,
        account: found.account,
        inventory: found.inventory,
        inventoryByAvatar: found.inventoryByAvatar || {},
        skills: found.skills,
        characters: found.characters || found.account?.characters || [],
        loadouts: found.loadouts || {},
        equippedGearByAvatar: found.equippedGearByAvatar || {},
        gearEnhancementsByAvatar: found.gearEnhancementsByAvatar || {},
        quickSlotsByAvatar: found.quickSlotsByAvatar || {},
        bossKills: found.bossKills ?? 0,
        talentsByAvatar: found.talentsByAvatar || {},
        talentResetState: found.talentResetState || null,
      },
      corsHeaders,
    );
  }

  if (pathname === "/api/account/sync" && method === "POST") {
    const token = extractBearerToken(headers);
    if (!token) {
      return jsonResponse(
        401,
        { ok: false, error: "UNAUTHORIZED", message: "Thiếu phiên đăng nhập." },
        corsHeaders,
      );
    }
    const body = await readJsonBody();
    if (body === null) {
      return jsonResponse(
        400,
        { ok: false, error: "BAD_JSON", message: "Dữ liệu đồng bộ không hợp lệ." },
        corsHeaders,
      );
    }
    const found = await store.getBySessionToken({ sessionToken: token });
    if (!found?.account?.id) {
      return jsonResponse(
        401,
        { ok: false, error: "UNAUTHORIZED", message: "Phiên đăng nhập không hợp lệ." },
        corsHeaders,
      );
    }
    return withApiMutationLock(found.account.id, async () => {
      await sessionHooks?.flushAccountProfile?.(found.account.id);
      if (typeof store.syncAccountSnapshot !== "function") {
        return jsonResponse(
          501,
          { ok: false, error: "NOT_SUPPORTED", message: "Máy chủ chưa hỗ trợ đồng bộ." },
          corsHeaders,
        );
      }
      const synced = await store.syncAccountSnapshot({
        sessionToken: token,
        payload: body,
      });
      if (synced?.error) {
        return jsonResponse(
          synced.status || 400,
          { ok: false, error: synced.error, message: synced.message },
          corsHeaders,
        );
      }
      if (sessionHooks?.applyAccountSyncToRoom) {
        await sessionHooks.applyAccountSyncToRoom(synced.account.id, synced);
      }
      return jsonResponse(
        200,
        {
          ok: true,
          account: synced.account,
          characters: synced.characters || synced.account?.characters || [],
          skills: synced.skills || [],
          loadouts: synced.loadouts || {},
          inventory: synced.inventory || [],
          inventoryByAvatar: synced.inventoryByAvatar || {},
          equippedGearByAvatar: synced.equippedGearByAvatar || {},
          gearEnhancementsByAvatar: synced.gearEnhancementsByAvatar || {},
          quickSlotsByAvatar: synced.quickSlotsByAvatar || {},
          bossKills: synced.bossKills ?? 0,
          talentsByAvatar: synced.talentsByAvatar || {},
          talentResetState: synced.talentResetState || null,
        },
        corsHeaders,
      );
    });
  }

  if (pathname === "/api/account/rotate-code" && method === "POST") {
    const token = extractBearerToken(headers);
    if (!token) {
      return jsonResponse(
        401,
        { ok: false, error: "UNAUTHORIZED", message: "Thiếu phiên đăng nhập." },
        corsHeaders,
      );
    }
    const rotated = await store.rotateRestoreCode({ sessionToken: token });
    if (!rotated) {
      return jsonResponse(
        401,
        { ok: false, error: "UNAUTHORIZED", message: "Phiên đăng nhập không hợp lệ." },
        corsHeaders,
      );
    }
    return jsonResponse(
      200,
      {
        ok: true,
        restoreCode: rotated.restoreCode,
        account: rotated.account,
      },
      corsHeaders,
    );
  }

  if (pathname === "/api/account/character" && method === "POST") {
    const token = extractBearerToken(headers);
    if (!token) {
      return jsonResponse(
        401,
        { ok: false, error: "UNAUTHORIZED", message: "Thiếu phiên đăng nhập." },
        corsHeaders,
      );
    }
    const body = await readJsonBody();
    if (body === null) {
      return jsonResponse(
        400,
        { ok: false, error: "BAD_JSON", message: "Dữ liệu gửi lên không hợp lệ." },
        corsHeaders,
      );
    }
    const found = await store.getBySessionToken({ sessionToken: token });
    if (!found?.account?.id) {
      return jsonResponse(
        401,
        { ok: false, error: "UNAUTHORIZED", message: "Phiên đăng nhập không hợp lệ." },
        corsHeaders,
      );
    }
    return withApiMutationLock(found.account.id, async () => {
      await sessionHooks?.flushAccountProfile?.(found.account.id);
      const updated = await store.updateCharacter({
        sessionToken: token,
        selectedAvatar: body.selectedAvatar,
        name: body.name,
      });
      if (!updated) {
        return jsonResponse(
          401,
          { ok: false, error: "UNAUTHORIZED", message: "Phiên đăng nhập không hợp lệ." },
          corsHeaders,
        );
      }
      if (sessionHooks?.applyCharacterSelectionToRoom) {
        await sessionHooks.applyCharacterSelectionToRoom(updated.account.id, {
          selectedAvatar: updated.account.selectedAvatar,
          name: updated.account.name,
          characters: updated.characters,
          inventory: updated.inventory,
          inventoryByAvatar: updated.inventoryByAvatar,
          equippedGearByAvatar: updated.equippedGearByAvatar,
          gearEnhancementsByAvatar: updated.gearEnhancementsByAvatar,
          quickSlotsByAvatar: updated.quickSlotsByAvatar,
        });
      }
      return jsonResponse(
        200,
        {
          ok: true,
          account: updated.account,
          characters: updated.characters || updated.account?.characters || [],
          loadouts: updated.loadouts || {},
          inventory: updated.inventory || [],
          inventoryByAvatar: updated.inventoryByAvatar || {},
          equippedGearByAvatar: updated.equippedGearByAvatar || {},
          gearEnhancementsByAvatar: updated.gearEnhancementsByAvatar || {},
          quickSlotsByAvatar: updated.quickSlotsByAvatar || {},
        },
        corsHeaders,
      );
    });
  }

  if (pathname === "/api/account/unlock-avatar" && method === "POST") {
    const token = extractBearerToken(headers);
    if (!token) {
      return jsonResponse(
        401,
        { ok: false, error: "UNAUTHORIZED", message: "Thiếu phiên đăng nhập." },
        corsHeaders,
      );
    }
    const body = await readJsonBody();
    if (body === null || typeof body.avatarId !== "string" || !body.avatarId) {
      return jsonResponse(
        400,
        { ok: false, error: "BAD_JSON", message: "Thiếu mã nhân vật hợp lệ." },
        corsHeaders,
      );
    }
    const found = await store.getBySessionToken({ sessionToken: token });
    if (!found?.account?.id) {
      return jsonResponse(
        401,
        { ok: false, error: "UNAUTHORIZED", message: "Phiên đăng nhập không hợp lệ." },
        corsHeaders,
      );
    }
    const result = await withApiMutationLock(found.account.id, async () => {
      await sessionHooks?.flushAccountProfile?.(found.account.id);
      const liveSnapshot = sessionHooks?.getLiveAccountSnapshot?.(found.account.id) || null;
      const unlocked = await store.unlockAvatar({
        sessionToken: token,
        avatarId: body.avatarId,
        coinsOverride: liveSnapshot?.coins,
        maxLevelOverride: liveSnapshot?.maxLevel ?? liveSnapshot?.level,
      });
      if (unlocked?.error) {
        return jsonResponse(
          unlocked.status || 400,
          { ok: false, error: unlocked.error, message: unlocked.message },
          corsHeaders,
        );
      }
      if (sessionHooks?.applyAvatarUnlockToRoom) {
        await sessionHooks.applyAvatarUnlockToRoom(unlocked.account.id, {
          avatarId: body.avatarId,
          coins: unlocked.account.coins,
          characters: unlocked.characters,
          loadouts: unlocked.loadouts,
        });
      }
      return jsonResponse(
        200,
        {
          ok: true,
          account: unlocked.account,
          character: unlocked.character,
          characters: unlocked.characters,
          loadouts: unlocked.loadouts || {},
          cost: unlocked.cost,
        },
        corsHeaders,
      );
    });
    return result;
  }

  if (pathname === "/api/account/skills/upgrade" && method === "POST") {
    const token = extractBearerToken(headers);
    if (!token) {
      return jsonResponse(
        401,
        { ok: false, error: "UNAUTHORIZED", message: "Thiếu phiên đăng nhập." },
        corsHeaders,
      );
    }
    const body = await readJsonBody();
    if (body === null || typeof body.skillId !== "string" || !body.skillId) {
      return jsonResponse(
        400,
        { ok: false, error: "BAD_JSON", message: "Thiếu mã kỹ năng hợp lệ." },
        corsHeaders,
      );
    }
    const found = await store.getBySessionToken({ sessionToken: token });
    if (!found?.account?.id) {
      return jsonResponse(
        401,
        { ok: false, error: "UNAUTHORIZED", message: "Phiên đăng nhập không hợp lệ." },
        corsHeaders,
      );
    }
    const result = await withApiMutationLock(found.account.id, async () => {
      await sessionHooks?.flushAccountProfile?.(found.account.id);
      const liveSnapshot = sessionHooks?.getLiveAccountSnapshot?.(found.account.id) || null;
      const upgraded = await store.upgradeSkill({
        sessionToken: token,
        skillId: body.skillId,
        coinsOverride: liveSnapshot?.coins,
        levelOverride: liveSnapshot?.level,
        characterLevelsOverride: liveSnapshot?.characterLevels,
        maxLevelOverride: liveSnapshot?.maxLevel ?? liveSnapshot?.level,
      });
      if (upgraded?.error) {
        return jsonResponse(
          upgraded.status || 400,
          {
            ok: false,
            error: upgraded.error,
            message: upgraded.message,
            requiredLevel: upgraded.requiredLevel,
            unlockLevel: upgraded.unlockLevel,
          },
          corsHeaders,
        );
      }
      if (sessionHooks?.applySkillUpgradeToRoom) {
        await sessionHooks.applySkillUpgradeToRoom(upgraded.account.id, {
          skill: upgraded.skill,
          coins: upgraded.account.coins,
          skills: upgraded.skills,
          characters: upgraded.characters,
          loadouts: upgraded.loadouts,
        });
      }
      return jsonResponse(
        200,
        {
          ok: true,
          account: upgraded.account,
          skill: upgraded.skill,
          skills: upgraded.skills,
          characters: upgraded.characters || upgraded.account?.characters || [],
          loadouts: upgraded.loadouts || {},
          cost: upgraded.cost,
        },
        corsHeaders,
      );
    });
    return result;
  }

  if (pathname === "/api/account/skills/loadout" && method === "POST") {
    const token = extractBearerToken(headers);
    if (!token) {
      return jsonResponse(
        401,
        { ok: false, error: "UNAUTHORIZED", message: "Thiếu phiên đăng nhập." },
        corsHeaders,
      );
    }
    const body = await readJsonBody();
    if (
      body === null ||
      typeof body.avatarId !== "string" ||
      !body.avatarId ||
      !body.loadout ||
      typeof body.loadout !== "object"
    ) {
      return jsonResponse(
        400,
        { ok: false, error: "BAD_JSON", message: "Thiếu bộ kỹ năng hợp lệ." },
        corsHeaders,
      );
    }
    const found = await store.getBySessionToken({ sessionToken: token });
    if (!found?.account?.id) {
      return jsonResponse(
        401,
        { ok: false, error: "UNAUTHORIZED", message: "Phiên đăng nhập không hợp lệ." },
        corsHeaders,
      );
    }
    const result = await withApiMutationLock(found.account.id, async () => {
      await sessionHooks?.flushAccountProfile?.(found.account.id);
      const liveSnapshot = sessionHooks?.getLiveAccountSnapshot?.(found.account.id) || null;
      const updated = await store.updateSkillLoadout({
        sessionToken: token,
        avatarId: body.avatarId,
        loadout: body.loadout,
        characterLevelsOverride: liveSnapshot?.characterLevels,
        maxLevelOverride: liveSnapshot?.maxLevel ?? liveSnapshot?.level,
      });
      if (updated?.error) {
        return jsonResponse(
          updated.status || 400,
          {
            ok: false,
            error: updated.error,
            message: updated.message,
            requiredLevel: updated.requiredLevel,
          },
          corsHeaders,
        );
      }
      if (sessionHooks?.applySkillLoadoutToRoom) {
        await sessionHooks.applySkillLoadoutToRoom(updated.account.id, {
          avatarId: updated.avatarId,
          loadout: updated.loadout,
          loadouts: updated.loadouts,
        });
      }
      return jsonResponse(
        200,
        {
          ok: true,
          account: updated.account,
          avatarId: updated.avatarId,
          loadout: updated.loadout,
          loadouts: updated.loadouts || {},
          characters: updated.characters || updated.account?.characters || [],
        },
        corsHeaders,
      );
    });
    return result;
  }

  if (pathname === "/api/account/shop/buy" && method === "POST") {
    const token = extractBearerToken(headers);
    if (!token) {
      return jsonResponse(
        401,
        { ok: false, error: "UNAUTHORIZED", message: "Thiếu phiên đăng nhập." },
        corsHeaders,
      );
    }
    const body = await readJsonBody();
    if (
      body === null ||
      typeof body.npcId !== "string" ||
      !body.npcId ||
      typeof body.itemId !== "string" ||
      !body.itemId
    ) {
      return jsonResponse(
        400,
        { ok: false, error: "BAD_JSON", message: "Thiếu thông tin cửa hàng hoặc vật phẩm hợp lệ." },
        corsHeaders,
      );
    }
    const found = await store.getBySessionToken({ sessionToken: token });
    if (!found?.account?.id) {
      return jsonResponse(
        401,
        { ok: false, error: "UNAUTHORIZED", message: "Phiên đăng nhập không hợp lệ." },
        corsHeaders,
      );
    }
    return withApiMutationLock(found.account.id, async () => {
      await sessionHooks?.flushAccountProfile?.(found.account.id);
      const liveSnapshot = sessionHooks?.getLiveAccountSnapshot?.(found.account.id) || null;
      const bought = await store.buyItem({
        sessionToken: token,
        npcId: body.npcId,
        itemId: body.itemId,
        qty: body.qty ?? 1,
        avatarId: typeof body.avatarId === "string" ? body.avatarId : null,
        coinsOverride: liveSnapshot?.coins,
      });
      if (bought?.error) {
        return jsonResponse(
          bought.status || 400,
          { ok: false, error: bought.error, message: bought.message },
          corsHeaders,
        );
      }
      if (sessionHooks?.applyInventoryShopToRoom) {
        await sessionHooks.applyInventoryShopToRoom(bought.account.id, {
          avatarId: bought.avatarId || bought.account.selectedAvatar,
          coins: bought.account.coins,
          characters: bought.characters,
          inventory: bought.inventory,
          inventoryByAvatar: bought.inventoryByAvatar,
          equippedGearByAvatar: bought.equippedGearByAvatar,
          gearEnhancementsByAvatar: bought.gearEnhancementsByAvatar,
          quickSlotsByAvatar: bought.quickSlotsByAvatar,
          reason: "shop_buy",
          label: bought.item?.name || body.itemId,
        });
      }
      return jsonResponse(
        200,
        {
          ok: true,
          account: bought.account,
          avatarId: bought.avatarId || bought.account.selectedAvatar,
          coins: bought.account.coins,
          inventory: bought.inventory,
          inventoryByAvatar: bought.inventoryByAvatar || {},
          equippedGearByAvatar: bought.equippedGearByAvatar || {},
          gearEnhancementsByAvatar: bought.gearEnhancementsByAvatar || {},
          quickSlotsByAvatar: bought.quickSlotsByAvatar || {},
          characters: bought.characters || bought.account?.characters || [],
          npcId: bought.npcId,
          item: bought.item,
          qty: bought.qty,
          cost: bought.cost,
        },
        corsHeaders,
      );
    });
  }

  if (pathname === "/api/account/shop/sell" && method === "POST") {
    const token = extractBearerToken(headers);
    if (!token) {
      return jsonResponse(
        401,
        { ok: false, error: "UNAUTHORIZED", message: "Thiếu phiên đăng nhập." },
        corsHeaders,
      );
    }
    const body = await readJsonBody();
    const sellMode =
      body?.mode === "quick-sell-loot" || body?.mode === "quick-sell-gear-epic"
        ? body.mode
        : "single";
    const isQuickSell = sellMode !== "single";
    if (
      body === null ||
      typeof body.npcId !== "string" ||
      !body.npcId ||
      (!isQuickSell && (typeof body.itemId !== "string" || !body.itemId))
    ) {
      return jsonResponse(
        400,
        { ok: false, error: "BAD_JSON", message: "Thiếu thông tin bán vật phẩm hợp lệ." },
        corsHeaders,
      );
    }
    const found = await store.getBySessionToken({ sessionToken: token });
    if (!found?.account?.id) {
      return jsonResponse(
        401,
        { ok: false, error: "UNAUTHORIZED", message: "Phiên đăng nhập không hợp lệ." },
        corsHeaders,
      );
    }
    return withApiMutationLock(found.account.id, async () => {
      await sessionHooks?.flushAccountProfile?.(found.account.id);
      const liveSnapshot = sessionHooks?.getLiveAccountSnapshot?.(found.account.id) || null;
      const sold = await store.sellItem({
        sessionToken: token,
        npcId: body.npcId,
        itemId: body.itemId ?? null,
        qty: body.qty ?? 1,
        mode: sellMode,
        avatarId: typeof body.avatarId === "string" ? body.avatarId : null,
        coinsOverride: liveSnapshot?.coins,
      });
      if (sold?.error) {
        return jsonResponse(
          sold.status || 400,
          { ok: false, error: sold.error, message: sold.message },
          corsHeaders,
        );
      }
      if (sessionHooks?.applyInventoryShopToRoom) {
        await sessionHooks.applyInventoryShopToRoom(sold.account.id, {
          avatarId: sold.avatarId || sold.account.selectedAvatar,
          coins: sold.account.coins,
          characters: sold.characters,
          inventory: sold.inventory,
          inventoryByAvatar: sold.inventoryByAvatar,
          equippedGearByAvatar: sold.equippedGearByAvatar,
          gearEnhancementsByAvatar: sold.gearEnhancementsByAvatar,
          quickSlotsByAvatar: sold.quickSlotsByAvatar,
          reason: "shop_sell",
          label: sold.soldItems?.[0]?.name || "Bán vật phẩm",
        });
      }
      return jsonResponse(
        200,
        {
          ok: true,
          account: sold.account,
          avatarId: sold.avatarId || sold.account.selectedAvatar,
          coins: sold.account.coins,
          inventory: sold.inventory,
          inventoryByAvatar: sold.inventoryByAvatar || {},
          equippedGearByAvatar: sold.equippedGearByAvatar || {},
          gearEnhancementsByAvatar: sold.gearEnhancementsByAvatar || {},
          quickSlotsByAvatar: sold.quickSlotsByAvatar || {},
          characters: sold.characters || sold.account?.characters || [],
          npcId: sold.npcId,
          gainedCoins: sold.gainedCoins,
          soldItems: sold.soldItems || [],
        },
        corsHeaders,
      );
    });
  }

  if (pathname === "/api/account/equipment/equip" && method === "POST") {
    const token = extractBearerToken(headers);
    if (!token) {
      return jsonResponse(
        401,
        { ok: false, error: "UNAUTHORIZED", message: "Thiếu phiên đăng nhập." },
        corsHeaders,
      );
    }
    const body = await readJsonBody();
    const validItemId =
      body?.itemId === null ||
      body?.itemId === undefined ||
      typeof body?.itemId === "string";
    if (
      body === null ||
      typeof body.avatarId !== "string" ||
      !body.avatarId ||
      typeof body.slot !== "string" ||
      !body.slot ||
      !validItemId
    ) {
      return jsonResponse(
        400,
        { ok: false, error: "BAD_JSON", message: "Thiếu thông tin trang bị hợp lệ." },
        corsHeaders,
      );
    }
    const found = await store.getBySessionToken({ sessionToken: token });
    if (!found?.account?.id) {
      return jsonResponse(
        401,
        { ok: false, error: "UNAUTHORIZED", message: "Phiên đăng nhập không hợp lệ." },
        corsHeaders,
      );
    }
    return withApiMutationLock(found.account.id, async () => {
      await sessionHooks?.flushAccountProfile?.(found.account.id);
      const liveSnapshot = sessionHooks?.getLiveAccountSnapshot?.(found.account.id) || null;
      const equipped = await store.equipGear({
        sessionToken: token,
        avatarId: body.avatarId,
        slot: body.slot,
        itemId: body.itemId ?? null,
        characterLevelsOverride: liveSnapshot?.characterLevels,
        maxLevelOverride: liveSnapshot?.maxLevel ?? liveSnapshot?.level,
      });
      if (equipped?.error) {
        return jsonResponse(
          equipped.status || 400,
          {
            ok: false,
            error: equipped.error,
            message: equipped.message,
            requiredLevel: equipped.requiredLevel,
          },
          corsHeaders,
        );
      }
      if (sessionHooks?.applyEquipmentToRoom) {
        await sessionHooks.applyEquipmentToRoom(equipped.account.id, {
          avatarId: equipped.avatarId,
          slot: equipped.slot,
          itemId: equipped.itemId,
          equippedGear: equipped.equippedGear,
          equippedGearByAvatar: equipped.equippedGearByAvatar,
          gearEnhancementsByAvatar: equipped.gearEnhancementsByAvatar,
          inventory: equipped.inventory,
          inventoryByAvatar: equipped.inventoryByAvatar,
          characters: equipped.characters,
        });
      }
      return jsonResponse(
        200,
        {
          ok: true,
          account: equipped.account,
          avatarId: equipped.avatarId,
          slot: equipped.slot,
          itemId: equipped.itemId,
          equippedGear: equipped.equippedGear,
          equippedGearByAvatar: equipped.equippedGearByAvatar || {},
          gearEnhancementsByAvatar: equipped.gearEnhancementsByAvatar || {},
          quickSlotsByAvatar: equipped.quickSlotsByAvatar || {},
          inventory: equipped.inventory || [],
          inventoryByAvatar: equipped.inventoryByAvatar || {},
          characters: equipped.characters || equipped.account?.characters || [],
        },
        corsHeaders,
      );
    });
  }

  if (pathname === "/api/account/equipment/enhance" && method === "POST") {
    const token = extractBearerToken(headers);
    if (!token) {
      return jsonResponse(
        401,
        { ok: false, error: "UNAUTHORIZED", message: "Thiếu phiên đăng nhập." },
        corsHeaders,
      );
    }
    const body = await readJsonBody();
    if (
      body === null ||
      typeof body.avatarId !== "string" ||
      !body.avatarId ||
      typeof body.itemId !== "string" ||
      !body.itemId
    ) {
      return jsonResponse(
        400,
        { ok: false, error: "BAD_JSON", message: "Thiếu thông tin cường hoá trang bị hợp lệ." },
        corsHeaders,
      );
    }
    const found = await store.getBySessionToken({ sessionToken: token });
    if (!found?.account?.id) {
      return jsonResponse(
        401,
        { ok: false, error: "UNAUTHORIZED", message: "Phiên đăng nhập không hợp lệ." },
        corsHeaders,
      );
    }
    return withApiMutationLock(found.account.id, async () => {
      await sessionHooks?.flushAccountProfile?.(found.account.id);
      const liveSnapshot = sessionHooks?.getLiveAccountSnapshot?.(found.account.id) || null;
      const enhanced = await store.enhanceEquipment({
        sessionToken: token,
        avatarId: body.avatarId,
        itemId: body.itemId,
        characterLevelsOverride: liveSnapshot?.characterLevels,
      });
      if (enhanced?.error) {
        return jsonResponse(
          enhanced.status || 400,
          {
            ok: false,
            error: enhanced.error,
            message: enhanced.message,
            currentLevel: enhanced.currentLevel,
            nextLevel: enhanced.nextLevel,
            requiredDuplicates: enhanced.requiredDuplicates,
            spareCopies: enhanced.spareCopies,
          },
          corsHeaders,
        );
      }
      if (sessionHooks?.applyEquipmentToRoom) {
        await sessionHooks.applyEquipmentToRoom(enhanced.account.id, {
          avatarId: enhanced.avatarId,
          itemId: enhanced.itemId,
          equippedGear: enhanced.equippedGear,
          equippedGearByAvatar: enhanced.equippedGearByAvatar,
          gearEnhancementsByAvatar: enhanced.gearEnhancementsByAvatar,
          inventory: enhanced.inventory,
          inventoryByAvatar: enhanced.inventoryByAvatar,
          characters: enhanced.characters,
          reason: "equipment_enhance",
          label: enhanced.item?.name || body.itemId,
        });
      }
      return jsonResponse(
        200,
        {
          ok: true,
          account: enhanced.account,
          avatarId: enhanced.avatarId,
          itemId: enhanced.itemId,
          item: enhanced.item || null,
          previousLevel: enhanced.previousLevel ?? 0,
          enhanceLevel: enhanced.enhanceLevel ?? 0,
          consumedDuplicates: enhanced.consumedDuplicates ?? 0,
          equippedGear: enhanced.equippedGear || {},
          equippedGearByAvatar: enhanced.equippedGearByAvatar || {},
          gearEnhancementsByAvatar: enhanced.gearEnhancementsByAvatar || {},
          quickSlotsByAvatar: enhanced.quickSlotsByAvatar || {},
          inventory: enhanced.inventory || [],
          inventoryByAvatar: enhanced.inventoryByAvatar || {},
          characters: enhanced.characters || enhanced.account?.characters || [],
        },
        corsHeaders,
      );
    });
  }

  if (pathname === "/api/account/quick-slots" && method === "POST") {
    const token = extractBearerToken(headers);
    if (!token) {
      return jsonResponse(
        401,
        { ok: false, error: "UNAUTHORIZED", message: "Thiếu phiên đăng nhập." },
        corsHeaders,
      );
    }
    const body = await readJsonBody();
    if (
      body === null ||
      typeof body.avatarId !== "string" ||
      !body.avatarId ||
      !Array.isArray(body.slots) ||
      body.slots.length !== 4
    ) {
      return jsonResponse(
        400,
        { ok: false, error: "BAD_JSON", message: "Thanh dùng nhanh phải gồm đúng 4 ô hợp lệ." },
        corsHeaders,
      );
    }
    const found = await store.getBySessionToken({ sessionToken: token });
    if (!found?.account?.id) {
      return jsonResponse(
        401,
        { ok: false, error: "UNAUTHORIZED", message: "Phiên đăng nhập không hợp lệ." },
        corsHeaders,
      );
    }
    return withApiMutationLock(found.account.id, async () => {
      await sessionHooks?.flushAccountProfile?.(found.account.id);
      const updated = await store.updateQuickSlots({
        sessionToken: token,
        avatarId: body.avatarId,
        slots: body.slots,
      });
      if (updated?.error) {
        return jsonResponse(
          updated.status || 400,
          { ok: false, error: updated.error, message: updated.message },
          corsHeaders,
        );
      }
      if (sessionHooks?.applyQuickSlotsToRoom) {
        await sessionHooks.applyQuickSlotsToRoom(updated.account.id, {
          avatarId: updated.avatarId,
          quickSlots: updated.quickSlots,
          quickSlotsByAvatar: updated.quickSlotsByAvatar,
        });
      }
      return jsonResponse(
        200,
        {
          ok: true,
          account: updated.account,
          avatarId: updated.avatarId,
          quickSlots: updated.quickSlots,
          quickSlotsByAvatar: updated.quickSlotsByAvatar || {},
          characters: updated.characters || updated.account?.characters || [],
        },
        corsHeaders,
      );
    });
  }

  if (pathname === "/api/account/talents/upgrade" && method === "POST") {
    const token = extractBearerToken(headers);
    if (!token) {
      return jsonResponse(
        401,
        { ok: false, error: "UNAUTHORIZED", message: "Thiếu phiên đăng nhập." },
        corsHeaders,
      );
    }
    const body = await readJsonBody();
    if (
      body === null ||
      typeof body.avatarId !== "string" ||
      !body.avatarId ||
      typeof body.talentId !== "string" ||
      !body.talentId
    ) {
      return jsonResponse(
        400,
        { ok: false, error: "BAD_JSON", message: "Thiếu thông tin nâng cấp thiên phú hợp lệ." },
        corsHeaders,
      );
    }
    const found = await store.getBySessionToken({ sessionToken: token });
    if (!found?.account?.id) {
      return jsonResponse(
        401,
        { ok: false, error: "UNAUTHORIZED", message: "Phiên đăng nhập không hợp lệ." },
        corsHeaders,
      );
    }
    return withApiMutationLock(found.account.id, async () => {
      await sessionHooks?.flushAccountProfile?.(found.account.id);
      const liveSnapshot = sessionHooks?.getLiveAccountSnapshot?.(found.account.id) || null;
      const upgraded = await store.upgradeTalent({
        sessionToken: token,
        avatarId: body.avatarId,
        talentId: body.talentId,
        coinsOverride: liveSnapshot?.coins,
        bossKillsOverride: liveSnapshot?.bossKills,
        characterLevelsOverride: liveSnapshot?.characterLevels,
        maxLevelOverride: liveSnapshot?.maxLevel ?? liveSnapshot?.level,
      });
      if (upgraded?.error) {
        return jsonResponse(
          upgraded.status || 400,
          {
            ok: false,
            error: upgraded.error,
            message: upgraded.message,
            requiredLevel: upgraded.requiredLevel,
            costPoints: upgraded.costPoints,
            costCoins: upgraded.costCoins,
          },
          corsHeaders,
        );
      }
      if (sessionHooks?.applyTalentUpdateToRoom) {
        await sessionHooks.applyTalentUpdateToRoom(upgraded.account.id, {
          avatarId: upgraded.avatarId,
          coins: upgraded.account.coins,
          characters: upgraded.characters,
          talentsByAvatar: upgraded.talentsByAvatar,
          talentResetState: upgraded.talentResetState,
          bossKills: upgraded.bossKills,
          reason: "talent_upgrade",
          label: upgraded.talentId,
        });
      }
      return jsonResponse(
        200,
        {
          ok: true,
          account: upgraded.account,
          coins: upgraded.account.coins,
          avatarId: upgraded.avatarId,
          talentId: upgraded.talentId,
          nextRank: upgraded.nextRank,
          costPoints: upgraded.costPoints,
          costCoins: upgraded.costCoins,
          allocations: upgraded.allocations || {},
          talentsByAvatar: upgraded.talentsByAvatar || {},
          talentResetState: upgraded.talentResetState || null,
          bossKills: upgraded.bossKills ?? 0,
          talentSummary: upgraded.talentSummary,
          characters: upgraded.characters || upgraded.account?.characters || [],
        },
        corsHeaders,
      );
    });
  }

  if (pathname === "/api/account/talents/reset" && method === "POST") {
    const token = extractBearerToken(headers);
    if (!token) {
      return jsonResponse(
        401,
        { ok: false, error: "UNAUTHORIZED", message: "Thiếu phiên đăng nhập." },
        corsHeaders,
      );
    }
    const body = await readJsonBody();
    if (body === null || typeof body.avatarId !== "string" || !body.avatarId) {
      return jsonResponse(
        400,
        { ok: false, error: "BAD_JSON", message: "Thiếu mã nhân vật cần đặt lại thiên phú." },
        corsHeaders,
      );
    }
    const found = await store.getBySessionToken({ sessionToken: token });
    if (!found?.account?.id) {
      return jsonResponse(
        401,
        { ok: false, error: "UNAUTHORIZED", message: "Phiên đăng nhập không hợp lệ." },
        corsHeaders,
      );
    }
    return withApiMutationLock(found.account.id, async () => {
      const combatBlock = sessionHooks?.isPlayerInCombatOrBusy?.(found.account.id, {
        actionLabel: "đặt lại điểm thiên phú",
      });
      if (combatBlock) {
        return jsonResponse(
          409,
          {
            ok: false,
            error: combatBlock.error || "IN_COMBAT",
            message:
              combatBlock.message ||
              "Không thể đặt lại điểm thiên phú khi đang giao tranh hoặc bị khống chế.",
          },
          corsHeaders,
        );
      }
      await sessionHooks?.flushAccountProfile?.(found.account.id);
      const liveSnapshot = sessionHooks?.getLiveAccountSnapshot?.(found.account.id) || null;
      const resetResult = await store.resetTalents({
        sessionToken: token,
        avatarId: body.avatarId,
        bossKillsOverride: liveSnapshot?.bossKills,
        characterLevelsOverride: liveSnapshot?.characterLevels,
      });
      if (resetResult?.error) {
        return jsonResponse(
          resetResult.status || 400,
          {
            ok: false,
            error: resetResult.error,
            message: resetResult.message,
            resetsUsedToday: resetResult.resetsUsedToday,
            dailyResetLimit: resetResult.dailyResetLimit,
          },
          corsHeaders,
        );
      }
      if (sessionHooks?.applyTalentUpdateToRoom) {
        await sessionHooks.applyTalentUpdateToRoom(resetResult.account.id, {
          avatarId: resetResult.avatarId,
          talentsByAvatar: resetResult.talentsByAvatar,
          talentResetState: resetResult.talentResetState,
          bossKills: resetResult.bossKills,
          reason: "talent_reset",
          label: "Đặt lại điểm Thiên Phú",
        });
      }
      return jsonResponse(
        200,
        {
          ok: true,
          account: resetResult.account,
          avatarId: resetResult.avatarId,
          refundedPoints: resetResult.refundedPoints || 0,
          allocations: resetResult.allocations || {},
          talentsByAvatar: resetResult.talentsByAvatar || {},
          talentResetState: resetResult.talentResetState || null,
          bossKills: resetResult.bossKills ?? 0,
          talentSummary: resetResult.talentSummary,
          characters: resetResult.characters || resetResult.account?.characters || [],
        },
        corsHeaders,
      );
    });
  }

  return jsonResponse(404, { ok: false, error: "NOT_FOUND" }, corsHeaders);
}
