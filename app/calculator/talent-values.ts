import data from "./data.json" with { type: "json" };
export type TalentKey = "normal" | "skill" | "burst";
const normalLabels = [
  "普通攻击一段",
  "普通攻击二段",
  "普通攻击三段",
  "普通攻击四段",
  "普通攻击五段",
  "普通攻击六段",
  "瞄准射击 · 未蓄力",
  "一段蓄力",
  "霜华矢 · 箭矢",
  "霜华绽发",
  "下落期间",
  "低空坠地",
  "高空坠地",
];
const normalIds = [
  "normal1",
  "normal2",
  "normal3",
  "normal4",
  "normal5",
  "normal6",
  "aimed",
  "charge1",
  "arrow",
  "bloom",
  "plunge",
  "lowPlunge",
  "highPlunge",
];
const percent = (n: number) => `${(n * 100).toFixed(1)}%`;
function series(
  source: Record<string, number[]>,
  labels: string[],
  ids: string[],
  percentCount: number,
) {
  return labels.map((label, i) => ({
    id: ids[i]!,
    label,
    values: source[`param${i + 1}`]!.map((n) =>
      i < percentCount
        ? percent(n)
        : `${n}${label.includes("时间") ? " 秒" : ""}`,
    ),
  }));
}
export const talentValues = {
  normal: series(data.talents.combat1, normalLabels, normalIds, 13),
  skill: series(
    data.talents.combat2,
    ["冰莲继承生命", "技能伤害", "持续时间", "冷却时间"],
    ["lotusHp", "skillCast", "skillDuration", "skillCooldown"],
    2,
  ),
  burst: series(
    data.talents.combat3,
    ["冰棱伤害", "持续时间", "冷却时间", "元素能量"],
    ["burst", "burstDuration", "burstCooldown", "burstEnergy"],
    1,
  ),
};
export function damageTalentValues(id: string) {
  return (
    Object.values(talentValues)
      .flat()
      .find((item) => item.id === (id === "skillBloom" ? "skillCast" : id))
      ?.values ?? []
  );
}
