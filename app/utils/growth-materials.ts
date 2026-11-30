import type { Material, ResourceEntry } from "../types.ts";

const categories = [
  { name: "经验与摩拉", hint: "升级经验与养成费用" },
  { name: "突破宝石", hint: "角色突破所需" },
  { name: "区域特产", hint: "在对应区域采集" },
  { name: "首领材料", hint: "角色突破所需" },
  { name: "武器突破", hint: "武器突破秘境产出" },
  { name: "天赋书", hint: "天赋升级所需" },
  { name: "敌人掉落", hint: "已合并各养成项目用量" },
  { name: "周本材料", hint: "高等级天赋所需" },
  { name: "特殊养成", hint: "特殊突破与天赋材料" },
  { name: "其他材料", hint: "其余养成消耗" },
];

interface GrowthMaterialFamily {
  id: string;
  name: string;
  graded: boolean;
  orderLabel: string;
  items: Material[];
}

/** Presentation only: retain each grade's exact quantity and source link. */
export function groupGrowthMaterials(
  items: Material[],
  familyByMaterialId: ReadonlyMap<string, ResourceEntry>,
) {
  const groups = new Map<string, Map<string, GrowthMaterialFamily>>();
  for (const item of items) {
    const family = familyByMaterialId.get(item.id);
    const category =
      item.id === "202" || family?.subcategory === "经验与强化"
        ? "经验与摩拉"
        : family?.category === "区域特产"
          ? "区域特产"
          : categories.some((entry) => entry.name === family?.subcategory)
            ? family!.subcategory!
            : "其他材料";
    if (!groups.has(category)) groups.set(category, new Map());
    const families = groups.get(category)!;
    const id = family?.id ?? item.id;
    if (!families.has(id))
      families.set(id, {
        id,
        name: family?.familyName || family?.name || item.name,
        graded: (family?.members?.length ?? 0) > 1 && category !== "经验与摩拉",
        orderLabel:
          family?.grouping === "weekly-boss" ? "同一周本掉落" : "按品阶排列",
        items: [],
      });
    families.get(id)!.items.push(item);
  }
  return categories.flatMap((category) => {
    const families = groups.get(category.name);
    if (!families) return [];
    return [
      {
        ...category,
        families: [...families.values()].map((family) => ({
          ...family,
          items: [...family.items].sort((a, b) => {
            const members = familyByMaterialId.get(a.id)?.members;
            return (
              (members?.findIndex((m) => m.id === a.id) ?? 0) -
              (members?.findIndex((m) => m.id === b.id) ?? 0)
            );
          }),
        })),
      },
    ];
  });
}
