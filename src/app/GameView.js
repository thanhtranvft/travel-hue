import { unproject } from "../core/shared/geography/geometry.js";
import { geoDistricts as districts } from "../modules/areas/AreaModel.js";
import { AVATAR_CATALOG } from "../core/network/protocol.js";
import { CITY, BRIDGE } from "../core/world/cityLayout.js";
import { formatPlayerCoords } from "../core/world/minimap.js";

const STANCE_LABELS = {
  idle: "Đang đứng · Vẫy tay",
  walk: "Đang đi bộ",
  run: "Đang chạy bộ",
  bike: "Đang đạp xe",
  fish: "Đang ngồi câu cá",
  boat: "Đang đạp vịt trên sông",
  cruise: "Đang nghe Hò Đối Đáp trên thuyền rồng",
  cafe: "Đang ngồi uống cà phê · Thưởng thơ Huế",
  snack: "Đang thưởng thức ẩm thực sông Hương",
  ride: "Đang chơi trò chơi · Trung tâm Thanh Thiếu Nhi",
};

export class GameView {
  constructor() {
    this.map = document.querySelector("#minimap").getContext("2d");
    this.hud = {
      brandTitle: document.querySelector("#brand-area-title"),
      district: document.querySelector("#destination"),
      speed: document.querySelector("#speed"),
      distance: document.querySelector("#distance"),
      progress: document.querySelector("#progress"),
      mode: document.querySelector("#mode-label"),
      auto: document.querySelector("#autopilot"),
      transport: document.querySelector("#transport-toggle"),
      touchTransport: document.querySelector("#touch-transport"),
      avatarBtn: document.querySelector("#avatar-toggle"),
      card: document.querySelector("#landmark-card"),
      mapArea: document.querySelector("#map-area-title"),
      mapCoords: document.querySelector("#map-coords"),
      mapLocalCoords: document.querySelector("#map-local-coords"),
      osmLink: document.querySelector("#open-osm"),
      charmBar: document.querySelector("#charm-bar"),
      boostBanner: document.querySelector("#boost-banner"),
      charmToast: document.querySelector("#charm-toast"),
      speedVignette: document.querySelector("#speed-vignette"),
    };
    this.activeLandmarkKey = null;
    this.lastShownLandmarkKey = null;
    this.landmarkDismissAt = 0;
  }
  resetLandmarkNotice() {
    this.activeLandmarkKey = null;
    this.lastShownLandmarkKey = null;
    this.landmarkDismissAt = 0;
    this.hud.card?.classList.remove("visible");
  }
  syncMode(game) {
    const isBike = game.bike.transportMode === "bike";
    const jumpButton=document.querySelector("#touch-jump");
    if(jumpButton)jumpButton.hidden=isBike || Boolean(game.riverActivities?.isActive?.()) || Boolean(game.cafeLounge?.isActive?.()) || Boolean(game.snackStalls?.isActive?.()) || Boolean(game.youthRides?.isActive?.());
    const stanceText = STANCE_LABELS[game.bike.stance] || "Đi bộ tự do";
    if (game.hud.mode) {
      game.hud.mode.textContent = stanceText;
    }
    if (game.hud.auto) {
      game.hud.auto.classList.toggle("active", Boolean(game.auto));
      game.hud.auto.setAttribute("aria-pressed", String(Boolean(game.auto)));
    }
    if (game.hud.transport) {
      game.hud.transport.textContent = isBike ? "🚲 Đạp xe" : "🚶 Đi bộ";
      game.hud.transport.classList.toggle("active", isBike);
      game.hud.transport.setAttribute("aria-pressed", String(isBike));
    }
    if (game.hud.touchTransport) {
      game.hud.touchTransport.textContent = isBike ? "🚶" : "🚲";
      game.hud.touchTransport.setAttribute(
        "aria-label",
        isBike ? "Chuyển sang đi bộ" : "Chuyển sang đạp xe đạp",
      );
      game.hud.touchTransport.classList.toggle("active", isBike);
    }
    if (game.hud.avatarBtn) {
      const meta = AVATAR_CATALOG.find((a) => a.id === game.bike.avatarId);
      if (meta) game.hud.avatarBtn.textContent = `🎭 ${meta.label}`;
    }
  }
  updateHud(game) {
    const coords = formatPlayerCoords(game.bike.position, unproject);
    if (game.hud.osmLink) {
      game.hud.osmLink.href = `https://www.openstreetmap.org/#map=18/${coords.lat.toFixed(7)}/${coords.lon.toFixed(7)}`;
    }
    if (game.hud.mapArea) {
      game.hud.mapArea.textContent = game.district.title;
    }
    if (game.hud.mapCoords) {
      game.hud.mapCoords.textContent = coords.gpsText;
    }
    if (game.hud.mapLocalCoords) {
      game.hud.mapLocalCoords.textContent = coords.localText;
    }
    if (game.hud.brandTitle && game.district?.title) {
      game.hud.brandTitle.textContent = game.district.title;
    }
    if (game.hud.district) {
      game.hud.district.textContent = game.district.title;
    }
    if (game.hud.speed) {
      game.hud.speed.textContent = Math.round(
        Math.abs(game.bike.motion.speed) * 3.6,
      );
    }
    if (game.hud.mode) {
      game.hud.mode.textContent =
        STANCE_LABELS[game.bike.stance] || "Đi bộ tự do";
    }
    if (game.hud.distance) {
      game.hud.distance.textContent =
        STANCE_LABELS[game.bike.stance] || "Tự do khám phá";
    }
    if (game.hud.progress) {
      game.hud.progress.style.width = `${game.completed ? 100 : (game.routeU || 0) * 100}%`;
    }
    const soundLocation = document.querySelector("#sound-location");
    if (soundLocation)
      soundLocation.textContent =
        game.audio.dragonCruiseMode && game.audio.activeCaHueBoat?.song
          ? `🐉 Thuyền rồng: ${game.audio.activeCaHueBoat.song.shortTitle}`
          : game.audio.cafeMode
            ? `☕ ${game.audio.activeCafeSpot?.title || "Nhạc quán Cà phê Huế"}`
            : game.audio.youthParkMode
              ? "🎡 Nhạc Thiếu nhi rộn rã · Trung tâm Thanh Thiếu Nhi"
              : game.audio.venueLevel > 0.07
                ? `Nhạc ven quán · ${game.audio.nearbyVenue.title}`
                : game.audio.caHueLevel > 0.03 && game.audio.activeCaHueBoat?.song
                  ? `🚤 Ca Huế: ${game.audio.activeCaHueBoat.song.shortTitle}`
                  : "Giai điệu bên sông Hương";
    let near = null,
      distance = Infinity;
    for (const lm of game.world.landmarks.values()) {
      const d = Math.hypot(
        lm.position.x - game.bike.position.x,
        lm.position.z - game.bike.position.z,
      );
      if (d < distance && d < lm.radius) {
        distance = d;
        near = lm;
      }
    }
    const nearKey = near ? near.id || near.title : null;
    const cultureOnDemand = Boolean(document.body?.dataset?.tagStage);
    const cultureOpen =
      cultureOnDemand &&
      Boolean(document.body?.classList?.contains?.("tag-culture-open"));
    const cultureButton = document.querySelector("#tc-culture-toggle");
    if (cultureButton) {
      cultureButton.disabled = !near;
      cultureButton.title = near
        ? near.title
        : "Đến gần địa danh để đọc giới thiệu";
    }
    const now = Date.now();
    if (near && nearKey) {
      if (nearKey !== this.lastShownLandmarkKey) {
        this.activeLandmarkKey = nearKey;
        this.lastShownLandmarkKey = nearKey;
        this.landmarkDismissAt = now + 4200;
        game.hud.card.querySelector("h2").textContent = near.title;
        game.hud.card.querySelector("p").textContent = near.description;
        game.hud.card.classList[
          !cultureOnDemand || cultureOpen ? "add" : "remove"
        ]("visible");
      } else if (now >= this.landmarkDismissAt) {
        game.hud.card.classList.remove("visible");
      }
      if (cultureOnDemand) {
        game.hud.card.classList[cultureOpen ? "add" : "remove"]("visible");
      }
    } else {
      this.activeLandmarkKey = null;
      this.lastShownLandmarkKey = null;
      this.landmarkDismissAt = 0;
      game.hud.card.classList.remove("visible");
    }
    this.updateCharmHud(game);
  }
  updateCharmHud(game) {
    const summary = game.charms?.getSummary?.();
    if (!summary) return;
    const { inventory, activeBoost, refreshNoticeActive } = summary;
    const bar = game.hud.charmBar;
    if (bar) {
      bar.querySelectorAll("[data-tier]").forEach((btn) => {
        const tier = btn.dataset.tier;
        const count = inventory[tier] || 0;
        const isActive =
          activeBoost?.tier === tier && activeBoost.remainingMs > 0;
        btn.classList.toggle("has-item", count > 0);
        btn.classList.toggle("active", isActive);
        btn.disabled = count <= 0;
        btn.setAttribute("aria-disabled", String(count <= 0));
        const countEl = btn.querySelector(".charm-count");
        if (countEl) countEl.textContent = count > 0 ? String(count) : "0";
        const arc = btn.querySelector(".charm-arc");
        if (arc) {
          const circumference = 125.66;
          arc.style.strokeDashoffset = isActive
            ? String(circumference * (1 - activeBoost.progress))
            : String(circumference);
        }
      });
    }
    const banner = game.hud.boostBanner;
    if (banner) {
      if (activeBoost && activeBoost.remainingMs > 0) {
        banner.hidden = false;
        banner.dataset.tier = activeBoost.tier;
        const label = banner.querySelector(".boost-label");
        const fill = banner.querySelector(".boost-fill");
        if (label) {
          label.textContent = `⚡ +${activeBoost.percent}% TỐC ĐỘ · ${(activeBoost.remainingMs / 1000).toFixed(1)}s`;
        }
        if (fill) {
          fill.style.width = `${Math.round(activeBoost.progress * 100)}%`;
        }
      } else {
        banner.hidden = true;
      }
    }
    if (game.hud.charmToast) {
      game.hud.charmToast.hidden = !refreshNoticeActive;
    }
    if (game.hud.speedVignette) {
      const speed = Math.abs(game.bike?.motion?.speed || 0);
      const boosted = Boolean(
        activeBoost && activeBoost.remainingMs > 0 && speed > 1.2,
      );
      game.hud.speedVignette.dataset.tier = activeBoost?.tier || "10";
      game.hud.speedVignette.style.opacity = boosted
        ? String(Math.min(0.85, 0.25 + (speed / 18) * 0.6))
        : "0";
    }
  }
  drawMap(game) {
    if (
      typeof document !== "undefined" &&
      document.querySelector("#map-panel")?.hidden
    ) {
      return;
    }
    if (game.world.drawMap) {
      const remotePlayers = game.online?.avatars?.entries
        ? [...game.online.avatars.entries.values()]
            .filter(
              (entry) =>
                entry.target?.connected &&
                entry.target.region === game.district?.id,
            )
            .map((entry) => ({
              x: entry.bike.position.x,
              z: entry.bike.position.z,
              color: entry.target.color,
              name: entry.target.name,
            }))
        : [];
      game.world.drawMap(
        game.map,
        game.bike,
        districts,
        game.district.id,
        game.traffic.actors,
        {
          remotePlayers,
          charms: game.charms?.charms || [],
        },
      );
      return;
    }
    const ctx = game.map,
      w = 240,
      h = 170,
      toX = (x) => ((x + 85) / 125) * w,
      toY = (z) => ((z + 82) / 145) * h;
    ctx.fillStyle = "#102420";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#326d78";
    ctx.fillRect(
      0,
      toY(-CITY.riverHalfWidth),
      w,
      toY(CITY.riverHalfWidth) - toY(-CITY.riverHalfWidth),
    );
    ctx.strokeStyle = "#829183";
    ctx.lineWidth = (CITY.roadWidth / 145) * h;
    for (const z of [-CITY.roadCenter, CITY.roadCenter]) {
      ctx.beginPath();
      ctx.moveTo(0, toY(z));
      ctx.lineTo(w, toY(z));
      ctx.stroke();
    }
    ctx.lineWidth = (BRIDGE.width / 125) * w;
    ctx.beginPath();
    ctx.moveTo(toX(BRIDGE.x), toY(-34));
    ctx.lineTo(toX(BRIDGE.x), toY(34));
    ctx.stroke();
    ctx.lineWidth = 2;
    for (const district of districts) {
      ctx.strokeStyle =
        district.id === game.district.id ? district.color : "#4a6257";
      ctx.beginPath();
      district.path.forEach(([x, z], i) =>
        i ? ctx.lineTo(toX(x), toY(z)) : ctx.moveTo(toX(x), toY(z)),
      );
      ctx.stroke();
      ctx.fillStyle = district.color;
      ctx.beginPath();
      ctx.arc(toX(district.spawn.x), toY(district.spawn.z), 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.save();
    ctx.translate(toX(game.bike.position.x), toY(game.bike.position.z));
    ctx.rotate(-game.bike.motion.heading);
    ctx.fillStyle = "#fff0bb";
    ctx.beginPath();
    ctx.moveTo(0, 7);
    ctx.lineTo(-4, -4);
    ctx.lineTo(0, -2);
    ctx.lineTo(4, -4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    for (const actor of game.traffic.actors) {
      ctx.fillStyle = actor.type === "pedestrian" ? "#a6c6a0" : "#e7a184";
      ctx.fillRect(
        toX(actor.mesh.position.x) - 1,
        toY(actor.mesh.position.z) - 1,
        2,
        2,
      );
    }
  }
}
