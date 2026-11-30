import resources from "../../../../app/data/resource-catalog.json";
import catalog from "../../../../app/data/catalog.json";
import type { Detail, Entry, ResourceDetail, ResourceEntry } from "../../../../app/types";
import { isEnemyDropFamily } from "../../../../app/utils/enemy-drop-family";
import { travelerMaterialElements } from "../../../../app/utils/traveler-variants";
import { buildEnemyDropSeries } from "../../../lib/enemy-drop-series";

const families = new Map((resources.materialFamilies as ResourceEntry[]).filter(isEnemyDropFamily).map(f => [f.id, f]));
const enemies = new Map((resources.entries as ResourceEntry[]).filter(e => e.kind === "enemies").map(e => [e.id, e]));
const travelerIds = new Set((catalog.entries as Entry[]).filter(e => e.kind === "characters" && e.variantElements?.length).map(e => e.id));

export default defineEventHandler(async event => {
  const family = families.get(getRouterParam(event, "id") || "");
  if (!family?.members?.length) throw createError({ statusCode: 404, statusMessage: "Unknown enemy drop series" });
  const storage = useStorage("assets:archive-resources");
  const materials = await Promise.all(family.members.map(async member => {
    const detail = await storage.getItem<ResourceDetail>(`materials/${member.id}.json`);
    if (!detail) throw createError({ statusCode: 503, statusMessage: "Material data unavailable" });
    return detail;
  }));
  const series = buildEnemyDropSeries(materials, enemies);
  const travelers = series.uses.filter(entry => entry.kind === "characters" && travelerIds.has(entry.id));
  await Promise.all(travelers.map(async entry => {
    const detail = await useStorage("assets:archive-details").getItem<Detail>(`characters/${entry.id}.json`);
    if (!detail) throw createError({ statusCode: 503, statusMessage: "Traveler data unavailable" });
    entry.travelerElements = travelerMaterialElements(detail, entry.grades);
  }));
  return series;
});
