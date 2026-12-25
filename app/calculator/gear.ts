import { bowPartyEffects } from "./equipment-party.ts";
import data from "./data.json" with { type: "json" };
import type { Build, Enemy, Stat, CastState, DamageTrial } from "./engine.ts";

export type GearState = Record<string, number>;
export interface GearControl {
  key: string;
  label: string;
  max: number;
  note?: string;
  options?: string[];
  default?: number;
}
interface Rule {
  note: string;
  controls: GearControl[];
}
const toggle = (key: string, label: string, note?: string): GearControl => ({
  key,
  label,
  max: 1,
  note,
});
const stacks = (
  key: string,
  label: string,
  max: number,
  note?: string,
): GearControl => ({ key, label, max, note });
const rule = (note: string, ...controls: GearControl[]): Rule => ({
  note,
  controls,
});
// Rules are explicit, including equipment with no applicable solo-Ganyu damage passive.
export const weaponRules: Record<number, Rule> = {
  15101: rule("无副属性与被动，最高 70 级、突破 4 阶，不能精炼。"),
  15201: rule("无副属性与被动，最高 70 级、突破 4 阶，不能精炼。"),
  15301: rule(
    "水或火附着（含燃烧、感电）时自动计入增伤；冻结后的绽发不再视为水附着。",
  ),
  15302: rule("命中要害的瞄准箭自动计入增伤；霜华绽发不是要害命中。"),
  15303: rule("回复生命不直接增加伤害；可为自身治疗类圣遗物提供治疗来源。"),
  15304: rule(
    "箭矢与绽发按各自命中延迟独立设置；绽发比箭矢延后约 0.3 秒，默认按超时减伤。",
    {
      key: "slingshot",
      label: "箭矢命中距离",
      max: 2,
      default: 1,
      options: ["远距离 · −10%", "中间区间 · 无加成", "0.3 秒内 · 近距离"],
    },
    {
      key: "slingshotBloom",
      label: "弹弓 · 绽发命中判定",
      max: 2,
      options: ["超时 · −10%", "中间区间 · 无加成", "0.3 秒内命中"],
    },
  ),
  15305: rule(
    "额外伤害为独立物理伤害，必定暴击，每 10 秒最多一次；不会自动加入重击合计。",
  ),
  15401: rule("产球改变能量循环，不改变单次伤害。"),
  15402: rule("战技与爆发增伤自动生效。"),
  15403: rule("重置战技冷却，不改变单次伤害；此处不模拟循环次数。"),
  15404: rule(
    "计算指定层数下的一次命中；暴击清层与后续叠层不自动模拟。",
    stacks("royal", "宗室长弓 · 命中前专注层数", 5),
  ),
  15405: rule("普攻增伤与重击 −10% 自动生效，霜华绽发也属于重击。"),
  15406: rule(
    "只有此前已命中要害才获得攻击力；本次触发不倒推到触发箭。",
    toggle("crescent", "试作澹月 · 要害增益已生效"),
  ),
  15407: rule(
    "攻击力叠层计入面板；攻速不改变单次命中伤害。",
    stacks("compound", "钢轮弓 · 增益层数", 4),
  ),
  15408: rule(
    "按击败敌人后仍在持续时间内的层数计算。",
    stacks("blackcliff", "黑岩战弓 · 击败敌人层数", 3),
  ),
  15409: rule(
    "风之眼造成物理伤害，独立展示单跳；50% 触发率和冷却不计入单次伤害。",
  ),
  15410: rule("单人队伍没有后台角色，无法通过后台时间叠层，伤害加成固定为 0。"),
  15411: rule("三种状态分别计算，不取三态平均。", {
    key: "twilight",
    label: "落霞 · 当前状态",
    max: 2,
    options: ["夕暮", "流霞", "朝晖"],
  }),
  15412: rule(
    "普攻与战技分别触发另一类增益；不会增益重击。",
    toggle("waltzNormal", "幽夜华尔兹 · 战技命中后的普攻增益"),
    toggle("waltzSkill", "幽夜华尔兹 · 普攻命中后的战技增益"),
  ),
  15413: rule(
    "施放战技时获得攻击力，可计入该次战技施放属性。",
    toggle("windblume", "风花之颂 · 施放战技后的增益"),
  ),
  15414: rule(
    "基础普攻与重击增伤自动生效；能量全满时加倍。",
    toggle("fullEnergy", "破魔之弓 · 元素能量全满"),
  ),
  15415: rule(
    "仅 PlayStation 平台被动生效，甘雨不享受埃洛伊专属攻击力。该武器不能精炼。",
    toggle("playstation", "掠食者 · 在 PlayStation 平台使用"),
    stacks("predator", "掠食者 · 冰伤命中后的层数", 2),
  ),
  15416: rule("单人队伍能量上限总和固定为甘雨的 60 点，自动计算爆发增伤。"),
  15417: rule(
    "精通增益与结束时的物理追击分开计算；追击不自动归入战技。",
    toggle("squire", "王下近侍 · 森林教诲生效中"),
  ),
  15418: rule("独立展示一次沿洄物理追击；不会默认每次攻击触发，也不自动乘 3。"),
  15419: rule(
    "重击命中后的精通层数；本次触发不倒推到触发箭。",
    stacks("ibis", "鹮穿之喙 · 精通层数", 2),
  ),
  15424: rule(
    "阳炎矢为独立物理伤害；目标先受到阳炎矢后才有灼心增伤。",
    toggle("sun", "烈阳之嗣 · 目标已有灼心"),
  ),
  15425: rule(
    "可设置来自自身装备或环境的治疗；不默认存在治疗队友。",
    toggle("stillness", "静谧之曲 · 已受到治疗"),
  ),
  15426: rule(
    "元素能量减少后获得精通，可由爆发或追忆四件触发。",
    stacks("cloudforged", "筑云 · 精通层数", 2),
  ),
  15427: rule(
    "按自身装备或环境治疗后、施放战技或爆发消耗的标记数计算，不默认队友治疗。",
    stacks("rangeGauge", "测距规 · 本次消耗的团结标记", 3),
  ),
  15430: rule(
    "按瞄准状态叠层计算重击增伤。",
    stacks("feathers", "缀花之翎 · 瞄准增伤层数", 6),
  ),
  15431: rule("甘雨不是纳塔角色，单人队伍没有不同元素角色，武器被动无收益。"),
  15432: rule("独立展示一次基于生命上限的物理追击；每 15 秒最多一次。"),
  15433: rule(
    "甘雨单人无法获得满辉，仅计算基础精通增益。",
    toggle("snare", "罗网勾针 · 此前已触发元素反应"),
  ),
  15434: rule("需要装备者在后台命中，甘雨单人队伍无法触发。"),
  15435: rule("只统计装备者之外的角色，单人队伍攻击力与精通加成均为 0。"),
  15436: rule(
    "施放战技后的精通增益按开关计算。",
    toggle("covenant", "霜雪誓约 · 战技后精通增益"),
  ),
  15437: rule("充能效率常驻提升；甘雨单人不触发星烁反应，不计星烁伤害。"),
  15501: rule(
    "暴击伤害常驻提升；额外物理伤害独立展示一次成功触发，不乘触发概率。",
  ),
  15502: rule("普攻和重击基础增伤常驻；飞行层数使用下方阿莫斯专属设置。"),
  15503: rule(
    "基础精通常驻；叠满追思之符后的增益也作用于装备者。",
    toggle("elegy", "终末嗟叹之诗 · 别离之歌已生效"),
  ),
  15507: rule(
    "战技和爆发增伤常驻；白夜极星层数按命中前已生效状态选择。",
    stacks("polar", "冬极白星 · 白夜极星层数", 4),
  ),
  15508: rule("生命加成常驻；附近敌人增伤使用下方若水专属开关。"),
  15509: rule(
    "攻击力常驻提升；飞雷层数仅提高普通攻击伤害。",
    stacks("pulse", "飞雷之弦振 · 飞雷之巴印层数", 3),
  ),
  15511: rule(
    "元素增伤常驻；无休止的狩猎是加算基础伤害，参与增伤、暴击、融化。首次箭矢触发后可作用于绽发。",
    {
      key: "hunter",
      label: "猎人之径 · 狩猎状态",
      max: 2,
      options: [
        "未触发 / 已耗尽",
        "本次箭矢触发 · 仅绽发生效",
        "命中前已生效 · 所有重击",
      ],
    },
  ),
  15512: rule(
    "甘雨自身提供 1 层手法，攻击力和重击加成自动生效；没有其他队友层数。",
  ),
  15513: rule(
    "战技、生命之契增加、自身装备治疗各提供独立层；不能凭空获得治疗层。",
    toggle("heartSkill", "白雨心弦 · 已施放战技"),
    toggle("heartBond", "白雨心弦 · 受到生命之契"),
    toggle(
      "heartHeal",
      "白雨心弦 · 自身装备已产生治疗",
      "需装备可产生自身治疗的圣遗物。",
    ),
  ),
  15514: rule(
    "甘雨无法扩散，单人队伍也没有不同元素队友，全部条件被动均不生效。",
  ),
  15515: rule(
    "普攻、战技、爆发分别设置当前增伤档数（每档为精炼对应的衰减/恢复步长）。不影响重击；单人无魔导秘仪。",
    stacks("dayNormal", "黎明破晓之史 · 普攻档数", 6),
    stacks("daySkill", "黎明破晓之史 · 战技档数", 6),
    stacks("dayBurst", "黎明破晓之史 · 爆发档数", 6),
  ),
  15516: rule("防御力常驻提升；岩伤与月结晶增益不适用于甘雨的冰／物理伤害。"),
  15517: rule(
    "施放战技或爆发后 6 秒内提高攻击力。单人甘雨无法触发星烁反应。",
    toggle("silverDawn", "银昼 · 白冕的遗礼生效中"),
  ),
};
export const setRules: Record<string, Rule> = {
  none: rule("仅计算输入的主、副词条。"),
  wanderer: rule("两件精通、四件重击增伤自动生效。"),
  blizzard: rule("依据右侧敌人命中前的冰附着或冻结状态自动计算暴击率。"),
  shimenawa: rule("两件攻击力常驻；四件使用下方追忆开关。"),
  gladiator: rule("两件攻击力生效；弓角色不享受四件普攻加成。"),
  noblesse: rule("两件爆发增伤常驻；四件在下方分别设置当前与施放时状态。"),
  emblem: rule("两件充能常驻；四件按充能效率计算爆发增伤，上限 75%。"),
  "10001": rule("攻击力与重击暴击率自动生效。"),
  "10002": rule(
    "两件攻击力常驻。",
    toggle("brave", "勇士之心 · 目标生命值高于 50%"),
  ),
  "10003": rule("两件防御力生效；四件是自身抗性，不提升对敌伤害。"),
  "10004": rule("元素抗性只改变承伤，不增加对敌伤害。"),
  "10005": rule(
    "两件暴击率常驻。",
    toggle("berserker", "战狂 · 自身生命值低于 70%"),
  ),
  "10006": rule(
    "两件普攻和重击增伤常驻。",
    toggle("martial", "武人 · 施放战技后的增益"),
  ),
  "10007": rule(
    "两件精通常驻；触发反应后的四件增益不倒推到触发反应。",
    toggle("instructor", "教官 · 此前已触发反应"),
  ),
  "10008": rule("两件战技增伤常驻；四件重置冷却不改变单次伤害。"),
  "10009": rule("两件充能生效；四件排除装备者，单人队伍无额外回能。"),
  "10010": rule(
    "两件生命值生效；开宝箱治疗本身无直接伤害，可作为自身治疗来源。",
  ),
  "10011": rule("两件固定防御力生效；拾取摩拉治疗本身无直接伤害。"),
  "10012": rule("两件充能生效；四件回能不改变单次伤害。"),
  "10013": rule("受治疗加成与自身回复不直接提高伤害；四件可作为自身治疗来源。"),
  "14002": rule("雷抗不提升伤害；雷附着、感电、激化带雷目标自动享受四件增伤。"),
  "14003": rule("火抗不提升伤害；火附着或燃烧目标自动享受四件增伤。"),
  "14004": rule("治疗加成影响自身治疗，不直接增加对敌伤害。"),
  "15002": rule("甘雨无法触发扩散，风伤、扩散增伤与减抗均不作用于本计算。"),
  "15005": rule(
    "两件雷伤不影响甘雨；四件超导反应加成 40% 自动计入反应附加伤害。",
  ),
  "15006": rule("两件火伤不影响甘雨；四件融化反应加成 15% 自动计入融化乘区。"),
  "15008": rule(
    "两件物伤常驻。",
    toggle("bloodstained", "染血的骑士道 · 击败敌人后的重击增益"),
  ),
  "15009": rule("仅减少自身火附着时间，不改变对敌伤害；只有理之冠。"),
  "15010": rule("仅减少自身水附着时间，不改变对敌伤害；只有理之冠。"),
  "15011": rule("仅减少自身雷附着时间，不改变对敌伤害；只有理之冠。"),
  "15013": rule("仅减少自身冰附着时间，不改变对敌伤害；只有理之冠。"),
  "15014": rule(
    "甘雨不能产生结晶；可拾取环境产生的冰结晶，四件仅按明确设置生效。",
    toggle("petra", "悠古的磐岩 · 已拾取冰元素晶片"),
  ),
  "15015": rule(
    "甘雨自身没有护盾技能；可设置来自环境晶片的护盾，不默认队友。",
    toggle("bolide", "逆飞的流星 · 处于护盾庇护下"),
  ),
  "15016": rule(
    "两件水伤不影响甘雨。",
    toggle("depth", "沉沦之心 · 战技后普攻与重击增益"),
  ),
  "15017": rule(
    "两件生命常驻；战技命中后的攻击增益可作用于自身。",
    toggle("tenacity", "千岩牢固 · 战技命中增益已生效"),
  ),
  "15018": rule(
    "两件物伤常驻；两层时再加 25% 物伤。",
    stacks("pale", "苍白之火 · 战技命中层数", 2),
  ),
  "15021": rule("两件防御生效；单人甘雨无法岩攻击或进入后台，四件无法叠层。"),
  "15022": rule(
    "仅自身装备产生的治疗可记录；输入实际记录量（含溢出）。泡沫独立结算，不暴击、不经过防御。",
    stacks("clamHeal", "海染砗磲 · 本次记录治疗量", 30000),
  ),
  "15023": rule(
    "两件攻击常驻；爆发后与生命降低层数分别设置。",
    toggle("vermillion", "辰砂往生录 · 潜光已生效"),
    stacks("vermillionStacks", "辰砂往生录 · 生命降低层数", 4),
  ),
  "15024": rule(
    "两件攻击常驻；四件按本次普攻是否触发计算，不假设固定触发概率。",
    toggle("echoes", "来歆余响 · 本次普攻触发幽谷祝祀"),
  ),
  "15025": rule("两件草伤与四件草减抗均不影响甘雨的冰／物理伤害。"),
  "15026": rule("两件精通生效；四件仅统计其他队友，单人无额外收益。"),
  "15027": rule(
    "两件风伤不影响甘雨。",
    toggle("desert", "沙上楼阁史话 · 重击命中后增益已生效"),
  ),
  "15028": rule("两件精通生效；甘雨单人不触发绽放类反应，四件无收益。"),
  "15029": rule(
    "两件水伤不影响甘雨；四件攻击力按层数生效。",
    stacks("nymph", "水仙之梦 · 镜中水仙层数", 3),
  ),
  "15030": rule(
    "两件生命、四件战技与爆发基础 10% 增伤常驻。",
    stacks("vourukasha", "花海甘露之光 · 受伤层数", 5),
  ),
  "15031": rule(
    "两件普攻和重击增伤常驻。",
    stacks("marechaussee", "逐影猎人 · 生命变化层数", 3),
  ),
  "15032": rule(
    "两件与四件常驻战技增伤共 45%；甘雨单人没有后台，额外 25% 不生效。",
  ),
  "15033": rule(
    "仅自身装备产生的治疗可记录；输入实际治疗量（含溢出），按增益已生效的一次命中计算。",
    stacks("songHeal", "昔时之歌 · 已记录治疗量", 15000),
  ),
  "15034": rule("两件攻击生效；四件岩伤不影响甘雨。"),
  "15035": rule(
    "两件攻击常驻；生命之契可来自敌人机制，不默认存在队友。",
    stacks("whimsy", "谐律异想断章 · 生命之契变化层数", 3),
  ),
  "15036": rule(
    "两件攻击常驻；按当前增伤档数计算，可来自脱战或环境燃烧。",
    stacks("reverie", "未竟的遐思 · 增伤档数（每档 10%）", 5),
  ),
  "15037": rule(
    "单人甘雨无夜魂；仅可通过此前的冰相关反应获得 12% 冰伤，不计夜魂额外 28%。",
    toggle("scroll", "烬城勇者绘卷 · 冰相关反应增益已生效"),
  ),
  "15038": rule("甘雨无夜魂加持与夜魂值，两件和四件均无法触发。"),
  "15039": rule(
    "两件下落伤害常驻；四件仅增益下落攻击。",
    stacks("longNight", "长夜之誓 · 永照的流辉层数", 5),
  ),
  "15040": rule(
    "两件冰伤常驻；需能量为 0，且对应伤害类型未被 6 秒互斥状态禁止。",
    toggle("finaleZero", "深廊终曲 · 元素能量为 0"),
    toggle("finaleNormal", "深廊终曲 · 普攻增益可用"),
    toggle("finaleBurst", "深廊终曲 · 爆发增益可用"),
  ),
  "15041": rule("两件精通生效；甘雨单人无法触发月曜反应，四件无收益。"),
  "15042": rule(
    "两件充能生效；甘雨单人没有月兆角色，月兆等级为 0，不计初辉或满辉精通增益。",
  ),
  "15043": rule("两件精通生效；甘雨单人不造成月曜伤害，四件无收益。"),
  "15044": rule(
    "两件攻击常驻；命中后四件攻击增益可生效，甘雨没有魔女课业，不计额外暴击率。",
    toggle("winds", "风起之日 · 命中后攻击增益已生效"),
  ),
  "15045": rule("两件充能生效；甘雨没有魔女课业与魔导秘仪，四件无收益。"),
  "15046": rule(
    "两件攻击、四件超导伤害 +80% 自动计入；暴击率需目标此前已受超导影响（敌人页签设置）。",
  ),
  "15047": rule("两件攻击生效；甘雨无法触发星扩散，四件无收益。"),
  "15048": rule("两件攻击生效；甘雨无法触发星烁，四件无收益。"),
  "15049": rule(
    "持有星火时冰元素伤害暴击率提高 20%。单人甘雨无法触发星烁反应。",
    toggle("epochalSpark", "肇史之遗 · 持有星火"),
  ),
  "15050": rule("两件提高 20% 元素充能效率，四件提高 25% 战技和爆发伤害。"),
};
export const sets = [
  {
    id: "none",
    catalogId: 0,
    name: "散件 / 不计套装",
    rarity: 0,
    one: "",
    two: "仅计算输入词条",
    four: "",
    slots: [0, 1, 2, 3, 4],
  },
  ...data.sets,
];
export const gearControls = [
  ...Object.values(weaponRules),
  ...Object.values(setRules),
].flatMap((r) => r.controls);
export const gearDefaults = Object.fromEntries(
  gearControls.map((c) => [c.key, c.default ?? 0]),
);
export function gearValue(b: Build, key: string, context?: CastState) {
  return (
    context?.gear?.[key] ?? b.conditions.gear?.[key] ?? gearDefaults[key] ?? 0
  );
}
export function gearValidation(state: unknown): boolean {
  if (state === undefined) return true;
  if (!state || typeof state !== "object" || Array.isArray(state)) return false;
  return Object.entries(state).every(([key, value]) => {
    const control = gearControls.find((c) => c.key === key);
    return (
      control &&
      typeof value === "number" &&
      Number.isFinite(value) &&
      value >= 0 &&
      value <= control.max &&
      (control.max > 100 || Number.isInteger(value))
    );
  });
}
export function activeGearControls(b: Build) {
  const counts = countSets(b);
  return [
    ...(weaponRules[b.weaponId]?.controls ?? []),
    ...Object.entries(counts)
      .filter(([, n]) => n >= 4)
      .flatMap(([id]) => setRules[id]?.controls ?? []),
  ];
}
function countSets(b: Build) {
  const counts: Record<string, number> = {};
  b.artifacts.forEach((a) => (counts[a.set] = (counts[a.set] ?? 0) + 1));
  return counts;
}
export function canSelfHeal(b: Build) {
  const counts = countSets(b);
  return (
    b.weaponId === 15303 ||
    ["10010", "10011", "10013"].some((id) => (counts[id] ?? 0) >= 4)
  );
}
export function equipmentEffects(b: Build, e: Enemy, context: CastState, weaponParty?: DamageTrial["weaponParty"]) {
  const counts = countSets(b),
    has = (id: string, n = 4) => (counts[id] ?? 0) >= n;
  const v = (key: string) => gearValue(b, key, context);
  const r = b.refinement,
    scale = 1 + (r - 1) * 0.25;
  const stats: Partial<Record<Stat, number>> = {};
  const add = (stat: Stat, value: number) =>
    (stats[stat] = (stats[stat] ?? 0) + value);
  const result = {
    stats,
    all: 0,
    elemental: 0,
    normal: 0,
    charged: 0,
    plunge: 0,
    skill: 0,
    burst: 0,
    targetCR: 0,
    cryoCR: 0,
    chargedCR: 0,
    burstCR: 0,
    melt: 0,
    superconduct: 0,
    flat: 0,
    normalAtkFlat: 0,
  };
  const w = b.weaponId;
  switch (w) {
    case 15501:
      add("cd", 0.2 * scale);
      break;
    case 15503:
      add("em", 60 * scale + v("elegy") * 100 * scale);
      add("atkPct", v("elegy") * 0.2 * scale);
      break;
    case 15507:
      add("atkPct", [0, 0.1, 0.2, 0.3, 0.48][v("polar")]! * scale);
      result.skill += 0.12 * scale;
      result.burst += 0.12 * scale;
      break;
    case 15509:
      add("atkPct", 0.2 * scale);
      result.normal += [0, 0.12, 0.24, 0.4][v("pulse")]! * scale;
      break;
    case 15511:
      add("cryo", 0.12 * scale);
      break;
    case 15513: {
      const layers =
        v("heartSkill") +
        v("heartBond") +
        (canSelfHeal(b) ? v("heartHeal") : 0);
      add("hpPct", [0, 0.12, 0.24, 0.4][layers]! * scale);
      if (layers === 3) result.burstCR += 0.28 * scale;
      break;
    }
    case 15515:
      result.normal += v("dayNormal") * 0.1 * scale;
      result.skill += v("daySkill") * 0.1 * scale;
      result.burst += v("dayBurst") * 0.1 * scale;
      break;
    case 15516:
      add("defPct", 0.16 * scale);
      break;
    case 15517:
      add("atkPct", v("silverDawn") * (0.4 + 0.12 * (r - 1)));
      break;
    case 15402:
      result.skill += 0.24 * scale;
      result.burst += 0.24 * scale;
      break;
    case 15404:
      add("cr", v("royal") * 0.08 * scale);
      break;
    case 15405:
      result.normal += 0.4 * scale;
      result.charged -= 0.1;
      break;
    case 15406:
      add("atkPct", v("crescent") * 0.36 * scale);
      break;
    case 15407:
      add("atkPct", v("compound") * 0.04 * scale);
      break;
    case 15408:
      add("atkPct", v("blackcliff") * 0.12 * scale);
      break;
    case 15411:
      result.all += [0.06, 0.1, 0.14][v("twilight")]! * scale;
      break;
    case 15412:
      result.normal += v("waltzNormal") * 0.2 * scale;
      result.skill += v("waltzSkill") * 0.2 * scale;
      break;
    case 15413:
      add("atkPct", v("windblume") * 0.16 * scale);
      break;
    case 15414:
      result.normal += 0.16 * scale * (1 + v("fullEnergy"));
      result.charged += 0.12 * scale * (1 + v("fullEnergy"));
      break;
    case 15415:
      result.normal += v("playstation") * v("predator") * 0.1;
      result.charged += v("playstation") * v("predator") * 0.1;
      break;
    case 15416:
      result.burst += 60 * 0.0012 * scale;
      break;
    case 15417:
      add("em", v("squire") * (60 + 20 * (r - 1)));
      break;
    case 15419:
      add("em", v("ibis") * 40 * scale);
      break;
    case 15424:
      result.charged += v("sun") * 0.28 * scale;
      break;
    case 15425:
      result.all += v("stillness") * 0.16 * scale;
      break;
    case 15426:
      add("em", v("cloudforged") * 40 * scale);
      break;
    case 15427:
      add("atkPct", v("rangeGauge") * (0.03 + 0.01 * (r - 1)));
      add("cryo", v("rangeGauge") * (0.07 + 0.015 * (r - 1)));
      break;
    case 15430:
      result.charged += v("feathers") * 0.06 * scale;
      break;
    case 15433:
      add("em", v("snare") * 60 * scale);
      break;
    case 15436:
      add("em", v("covenant") * 120 * scale);
      break;
    case 15437:
      add("er", 0.2 * scale);
      break;
  }
  // Existing six sets and Amos/Aqua/Magic are retained in the engine for saved-build compatibility.
  for (const id of [
    "10001",
    "10002",
    "15023",
    "15024",
    "15034",
    "15035",
    "15036",
    "15044",
    "15046",
    "15047",
    "15048",
    "15049",
  ])
    if (has(id, 2)) add("atkPct", 0.18);
  for (const id of ["10007", "15026", "15028", "15041", "15043"])
    if (has(id, 2)) add("em", 80);
  for (const id of ["10009", "10012", "15042", "15045", "15050"])
    if (has(id, 2)) add("er", 0.2);
  if (has("15049")) result.cryoCR += v("epochalSpark") * 0.2;
  if (has("15050")) {
    result.skill += 0.25;
    result.burst += 0.25;
  }
  for (const id of ["10003", "15021"]) if (has(id, 2)) add("defPct", 0.3);
  for (const id of ["15017", "15030"]) if (has(id, 2)) add("hpPct", 0.2);
  for (const id of ["15008", "15018"]) if (has(id, 2)) add("physical", 0.25);
  for (const id of ["14004", "15022", "15033"])
    if (has(id, 2)) add("healing", 0.15);
  for (const id of ["10006", "15031"])
    if (has(id, 2)) {
      result.normal += 0.15;
      result.charged += 0.15;
    }
  if (has("10005", 2)) add("cr", 0.12);
  if (has("10008", 2)) result.skill += 0.2;
  if (has("10010", 2)) add("hp", 1000);
  if (has("10011", 2)) add("def", 100);
  if (has("15032", 2)) result.skill += 0.2;
  if (has("15039", 2)) result.plunge += 0.25;
  if (has("15040", 2)) add("cryo", 0.15);
  if (has("10001")) result.chargedCR += 0.3;
  if (has("10002")) result.all += v("brave") * 0.3;
  if (has("10005")) add("cr", v("berserker") * 0.24);
  if (has("10006")) {
    result.normal += v("martial") * 0.25;
    result.charged += v("martial") * 0.25;
  }
  if (has("10007")) add("em", v("instructor") * 120);
  if (has("15005")) result.superconduct += 0.4;
  if (has("15006")) result.melt += 0.15;
  if (has("15008")) result.charged += v("bloodstained") * 0.5;
  if (has("15014")) add("cryo", v("petra") * 0.35);
  if (has("15015")) {
    result.normal += v("bolide") * 0.4;
    result.charged += v("bolide") * 0.4;
  }
  if (has("15016")) {
    result.normal += v("depth") * 0.3;
    result.charged += v("depth") * 0.3;
  }
  if (has("15017")) add("atkPct", v("tenacity") * 0.2);
  if (has("15018")) {
    add("atkPct", v("pale") * 0.09);
    if (v("pale") === 2) add("physical", 0.25);
  }
  if (has("15023") && v("vermillion"))
    add("atkPct", 0.08 + v("vermillionStacks") * 0.1);
  if (has("15024") && v("echoes")) result.normalAtkFlat = 0.7;
  if (has("15027")) {
    result.normal += v("desert") * 0.4;
    result.charged += v("desert") * 0.4;
    result.plunge += v("desert") * 0.4;
  }
  if (has("15029")) add("atkPct", [0, 0.07, 0.16, 0.25][v("nymph")]!);
  if (has("15030")) {
    result.skill += 0.1 + v("vourukasha") * 0.08;
    result.burst += 0.1 + v("vourukasha") * 0.08;
  }
  if (has("15031")) add("cr", v("marechaussee") * 0.12);
  if (has("15032")) result.skill += 0.25;
  if (has("15033") && canSelfHeal(b)) result.flat += v("songHeal") * 0.08;
  if (has("15035")) result.all += v("whimsy") * 0.18;
  if (has("15036")) result.all += v("reverie") * 0.1;
  if (has("15037")) add("cryo", v("scroll") * 0.12);
  if (has("15039")) result.plunge += v("longNight") * 0.15;
  if (has("15040") && v("finaleZero")) {
    result.normal += v("finaleNormal") * 0.6;
    result.burst += v("finaleBurst") * 0.6;
  }
  if (has("15044")) add("atkPct", v("winds") * 0.25);
  if (has("15046")) {
    result.superconduct += 0.8;
    if (e.superconductActive) result.targetCR += 0.16;
  }
  const p = b.equipmentParty;
  // Manual bow stacks affect only the bow. Sets and resonance use actual teammates.
  const bow = weaponParty ?? p;
  if (w === 15512 || w === 15435 || w === 15514 || w === 15431) {
    const team = bowPartyEffects(w, r, bow ?? { same: 0, other: 0, chain: 0 });
    if (team.atkPct) add("atkPct", team.atkPct);
    if (team.em) add("em", team.em);
    result.charged += team.charged;
    result.burst += team.burst;
  }
  if (p) {
    for (const { bonuses } of p.resonance?.effects ?? []) {
      if (bonuses?.atkPct) add("atkPct", bonuses.atkPct);
      if (bonuses?.hpPct) add("hpPct", bonuses.hpPct);
      if (bonuses?.em) add("em", bonuses.em);
    }
    const triggers = b.partyProcs ?? {};
    switch (w) {
      case 15416:
        // Ganyu's own 60 energy is already counted in the base passive.
        result.burst += (Math.min(0.40, 0.0012 * (60 + (bow?.energy ?? 0))) - 0.072) * scale;
        break;
      case 15433:
        if (bow?.moon === 2 && triggers.snareActive) add("em", 60 * scale);
        break;
      case 15410:
        result.all += (triggers.ptAlley ?? 0) * 0.02 * scale;
        break;
      case 15434:
        add("atkPct", (triggers.ptRainbow ?? 0) * 0.28 * scale);
        break;
    }
    if (has("15026") && triggers.ptGilded) {
      add("atkPct", 0.14 * p.same);
      add("em", 50 * p.other);
    }
    if (has("15041") && triggers.ptMoonCrit) add("cr", 0.15 * p.moon);
    if (has("15042") && triggers.ptMoonEM) add("em", 60 * p.moon);
    if (has("15032") && triggers.ptTroupe) result.skill += 0.25;
    if (has("15021") && triggers.ptHusk) add("defPct", triggers.ptHusk * 0.06);
  }
  return result;
}
