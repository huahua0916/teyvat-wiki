import type { Lunar, Stellar } from './contract.ts'
import type { DamageLine } from './settle.ts'
import { elementNames } from './scene.ts'

export type ReactionFamily = 'lunar' | 'stellar'
export const specialNames = {
  lunarBloom:'月绽放', lunarCharged:'月感电', lunarCrystallize:'月结晶',
  starSuperconduct:'星超导', starSwirl:'星扩散',
} satisfies Record<Lunar | Stellar, string>
export const reactionFamilyNames = { lunar:'月曜反应', stellar:'星烁反应' } as const

const specialTones = new Map(Object.entries(specialNames).map(([tone, name]) => [name, tone]))
const separateTones = new Map([
  ['超载', 'overload'], ['绽放', 'bloom'], ['超绽放', 'hyperbloom'], ['烈绽放', 'burgeon'],
])
type DisplayHit = {
  element?: string
  reactionTag?: string
  reactionFamily?: ReactionFamily
  split?: string
  raw?: Pick<DamageLine, 'split'>
}

// Single reports retain the source line in raw. Comparisons and formula
// entries carry its split directly.
export function damageTone(hit?: DisplayHit | null) {
  if (!hit) return
  const { element, reactionFamily, reactionTag } = hit
  const name = reactionTag?.replace(/ × \d+$/, '')
  if (name && reactionFamily) {
    const tone = specialTones.get(name)
    if (tone) return reactionFamily === 'stellar' && element === 'cryo' ? tone + 'Cryo' : tone
  }
  if (name && (hit.split ?? hit.raw?.split) === 'reaction') return separateTones.get(name) ?? element
  return element
}

// Some skill names already contain the reaction as a prefix or suffix. Keep
// the full title for selection and narration, and show the type once per badge.
export function reactionTitle(row: DamageLine) {
  if (row.split === 'reaction') {
    const base = row.label.slice(0, row.label.lastIndexOf(' · '))
    return base + '（' + elementNames[row.element] + '伤）'
  }
  const special = row.lunar ?? row.stellar
  if (!special) return row.label
  const name = specialNames[special]
  if (row.label.startsWith(name + ' · ')) return row.label.slice(name.length + 3)
  if (row.label.endsWith(name)) return row.label.slice(0, -name.length).replace(/\s*·\s*$/, '') || row.label
  return row.label
}

// Show a common proc once below the relevant attacks, as in Ganyu's report.
// Keep the actual source row for the formula and rolls. Only collapse sources
// when their reaction, coverage and damage agree in every compared build.
export function extraReactions(reports: readonly { rows: readonly DamageLine[] }[], visible: ReadonlySet<string>) {
  const sources = new Map<string, DamageLine[]>()
  reports.forEach(({rows}, i) => {
    for (const row of rows) {
      if (row.split !== 'reaction' || !row.sourceId || !visible.has(row.sourceId)) continue
      const values = sources.get(row.id) ?? []
      values[i] = row
      sources.set(row.id, values)
    }
  })
  const groups = new Map<string, Map<string, DamageLine>>()
  for (const [id, values] of sources) {
    const row = values.find(Boolean)!
    const type = id.slice(row.sourceId!.length)
    const signature = JSON.stringify(values.map(r=>[r.count, r.expected, r.crit, r.noCrit]))
    const variants = groups.get(type) ?? new Map<string, DamageLine>()
    if (!variants.has(signature)) variants.set(signature, row)
    groups.set(type, variants)
  }
  const titles = new Map<string,string>()
  for (const variants of groups.values()) {
    const tags = new Set([...variants.values()].map(row=>row.formTag))
    const byForm = variants.size > 1 && tags.size === variants.size && !tags.has(undefined) && !tags.has('')
    for (const row of variants.values()) {
      const title = '单次额外伤害'
      titles.set(row.id, byForm ? row.formTag + ' · ' + title : variants.size > 1 ? reactionTitle(row) : title)
    }
  }
  return titles
}

// The attack label, not the reaction badge, carries the archive's ×N.
export function reactionView(row: DamageLine) {
  const special = row.lunar ?? row.stellar
  const reactionFamily:ReactionFamily|undefined = row.lunar ? 'lunar' : row.stellar ? 'stellar' : undefined
  if (special) return {reactionFamily, reactionTag:specialNames[special]}
  const { reactions, reacted } = row.details
  const reactionTag = !reacted ? '' : reactions.filter(r => row.split === 'reaction'
    ? r.separate && r.element === row.element : !r.separate)
    .map(r => (r.id === 'swirl' && reactions.length > 1 ? elementNames[r.element] : '') + r.name).join('＋')
  return {reactionTag, reactionFamily}
}
