import families from "#build/material-list.json";
import type { ResourceEntry } from "~/types";
import { indexMaterialFamilies, materialRouteForFamily } from "~/utils/graded-materials";

const familiesById = indexMaterialFamilies(families as ResourceEntry[]);

export function materialFamilyIndex() {
  return familiesById;
}

export function materialDetailRoute(id: string) {
  return materialRouteForFamily(id, familiesById.get(id));
}
