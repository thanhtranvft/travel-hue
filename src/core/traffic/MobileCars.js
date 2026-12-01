export async function loadMobileCars(traffic) {
  if (traffic.world?.disposed) return;
  for (const actor of traffic.actors) {
    if (actor.type !== "car" || actor._cachedCameraMeshes) continue;
    const meshes = [];
    actor.mesh.traverse((o) => {
      if (o.isMesh) meshes.push(o);
    });
    actor._cachedCameraMeshes = meshes;
  }
  traffic.mobileCars = {
    update(position) {
      for (let i = 0; i < traffic.actors.length; i++) {
        const actor = traffic.actors[i];
        if (actor.type === "pedestrian") continue;
        const dx = actor.mesh.position.x - position.x;
        const dz = actor.mesh.position.z - position.z;
        const d2 = dx * dx + dz * dz;
        actor.mesh.visible = d2 < 180 ** 2;
        actor.cameraMeshes =
          actor.type === "car" && d2 < 70 ** 2
            ? actor._cachedCameraMeshes || []
            : [];
      }
    },
  };
  const [x, z] = traffic.world.region.path[0];
  traffic.mobileCars.update({ x, z });
}
