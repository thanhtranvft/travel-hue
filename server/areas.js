import { joinLines, project } from "../src/core/shared/geography/geometry.js";

export function buildAreaRecord(area, data) {
  const pointsOf = (feature) =>
    (feature?.geometry || [])
      .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon))
      .map(project);
  const elements = data?.elements || [];
  const roads = elements
    .filter(
      (f) =>
        f.type === "way" &&
        f.tags?.highway &&
        f.geometry?.length > 1 &&
        !["steps", "construction", "proposed"].includes(f.tags.highway),
    )
    .map((f) => ({ ...f, points: pointsOf(f) }));
  const riverFeature = elements.find((f) => f.id === 2393612);
  const riverRings = riverFeature
    ? riverFeature.type === "way"
      ? [pointsOf(riverFeature)]
      : joinLines(
          (riverFeature.members || [])
            .filter((m) => m.role === "outer" && m.geometry)
            .map(pointsOf),
        )
    : [];
  return { ...area, region: data.region, roads, riverRings };
}

export function buildAreasMap(catalog, osmById) {
  const areas = new Map();
  for (const area of catalog.areas.items.filter(
    (a) => a.enabled !== false && a.disabled !== true,
  )) {
    if (!/^[a-z0-9-]+$/.test(area.id)) throw new Error("Invalid area id");
    const data = osmById instanceof Map ? osmById.get(area.id) : osmById?.[area.id];
    if (!data) continue;
    areas.set(area.id, buildAreaRecord(area, data));
  }
  return areas;
}
