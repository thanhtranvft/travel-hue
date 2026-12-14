import { unproject } from "../core/shared/geography/geometry.js";
import { geoDistricts as districts } from "../modules/areas/AreaModel.js";
import { AVATAR_CATALOG } from "../core/network/protocol.js";
import { CITY, BRIDGE } from "../core/world/cityLayout.js";
import { formatPlayerCoords } from "../core/world/minimap.js";
import { skillGlyphForFx } from "../ui/SkillPanelUI.js";
import { renderItemIconSvg } from "../ui/itemIconsSvg.js";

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
const combatLabel = game => {
  const p=game.bike.combatPose;
  return p?.kind==='attack'?`Đánh thường · Nhịp ${p.combo}/3`
    :p?.kind==='dodge'?'Đang lướt né':p?.kind==='hit'?'Vừa trúng đòn'
    :p?.kind==='ko'?'Đang hồi phục':null;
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
      quickFeedback: document.querySelector("#quick-feedback-pill"),
      boostBanner: document.querySelector("#boost-banner"),
      charmToast: document.querySelector("#charm-toast"),
      speedVignette: document.querySelector("#speed-vignette"),
      skillBar: document.querySelector("#skill-bar"),
      skillFeedback: document.querySelector("#skill-feedback-pill"),
    };
    this._dom = {};
    this._cardTitleEl = null;
    this._cardDescEl = null;
    this.activeLandmarkKey = null;
    this.lastShownLandmarkKey = null;
    this.landmarkDismissAt = 0;
  }
  _q(sel) {
    if (typeof document === "undefined" || typeof document.querySelector !== "function") {
      return null;
    }
    let el = this._dom[sel];
    if (!el || el.isConnected === false) {
      el = document.querySelector(sel);
      if (el) this._dom[sel] = el;
    }
    return el || null;
  }
  _setText(el, value) {
    if (!el) return;
    const next = String(value ?? "");
    if (el.textContent !== next) el.textContent = next;
  }
  _setAttr(el, name, value) {
    if (!el || typeof el.setAttribute !== "function") return;
    const next = String(value ?? "");
    if (typeof el.getAttribute === "function" && el.getAttribute(name) === next) return;
    el.setAttribute(name, next);
  }
  resetLandmarkNotice() {
    this.activeLandmarkKey = null;
    this.lastShownLandmarkKey = null;
    this.landmarkDismissAt = 0;
    this.hud.card?.classList.remove("visible");
  }
  syncMode(game) {
    const isBike = game.bike.transportMode === "bike";
    const jumpButton = this._q("#touch-jump");
    if (jumpButton) {
      const nextHidden =
        isBike ||
        Boolean(game.autoCombat?.enabled) ||
        Boolean(game.riverActivities?.isActive?.()) ||
        Boolean(game.cafeLounge?.isActive?.()) ||
        Boolean(game.snackStalls?.isActive?.()) ||
        Boolean(game.youthRides?.isActive?.()) ||
        Boolean(game.binoculars?.isActive?.());
      if (jumpButton.hidden !== nextHidden) jumpButton.hidden = nextHidden;
    }
    const stanceText = game.binoculars?.isActive?.()
      ? "Ngắm ống nhòm Bến Me"
      : combatLabel(game) || STANCE_LABELS[game.bike.stance] || "Đi bộ tự do";
    if (game.hud.mode) {
      this._setText(game.hud.mode, stanceText);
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
    game.onBossHudSync?.();
  }
  updateHud(game) {
    const coords = formatPlayerCoords(game.bike.position, unproject);
    if (game.hud.osmLink) {
      const osmHref = `https://www.openstreetmap.org/#map=18/${coords.lat.toFixed(7)}/${coords.lon.toFixed(7)}`;
      if (game.hud.osmLink.href !== osmHref) {
        game.hud.osmLink.href = osmHref;
      }
    }
    this._setText(game.hud.mapArea, game.district.title);
    this._setText(game.hud.mapCoords, coords.gpsText);
    this._setText(game.hud.mapLocalCoords, coords.localText);
    if (game.district?.title) {
      this._setText(game.hud.brandTitle, game.district.title);
    }
    this._setText(game.hud.district, game.district.title);
    this._setText(
      game.hud.speed,
      Math.round(Math.abs(game.bike.motion.speed) * 3.6),
    );
    const stanceLabel = combatLabel(game) || STANCE_LABELS[game.bike.stance];
    this._setText(game.hud.mode, stanceLabel || "Đi bộ tự do");
    this._setText(game.hud.distance, stanceLabel || "Tự do khám phá");
    if (game.hud.progress) {
      const pct = `${game.completed ? 100 : (game.routeU || 0) * 100}%`;
      if (game.hud.progress.style.width !== pct) {
        game.hud.progress.style.width = pct;
      }
    }
    game.onBossHudSync?.();
    const soundLocation = this._q("#sound-location");
    if (soundLocation) {
      const soundText =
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
      this._setText(soundLocation, soundText);
    }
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
    const cultureButton = this._q("#tc-culture-toggle");
    if (cultureButton) {
      const nextDisabled = !near;
      if (cultureButton.disabled !== nextDisabled) cultureButton.disabled = nextDisabled;
      const nextTitle = near
        ? near.title
        : "Đến gần địa danh để đọc giới thiệu";
      if (cultureButton.title !== nextTitle) cultureButton.title = nextTitle;
    }
    const now = Date.now();
    if (near && nearKey) {
      if (!game.online || game.online.canMove) {
        game.onLandmarkVisited?.(near);
      }
      if (nearKey !== this.lastShownLandmarkKey) {
        this.activeLandmarkKey = nearKey;
        this.lastShownLandmarkKey = nearKey;
        this.landmarkDismissAt = now + 4200;
        const h2 = this._cardTitleEl || (this._cardTitleEl = game.hud.card.querySelector("h2"));
        const pEl = this._cardDescEl || (this._cardDescEl = game.hud.card.querySelector("p"));
        if (h2) h2.textContent = near.title;
        if (pEl) pEl.textContent = near.description;
        game.hud.card.classList[
          !cultureOnDemand || cultureOpen ? "add" : "remove"
        ]("visible");
      } else if (now >= this.landmarkDismissAt) {
        game.hud.card.classList.remove("visible");
      }
      if (cultureOnDemand) {
        game.hud.card.classList[cultureOpen ? "add" : "remove"]("visible");
      }
    } else if (this.activeLandmarkKey !== null || this.lastShownLandmarkKey !== null) {
      this.activeLandmarkKey = null;
      this.lastShownLandmarkKey = null;
      this.landmarkDismissAt = 0;
      game.hud.card.classList.remove("visible");
    }
    this.updateCharmHud(game);
    this.updateSkillHud(game);
    this.updateCombatHpHud(game);
  }
  updateCombatHpHud(game) {
    if (typeof document === "undefined") return;
    const summary = game.combatStats?.getHudSummary?.();
    if (!summary) return;
    const badge = this._q("#player-hud-badge");
    const hpTrack = this._q(".player-hp-track");
    const hpFill = this._q("#current-user-hp-fill");
    const hpText = this._q("#current-user-hp-text");
    if (badge) {
      badge.classList?.toggle?.("is-ko", Boolean(summary.ko));
    }
    if (hpTrack) {
      const nextMax = String(summary.maxHp);
      const nextVal = String(summary.hp);
      if (hpTrack.getAttribute("aria-valuemax") !== nextMax) {
        hpTrack.setAttribute("aria-valuemax", nextMax);
      }
      if (hpTrack.getAttribute("aria-valuenow") !== nextVal) {
        hpTrack.setAttribute("aria-valuenow", nextVal);
      }
    }
    if (hpFill?.style) {
      const pct = `${summary.hpPct}%`;
      if (hpFill.style.width !== pct) {
        hpFill.style.width = pct;
      }
    }
    if (hpText) {
      this._setText(
        hpText,
        summary.ko ? "CHOÁNG" : `${summary.hp}/${summary.maxHp} HP`,
      );
    }
  }
  updateSkillHud(game) {
    const bar = game.hud?.skillBar;
    const summary = game.skills?.getHudSummary?.();
    if (!bar || !summary || typeof bar.querySelector !== "function") return;

    const passiveRefs = (bar._passiveRefs ??= (() => {
      const btn = bar.querySelector("[data-skill-passive]");
      return {
        btn,
        name: btn?.querySelector("[data-skill-passive-name]") || null,
        rank: btn?.querySelector("[data-skill-passive-rank]") || null,
      };
    })());
    const passiveBtn = passiveRefs.btn;
    if (passiveBtn) {
      passiveBtn.classList?.toggle?.("is-active", Boolean(summary.passive?.active));
      this._setText(passiveRefs.name, summary.passive?.shortLabel || summary.passive?.name || "Bị động");
      this._setText(passiveRefs.rank, `Bậc ${summary.passive?.rank || 1}`);
      const nextPassiveTitle = `${summary.passive?.name || "Bị động"} (Bậc ${summary.passive?.rank || 1})`;
      if (passiveBtn.title !== nextPassiveTitle) passiveBtn.title = nextPassiveTitle;
    }

    const circumference = 125.66;
    const slotMap = summary.slots || {
      slot1: summary.active1,
      slot2: summary.active2,
      slot3: summary.rage,
      slot4: null,
      slot5: null,
    };
    const slotBtns = (bar._skillSlotBtns ??= {
      slot1: bar.querySelector('[data-skill-slot="slot1"]'),
      slot2: bar.querySelector('[data-skill-slot="slot2"]'),
      slot3: bar.querySelector('[data-skill-slot="slot3"]'),
      slot4: bar.querySelector('[data-skill-slot="slot4"]'),
      slot5: bar.querySelector('[data-skill-slot="slot5"]'),
    });
    for (const slotKey of ["slot1", "slot2", "slot3", "slot4", "slot5"]) {
      const btn = slotBtns[slotKey];
      const slot = slotMap[slotKey];
      if (!btn || !slot) continue;

      const equipped = Boolean(slot.equipped);
      const unlocked = Boolean(slot.unlocked);
      const isRage = Boolean(slot.isRage);
      const cdMs = Math.max(0, Number(slot.remainingCdMs) || 0);
      const totalCd = Math.max(1, Number(slot.totalCdMs) || 1);
      const activeMs = Math.max(0, Number(slot.activeRemainingMs) || 0);

      const accent = isRage ? "#ffbf47" : equipped ? summary.accentColor || "#f6d59b" : "rgba(255,255,255,0.28)";
      if (btn._lastAccent !== accent) {
        btn._lastAccent = accent;
        btn.style?.setProperty?.("--skill-accent", accent);
      }
      btn.classList?.toggle?.("is-empty", !equipped);
      btn.classList?.toggle?.("is-locked", equipped && !unlocked);
      btn.classList?.toggle?.("is-ready", Boolean(slot.ready));
      btn.classList?.toggle?.("is-cooling", equipped && !isRage && cdMs > 0);
      btn.classList?.toggle?.("is-rage-slot", isRage);
      btn.classList?.toggle?.("is-rage-ready", isRage && Boolean(summary.rageReady));
      btn.classList?.toggle?.("is-rage-active", isRage && Boolean(slot.rageActive));
      btn.classList?.toggle?.("is-invalid", Boolean(slot.invalidPulse));

      const nextTitle = equipped
        ? `${slot.name} (Bậc ${slot.rank}) [${slot.keyLabel}]`
        : `Ô kỹ năng [${slot.keyLabel}] trống · Mở Kỹ năng để trang bị`;
      if (btn.title !== nextTitle) btn.title = nextTitle;
      const nextAria = equipped
        ? `${slot.name} bậc ${slot.rank} phím ${slot.keyLabel}`
        : `Ô trống phím ${slot.keyLabel}`;
      if (btn._lastAria !== nextAria) {
        btn._lastAria = nextAria;
        btn.setAttribute?.("aria-label", nextAria);
      }

      const refs = (btn._skillRefs ??= {
        iconEl: btn.querySelector(".skill-icon"),
        shortEl: btn.querySelector(".skill-short"),
        cdEl: btn.querySelector(".skill-cd-overlay"),
        arcEl: btn.querySelector(".skill-ring-arc"),
        ragePctEl: btn.querySelector(".skill-rage-pct"),
      });
      const { iconEl, shortEl, cdEl, arcEl, ragePctEl } = refs;

      this._setText(iconEl, equipped ? skillGlyphForFx(slot.fxType) : "＋");
      this._setText(shortEl, equipped ? slot.shortLabel || slot.name : "Trống");

      if (cdEl) {
        if (isRage && slot.rageActive) {
          cdEl.hidden = false;
          this._setText(cdEl, `${(activeMs / 1000).toFixed(1)}s`);
        } else if (equipped && !isRage && cdMs > 0) {
          cdEl.hidden = false;
          this._setText(
            cdEl,
            cdMs >= 1000 ? `${Math.ceil(cdMs / 1000)}` : `${(cdMs / 1000).toFixed(1)}`,
          );
        } else {
          cdEl.hidden = true;
          this._setText(cdEl, "");
        }
      }

      if (arcEl?.style) {
        let progress = equipped ? 1 : 0;
        if (isRage) {
          progress = slot.rageActive ? 1 : summary.rageProgress || 0;
        } else if (equipped && cdMs > 0) {
          progress = Math.max(0, Math.min(1, 1 - cdMs / totalCd));
        }
        const offset = String(Number((circumference * (1 - progress)).toFixed(2)));
        if (arcEl.style.strokeDashoffset !== offset) {
          arcEl.style.strokeDashoffset = offset;
        }
      }

      if (ragePctEl) {
        ragePctEl.hidden = !isRage;
        if (isRage) {
          this._setText(
            ragePctEl,
            slot.rageActive ? "NỘ" : `${summary.rageValue || 0}%`,
          );
        }
      }
    }

    const feedbackEl =
      game.hud?.skillFeedback ||
      bar._skillFeedbackEl ||
      (bar._skillFeedbackEl = bar.querySelector("#skill-feedback-pill"));
    if (feedbackEl) {
      if (summary.feedback?.text) {
        if (feedbackEl.hidden) feedbackEl.hidden = false;
        const tone = summary.feedback.tone || "info";
        if (feedbackEl.dataset && feedbackEl.dataset.tone !== tone) {
          feedbackEl.dataset.tone = tone;
        }
        this._setText(feedbackEl, summary.feedback.text);
      } else if (!feedbackEl.hidden) {
        feedbackEl.hidden = true;
      }
    }
  }
  updateCharmHud(game) {
    const summary = game.charms?.getSummary?.();
    if (!summary) return;
    const { inventory, quickSlotEntries, activeBoost, refreshNoticeActive, quickFeedback } = summary;
    const bar = game.hud.charmBar;
    if (bar) {
      const quickBtns = bar._quickBtns || (bar._quickBtns = bar.querySelectorAll("[data-quick-slot]"));
      if (quickBtns.length > 0 && Array.isArray(quickSlotEntries)) {
        quickBtns.forEach((btn) => {
          const idx = Math.floor(Number(btn.dataset.quickSlot));
          const entry = quickSlotEntries[idx];
          if (!entry) return;
          const def = entry.def;
          const nextItemId = entry.itemId || "";
          const nextCat = entry.category || "";
          const nextTier = entry.tier || "";
          if (btn.dataset.itemId !== nextItemId) btn.dataset.itemId = nextItemId;
          if (btn.dataset.category !== nextCat) btn.dataset.category = nextCat;
          if (btn.dataset.tier !== nextTier) btn.dataset.tier = nextTier;

          btn.classList.toggle("is-empty", !def);
          btn.classList.toggle("has-item", Boolean(def && entry.qty > 0));
          btn.classList.toggle("active", Boolean(entry.isActiveBoost));
          btn.classList.toggle(
            "is-cooling",
            Boolean(entry.isHeal && entry.cooldownRemainingMs > 0),
          );
          const isDisabled = !def || entry.qty <= 0 || entry.cooldownRemainingMs > 0;
          if (btn.disabled !== isDisabled) {
            btn.disabled = isDisabled;
            btn.setAttribute("aria-disabled", String(isDisabled));
          }
          const nextTitle = def
            ? `${def.name} [${entry.keyLabel}]`
            : `Ô dùng nhanh [${entry.keyLabel}] trống · Mở Balo [P] để gắn`;
          if (btn.title !== nextTitle) btn.title = nextTitle;

          const refs = (btn._charmRefs ??= {
            iconEl: btn.querySelector(".charm-icon"),
            pctEl: btn.querySelector(".charm-pct"),
            countEl: btn.querySelector(".charm-count"),
            cdEl: btn.querySelector(".charm-cd"),
            arc: btn.querySelector(".charm-arc"),
          });
          const { iconEl, pctEl, countEl, cdEl, arc } = refs;
          const iconKey = def ? `svg:${def.id}` : "empty";
          if (iconEl && btn.dataset.iconKey !== iconKey) {
            btn.dataset.iconKey = iconKey;
            if (def) {
              iconEl.innerHTML = renderItemIconSvg(def, { className: "hud-item-svg" });
            } else {
              iconEl.textContent = "＋";
            }
          }

          if (pctEl) {
            const label = !def
              ? "Trống"
              : entry.isHeal
                ? `+${def.healPct}% HP`
                : `+${def.boostPercent || entry.tier || 10}%`;
            this._setText(pctEl, label);
          }

          if (countEl) {
            this._setText(countEl, def ? String(entry.qty) : "0");
          }

          if (cdEl) {
            if (entry.isHeal && entry.cooldownRemainingMs > 0) {
              if (cdEl.hidden) cdEl.hidden = false;
              this._setText(cdEl, `${Math.ceil(entry.cooldownRemainingMs / 1000)}s`);
            } else {
              if (!cdEl.hidden) cdEl.hidden = true;
              this._setText(cdEl, "");
            }
          }

          if (arc) {
            const circumference = 125.66;
            const showRing =
              entry.isActiveBoost || (entry.isHeal && entry.cooldownRemainingMs > 0);
            const nextOffset = showRing
              ? String(Number((circumference * (1 - entry.ringProgress)).toFixed(2)))
              : String(circumference);
            if (arc.style.strokeDashoffset !== nextOffset) {
              arc.style.strokeDashoffset = nextOffset;
            }
          }
        });
      } else {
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
    }
    const quickFeedbackEl =
      game.hud.quickFeedback || this._q("#quick-feedback-pill");
    if (quickFeedbackEl) {
      if (quickFeedback?.text) {
        if (quickFeedbackEl.hidden) quickFeedbackEl.hidden = false;
        const tone = quickFeedback.tone || "info";
        if (quickFeedbackEl.dataset && quickFeedbackEl.dataset.tone !== tone) {
          quickFeedbackEl.dataset.tone = tone;
        }
        this._setText(quickFeedbackEl, quickFeedback.text);
      } else if (!quickFeedbackEl.hidden) {
        quickFeedbackEl.hidden = true;
      }
    }
    const banner = game.hud.boostBanner;
    if (banner) {
      if (activeBoost && activeBoost.remainingMs > 0) {
        if (banner.hidden) banner.hidden = false;
        if (banner.dataset.tier !== activeBoost.tier) {
          banner.dataset.tier = activeBoost.tier;
        }
        const label = banner._label || (banner._label = banner.querySelector(".boost-label"));
        const fill = banner._fill || (banner._fill = banner.querySelector(".boost-fill"));
        if (label) {
          this._setText(
            label,
            `⚡ +${activeBoost.percent}% TỐC ĐỘ · ${(activeBoost.remainingMs / 1000).toFixed(1)}s`,
          );
        }
        if (fill) {
          const nextW = `${Math.round(activeBoost.progress * 100)}%`;
          if (fill.style.width !== nextW) fill.style.width = nextW;
        }
      } else if (!banner.hidden) {
        banner.hidden = true;
      }
    }
    if (game.hud.charmToast) {
      const hidden = !refreshNoticeActive;
      if (game.hud.charmToast.hidden !== hidden) {
        game.hud.charmToast.hidden = hidden;
      }
    }
    if (game.hud.speedVignette) {
      const speed = Math.abs(game.bike?.motion?.speed || 0);
      const boosted = Boolean(
        activeBoost && activeBoost.remainingMs > 0 && speed > 1.2,
      );
      const tier = activeBoost?.tier || "10";
      const opacity = boosted
        ? String(Math.min(0.85, 0.25 + (speed / 18) * 0.6))
        : "0";
      if (game.hud.speedVignette.dataset.tier !== tier) {
        game.hud.speedVignette.dataset.tier = tier;
      }
      if (game.hud.speedVignette.style.opacity !== opacity) {
        game.hud.speedVignette.style.opacity = opacity;
      }
    }
  }
  drawMap(game) {
    if (this._q("#map-panel")?.hidden) {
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
          expOrbs: game.expOrbs?.orbs || [],
          monsters: game.monsters?.getMinimapEntities?.() || [],
          npcs: game.npcMerchants?.getMinimapEntities?.() || [],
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
