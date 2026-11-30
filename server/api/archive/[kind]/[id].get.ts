import { readPublicArchive } from "../../../lib/public-archive";
import resources from "../../../../app/data/resource-catalog.json";
import type { Detail, ResourceDetail, ResourceEntry } from "../../../../app/types";

export default defineEventHandler(async (event) => {
  const data = await readPublicArchive(
    getRouterParam(event, "kind") || "",
    getRouterParam(event, "id") || "",
    (kind, id) => useStorage(
      kind === "materials" || kind === "enemies" ? "assets:archive-resources" : "assets:archive-details",
    ).getItem<Detail | ResourceDetail>(`${kind}/${id}.json`),
    resources.materialFamilies as ResourceEntry[],
  );
  return data;
});
