import { ascensionRanges, statLabels, type Stat } from '../engine.ts'
import { loadoutWeaponStats, type LoadoutProfile } from '../loadout.ts'
import { formatDamage } from '../ganyu/damage-report.ts'
import type { Kind, Modifier, Panel } from './contract.ts'
import type { Report } from './evaluate.ts'
import { elementKeys, weaponPassive } from '../weapon-passive.ts'
import { weaponPartyFor } from './equipment/weapon-party.ts'
import { canStudy } from './equipment/shared.ts'
import { weaponModifier } from './equipment/weapons.ts'
import { lunarPassive, stellarPassive, weaponExclusion } from './equipment/weapon-defaults.ts'
import { energyOptions } from '../ganyu/damage-weapon.js'
import { weaponConfigs } from './config/weapons/index.ts'
import { weaponBasis } from './config/weapons/basis.ts'

type Weapon = LoadoutProfile['weapons'][number]
type Rank = { level: number, ascension: number }
type Benefit = [string, string]
const title = (key: Stat) => statLabels[key].replace(' %', '')

// Match the level that replaceWeapon will keep, including the cap on 1–2★ weapons.
export function previewWeapon(weapon: Weapon, rank: Rank) {
  const weaponAscension = Math.min(rank.ascension, weapon.maxAscension)
  const weaponLevel = Math.min(rank.level, ascensionRanges[weaponAscension]![1])
  const { attack, secondary } = loadoutWeaponStats({ weaponId: weapon.id, weaponLevel, weaponAscension })
  const atk = formatDamage(attack)
  if (!secondary) return { atk, label: '', bonus: '' }
  const { stat, value } = secondary
  const label = stat === 'er' ? '元素充能效率' : stat === 'physical' ? '物理伤害加成' : title(stat)
  return { atk, label, bonus: stat === 'em' ? formatDamage(value) : (value * 100).toFixed(1) + '%' }
}

const kinds: Record<Kind, string> = {
  normal: '普攻', charged: '重击', plunge: '下落', skill: '战技', burst: '爆发', extra: '追击',
}
const modifierTitles = { bonus: '增伤', cr: '暴击率', cd: '暴伤', flat: '附加值' }
const elements: Stat[] = ['pyro', 'hydro', 'cryo', 'electro', 'anemo', 'geo', 'dendro']
const signed = (n: number, percent: boolean) =>
  (n > 0 ? '+' : '') + (percent ? Number((n * 100).toFixed(2)) + '%' : formatDamage(n))

function panelBenefits(panel: Partial<Panel>) {
  const result: Benefit[] = []
  const all = Math.min(...elements.map(key => panel[key] ?? 0))
  if (all) result.push(['全元素伤害', signed(all, true)])
  for (const key of Object.keys(panel) as Stat[]) {
    const shared = elements.includes(key) ? all : 0
    const n = panel[key]! - shared
    if (Math.abs(n) > 1e-9) result.push([(shared ? '额外' : '') + title(key), signed(n, statLabels[key].includes('%'))])
  }
  return result
}

type Sample = { kind: Kind; fixed?: Modifier; current?: Modifier }
// Only combine effects which are identical for every hit of that kind.
// The formula dialog retains per-hit differences such as weak spots.
function hitBenefits(samples: Sample[], fixed: Benefit[], totals: Benefit[]) {
  const groups = [...new Set(samples.map(h => h.kind))]
  let varies = false
  for (const key of Object.keys(modifierTitles) as (keyof typeof modifierTitles)[]) {
    for (const section of ['fixed', 'extra'] as const) {
      const target = section === 'fixed' ? fixed : totals
      const byValue = new Map<number, Kind[]>()
      for (const kind of groups) {
        const values = new Set(samples.filter(row => row.kind === kind).map(row => {
          const base = row.fixed?.[key] ?? 0
          return section === 'fixed' ? base : (row.current?.[key] ?? 0) - base
        }))
        if (values.size > 1) { varies = true; continue }
        const [amount] = values
        if (amount && Math.abs(amount) > 1e-9) byValue.set(amount, [...byValue.get(amount) ?? [], kind])
      }
      for (const [amount, affected] of byValue) {
        const scope = affected.length === groups.length ? '' : affected.map(k => kinds[k]).join('、')
        target.push([scope + modifierTitles[key], signed(amount, key !== 'flat')])
      }
    }
  }
  return varies
}

type Source = Pick<Report['weaponSource'], 'bonuses' | 'damage'>
type Field = { key: string; value: number; max: number; unit?: string; manual?: boolean; benefits: Benefit[]; basis: string[] }
const suffix = (field: Field) => field.key.split('.').at(-1)!

// Reuse the same passive and refinement as the engine. Only the controls up
// to the current row are active. This keeps a capped or amplified bonus from
// being counted twice and never changes the saved team or the real build.
function partialPassive(report: Report, values: Record<string, number>) {
  const { profile, base, weaponSource } = report
  const build = { ...report.build, weaponConditions: values, weaponTriggers: { enabled: true, values } }
  const party = weaponPartyFor({ profile, build })
  return weaponPassive(profile.character, build, { teamEnabled:false },
    base, weaponSource.input, 'static', party.counts)
}

const reactionLabels = [
  ['bloom', '绽放增伤'], ['electroCharged', '感电增伤'], ['cores', '超绽放、烈绽放增伤'],
  ['lunarCharged', '月感电增伤'], ['lunarBloom', '月绽放增伤'], ['lunarCrystallize', '月结晶增伤'], ['lunarCd', '月曜反应暴伤'],
  ['star', '星烁增伤'], ['starCd', '星烁暴伤'], ['starBoth', '星超导与星扩散增伤'],
  ['starSuperconduct', '星超导增伤'], ['activeStarSuperconduct', '场上星超导增伤'],
  ['starSuperconductCd', '星超导暴伤'], ['starSwirl', '星扩散增伤'],
] as const

function weaponBenefits(weapon: Weapon, report: Report, controls: Field[]) {
  const { profile, build, weaponSource, base, panel } = report
  const config = weaponConfigs[weapon.id]!
  // The first option can itself be a bonus or penalty. Disabling triggers
  // explicitly is different from selecting option zero. Region counters
  // count allies only, so retain the wearer's own stack even without allies.
  const idle = config.party === 'liyue' || config.party === 'chain'
    ? partialPassive(report, {})
    : weaponPassive(profile.character, { ...build, weaponTriggers: undefined, weaponConditions: undefined },
      { teamEnabled: false }, base, weaponSource.input)
  // A replacement mode changes what each stack grants. Retain that choice
  // while replaying the wearer and each counter, without adding a stack.
  const mode = config.display?.mode
  const fields = mode ? controls.filter(field => suffix(field) !== mode) : controls
  const stages: (Field | undefined)[] = config.display?.external || !fields.length ? [undefined, ...fields] : fields
  const values = { ...weaponSource.conditions }
  for (const field of fields) values[suffix(field)] = 0
  const fixed = panelBenefits(idle.bonuses)
  const totals: Benefit[] = []
  const lunar = lunarPassive(report)
  const stellar = stellarPassive(report)
  const ordinary = report.rows.filter(r => r.details && !r.ignoreBonus && !r.split && !r.lunar && !r.stellar)
  const contributions = (source: Source) => {
    const active = report.scene.values.backstage
      ? canStudy(report) ? source.damage.backstageHex : 0
      : source.damage.active
    const modify = weaponModifier(source.damage, weapon.name, active)
    return ordinary.map(r => source === weaponSource ? r.details!.mods.find(m => m.name === weapon.name) : modify(r, panel))
  }
  const reactionEffects = (target: Benefit[], current: Source, before?: Source) => {
    for (const [key, label] of reactionLabels) {
      if (key.startsWith('lunar') && !lunar) continue
      if (key.startsWith('star') && !stellar) continue
      if (key === 'activeStarSuperconduct' && (!stellar || report.scene.values.backstage)) continue
      const change = (current.damage[key] ?? 0) - (before?.damage[key] ?? 0)
      if (change) target.push([label, signed(change, true)])
    }
  }
  reactionEffects(fixed, idle)
  let previous: Source = idle
  let before = contributions(idle)
  let varies = false
  const stage = (field: Field | undefined, current: Source, target: Benefit[], baseTarget: Benefit[]) => {
    const delta = { ...current.bonuses }
    for (const k of Object.keys(previous.bonuses) as Stat[]) delta[k] = (delta[k] ?? 0) - previous.bonuses[k]!
    const owners = config.display?.statOwner ?? {}
    for (const k of Object.keys(owners) as Stat[]) {
      if (!field || owners[k] !== suffix(field)) delete delta[k]
      else delta[k] = (weaponSource.bonuses[k] ?? 0) - (idle.bonuses[k] ?? 0)
    }
    target.push(...panelBenefits(delta))
    const after = contributions(current)
    const samples = ordinary.map((row,j) => ({ kind:row.kind, fixed:before[j], current:after[j] }))
    // Only the idle stage is unconditional. Subsequent stages provide
    // a baseline for the next field, not an additional fixed passive.
    const variable = hitBenefits(samples, baseTarget, target)
    reactionEffects(target, current, previous)
    return { after, variable }
  }
  for (const [i, field] of stages.entries()) {
    if (field) values[suffix(field)] = field.value
    const current = i + 1 < stages.length ? partialPassive(report, values) : weaponSource
    const { after, variable } = stage(field, current, field?.benefits ?? totals, i === 0 ? fixed : [])
    varies ||= variable
    // Replay the actual last tier. Linear extrapolation would miss a bonus
    // unlocked at the cap or use the wrong table entry on tiered weapons.
    if (field && !field.manual && field.unit === '层' && field.value < field.max && !variable) {
      const maximum = partialPassive(report, { ...values, [suffix(field)]: field.max })
      const full: Benefit[] = []
      const preview = stage(field, maximum, full, [])
      if (!preview.variable && full.length) field.basis.push('满层可得' + full.map(([name, n]) => name + ' ' + n).join('、'))
    }
    previous = current
    before = after
  }
  if (config.display?.external) for (const entry of totals) entry[0] = config.display.external + entry[0]
  const seen = new Set(fixed.map(([name]) => name))
  for (const field of [...fields, { benefits:totals }]) {
    for (const entry of field.benefits) {
      if (seen.has(entry[0])) entry[0] = '额外' + entry[0]
      else seen.add(entry[0])
    }
  }
  return { fixed, totals, idle, note: varies ? '各段增益见伤害明细。' : '' }
}
// Use the calculated passive, including refinement, for each selector.
// The other members' EM bonus from Thousand Floating Dreams is not the wearer's.
export function weaponCountBenefit({ build, profile, weaponSource }: Report, key: string): Benefit | undefined {
  const other = weaponConfigs[build.weaponId]?.otherStat
  if (!other) return
  const stat = key.endsWith('.same') ? 'em' : other === 'atkPct' ? 'atkPct' : elementKeys[profile.character.element]!
  const amount = weaponSource.bonuses[stat] ?? 0
  return [title(stat), amount ? signed(amount, stat !== 'em') : stat === 'em' ? '+0' : '+0%']
}

// These controls have an additional outcome outside the wielder's damage.
// Read the resolved row so refinement and inherited equipment conditions match
// the details table. Do not repeat a reaction bonus already shown on the field.
const supportGrants: Record<string, string[]> = {
  'weapon.11414.seeds': ['energy'], 'weapon.11522.harvest': ['energy'],
  'weapon.11427.layers': ['energy'], 'weapon.12427.layers': ['energy'],
  'weapon.11520.layers': ['energy'], 'weapon.11521.hit': ['energy'],
  'weapon.12432.reaction': ['energy'], 'weapon.13435.reaction': ['energy'],
  'weapon.13513.layers': ['energy'], 'weapon.13516.lunar': ['energy'],
  'weapon.14505.jade': ['energy'], 'weapon.14514.layers': ['energy'],
  'weapon.14522.lunar': ['energy'], 'weapon.14523.light': ['energy'],
  'weapon.13515.shield': ['lunar'], 'weapon.15437.venom': ['star'],
  'weapon.15516.cage': ['geo', 'lunar'],
}

export function weaponLayout(weapon: Weapon, report: Report) {
  const prefix = weapon.name + ' · '
  const fields = report.controls.filter(c => c.group === 'weapon').map(c => {
    const min = c.min ?? 0
    const energy = c.key.endsWith('.totalEnergy')
    const numeric = !energy && !c.choices && c.max > 15
    const name = c.label.startsWith(prefix) ? c.label.slice(prefix.length) : c.label
    const label = numeric && c.unit ? name + '（' + c.unit + '）' : name
    const options = energy ? energyOptions(min, c.max, c.value) : numeric ? [] : Array.from({ length: c.max - min + 1 }, (_, i) => {
      const n = min + i
      const text = c.choices?.[n] ?? (c.max === 1 ? (n ? '是' : '否') : n + ' ' + (c.unit ?? '层'))
      return { n, text, disabled: n > (c.limit ?? c.max) }
    })
    return { ...c, label, source: 'equipment', min, energy, numeric, options, benefits: [] as Benefit[], basis: [] as string[] }
  })
  const { fixed, totals, idle, note } = weaponBenefits(weapon, report, fields)
  // Keep zeroes visible for the two independent same-/other-element counters.
  for (const field of fields) {
    const benefit = weaponCountBenefit(report, field.key)
    if (benefit) field.benefits = [benefit]
    if (!field.value) continue
    for (const slot of supportGrants[field.key] ?? []) {
      if ((slot === 'star' || slot === 'lunar') && suffix(field) !== 'cage' && field.benefits.length) continue
      const grant = report.support.find(s => s.id === 'gear.weapon.' + weapon.id + '.' + slot)
      if (!grant?.value) continue
      field.benefits.push([grant.label.slice(prefix.length), '+' + grant.value + (grant.unit === '%' ? '%' : '')])
    }
  }
  const basis = weaponBasis({
    id: weapon.id, refinement: report.build.refinement, fields, panel: report.panel,
    report, idle: { ...idle.bonuses, ...idle.conversionStats }, fixed, totals,
  })
  return { fixed, fields, totals, ...basis, note: [note, weaponExclusion(report)?.note].filter(Boolean).join(' ') }
}
