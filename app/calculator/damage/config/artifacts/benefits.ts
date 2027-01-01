import type { Control, Panel } from '../../contract.ts'
import { supportsLunar } from '../lunar.ts'
import { gildedBonuses } from './gilded.ts'
import { echoRate, emblemBonus, emblemLimit, finaleBonuses, fixedBuffs, flowerBase, glowBase, stackEffects } from './scaling.ts'

type Gains = NonNullable<Control['gains']>
type Field = Pick<Control, 'key' | 'max' | 'unit' | 'basis' | 'gains'> & { locked?: boolean }
type Source = Partial<Pick<Panel, 'er' | 'atk'>>
const percent = new Intl.NumberFormat('zh-CN', { style:'percent', maximumFractionDigits:2 })
const points = new Intl.NumberFormat('zh-CN', { maximumFractionDigits:2 })
const labels: Record<string, string> = {
  atkPct:'攻击力', defPct:'防御力', em:'精通', cr:'暴击率', normal:'普攻伤害', burst:'爆发伤害',
  charged:'重击伤害', plunge:'下落攻击伤害', skill:'额外战技伤害', bonus:'伤害', skills:'战技和爆发伤害',
  normalCharged:'普攻和重击伤害', attacks:'普攻、重击和下落攻击伤害', physical:'额外物伤',
  pyro:'火伤', hydro:'水伤', anemo:'风伤', electro:'雷伤', dendro:'草伤', cryo:'冰伤', geo:'岩伤',
  bloom:'绽放、超绽放和烈绽放伤害', lunarBloom:'月绽放伤害', lunar:'月曜反应伤害',
  stellar:'星烁反应伤害', starSwirl:'星扩散伤害', cryoCr:'冰伤暴击率', starCryoCr:'冰伤星烁暴击率',
  flat:'本次伤害附加值', bubble:'泡沫基础伤害', normalAtkRate:'普攻附加攻击力倍率',
}
const plain = new Set(['em', 'flat', 'bubble'])
const shieldStrength = { stat:'shieldStrength', label:'护盾强效', value:.3 }
function formatGain({ stat, value, label, cap }: Gains[number], caps: boolean) {
  const fmt = plain.has(stat) ? points : percent
  const sign = value < 0 ? '−' : stat === 'bubble' ? '' : '+'
  const amount = sign + fmt.format(Math.abs(value))
  return (label ?? labels[stat]) + ' ' + amount + (caps && cap != null ? ' / ' + fmt.format(cap) : '')
}

export function artifactBenefitText(gains?: Gains) {
  return gains?.length ? '当前' + gains.map(g => formatGain(g, false)).join(' · ') : ''
}

// Four-piece amounts only. The same functions resolve both the actual effect
// and its ceiling, including Pale Flame's extra stat at exactly two stacks.
function stackBenefits(id: string, field: Field, n: number, max: number, character?: string) {
  const compute = stackEffects[id as keyof typeof stackEffects]
  if (!compute) return false
  const current: Record<string, number> = compute(n)
  const caps: Record<string, number> = compute(max)
  if (id === '15028') {
    for (const [stat, base] of Object.entries(flowerBase)) {
      current[stat] = current[stat]! + base
      caps[stat] = caps[stat]! + base
    }
    if (!character || !supportsLunar(character, 'lunarBloom')) delete current.lunarBloom
  }
  if (id === '15030') {
    current.skills = current.skills! + glowBase
    caps.skills = caps.skills! + glowBase
  }
  // Ganyu's engine tracks only the applicable part of these sets.
  if (!character && id === '15021') delete current.geo
  if (!character && id === '15029') delete current.hydro
  field.gains = Object.entries(current).map(([stat, value]) => ({ stat, value, cap:caps[stat] }))
  const heal = id === '15022' || id === '15033'
  if (heal) field.basis = ['当前记录治疗量 ' + points.format(n) + ' / ' + points.format(max)]
  if (n < max) {
    const unit = heal ? '点治疗量' : id === '15036' ? '档' : id === '15023' ? '次生命降低' : '层'
    field.gains[0]!.gap = '距满增益还差 ' + points.format(max - n) + ' ' + unit
  }
  return true
}

export function attachArtifactBenefits(id: string, fields: Control[], gains: Gains, character: string, backstage = false) {
  const main = fields[0]
  if (!main) return
  const count = id === '15023' || id === '15033' ? fields[1] : main
  if (count && stackBenefits(id, main, count.value, count.max, character)) {
    if (id === '15033' && backstage && main.gains?.[0]) main.gains[0].label = '场上角色伤害附加值'
    return
  }
  if (id === '15024' && main.value) main.gains = [{ stat:'normalAtkRate', value:echoRate }]
  else if (id === 'noblesse' && main.value) main.gains = [fixedBuffs.noblesse]
  else if (id === '15017' && main.value) main.gains = [fixedBuffs.tenacity, shieldStrength]
  else if (gains.length) {
    // These independent effects share one selector. Only show their sum once.
    const target = id === '15037' || id === '15043' ? fields.at(-1)! : main
    target.gains = gains
  }
}

// Ganyu retains different save keys. Moonsign levels already have a resolved
// note in equipmentBuffControls. Never show a hypothetical gain on a locked heal.
export function attachGanyuArtifactBenefits(id: string, items: Field[], v: Record<string, number>) {
  const main = items[0]
  if (!main || main.locked) return
  const count = id === '15023' || id === '15033' ? items[1] : main
  if (count && stackBenefits(id, main, v[count.key]!, count.max)) return
  if (!v[main.key]) return
  const fixed = fixedBuffs[main.key as keyof typeof fixedBuffs]
  if (fixed) main.gains = [fixed]
  if (id === '15017') main.gains = [fixedBuffs.tenacity, shieldStrength]
  if (id === '14004') main.gains = [{ stat:'incoming', label:'全队受治疗加成', value:.2 }]
  if (id === '15024') main.gains = [{ stat:'normalAtkRate', value:echoRate }]
  if (id === '15026') {
    const { atkPct, em } = gildedBonuses(v.ptGilded!, v.ptGildedSame, v.ptGildedOther)
    main.gains = [{ stat:'atkPct', value:atkPct }, { stat:'em', value:em }]
  }
  if (id === '15040') {
    const { normal, burst } = finaleBonuses(v.finaleNormal!, v.finaleBurst!)
    main.gains = [{ stat:'normal', value:normal }, { stat:'burst', value:burst }]
  }
}

export function artifactBenefitLines(control: Pick<Control, 'basis' | 'gains'>, panel?: Source): string[] {
  const { basis = [], gains = [] } = control
  if (!gains.length) return basis
  const first = gains[0]!
  if (first.stat === 'normalAtkRate' && panel?.atk != null) {
    return ['当前攻击力 ' + points.format(panel.atk), '本次普攻附加值 +' + points.format(panel.atk * first.value)]
  }
  if (first.cap == null) return [...basis, artifactBenefitText(gains)]
  const lines = gains.map((g, i) => (!i && !basis.length ? '当前' : '') + formatGain(g, true))
  if (first.gap) lines.push(first.gap)
  else lines[lines.length - 1] += '（已满）'
  return [...basis, ...lines]
}

export function artifactPassiveLines(id: string, panel?: Source): string[] {
  if (id !== 'emblem' || panel?.er == null) return []
  const { er } = panel
  const gap = emblemLimit - er
  const lines = [
    '当前元素充能效率 ' + percent.format(er) + ' / ' + percent.format(emblemLimit),
    '元素爆发伤害 +' + percent.format(emblemBonus(er)) + ' / ' + percent.format(emblemBonus(emblemLimit)) + (gap <= 1e-9 ? '（已满）' : ''),
  ]
  if (gap > 1e-9) lines.push('距满增益还差 ' + percent.format(gap) + ' 元素充能效率')
  return lines
}
