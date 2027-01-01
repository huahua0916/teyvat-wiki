import { rule, stacks, toggle, type GanyuBowEffects, type GanyuGearContext, type GanyuPartyContext, type Rule } from '../gear.ts'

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
    "要害追击单独造成物理伤害，必定暴击，每 10 秒最多一次。",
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
  15410: rule("按后台累积的层数提高伤害，登场 4 秒后逐渐衰减。"),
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
  15416: rule("按队伍能量上限总和计算爆发增伤，含甘雨的 60 点。"),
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
  15431: rule("纳塔或非冰元素队友每人计 1 层，达到 3 层后额外提高精通。"),
  15432: rule("独立展示一次基于生命上限的物理追击；每 15 秒最多一次。"),
  15433: rule(
    "触发元素反应后提高元素精通，武器月兆为满辉时加成翻倍。",
    toggle("snare", "罗网勾针 · 此前已触发元素反应"),
  ),
  15434: rule("装备者在后台命中后提高攻击力。"),
  15435: rule("冰元素队友提高精通，非冰元素队友提高攻击力，均不含甘雨。"),
  15436: rule(
    "施放战技后的精通增益按开关计算。",
    toggle("covenant", "霜雪誓约 · 战技后精通增益"),
  ),
  15437: rule("充能效率常驻提升，星烁增益作用于队伍。", toggle("venom", "蛇信的死毒已生效")),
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
    "重击加成常驻，手法每层提高攻击力，含甘雨自身的 1 层。",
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
    "按非冰元素队友人数提高重击和爆发伤害，至多计算 2 人。甘雨无法触发扩散。",
  ),
  15515: rule(
    "普攻、战技和爆发分别设置命中前的增伤档数，命中后按魔导·秘仪与攻击类型恢复档数，不影响重击。",
    stacks("dayNormal", "黎明破晓之史 · 普攻档数", 6),
    stacks("daySkill", "黎明破晓之史 · 战技档数", 6),
    stacks("dayBurst", "黎明破晓之史 · 爆发档数", 6),
  ),
  15516: rule("防御力常驻提升，霜妖精的恶戏仅强化队友。", toggle("cage", "霜妖精的报恩期间附近存在月笼")),
  15517: rule(
    "施放战技或爆发后 6 秒内提高攻击力。单人甘雨无法触发星烁反应。",
    toggle("silverDawn", "银昼 · 白冕的遗礼生效中"),
  ),
};

export const bowHints = {
  // Bows
  slingshot: '按飞行时间调整普攻和重击伤害',
  slingshotBloom: '绽发比箭矢晚约 0.3 秒，单独计算增伤',
  royal: '每次造成伤害叠 1 层，暴击后清空',
  crescent: '重击命中要害后，攻击力提升 10 秒',
  compound: '普攻或重击命中叠层，持续 6 秒',
  blackcliff: '每击败一名敌人提升攻击力，持续 30 秒',
  ptAlley: '后台每秒叠 1 层，登场 4 秒后衰减',
  twilight: '命中后切换增伤状态，每 7 秒最多切换一次',
  waltzNormal: '接下来 5 秒提高普攻伤害',
  waltzSkill: '接下来 5 秒提高战技伤害',
  windblume: '攻击力提升 6 秒，本次战技也生效',
  fullEnergy: '能量充满时，普攻和重击的被动增伤翻倍',
  playstation: '仅在此平台上启用冰伤命中的增益',
  predator: '每层提高普攻与重击伤害，持续 6 秒',
  squire: '施放战技或爆发后提升精通，退场时移除',
  ibis: '重击命中后叠 1 层，持续 6 秒',
  sun: '阳炎矢命中后，对该目标的重击增伤 10 秒',
  stillness: '伤害提升 8 秒，在后台也能触发',
  cloudforged: '元素能量减少时叠 1 层，持续 18 秒',
  rangeGauge: '治疗或受治疗时获得，施放战技或爆发时消耗',
  feathers: '每瞄准 0.5 秒叠 1 层',
  snare: '反应后精通提升 12 秒，满辉时加成翻倍',
  ptRainbow: '增益持续 8 秒，登场后仍有效',
  covenant: '施放后 12 秒内生效',
  amos: '每 0.1 秒叠 1 层，绽发多计 3 层，最多 5 层',
  elegy: '集齐 4 枚符后，精通和攻击力提升 12 秒',
  polar: '普攻、重击、战技、爆发命中各叠 1 层',
  aqua: '附近有敌人时增伤，后台也生效',
  pulse: '普攻造成伤害、施放战技、能量未满各 1 层',
  huntActive: '重击命中后按精通强化后续重击，最多 12 次或 10 秒',
  huntArrow: '开启时需霜华矢直接命中，仅强化本箭的绽发。关闭时命中前已生效',
  heartSkill: '施放后获得 1 层疗护，持续 25 秒',
  heartBond: '增加时获得 1 层疗护，持续 25 秒',
  heartHeal: '进行治疗时获得 1 层疗护，持续 20 秒',
  heartGrace: '失去满层后，爆发暴击率加成保留 4 秒',
  dayNormal: '仅提高普攻伤害，不影响重击',
  daySkill: '战斗中，战技增伤每秒降低 1 档',
  dayBurst: '战斗中，爆发增伤每秒降低 1 档',
  ptHex: '命中后改为普攻、战技和爆发各提升 2 档',
  ptDayHit: '通常只提升对应攻击 1 档，最多 6 档',
  venom: '战技或爆发命中叠满 3 层后，提升全队星烁反应伤害 12 秒',
  cage: '战技命中后 6 秒内，队友获得岩伤及月结晶增益',
  silverDawn: '施放战技或爆发后提升攻击力，初始持续 6 秒',
}

export const bowEffects: Record<number, (ctx: GanyuGearContext) => void> = {
  15501({ add, scale }) { add("cd", 0.2 * scale); },
  15503({ add, v, scale }) {
    add("em", 60 * scale + v("elegy") * 100 * scale);
    add("atkPct", v("elegy") * 0.2 * scale);
  },
  15507({ result, add, v, scale }) {
    add("atkPct", [0, 0.1, 0.2, 0.3, 0.48][v("polar")]! * scale);
    result.skill += 0.12 * scale;
    result.burst += 0.12 * scale;
  },
  15509({ result, add, v, scale }) {
    add("atkPct", 0.2 * scale);
    result.normal += [0, 0.12, 0.24, 0.4][v("pulse")]! * scale;
  },
  15511({ add, scale }) { add("cryo", 0.12 * scale); },
  15513({ result, add, v, canSelfHeal, b, scale }) {
    const layers =
      v("heartSkill") +
      v("heartBond") +
      (canSelfHeal(b) ? v("heartHeal") : 0);
    add("hpPct", [0, 0.12, 0.24, 0.4][layers]! * scale);
    if (layers === 3) result.burstCR += 0.28 * scale;
  },
  15515({ result, v, scale }) {
    result.normal += v("dayNormal") * 0.1 * scale;
    result.skill += v("daySkill") * 0.1 * scale;
    result.burst += v("dayBurst") * 0.1 * scale;
  },
  15516({ add, scale }) { add("defPct", 0.16 * scale); },
  15517({ add, v, r }) { add("atkPct", v("silverDawn") * (0.4 + 0.12 * (r - 1))); },
  15402({ result, scale }) {
    result.skill += 0.24 * scale;
    result.burst += 0.24 * scale;
  },
  15404({ add, v, scale }) { add("cr", v("royal") * 0.08 * scale); },
  15405({ result, scale }) {
    result.normal += 0.4 * scale;
    result.charged -= 0.1;
  },
  15406({ add, v, scale }) { add("atkPct", v("crescent") * 0.36 * scale); },
  15407({ add, v, scale }) { add("atkPct", v("compound") * 0.04 * scale); },
  15408({ add, v, scale }) { add("atkPct", v("blackcliff") * 0.12 * scale); },
  15411({ result, v, scale }) { result.all += [0.06, 0.1, 0.14][v("twilight")]! * scale; },
  15412({ result, v, scale }) {
    result.normal += v("waltzNormal") * 0.2 * scale;
    result.skill += v("waltzSkill") * 0.2 * scale;
  },
  15413({ add, v, scale }) { add("atkPct", v("windblume") * 0.16 * scale); },
  15414({ result, v, scale }) {
    result.normal += 0.16 * scale * (1 + v("fullEnergy"));
    result.charged += 0.12 * scale * (1 + v("fullEnergy"));
  },
  15415({ result, v }) {
    result.normal += v("playstation") * v("predator") * 0.1;
    result.charged += v("playstation") * v("predator") * 0.1;
  },
  15416({ result, scale }) { result.burst += 60 * 0.0012 * scale; },
  15417({ add, v, r }) { add("em", v("squire") * (60 + 20 * (r - 1))); },
  15419({ add, v, scale }) { add("em", v("ibis") * 40 * scale); },
  15424({ result, v, scale }) { result.charged += v("sun") * 0.28 * scale; },
  15425({ result, v, scale }) { result.all += v("stillness") * 0.16 * scale; },
  15426({ add, v, scale }) { add("em", v("cloudforged") * 40 * scale); },
  15427({ add, v, r }) {
    add("atkPct", v("rangeGauge") * (0.03 + 0.01 * (r - 1)));
    add("cryo", v("rangeGauge") * (0.07 + 0.015 * (r - 1)));
  },
  15430({ result, v, scale }) { result.charged += v("feathers") * 0.06 * scale; },
  15433({ add, v, scale }) { add("em", v("snare") * 60 * scale); },
  15436({ add, v, scale }) { add("em", v("covenant") * 120 * scale); },
  15437({ add, scale }) { add("er", 0.2 * scale); },
}

// Called after resonance. The wearer's own energy is already in bowEffects.
export const bowPartyPassives: Record<number, (ctx: GanyuPartyContext) => void> = {
  15416({ result, scale, bow }) {
    result.burst += (Math.min(0.40, 0.0012 * (60 + (bow?.energy ?? 0))) - 0.072) * scale;
  },
  15433({ add, scale, triggers, bow }) { if (bow?.moon === 2 && triggers.snareActive) add("em", 60 * scale); },
  15410({ result, scale, triggers }) { result.all += (triggers.ptAlley ?? 0) * 0.02 * scale; },
  15434({ add, scale, triggers }) { add("atkPct", (triggers.ptRainbow ?? 0) * 0.28 * scale); },
}

// Hit-level checks depend on the individual arrow or the target's current aura.
export const ganyuBows: Record<number, GanyuBowEffects> = {
  15301: { aura: (pyro, hydro, rank) => pyro || hydro ? .12 + .03 * (rank - 1) : 0 },
  15302: {
    arrow: ({ isCharged, c, id, r }) =>
      isCharged && (id === 'bloom' ? c.bloomWeakspot : c.weakspot) ? .24 + .06 * (r - 1) : 0,
  },
  15303: { selfHeal: true },
  15304: {
    arrow({ isNormal, isCharged, id, r, value }) {
      if (!isNormal && !isCharged) return 0
      const distance = value(id === 'bloom' ? 'slingshotBloom' : 'slingshot')
      return distance === 0 ? -.1 : distance === 2 ? .36 + .06 * (r - 1) : 0
    },
  },
  15502: {
    bonus: ({ isCharged, isNormal, r, c, id }) => isCharged || isNormal
      ? .09 + .03 * r + Math.min(5, c.amosStacks + (id === 'bloom' ? 3 : 0)) * (.06 + .02 * r)
      : 0,
  },
  15508: {
    hp: r => .12 + .04 * r,
    bonus: ({ c, r }) => c.aqua ? .15 + .05 * r : 0,
  },
  15511: {
    flat({ isCharged, value, id, c, em, r }) {
      if (!isCharged) return 0
      const hunt = value('hunter')
      return hunt === 2 || (hunt === 1 && id === 'bloom' && c.arrowHits) ? em * (1.6 + .4 * (r - 1)) : 0
    },
  },
  15512: { bonus: ({ isCharged, r }) => isCharged ? .12 + .04 * r : 0 },
  15513: {
    burstCR: (b, canSelfHeal) => b.heartGrace && canSelfHeal(b) ? .28 * (1 + .25 * (b.refinement - 1)) : undefined,
  },
  15501: {
    proc({ proc }) {
      proc(
        "weapon-harp",
        "天空之翼 · 回响",
        1.25,
        "按成功触发的一次独立物理追击计算，不折算触发概率",
      );
    },
  },
  15409: {
    proc({ proc, scale }) {
      proc(
        "weapon-hunt",
        "苍翠猎弓 · 风之眼单跳",
        0.4 * scale,
        "一次风之眼物理伤害，不自动乘持续跳数",
      );
    },
  },
  15305: {
    proc({ proc, c, scale }) {
      if ((c.bloomWeakspot === undefined || c.weakspot || c.bloomWeakspot)) proc(
        "weapon-messenger",
        "信使 · 要害追击",
        1 * scale,
        "假设有效要害命中且被动不在冷却；此追击必定暴击",
        { forceCrit: true },
      );
    },
  },
  15417: {
    proc({ proc, r }) {
      proc(
        "weapon-squire",
        "王下近侍 · 教诲结束追击",
        1 + 0.2 * (r - 1),
        "森林教诲结束时的一次独立物理伤害",
      );
    },
  },
  15418: {
    proc({ proc, scale }) {
      proc(
        "weapon-line",
        "竭泽 · 沿洄追击",
        0.8 * scale,
        "沿洄的一次独立物理伤害，不自动乘三次",
      );
    },
  },
  15424: {
    proc({ proc, scale }) {
      proc(
        "weapon-sun",
        "烈阳之嗣 · 阳炎矢",
        0.6 * scale,
        "一次独立物理伤害，不受重击增伤影响",
      );
    },
  },
  15432: {
    proc({ proc, scale }) {
      proc(
        "weapon-sequence",
        "冷寂迸音 · 范围追击",
        0.4 * scale,
        "按当前生命上限计算的一次独立物理伤害",
        { scaling: "生命值" },
      );
    },
  },
}
