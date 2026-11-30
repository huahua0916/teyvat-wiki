export const statLabels = {
    hp: "生命值",
    hpPct: "生命值 %",
    atk: "攻击力",
    atkPct: "攻击力 %",
    def: "防御力",
    defPct: "防御力 %",
    em: "元素精通",
    er: "元素充能 %",
    cr: "暴击率 %",
    cd: "暴击伤害 %",
    cryo: "冰元素伤害 %",
    physical: "物理伤害 %",
    healing: "治疗加成 %",
    pyro: "火元素伤害 %",
    hydro: "水元素伤害 %",
    electro: "雷元素伤害 %",
    anemo: "风元素伤害 %",
    geo: "岩元素伤害 %",
    dendro: "草元素伤害 %",
};
export type Stat = keyof typeof statLabels;
export const subStats: Stat[] = [
    "hp",
    "hpPct",
    "atk",
    "atkPct",
    "def",
    "defPct",
    "em",
    "er",
    "cr",
    "cd",
];
export const slots = ["生之花", "死之羽", "时之沙", "空之杯", "理之冠"];
export const mainStats: Stat[][] = [
    ["hp"],
    ["atk"],
    ["hpPct", "atkPct", "defPct", "em", "er"],
    [
        "hpPct",
        "atkPct",
        "defPct",
        "em",
        "cryo",
        "physical",
        "pyro",
        "hydro",
        "electro",
        "anemo",
        "geo",
        "dendro",
    ],
    ["hpPct", "atkPct", "defPct", "em", "cr", "cd", "healing"],
];
export type SetId = string;
export interface Affix {
    stat: Stat;
    value: number;
}
