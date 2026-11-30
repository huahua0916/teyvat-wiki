import levelMultipliers from "./reaction-levels.json" with { type: "json" };

// KQM TCL player level curve (1–90), and post-5.2 Superconduct coefficient.
// https://github.com/KQM-git/TCL/blob/master/src/data/elemental_curves/player.json
// https://library.keqingmains.com/combat-mechanics/elemental-effects/transformative-reactions
export const auraOptions = [
  {
    id: "none",
    name: "无附着 · 直伤",
    note: "没有预先附着元素；箭矢命中后，可为绽发施加冰附着。",
  },
  {
    id: "pyro",
    name: "火附着 · 融化",
    note: "冰触发融化，放大该段冰伤；仅使用甘雨自身属性。",
  },
  {
    id: "hydro",
    name: "水附着 · 冻结",
    note: "冰触发冻结，没有额外反应伤害。触发冻结的首击不享受本次冻结带来的冰套暴击率；成功冻结后的绽发可享受。",
  },
  {
    id: "electro",
    name: "雷附着 · 超导",
    note: "超导额外造成一段冰伤，不暴击、不受攻击力和天赋倍率影响；后续物理减抗单独设置。",
  },
  {
    id: "cryo",
    name: "冰附着 · 无新反应",
    note: "冰与冰不产生新反应；冰套四件可获得冰附着条件暴击率。",
  },
  {
    id: "frozen",
    name: "已冻结 · 冰套条件",
    note: "目标命中前已经冻结。甘雨的弓箭攻击不触发碎冰；不把冻结状态当成额外伤害。",
  },
  {
    id: "dendro",
    name: "草附着 · 冰草共存",
    note: "冰与草不直接反应；甘雨不会生成草原核，也不会触发激化。",
  },
  {
    id: "burning",
    name: "燃烧目标 · 燃融",
    note: "仅计算甘雨命中燃烧火附着时的融化；燃烧本身的伤害不归甘雨，不保证火附着持续存在。",
  },
  {
    id: "electro_charged",
    name: "水雷共存 · 超导与冻结",
    note: "预设本次命中有足够水雷附着，且两种反应均可触发。只计甘雨的超导与冻结，不计原有感电伤害，不模拟双附着消耗。",
  },
  {
    id: "quicken",
    name: "激化状态 · 无雷附着",
    note: "仅有激化附着时，冰不触发超激化或蔓激化；若仍有雷附着请选择下一个选项。",
  },
  {
    id: "quicken_electro",
    name: "激化＋雷附着 · 超导",
    note: "只计冰与剩余雷附着触发的超导，不将激化反应伤害算到甘雨身上。",
  },
  {
    id: "dendro_core",
    name: "草原核 · 不触发绽放",
    note: "甘雨不能生成草原核或用冰触发超绽放、烈绽放。此选项不增加伤害，不模拟草原核阻挡箭矢。",
  },
  {
    id: "anemo",
    name: "风元素目标 · 不计自身扩散",
    note: "风通常不是普通可持续附着。扩散由风元素来源触发；不把风元素敌人或队友的扩散计为甘雨伤害。",
  },
  {
    id: "geo",
    name: "岩元素目标 · 不计自身结晶",
    note: "岩通常不是普通可持续附着。甘雨的冰攻击不作为结晶触发者；此选项不模拟岩盾或破盾。",
  },
] as const;
export type Aura = (typeof auraOptions)[number]["id"];
export type Reaction =
  | "none"
  | "melt"
  | "freeze"
  | "superconduct"
  | "superconduct_freeze";
export const reactionNames: Record<Reaction, string> = {
  none: "直伤",
  melt: "融化",
  freeze: "冻结（无额外伤害）",
  superconduct: "超导",
  superconduct_freeze: "超导＋冻结",
};
export const isMeltAura = (aura: Aura) => aura === "pyro" || aura === "burning";
export const isSuperconductAura = (aura: Aura) =>
  ["electro", "electro_charged", "quicken_electro"].includes(aura);
export const isFreezeAura = (aura: Aura) =>
  aura === "hydro" || aura === "electro_charged";
export const hasReaction = (aura: Aura) =>
  isMeltAura(aura) || isSuperconductAura(aura) || isFreezeAura(aura);
export function reactionForAura(aura: Aura, freezeImmune = false): Reaction {
  if (isMeltAura(aura)) return "melt";
  if (isSuperconductAura(aura))
    return isFreezeAura(aura) && !freezeImmune
      ? "superconduct_freeze"
      : "superconduct";
  return isFreezeAura(aura) && !freezeImmune ? "freeze" : "none";
}
export function superconductDamage(
  level: number,
  em: number,
  resistance: number,
  bonus = 0,
) {
  return (
    levelMultipliers[level]! *
    1.5 *
    (1 + (16 * em) / (2000 + em) + bonus) *
    resistance
  );
}
export const reactionApplicability = [
  {
    name: "融化",
    status: "可计算",
    detail: "冰命中火或燃烧附着，按所选伤害段触发。",
  },
  {
    name: "冻结",
    status: "状态效果",
    detail: "冰命中水；无额外伤害，区分冻结首击、已冻结目标与冻结免疫。",
  },
  {
    name: "超导",
    status: "可计算",
    detail: "冰命中雷；额外冰伤独立计算，物理抗性降低 40% 的持续状态单独设置。",
  },
  {
    name: "碎冰",
    status: "甘雨不适用",
    detail: "需要钝击。当前甘雨的弓箭、技能和弓下落攻击不作为碎冰触发源。",
  },
  {
    name: "蒸发／超载／感电",
    status: "甘雨不适用",
    detail: "需要火水、火雷或水雷触发元素；甘雨单人的冰／物理攻击不能触发。",
  },
  {
    name: "扩散／结晶",
    status: "甘雨不适用",
    detail: "需风或岩作为触发来源。其他来源的反应、减抗与护盾不自动计入甘雨。",
  },
  {
    name: "燃烧／绽放／烈绽放／超绽放",
    status: "甘雨不适用",
    detail:
      "需要草火、草水，或火／雷命中草原核。冰可以参与维持某些队伍条件，但不是这些反应的触发者。",
  },
  {
    name: "原激化／超激化／蔓激化",
    status: "甘雨不适用",
    detail: "需要草雷触发元素；冰与草、纯激化附着不直接反应。",
  },
  {
    name: "月感电／月绽放／月结晶",
    status: "尚未接入",
    detail:
      "需要对应角色及月曜反应条件。图鉴中的反应标签不代表当前甘雨单人计算器已支持该反应。",
  },
  {
    name: "星超导／星扩散",
    status: "尚未接入",
    detail:
      "需对应角色及星烁反应条件；当前不模拟极星辉域、星辉风旋或角色专属星反应伤害。",
  },
  {
    name: "丰穰之核／诳言之核",
    status: "需对应角色",
    detail:
      "丰穰之核属于特殊绽放草伤；诳言之核为特殊资源，不按独立伤害计算。当前甘雨单人配置不生成这些核心。",
  },
] as const;
