import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
const models = new Map(),
  shared = new WeakSet();

export function createModelLoader() {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  return loader;
}

export class SharedModelLoader {
  loadAsync(url) {
    return loadSharedModel(url);
  }
}
function protectMaterial(material) {
  shared.add(material);
  for (const value of Object.values(material))
    if (value?.isTexture) shared.add(value);
}
export function markSharedResource(resource) {
  if (!resource) return resource;
  shared.add(resource);
  if (resource.isMaterial) protectMaterial(resource);
  return resource;
}
export function loadSharedModel(url) {
  if (!models.has(url))
    models.set(
      url,
      createModelLoader()
        .loadAsync(url)
        .then((gltf) => {
          gltf.scene.traverse((o) => {
            if (o.geometry) shared.add(o.geometry);
            for (const material of Array.isArray(o.material)
              ? o.material
              : o.material
                ? [o.material]
                : [])
              protectMaterial(material);
          });
          return gltf;
        })
        .catch((error) => {
          models.delete(url);
          throw error;
        }),
    );
  return models.get(url);
}
export function disposeOldScene(scene, retainedScene) {
  if (!scene || typeof scene.traverse !== "function") return 0;
  const retained = new Set(),
    disposed = new Set(),
    collect = (root, set) => {
      if (!root || typeof root.traverse !== "function") return;
      root.traverse((o) => {
        if (o.geometry) set.add(o.geometry);
        for (const m of Array.isArray(o.material)
          ? o.material
          : o.material
            ? [o.material]
            : []) {
          set.add(m);
          for (const value of Object.values(m))
            if (value?.isTexture) set.add(value);
        }
      });
    };
  collect(retainedScene, retained);
  scene.traverse((o) => {
    for (const resource of [
      o.geometry,
      ...(Array.isArray(o.material)
        ? o.material
        : o.material
          ? [o.material]
          : []),
    ]) {
      if (
        !resource ||
        shared.has(resource) ||
        retained.has(resource) ||
        disposed.has(resource)
      )
        continue;
      if (resource.isMaterial)
        for (const texture of Object.values(resource))
          if (
            texture?.isTexture &&
            !shared.has(texture) &&
            !retained.has(texture) &&
            !disposed.has(texture)
          ) {
            texture.dispose();
            disposed.add(texture);
          }
      resource.dispose();
      disposed.add(resource);
    }
    if (o.isInstancedMesh) o.dispose();
    o.shadow?.map?.dispose();
  });
  scene.clear?.();
  return disposed.size;
}
