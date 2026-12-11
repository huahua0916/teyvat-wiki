import { growthFamiliesFor, readPublicArchive } from "../../../lib/public-archive";
import resources from "../../../../app/data/resource-catalog.json";
import type { ArchiveSprite, Detail, ResourceDetail, ResourceEntry } from "../../../../app/types";
import { indexMaterialFamilies } from "../../../../app/utils/graded-materials";
import { characterCore, characterGrowth } from "../../../../app/utils/character-archive";

const families = resources.materialFamilies as ResourceEntry[];
const byMaterialId = indexMaterialFamilies(families);

export default defineEventHandler(async (event) => {
  const kind = getRouterParam(event, "kind") || "";
  const characterPart = kind === "character-core" || kind === "character-growth";
  const data = await readPublicArchive(
    characterPart ? "characters" : kind,
    getRouterParam(event, "id") || "",
    (kind, id) => useStorage(
      kind === "materials" || kind === "enemies" ? "assets:archive-resources" : "assets:archive-details",
    ).getItem<Detail | ResourceDetail>(`${kind}/${id}.json`),
    families,
  );
  if (!("kind" in data)) return data;
  if (data.kind === "artifacts") {
    const artifactSprite = await useStorage("assets:artifact-sprites").getItem<ArchiveSprite>(`${data.id}.json`);
    return { ...data, artifactSprite: artifactSprite ?? undefined };
  }
  if (data.kind === "characters" || data.kind === "weapons") {
    if (data.kind === "characters" && kind !== "character-growth") {
      const talentSprite = await useStorage("assets:talent-sprites").getItem<ArchiveSprite>(`${data.id}.json`);
      const detail = { ...data, talentSprite: talentSprite ?? undefined };
      if (kind === "character-core") return characterCore(detail);
      return { ...detail, growthFamilies: growthFamiliesFor(data, byMaterialId) };
    }
    const detail = { ...data, growthFamilies: growthFamiliesFor(data, byMaterialId) };
    return kind === "character-growth" ? characterGrowth(detail) : detail;
  }
  return data;
});
