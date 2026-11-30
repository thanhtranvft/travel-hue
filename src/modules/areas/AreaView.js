import * as THREE from "three";
import { GeographicWorld } from "../../core/world/GeographicWorld.js";
import { GeographicTraffic } from "../../core/traffic/GeographicTraffic.js";
import { currentRegion } from "./AreaModel.js";
import { optimizeMobileStaticScene } from "../../core/rendering/MobileStaticScene.js";
import { MobileCrowd } from "../../core/rendering/MobileCrowd.js";
import {
  initFallbackTrees,
  loadMobileTrees,
} from "../../core/rendering/MobileTrees.js";
import { loadMobileCars } from "../../core/traffic/MobileCars.js";

function nextFrame() {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => setTimeout(resolve, 0));
    } else {
      setTimeout(resolve, 0);
    }
  });
}

export async function createAreaView(quality, { onProgress } = {}) {
  const scene = new THREE.Scene(),
    world = new GeographicWorld(scene);
  world.quality = quality;
  world.region = currentRegion;
  await world.buildAsync(onProgress);
  if (world.disposed) {
    return {
      scene,
      world,
      traffic: null,
      assetsPromise: Promise.resolve([]),
      assetFailures: 0,
    };
  }
  initFallbackTrees(world);
  onProgress?.("Tối ưu cảnh vật 3D…", 97);
  await nextFrame();
  if (!world.disposed) {
    optimizeMobileStaticScene(world);
  }
  scene.traverse((o) => {
    if (o.isSprite) o.visible = false;
  });
  const traffic = new GeographicTraffic(scene, world);
  world.mobileCrowd = new MobileCrowd(world, traffic);
  const assetsPromise = Promise.allSettled([
    loadMobileTrees(world),
    quality.mobile ? loadMobileCars(traffic) : traffic.loadDetailedCars(),
  ]);
  return {
    scene,
    world,
    traffic,
    assetsPromise,
    assetFailures: 0,
  };
}
