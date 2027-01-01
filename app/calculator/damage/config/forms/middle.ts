import { form, type FormTable } from './types.ts'
import { colors } from '../characters/modern-common.ts'

const normal = (...parts: number[]) => parts.map(n => 'normal.' + n)
const skill = (...parts: number[]) => parts.map(n => 'skill.' + n)
const wanderer = normal(1, 2, 3, 4, 5)
const sethos = normal(1, 2, 3, 4)
const furina = normal(1, 2, 3, 4, 5, 7, 8, 9)

// Only the attacks listed below are evaluated against the required state.
// Other hits still use the player's build, stack counts and timed buffs.
export const middleForms: FormTable = {
  67: { // 柯莱 · 二命后飞叶轮返回即触发新叶
    hide: ['sprout'],
    forms: [
      form('触发草反应', { sprout: 1 }, ['skill.sprout'], { minA: 1, maxC: 1 }),
      form('飞叶轮返回', {}, ['skill.sprout'], { minA: 1, minC: 2 }),
    ],
  },
  68: { hide: ['heal'], forms: [form('治疗后', { heal: 1 }, ['burst.shot'], { minC: 2 })] },
  70: { // 妮露
    hide: ['dance'],
    forms: [
      form('剑舞步', { dance: 0 }, skill(6, 7, 4)),
      form('旋舞步', { dance: 1 }, skill(2, 3, 5)),
    ],
  },
  71: { // 一命后辉映还会提高启途誓使的精通，极星辉域单独结算
    hide: ['jackal'],
    hideBelow: { radiance: 1 },
    defaults: { polarField: 1 },
    forms: [
      form('常态', { pact: 0 }, ['normal.*', 'skill.1'], { hideTag: true }),
      form('启途誓使', { pact: 2 }, ['skill.2', 'burst.*'], { hideTag: true }),
      form('末途真眼', { pact: 2, judgment: 1, radiance: 0 }, ['skill.dust'], { minA: 1, hideTag: true }),
      form('辉映', { pact: 2, judgment: 1, radiance: 1 }, ['skill.stars'], { minA: 1, hideTag: true }),
      form('豺祭', { pact: 2, jackal: 1, radiance: 0 }, ['skill.jackal'], { minA: 1, minC: 6 }),
      form('辉映', { pact: 2, jackal: 1, radiance: 1 }, ['skill.jackalStar'], { minA: 1, minC: 6, hideTag: true }),
    ],
  },
  72: {
    hide: ['guard'],
    forms: [
      form('点按', { guard: 0 }, ['skill.3']),
      form('长按', { guard: 1 }, ['skill.4']),
    ],
  },
  73: { // 纳西妲 · 四命起按实际标记目标数换算精通
    hide: ['karmic'],
    hideBelow: { marked: 2 },
    forms: [
      form('蕴种印', { marked: 1 }, ['skill.3'], { maxC: 3 }),
      form('蕴种印', {}, ['skill.3'], { minC: 4, minimum: { marks: 1 }, quantityUnit: '名' }),
      form('标记目标', { karmic: 1, backstage: 0, palace: 1 }, ['skill.karmic'], { minC: 6, minimum: { marks: 1 }, quantityUnit: '名' }),
    ],
  },
  74: { hide: ['stars'], forms: [form('晚星满额', { stars: 4 }, ['skill.2'])] },
  75: { // 流浪者 · 常态与空居共享普攻倍率，但只有空居应用战技系数
    hide: ['wind'],
    forms: [
      form('常态', { fly: 0 }, wanderer, { main: false }),
      form('优风倾姿', { fly: 1 }, wanderer),
      form('空中冲刺', { fly: 1, wind: 1 }, ['skill.wind'], { minA: 4 }),
      form('优风倾姿', { fly: 1 }, ['normal.echo.*'], { minC: 6, hideTag: true }),
    ],
  },
  76: { // 珐露珊
    hide: ['manifest', 'collapse'],
    forms: [
      form('疾风示现', { manifest: 1 }, ['normal.6', 'skill.2']),
      form('祈风之赐', { manifest: 1, prayer: 1, collapse: 1 }, ['skill.vortex'], { minC: 6, panelOnly: ['wisdom'] }),
    ],
  },
  77: {
    hide: ['adept', 'radish'],
    forms: [
      form('月桂抛掷', { adept: 0 }, ['skill.1']),
      form('第三次抛掷', { adept: 0, radish: 1 }, ['skill.radish'], { minC: 6 }),
      form('桂子仙机', { adept: 1 }, ['burst.1']),
    ],
  },
  78: { // 琢光镜数量控制普攻附魔，四命消耗量影响增益
    forms: [1, 2, 3].map(mirrors => form(mirrors + '枚', { mirrors }, skill(2 + mirrors * 2))),
  },
  80: {
    hide: ['aim'],
    forms: [
      form('点按', { aim: 0 }, ['skill.1']),
      form('长按主目标', { aim: 1 }, ['skill.2']),
      form('长按次目标', { aim: 2 }, ['skill.3']),
    ],
  },
  81: { hide: ['light'], forms: [form('繁绘隅穹', { dome: 1, light: 1 }, ['burst.garden'], { minC: 6, panelOnly: ['craft'] })] },
  82: { hide: ['cut'], forms: [form('攻击命中', { cut: 1 }, ['skill.cut'], { minC: 2 })] },
  83: { // 琳妮特的接触元素还影响自身风伤加成，保留该项
    forms: colors.map((el, i) => form('接触' + el, { absorb: i + 1 }, ['burst.ribbon'])),
  },
  85: { // 菲米尼 · 同一阶的冰伤和物伤分别展示
    hide: ['pressure'],
    forms: [[4], [5, 6], [7, 8], [9, 10], [11]].map((ids, pressure) =>
      form('零一二三四'[pressure]! + '阶', { pressure }, skill(...ids))),
  },
  86: { // 莱欧斯利 · 凌跃拳的普通、惩戒与天辉版本互斥
    hide: ['rebuke'],
    hideBelow: { radiance: 2 },
    defaults: { polarField: 1 },
    forms: [
      form('常态', { radiance: 0 }, normal(3, 6), { hideTag: true }),
      form('辉映', { radiance: 1, sentence: 1, healthy: 1 }, ['normal.third', 'normal.fifth', 'normal.fifthIce'], { hideTag: true }),
      // 未获得恩典之诫时仍可施放普通重击，沿用当前辉映的二命增益条件。
      form('常态', { rebuke: 0 }, ['normal.7']),
      form('恩典之诫', { radiance: 0, rebuke: 1 }, ['normal.7'], { minA: 1 }),
      form('恩典之诫', { radiance: 0, rebuke: 1 }, ['normal.icicle'], { minA: 1, minC: 6, hideTag: true }),
      form('辉映', { radiance: 1, rebuke: 1 }, ['normal.rebuke', 'normal.skyIce'], { minA: 1, hideTag: true }),
    ],
  },
  87: { hide: ['stream'], forms: [form('持续命中', { stream: 1 }, ['normal.stream'], { minC: 6 })] },
  88: {
    hide: ['frame', 'follow'],
    forms: [
      form('点按', { frame: 0 }, skill(1, 3)),
      form('长按', { frame: 1 }, skill(2, 6)),
      form('聚焦印象', { frame: 1, follow: 1 }, ['burst.follow'], { minC: 6 }),
    ],
  },
  89: { // 芙宁娜 · 芒性歌者没有独立伤害。六命荒芒强化不作用于始基力附伤
    hide: ['center'],
    forms: [
      form('荒性', { arkhe: 0 }, skill(1, 3, 4, 5)),
      form('常态', { center: 0 }, furina, { minC: 6 }),
      // 芒性额外提高坠地冲击伤害，下坠期间两种始基力只共用基础强化。
      form('万众瞩目', { center: 1 }, ['normal.7'], { minC: 6 }),
      form('荒性', { center: 1, arkhe: 0 }, furina.filter(id=>id!=='normal.7'), { minC: 6 }),
      form('芒性', { center: 1, arkhe: 1 }, furina.filter(id=>id!=='normal.7'), { minC: 6 }),
    ],
  },
  90: {
    hide: ['shot'],
    forms: [
      form('点按', { shot: 0 }, ['skill.1']),
      form('长按', { shot: 1 }, ['skill.2', 'skill.explosion']),
      form('超量装药', { shot: 2 }, ['skill.3']),
    ],
  },
  91: { hide: ['support'], forms: [form('晶弹命中', { support: 1 }, ['burst.support'], { minC: 2 })] },
  93: {
    hide: ['ladder'],
    forms: [1, 2, 3].map(ladder => form('步天梯 ' + ladder + ' 次', { ladder }, skill(ladder + 1))),
  },
  94: { // 千织 · 量体裁衣保留对岩附魔和武器被动的影响
    hide: ['silk', 'extra'],
    forms: [
      form('当意即妙', { tailor: 2 }, ['skill.tapestry'], { minA: 1 }),
      form('爆发后', { silk: 1 }, ['skill.silk'], { minC: 2 }),
      form('量体裁衣', { extra: 1 }, ['skill.extra'], { minA: 1, minC: 4, minimum: { tailor: 1 } }),
    ],
  },
  95: { // 每种实际命中尺寸只列一次。
    hide: ['charge'],
    forms: [
      form('常规尺寸', { charge: 0 }, ['skill.1']),
      form('增大一级', { charge: 1 }, ['skill.medium']),
      form('增大两级', { charge: 2 }, ['skill.big']),
    ],
  },
  96: { hide: ['debt'], forms: [form('回收血偿勒令', { debt: 1 }, ['skill.blood'], { minA: 1, minC: 2 })] },
  97: { // 赛索斯 · 瞑弦矢使用相同的普攻动作，按重击结算
    hide: ['dusk'],
    forms: [
      form('常态', { dusk: 0 }, sethos),
      form('瞑弦矢', { dusk: 1 }, sethos),
    ],
  },
  98: { // 克洛琳德 · 生命之契原值保留给四命爆发增伤
    hide: ['shade'],
    forms: [
      form('无契', { bond: 0 }, ['skill.4'], { hideTag: true }),
      form('低于 100%', { bond: 50 }, skill(2, 5), { hideTag: true }),
      form('至少 100%', { bond: 100 }, ['skill.1'], { hideTag: true }),
      form('至少 100%', { bond: 100 }, ['skill.7']),
      form('夜巡', { shade: 1 }, ['skill.shade'], { minC: 1 }),
      form('夜巡', { candle: 1 }, ['skill.shadow'], { minC: 6, hideTag: true }),
    ],
  },
  99: {
    hide: ['case', 'fragrance'],
    forms: [
      form('一阶', { case: 0 }, ['skill.2']),
      form('二阶', { case: 1 }, ['skill.3']),
      form('萃集香韵', { case: 1, fragrance: 1 }, ['skill.fragrance'], { minA: 1 }),
      form('三阶', { case: 2 }, ['burst.1']),
    ],
  },
  100: {
    hide: ['turbo', 'replaceShield'],
    forms: [
      form('独立', { turbo: 0 }, ['skill.2']),
      form('搭乘', { turbo: 1 }, ['skill.1']),
      form('护盾破裂', { replaceShield: 1 }, ['skill.shatter'], { minC: 6 }),
    ],
  },
  101: { hide: ['prey'], forms: [form('多目标', { prey: 2 }, ['skill.bounce'], { minC: 6, hideTag: true })] },
  103: { // 希诺宁 · 下落攻击、减抗与夜魂装备仍受刃轮巡猎影响
    forms: [
      form('剑击', { skates: 0 }, normal(1, 2, 3, 4, 5), { hideTag: true }),
      form('刃轮巡猎', { skates: 1 }, normal(10, 11, 12, 13)),
    ],
  },
  104: { // 同元素弹丸只列单发，转化来源取队伍中不同的火水雷冰元素
    hide: ['support'],
    forms: [
      form('点按', {}, ['skill.2'], { main: true }),
      form('长按', {}, ['skill.3', 'skill.shot*', 'skill.c2'], { hideTag: true }),
      form('夜魂迸发', { support: 1 }, ['skill.support'], { minA: 4 }),
    ],
  },
  105: {
    forms: [form('夜魂 ≥10', {}, ['skill.sense'], { minA: 1, minimum: { soul: 10 } })],
  },
  106: { // 玛薇卡 · 通用伤害沿用原武装状态，各武装专属攻击读取各自增益
    forms: [
      form('焚曜之环', { armament: 1 }, ['skill.2', 'skill.crash'], { hideTag: true }),
      form('驰轮车', { armament: 2 }, [...skill(4, 5, 6, 7, 8, 9, 10, 11, 12), 'skill.flare'], { hideTag: true }),
    ],
  },
  107: {
    hide: ['star'],
    // Use the entry threshold for these hits. Setting soul to 1 would
    // introduce a "previously reached 50" toggle even at zero Nightsoul.
    forms: [form('白燧', { soul: 50, star: 1 }, ['skill.5', 'skill.star'])],
  },
  108: { // 翦月环本体倍率相同，转化元素另列。
    hide: ['shieldElement'],
    forms: [
      ...colors.map((el, i) => form('转化' + el, { shieldElement: i + 1 }, ['skill.absorb'], { minA: 1 })),
    ],
  },
  109: { // 梦见月瑞希 · 保留梦浮对面板精通、扩散和抗性的影响
    hide: ['heal', 'radiance'],
    forms: [
      form('梦浮', { dream: 1 }, ['skill.1']),
      form('拾取点心', { heal: 0 }, ['burst.2']),
      form('梦浮', { dream: 1, radiance: 0, mark: 1 }, ['skill.c1'], { minC: 1, hideTag: true }),
      form('辉映', { dream: 1, next: 1, radiance: 1, mark: 1 }, ['skill.dream', 'skill.moon'], { hideTag: true }),
    ],
  },
  110: { hide: ['dash'], forms: [form('突进后', { dash: 1 }, ['normal.5'])] },
  111: { // 不能让极限驱动遮掉普通飞踢和炽热激情飞踢
    hide: ['drive', 'passion'],
    forms: [
      form('常态', { passion: 0, drive: 0 }, [...normal(1, 2, 3, 4, 6, 7, 8), 'skill.1', 'burst.1'], { hideTag: true }),
      form('炽热激情', { passion: 1, drive: 0 }, [...normal(9, 10, 11, 12, 14, 15, 16), 'skill.2', 'burst.2']),
      form('极限驱动', { passion: 1, drive: 1 }, ['burst.5']),
    ],
  },
  112: {
    hide: ['refrigerate'],
    forms: [form('低温冷藏', { refrigerate: 1 }, ['skill.2', 'skill.special'], { hideTag: true })],
  },
  113: {
    hide: ['sedative', 'sustain'],
    forms: [
      form('长按追击', { sustain: 1 }, ['skill.extra'], { minC: 6 }),
      ...colors.map((el, i) => form(el + '附着', { sedative: i + 1 }, ['burst.mark'])),
    ],
  },
  114: { // 丝柯克 · 极恶技·灭与七相一闪分别按自身的剑技和爆发配置结算
    hide: ['bladeTrigger'],
    minimum: { cunning: 50 },
    forms: [
      form('常态', { seven: 0 }, ['normal.*'], { main: false, hideTag: true }),
      form('七相一闪', { seven: 1 }, skill(1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12), { hideTag: true }),
      form('汲取裂隙', {}, ['skill.crystal'], { minC: 1, minA: 1, minimum: { rifts: 1 }, quantityUnit: '枚' }),
      form('极恶技·灭', { seven: 0 }, ['burst.*'], { hideTag: true }),
      form('普攻命中', { seven: 1, bladeTrigger: 0 }, ['skill.coop'], { minC: 6, hideTag: true }),
      form('受击反击', { seven: 1, bladeTrigger: 1 }, ['skill.counter'], { minC: 6 }),
    ],
  },
  115: { hide: ['contact'], forms: [form('敌人接触', { contact: 1 }, ['skill.1'])] },
}
