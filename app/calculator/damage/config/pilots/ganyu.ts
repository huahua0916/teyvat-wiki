import { boostLevels, identity, numerals, term, unlocked } from './shared.ts'
import type { Build } from '../../../engine.ts'
import type { Talent } from '../../contract.ts'
import type { ControlSpec, HitSpec, PilotConfig } from './types.ts'

type BowKind = 'normal' | 'charged' | 'plunge' | 'skill' | 'burst'
type View = BowKind | 'aimed'
type BowHit = HitSpec & {
  kind: BowKind
  element: 'cryo' | 'physical'
  view: View
  short: string
  archiveLabel: string
}

export const bowKind = {
  normal: '普通攻击', charged: '重击', plunge: '下落攻击', skill: '元素战技', burst: '元素爆发',
} as const
export const bowViews = {
  charged: '二段蓄力', skill: '元素战技', burst: '元素爆发', normal: '普通攻击', aimed: '瞄准射击', plunge: '下落攻击',
} as const
export const ganyuTalents: Record<Talent, string> = { normal: '流天射术', skill: '山泽麟迹', burst: '降众天华' }

function shot(id: string, view: View, param: number, label: string, short: string, archiveLabel: string,
  note?: string): BowHit {
  const kind = view === 'aimed' ? 'charged' : view
  const group = kind === 'skill' || kind === 'burst' ? kind : 'normal'
  const element = kind === 'normal' || kind === 'plunge' || id === 'aimed' ? 'physical' : 'cryo'
  return {
    id, label, view, group, kind, element, short, archiveLabel, terms: [term(group, param)],
    main: view === 'charged' || view === 'skill' || view === 'burst',
    note: kind === 'plunge' ? '各类伤害独立展示，不默认叠加' : note,
  }
}

const hits = [
  ...numerals.map((n, index) => {
    const label = '第 ' + (index + 1) + ' 段'
    return shot('normal' + (index + 1), 'normal', index + 1, label, label, n + '段伤害')
  }),
  shot('aimed', 'aimed', 7, '瞄准射击 · 未蓄力', '未蓄力', '瞄准射击'),
  shot('charge1', 'aimed', 8, '一段蓄力', '一段蓄力', '一段蓄力瞄准射击'),
  shot('arrow', 'charged', 9, '霜华矢 · 箭矢', '霜华矢命中', '霜华矢命中伤害'),
  shot('bloom', 'charged', 10, '霜华绽发', '霜华绽发', '霜华矢·霜华绽发伤害'),
  shot('plunge', 'plunge', 11, '下落期间', '下落期间', '下坠期间伤害'),
  shot('lowPlunge', 'plunge', 12, '低空坠地', '低空坠地', '低空坠地冲击伤害'),
  shot('highPlunge', 'plunge', 13, '高空坠地', '高空坠地', '高空坠地冲击伤害'),
  shot('skillCast', 'skill', 2, '山泽麟迹 · 施放', '战技施放', '技能伤害 · 施放', '使用战技施放时的自身属性'),
  shot('skillBloom', 'skill', 2, '冰莲 · 绽放', '冰莲绽放', '技能伤害 · 冰莲绽放', '记录施放时属性；敌人条件按当前选项'),
  shot('burst', 'burst', 1, '降众天华 · 单枚冰棱', '单枚冰棱', '冰棱伤害', '记录爆发施放时属性，敌人条件按当前选项'),
]

// Keys are part of existing Ganyu loadouts and remain unprefixed.
function control(key: string, label: string, hint: string, options: Partial<ControlSpec> = {}): ControlSpec {
  return { key, label, hint, value: 1, max: 1, ...options }
}
const controls = [
  control('a1', '唯此一心', '5 秒内再次发射霜华矢，提高箭矢和绽发的暴击率', { group: 'actor', ascension: 1 }),
  control('a4', '天地交泰', '甘雨处于降众天华领域内时提高冰元素伤害', { group: 'actor', ascension: 4 }),
  control('c1', '饮露 · 一命', '目标已被减冰抗。关闭后，霜华矢直接命中仍能为本次绽发减抗', { group: 'actor', constellation: 1 }),
  control('c4', '西狩 · 四命', '敌人进入爆发领域时获得首层，每 3 秒再叠一层，每层使其受到的伤害提高 5%', { group: 'actor', constellation: 4, max: 5, value: 5 }),
  control('superconduct', '超导减物抗', '此前已触发超导，敌人物理抗性降低 40%', { group: 'reaction', value: 0 }),
  control('weakspot', '瞄准箭命中要害', '瞄准射击和蓄力箭必定暴击，绽发单独判定', { value: 0 }),
  control('bloomWeakspot', '霜华绽发命中要害', '绽发必定暴击，不影响箭矢', { value: 0 }),
  control('arrowHits', '霜华矢直接命中', '关闭后，二段蓄力只计算绽发'),
  control('bloomElectro', '绽发前仍有雷附着', '箭矢超导后，绽发也能触发超导', { group: 'reaction', value: 0, when: 'electro' }),
  control('bloomPyro', '绽发前仍有火附着', '箭矢融化后，绽发也能触发融化', { group: 'reaction', when: 'pyro' }),
]

export const ganyuEffects = {
  a1: { name: '唯此一心', type: 'crit', control: 'a1', ascension: 1, amount: .2, target: 'charged' },
  a4: { name: '天地交泰', type: 'stat', control: 'a4', ascension: 4, stat: 'cryo', amount: .2 },
  c1: { name: '饮露 · 一命', type: 'shred', control: 'c1', constellation: 1, target: 'cryo', amount: .15 },
  c4: { name: '西狩 · 四命', type: 'bonus', control: 'c4', constellation: 4, amount: .05 },
  superconduct: { name: '超导', type: 'shred', control: 'superconduct', target: 'physical', amount: .4 },
}
export const ganyu = {
  ...identity('10000037', 'cryo'),
  controls, hits, effects: Object.values(ganyuEffects),
} satisfies PilotConfig

const percent = new Intl.NumberFormat('zh-CN', { style: 'percent' })
export function ganyuActorBenefit(key: string, value: number, arrowHits: boolean,
  build: Pick<Build, 'ascension' | 'constellation'>): string {
  const spec = controls.find(c => c.group === 'actor' && c.key === key)
  if (!spec || !unlocked(build, spec)) return ''
  const { a1, a4, c1, c4 } = ganyuEffects
  if (key === 'c4') {
    const gap = spec.max - value
    return '目标受到的伤害 +' + percent.format(value * c4.amount) + ' / ' + percent.format(spec.max * c4.amount)
      + (gap ? '（还差 ' + gap + ' 层）' : '（已满）')
  }
  if (key === 'c1' && (value || arrowHits)) {
    return (value ? '目标' : '仅本次绽发享受') + '冰抗 −' + percent.format(c1.amount)
  }
  if (key === 'a1' && value) return (arrowHits ? '霜华矢及绽发' : '绽发') + '暴击率 +' + percent.format(a1.amount)
  if (key === 'a4' && value) return '冰伤 +' + percent.format(a4.amount)
  return ''
}

export function ganyuLevels(build: Pick<Build, 'talents' | 'talentMode' | 'constellation'>) {
  if (build.talentMode === 'effective') return { ...build.talents }
  const raised = boostLevels(ganyu.boosts, build.constellation)
  return {
    normal: build.talents.normal + raised.normal,
    skill: build.talents.skill + raised.skill,
    burst: build.talents.burst + raised.burst,
  }
}
