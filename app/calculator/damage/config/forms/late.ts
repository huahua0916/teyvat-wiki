import { form, type AttackForm, type FormTable } from './types.ts'
import { colors } from '../characters/modern-common.ts'

// Compare mutually exclusive reactions with the same talent coefficient source.
// Their reaction badges already identify the alternatives in every damage table.
function stellarPair(tag: string, values: AttackForm['values'], rows: string[], minC?: number) {
  return rows.flatMap(id => ['星超导', '星扩散'].map((reaction, i) =>
    form(tag + ' · ' + reaction, { ...values, radiance: i + 1 }, [id], { minC, hideTag: true })))
}

// The Moon Sign, teammate elements and unlocked passives come from the actual
// build. Trying a different cast must never supply missing teammates.
export const lateForms: FormTable = {
  116: { // 伊涅芙
    hide: ['cloud', 'edict', 'thunder'],
    forms: [
      form('附近有雷暴云', { cloud: 1 }, ['skill.cloud'], { minA: 1 }),
      form('爆发命中', { edict: 1 }, ['burst.edict'], { minC: 2 }),
      form('载流复合', { cloud: 1, current: 1, thunder: 1 }, ['skill.current'], { minA: 1, minC: 6 }),
    ],
  },
  119: { // 菈乌玛
    hide: ['forestActive'],
    defaults: { dew: 3 },
    minimum: { dew: 1 },
    forms: [
      form('点按', { dew: 0 }, ['skill.1']),
      form('长按', {}, ['skill.2', 'skill.dew']),
      form('圣域前 8 次', { forestActive: 1 }, ['skill.forest'], { minC: 6 }),
      form('常态', { prayer: 0 }, ['normal.1', 'normal.2', 'normal.3'], { minC: 6, fallback: true, hideTag: true }),
      form('苍色祷歌', { prayer: 1 }, ['normal.hymn'], { minC: 6 }),
    ],
  },
  120: { // 菲林斯
    hide: ['flame', 'lance', 'cloud'],
    forms: [
      form('常态', { flame: 0 }, ['normal.*'], { hideTag: true }),
      form('幽焰显迹', { flame: 1 }, ['skill.1', 'skill.2', 'skill.3', 'skill.4', 'skill.5', 'skill.6', 'skill.7']),
      form('常规爆发', { flame: 1 }, ['burst.1', 'burst.middle', 'burst.last']),
      form('北国枪阵', { flame: 2, lance: 1 }, ['skill.lance', 'burst.symphony']),
      form('满辉雷暴云', { flame: 2, cloud: 1 }, ['burst.thunder']),
    ],
  },
  121: { // 爱诺
    hide: ['support'],
    forms: [form('后台协同', { support: 1, backstage: 1 }, ['burst.extra'], { minC: 2 })],
  },
  122: { // 奈芙尔。四命影舞会改变草抗，常规攻击沿用当前影舞与否。
    hideBelow: { dance: 4 },
    forms: [
      form('无草露', { dance: 1 }, ['normal.5'], { fallback: true, hideTag: true }),
      form('影舞', { dance: 2 }, ['skill.5', 'skill.7', 'skill.shadow*', 'skill.real2', 'skill.finish']),
    ],
  },
  124: { // 雅珂达。装满分支在满辉下自动将第三档风伤替换为猫猫球。
    hide: ['ball', 'coordinator'],
    hideBelow: { bottle: 6 },
    forms: [
      form('未接触', { bottle: 0 }, ['skill.1'], { hideTag: true }),
      form('未装满', { bottle: 1 }, ['skill.2']),
      form('装满', { bottle: 2 }, ['skill.3']),
      ...colors.map((el, ball) => form(el + '转化', { bottle: 2, ball }, ['skill.ball'])),
      ...colors.map((el, i) => form(el + '转化', { coordinator: i + 1 }, ['burst.2'])),
    ],
  },
  125: { // 哥伦比娅。引力干涉决定二命转化的面板，保留选项供其他伤害使用。
    hide: ['dew'],
    hideBelow: { gravity: 2 },
    forms: [
      form('无草露', { dew: 0 }, ['normal.4'], { hideTag: true }),
      form('消耗草露', { dew: 1 }, ['normal.dew']),
      form('引力干涉', { gravity: 1 }, ['skill.charge']),
      form('引力干涉', { gravity: 2 }, ['skill.bloom']),
      form('引力干涉', { gravity: 3 }, ['skill.crystal']),
    ],
  },
  126: { // 兹白
    hideBelow: { moonShift: 2, radiance: 6 },
    forms: [
      form('常态', { moonShift: 0 }, ['normal.*'], { hideTag: true }),
      form('月转时隙', { moonShift: 1 }, ['skill.6', 'skill.7', 'skill.8', 'skill.9', 'skill.10', 'skill.11', 'skill.12', 'skill.fourth']),
      form('浮光≥70', { moonShift: 1 }, ['skill.1', 'skill.stride'], { minimum: { radiance: 70 } }),
    ],
  },
  127: { // 叶洛亚
    hide: ['aim'],
    forms: [
      form('点按', { aim: 0 }, ['skill.1']),
      form('长按', { aim: 1 }, ['skill.3']),
      form('消耗满 7 层', { song: 1 }, ['burst.adon'], { minC: 2 }),
    ],
  },
  128: { // 法尔伽
    hide: ['charge'],
    forms: [
      form('常态', { charge: 0 }, ['normal.*'], { hideTag: true }),
      form('狂飙突进', { charge: 1 }, ['skill.blade*', 'skill.gale']),
    ],
  },
  129: { // 洛恩。保留奇谋选择，以便裁罚遂成使用当前争胜增益。
    hide: ['blade'],
    forms: [
      form('常态', { scheme: 0 }, ['normal.*'], { hideTag: true }),
      form('奇谋', { scheme: 1, blade: 1 }, ['skill.*']),
    ],
  },
  130: { // 莉奈娅
    hide: ['lumi', 'quick', 'cageNearby'],
    forms: [
      form('常规', { quick: 0 }, ['normal.5']),
      form('快捷矢', { quick: 1 }, ['normal.5']),
      form('点按', { lumi: 1 }, ['skill.1']),
      form('附近有月笼', { lumi: 1, cageNearby: 1 }, ['skill.hammer']),
      form('连续点按', { lumi: 2 }, ['skill.megaton']),
    ],
  },
  131: { // 尼可
    hide: ['unity'],
    forms: [
      form('本人触发', {}, ['burst.shadow']),
      form('本人触发', { unity: 1 }, ['burst.unity'], { minC: 1 }),
    ],
  },
  132: { // 布伦妮。每次扩散只转换成一种元素，四种结果互斥。
    hide: ['hunter', 'bell'],
    forms: [
      form('扩散前', { hunter: 0 }, ['skill.1']),
      ...colors.map((el, i) => form(el + '转化', { hunter: i + 1 }, ['skill.hammer*'])),
      ...colors.map((el, i) => form(el + '转化', { bell: i + 1 }, ['burst.hammer*'], { minA: 1 })),
    ],
  },
  133: { // 桑多涅。功率影响棱晶弹倍率，射线和过载重击只切换自身的攻击状态。
    hide: ['overheated', 'resonance', 'radiance'],
    defaults: { polarField: 1 },
    forms: [
      form('解算模式', { power: 50, overheated: 0 }, ['normal.4'], { hideTag: true }),
      form('未辉映', { power: 50, overheated: 0, radiance: 0 }, ['normal.5', 'normal.beam'], { hideTag: true }),
      ...stellarPair('冷凝射线', { power: 50, overheated: 0 }, ['normal.beamStar', 'normal.beam']),
      form('功率过载', { power: 100 }, ['normal.7']),
      ...stellarPair('辉映', { resonance: 1 }, ['skill.prism', 'skill.assist', 'burst.focus']),
      form('未辉映', { radiance: 0 }, ['burst.2'], { hideTag: true }),
    ],
  },
  137: { // 瓦列里。两档命座共用同一组攻击，各自使用已解锁的势能输入。
    forms: [
      form('势能＜40', { impact: 0, impactC4: 0 }, ['normal.4']),
      form('势能≥40', {}, ['normal.mortar'], { minimum: { impact: 40, impactC4: 40 } }),
    ],
  },
  143: { // 薇斯纳
    hide: ['tier', 'radiance'],
    forms: [
      form('一阶', { gale: 1, tier: 0 }, ['skill.2']),
      form('二阶', { gale: 1, tier: 1 }, ['skill.3']),
      form('二阶', { gale: 1, tier: 1, radiance: 0 }, ['skill.4']),
      form('二阶辉映', { gale: 1, tier: 1, radiance: 1 }, ['skill.second'], { hideTag: true }),
      form('三阶', { gale: 1, tier: 2, radiance: 0 }, ['skill.6', 'skill.8']),
      form('三阶辉映', { gale: 1, tier: 2, radiance: 1 }, ['skill.third', 'skill.last'], { hideTag: true }),
      form('巡风列装', { gale: 1, tier: 2 }, ['skill.10'], { hideTag: true }),
      form('变移', { gale: 1, tier: 2, shift: 1 }, ['skill.shift'], { minC: 6 }),
      form('变移', { gale: 1, tier: 2, shift: 1, radiance: 0 }, ['skill.spirit'], { minC: 6 }),
      form('变移辉映', { gale: 1, tier: 2, shift: 1, radiance: 1 }, ['skill.starShift'], { minC: 6, hideTag: true }),
      form('未辉映', { radiance: 0 }, ['burst.1'], { hideTag: true }),
      form('辉映', { radiance: 1 }, ['burst.spirit'], { hideTag: true }),
    ],
  },
  147: { // 达妮卡。只有后台协同按后台武器及圣遗物加成计算。
    hide: ['allyHit', 'radiance'],
    defaults: { polarField: 1 },
    forms: [
      form('未召唤', { anchor: 0 }, ['normal.*'], { hideTag: true }),
      form('定锚在场', { anchor: 1 }, ['skill.7', 'skill.8', 'skill.9', 'skill.10'], { hideTag: true }),
      form('后台协同', { anchor: 2, allyHit: 1, backstage: 1 }, ['skill.4']),
      form('御前护卫', { anchor: 1, attendant: 1 }, ['skill.guard']),
      form('清扫者', { anchor: 1, attendant: 2 }, ['skill.sweep']),
      form('辉映', { radiance: 1 }, ['burst.first', 'burst.last'], { hideTag: true }),
    ],
  },
  148: { // 阿罗夏
    hide: ['aim'],
    forms: [
      form('点按', { aim: 0 }, ['skill.1']),
      form('长按', { aim: 1 }, ['skill.2']),
    ],
  },
  149: { // 安娜丝塔夏。普攻不需要加护，圣冕第二击与各段枪击末击可分别转化。
    hide: ['grace', 'radiance', 'release', 'switch', 'cast'],
    defaults: { polarField: 1 },
    forms: [
      form('弓箭', { grace: 0 }, ['normal.*'], { hideTag: true }),
      form('慈爱', { grace: 0, radiance: 0 }, ['skill.1', 'skill.3', 'burst.1'], { hideTag: true }),
      ...stellarPair('苍星圣冕', { grace: 0 }, ['skill.crown']),
      ...stellarPair('致新世界', { grace: 0, domain: 1 }, ['burst.crown']),
      ...stellarPair('凯旋', { grace: 0, release: 1, switch: 1 }, ['burst.triumph', 'burst.c6']),
      form('荣耀', { grace: 1 }, ['skill.2'], { hideTag: true }),
      ...stellarPair('永夜将明', { grace: 1 }, ['burst.night']),
      form('裁灭', { grace: 1, release: 1 }, ['burst.9'], { hideTag: true }),
      ...[1, 2, 3, 4, 5].flatMap(n => [
        form('圣佑之枪', { grace: 1, radiance: 0 }, ['skill.' + (5 + n)],
          { hideTag: true, label: '圣佑之枪 · 第 ' + n + ' 段冰伤' }),
        ...stellarPair('圣佑之枪', { grace: 1 }, ['skill.spear' + n]),
      ]),
      ...stellarPair('裁灭', { grace: 1, release: 1, cast: 1 }, ['burst.sentence1', 'burst.sentence2', 'burst.sentence3', 'burst.c6']),
    ],
  },
  150: { // 奥黛塔
    hide: ['duet', 'assist', 'radiance'],
    defaults: { polarField: 1 },
    forms: [
      form('破晓终奏', { duet: 1 }, ['skill.2']),
      ...stellarPair('共舞结束', { duet: 1 }, ['skill.finale', 'skill.c1']),
      ...stellarPair('破晓终奏', { duet: 1 }, ['skill.feather', 'skill.wing']),
      ...stellarPair('星烁命中', { assist: 1 }, ['skill.c4'], 4),
    ],
  },
}
