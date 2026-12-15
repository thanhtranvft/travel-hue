import catalog from "../src/data/app-config.json" with { type: "json" };
import quocHocOsm from "../src/modules/areas/quoc-hoc/model/osm.json" with { type: "json" };
import truongTienOsm from "../src/modules/areas/truong-tien/model/osm.json" with { type: "json" };
import nguyenChiDieuOsm from "../src/modules/areas/nguyen-chi-dieu/model/osm.json" with { type: "json" };
import quangTrungOsm from "../src/modules/areas/quang-trung/model/osm.json" with { type: "json" };
import { buildAreaRecord } from "../server/areas.js";

const OSM_BY_AREA = {
  "quoc-hoc": quocHocOsm,
  "truong-tien": truongTienOsm,
  "nguyen-chi-dieu": nguyenChiDieuOsm,
  "quang-trung": quangTrungOsm,
};

export function createWorkerAreasMap() {
  const areaConfigById = new Map();
  for (const area of catalog.areas.items) {
    if (area.enabled === false || area.disabled === true) continue;
    if (!/^[a-z0-9-]+$/.test(area.id)) throw new Error("Invalid area id");
    if (!OSM_BY_AREA[area.id]) continue;
    areaConfigById.set(area.id, area);
  }
  const built = new Map();
  const buildOne = (id) => {
    if (built.has(id)) return built.get(id);
    const cfg = areaConfigById.get(id);
    const data = OSM_BY_AREA[id];
    if (!cfg || !data) return undefined;
    const record = buildAreaRecord(cfg, data);
    built.set(id, record);
    return record;
  };
  return {
    get size() {
      return areaConfigById.size;
    },
    has(id) {
      return areaConfigById.has(id);
    },
    get(id) {
      return buildOne(id);
    },
    keys() {
      return areaConfigById.keys();
    },
    *values() {
      for (const id of areaConfigById.keys()) {
        yield buildOne(id);
      }
    },
    *entries() {
      for (const id of areaConfigById.keys()) {
        yield [id, buildOne(id)];
      }
    },
    [Symbol.iterator]() {
      return this.entries();
    },
  };
}
