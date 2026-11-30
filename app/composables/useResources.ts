import source from "#build/resource-index.json";
import type { ResourceEntry } from "~/types";
import { indexMaterialFamilies, materialRouteForFamily } from "~/utils/graded-materials";
const entries = source.entries as ResourceEntry[];
const materialFamilies = source.materialFamilies as ResourceEntry[];
const familyByMaterialId = indexMaterialFamilies(materialFamilies);
export function materialDetailRoute(id: string) {
  return materialRouteForFamily(id, familyByMaterialId.get(id));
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
