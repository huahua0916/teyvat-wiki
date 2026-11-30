export const damageElementLabels = {
  physical: "物理",
  pyro: "火",
  hydro: "水",
  electro: "雷",
  cryo: "冰",
  anemo: "风",
  geo: "岩",
  dendro: "草",
} as const;
export type DamageElement = keyof typeof damageElementLabels;
export function elementFromText(text: string): DamageElement | undefined {
  if (text.includes("物理")) return "physical";
  return (Object.keys(damageElementLabels) as DamageElement[]).find(
    (key) =>
      key !== "physical" && text.includes(`${damageElementLabels[key]}元素`),
  );
}
export interface TalentDamageContext {
  characterId: string;
  element: string;
  weaponType: string;
  normal: boolean;
  title: string;
  label: string;
  values?: readonly string[];
}
const nonDamageAttribute =
  /加成|提高|提升|增加|降低|减免|吸收量|间隔|持续时间|冷却|治疗|恢复|上限|转化比例|流失/;
export function isDamageAttribute(label: string) {
  // “消耗递变信标伤害” describes a hit; “瞄准射击体力消耗” describes its cost.
  if (/消耗(?!.*伤害)/.test(label)) return false;
  return (
    !nonDamageAttribute.test(label) &&
    /伤害|瞄准射击|蓄力射击|幻戏虚影[一二三]段/.test(label)
  );
}
export const damageReactions = [
  "月感电",
  "月绽放",
  "月结晶",
  "星超导",
  "星扩散",
  "超绽放",
  "烈绽放",
  "超激化",
  "蔓激化",
  "蒸发",
  "融化",
  "超载",
  "感电",
  "超导",
  "扩散",
  "燃烧",
  "绽放",
  "碎冰",
] as const;
export type DamageReaction = (typeof damageReactions)[number];
const reactionPattern = new RegExp(damageReactions.join("|"), "g");
const reactionElements: Partial<Record<DamageReaction, DamageElement>> = {
  月感电: "electro",
  月绽放: "dendro",
  月结晶: "geo",
  超载: "pyro",
  感电: "electro",
  超导: "cryo",
  燃烧: "pyro",
  绽放: "dendro",
  烈绽放: "dendro",
  超绽放: "dendro",
  超激化: "electro",
  蔓激化: "dendro",
  碎冰: "physical",
};
// Attribute titles alone omit these distinctions. Rules are scoped to character,
// talent and row, so a passive merely mentioning a reaction cannot recolor a hit.
// Sources: imported talent descriptions; BWIKI character pages for Nefer/Zibai/Linnaea.
export const specialDamageRows: Record<
  string,
  Record<
    string,
    Record<
      string,
      {
        element?: DamageElement;
        reaction?: DamageReaction;
        ignoreLabelReaction?: boolean;
        variableElementLabel?: string;
        note?: string;
      }
    >
  >
> = {
  // 「绽放」是霜灭的招式阶段名称，并非草元素绽放反应。
  "10000002": { "神里流·霜灭": { 绽放伤害: { ignoreLabelReaction: true } } },
  "10000125": { 月露泼降: { 月露涤荡伤害: { reaction: "月绽放" } } },
  "10000122": {
    "弈术·千夜一舞": {
      幻戏虚影一段: { reaction: "月绽放" },
      幻戏虚影二段: { reaction: "月绽放" },
      幻戏虚影三段: { reaction: "月绽放" },
    },
  },
  "10000119": { "圣言述咏·终宵永眠": { 长按二段伤害: { reaction: "月绽放" } } },
  "10000120": {
    "旧仪·夜客致访": {
      雷霆交响伤害: { reaction: "月感电" },
      雷霆交响额外伤害: { reaction: "月感电" },
    },
  },
  "10000126": {
    天地忽然身: {
      灵驹飞踏第二段伤害: { reaction: "月结晶" },
      月转时隙第四段额外伤害: { reaction: "月结晶" },
    },
    三垣威仪法: { 技能第二段伤害: { reaction: "月结晶" } },
  },
  "10000130": {
    "对策·露米呀吼吼！": {
      露米加力重锤伤害: { reaction: "月结晶" },
      露米百万吨重锤伤害: { reaction: "月结晶" },
    },
  },
  "10000104": {
    灵缰追影: { 焕光追影弹伤害: { variableElementLabel: "元素转化" } },
    索魂命袭: { 溢光索魂弹伤害: { variableElementLabel: "元素转化" } },
  },
  "10000083": { "魔术·运变惊奇": { 彩练术弹伤害: { variableElementLabel: "元素转化" } } },
  "10000132": {
    "叮铃铃·猎魔之音": { "咚锵锵·裁魔之惩伤害": { variableElementLabel: "元素转化" } },
  },
  "10000059": {
    聚风蹴: {
      聚风真眼伤害: {
        variableElementLabel: "随目标附着元素",
        note: "聚风真眼爆发时造成与施加标记时目标所附着的水、火、冰或雷元素对应的伤害。",
      },
    },
  },
  "10000113": {
    复合镇静域: {
      镇静标记伤害: {
        variableElementLabel: "随目标附着元素",
        note: "镇静标记根据命中时目标附着的水、火、冰或雷元素，造成对应元素伤害。",
      },
    },
  },
  "10000124": {
    "奇策·财富分配方案": {
      猫猫球伤害: {
        variableElementLabel: "随瓶内元素",
        note: "满辉时，猫猫球造成呼噜噜秘藏瓶中装填的火、水、雷或冰元素伤害。",
      },
    },
    "秘器·猎人的七道具": {
      猫型家用互助协调器伤害: {
        variableElementLabel: "元素转化",
        note: "满辉时，协调器完成转化后造成相应的火、水、雷或冰元素伤害。",
      },
    },
  },
  "10000131": {
    "圣言默示·天路历程": {
      奥迹造影伤害: {
        variableElementLabel: "随场上角色元素",
        note: "奥迹造影造成与触发协同攻击的当前场上角色相同的元素伤害。",
      },
    },
  },
  "10000136": {
    "律定·变量侦测": {
      稳态炉心消耗递变信标伤害: { reaction: "星超导" },
      稳态炉心引爆伤害: { reaction: "星超导" },
    },
  },
  "10000137": {
    "近卫战法·盾剑攻斥": {
      "臼炮直射·抵近轰击伤害": { element: "electro" },
    },
  },
  "10000128": {
    烈风终坠: Object.fromEntries(
      [
        "狂飙突进·一段伤害",
        "狂飙突进·二段伤害",
        "狂飙突进·三段伤害",
        "狂飙突进·四段伤害",
        "狂飙突进·五段伤害",
        "狂飙突进·重击伤害",
        "四风将起伤害",
        "苍噬伤害",
      ].map((label) => [
        label,
        {
          variableElementLabel: "元素转化",
          note: "双持攻击含风元素与随队伍变化的伤害部分；图鉴未选择队伍，不把整行固定标成风伤。",
        },
      ]),
    ),
    我即朔风: {
      技能第一段伤害: {
        variableElementLabel: "元素转化",
        note: "默认风伤；队伍存在火、水、雷、冰角色时，可转为对应元素。",
      },
    },
  },
};
function specialRow(context: TalentDamageContext) {
  return specialDamageRows[context.characterId]?.[context.title]?.[
    context.label
  ];
}
export function talentDamageReactions(
  label: string,
  context?: TalentDamageContext,
): DamageReaction[] {
  if (!isDamageAttribute(label)) return [];
  if (context && specialRow(context)?.ignoreLabelReaction) return [];
  const explicit = [
    ...new Set(label.match(reactionPattern) ?? []),
  ] as DamageReaction[];
  const special = context && specialRow(context)?.reaction;
  return special ? [special] : explicit;
}
function variableElementLabel(context: TalentDamageContext) {
  return specialRow(context)?.variableElementLabel ??
    (/元素转化|附加元素|附带元素|元素吸收/.test(context.label) ? "元素转化" : undefined);
}
// One talent can include physical hits, elemental hits, healing and buffs.
// Normal attack multipliers use the uninfused base state unless explicitly labeled.
export function talentDamageElement(
  context: TalentDamageContext,
): DamageElement | undefined {
  const { characterId, element, weaponType, normal, title, label } = context;
  if (!isDamageAttribute(label) || variableElementLabel(context)) return;
  const explicit = elementFromText(label) ?? specialRow(context)?.element;
  if (explicit) return explicit;
  const own = elementFromText(`${element}元素`);
  const reactions = talentDamageReactions(label, context);
  if (reactions.length) {
    if (reactions.length === 1 && reactions[0] === "扩散") return;
    return reactionElements[reactions[0]!] ?? own;
  }
  if (characterId === "10000051" && title === "凝浪之光剑")
    return label === "技能伤害" ? "cryo" : "physical";
  if (characterId === "10000044" && title === "叛逆刮弦") return "physical";
  if (characterId === "10000085" && label === "四阶高压粉碎伤害")
    return "physical";
  if (characterId === "10000133" && normal && /重击|功率过载/.test(label))
    return "cryo";
  if (!normal) return own;
  if (weaponType === "法器") return own;
  if (/灵息之刺|流涌之刃|刃轮巡猎|雷霆飞缒/.test(label)) return own;
  if (weaponType === "弓") {
    if (
      /^[一二三四五六七八九十]段伤害|下坠|下落|坠地/.test(label) ||
      label === "瞄准射击"
    )
      return "physical";
    return own;
  }
  return "physical";
}
export function talentDamageTraits(
  context: TalentDamageContext,
): { label: string; note: string }[] {
  if (!isDamageAttribute(context.label)) return [];
  const traits: { label: string; note: string }[] = [];
  const variableLabel = variableElementLabel(context);
  if (variableLabel)
    traits.push({
      label: variableLabel,
      note:
        specialRow(context)?.note ??
        "伤害元素取决于吸收、接触或队伍中的元素；未选择具体条件时保持中性底色。",
    });
  if (/灵息之刺|芒性/.test(context.label))
    traits.push({
      label: "芒性",
      note: "始基力属性；伤害底色仍按实际元素，不作为独立元素或反应。",
    });
  if (/流涌之刃|荒性/.test(context.label))
    traits.push({
      label: "荒性",
      note: "始基力属性；伤害底色仍按实际元素，不作为独立元素或反应。",
    });
  if (
    context.values?.some(
      (value) => value.includes("物理") && /[火水雷冰风岩草]元素/.test(value),
    )
  )
    traits.push({
      label: "混合伤害",
      note: "同一行含不同元素的伤害段，各倍率按紧随其后的元素说明分别着色。",
    });
  return traits;
}
// Explicit suffixes in a mixed row take priority (e.g. 100%冰元素 + 50%物理).
export function numberDamageElement(
  suffix: string,
  fallback?: DamageElement,
): DamageElement | undefined {
  const match = suffix.match(/^\s*(物理|[火水雷冰风岩草]元素)/);
  return match ? elementFromText(match[1]!) : fallback;
}
