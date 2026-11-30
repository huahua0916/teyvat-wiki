import type { ResourceEntry } from "../types";

export function isEnemyDropFamily(family: ResourceEntry | undefined) {
  return family?.category === "养成材料" && family.subcategory === "敌人掉落";
}
