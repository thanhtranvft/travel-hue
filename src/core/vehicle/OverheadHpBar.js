import * as THREE from "three";

const BAR_CANVAS_W = 280;
const BAR_CANVAS_H = 56;

function drawHpBarCanvas(canvas, ctx, { hp = 100, maxHp = 100, ko = false } = {}) {
  const safeMax = Math.max(1, Math.round(Number(maxHp) || 100));
  const safeHp = Math.max(0, Math.min(safeMax, Math.round(Number(hp) || 0)));
  const ratio = Math.max(0, Math.min(1, safeHp / safeMax));

  ctx.clearRect?.(0, 0, BAR_CANVAS_W, BAR_CANVAS_H);

  const padX = 14;
  const padY = 12;
  const boxW = BAR_CANVAS_W - padX * 2;
  const boxH = BAR_CANVAS_H - padY * 2;
  const radius = 14;

  const fillColor =
    ratio > 0.6 ? "#15803d" : ratio > 0.28 ? "#b45309" : "#b91c1c";

  if (typeof ctx.beginPath === "function" && typeof ctx.roundRect === "function") {
    ctx.fillStyle = "rgba(8, 16, 15, 0.94)";
    ctx.beginPath();
    ctx.roundRect(padX, padY, boxW, boxH, radius);
    ctx.fill?.();

    const fillW = Math.max(0, (boxW - 6) * ratio);
    if (fillW > 0 && !ko) {
      ctx.fillStyle = fillColor;
      ctx.beginPath();
      ctx.roundRect(padX + 3, padY + 3, fillW, boxH - 6, Math.max(4, radius - 3));
      ctx.fill?.();
    } else if (ko) {
      ctx.fillStyle = "rgba(185, 28, 28, 0.65)";
      ctx.beginPath();
      ctx.roundRect(padX + 3, padY + 3, boxW - 6, boxH - 6, Math.max(4, radius - 3));
      ctx.fill?.();
    }

    ctx.lineWidth = 3;
    ctx.strokeStyle = ko ? "#ff8b80" : "rgba(255, 240, 200, 0.78)";
    ctx.beginPath();
    ctx.roundRect(padX, padY, boxW, boxH, radius);
    ctx.stroke?.();
  } else {
    ctx.fillStyle = "rgba(8, 16, 15, 0.94)";
    ctx.fillRect?.(padX, padY, boxW, boxH);
    if (!ko && ratio > 0) {
      ctx.fillStyle = fillColor;
      ctx.fillRect?.(padX + 3, padY + 3, (boxW - 6) * ratio, boxH - 6);
    }
  }

  const label = ko ? "CHOÁNG" : `${safeHp}/${safeMax}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "bold 18px sans-serif";
  ctx.lineWidth = 4.5;
  ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(4, 10, 9, 0.95)";
  ctx.strokeText?.(label, BAR_CANVAS_W / 2, BAR_CANVAS_H / 2 + 0.5);
  ctx.fillStyle = "#ffffff";
  ctx.fillText?.(label, BAR_CANVAS_W / 2, BAR_CANVAS_H / 2 + 0.5);
}

export function attachOverheadHpBar(bike, { isRemote = false } = {}) {
  if (!bike || bike.hpBar) return bike?.hpBar || null;
  if (typeof document === "undefined") return null;

  const canvas = document.createElement("canvas");
  if (!canvas || typeof canvas.getContext !== "function") return null;
  canvas.width = BAR_CANVAS_W;
  canvas.height = BAR_CANVAS_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  drawHpBarCanvas(canvas, ctx, { hp: 100, maxHp: 100, ko: false });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
    }),
  );
  sprite.name = "overhead-hp-bar";
  sprite.scale.set(1.04, 0.21, 1);
  sprite.visible = false;

  const host = bike.rider || bike;
  host.add(sprite);

  bike.hpBar = {
    sprite,
    canvas,
    ctx,
    texture,
    isRemote: Boolean(isRemote),
    lastHp: 100,
    lastMaxHp: 100,
    lastKo: false,
  };
  syncOverheadHpBarPosition(bike);
  return bike.hpBar;
}

export function syncOverheadHpBarPosition(bike) {
  if (!bike?.hpBar?.sprite) return;
  const bar = bike.hpBar;
  const actorPos = bike.rig?.actor?.position;
  const ox = actorPos ? actorPos.x : 0;
  const oy = actorPos ? actorPos.y : 0;
  const oz = actorPos ? actorPos.z : 0;
  const yOffset = bar.isRemote || bike.identityTag ? 0.16 : 0.2;
  bar.sprite.position.set(ox, oy + (bike.headTopY || 1.46) + yOffset, oz);
}

export function updateOverheadHpBar(
  bike,
  { hp = 100, maxHp = 100, ko = false, isRemote = false, hideWhenFull = false } = {},
) {
  if (!bike) return false;
  const safeMax = Math.max(1, Math.round(Number(maxHp) || 100));
  const safeHp = Math.max(0, Math.min(safeMax, Math.round(Number(hp ?? safeMax) || 0)));
  const isKo = Boolean(ko) || safeHp <= 0;
  const shouldShow = hideWhenFull ? isKo || safeHp < safeMax : true;

  if (!bike.hpBar) {
    if (!shouldShow) return false;
    const created = attachOverheadHpBar(bike, { isRemote });
    if (!created) return false;
  }

  const bar = bike.hpBar;
  bar.sprite.visible = shouldShow;
  if (!shouldShow) return false;

  syncOverheadHpBarPosition(bike);
  if (
    bar.lastHp !== safeHp ||
    bar.lastMaxHp !== safeMax ||
    bar.lastKo !== isKo
  ) {
    drawHpBarCanvas(bar.canvas, bar.ctx, { hp: safeHp, maxHp: safeMax, ko: isKo });
    bar.texture.needsUpdate = true;
    bar.lastHp = safeHp;
    bar.lastMaxHp = safeMax;
    bar.lastKo = isKo;
  }
  return true;
}

const MOB_CANVAS_W = 256;
const MOB_CANVAS_H = 76;

function computeMonsterTitleFontSize(ctx, title, isBoss) {
  let fontSize = isBoss ? 15 : 14;
  if (typeof ctx.measureText === "function") {
    ctx.font = `bold ${fontSize}px sans-serif`;
    while ((ctx.measureText(title)?.width || 0) > MOB_CANVAS_W - 36 && fontSize > 9) {
      ctx.font = `bold ${--fontSize}px sans-serif`;
    }
  }
  return fontSize;
}

function drawMonsterOverheadCanvas(
  canvas,
  ctx,
  {
    name = "Quái",
    level = 1,
    hp = 100,
    maxHp = 100,
    isBoss = false,
    telegraphing = false,
    title = null,
    titleFontSize = null,
    redrawHeader = true,
  } = {},
) {
  const safeMax = Math.max(1, Math.round(Number(maxHp) || 100));
  const safeHp = Math.max(0, Math.min(safeMax, Math.round(Number(hp) || 0)));
  const ratio = Math.max(0, Math.min(1, safeHp / safeMax));
  const resolvedTitle =
    title || (isBoss ? `👑 ${name} · Lv.${level}` : `${name} · Lv.${level}`);

  if (redrawHeader) {
    ctx.clearRect?.(0, 0, MOB_CANVAS_W, MOB_CANVAS_H);

    // Name pill
    if (typeof ctx.beginPath === "function" && typeof ctx.roundRect === "function") {
      ctx.fillStyle = isBoss
        ? telegraphing
          ? "rgba(92, 16, 16, 0.94)"
          : "rgba(42, 18, 14, 0.92)"
        : "rgba(18, 28, 30, 0.88)";
      ctx.beginPath();
      ctx.roundRect(10, 4, MOB_CANVAS_W - 20, 30, 12);
      ctx.fill?.();
      ctx.lineWidth = isBoss ? 2.5 : 1.6;
      ctx.strokeStyle = isBoss ? "#ffd24a" : "rgba(255, 195, 120, 0.72)";
      ctx.stroke?.();
    } else {
      ctx.fillStyle = isBoss ? "#401812" : "#162426";
      ctx.fillRect?.(10, 4, MOB_CANVAS_W - 20, 30);
    }

    ctx.fillStyle = isBoss ? "#ffe89e" : "#fff4de";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const fontSize =
      titleFontSize || computeMonsterTitleFontSize(ctx, resolvedTitle, isBoss);
    ctx.font = `bold ${fontSize}px sans-serif`;
    ctx.fillText?.(resolvedTitle, MOB_CANVAS_W / 2, 19);
  } else {
    ctx.clearRect?.(0, 37, MOB_CANVAS_W, MOB_CANVAS_H - 37);
  }

  // HP track
  const barX = 20;
  const barY = 40;
  const barW = MOB_CANVAS_W - 40;
  const barH = 24;
  const radius = 10;
  if (typeof ctx.beginPath === "function" && typeof ctx.roundRect === "function") {
    ctx.fillStyle = "rgba(14, 16, 20, 0.92)";
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, barH, radius);
    ctx.fill?.();

    const fillW = Math.max(0, (barW - 4) * ratio);
    if (fillW > 0) {
      ctx.fillStyle = isBoss
        ? ratio > 0.35
          ? "#e8483c"
          : "#ff8c2e"
        : ratio > 0.5
          ? "#f06a44"
          : "#e03d3d";
      ctx.beginPath();
      ctx.roundRect(barX + 2, barY + 2, fillW, barH - 4, Math.max(3, radius - 2));
      ctx.fill?.();
    }

    ctx.lineWidth = isBoss ? 2.2 : 1.6;
    ctx.strokeStyle = isBoss ? "#ffd24a" : "rgba(255, 224, 180, 0.68)";
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, barH, radius);
    ctx.stroke?.();
  } else {
    ctx.fillStyle = "#121418";
    ctx.fillRect?.(barX, barY, barW, barH);
    if (ratio > 0) {
      ctx.fillStyle = isBoss ? "#e8483c" : "#f06a44";
      ctx.fillRect?.(barX + 2, barY + 2, (barW - 4) * ratio, barH - 4);
    }
  }

  const hpLabel = safeHp <= 0 ? "ĐÃ HẠ" : `${safeHp}/${safeMax}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "bold 13px sans-serif";
  ctx.lineWidth = 3;
  ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(6, 10, 12, 0.95)";
  ctx.strokeText?.(hpLabel, MOB_CANVAS_W / 2, barY + barH / 2 + 1);
  ctx.fillStyle = "#ffffff";
  ctx.fillText?.(hpLabel, MOB_CANVAS_W / 2, barY + barH / 2 + 1);
}

export function createMonsterOverheadBar({
  name = "Quái",
  level = 1,
  hp = 100,
  maxHp = 100,
  isBoss = false,
} = {}) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  if (!canvas || typeof canvas.getContext !== "function") return null;
  canvas.width = MOB_CANVAS_W;
  canvas.height = MOB_CANVAS_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const title = isBoss ? `👑 ${name} · Lv.${level}` : `${name} · Lv.${level}`;
  const titleFontSize = computeMonsterTitleFontSize(ctx, title, Boolean(isBoss));
  drawMonsterOverheadCanvas(canvas, ctx, {
    name,
    level,
    hp,
    maxHp,
    isBoss,
    title,
    titleFontSize,
    redrawHeader: true,
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
    }),
  );
  sprite.name = isBoss ? "boss-overhead-bar" : "monster-overhead-bar";
  sprite.scale.set(isBoss ? 2.45 : 1.38, isBoss ? 0.74 : 0.42, 1);

  return {
    sprite,
    canvas,
    ctx,
    texture,
    name,
    level,
    title,
    titleFontSize,
    isBoss: Boolean(isBoss),
    lastHp: Math.round(Number(hp) || 0),
    lastMaxHp: Math.max(1, Math.round(Number(maxHp) || 100)),
    lastTelegraph: false,
    lastDrawAt: 0,
  };
}

export function updateMonsterOverheadBar(
  bar,
  { hp = 100, maxHp = 100, telegraphing = false } = {},
) {
  if (!bar) return false;
  const safeMax = Math.max(1, Math.round(Number(maxHp) || 100));
  const safeHp = Math.max(0, Math.min(safeMax, Math.round(Number(hp) || 0)));
  const isTelegraph = Boolean(telegraphing);
  if (
    bar.lastHp === safeHp &&
    bar.lastMaxHp === safeMax &&
    bar.lastTelegraph === isTelegraph
  ) {
    return false;
  }
  const now = Date.now();
  const telegraphChanged = bar.lastTelegraph !== isTelegraph;
  if (
    bar.lastDrawAt > 0 &&
    now - bar.lastDrawAt < 90 &&
    safeHp > 0 &&
    safeHp < safeMax &&
    !telegraphChanged
  ) {
    return false;
  }
  drawMonsterOverheadCanvas(bar.canvas, bar.ctx, {
    name: bar.name,
    level: bar.level,
    hp: safeHp,
    maxHp: safeMax,
    isBoss: bar.isBoss,
    telegraphing: isTelegraph,
    title: bar.title,
    titleFontSize: bar.titleFontSize,
    redrawHeader: telegraphChanged,
  });
  bar.texture.needsUpdate = true;
  bar.lastHp = safeHp;
  bar.lastMaxHp = safeMax;
  bar.lastTelegraph = isTelegraph;
  bar.lastDrawAt = now;
  return true;
}

export function disposeMonsterOverheadBar(bar) {
  if (!bar) return;
  bar.sprite?.removeFromParent?.();
  bar.sprite?.material?.dispose?.();
  bar.texture?.dispose?.();
}

export function disposeOverheadHpBar(bike) {
  if (!bike?.hpBar) return;
  const { sprite, texture } = bike.hpBar;
  sprite?.removeFromParent?.();
  sprite?.material?.dispose?.();
  texture?.dispose?.();
  bike.hpBar = null;
}
