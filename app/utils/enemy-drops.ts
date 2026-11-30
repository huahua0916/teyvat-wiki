import type { ResourceDetail, ResourceEntry } from "../types.ts";

type Drop = NonNullable<ResourceDetail["drops"]>[number];
interface DropFamily {
  id: string;
  name: string;
  graded: boolean;
  items: Drop[];
}
const categories = [
  "养成材料",
  "突破宝石",
  "锻造原胚",
  "圣遗物套装",
  "通用奖励",
  "其他掉落",
];

/** Only include this enemy's recorded drops, never every member of its family. */
export function groupEnemyDrops(
  drops: Drop[],
  families: ReadonlyMap<string, ResourceEntry>,
) {
  const groups = new Map<string, Map<string, DropFamily>>();
  for (const drop of drops) {
    const family =
      drop.kind === "materials" ? families.get(drop.id) : undefined;
    const category =
      drop.kind === "artifacts"
        ? "圣遗物套装"
        : drop.kind === "materials" && ["102", "105", "202"].includes(drop.id)
          ? "通用奖励"
          : family?.subcategory === "突破宝石"
            ? "突破宝石"
            : family?.subcategory === "锻造原胚"
              ? "锻造原胚"
              : family?.category === "养成材料"
                ? "养成材料"
                : "其他掉落";
    const graded =
      !!family &&
      family.grouping !== "weekly-boss" &&
      (family.members?.length || 0) > 1;
    const key = graded ? `family:${family.id}` : `${drop.kind}:${drop.id}`;
    if (!groups.has(category)) groups.set(category, new Map());
    const group = groups.get(category)!;
    if (!group.has(key))
      group.set(key, {
        id: key,
        name: family?.familyName || family?.name || drop.name,
        graded,
        items: [],
      });
    group.get(key)!.items.push(drop);
  }
  return categories
    .filter((name) => groups.has(name))
    .map((name) => ({
      name,
      families: [...groups.get(name)!.values()].map((family) => ({
        ...family,
        items: family.items.slice().sort((a, b) => a.rarity - b.rarity),
      })),
    }));
}
