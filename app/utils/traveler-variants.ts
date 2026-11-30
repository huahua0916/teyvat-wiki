import type { Detail, Entry, MaterialGroup } from "../types";

export function variantElement(name: string): string {
  return name.match(/([风岩雷草水火冰])元素/)?.[1] || "";
}

const elementVersions: Record<string, string> = {
  风: "1.0", 岩: "1.0", 雷: "2.0", 草: "3.0", 水: "4.0", 火: "5.3", 冰: "7.0",
};

export function travelerReleaseVersion(element: string): string | undefined {
  return elementVersions[element];
}

export function travelerMaterialElements(detail: Detail, grades: string[]): string[] | "all" {
  const usesGrade = (group: MaterialGroup) => group.items.some(item => grades.includes(item.id));
  if (detail.materials.some(group => group.type === "ascension" && usesGrade(group))) return "all";

  return (detail.variants || [])
    .filter(variant => variant.materials.some(usesGrade) ||
      variant.growthTalents?.some(talent => talent.costs.some(usesGrade)))
    .map(variant => variantElement(variant.name))
    .filter(Boolean);
}

/** Expand the source's combined traveler records only for the archive list. */
export function expandTravelerEntries(entries: Entry[]): Entry[] {
  return entries.flatMap((entry) => {
    if (entry.kind !== "characters" || !entry.variantElements?.length) return [entry];
    return entry.variantElements.map((element) => ({
      ...entry,
      name: `${entry.name}（${element}）`,
      element,
      variantElement: element,
      releaseVersion: travelerReleaseVersion(element) ?? entry.releaseVersion,
      tags: [...entry.tags.filter((tag) => tag !== "无"), element, `${element}元素`],
    }));
  });
}
