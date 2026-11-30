import source from "~/data/resource-catalog.json";
import type { ResourceEntry } from "~/types";
import { isGradedMaterialFamily } from "~/utils/graded-materials";
const entries = source.entries as ResourceEntry[];
const materialFamilies = source.materialFamilies as ResourceEntry[];
const familyByMaterialId = new Map(
  materialFamilies.flatMap((f) =>
    (f.members || []).map((m) => [m.id, f] as const),
  ),
);
export function materialDetailRoute(id: string) {
  const family = familyByMaterialId.get(id);
  const seriesId = isGradedMaterialFamily(family) ? family.id : id;
  return {
    path: `/materials/${seriesId}`,
    query: { material: seriesId === id ? undefined : id },
  };
}
export function useResources() {
  return {
    entries,
    materialFamilies,
    familyByMaterialId,
    taxonomy: source.materialTaxonomy,
    browseEntries: [
      ...entries.filter((e) => e.kind === "enemies"),
      ...materialFamilies,
    ],
    meta: source.meta,
  };
}
