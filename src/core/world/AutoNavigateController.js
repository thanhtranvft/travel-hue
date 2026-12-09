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

const FEELER_OFFSETS = [
  0.34,
  -0.34,
  0.68,
  -0.68,
  1.04,
  -1.04,
  1.42,
  -1.42,
  1.82,
  -1.82,
  2.26,
  -2.26,
];

const BLOCKED_SPOT_TTL_MS = 18_000;
const MAX_BLOCKED_SPOTS = 28;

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
    this._navGridWorld = null;
    this._blockedSpots = [];
    this._avoidBiasSign = 1;
    this._reverseUntil = 0;
    this._reverseSteerSign = 1;
    this._escapeWaypoint = null;
    this._escapeUntil = 0;
    this._onStatusChange = null;
  }

  onStatusChange(fn) {
    this._onStatusChange = typeof fn === "function" ? fn : null;
  }

  _emitStatus(reason = "update") {
    this._onStatusChange?.(this.getStatus(), reason);
  }

  _showNotice(text) {
    const el =
      this.game?.hud?.quickFeedback ||
      (typeof document !== "undefined" ? document.querySelector("#quick-feedback-pill") : null);
    if (!el || !text) return;
    el.textContent = text;
    el.hidden = false;
    clearTimeout(this._noticeTimer);
    this._noticeTimer = setTimeout(() => {
      if (el.textContent === text) el.hidden = true;
    }, 2800);
  }

  _pruneBlockedSpots(now = Date.now()) {
    if (!this._blockedSpots.length) return;
    this._blockedSpots = this._blockedSpots.filter((s) => s.until > now);
  }

  _recordBlockedSpot(x, z, radius = 2.4, now = Date.now()) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    this._pruneBlockedSpots(now);
    const existing = this._blockedSpots.find((s) => dist2D(s.x, s.z, x, z) < 1.8);
    if (existing) {
      existing.until = now + BLOCKED_SPOT_TTL_MS;
      existing.radius = Math.max(existing.radius, radius);
      return;
    }
    this._blockedSpots.push({ x, z, radius, until: now + BLOCKED_SPOT_TTL_MS });
    if (this._blockedSpots.length > MAX_BLOCKED_SPOTS) {
      this._blockedSpots.shift();
    }
  }

  _isTemporarilyBlocked(x, z, startX = NaN, startZ = NaN, goalX = NaN, goalZ = NaN) {
    if (!this._blockedSpots.length) return false;
    // Never mask out the player's own immediate start or final goal radius
    if (Number.isFinite(startX) && Number.isFinite(startZ) && dist2D(x, z, startX, startZ) < 1.35) {
      return false;
    }
    if (Number.isFinite(goalX) && Number.isFinite(goalZ) && dist2D(x, z, goalX, goalZ) < 1.6) {
      return false;
    }
    for (let i = 0; i < this._blockedSpots.length; i++) {
      const spot = this._blockedSpots[i];
      if (dist2D(x, z, spot.x, spot.z) <= spot.radius) {
        return true;
      }
    }
    return false;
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
    const y =
      typeof world.groundAt === "function"
        ? world.groundAt(x, z, Number.isFinite(refY) ? refY : 0.35)
        : Number.isFinite(refY)
          ? refY
          : 0.25;
    if (!Number.isFinite(y)) return false;
    return Boolean(world.canRide?.(x, z, y));
  }

  hasDirectWalkableLine(ax, az, bx, bz, stepLen = 0.65, refY = null, clearance = 0) {
    const d = dist2D(ax, az, bx, bz);
    if (d <= 0.25) return true;
    const step = Math.max(0.35, Math.min(stepLen || 0.65, 0.8));
    const steps = Math.max(1, Math.ceil(d / step));
    const world = this.game?.world;
    let curY = Number.isFinite(refY)
      ? refY
      : typeof world?.groundAt === "function"
        ? world.groundAt(ax, az, 0.35)
        : 0.25;
    const invD = 1 / d;
    const perpX = -(bz - az) * invD;
    const perpZ = (bx - ax) * invD;
    const checkLateral = clearance > 0.08 && d > 1.0;

    for (let i = 1; i <= steps; i++) {
      const u = i / steps;
      const px = ax + (bx - ax) * u;
      const pz = az + (bz - az) * u;
      const gy = typeof world?.groundAt === "function" ? world.groundAt(px, pz, curY) : curY;
      if (!Number.isFinite(gy) || !world?.canRide?.(px, pz, gy)) {
        return false;
      }
      if (checkLateral && i < steps && (i === 1 || i % 2 === 0)) {
        const lx = px + perpX * clearance;
        const lz = pz + perpZ * clearance;
        const rx = px - perpX * clearance;
        const rz = pz - perpZ * clearance;
        const ly = typeof world?.groundAt === "function" ? world.groundAt(lx, lz, gy) : gy;
        const ry = typeof world?.groundAt === "function" ? world.groundAt(rx, rz, gy) : gy;
        if (!Number.isFinite(ly) || !world?.canRide?.(lx, lz, ly)) return false;
        if (!Number.isFinite(ry) || !world?.canRide?.(rx, rz, ry)) return false;
      }
      curY = gy;
    }
    return true;
  }

  _snapGoalPoint(goalX, goalZ, maxRadius = 6.5, refY = null) {
    if (this._canStandPoint(goalX, goalZ, refY)) {
      return { x: goalX, z: goalZ };
    }
    const radii = [1.2, 2.2, 3.4, 4.8, maxRadius];
    for (let rIdx = 0; rIdx < radii.length; rIdx++) {
      const r = radii[rIdx];
      if (r > maxRadius) break;
      for (let aIdx = 0; aIdx < 12; aIdx++) {
        const a = (aIdx * Math.PI) / 6;
        const cx = goalX + Math.cos(a) * r;
        const cz = goalZ + Math.sin(a) * r;
        if (this._canStandPoint(cx, cz, refY)) {
          return { x: cx, z: cz };
        }
      }
    }
    return { x: goalX, z: goalZ };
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
    const step = Math.max(4, Math.min(7, Math.ceil(Math.max(spanX, spanZ) / 165)));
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

  _nearestWalkableNodes(grid, x, z, maxRing = 6, ignoreBlocked = false, startX = NaN, startZ = NaN, goalX = NaN, goalZ = NaN) {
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
          if (!ignoreBlocked && this._isTemporarilyBlocked(pt.x, pt.z, startX, startZ, goalX, goalZ)) {
            continue;
          }
          found.push({ c, r, idx, x: pt.x, z: pt.z, d: dist2D(x, z, pt.x, pt.z) });
        }
      }
      if (found.length >= 4) break;
    }
    found.sort((a, b) => a.d - b.d);
    return found.slice(0, 4);
  }

  _smoothPath(fullPath, clearance = 0.55) {
    if (!fullPath || fullPath.length <= 1) return fullPath || [];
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
            0.65,
            null,
            clearance,
          )
        ) {
          furthest = j;
          break;
        }
      }
      smoothed.push(fullPath[furthest]);
      anchorIdx = furthest;
    }
    return smoothed;
  }

  /**
   * High-resolution local A* (1.85m step over a ±42m box around start) to thread
   * narrow gates, fence gaps, tree clusters, and blocked pockets missed by the coarse grid.
   */
  _computeLocalBypass(startX, startZ, targetX, targetZ, refY = null) {
    const step = 1.85;
    const halfSpan = 42;
    const minX = Math.min(startX, targetX) - 18;
    const maxX = Math.max(startX, targetX) + 18;
    const minZ = Math.min(startZ, targetZ) - 18;
    const maxZ = Math.max(startZ, targetZ) + 18;
    const clampMinX = Math.max(minX, startX - halfSpan);
    const clampMaxX = Math.min(maxX, startX + halfSpan);
    const clampMinZ = Math.max(minZ, startZ - halfSpan);
    const clampMaxZ = Math.min(maxZ, startZ + halfSpan);
    const cols = clamp(Math.floor((clampMaxX - clampMinX) / step) + 1, 5, 48);
    const rows = clamp(Math.floor((clampMaxZ - clampMinZ) / step) + 1, 5, 48);
    const total = cols * rows;
    const walkable = new Uint8Array(total);

    for (let r = 0; r < rows; r++) {
      const z = clampMinZ + r * step;
      for (let c = 0; c < cols; c++) {
        const x = clampMinX + c * step;
        if (!this._canStandPoint(x, z, refY)) continue;
        walkable[r * cols + c] = 1;
      }
    }

    const startC = clamp(Math.round((startX - clampMinX) / step), 0, cols - 1);
    const startR = clamp(Math.round((startZ - clampMinZ) / step), 0, rows - 1);
    const goalC = clamp(Math.round((targetX - clampMinX) / step), 0, cols - 1);
    const goalR = clamp(Math.round((targetZ - clampMinZ) / step), 0, rows - 1);

    const findNearestLocal = (c0, r0) => {
      for (let ring = 0; ring <= 4; ring++) {
        let best = null;
        for (let dr = -ring; dr <= ring; dr++) {
          for (let dc = -ring; dc <= ring; dc++) {
            if (Math.abs(dr) !== ring && Math.abs(dc) !== ring) continue;
            const c = c0 + dc;
            const r = r0 + dr;
            if (c < 0 || c >= cols || r < 0 || r >= rows) continue;
            const idx = r * cols + c;
            if (!walkable[idx]) continue;
            const d = Math.hypot(dc, dr);
            if (!best || d < best.d) best = { c, r, idx, d };
          }
        }
        if (best) return best;
      }
      return null;
    };

    const sNode = findNearestLocal(startC, startR);
    const gNode = findNearestLocal(goalC, goalR);
    if (!sNode || !gNode) return null;

    const posOf = (c, r) => ({ x: clampMinX + c * step, z: clampMinZ + r * step });
    const gPos = posOf(gNode.c, gNode.r);

    const gScore = new Float32Array(total);
    gScore.fill(Infinity);
    const cameFrom = new Int32Array(total);
    cameFrom.fill(-1);
    const closed = new Uint8Array(total);
    const heap = new MinHeap();

    const sPos = posOf(sNode.c, sNode.r);
    gScore[sNode.idx] = 0;
    heap.push({
      idx: sNode.idx,
      c: sNode.c,
      r: sNode.r,
      f: dist2D(sPos.x, sPos.z, gPos.x, gPos.z),
    });

    let foundGoal = false;
    let bestIdx = sNode.idx;
    let bestGoalDist = dist2D(sPos.x, sPos.z, gPos.x, gPos.z);
    let iters = 0;

    while (heap.size > 0 && iters++ < total * 2) {
      const cur = heap.pop();
      if (closed[cur.idx]) continue;
      if (cur.idx === gNode.idx) {
        foundGoal = true;
        bestIdx = cur.idx;
        break;
      }
      closed[cur.idx] = 1;
      const cPos = posOf(cur.c, cur.r);
      const gd = dist2D(cPos.x, cPos.z, gPos.x, gPos.z);
      if (gd < bestGoalDist) {
        bestGoalDist = gd;
        bestIdx = cur.idx;
      }

      for (let i = 0; i < NEIGHBORS.length; i++) {
        const [dc, dr, weight] = NEIGHBORS[i];
        const nc = cur.c + dc;
        const nr = cur.r + dr;
        if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
        const nIdx = nr * cols + nc;
        if (closed[nIdx] || !walkable[nIdx]) continue;
        if (dc !== 0 && dr !== 0) {
          if (!walkable[cur.r * cols + nc] && !walkable[nr * cols + cur.c]) continue;
        }
        const nPos = posOf(nc, nr);
        if (!this.hasDirectWalkableLine(cPos.x, cPos.z, nPos.x, nPos.z, 0.55, refY)) continue;
        const blockedPenalty = this._isTemporarilyBlocked(nPos.x, nPos.z, startX, startZ, targetX, targetZ)
          ? 28
          : 0;
        const tentativeG = gScore[cur.idx] + weight * step + blockedPenalty;
        if (tentativeG < gScore[nIdx]) {
          cameFrom[nIdx] = cur.idx;
          gScore[nIdx] = tentativeG;
          heap.push({
            idx: nIdx,
            c: nc,
            r: nr,
            f: tentativeG + dist2D(nPos.x, nPos.z, gPos.x, gPos.z),
          });
        }
      }
    }

    if (!foundGoal && bestGoalDist > dist2D(startX, startZ, targetX, targetZ) - 1.5) {
      return null;
    }

    const raw = [];
    let trace = bestIdx;
    let safety = 0;
    while (trace >= 0 && safety++ < total) {
      const r = Math.floor(trace / cols);
      const c = trace - r * cols;
      raw.push(posOf(c, r));
      if (trace === sNode.idx) break;
      trace = cameFrom[trace];
    }
    raw.reverse();
    if (!raw.length) return null;
    const full = [{ x: startX, z: startZ }, ...raw];
    if (foundGoal && this.hasDirectWalkableLine(raw[raw.length - 1].x, raw[raw.length - 1].z, targetX, targetZ, 0.65, refY)) {
      full.push({ x: targetX, z: targetZ });
    }
    const smoothed = this._smoothPath(full, 0.45);
    return smoothed.length ? smoothed : null;
  }

  computeWaypoints(startX, startZ, goalX, goalZ, options = null) {
    const startY = this.game?.bike?.position?.y;
    const snappedGoal = this._snapGoalPoint(goalX, goalZ, 6.5, startY);
    const planGoalX = snappedGoal.x;
    const planGoalZ = snappedGoal.z;

    const dist = dist2D(startX, startZ, planGoalX, planGoalZ);
    if (dist <= 3.2 && this.hasDirectWalkableLine(startX, startZ, planGoalX, planGoalZ, 0.55, startY)) {
      return [{ x: planGoalX, z: planGoalZ }];
    }
    if (
      !options?.forceDetour &&
      !this._blockedSpots.length &&
      this.hasDirectWalkableLine(startX, startZ, planGoalX, planGoalZ, 0.65, startY, 0.45)
    ) {
      return [{ x: planGoalX, z: planGoalZ }];
    }

    // For short/medium routes or forced detour near obstacles, try fine 1.85m local A* first
    if (dist <= 44) {
      const localDirect = this._computeLocalBypass(startX, startZ, planGoalX, planGoalZ, startY);
      if (localDirect && localDirect.length > 0) {
        const last = localDirect[localDirect.length - 1];
        if (dist2D(last.x, last.z, planGoalX, planGoalZ) <= 4.5) {
          return localDirect;
        }
      }
    }

    const grid = this._ensureNavGrid();
    if (!grid) {
      return [{ x: planGoalX, z: planGoalZ }];
    }

    const startNodes = this._nearestWalkableNodes(grid, startX, startZ, 6, false, startX, startZ, planGoalX, planGoalZ);
    const startNodesFallback = startNodes.length
      ? startNodes
      : this._nearestWalkableNodes(grid, startX, startZ, 8, true);
    const goalNodes = this._nearestWalkableNodes(grid, planGoalX, planGoalZ, 6, false, startX, startZ, planGoalX, planGoalZ);
    const goalNodesFallback = goalNodes.length
      ? goalNodes
      : this._nearestWalkableNodes(grid, planGoalX, planGoalZ, 8, true);

    if (!startNodesFallback.length || !goalNodesFallback.length) {
      return this._computeLocalBypass(startX, startZ, planGoalX, planGoalZ, startY) || [{ x: planGoalX, z: planGoalZ }];
    }

    const goalTarget =
      goalNodesFallback.find((n) => this.hasDirectWalkableLine(n.x, n.z, planGoalX, planGoalZ, 0.65)) ||
      goalNodesFallback[0];
    const startNode =
      startNodesFallback.find((n) => this.hasDirectWalkableLine(startX, startZ, n.x, n.z, 0.65, startY)) ||
      startNodesFallback[0];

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
    const maxIterations = Math.min(28000, totalNodes * 2);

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
        if (!this.hasDirectWalkableLine(curPos.x, curPos.z, nPos.x, nPos.z, 0.65)) {
          continue;
        }
        const blockedPenalty = this._isTemporarilyBlocked(nPos.x, nPos.z, startX, startZ, planGoalX, planGoalZ)
          ? 42
          : 0;
        const tentativeG = gScore[cur.idx] + weight * grid.step + blockedPenalty;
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
      fullPath.push({ x: planGoalX, z: planGoalZ });
    }

    let smoothed = this._smoothPath(fullPath, 0.55);
    if (!smoothed.length) smoothed = [{ x: planGoalX, z: planGoalZ }];

    // If first leg from player to smoothed[0] is blocked or hits a jammed spot (coarse grid bridge),
    // splice in a 1.85m local bypass to an intermediate coarse waypoint ~16-36m ahead!
    const firstWp = smoothed[0];
    if (
      options?.forceDetour ||
      !this.hasDirectWalkableLine(startX, startZ, firstWp.x, firstWp.z, 0.6, startY) ||
      this._isTemporarilyBlocked(firstWp.x, firstWp.z, startX, startZ, planGoalX, planGoalZ)
    ) {
      let stitchIdx = 0;
      for (let i = 0; i < smoothed.length; i++) {
        const dFromStart = dist2D(startX, startZ, smoothed[i].x, smoothed[i].z);
        if (dFromStart >= 12 && dFromStart <= 40) {
          stitchIdx = i;
          break;
        }
      }
      const localTarget = smoothed[stitchIdx];
      const localPatch = this._computeLocalBypass(startX, startZ, localTarget.x, localTarget.z, startY);
      if (localPatch && localPatch.length > 0) {
        smoothed = [...localPatch, ...smoothed.slice(stitchIdx + 1)];
      }
    }

    return smoothed.length > 0 ? smoothed : [{ x: planGoalX, z: planGoalZ }];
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
        : g.monsters?.getBossById?.(bossOrId?.id) || bossOrId;
    if (!boss || (!Number.isFinite(boss.x) && !Number.isFinite(boss.homeX))) {
      this._showNotice("Không tìm thấy tọa độ Boss trong khu vực hiện tại.");
      return false;
    }

    const goalX = boss.alive && Number.isFinite(boss.x) ? boss.x : Number.isFinite(boss.homeX) ? boss.homeX : boss.x;
    const goalZ = boss.alive && Number.isFinite(boss.z) ? boss.z : Number.isFinite(boss.homeZ) ? boss.homeZ : boss.z;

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
    this._blockedSpots = [];
    this._avoidBiasSign = 1;
    this._reverseUntil = 0;
    this._escapeWaypoint = null;
    this._escapeUntil = 0;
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
    this._blockedSpots = [];
    this._reverseUntil = 0;
    this._escapeWaypoint = null;
    this._escapeUntil = 0;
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

  _probeRayClearance(px, pz, heading, maxDist, refY) {
    const steps = 6;
    const stepLen = maxDist / steps;
    let clearDist = 0;
    for (let i = 1; i <= steps; i++) {
      const d = i * stepLen;
      const cx = px + Math.sin(heading) * d;
      const cz = pz + Math.cos(heading) * d;
      if (!this._canStandPoint(cx, cz, refY)) {
        break;
      }
      clearDist = d;
    }
    return clearDist;
  }

  _pickFeelerHeading(px, pz, desiredHeading, maxProbeDist, refY) {
    const probeDist = clamp(maxProbeDist, 1.4, 4.2);
    const directClear = this._probeRayClearance(px, pz, desiredHeading, probeDist, refY);
    if (directClear >= probeDist - 0.15) {
      return { heading: desiredHeading, blockedClose: false, clearDist: directClear };
    }

    let bestHeading = desiredHeading;
    let bestScore = -Infinity;
    let bestClear = directClear;
    let chosenSide = 0;

    for (let i = 0; i < FEELER_OFFSETS.length; i++) {
      const off = FEELER_OFFSETS[i];
      const candH = wrapAngle(desiredHeading + off);
      const clearDist = this._probeRayClearance(px, pz, candH, 4.4, refY);
      if (clearDist < 0.75) continue;

      const endX = px + Math.sin(candH) * Math.min(2.6, clearDist);
      const endZ = pz + Math.cos(candH) * Math.min(2.6, clearDist);
      const tempPenalty = this._isTemporarilyBlocked(endX, endZ, px, pz, this.goalX, this.goalZ) ? 3.5 : 0;
      const side = Math.sign(off);
      const biasBonus = side === this._avoidBiasSign ? 0.65 : 0;
      const score = clearDist * 2.2 - Math.abs(off) * 1.35 + biasBonus - tempPenalty;
      if (score > bestScore) {
        bestScore = score;
        bestHeading = candH;
        bestClear = clearDist;
        chosenSide = side;
      }
    }

    if (chosenSide !== 0) {
      this._avoidBiasSign = chosenSide;
    }

    return {
      heading: bestHeading,
      blockedClose: directClear < 1.15,
      clearDist: bestClear,
    };
  }

  _findEscapeSubWaypoint(px, pz, blockedHeading, refY) {
    const dists = [2.6, 4.6, 7.2, 10.5];
    const sideFirst = this._avoidBiasSign >= 0 ? 1 : -1;
    const angles = [
      sideFirst * 1.15,
      -sideFirst * 1.15,
      sideFirst * 1.75,
      -sideFirst * 1.75,
      sideFirst * 2.35,
      -sideFirst * 2.35,
      Math.PI,
    ];
    let best = null;
    let bestScore = -Infinity;

    for (let rIdx = 0; rIdx < dists.length; rIdx++) {
      const r = dists[rIdx];
      for (let aIdx = 0; aIdx < angles.length; aIdx++) {
        const ang = wrapAngle(blockedHeading + angles[aIdx]);
        const cx = px + Math.sin(ang) * r;
        const cz = pz + Math.cos(ang) * r;
        if (!this._canStandPoint(cx, cz, refY)) continue;
        if (this._isTemporarilyBlocked(cx, cz, px, pz, this.goalX, this.goalZ)) continue;
        if (!this.hasDirectWalkableLine(px, pz, cx, cz, 0.55, refY)) continue;
        const goalDist = dist2D(cx, cz, this.goalX, this.goalZ);
        const score = r * 1.4 - goalDist * 0.15;
        if (score > bestScore) {
          bestScore = score;
          best = { x: cx, z: cz };
        }
      }
      if (best) return best;
    }
    return null;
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

    // Wait cleanly through transient pedestrian/traffic stuns without aborting navigation
    if (g.stun > 0) {
      this.progressAt = now;
      this.stuckStartedAt = 0;
      return { throttle: 0, steer: 0, brake: true, sprint: false };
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

    this._pruneBlockedSpots(now);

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

    const onBike = g.bike?.transportMode === "bike";
    const curHeading = g.bike?.motion?.heading || 0;

    // Stuck detection, blocked-spot marking, active escape & replanning
    if (!this.progressPos || dist2D(p.x, p.z, this.progressPos.x, this.progressPos.z) > 0.72) {
      this.progressPos = { x: p.x, z: p.z };
      this.progressAt = now;
      this.stuckStartedAt = 0;
      this.replanCount = 0;
    } else if (now - this.progressAt > 800) {
      if (!this.stuckStartedAt) this.stuckStartedAt = now;
      if (now - this.stuckStartedAt > 14000 || this.replanCount >= 10) {
        this.stop("blocked");
        return null;
      }

      const activeWp = this.waypoints[this.waypointIndex] || { x: this.goalX, z: this.goalZ };
      const blockedHeading = Math.atan2(activeWp.x - p.x, activeWp.z - p.z);
      this._recordBlockedSpot(
        p.x + Math.sin(curHeading) * 1.4,
        p.z + Math.cos(curHeading) * 1.4,
        2.5,
        now,
      );
      this._recordBlockedSpot(
        p.x + Math.sin(blockedHeading) * 1.8,
        p.z + Math.cos(blockedHeading) * 1.8,
        2.5,
        now,
      );

      if (this.replanCount % 2 === 1) {
        this._avoidBiasSign = -this._avoidBiasSign;
      }

      // On bike against wall, reverse briefly if space behind is open
      if (onBike && this._probeRayClearance(p.x, p.z, wrapAngle(curHeading + Math.PI), 1.6, p.y) >= 1.1) {
        this._reverseUntil = now + 440;
        this._reverseSteerSign = this._avoidBiasSign;
      } else {
        const escapePt = this._findEscapeSubWaypoint(p.x, p.z, curHeading, p.y);
        if (escapePt) {
          this._escapeWaypoint = escapePt;
          this._escapeUntil = now + 1100;
        }
      }

      this.progressAt = now;
      this.replanCount++;
      this.waypoints = this.computeWaypoints(p.x, p.z, this.goalX, this.goalZ, { forceDetour: true });
      this.waypointIndex = 0;
      this.lastPlanAt = now;
    }

    // Active reverse recovery maneuver for bike mode when pinned nose-in
    if (onBike && now < this._reverseUntil) {
      return {
        throttle: -0.75,
        steer: this._reverseSteerSign,
        brake: false,
        sprint: false,
      };
    }

    // Clear temporary escape sub-waypoint once reached or expired
    if (this._escapeWaypoint) {
      if (now > this._escapeUntil || dist2D(p.x, p.z, this._escapeWaypoint.x, this._escapeWaypoint.z) <= 1.5) {
        this._escapeWaypoint = null;
      }
    }

    while (this.waypointIndex < this.waypoints.length - 1) {
      const wp = this.waypoints[this.waypointIndex];
      if (dist2D(p.x, p.z, wp.x, wp.z) <= 2.7) {
        this.waypointIndex++;
        continue;
      }
      const nextWp = this.waypoints[this.waypointIndex + 1];
      if (
        nextWp &&
        this.hasDirectWalkableLine(p.x, p.z, nextWp.x, nextWp.z, 0.65, p.y, 0.5)
      ) {
        this.waypointIndex++;
        continue;
      }
      break;
    }

    const wp = this._escapeWaypoint || this.waypoints[this.waypointIndex] || { x: this.goalX, z: this.goalZ };
    const wpDist = dist2D(p.x, p.z, wp.x, wp.z);
    const rawHeading = Math.atan2(wp.x - p.x, wp.z - p.z);
    const feeler = this._pickFeelerHeading(p.x, p.z, rawHeading, Math.min(wpDist, 3.6), p.y);
    const desiredHeading = feeler.heading;

    const delta = wrapAngle(desiredHeading - curHeading);
    const absDelta = Math.abs(delta);
    const steer = absDelta < 0.04 ? 0 : clamp(delta / (onBike ? 0.52 : 0.36), -1, 1);

    let throttle = absDelta > 1.75 ? 0.32 : absDelta > 0.85 ? 0.72 : 1.0;
    const forwardClear = this._probeRayClearance(p.x, p.z, curHeading, 1.5, p.y);
    if (forwardClear < 0.85 && absDelta > 0.38) {
      // Pivot toward the open feeler direction before driving straight into the obstacle
      throttle = onBike ? 0.16 : 0.12;
    } else if (feeler.blockedClose && absDelta > 0.5) {
      throttle = Math.min(throttle, 0.35);
    }

    const sprint = absDelta < 0.6 && totalDist > 7 && forwardClear >= 1.45;
    return { throttle, steer, brake: false, sprint };
  }

  dispose() {
    clearTimeout(this._noticeTimer);
    this.stop("disposed");
    this._onStatusChange = null;
  }
}
