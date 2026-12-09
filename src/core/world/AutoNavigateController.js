import { wrapAngle } from "../vehicle/BicycleMotion.js";
import { regionContains } from "../../modules/areas/AreaModel.js";

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function dist2D(ax, az, bx, bz) {
  return Math.hypot(bx - ax, bz - az);
}

class MinHeap {
  constructor() {
    this.items = [];
  }
  get size() {
    return this.items.length;
  }
  push(node) {
    this.items.push(node);
    let idx = this.items.length - 1;
    while (idx > 0) {
      const parent = (idx - 1) >> 1;
      if (this.items[parent].f <= this.items[idx].f) break;
      const tmp = this.items[parent];
      this.items[parent] = this.items[idx];
      this.items[idx] = tmp;
      idx = parent;
    }
  }
  pop() {
    const top = this.items[0];
    const end = this.items.pop();
    if (this.items.length > 0) {
      this.items[0] = end;
      let idx = 0;
      const len = this.items.length;
      while (true) {
        let smallest = idx;
        const left = idx * 2 + 1;
        const right = left + 1;
        if (left < len && this.items[left].f < this.items[smallest].f) smallest = left;
        if (right < len && this.items[right].f < this.items[smallest].f) smallest = right;
        if (smallest === idx) break;
        const tmp = this.items[idx];
        this.items[idx] = this.items[smallest];
        this.items[smallest] = tmp;
        idx = smallest;
      }
    }
    return top;
  }
}

const NEIGHBORS = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

export class AutoNavigateController {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.targetBossId = null;
    this.targetBoss = null;
    this.waypoints = [];
    this.waypointIndex = 0;
    this.regionId = null;
    this.goalX = 0;
    this.goalZ = 0;
    this.lastPlanAt = 0;
    this.lastPlanGoal = null;
    this.progressPos = null;
    this.progressAt = 0;
    this.stuckStartedAt = 0;
    this.replanCount = 0;
    this._navGrid = null;
    this._navGridRegionId = null;
    this._onStatusChange = null;
  }

  onStatusChange(fn) {
    this._onStatusChange = typeof fn === "function" ? fn : null;
  }

  _emitStatus(reason = "update") {
    this._onStatusChange?.(this.getStatus(), reason);
  }

  _showNotice(text) {
    const el = this.game?.hud?.quickFeedback || (typeof document !== "undefined" ? document.querySelector("#quick-feedback-pill") : null);
    if (!el || !text) return;
    el.textContent = text;
    el.hidden = false;
    clearTimeout(this._noticeTimer);
    this._noticeTimer = setTimeout(() => {
      if (el.textContent === text) el.hidden = true;
    }, 2800);
  }

  _canStandPoint(x, z, refY = null) {
    const world = this.game?.world;
    if (!world) return false;
    if (
      world.region &&
      (Array.isArray(world.region.path) || Array.isArray(world.region.extensions)) &&
      !regionContains(world.region, x, z)
    ) {
      return false;
    }
    const b = world.bounds || world.region?.bounds;
    if (b && (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ)) {
      return false;
    }
    const y = typeof world.groundAt === "function"
      ? world.groundAt(x, z, Number.isFinite(refY) ? refY : 0.35)
      : (Number.isFinite(refY) ? refY : 0.25);
    if (!Number.isFinite(y)) return false;
    return Boolean(world.canRide?.(x, z, y));
  }

  hasDirectWalkableLine(ax, az, bx, bz, stepLen = 1.4, refY = null) {
    const d = dist2D(ax, az, bx, bz);
    if (d <= 0.25) return true;
    const steps = Math.max(1, Math.ceil(d / stepLen));
    const world = this.game?.world;
    let curY = Number.isFinite(refY)
      ? refY
      : (typeof world?.groundAt === "function" ? world.groundAt(ax, az, 0.35) : 0.25);
    for (let i = 1; i <= steps; i++) {
      const u = i / steps;
      const px = ax + (bx - ax) * u;
      const pz = az + (bz - az) * u;
      const gy = typeof world?.groundAt === "function" ? world.groundAt(px, pz, curY) : curY;
      if (!Number.isFinite(gy) || !world?.canRide?.(px, pz, gy)) {
        return false;
      }
      curY = gy;
    }
    return true;
  }

  _ensureNavGrid() {
    const world = this.game?.world;
    const regionId = world?.region?.id || "default";
    if (this._navGrid && this._navGridRegionId === regionId && this._navGridWorld === world) {
      return this._navGrid;
    }
    const bounds = world?.bounds || world?.region?.bounds;
    if (!bounds || !Number.isFinite(bounds.minX) || !Number.isFinite(bounds.maxX)) {
      return null;
    }
    const spanX = Math.max(20, bounds.maxX - bounds.minX);
    const spanZ = Math.max(20, bounds.maxZ - bounds.minZ);
    const step = Math.max(5, Math.min(8, Math.ceil(Math.max(spanX, spanZ) / 135)));
    const cols = Math.max(2, Math.floor(spanX / step) + 1);
    const rows = Math.max(2, Math.floor(spanZ / step) + 1);
    const walkable = new Uint8Array(cols * rows);
    for (let r = 0; r < rows; r++) {
      const z = bounds.minZ + r * step;
      for (let c = 0; c < cols; c++) {
        const x = bounds.minX + c * step;
        walkable[r * cols + c] = this._canStandPoint(x, z, 0.35) ? 1 : 0;
      }
    }
    this._navGrid = {
      minX: bounds.minX,
      minZ: bounds.minZ,
      step,
      cols,
      rows,
      walkable,
    };
    this._navGridRegionId = regionId;
    this._navGridWorld = world;
    return this._navGrid;
  }

  _gridWorldPos(grid, col, row) {
    return {
      x: grid.minX + col * grid.step,
      z: grid.minZ + row * grid.step,
    };
  }

  _nearestWalkableNodes(grid, x, z, maxRing = 5) {
    const c0 = clamp(Math.round((x - grid.minX) / grid.step), 0, grid.cols - 1);
    const r0 = clamp(Math.round((z - grid.minZ) / grid.step), 0, grid.rows - 1);
    const found = [];
    for (let ring = 0; ring <= maxRing; ring++) {
      for (let dr = -ring; dr <= ring; dr++) {
        for (let dc = -ring; dc <= ring; dc++) {
          if (Math.abs(dr) !== ring && Math.abs(dc) !== ring) continue;
          const c = c0 + dc;
          const r = r0 + dr;
          if (c < 0 || c >= grid.cols || r < 0 || r >= grid.rows) continue;
          const idx = r * grid.cols + c;
          if (!grid.walkable[idx]) continue;
          const pt = this._gridWorldPos(grid, c, r);
          found.push({ c, r, idx, x: pt.x, z: pt.z, d: dist2D(x, z, pt.x, pt.z) });
        }
      }
      if (found.length >= 4) break;
    }
    found.sort((a, b) => a.d - b.d);
    return found.slice(0, 4);
  }

  computeWaypoints(startX, startZ, goalX, goalZ) {
    const dist = dist2D(startX, startZ, goalX, goalZ);
    if (dist <= 3.5) {
      return [{ x: goalX, z: goalZ }];
    }
    const startY = this.game?.bike?.position?.y;
    if (this.hasDirectWalkableLine(startX, startZ, goalX, goalZ, 1.4, startY)) {
      return [{ x: goalX, z: goalZ }];
    }

    const grid = this._ensureNavGrid();
    if (!grid) {
      return [{ x: goalX, z: goalZ }];
    }

    const startNodes = this._nearestWalkableNodes(grid, startX, startZ, 6);
    const goalNodes = this._nearestWalkableNodes(grid, goalX, goalZ, 6);
    if (!startNodes.length || !goalNodes.length) {
      return [{ x: goalX, z: goalZ }];
    }

    const goalTarget =
      goalNodes.find((n) => this.hasDirectWalkableLine(n.x, n.z, goalX, goalZ, 1.5)) ||
      goalNodes[0];
    const startNode =
      startNodes.find((n) => this.hasDirectWalkableLine(startX, startZ, n.x, n.z, 1.5, startY)) ||
      startNodes[0];

    const totalNodes = grid.cols * grid.rows;
    const gScore = new Float32Array(totalNodes);
    gScore.fill(Infinity);
    const cameFrom = new Int32Array(totalNodes);
    cameFrom.fill(-1);
    const closed = new Uint8Array(totalNodes);
    const heap = new MinHeap();

    gScore[startNode.idx] = 0;
    heap.push({
      idx: startNode.idx,
      c: startNode.c,
      r: startNode.r,
      f: dist2D(startNode.x, startNode.z, goalTarget.x, goalTarget.z),
    });

    let bestGoalIdx = -1;
    let bestFallbackIdx = startNode.idx;
    let bestFallbackDist = dist2D(startNode.x, startNode.z, goalTarget.x, goalTarget.z);
    let iterations = 0;
    const maxIterations = Math.min(24000, totalNodes * 2);

    while (heap.size > 0 && iterations++ < maxIterations) {
      const cur = heap.pop();
      if (closed[cur.idx]) continue;
      if (cur.idx === goalTarget.idx) {
        bestGoalIdx = cur.idx;
        break;
      }
      closed[cur.idx] = 1;
      const curPos = this._gridWorldPos(grid, cur.c, cur.r);
      const curGoalDist = dist2D(curPos.x, curPos.z, goalTarget.x, goalTarget.z);
      if (curGoalDist < bestFallbackDist) {
        bestFallbackDist = curGoalDist;
        bestFallbackIdx = cur.idx;
      }

      for (let i = 0; i < NEIGHBORS.length; i++) {
        const [dc, dr, weight] = NEIGHBORS[i];
        const nc = cur.c + dc;
        const nr = cur.r + dr;
        if (nc < 0 || nc >= grid.cols || nr < 0 || nr >= grid.rows) continue;
        const nIdx = nr * grid.cols + nc;
        if (closed[nIdx] || !grid.walkable[nIdx]) continue;
        if (dc !== 0 && dr !== 0) {
          if (!grid.walkable[cur.r * grid.cols + nc] && !grid.walkable[nr * grid.cols + cur.c]) {
            continue;
          }
        }
        const nPos = this._gridWorldPos(grid, nc, nr);
        if (!this.hasDirectWalkableLine(curPos.x, curPos.z, nPos.x, nPos.z, Math.max(1.4, grid.step * 0.35))) {
          continue;
        }
        const tentativeG = gScore[cur.idx] + weight * grid.step;
        if (tentativeG < gScore[nIdx]) {
          cameFrom[nIdx] = cur.idx;
          gScore[nIdx] = tentativeG;
          heap.push({
            idx: nIdx,
            c: nc,
            r: nr,
            f: tentativeG + dist2D(nPos.x, nPos.z, goalTarget.x, goalTarget.z),
          });
        }
      }
    }

    const endIdx = bestGoalIdx >= 0 ? bestGoalIdx : bestFallbackIdx;
    const rawPath = [];
    let trace = endIdx;
    let safety = 0;
    while (trace >= 0 && safety++ < totalNodes) {
      const r = Math.floor(trace / grid.cols);
      const c = trace - r * grid.cols;
      rawPath.push(this._gridWorldPos(grid, c, r));
      if (trace === startNode.idx) break;
      trace = cameFrom[trace];
    }
    rawPath.reverse();
    const fullPath = [{ x: startX, z: startZ }, ...rawPath];
    if (bestGoalIdx >= 0 || bestFallbackDist < 18) {
      fullPath.push({ x: goalX, z: goalZ });
    }

    // String-pull smoothing while respecting walkability boundaries
    const smoothed = [];
    let anchorIdx = 0;
    while (anchorIdx < fullPath.length - 1) {
      let furthest = anchorIdx + 1;
      const limit = Math.min(fullPath.length - 1, anchorIdx + 24);
      for (let j = limit; j > anchorIdx + 1; j--) {
        if (
          this.hasDirectWalkableLine(
            fullPath[anchorIdx].x,
            fullPath[anchorIdx].z,
            fullPath[j].x,
            fullPath[j].z,
            1.6,
          )
        ) {
          furthest = j;
          break;
        }
      }
      smoothed.push(fullPath[furthest]);
      anchorIdx = furthest;
    }
    return smoothed.length > 0 ? smoothed : [{ x: goalX, z: goalZ }];
  }

  startToBoss(bossOrId) {
    const g = this.game;
    if (!g || g.sessionActive === false || g.isLoadingRegion) return false;
    if (g.riverActivities?.mode === "boating" || g.riverActivities?.mode === "cruise") {
      this._showNotice("Hãy rời thuyền trước khi tự động di chuyển đến Boss.");
      return false;
    }

    // Cleanly exit stationary dock/park activities before walking/riding to Boss
    if (g.riverActivities?.mode === "fishing") g.riverActivities.exitFishing();
    if (g.cafeLounge?.isActive?.()) g.cafeLounge.exitSeat();
    if (g.snackStalls?.isActive?.()) g.snackStalls.exitSnack();
    if (g.youthRides?.isActive?.()) g.youthRides.exitRide();
    if (g.binoculars?.isActive?.()) g.binoculars.exit();

    const boss =
      typeof bossOrId === "string"
        ? g.monsters?.getBossById?.(bossOrId)
        : (g.monsters?.getBossById?.(bossOrId?.id) || bossOrId);
    if (!boss || (!Number.isFinite(boss.x) && !Number.isFinite(boss.homeX))) {
      this._showNotice("Không tìm thấy tọa độ Boss trong khu vực hiện tại.");
      return false;
    }

    const goalX = boss.alive && Number.isFinite(boss.x) ? boss.x : (Number.isFinite(boss.homeX) ? boss.homeX : boss.x);
    const goalZ = boss.alive && Number.isFinite(boss.z) ? boss.z : (Number.isFinite(boss.homeZ) ? boss.homeZ : boss.z);

    if (g.autoCombat?.enabled) {
      g.autoCombat.setEnabled(false);
    }
    g.auto = false;

    const p = g.bike?.position || { x: 0, z: 0 };
    const now = Date.now();
    this.active = true;
    this.targetBossId = boss.id || null;
    this.targetBoss = { ...boss };
    this.regionId = g.world?.region?.id || null;
    this.goalX = goalX;
    this.goalZ = goalZ;
    this.waypoints = this.computeWaypoints(p.x, p.z, goalX, goalZ);
    this.waypointIndex = 0;
    this.lastPlanAt = now;
    this.lastPlanGoal = { x: goalX, z: goalZ };
    this.progressPos = { x: p.x, z: p.z };
    this.progressAt = now;
    this.stuckStartedAt = 0;
    this.replanCount = 0;

    this._showNotice(`🧭 Đang tự động di chuyển đến ${boss.name} (Lv.${boss.level})…`);
    this._emitStatus("start");
    g.syncMode?.();
    return true;
  }

  stop(reason = "cancelled") {
    if (!this.active) return false;
    const boss = this.targetBoss;
    this.active = false;
    this.targetBossId = null;
    this.targetBoss = null;
    this.waypoints = [];
    this.waypointIndex = 0;
    this.stuckStartedAt = 0;
    this.replanCount = 0;
    if (this.game?.bike?.motion) {
      this.game.bike.motion.speed = 0;
    }
    if (reason === "arrived" && boss) {
      this._showNotice(
        boss.alive === false
          ? `📍 Đã đến điểm hồi sinh của ${boss.name} (Lv.${boss.level}).`
          : `⚔ Đã đến vị trí ${boss.name} (Lv.${boss.level})!`,
      );
    } else if (reason === "blocked") {
      this._showNotice("⚠ Đường đi bị chặn, đã dừng tự động dẫn đường.");
    }
    this._emitStatus(reason);
    this.game?.syncMode?.();
    return true;
  }

  getStatus() {
    if (!this.active || !this.targetBoss) {
      return { active: false, targetBoss: null, distance: 0 };
    }
    const p = this.game?.bike?.position;
    const tx = Number.isFinite(this.goalX) ? this.goalX : this.targetBoss.x;
    const tz = Number.isFinite(this.goalZ) ? this.goalZ : this.targetBoss.z;
    const distance = p && Number.isFinite(p.x) && Number.isFinite(p.z) ? dist2D(p.x, p.z, tx, tz) : 0;
    return {
      active: true,
      targetBoss: { ...this.targetBoss, x: tx, z: tz },
      distance,
      remainingWaypoints: Math.max(0, this.waypoints.length - this.waypointIndex),
    };
  }

  manualMovement() {
    const i = this.game?.input;
    if (!i) return false;
    return Boolean(i.touchVector?.active || i.throttle || i.steer || i.brake);
  }

  step(_dt, now = Date.now()) {
    if (!this.active) return null;
    const g = this.game;
    if (
      !g ||
      g.sessionActive === false ||
      g.isLoadingRegion ||
      g.world?.region?.id !== this.regionId ||
      g.combatStats?.isKoActive?.() ||
      g.stun > 0 ||
      g.autoCombat?.enabled ||
      [g.riverActivities, g.cafeLounge, g.snackStalls, g.youthRides, g.binoculars].some((a) => a?.isActive?.())
    ) {
      this.stop("interrupted");
      return null;
    }

    if (this.manualMovement()) {
      this.stop("manual");
      return null;
    }

    if (this.targetBossId) {
      const liveBoss = g.monsters?.getBossById?.(this.targetBossId);
      if (liveBoss) {
        this.targetBoss = liveBoss;
        const nextGoalX = liveBoss.alive ? liveBoss.x : liveBoss.homeX;
        const nextGoalZ = liveBoss.alive ? liveBoss.z : liveBoss.homeZ;
        if (Number.isFinite(nextGoalX) && Number.isFinite(nextGoalZ)) {
          this.goalX = nextGoalX;
          this.goalZ = nextGoalZ;
        }
      }
    }

    const p = g.bike?.position;
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) {
      this.stop("invalid");
      return null;
    }

    const arriveDist = Math.max(3.8, (this.targetBoss?.radius || 1.3) + 2.4);
    const totalDist = dist2D(p.x, p.z, this.goalX, this.goalZ);
    if (totalDist <= arriveDist) {
      const faceHeading = Math.atan2(this.goalX - p.x, this.goalZ - p.z);
      if (g.bike?.motion) g.bike.motion.heading = faceHeading;
      if (g.bike?.rotation) g.bike.rotation.y = faceHeading;
      this.stop("arrived");
      return { throttle: 0, steer: 0, brake: true, sprint: false };
    }

    // Replan if moving Boss shifted far from planned goal
    if (
      this.lastPlanGoal &&
      now - this.lastPlanAt > 900 &&
      dist2D(this.goalX, this.goalZ, this.lastPlanGoal.x, this.lastPlanGoal.z) > 10
    ) {
      this.waypoints = this.computeWaypoints(p.x, p.z, this.goalX, this.goalZ);
      this.waypointIndex = 0;
      this.lastPlanAt = now;
      this.lastPlanGoal = { x: this.goalX, z: this.goalZ };
    }

    // Stuck detection & replanning
    if (!this.progressPos || dist2D(p.x, p.z, this.progressPos.x, this.progressPos.z) > 0.75) {
      this.progressPos = { x: p.x, z: p.z };
      this.progressAt = now;
      this.stuckStartedAt = 0;
      this.replanCount = 0;
    } else if (now - this.progressAt > 1100) {
      if (!this.stuckStartedAt) this.stuckStartedAt = now;
      if (now - this.stuckStartedAt > 4600 || this.replanCount >= 4) {
        this.stop("blocked");
        return null;
      }
      this.progressAt = now;
      this.replanCount++;
      this.waypoints = this.computeWaypoints(p.x, p.z, this.goalX, this.goalZ);
      this.waypointIndex = 0;
      this.lastPlanAt = now;
    }

    while (this.waypointIndex < this.waypoints.length - 1) {
      const wp = this.waypoints[this.waypointIndex];
      if (dist2D(p.x, p.z, wp.x, wp.z) <= 2.7) {
        this.waypointIndex++;
      } else {
        break;
      }
    }

    const wp = this.waypoints[this.waypointIndex] || { x: this.goalX, z: this.goalZ };
    const desiredHeading = Math.atan2(wp.x - p.x, wp.z - p.z);
    const curHeading = g.bike?.motion?.heading || 0;
    const delta = wrapAngle(desiredHeading - curHeading);
    const absDelta = Math.abs(delta);
    const onBike = g.bike?.transportMode === "bike";
    const steer = absDelta < 0.04 ? 0 : clamp(delta / (onBike ? 0.52 : 0.36), -1, 1);
    const throttle = absDelta > 1.75 ? 0.35 : absDelta > 0.85 ? 0.72 : 1.0;
    const sprint = absDelta < 0.7 && totalDist > 7;

    return { throttle, steer, brake: false, sprint };
  }

  dispose() {
    clearTimeout(this._noticeTimer);
    this.stop("disposed");
    this._onStatusChange = null;
  }
}
