import type { Control, Talent } from '../contract.ts'
import type { DamageLine } from '../settle.ts'
import { talentInfo } from '../basic.ts'
import { pilotConfigs } from './pilots/index.ts'

// Numbers refer to archive parameter IDs, strings to generated attack IDs.
// A short name belongs to the visible action.
type Attack = number | string
type Picks = Partial<Record<Talent, (Attack | [Attack, string])[]>>
type Highlights = ReadonlyMap<string, string>

function pick(groups: Picks): Highlights {
  const entries = new Map<string, string>()
  for (const [group, attacks] of Object.entries(groups)) {
    for (const item of attacks) {
      const [id, name] = Array.isArray(item) ? item : [item, '']
      entries.set(group + '.' + id, name)
    }
  }
  return entries
}

// The original eight profiles define their signature hits alongside the formulas.
// Additional selections below point to individual signature attacks.
function pilot(key: string, extra: Picks = {}): Highlights {
  const ids = new Map(pick(extra))
  for (const hit of pilotConfigs[key]!.hits) if (hit.main) ids.set(hit.id, '')
  return ids
}

const travelers = {
  风: pick({
    normal: [[6, '风旋 · 重击'], 'wind', 'wind.pyro', 'wind.hydro', 'wind.electro', 'wind.cryo'],
    skill: [3, 4, 'absorb3', 'absorb4'],
    burst: [1, 'absorb'],
  }),
  岩: pick({ normal: [[6, '岩坠 · 重击'], 'rock'], skill: [1, 'explosion'], burst: [1] }),
  雷: pick({ normal: [[6, '雷岚 · 重击'], 'thunder'], skill: [1], burst: [1, 2, 'strong'] }),
  草: pick({ normal: [[6, '草惠 · 重击'], 'lotus'], skill: [1], burst: [1, 2] }),
  水: pick({ normal: [[6, '水狱 · 重击']], skill: [2, 1, 3], burst: [1] }),
  火: pick({ normal: [[6, '火噬 · 重击']], skill: [1, 2, 3], burst: [1] }),
  冰: pick({
    normal: [[6, '冰凝 · 重击'], 'starSuperconduct6', 'starSuperconduct7', 'starSwirl6', 'starSwirl7'],
    skill: [1, 2],
    burst: [1, 'starSuperconduct', 'starSwirl'],
  }),
}

export const highlightConfigs: Readonly<Record<string, Highlights>> = Object.freeze({
  10000002: pick({ normal: [8], skill: [1], burst: [1, 2, 'stormCut', 'stormBloom'] }), // 神里绫华
  10000003: pick({ skill: [1], burst: [1, 2] }), // 琴
  10000006: pick({ skill: [6, 1, 2, 3, 4], burst: [1] }), // 丽莎
  10000014: pick({ normal: [5], skill: [5] }), // 芭芭拉
  10000015: pick({ skill: [1], burst: [1] }), // 凯亚
  10000016: pilot('10000016'), // 迪卢克
  10000020: pick({ normal: [[4, '普攻 · 第四段'], 'bolt'], skill: [1, 2, 'overflow'], burst: [1, 'wolf4'] }), // 雷泽
  10000021: pick({ normal: [7, 'twinFire'], skill: [2], burst: [1, 4] }), // 安柏
  10000022: pick({ normal: [[6, '飓风箭 · 第六段'], ['hurricane.normal.6', '一命 · 飓风箭分裂箭']], skill: [1, 3], burst: [1, 'absorb'] }), // 温迪
  10000023: pick({ normal: ['implode'], skill: [1], burst: [[1, '旋火轮 · 起手第一段'], [2, '旋火轮 · 起手第二段'], [3, '旋火轮 · 起手第三段'], 4] }), // 香菱
  10000024: pick({ normal: ['revenge'], skill: [[3, '捉浪']], burst: [1, 2] }), // 北斗
  10000025: pick({ skill: [1], burst: [1] }), // 行秋
  10000026: pick({ normal: [12, 13], skill: [1] }), // 魈
  10000027: pick({ normal: [2, 3], skill: [2], burst: [1, 'screen'] }), // 凝光
  10000029: pick({ normal: [4, 'third', 'moreSparks'], skill: [1, 4], burst: [1, 'chain', 'end'] }), // 可莉
  10000030: pick({ skill: [1, 2, 4], burst: [1] }), // 钟离
  10000031: pick({ normal: ['raven', 'sky'], skill: [1, 2, 'oz', 'smite'], burst: [1, 'flash'] }), // 菲谢尔
  10000032: pick({ skill: [1, 2, 4, 6, 'follow'], burst: [1] }), // 班尼特
  10000033: pick({ normal: [8, 9, 'flash'], skill: [[9, '近战重击'], 11, 'slash'], burst: [1, 2, 3] }), // 达达利亚
  10000034: pilot('10000034', { normal: [5], skill: ['break'] }), // 诺艾尔
  10000035: pick({ skill: [8, 5, 9], burst: [3, 'star'] }), // 七七
  10000036: pick({ normal: ['ice'], skill: [1, 'end'], burst: [1] }), // 重云
  10000037: pilot('10000037'), // 甘雨
  10000038: pick({ skill: [1, 2], burst: [1, 2, 'extraFlowers'] }), // 阿贝多
  10000039: pick({ skill: [1, 'extraPaws'], burst: [1, 2] }), // 迪奥娜
  10000041: pick({ normal: [5, ['auto', '二命 · 自动重击']], skill: [1, 2, 'phantom'], burst: [2] }), // 莫娜
  10000042: pick({ normal: [7], skill: [1, 2, 3, 'blink'], burst: [1, 2, 3] }), // 刻晴
  10000043: pick({ skill: [1], burst: [1, 'absorb'] }), // 砂糖
  10000044: pick({ normal: [5], skill: [1, 8], burst: [1, 2] }), // 辛焱
  10000045: pick({ skill: [1], burst: [1, 3] }), // 罗莎莉亚
  10000046: pilot('10000046'), // 胡桃
  10000047: pilot('10000047'), // 枫原万叶
  10000048: pick({ normal: [4, 5, 6, 7, 8, 'eye'], skill: [1], burst: [1] }), // 烟绯
  10000049: pick({ // 宵宫
    normal: [[3, '炽焰箭 · 第三段'], [5, '炽焰箭 · 第五段'], 8, 'extra.normal.5'],
    burst: [1, 2],
  }),
  10000050: pick({ skill: [1], burst: [1, 2] }), // 托马
  10000051: pick({ skill: [1, 2, 3], burst: [1, [2, '光降之剑'], 'partial'] }), // 优菈
  10000052: pilot('10000052', { burst: [5, 11] }), // 雷电将军
  10000053: pick({ skill: [1, 3, 4, 'rollElement', 'kick'], burst: [1, 4] }), // 早柚
  10000054: pick({ normal: [[3, '普攻 · 第三段'], 4], skill: [3], burst: [1, 'fish'] }), // 珊瑚宫心海
  10000055: pick({ skill: [1], burst: [1, 2] }), // 五郎
  10000056: pick({ skill: [1, 'feather'], burst: [1, 2] }), // 九条裟罗
  10000057: pick({ normal: [6, 7], skill: [1] }), // 荒泷一斗
  10000058: pick({ skill: [1, 2, 3, 4, 'bolt', 'starBolt', 'rite'], burst: [1, 2] }), // 八重神子
  10000059: pick({ skill: [1], burst: [1, 'windEye'] }), // 鹿野院平藏
  10000060: pilot('10000060', { burst: [1] }), // 夜兰
  10000061: pick({ skill: [1, 7, 9], burst: [1, 2, 'nutmeg'] }), // 绮良良
  10000062: pick({ skill: [1, 2], burst: [1] }), // 埃洛伊
  10000063: pick({ skill: [1, 2], burst: [1, 3] }), // 申鹤
  10000064: pick({ skill: [3, 4, 5], burst: [1] }), // 云堇
  10000065: pick({ skill: [1, 4, 'mark'], burst: [[1, '御咏鸣神刈山祭 · 单次'], 2, 3] }), // 久岐忍
  10000066: pick({ skill: [1, 2, 3, 6, 'twin'], burst: [1] }), // 神里绫人
  10000067: pick({ skill: [1, 'sprout', 'mini'], burst: [1, 2] }), // 柯莱
  10000068: pick({ skill: [1, 2], burst: [1, 'shot'] }), // 多莉
  10000069: pick({ normal: [7, 8, 'cluster'], skill: [1], burst: [1, 2] }), // 提纳里
  10000070: pick({ skill: [1, 4, 5], burst: [1, 2] }), // 妮露
  10000071: pick({ skill: [1, 2, 'dust', 'jackal', 'stars', 'jackalStar'], burst: [[6, '启途誓使 · 第五段']] }), // 赛诺
  10000072: pick({ skill: [3, 4], burst: [1, 4] }), // 坎蒂丝
  10000073: pilot('10000073', { skill: ['karmic'] }), // 纳西妲
  10000074: pick({ skill: [1, 2], burst: [1] }), // 莱依拉
  10000075: pick({ normal: [[3, '普攻第三段'], 5], skill: [1, 'wind'], burst: [1] }), // 流浪者
  10000076: pick({ normal: [6], skill: [1, 2, 'vortex'], burst: [1] }), // 珐露珊
  10000077: pick({ skill: [1, 'radish'], burst: [4, 1] }), // 瑶瑶
  10000078: pick({ skill: [1, 4, 6, 8], burst: [[1, '殊境·显象缚结 · 单次']] }), // 艾尔海森
  10000079: pick({ skill: [1, 2, 3], burst: [1, 3] }), // 迪希雅
  10000080: pick({ skill: [1, 2, 3] }), // 米卡
  10000081: pick({ skill: [1], burst: [1, 'garden'] }), // 卡维
  10000082: pick({ skill: [1, 'cut'], burst: [7] }), // 白术
  10000083: pick({ skill: [1], burst: [1, 2, 'ribbon'] }), // 琳妮特
  10000084: pick({ normal: [11, 15, 'reprise'], skill: [1], burst: [1, 2] }), // 林尼
  10000085: pick({ skill: [1, 3, 4, 5, 7, 9, 11], burst: [1] }), // 菲米尼
  10000086: pick({
    normal: [
      [6, '普攻 · 第五段'], 7, 'icicle', 'third', 'fifth', 'rebuke', 'fifthIce', 'skyIce',
    ],
    burst: [1],
  }), // 莱欧斯利
  10000087: pick({ normal: [5, 'stream'], skill: [1], burst: [1, 2] }), // 那维莱特
  10000088: pick({ skill: [1, 2, 3, 6], burst: [3, 6, 'follow'] }), // 夏洛蒂
  10000089: pick({ normal: [[4, '万众瞩目 · 普攻第四段'], [5, '万众瞩目 · 重击'], [9, '万众瞩目 · 高空坠地']], skill: [1, 3, 4, 5], burst: [1] }), // 芙宁娜
  10000090: pick({ skill: [1, 2, 3, 'explosion'], burst: [1, 2] }), // 夏沃蕾
  10000091: pick({ skill: [[1, '玫瑰晶弹']], burst: [1, 2, 'support'] }), // 娜维娅
  10000092: pick({ skill: [1], burst: [1] }), // 嘉明
  10000093: pick({ skill: [1, 2, 3, 4], burst: [1, 2] }), // 闲云
  10000094: pick({ normal: [[5, '六命 · 普攻第四段']], skill: [1, 5, 'tapestry', 'silk', 'extra'], burst: [1] }), // 千织
  10000095: pick({ skill: [1, 'big', 'medium'], burst: [1] }), // 希格雯
  10000096: pick({ normal: [[3, '普攻 · 第三段'], [6, '普攻 · 第六段']], skill: [1, 2, 3, 'blood'], burst: [1] }), // 阿蕾奇诺
  10000097: pick({ normal: [[2, '瞑弦矢 · 第二段'], 7], skill: [1] }), // 赛索斯
  10000098: pick({ skill: [1, 2, 4, 5, 7, 'shade', 'shadow'], burst: [1] }), // 克洛琳德
  10000099: pick({ normal: [[4, '香迹留驻 · 普攻第四段'], [5, '香迹留驻 · 重击']], skill: [1, 2, 3, 'fragrance'], burst: [1] }), // 艾梅莉埃
  10000100: pick({ skill: [1, 2, 'shatter'], burst: [1] }), // 卡齐娜
  10000101: pick({ skill: [1, 2, 'bounce'], burst: [1, 2] }), // 基尼奇
  10000102: pick({ skill: [[1, '鲨鲨撕咬']], burst: [1] }), // 玛拉妮
  10000103: pick({ normal: [13], skill: [1], burst: [1, 5] }), // 希诺宁
  10000104: pick({
    skill: [1, 3, 'shot1', 'shot2', 'shot3', 'shot4', 'support', 'c2'],
    burst: [1, 2, 'shell0', 'shell1', 'shell2', 'shell3', 'c4'],
  }), // 恰斯卡
  10000105: pick({ skill: [1, 'sense'], burst: [1, 2, 'sense'] }), // 欧洛伦
  10000106: pick({ skill: [1, 2, 10, 11, 'flare', 'crash'], burst: [1] }), // 玛薇卡
  10000107: pick({ skill: [1, 5, 'star'], burst: [1, 2] }), // 茜特菈莉
  10000108: pick({ skill: [1, 'absorb'], burst: [1] }), // 蓝砚
  10000109: pick({ skill: [4, 1, 'c1', 'moon', 'dream'], burst: [1, 2] }), // 梦见月瑞希
  10000110: pick({ normal: [5], skill: [1], burst: [1] }), // 伊安珊
  10000111: pick({ normal: [7, 8, 15, 16], skill: [1, 2], burst: [1, 2, 5] }), // 瓦雷莎
  10000112: pick({ skill: [1, 2, 'special'], burst: [1] }), // 爱可菲
  10000113: pick({ skill: [1, 'extra'], burst: [1, 'mark'] }), // 伊法
  10000114: pick({
    skill: [[7, '七相一闪 · 普攻第五段'], [8, '七相一闪 · 重击'], 'crystal', 'coop', 'counter'],
    burst: [1, 2, 'coop'],
  }), // 丝柯克
  10000115: pick({ skill: [1], burst: [1] }), // 塔利雅
  10000116: pick({ skill: [1, 4, 'cloud', 'current'], burst: [1, 'edict'] }), // 伊涅芙
  10000119: pick({ normal: [9, 'hymn'], skill: [1, 2, 4, 'forest', 'dew'] }), // 菈乌玛
  10000120: pick({ skill: [7, 'lance'], burst: [1, 'middle', 'last', 'symphony', 'thunder'] }), // 菲林斯
  10000121: pick({ skill: [[1, '妙思捕手 · 第一段'], [2, '妙思捕手 · 第二段']], burst: [1, 'extra'] }), // 爱诺
  10000122: pick({
    skill: [1, 5, 7, 'real2', 'shadow1', 'shadow2', 'shadow3', 'finish'],
    burst: [[1, '真眸幻戏 · 第一段'], [3, '真眸幻戏 · 第二段']],
  }), // 奈芙尔
  10000123: pick({ skill: [[1, '转变·白化之是'], 2], burst: [1, 4, [7, '白焰之龙'], [8, '黑蚀之龙']] }), // 杜林
  10000124: pick({ skill: [1, 2, 3, 'ball'], burst: [1, 2] }), // 雅珂达
  10000125: pick({ normal: ['dew'], skill: [1, 2, 'charge', 'bloom', 'crystal'], burst: [1] }), // 哥伦比娅
  10000126: pick({
    skill: [1, 'stride', 10, 'fourth'],
    burst: [[1, '三垣威仪法 · 第一段'], ['crystal', '三垣威仪法 · 第二段']],
  }), // 兹白
  10000127: pick({ skill: [1, 3], burst: [1, 'adon'] }), // 叶洛亚
  10000128: pick({
    skill: [
      1, ['blade10', '狂飙突进 · 第五段首击'], ['blade11', '狂飙突进 · 第五段次击'], 'blade14', 'blade15',
      'blade16', 'blade17', 'gale',
    ],
    burst: [[1, '我即朔风 · 第一段'], [2, '我即朔风 · 第二段']],
  }), // 法尔伽
  10000129: pick({ skill: [[5, '奇兵诡出 · 第五段'], [7, '奇兵诡出 · 重击'], 17, 'blade'], burst: [1] }), // 洛恩
  10000130: pick({ skill: [1, 'hammer', 'megaton'] }), // 莉奈娅
  10000131: pick({ skill: [1], burst: [1, 'shadow', 'unity'] }), // 尼可
  10000132: pick({
    skill: [1, 'hammer', ['hammer.bounce', '四命 · 战技誓锤弹跳']],
    burst: [1, 2, 'hammer', ['hammer.bounce', '四命 · 爆发誓锤弹跳']],
  }), // 布伦妮
  10000133: pick({ normal: [4, 5, 'beam', 'beamStar', 7], skill: [1, 'prism', 'assist'], burst: [1, 2, 'focus'] }), // 桑多涅
  10000136: pick({ normal: [9, 'detonate'], skill: [1, 2, 3, 'overflow', 'detonate', 'fifth'], burst: [1] }), // 米提亚
  10000137: pick({ normal: ['mortar'], skill: [1], burst: [1, 2] }), // 瓦列里
  10000140: pick({ skill: [1, 4], burst: [1] }), // 沃雅妮莎
  10000143: pick({
    skill: [
      1, 2, 3, 4, 6, 8, 10, ['second', '星扩散 · 二阶灵剑'], ['third', '星扩散 · 三阶灵剑'],
      ['last', '星扩散 · 三阶灵剑终结'], 'shift', ['spirit', '变移 · 灵剑'], ['starShift', '星扩散 · 变移灵剑'],
    ],
    burst: [[1, '元素爆发 · 灵剑'], ['spirit', '星扩散 · 爆发灵剑']],
  }), // 薇斯纳
  10000147: pick({
    skill: [1, 4, [10, '准雷定锚 · 普攻第四段'], 'guard', 'sweep'],
    burst: [
      [1, '净世卫仪 · 第一段'], [3, '净世卫仪 · 第二至四段'], [4, '净世卫仪 · 第五段'], ['first', '净世卫仪 · 首段追加'],
      ['last', '净世卫仪 · 末段追加'],
    ],
  }), // 达妮卡
  10000148: pick({ skill: [1, 2], burst: [1, 2] }), // 阿罗夏
  10000149: pick({ // 安娜丝塔夏
    skill: [1, 2, 3, 'crown', [10, '圣佑之枪 · 第五段冰伤'], 'spear5'],
    burst: [1, 9, 'crown', 'triumph', 'c6', 'night', 'sentence1', 'sentence2', 'sentence3'],
  }),
  10000150: pick({ skill: [1, 2, 5, 8, 'feather', 'wing', 'finale', 'c1', 'c4'], burst: [1, 2] }), // 奥黛塔
  ...Object.fromEntries(Object.entries(travelers).flatMap(([element, hits]) => [
    ['10000005-' + element, hits], ['10000007-' + element, hits],
  ])),
})

// Neither stance has an active skill or burst when turned off at low resource.
// Select its charged attack only when no configured action is available.
export const standbyAttacks: Readonly<Partial<Record<string, string>>> = {
  10000114: 'normal.7', // 丝柯克 · 七相一闪关闭且蛇之狡谋不足
  10000130: 'normal.5', // 莉奈娅 · 露米离场
}

function actionLabel(row: DamageLine, talents: ReturnType<typeof talentInfo>) {
  if (row.group === 'extra') return row.label
  const label = row.label
    .replace(/^技能伤害/, talents[row.group].name)
    .replace(/伤害(?= · 第\d+击$)/, '')
  if (row.group === 'normal') return label.replace(/^([一二三四五六七八九十]段)(?= · 第|伤害$)/, '普攻第$1')
  return label.replace(/^([一二三四五六七八九十]段)(?= · 第)/, talents[row.group].name + ' · 第$1')
}

// Some enhanced attacks reuse the ordinary attack's ID. Check the resolved
// form before displaying its signature name or promoting the underlying hit.
function inCurrentForm(key: string, id: string, controls: readonly Control[], constellation: number) {
  if (key === '10000022' && id === 'normal.6')
    return controls.some(c => c.key === 'actor.hurricane' && c.value > 0)
  if (key === '10000089' && id.startsWith('normal.'))
    return controls.some(c => c.key === 'actor.center' && c.value > 0)
  if (key === '10000094' && id === 'normal.5') return constellation >= 6
  if (key === '10000099' && id.startsWith('normal.'))
    return controls.some(c => c.key === 'actor.trace' && c.value > 0)
  if (key === '10000049' && (id === 'normal.3' || id === 'normal.5'))
    return controls.some(c => c.key === 'actor.fireDance' && c.value > 0)
  if (key === '10000097' && id === 'normal.2')
    return controls.some(c => c.key === 'actor.dusk' && c.value > 0)
  // Other infusions (including C6 Pyro and Cryo's crystal) can also change
  // a traveler's charged element. Only an active blade unlocks its special hit.
  if (key.includes('-') && id === 'normal.6')
    return controls.some(c => (c.key === 'actor.blade' || c.key === 'actor.windBlades') && c.value > 0)
  return true
}

export function applyHighlights(key: string, rows: DamageLine[], controls: readonly Control[], constellation = 0) {
  const selected = highlightConfigs[key]
  if (!selected) throw new RangeError('未配置主要攻击：' + key)
  const talents = talentInfo(key)
  const matches = (id: string) => selected.has(id) && inCurrentForm(key, id, controls, constellation)
  let available = false
  for (const row of rows) {
    if (row.group === 'extra') continue
    const anchor = row.sequence && matches(row.sequence) ? row.sequence : row.id
    row.main = matches(anchor)
    available ||= row.main
    const title = row.main && selected.get(anchor)
    const suffix = row.sequence && row.label.match(/ · (?:第\d+击|冰|物理)$/)?.[0]
    row.label = title ? title + (suffix || '') : actionLabel(row, talents)
  }
  if (!available && standbyAttacks[key]) {
    const alternative = rows.find(row => row.id === standbyAttacks[key])
    if (alternative) alternative.main = true
  }
}

// Take the union across the trial, reference and compared builds, including
// constellation-only attacks. Missed hits stay inspectable in their talent tab.
export function highlightIds(reports: readonly { rows: readonly DamageLine[] }[]): Set<string> {
  const active = new Set<string>()
  const missed = new Set<string>()
  for (const report of reports) for (const row of report.rows) {
    if (row.split || !row.main && row.group !== 'extra') continue
    if (row.count > 0) active.add(row.id)
    else missed.add(row.id)
  }
  // When every selected attack missed, keep its details reachable. Never
  // substitute unrelated attacks just because they happened to land.
  return active.size ? active : missed
}

// Keep explicit ×N on the attack label, including when a reaction is shown.
export function hitCountSuffix(row: DamageLine) {
  return !row.split && row.talentRepeat ? ' × ' + row.talentRepeat : ''
}
