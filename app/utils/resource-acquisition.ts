import type { ResourceDetail, ResourceLocation } from "../types";

// Explicit IDs: new refinement materials must not be assumed to be event rewards.
const eventRefinementMaterials = new Set([
  "200103", "200104", "200105", "200106", "200108", "200109", "200110",
  "200112", "200113", "200114", "200115", "200117", "200119", "200120",
  "200121", "200122", "200123", "200124", "200125", "200126", "200127",
  "200128", "200129", "200130",
]);

// Source references for the non-event exceptions:
// https://moegirl.uk/原神/钓鱼
// https://www.gamersky.com/handbook/202311/1668864.shtml
const refinementSources: Record<string, string> = {
  "200107": "钓鱼兑换 · 稻妻钓鱼协会",
  "200111": "钓鱼兑换 · 须弥钓鱼协会",
  "200116": "钓鱼兑换 · 枫丹钓鱼协会",
  "200118": "任务与兑换 · 完成「溪舟的尾波」后，在安眠处的小喷泉呈上「枯竭之螺杯」转化获得。",
};

export function materialAcquisitionSources(detail: ResourceDetail): string[] {
  const sources = [...new Set((detail.sources || []).map((s) => s.trim()).filter(Boolean))];
  if (sources.length) return sources;
  if (detail.subcategory === "武器精炼") {
    if (refinementSources[detail.id]) return [refinementSources[detail.id]!];
    if (eventRefinementMaterials.has(detail.id)) return ["活动获取"];
  }
  if (detail.enemies?.length) return detail.enemies.map((enemy) => `${enemy.name}掉落`);
  if (detail.recipes?.length) {
    const methods = [...new Set(detail.recipes.map((r) => r.method || "合成"))];
    return [`${methods.join("、")}获取 · 配方见下方`];
  }
  return [];
}

export function resourceMapLocations(
  location: ResourceLocation | null | undefined,
  alternatives: ResourceLocation[] = [],
): ResourceLocation[] {
  const hasTarget = (item: ResourceLocation) =>
    item.focusTargets?.some((target) => target.pointCount > 0 && !!target.url);
  if (location && hasTarget(location)) return [location];
  return alternatives.filter(hasTarget);
}
