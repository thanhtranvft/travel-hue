export const ORIGIN = { lat: 16.45647049444444, lon: 107.5780341111111 };
const lonScale = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);
export const project = ({ lat, lon }) => ({
  x: (lon - ORIGIN.lon) * lonScale,
  z: -(lat - ORIGIN.lat) * 111320,
});
export const unproject = ({ x, z }) => ({
  lat: ORIGIN.lat - z / 111320,
  lon: ORIGIN.lon + x / lonScale,
});
export function nearestPoint(point, line) {
  let result = { distance: Infinity };
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1],
      b = line[i],
      dx = b.x - a.x,
      dz = b.z - a.z,
      t = Math.max(
        0,
        Math.min(
          1,
          ((point.x - a.x) * dx + (point.z - a.z) * dz) /
            (dx * dx + dz * dz || 1),
        ),
      ),
      x = a.x + t * dx,
      z = a.z + t * dz,
      distance = Math.hypot(x - point.x, z - point.z);
    if (distance < result.distance)
      result = { x, z, distance, index: i, t, heading: Math.atan2(dx, dz) };
  }
  return result;
}
export function nearestSegmentPoint(px, pz, a, b, out) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const lenSq = dx * dx + dz * dz || 1;
  let t = ((px - a.x) * dx + (pz - a.z) * dz) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const x = a.x + t * dx;
  const z = a.z + t * dz;
  out.x = x;
  out.z = z;
  out.t = t;
  out.distance = Math.hypot(x - px, z - pz);
  out.dx = dx;
  out.dz = dz;
  return out;
}
export function inside(point, polygon) {
  let hit = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i],
      b = polygon[j];
    if (
      a.z > point.z !== b.z > point.z &&
      point.x < ((b.x - a.x) * (point.z - a.z)) / (b.z - a.z) + a.x
    )
      hit = !hit;
  }
  return hit;
}
const polyBoxCache = new WeakMap();
export function polyBox(points) {
  if (!Array.isArray(points) || points.length === 0) return null;
  let box = polyBoxCache.get(points);
  if (!box) {
    let minX = Infinity,
      maxX = -Infinity,
      minZ = Infinity,
      maxZ = -Infinity;
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (!p) continue;
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    box = { minX, maxX, minZ, maxZ };
    polyBoxCache.set(points, box);
  }
  return box;
}
export function insideBoxed(point, polygon) {
  const box = polyBox(polygon);
  if (!box) return false;
  if (
    point.x < box.minX ||
    point.x > box.maxX ||
    point.z < box.minZ ||
    point.z > box.maxZ
  ) {
    return false;
  }
  return inside(point, polygon);
}
export function anySegmentWithin(point, points, clearance) {
  const cSq = clearance * clearance;
  const px = point.x;
  const pz = point.z;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const minX = a.x < b.x ? a.x : b.x;
    const maxX = a.x > b.x ? a.x : b.x;
    if (px < minX - clearance || px > maxX + clearance) continue;
    const minZ = a.z < b.z ? a.z : b.z;
    const maxZ = a.z > b.z ? a.z : b.z;
    if (pz < minZ - clearance || pz > maxZ + clearance) continue;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const lenSq = dx * dx + dz * dz || 1;
    let t = ((px - a.x) * dx + (pz - a.z) * dz) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const ex = a.x + t * dx - px;
    const ez = a.z + t * dz - pz;
    if (ex * ex + ez * ez < cSq) return true;
  }
  return false;
}
export function polyHits(point, polygon, clearance = 0) {
  if (!Array.isArray(polygon) || polygon.length < 3) return false;
  const box = polyBox(polygon);
  if (
    box &&
    (point.x < box.minX - clearance ||
      point.x > box.maxX + clearance ||
      point.z < box.minZ - clearance ||
      point.z > box.maxZ + clearance)
  ) {
    return false;
  }
  if (inside(point, polygon)) return true;
  if (clearance <= 0) return false;
  return anySegmentWithin(point, polygon, clearance);
}
export function lineHits(point, line, clearance = 0) {
  if (!Array.isArray(line) || line.length < 2) return false;
  const box = polyBox(line);
  if (
    box &&
    (point.x < box.minX - clearance ||
      point.x > box.maxX + clearance ||
      point.z < box.minZ - clearance ||
      point.z > box.maxZ + clearance)
  ) {
    return false;
  }
  return anySegmentWithin(point, line, clearance);
}
export function joinLines(lines) {
  const remaining = lines.map((l) => l.slice()),
    rings = [];
  while (remaining.length) {
    let chain = remaining.shift(),
      changed = true;
    while (changed) {
      changed = false;
      for (let i = 0; i < remaining.length; i++) {
        const next = remaining[i],
          same = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) < 0.1;
        if (same(chain.at(-1), next[0])) chain.push(...next.slice(1));
        else if (same(chain.at(-1), next.at(-1)))
          chain.push(...next.slice(0, -1).reverse());
        else if (same(chain[0], next.at(-1)))
          chain = [...next.slice(0, -1), ...chain];
        else if (same(chain[0], next[0]))
          chain = [...next.slice(1).reverse(), ...chain];
        else continue;
        remaining.splice(i, 1);
        changed = true;
        break;
      }
    }
    if (
      chain.length > 3 &&
      Math.hypot(chain[0].x - chain.at(-1).x, chain[0].z - chain.at(-1).z) < 0.1
    )
      rings.push(chain);
  }
  return rings;
}
export function routeOnWays(ways, start, end) {
  const nodes = new Map(),
    key = (p) => `${p.x.toFixed(2)},${p.z.toFixed(2)}`;
  for (const way of ways)
    for (let i = 0; i < way.points.length; i++) {
      const p = way.points[i],
        id = key(p);
      if (!nodes.has(id)) nodes.set(id, { p, edges: [] });
      if (i) {
        const a = way.points[i - 1],
          aid = key(a),
          cost = Math.hypot(a.x - p.x, a.z - p.z);
        nodes.get(id).edges.push({ id: aid, cost });
        nodes.get(aid).edges.push({ id, cost });
      }
    }
  const nearest = (point) => {
    let selected = null,
      distance = Infinity;
    for (const [id, node] of nodes) {
      const d = Math.hypot(point.x - node.p.x, point.z - node.p.z);
      if (d < distance) {
        distance = d;
        selected = id;
      }
    }
    return selected;
  };
  const from = nearest(start),
    to = nearest(end);
  if (!from || !to) throw new Error("Không có dữ liệu đường");
  const distances = new Map([[from, 0]]),
    previous = new Map(),
    pending = new Set([from]);
  while (pending.size) {
    let current = null,
      cost = Infinity;
    for (const id of pending) {
      if (distances.get(id) < cost) {
        current = id;
        cost = distances.get(id);
      }
    }
    pending.delete(current);
    if (current === to) break;
    for (const edge of nodes.get(current).edges) {
      const value = cost + edge.cost;
      if (value < (distances.get(edge.id) ?? Infinity)) {
        distances.set(edge.id, value);
        previous.set(edge.id, current);
        pending.add(edge.id);
      }
    }
  }
  if (!distances.has(to))
    throw new Error("Các đoạn OSM chưa nối được thành tuyến");
  const points = [];
  for (let id = to; id; id = previous.get(id)) {
    points.unshift(nodes.get(id).p);
    if (id === from) break;
  }
  if (points.length < 2) throw new Error("Tuyến OSM quá ngắn");
  return points;
}
