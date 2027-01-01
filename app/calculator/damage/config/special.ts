import type { Build, Stat } from '../../engine.ts'
import type { PartyInput, equipmentParty } from '../../equipment-party.ts'

// The loadout's special-bonus list is a projection of the finished sheet.
// It reports percentages in points, and never adds a second damage modifier.
type State = {
  panel: Record<Stat, number>
  build: Build
  party: ReturnType<typeof equipmentParty>
  input: PartyInput
  fullMoon: boolean
  element: string
  count: (element: string) => number
}
type Amount = number | ((state: State) => number)
type Labels = string | string[]
type Unit = '%' | '点'
type Row = {
  name?: string
  ascension?: number
  constellation?: number
  labels: Labels
  amount: Amount
  unit: Unit
}
type Profile = {
  rows: Row[]
  moon?: (b: Build) => boolean
  witch?: 'self' | 'ally'
}

const a1 = (name: string, labels: Labels, amount: Amount): Row =>
  ({ name, labels, amount, unit: '%', ascension: 1 })
const a4 = (name: string, labels: Labels, amount: Amount, unit: Unit = '%'): Row =>
  ({ name, labels, amount, unit, ascension: 4 })
const passive = (name: string, labels: Labels, amount: Amount, unit: Unit = '%'): Row =>
  ({ name, labels, amount, unit })
const rank = (constellation: number, labels: Labels, amount: Amount, unit: Unit = '%'): Row =>
  ({ constellation, labels, amount, unit })
const scale = (stat: Stat, ratio: number, max = Infinity) => (s: State) => Math.min(max, s.panel[stat] * ratio)
const skill = '元素战技伤害', burst = '元素爆发伤害', charged = '重击伤害'
const moonCharged = passive('月兆祝赐', '月感电基础伤害', scale('atk', .007, 14))
const moonBloom = passive('月兆祝赐', '月绽放基础伤害', scale('em', .0175, 14))
const moonCrystal = passive('月兆祝赐', '月结晶基础伤害', scale('def', .007, 14))
const starLabels = ['星超导基础伤害', '星扩散基础伤害']
const star = passive('星耀祝礼', starLabels, scale('atk', .007, 14))
const traveler: Profile = { rows: [
  a4('繁庑的丛草', skill, s => s.element === '草' ? s.panel.em * .15 : 0),
  a4('繁庑的丛草', burst, s => s.element === '草' ? s.panel.em * .1 : 0),
  passive('星耀祝礼·幻变冰镜', starLabels, s => s.element === '冰' ? Math.min(7, s.panel.atk * .0035) : 0),
] }
function insight(s: State) {
  return Math.min(800, Math.max(0, s.panel.em - 200))
}
function nightingale(s: State, ratios: number[]) {
  const n = Math.min(3, 1 + s.count('水') + s.count('岩'))
  return s.input.teamEnabled === false ? 0 : s.panel.em * ratios[n]!
}
export const specialConfigs: Record<string, Profile> = {
  10000005: traveler,
  10000007: traveler,
  10000020: { witch: 'self', rows: [
    passive('苍雷奔涌', '雷狼伤害值', s => s.input.partyTraits?.witch === 1 ? s.panel.atk * .7 : 0, '点'),
  ] },
  10000021: { rows: [a1('百发百中！', '元素爆发暴击率', 10)] },
  10000030: { rows: [
    a4('炊金馔玉', ['普通攻击伤害值', '重击伤害值', '下落攻击伤害值'], scale('hp', .0139), '点'),
    a4('炊金馔玉', '岩脊、共鸣与长按伤害值', scale('hp', .019), '点'),
    a4('炊金馔玉', '元素爆发伤害值', scale('hp', .33), '点'),
  ] },
  10000034: { rows: [rank(2, charged, 15)] },
  10000039: { rows: [rank(2, skill, 15)] },
  10000044: { rows: [rank(2, '元素爆发物理伤害暴击率', 100)] },
  10000046: { rows: [rank(2, '血梅香伤害值', scale('hp', .1), '点')] },
  10000050: { rows: [a4('烈火攻燔', '炽火崩破伤害值', scale('hp', .022), '点')] },
  10000052: { rows: [rank(2, '梦想一刀与梦想一心无视防御', 60)] },
  10000053: { rows: [rank(2, '点按风风轮舞踢伤害', 3.3)] },
  10000055: { rows: [
    a4('报恩之守', '元素战技伤害值', scale('def', 1.56), '点'),
    a4('报恩之守', '元素爆发与岩晶崩破伤害值', scale('def', .156), '点'),
  ] },
  10000057: { rows: [
    a4('赤鬼之血', '荒泷逆袈裟伤害值', scale('def', .35), '点'), rank(6, '重击暴击伤害', 70),
  ] },
  10000058: { rows: [
    a4('启蜇之祝词', '杀生樱伤害', scale('em', .15)),
    rank(4, burst, 100), rank(6, '杀生樱无视防御', 60), rank(6, '星超导暴击伤害', 200),
  ] },
  10000061: { rows: [
    a4('应时惑目之灵', skill, scale('hp', .0004)), a4('应时惑目之灵', burst, scale('hp', .0003)),
  ] },
  10000064: { rows: [
    a4('莫从恒蹊', '飞云旗阵额外伤害值', s => s.input.teamEnabled === false ? 0
      : s.panel.def * [0, .025, .05, .075, .115][s.party.elements.length]!, '点'),
  ] },
  10000065: { rows: [a4('安心之所', '元素战技伤害值', scale('em', .25), '点')] },
  10000069: { rows: [
    a4('诸叶辨通', [charged, burst], scale('em', .06, 60)), rank(1, '重击暴击率', 15),
  ] },
  10000070: { rows: [
    a4('翩舞永世之梦', '丰穰之核伤害', s => s.count('草') && s.party.elements.length === 2
      ? Math.min(400, Math.max(0, s.panel.hp - 30000) * .009) : 0),
    rank(1, '水月伤害', 65),
  ] },
  10000071: { rows: [
    a4('九弓的执命', '启途誓使普通攻击伤害值', scale('em', 1.5), '点'),
    a4('九弓的执命', '渡荒之雷伤害值', scale('em', 2.5), '点'),
    a4('九弓的执命', '渡荒之雷·星偕伤害值', scale('em', 6), '点'),
  ] },
  10000073: { rows: [
    a4('慧明缘觉智论', '灭净三业伤害', s => insight(s) * .1),
    a4('慧明缘觉智论', '灭净三业暴击率', s => insight(s) * .03),
  ] },
  10000074: { rows: [
    a4('勿扰沉眠', '飞星伤害值', scale('hp', .015), '点'), rank(6, ['飞星伤害', '星光弹伤害'], 40),
  ] },
  10000075: { rows: [rank(1, '风矢额外伤害值', s => s.build.ascension >= 4 ? s.panel.atk * .25 : 0, '点')] },
  10000078: { rows: [a4('谜林道破', ['光幕伤害', burst], scale('em', .1, 100))] },
  10000079: { rows: [
    rank(1, '元素战技伤害值', scale('hp', .036), '点'), rank(1, '元素爆发伤害值', scale('hp', .06), '点'),
    rank(6, '元素爆发暴击率', 10),
  ] },
  10000081: { rows: [rank(4, '自身生成的草原核迸发伤害', 60)] },
  10000085: { rows: [rank(1, '高压粉碎暴击率', 15)] },
  10000086: { rows: [rank(6, '惩戒·凌跃拳暴击率', 10), rank(6, '惩戒·凌跃拳暴击伤害', 80)] },
  10000089: { rows: [a4('无人听的自白', '沙龙成员伤害', scale('hp', .0007, 28))] },
  10000092: { rows: [rank(6, '踏云献瑞暴击率', 20), rank(6, '踏云献瑞暴击伤害', 40)] },
  10000094: { rows: [rank(6, '普通攻击伤害值', scale('def', 2.35), '点')] },
  10000097: { rows: [rank(1, '贯影箭暴击率', 15)] },
  10000099: { rows: [rank(1, skill, 20), rank(1, '清露香氛伤害', s => s.build.ascension >= 1 ? 20 : 0)] },
  10000100: { rows: [a4('坚岩之重', '冲天转转伤害值', scale('def', .20), '点')] },
  10000101: { rows: [rank(1, '迴猎贯鳞炮暴击伤害', 100), rank(4, burst, 70)] },
  10000102: { rows: [rank(4, burst, 75)] },
  10000103: { rows: [rank(2, '所有伤害', 50)] },
  10000107: { rows: [
    a4('白燧蝶的星衣', '霜陨风暴伤害值', scale('em', .9), '点'),
    a4('白燧蝶的星衣', '冰风暴伤害值', scale('em', 12), '点'),
  ] },
  10000108: { rows: [
    a4('苍翎镇邪敕符', '元素战技伤害值', scale('em', 3.09), '点'),
    a4('苍翎镇邪敕符', '元素爆发伤害值', scale('em', 7.74), '点'),
  ] },
  10000111: { rows: [
    rank(6, ['下落攻击暴击率', '元素爆发暴击率'], 10),
    rank(6, ['下落攻击暴击伤害', '元素爆发暴击伤害'], 100),
  ] },
  10000116: { rows: [moonCharged] },
  10000119: { moon: b => b.constellation >= 2, rows: [
    a4('奉向甘泉的沐濯', skill, scale('em', .04, 32)), moonBloom,
    rank(2, '月绽放伤害', s => s.fullMoon ? 40 : 0), rank(6, '月绽放伤害擢升', s => s.fullMoon ? 25 : 0),
  ] },
  10000120: { moon: b => b.ascension >= 1 || b.constellation >= 6, rows: [
    a1('寒冬的交响', '月感电伤害', s => s.fullMoon ? 20 : 0), moonCharged,
    rank(6, '月感电伤害擢升', s => s.fullMoon ? 45 : 35),
  ] },
  10000121: { rows: [a4('结构化功率提升', '元素爆发伤害值', scale('em', .5), '点')] },
  10000122: { moon: b => b.constellation >= 6, rows: [
    moonBloom, rank(1, '幻戏月绽放基础伤害值', scale('em', .6), '点'),
    rank(6, '月绽放伤害擢升', s => s.fullMoon ? 15 : 0),
  ] },
  10000123: { rows: [rank(4, burst, 40), rank(6, '元素爆发无视防御', 30)] },
  10000124: { moon: b => b.ascension >= 1 && b.constellation >= 2, rows: [
    a1('索酬的巧计', '猫型家用互助协调器伤害倍率提升', ({ count, fullMoon, build }) => {
      const higher = ['水', '雷', '冰'].filter(el => count(el) > count('火')).length
      return count('火') && (higher === 0 || (higher === 1 && fullMoon && build.constellation >= 2)) ? 30 : 0
    }),
  ] },
  10000125: { rows: [
    passive('月兆祝赐', '月曜反应基础伤害', scale('hp', .0002, 7)),
    ...[1.5, 7, 1.5, 1.5, 1.5, 7].map((amount, i) => rank(i + 1, '月曜反应伤害擢升', amount)),
  ] },
  10000126: { rows: [moonCrystal] },
  10000127: { rows: [
    a4('狩魔者的黄昏', '夜莺之歌额外伤害值', s => nightingale(s, [0, .07, .14, .24]), '点'),
    a4('狩魔者的黄昏', '夜莺之歌月结晶额外伤害值', s => nightingale(s, [0, .48, .96, 1.6]), '点'),
  ] },
  10000128: { rows: [
    a1('晓风的行军', '狂飙突进指定攻击倍率提升', ({ count }) => {
      const pairs = Number(count('风') > 0) + Number(['火', '水', '雷', '冰'].some(el => count(el) >= 2))
      return [0, 40, 120][pairs]!
    }),
  ] },
  10000130: { moon: b => b.constellation >= 6, rows: [
    moonCrystal, rank(6, '月结晶伤害擢升', s => s.fullMoon ? 25 : 0),
  ] },
  10000131: { witch: 'ally', rows: [
    passive('光自暗来', '奥迹造影伤害值', s => s.input.partyTraits?.witch === 1
      && s.party.count && s.input.partyTraits?.witchAlly === 1 ? s.panel.atk * 3 : 0, '点'),
  ] },
  10000133: { rows: [star, rank(6, '星烁伤害擢升', 20)] },
  10000136: { rows: [
    passive('星耀祝礼', '星超导基础伤害', scale('em', .028, 14)), rank(6, '星超导伤害擢升', 20),
  ] },
  10000137: { rows: [rank(6, ['抵近轰击伤害', '雷霰重弹伤害'], 100)] },
  10000143: { rows: [
    passive('星耀祝礼', '星扩散基础伤害', scale('atk', .007, 14)), rank(6, '星扩散伤害擢升', 20),
  ] },
  10000147: { rows: [passive('星耀祝礼', '星超导基础伤害', scale('atk', .007, 14))] },
  10000148: { rows: [a4('告别冬麦与残叶', [skill, burst], scale('er', 35, 70))] },
  10000149: { rows: [star, rank(2, '星烁伤害擢升', 5)] },
  10000150: { rows: [
    a4('赤忱者的悲歌', '星烁额外伤害比例', s => Math.min(30, Math.max(0, s.panel.atk - 1000) * .015)), star,
  ] },
}
