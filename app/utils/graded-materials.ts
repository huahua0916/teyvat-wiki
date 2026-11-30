import type { ResourceEntry } from "../types";

export const gradedMaterialSections = {
  "突破宝石": { id: "gem-grades", label: "宝石品阶", pageClass: "gem-material-detail", usage: "角色突破", domain: null },
  "天赋书": { id: "book-grades", label: "天赋书品阶", pageClass: "book-material-detail", usage: "角色天赋升级", domain: "精通秘境" },
  "武器突破": { id: "weapon-grades", label: "素材品阶", pageClass: "weapon-material-detail", usage: "武器突破", domain: "炼武秘境" },
  "经验与强化": { id: "experience-grades", label: "素材品阶", pageClass: "experience-material-detail", usage: null, domain: null },
} as const;

export type GradedMaterialFamily = ResourceEntry & { subcategory: keyof typeof gradedMaterialSections };

export function isGradedMaterialFamily<T extends Pick<ResourceEntry, "category" | "subcategory">>(
  family?: T,
): family is T & { subcategory: keyof typeof gradedMaterialSections } {
  return family?.category === "养成材料" && !!family.subcategory && Object.hasOwn(gradedMaterialSections, family.subcategory);
}

export function indexMaterialFamilies<T extends { members?: { id: string }[] }>(families: T[]) {
  return new Map(families.flatMap(family => (family.members || []).map(member => [member.id, family] as const)));
}

export function materialRouteForFamily(id: string, family?: Pick<ResourceEntry, "id" | "category" | "subcategory">) {
  const seriesId = isGradedMaterialFamily(family) ? family.id : id;
  return {
    path: `/materials/${seriesId}`,
    query: { material: seriesId === id ? undefined : id },
  };
}

export function materialGradeLabels(family: GradedMaterialFamily): string[] {
  const members = family.members || [];
  if (family.subcategory === "经验与强化") return members.map(m => m.name);
  if (family.subcategory === "突破宝石") {
    const names: Record<number, string> = { 2: "碎屑", 3: "断片", 4: "宝石块", 5: "完整宝石" };
    return members.map(m => names[m.rarity] ?? m.name);
  }
  // Keep only the distinguishing name when the entire family shares a prefix.
  const prefix = members[0]?.name.match(/^.+[的之]/u)?.[0];
  const offset = prefix && members.every(m => m.name.startsWith(prefix)) ? prefix.length : 0;
  return members.map(m => m.name.slice(offset) || m.name);
}

export function materialExperience(material: ResourceEntry) {
  if (material.subcategory !== "经验与强化") return;
  // The archive gives the effect in the opening sentence and item lore after it.
  const effect = material.description.match(/^(角色经验|武器经验)素材，含有([\d,，]+)点经验值。/u);
  if (!effect) return;
  return {
    label: effect[1],
    unit: effect[1] === "角色经验" ? "每本提供" : "每块提供",
    amount: Number(effect[2]!.replace(/[,，]/gu, "")),
    description: material.description.slice(effect[0].length).trim(),
  };
}
