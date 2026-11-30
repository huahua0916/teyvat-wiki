import type { GrowthTalent, Material, MaterialGroup } from "../types.ts";

export interface GrowthState {
  level: number;
  ascension: number;
}
export interface GrowthRange {
  from: GrowthState;
  to: GrowthState;
  enabled: boolean;
}
export interface TalentRange {
  from: number;
  to: number;
  enabled: boolean;
}
export interface GrowthSource {
  kind: "characters" | "weapons";
  rarity: number;
  materials: MaterialGroup[];
  talents: GrowthTalent[];
}
export interface ExperienceData {
  character: number[];
  weapons: Record<string, number[]>;
  materials: Record<string, Material>;
}
export interface GrowthPart {
  label: string;
  items: Material[];
}
const ascensionLevels = [20, 40, 50, 60, 70, 80];
export const stateKey = (state: GrowthState) =>
  `${state.level}:${state.ascension}`;
export const talentCap = (ascension: number) =>
  [1, 1, 2, 4, 6, 8, 10][ascension] ?? 1;

export function growthStates(kind: GrowthSource["kind"], rarity: number) {
  const maxLevel = kind === "weapons" && rarity <= 2 ? 70 : 90;
  const maxAscension = maxLevel === 70 ? 4 : 6;
  const states: (GrowthState & { value: string; label: string })[] = [];
  for (let level = 1; level <= maxLevel; level++) {
    const phase = ascensionLevels.filter((cap) => cap < level).length;
    const boundary = ascensionLevels.includes(level) && phase < maxAscension;
    for (const ascension of boundary ? [phase, phase + 1] : [phase]) {
      const state = { level, ascension };
      states.push({
        ...state,
        value: stateKey(state),
        label: `Lv.${level}${boundary ? (ascension === phase ? " · 突破前" : " · 突破后") : ""} (${ascension}阶)`,
      });
    }
  }
  return states;
}
export function mergeMaterials(items: Material[]): Material[] {
  const result = new Map<string, Material>();
  for (const item of items) {
    if (!Number.isFinite(item.count) || item.count < 0)
      throw new Error("Invalid material count");
    if (!item.count) continue;
    const previous = result.get(item.id);
    result.set(item.id, {
      ...item,
      count: (previous?.count ?? 0) + item.count,
    });
  }
  const priority = (id: string) =>
    id === "202" ? 0 : ["104003", "104013"].includes(id) ? 1 : 2;
  return [...result.values()].sort(
    (a, b) => priority(a.id) - priority(b.id) || Number(a.id) - Number(b.id),
  );
}

export function calculateProgression(
  source: GrowthSource,
  levels: GrowthRange,
  talents: TalentRange[],
  experience: ExperienceData,
) {
  const issues: string[] = [];
  const parts: GrowthPart[] = [];
  let exp = 0;
  const states = growthStates(source.kind, source.rarity);
  const from = states.findIndex(
    (state) => state.value === stateKey(levels.from),
  );
  const to = states.findIndex((state) => state.value === stateKey(levels.to));
  if (from < 0 || to < from)
    issues.push("目标等级或突破阶段不能低于当前状态。");
  const appendStages = (
    groups: MaterialGroup[],
    type: MaterialGroup["type"],
    start: number,
    end: number,
    label: string,
    items: Material[],
  ) => {
    for (let level = start + 1; level <= end; level++) {
      const group = groups.find(
        (group) => group.type === type && group.level === level,
      );
      if (!group?.complete)
        issues.push(
          `${label} ${level}${type === "ascension" ? " 阶" : " 级"}的材料数据不完整。`,
        );
      else items.push(...group.items);
    }
  };
  if (!issues.length && levels.enabled) {
    const items: Material[] = [];
    const curve =
      source.kind === "characters"
        ? experience.character
        : experience.weapons[String(source.rarity)];
    for (let level = levels.from.level; level < levels.to.level; level++) {
      const value = curve?.[level];
      if (!Number.isFinite(value) || value! <= 0)
        issues.push(`缺少 ${level} 级的经验数据。`);
      else exp += value!;
    }
    if (exp) {
      const character = source.kind === "characters";
      const book = experience.materials[character ? "104003" : "104013"];
      const mora = experience.materials["202"];
      if (!book || !mora) issues.push("缺少经验素材信息。");
      else
        items.push(
          { ...book, count: Math.ceil(exp / (character ? 20000 : 10000)) },
          { ...mora, count: Math.ceil(exp / (character ? 5 : 10)) },
        );
    }
    appendStages(
      source.materials,
      "ascension",
      levels.from.ascension,
      levels.to.ascension,
      "突破",
      items,
    );
    parts.push({
      label: source.kind === "characters" ? "角色等级与突破" : "武器等级与突破",
      items: mergeMaterials(items),
    });
  }
  if (source.kind === "characters")
    source.talents.forEach((talent, index) => {
      const range = talents[index];
      if (!range?.enabled) return;
      const label = ["普通攻击", "元素战技", "元素爆发"][index] || talent.name;
      if (
        ![range.from, range.to].every(Number.isInteger) ||
        range.from < 1 ||
        range.to < range.from ||
        range.from > talentCap(levels.from.ascension) ||
        range.to > talentCap(levels.to.ascension)
      ) {
        issues.push(
          `${label}的等级需符合角色突破阶段，且目标不能低于当前等级。`,
        );
        return;
      }
      const items: Material[] = [];
      appendStages(talent.costs, "talent", range.from, range.to, label, items);
      parts.push({
        label: `${label} · ${talent.name}（${range.from} → ${range.to}）`,
        items: mergeMaterials(items),
      });
    });
  return {
    issues: [...new Set(issues)],
    parts: issues.length ? [] : parts,
    exp,
    items: issues.length
      ? []
      : mergeMaterials(parts.flatMap((part) => part.items)),
  };
}
