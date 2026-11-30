interface MaterialNote {
  label: string;
  text: string;
}

export interface SpecialGrowthContent {
  sources: MaterialNote[];
  usageTitle: string;
  uses: MaterialNote[];
  hasIntroEffect?: boolean;
  showCharacters?: boolean;
  conversionCosts?: { grade: string; count: number }[];
}

export const specialGrowthMaterials: Partial<Record<string, SpecialGrowthContent>> = {
  // 智识之冕
  "104319": {
    hasIntroEffect: true,
    sources: [
      { label: "限时活动", text: "参与指定活动获得。" },
      { label: "供奉奖励", text: "忍冬之树、神樱等供奉系统的部分等级奖励。" },
      { label: "星辉兑换", text: "可用 50 个无主的星辉兑换 1 个。" },
    ],
    usageTitle: "养成用途",
    uses: [{ label: "天赋升级", text: "单个战斗天赋从 9 级升至 10 级，消耗 1 个智识之冕。" }],
  },
  // 星与火的基石
  "113063": {
    sources: [{ label: "任务奖励", text: "完成纳塔任务获得，例如「过去与未来」「最后的回火夜」「自过往的启示」。" }],
    usageTitle: "养成用途",
    uses: [{ label: "天赋升级", text: "单个天赋升至 7、8、9、10 级时，每次消耗 1 个。" }],
    showCharacters: true,
  },
  // 异梦溶媒
  "113021": {
    hasIntroEffect: true,
    sources: [{ label: "周本挑战", text: "完成征讨领域或北风的王狼挑战，有机会获得。" }],
    usageTitle: "转化用途",
    uses: [
      { label: "周本材料", text: "将一种周本天赋材料转为同一周本的另一种，每次消耗 1 个异梦溶媒。" },
      { label: "武器原胚", text: "将原胚转为另一地区的同武器类型原胚，每次消耗 2 个异梦溶媒。" },
    ],
  },
  // 嬗变之尘
  "104201": {
    hasIntroEffect: true,
    sources: [{ label: "星尘兑换", text: "5 个无主的星尘可兑换 10 个嬗变之尘。" }],
    usageTitle: "转化用途",
    uses: [{ label: "宝石转化", text: "在合成台把一种元素宝石转成同品阶的另一种元素宝石。" }],
    conversionCosts: [
      { grade: "碎屑", count: 1 }, { grade: "断片", count: 3 },
      { grade: "块", count: 9 }, { grade: "完整宝石", count: 27 },
    ],
  },
  // 祝圣之霜
  "105005": {
    hasIntroEffect: true,
    sources: [
      { label: "道具萃取", text: "「圣言自明机」萃取获取" },
      { label: "挑战奖励", text: "「幻想真境剧诗」星章奖励" },
      { label: "活动与探索", text: "「砺行修远」获取；纳塔、挪德卡莱等地区探索获取" },
      { label: "纪行", text: "「珍珠纪行」获取" },
    ],
    usageTitle: "使用方式",
    uses: [{ label: "圣遗物定义", text: "在圣言自明机中消耗祝圣之霜，指定套装、部位、主属性和两条追加属性，生成一件五星圣遗物。" }],
  },
  // 启圣之尘
  "105006": {
    sources: [
      { label: "幽境危战", text: "危战嘉奖、挑战奖励" },
      { label: "活动与探索", text: "「砺行修远」获取；挪德卡莱、至冬等地区探索获取" },
      { label: "纪行", text: "「珍珠纪行」和「珍珠之歌」获取" },
    ],
    usageTitle: "使用方式",
    uses: [{ label: "圣遗物重塑", text: "选择一件已满级的五星圣遗物，指定两条追加属性，重新分配原有追加属性的强化次数。" }],
  },
};
