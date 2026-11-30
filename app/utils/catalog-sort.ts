import type { Entry } from "../types";

const nameCollator = new Intl.Collator("zh-CN-u-co-pinyin", {
  ignorePunctuation: true,
});

export type CatalogSort = "rarity" | "release" | "id" | "name";
export const defaultCatalogSort: CatalogSort = "rarity";

/** Newest version first; compare numeric segments, with unknown versions last. */
export function compareReleaseVersions(a?: string, b?: string): number {
  const parse = (value?: string) =>
    value && /^\d+(?:\.\d+)*$/.test(value)
      ? value.split(".").map(Number)
      : null;
  const left = parse(a);
  const right = parse(b);
  if (!left || !right) return Number(!!right) - Number(!!left);
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const difference = (right[i] ?? 0) - (left[i] ?? 0);
    if (difference) return difference;
  }
  return 0;
}

/** Release mode uses version, then rarity, then ID; other modes stay independent. */
export function compareCatalogEntries(
  a: Entry,
  b: Entry,
  sort: CatalogSort,
): number {
  if (sort === "name")
    return nameCollator.compare(a.name, b.name) || Number(b.id) - Number(a.id);
  if (sort === "rarity" && a.rarity !== b.rarity) return b.rarity - a.rarity;
  if (
    sort === "release" ||
    sort === "rarity"
  ) {
    const versionOrder = compareReleaseVersions(
      a.releaseVersion,
      b.releaseVersion,
    );
    if (versionOrder) return versionOrder;
  }
  if (sort === "release" && a.rarity !== b.rarity) return b.rarity - a.rarity;
  return Number(b.id) - Number(a.id);
}
