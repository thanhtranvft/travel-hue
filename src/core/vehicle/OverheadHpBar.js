import * as THREE from "three";

const BAR_CANVAS_W = 256;
const BAR_CANVAS_H = 48;

function drawHpBarCanvas(canvas, ctx, { hp = 100, maxHp = 100, ko = false } = {}) {
  const safeMax = Math.max(1, Math.round(Number(maxHp) || 100));
  const safeHp = Math.max(0, Math.min(safeMax, Math.round(Number(hp) || 0)));
  const ratio = Math.max(0, Math.min(1, safeHp / safeMax));

  ctx.clearRect?.(0, 0, BAR_CANVAS_W, BAR_CANVAS_H);

  const padX = 14;
  const padY = 12;
  const boxW = BAR_CANVAS_W - padX * 2;
  const boxH = BAR_CANVAS_H - padY * 2;
  const radius = 12;

  if (typeof ctx.beginPath === "function" && typeof ctx.roundRect === "function") {
    ctx.fillStyle = "rgba(10, 24, 21, 0.88)";
    ctx.beginPath();
    ctx.roundRect(padX, padY, boxW, boxH, radius);
    ctx.fill?.();

    const fillW = Math.max(0, (boxW - 6) * ratio);
    if (fillW > 0 && !ko) {
      ctx.fillStyle =
        ratio > 0.6 ? "#4be38e" : ratio > 0.28 ? "#f5c44c" : "#f25f5c";
      ctx.beginPath();
      ctx.roundRect(padX + 3, padY + 3, fillW, boxH - 6, Math.max(4, radius - 3));
      ctx.fill?.();
    } else if (ko) {
      ctx.fillStyle = "rgba(214, 62, 62, 0.45)";
      ctx.beginPath();
      ctx.roundRect(padX + 3, padY + 3, boxW - 6, boxH - 6, Math.max(4, radius - 3));
      ctx.fill?.();
    }

    ctx.lineWidth = 3;
    ctx.strokeStyle = ko ? "#ff8b80" : "rgba(255, 240, 200, 0.62)";
    ctx.beginPath();
    ctx.roundRect(padX, padY, boxW, boxH, radius);
    ctx.stroke?.();
  } else {
    ctx.fillStyle = "rgba(10, 24, 21, 0.88)";
    ctx.fillRect?.(padX, padY, boxW, boxH);
    if (!ko && ratio > 0) {
      ctx.fillStyle = ratio > 0.6 ? "#4be38e" : ratio > 0.28 ? "#f5c44c" : "#f25f5c";
      ctx.fillRect?.(padX + 3, padY + 3, (boxW - 6) * ratio, boxH - 6);
    }
  }

  ctx.fillStyle = "#fff9ec";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "bold 15px sans-serif";
  ctx.fillText?.(
    ko ? "CHOÁNG" : `${safeHp}/${safeMax}`,
    BAR_CANVAS_W / 2,
    BAR_CANVAS_H / 2 + 0.5,
  );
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
  sprite.scale.set(0.92, 0.18, 1);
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
  const yOffset = bar.isRemote || bike.identityTag ? 0.14 : 0.22;
  bar.sprite.position.set(ox, oy + (bike.headTopY || 1.46) + yOffset, oz);
}

export function updateOverheadHpBar(
  bike,
  { hp = 100, maxHp = 100, ko = false, isRemote = false } = {},
) {
  if (!bike) return false;
  const safeMax = Math.max(1, Math.round(Number(maxHp) || 100));
  const safeHp = Math.max(0, Math.min(safeMax, Math.round(Number(hp ?? safeMax) || 0)));
  const isKo = Boolean(ko) || safeHp <= 0;
  const injured = isKo || safeHp < safeMax;

  if (!bike.hpBar) {
    if (!injured) return false;
    const created = attachOverheadHpBar(bike, { isRemote });
    if (!created) return false;
  }

  const bar = bike.hpBar;
  bar.sprite.visible = injured;
  if (!injured) return false;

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

export function disposeOverheadHpBar(bike) {
  if (!bike?.hpBar) return;
  const { sprite, texture } = bike.hpBar;
  sprite?.removeFromParent?.();
  sprite?.material?.dispose?.();
  texture?.dispose?.();
  bike.hpBar = null;
}
