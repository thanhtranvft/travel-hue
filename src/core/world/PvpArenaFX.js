import * as THREE from "three";

export class PvpArenaFX {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = "pvp-arena-boundary";
    this.group.visible = false;

    this._ringMat = new THREE.MeshBasicMaterial({
      color: "#f6c968",
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this._wallMat = new THREE.MeshBasicMaterial({
      color: "#38d9a9",
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    this._ringGeo = new THREE.RingGeometry(0.985, 1.0, 72);
    this._ringMesh = new THREE.Mesh(this._ringGeo, this._ringMat);
    this._ringMesh.rotation.x = -Math.PI / 2;
    this._ringMesh.position.y = 0.08;

    this._wallGeo = new THREE.CylinderGeometry(1, 1, 1.25, 72, 1, true);
    this._wallMesh = new THREE.Mesh(this._wallGeo, this._wallMat);
    this._wallMesh.position.y = 0.64;

    this.group.add(this._ringMesh, this._wallMesh);
    this.scene?.add?.(this.group);
    this.active = false;
  }

  update(arena, playerPos, elapsed = performance.now() * 0.001) {
    if (!arena || !Number.isFinite(arena.centerX) || !Number.isFinite(arena.centerZ)) {
      this.clear();
      return;
    }
    const radius = Math.max(4, Number(arena.radius) || 17);
    const y = Number.isFinite(arena.centerY) ? arena.centerY : 0.25;
    this.active = true;
    this.group.visible = true;
    this.group.position.set(arena.centerX, y, arena.centerZ);
    this._ringMesh.scale.set(radius, radius, 1);
    this._wallMesh.scale.set(radius, 1, radius);

    const dist = playerPos
      ? Math.hypot((playerPos.x || 0) - arena.centerX, (playerPos.z || 0) - arena.centerZ)
      : 0;
    const isOutside = dist > radius;
    const nearEdge = !isOutside && dist >= radius - 2.4;

    if (isOutside) {
      const pulse = 0.58 + Math.sin(elapsed * 10) * 0.32;
      this._ringMat.color.set("#ff5a44");
      this._wallMat.color.set("#ff4b3a");
      this._ringMat.opacity = Math.max(0.45, Math.min(0.98, pulse));
      this._wallMat.opacity = 0.28;
    } else if (nearEdge) {
      const pulse = 0.72 + Math.sin(elapsed * 6) * 0.2;
      this._ringMat.color.set("#ffb84d");
      this._wallMat.color.set("#ff9f43");
      this._ringMat.opacity = pulse;
      this._wallMat.opacity = 0.22;
    } else {
      this._ringMat.color.set("#f6c968");
      this._wallMat.color.set("#42d8b2");
      this._ringMat.opacity = 0.82;
      this._wallMat.opacity = 0.14;
    }
  }

  clear() {
    this.active = false;
    this.group.visible = false;
  }

  dispose() {
    this.clear();
    this.group.removeFromParent();
    this._ringGeo.dispose();
    this._wallGeo.dispose();
    this._ringMat.dispose();
    this._wallMat.dispose();
  }
}
