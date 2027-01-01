import { pilotGains } from './pilot-gains.ts'
import { pilotConfigs } from './config/pilots/index.ts'
import type { Control } from './contract.ts'
import type { Report } from './evaluate.ts'

// Keep the trigger description separate from the per-build gain lines.
export function actorHint(control: Control, report: Report, compare = false): string | undefined {
  if (!control.key.startsWith('actor.')) return
  const config = pilotConfigs[report.profile.character.key]
  if (!config) return control.hint
  if (compare) {
    const spec = config.controls.find(c => c.key === control.key)
    return spec?.compareHint ?? control.hint
  }
  return control.hint
}
type Gain = NonNullable<Control['gains']>[number]
const labels: Record<string, string> = {
  hp: '生命值', hpPct: '生命上限', atk: '攻击力', atkPct: '攻击力', def: '防御力', defPct: '防御力',
  cr: '暴击率', cd: '暴击伤害', em: '精通', er: '充能效率', healing: '治疗加成',
  flat: '伤害附加值', bonus: '增伤', multiplier: '原伤害提升', reactionBonus: '反应增伤',
  baseBonus: '基础伤害提升', elevate: '伤害提升', shred: '抗性降低', ignoreDef: '无视防御',
  physical: '物伤', pyro: '火伤', hydro: '水伤', cryo: '冰伤', electro: '雷伤', anemo: '风伤', geo: '岩伤', dendro: '草伤',
}
const number = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1 })
const percent = new Intl.NumberFormat('zh-CN', { style:'percent', maximumFractionDigits: 2 })

function formatGain({stat, label, value, cap}: Gain) {
  const unit = ['atk','em','def','hp','flat'].includes(stat) ? number : percent
  const reduction = stat === 'shred' || stat === 'defDown'
  const sign = stat === 'fixedCrit' ? '' : reduction ? (label?.includes('降低') ? '' : '−') : value >= 0 ? '+' : ''
  const text = (label ?? labels[stat]) + ' ' + sign + unit.format(value)
  if (!cap) return text
  return text + ' / ' + unit.format(cap) + (value >= cap - 1e-8 ? '（已满）' : '')
}

// Keep a conversion's input, result and remaining requirement together.
// An individual report can use 当前. Comparison callers supply the build name.
export function actorBenefitLines(c: Control, report: Report, prefix = '') {
  if (!c.key.startsWith('actor.') && c.group !== 'party') return []
  const gains = c.gains ?? pilotGains(c, report)
  const groups = new Map<string, { bonuses:Set<string>; gaps:Set<string> }>()
  const extra: string[] = []
  for (const g of gains) {
    if (!g.value && !g.cap || !g.label && !labels[g.stat]) continue
    if (g.stat === 'resolve') {
      extra.push(prefix + '愿力 ' + Number(g.value.toFixed(4)) + ' / ' + g.cap + ' 层' + (g.value === g.cap ? '（已满）' : ''))
    } else if (g.stat === 'polestar') {
      const full = g.cap != null && g.value >= g.cap
      extra.push(prefix + g.label + ' ×' + g.value.toFixed(2) + (full ? '（已满）' : ''))
    } else {
      const basis = g.basis?.join(' · ') ?? ''
      if (!groups.has(basis)) groups.set(basis,{ bonuses:new Set(), gaps:new Set() })
      const group = groups.get(basis)!
      group.bonuses.add(formatGain(g))
      if (g.gap) group.gaps.add(g.gap)
    }
  }
  const lines = c.basis?.map(text=>prefix + text) ?? []
  for (const [basis, group] of groups) {
    const result = [...group.bonuses].join(' · ')
    if (!basis) lines.push(prefix + result)
    else if (basis.length > 32 && basis.split(' · ').length > 2) {
      const parts = basis.split(' · ')
      const common = prefix + parts.slice(0,2).join(' · ')
      lines.push(common, parts.slice(2).join(' · '), result)
    }
    else if (basis.includes(' / ') || basis.length + result.length > 26) {
      if (!lines.includes(prefix + basis)) lines.push(prefix + basis)
      lines.push(result)
    }
    else lines.push(prefix + basis + ' · ' + result)
    lines.push(...group.gaps)
  }
  return [...lines,...extra]
}

export function actorBenefit(c: Control, report: Report) {
  return actorBenefitLines(c, report).join('\n')
}
