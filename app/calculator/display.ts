export const damageGroups = [
  "普通攻击",
  "重击",
  "下落攻击",
  "元素战技",
  "元素爆发",
  "装备附加伤害",
  "命中组合",
];
export const damageColumns = [
  { key: "nonCrit", label: "非暴击" },
  { key: "crit", label: "暴击" },
  { key: "expected", label: "期望伤害" },
  { key: "directExpected", label: "直伤期望" },
  { key: "reactionDamage", label: "反应附加" },
] as const;
export type DamageColumn = (typeof damageColumns)[number]["key"];
export interface DamageDisplay {
  groups: string[];
  collapsed: string[];
  columns: DamageColumn[];
}
export const defaultDamageDisplay = (): DamageDisplay => ({
  groups: [...damageGroups],
  collapsed: [],
  columns: ["nonCrit", "crit", "expected"],
});
export function restoreDamageDisplay(raw: string): DamageDisplay {
  const fallback = defaultDamageDisplay();
  try {
    const value = JSON.parse(raw);
    const allowedColumns = damageColumns.map((column) => column.key);
    const filter = <T extends string>(
      input: unknown,
      allowed: readonly T[],
      backup: T[],
    ): T[] =>
      Array.isArray(input)
        ? [...new Set(input.filter((key): key is T => allowed.includes(key)))]
        : backup;
    const columns = filter(value.columns, allowedColumns, fallback.columns);
    return {
      groups: filter(value.groups, damageGroups, fallback.groups),
      collapsed: filter(value.collapsed, damageGroups, fallback.collapsed),
      columns: columns.length ? columns : ["expected"],
    };
  } catch {
    return fallback;
  }
}
