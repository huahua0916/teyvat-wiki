import { growthFamiliesFor, readPublicArchive } from "../../../lib/public-archive";
import resources from "../../../../app/data/resource-catalog.json";
import type { Detail, ResourceDetail, ResourceEntry } from "../../../../app/types";
import { indexMaterialFamilies } from "../../../../app/utils/graded-materials";

const families = resources.materialFamilies as ResourceEntry[];
const byMaterialId = indexMaterialFamilies(families);

export default defineEventHandler(async (event) => {
  const data = await readPublicArchive(
    getRouterParam(event, "kind") || "",
    getRouterParam(event, "id") || "",
    (kind, id) => useStorage(
      kind === "materials" || kind === "enemies" ? "assets:archive-resources" : "assets:archive-details",
    ).getItem<Detail | ResourceDetail>(`${kind}/${id}.json`),
    families,
  );
  if ("kind" in data && (data.kind === "characters" || data.kind === "weapons")) {
    return { ...data, growthFamilies: growthFamiliesFor(data, byMaterialId) };
  }
  return data;
});
