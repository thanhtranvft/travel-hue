import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { loadSharedModel } from "../shared/resources/sceneResources.js";

export function initFallbackTrees(world) {
  if (world._fallbackTrees) return world._fallbackTrees;
  const countTotal = world.treePositions?.length || 0;
  const trunkGeometry = new THREE.CylinderGeometry(0.12, 0.2, 2, 5);
  trunkGeometry.translate(0, 1, 0);
  const crowns = [];
  for (const [x, y, z, r] of [
    [0, 2.8, 0, 1.2],
    [0.7, 2.7, 0.3, 0.9],
    [-0.6, 2.5, -0.3, 0.9],
  ]) {
    const geometry = new THREE.SphereGeometry(r, 7, 5);
    geometry.translate(x, y, z);
    crowns.push(geometry);
  }
  const crownGeometry = mergeGeometries(crowns);
  crowns.forEach((g) => g.dispose());
  const farTrunks = new THREE.InstancedMesh(
      trunkGeometry,
      new THREE.MeshStandardMaterial({ color: "#806c51" }),
      Math.max(1, countTotal),
    ),
    farCrowns = new THREE.InstancedMesh(
      crownGeometry,
      new THREE.MeshStandardMaterial({ color: "#64844b" }),
      Math.max(1, countTotal),
    );
  farTrunks.count = farCrowns.count = 0;
  farTrunks.frustumCulled = farCrowns.frustumCulled = false;
  farTrunks.computeBoundingSphere();
  farCrowns.computeBoundingSphere();
  world.scene.add(farTrunks, farCrowns);

  const isMobile = Boolean(world.quality?.mobile);
  const farRadiusSq = (isMobile ? 700 : 950) ** 2;
  const dummy = new THREE.Object3D();
  let last = { x: Infinity, z: Infinity };

  const updateFallback = (position) => {
    if (!position || !countTotal) return;
    world._lastTreePos = { x: position.x, z: position.z };
    const moveDx = position.x - last.x;
    const moveDz = position.z - last.z;
    if (moveDx * moveDx + moveDz * moveDz < 64) return;
    last = { x: position.x, z: position.z };
    let count = 0;
    for (let i = 0; i < countTotal; i++) {
      const p = world.treePositions[i];
      const dx = p.x - position.x;
      const dz = p.z - position.z;
      if (dx * dx + dz * dz >= farRadiusSq) continue;
      dummy.position.set(p.x, 0, p.z);
      dummy.rotation.set(0, i * 2.4, 0);
      dummy.scale.setScalar((i % 5 === 0 ? 3 : 6 + (i % 6)) / 4);
      dummy.updateMatrix();
      farTrunks.setMatrixAt(count, dummy.matrix);
      farCrowns.setMatrixAt(count, dummy.matrix);
      count++;
    }
    farTrunks.count = farCrowns.count = count;
    farTrunks.instanceMatrix.needsUpdate =
      farCrowns.instanceMatrix.needsUpdate = true;
  };

  world._fallbackTrees = { farTrunks, farCrowns };
  world.mobileTrees = { update: updateFallback };
  const spawn = world.region?.spawn || (world.region?.path?.[0] ? { x: world.region.path[0][0], z: world.region.path[0][1] } : null);
  if (spawn) updateFallback(spawn);
  return world._fallbackTrees;
}

export async function loadMobileTrees(world) {
  const fallback = initFallbackTrees(world);
  const gltf = await loadSharedModel(
    new URL("../../assets/models/trees_v4.glb", import.meta.url).href,
  );
  if (world.disposed) return;
  const template =
    gltf.scene.getObjectByName("Tree_CoastLiveOak_V4") || gltf.scene;
  gltf.scene.updateMatrixWorld(true);
  const inverse = template.matrixWorld.clone().invert(),
    probe = template.clone(true);
  probe.position.set(0, 0, 0);
  probe.rotation.set(0, 0, 0);
  probe.scale.setScalar(1);
  probe.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(probe),
    height = bounds.max.y - bounds.min.y || 1,
    center = bounds.getCenter(new THREE.Vector3()),
    parts = [],
    isMobile = Boolean(world.quality?.mobile),
    capacity = isMobile ? 42 : 76,
    nearRadiusSq = (isMobile ? 115 : 150) ** 2,
    farRadiusSq = (isMobile ? 700 : 950) ** 2,
    castShadow = Boolean(world.quality?.shadows);

  template.traverse((o) => {
    if (!o.isMesh) return;
    const mesh = new THREE.InstancedMesh(o.geometry, o.material, capacity);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.castShadow = castShadow;
    world.scene.add(mesh);
    parts.push({ mesh, local: inverse.clone().multiply(o.matrixWorld) });
  });

  const { farTrunks, farCrowns } = fallback;

  let last = { x: Infinity, z: Infinity };
  const dummy = new THREE.Object3D(),
    matrix = new THREE.Matrix4();
  world.mobileTrees = {
    update(position) {
      if (!position) return;
      world._lastTreePos = { x: position.x, z: position.z };
      const moveDx = position.x - last.x;
      const moveDz = position.z - last.z;
      if (moveDx * moveDx + moveDz * moveDz < 64) return;
      last = { x: position.x, z: position.z };
      const ordered = [];
      for (let i = 0; i < world.treePositions.length; i++) {
        const p = world.treePositions[i];
        const dx = p.x - position.x;
        const dz = p.z - position.z;
        const d = dx * dx + dz * dz;
        if (d < farRadiusSq) ordered.push({ p, i, d });
      }
      ordered.sort((a, b) => a.d - b.d);
      const near = [];
      for (let k = 0; k < ordered.length && near.length < capacity; k++) {
        if (ordered[k].d >= nearRadiusSq) break;
        near.push(ordered[k]);
      }
      const nearIds = new Set(near.map((p) => p.i));
      for (const [j, { p, i }] of near.entries()) {
        const scale = (i % 5 === 0 ? 3 : 6 + (i % 6)) / height;
        dummy.position.set(
          p.x - center.x * scale,
          -bounds.min.y * scale,
          p.z - center.z * scale,
        );
        dummy.rotation.set(0, i * 2.4, 0);
        dummy.scale.setScalar(scale);
        dummy.updateMatrix();
        for (const part of parts) {
          matrix.multiplyMatrices(dummy.matrix, part.local);
          part.mesh.setMatrixAt(j, matrix);
        }
      }
      for (const part of parts) {
        part.mesh.count = near.length;
        part.mesh.instanceMatrix.needsUpdate = true;
      }
      let count = 0;
      for (const { p, i } of ordered) {
        if (nearIds.has(i)) continue;
        dummy.position.set(p.x, 0, p.z);
        dummy.rotation.set(0, i * 2.4, 0);
        dummy.scale.setScalar((i % 5 === 0 ? 3 : 6 + (i % 6)) / 4);
        dummy.updateMatrix();
        farTrunks.setMatrixAt(count, dummy.matrix);
        farCrowns.setMatrixAt(count, dummy.matrix);
        count++;
      }
      farTrunks.count = farCrowns.count = count;
      farTrunks.instanceMatrix.needsUpdate =
        farCrowns.instanceMatrix.needsUpdate = true;
    },
  };
  const fallbackPos = world._lastTreePos ||
    (world.region?.path?.[0] ? { x: world.region.path[0][0], z: world.region.path[0][1] } : null);
  if (fallbackPos) world.mobileTrees.update(fallbackPos);
}
