import catalog from "../src/data/app-config.json" with { type: "json" };
import quocHocOsm from "../src/modules/areas/quoc-hoc/model/osm.json" with { type: "json" };
import truongTienOsm from "../src/modules/areas/truong-tien/model/osm.json" with { type: "json" };
import nguyenChiDieuOsm from "../src/modules/areas/nguyen-chi-dieu/model/osm.json" with { type: "json" };
import quangTrungOsm from "../src/modules/areas/quang-trung/model/osm.json" with { type: "json" };
import southBankOsm from "../src/modules/areas/south-bank/model/osm.json" with { type: "json" };
import northBankOsm from "../src/modules/areas/north-bank/model/osm.json" with { type: "json" };
import imperialCityOsm from "../src/modules/areas/imperial-city/model/osm.json" with { type: "json" };
import { buildAreasMap } from "../server/areas.js";

const OSM_BY_AREA = {
  "quoc-hoc": quocHocOsm,
  "truong-tien": truongTienOsm,
  "nguyen-chi-dieu": nguyenChiDieuOsm,
  "quang-trung": quangTrungOsm,
  "south-bank": southBankOsm,
  "north-bank": northBankOsm,
  "imperial-city": imperialCityOsm,
};

export function createWorkerAreasMap() {
  return buildAreasMap(catalog, OSM_BY_AREA);
}
