import * as THREE from "three";

const MAX_SLASHES = 10;
const MAX_DUST = 8;
const MAX_FLOATS = 20;

export class CombatFX {
  constructor(scene, camera = null) {
    this.scene = scene;
    this.camera = camera;
    this.root = new THREE.Group();
    this.root.name = "rpg-combat-fx";
    this.scene?.add(this.root);

    this.slashGeo = new THREE.RingGeometry(0.65, 1.38, 22, 1, -Math.PI * 0.45, Math.PI * 0.9);
    this.slashGeo.rotateX(-Math.PI / 2);

    this.dustGeo = new THREE.RingGeometry(0.28, 0.65, 18);
    this.dustGeo.rotateX(-Math.PI / 2);

    this.telegraphBorderGeo = new THREE.RingGeometry(0.92, 1.0, 36);
    this.telegraphBorderGeo.rotateX(-Math.PI / 2);

    this.telegraphFillGeo = new THREE.CircleGeometry(0.96, 32);
    this.telegraphFillGeo.rotateX(-Math.PI / 2);

    this.arenaRingGeo = new THREE.TorusGeometry(1, 0.012, 8, 64);
    this.arenaRingGeo.rotateX(Math.PI / 2);
    this.arenaMat = new THREE.MeshBasicMaterial({
      color: "#ffd36a",
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.arenaMesh = new THREE.Mesh(this.arenaRingGeo, this.arenaMat);
    this.arenaMesh.visible = false;
    this.root.add(this.arenaMesh);

    this.slashPool = [];
    this.dustPool = [];
    this.telegraphMap = new Map();

    this.floatLayer = null;
    this.floatPool = [];
    this._projVec = new THREE.Vector3();
    this._ensureFloatLayer();
    this.disposed = false;
  }

  _ensureFloatLayer() {
    if (typeof document === "undefined") return;
    const app = document.querySelector("#app");
    if (!app) return;
    let layer = document.querySelector("#combat-float-layer");
    if (!layer) {
      layer = document.createElement("div");
      layer.id = "combat-float-layer";
      layer.className = "combat-float-layer";
      layer.setAttribute("aria-hidden", "true");
      app.append(layer);
    }
    this.floatLayer = layer;
  }

  attachScene(scene) {
    this.scene = scene;
    this.root.removeFromParent();
    scene?.add(this.root);
  }

  spawnSlash({ x = 0, y = 0.25, z = 0, heading = 0, comboStep = 1, color = "#ffd36a", scale = 1 } = {}) {
    if (this.disposed) return;
    let slot = this.slashPool.find((item) => !item.active);
    if (!slot) {
      if (this.slashPool.length < MAX_SLASHES) {
        const mat = new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.92,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(this.slashGeo, mat);
        mesh.visible = false;
        this.root.add(mesh);
        slot = { mesh, mat, active: false, age: 0, duration: 0.28, baseScale: 1 };
        this.slashPool.push(slot);
      } else {
        slot = this.slashPool[0];
      }
    }
    const tilt = comboStep === 2 ? -0.35 : comboStep === 3 ? 0.08 : 0.35;
    slot.active = true;
    slot.age = 0;
    slot.duration = comboStep === 3 ? 0.36 : 0.26;
    slot.baseScale = Math.max(0.75, scale) * (comboStep === 3 ? 1.25 : 1);
    slot.mat.color.set(color);
    slot.mat.opacity = 0.92;
    slot.mesh.position.set(x + Math.sin(heading) * 0.45, (y || 0) + 0.85, z + Math.cos(heading) * 0.45);
    slot.mesh.rotation.set(tilt, heading + Math.PI * 0.5, 0);
    slot.mesh.scale.setScalar(slot.baseScale);
    slot.mesh.visible = true;
  }

  spawnDodgeDust({ x = 0, y = 0.1, z = 0, color = "#a5f3fc" } = {}) {
    if (this.disposed) return;
    let slot = this.dustPool.find((item) => !item.active);
    if (!slot) {
      if (this.dustPool.length < MAX_DUST) {
        const mat = new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(this.dustGeo, mat);
        mesh.visible = false;
        this.root.add(mesh);
        slot = { mesh, mat, active: false, age: 0, duration: 0.38 };
        this.dustPool.push(slot);
      } else {
        slot = this.dustPool[0];
      }
    }
    slot.active = true;
    slot.age = 0;
    slot.duration = 0.38;
    slot.mat.color.set(color);
    slot.mat.opacity = 0.85;
    slot.mesh.position.set(x, (y || 0) + 0.12, z);
    slot.mesh.scale.setScalar(0.8);
    slot.mesh.visible = true;
  }

  syncBossTelegraphs(telegraphs = []) {
    if (this.disposed) return;
    const activeIds = new Set();
    const now = Date.now();
    for (const item of telegraphs) {
      if (!item || !item.id || now >= item.strikeAt + 120) continue;
      activeIds.add(item.id);
      let entry = this.telegraphMap.get(item.id);
      if (!entry) {
        const group = new THREE.Group();
        const borderMat = new THREE.MeshBasicMaterial({
          color: "#ef4444",
          transparent: true,
          opacity: 0.9,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const fillMat = new THREE.MeshBasicMaterial({
          color: "#f87171",
          transparent: true,
          opacity: 0.34,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const border = new THREE.Mesh(this.telegraphBorderGeo, borderMat);
        const fill = new THREE.Mesh(this.telegraphFillGeo, fillMat);
        group.add(border, fill);
        this.root.add(group);
        entry = { group, borderMat, fillMat, fill };
        this.telegraphMap.set(item.id, entry);
      }
      const radius = Math.max(1.5, Number(item.radius) || 4.2);
      const total = Math.max(200, (item.strikeAt || now + 900) - (item.startedAt || now));
      const progress = Math.max(0.08, Math.min(1, (now - (item.startedAt || now)) / total));
      entry.group.position.set(item.x, (item.y || 0) + 0.08, item.z);
      entry.group.scale.setScalar(radius);
      entry.fill.scale.setScalar(progress);
      entry.borderMat.opacity = 0.72 + Math.sin(now * 0.025) * 0.22;
      entry.fillMat.opacity = 0.24 + progress * 0.28;
      entry.group.visible = true;
    }

    for (const [id, entry] of this.telegraphMap.entries()) {
      if (!activeIds.has(id)) {
        entry.group.removeFromParent();
        entry.borderMat.dispose();
        entry.fillMat.dispose();
        this.telegraphMap.delete(id);
      }
    }
  }

  syncPvpArena(arena = null) {
    if (this.disposed) return;
    if (!arena || !Number.isFinite(arena.centerX) || !Number.isFinite(arena.centerZ)) {
      this.arenaMesh.visible = false;
      return;
    }
    const radius = Math.max(6, Number(arena.radius) || 16);
    this.arenaMesh.visible = true;
    this.arenaMesh.position.set(arena.centerX, (arena.centerY || 0) + 0.14, arena.centerZ);
    this.arenaMesh.scale.setScalar(radius);
  }

  spawnFloatingText({ x = 0, y = 1.4, z = 0, text = "", tone = "damage" } = {}) {
    if (this.disposed || !this.floatLayer || !text) return;
    let slot = this.floatPool.find((item) => !item.active);
    if (!slot) {
      if (this.floatPool.length < MAX_FLOATS) {
        const el = document.createElement("span");
        el.className = "combat-float-item";
        el.hidden = true;
        this.floatLayer.append(el);
        slot = { el, active: false, x: 0, y: 0, z: 0, age: 0, duration: 0.95 };
        this.floatPool.push(slot);
      } else {
        slot = this.floatPool[0];
      }
    }
    slot.active = true;
    slot.age = 0;
    slot.duration = tone === "crit" ? 1.15 : 0.92;
    slot.x = x + (Math.random() - 0.5) * 0.45;
    slot.y = (y || 0) + 1.45;
    slot.z = z + (Math.random() - 0.5) * 0.45;
    slot.el.textContent = text;
    slot.el.dataset.tone = tone;
    slot.el.hidden = false;
    this._projectFloat(slot);
  }

  _projectFloat(slot) {
    if (!this.camera || !slot.el) return;
    this._projVec.set(slot.x, slot.y + slot.age * 1.15, slot.z);
    this._projVec.project(this.camera);
    if (this._projVec.z > 1 || this._projVec.z < -1) {
      slot.el.style.opacity = "0";
      return;
    }
    const w = typeof window !== "undefined" ? window.innerWidth : 1280;
    const h = typeof window !== "undefined" ? window.innerHeight : 720;
    const sx = (this._projVec.x * 0.5 + 0.5) * w;
    const sy = (-this._projVec.y * 0.5 + 0.5) * h;
    const fade = Math.max(0, 1 - Math.max(0, slot.age / slot.duration - 0.45) / 0.55);
    slot.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
    slot.el.style.opacity = String(fade.toFixed(2));
  }

  update(dt, elapsed) {
    if (this.disposed) return;

    for (let i = 0; i < this.slashPool.length; i++) {
      const s = this.slashPool[i];
      if (!s.active) continue;
      s.age += dt;
      const t = s.age / s.duration;
      if (t >= 1) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      s.mesh.scale.setScalar(s.baseScale * (0.9 + t * 0.45));
      s.mat.opacity = 0.92 * (1 - t);
    }

    for (let i = 0; i < this.dustPool.length; i++) {
      const d = this.dustPool[i];
      if (!d.active) continue;
      d.age += dt;
      const t = d.age / d.duration;
      if (t >= 1) {
        d.active = false;
        d.mesh.visible = false;
        continue;
      }
      d.mesh.scale.setScalar(0.8 + t * 1.9);
      d.mat.opacity = 0.85 * (1 - t);
    }

    if (this.arenaMesh.visible) {
      this.arenaMat.opacity = 0.68 + Math.sin((elapsed || 0) * 4) * 0.18;
    }

    for (let i = 0; i < this.floatPool.length; i++) {
      const f = this.floatPool[i];
      if (!f.active) continue;
      f.age += dt;
      if (f.age >= f.duration) {
        f.active = false;
        f.el.hidden = true;
        continue;
      }
      this._projectFloat(f);
    }
  }

  dispose() {
    this.disposed = true;
    this.root.removeFromParent();
    this.slashGeo.dispose();
    this.dustGeo.dispose();
    this.telegraphBorderGeo.dispose();
    this.telegraphFillGeo.dispose();
    this.arenaRingGeo.dispose();
    this.arenaMat.dispose();
    for (const s of this.slashPool) s.mat.dispose();
    for (const d of this.dustPool) d.mat.dispose();
    for (const entry of this.telegraphMap.values()) {
      entry.borderMat.dispose();
      entry.fillMat.dispose();
    }
    this.telegraphMap.clear();
    if (this.floatLayer) {
      this.floatLayer.replaceChildren();
    }
  }
}
