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
      const isMobile = Boolean(traffic.world?.quality?.mobile);
      const carVisDistSq = isMobile ? 115 * 115 : 180 * 180;
      const smallVisDistSq = isMobile ? 90 * 90 : 180 * 180;
      const camDistSq = isMobile ? 55 * 55 : 70 * 70;
      for (let i = 0; i < traffic.actors.length; i++) {
        const actor = traffic.actors[i];
        if (actor.type === "pedestrian") continue;
        const dx = actor.mesh.position.x - position.x;
        const dz = actor.mesh.position.z - position.z;
        const d2 = dx * dx + dz * dz;
        const visSq =
          actor.type === "car" || actor.type === "truck"
            ? carVisDistSq
            : smallVisDistSq;
        actor.mesh.visible = d2 < visSq;
        actor.cameraMeshes =
          actor.type === "car" && d2 < camDistSq
            ? actor._cachedCameraMeshes || []
            : [];
      }
    },
  };
  const [x, z] = traffic.world.region.path[0];
  traffic.mobileCars.update({ x, z });
}
