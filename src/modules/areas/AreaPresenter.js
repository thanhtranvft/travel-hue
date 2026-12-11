import { loadGeography, geoDistricts } from "./AreaModel.js";
import { createAreaView } from "./AreaView.js";
import { disposeOldScene } from "../../core/shared/resources/sceneResources.js";

function setLoadingDisplay(loading, text, progress) {
  if (!loading) return;
  const label = loading.querySelector("[data-loading-text]");
  if (label) label.textContent = text;
  else loading.textContent = text;
  const bar = loading.querySelector("[data-loading-bar]");
  if (bar && Number.isFinite(progress)) {
    bar.style.width = `${Math.max(4, Math.min(100, progress))}%`;
  }
  const pct = loading.querySelector("[data-loading-pct]");
  if (pct && Number.isFinite(progress)) {
    pct.textContent = `${Math.round(Math.max(0, Math.min(100, progress)))}%`;
  }
}

export class AreaPresenter {
  constructor(game) {
    this.game = game;
  }
  changeRegion(id) {
    const game = this.game;
    game.isLoadingRegion = true;
    game.auto = false;
    game.input.reset();
    game.riverActivities?.reset?.();
    game.cafeLounge?.reset?.();
    game.snackStalls?.reset?.();
    game.youthRides?.reset?.();
    game.binoculars?.reset?.();
    game.online?.pauseRegion();
    if (game.world) game.world.disposed = true;
    const previous = game.world.region?.id,
      loading = document.querySelector("#scene-loading"),
      regionTitle = geoDistricts.find((a) => a.id === id)?.title || id;
    setLoadingDisplay(loading, `Đang tải khu vực ${regionTitle}…`, 5);
    if (loading) loading.hidden = false;
    game.renderer.setAnimationLoop(null);
    game.regionLoadPromise = (async () => {
      let candidate;
      try {
        await new Promise((resolve) =>
          requestAnimationFrame(() => setTimeout(resolve, 0)),
        );
        setLoadingDisplay(loading, `Đang tải dữ liệu ${regionTitle}…`, 8);
        await loadGeography(id);
        candidate = await createAreaView(game.quality, {
          onProgress: (label, pct) => setLoadingDisplay(loading, label, pct),
        });
        const oldScene = game.scene;
        game.scene = candidate.scene;
        game.world = candidate.world;
        game.traffic = candidate.traffic;
        game.online?.attachScene(game.scene);
        game.charms?.attachScene?.(game.scene);
        game.expOrbs?.attachScene?.(game.scene);
        game.skills?.attachScene?.(game.scene);
        game.combat?.attachScene?.(game.scene);
        game.monsters?.attachScene?.(game.scene);
        game.scene.add(game.bike, game.impact);
        game.audio.venues = game.world.venues;
        game.isLoadingRegion = false;
        game.travelTo(id);
        game.lastDisposedResources = disposeOldScene(oldScene, game.scene);
        game.prewarmSceneShaders?.();
        const notice = document.querySelector("#asset-notice");
        if (notice) notice.hidden = !candidate.assetFailures;
        void candidate.assetsPromise?.then((results) => {
          if (game.world !== candidate.world || candidate.world?.disposed) return;
          if (results.some((r) => r.status === "rejected")) {
            const n = document.querySelector("#asset-notice");
            if (n) n.hidden = false;
          }
        });
        return true;
      } catch {
        if (game.online) game.onlineResetRequested = true;
        if (previous) await loadGeography(previous);
        if (candidate) disposeOldScene(candidate.scene, game.scene);
        const notice = document.querySelector("#asset-notice");
        if (notice) {
          notice.textContent = "Chưa tải được khu vực. Hãy chọn lại để thử.";
          notice.hidden = false;
        }
        return false;
      } finally {
        game.isLoadingRegion = false;
        if (loading) loading.hidden = true;
        game.accumulator = 0;
        game.clock.getDelta();
        game.start();
        const pending = game.pendingRegion;
        game.pendingRegion = null;
        if (pending && pending !== game.world.region?.id)
          void this.changeRegion(pending);
      }
    })();
    game.ready = game.regionLoadPromise;
    return game.regionLoadPromise;
  }
}
