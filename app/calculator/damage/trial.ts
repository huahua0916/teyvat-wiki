import { ascensionRanges, sets, setCounts, statLabels, type Build, type Stat } from '../engine.ts'
import { trialRolls } from '../ganyu/damage-trial.ts'
import type { LoadoutProfile } from '../loadout.ts'
import type { Scene, Panel } from './contract.ts'
import type { DamageMetric } from '../ganyu/damage-report.ts'
import type { SupportRow } from './support/types.ts'
import type { DamageLine } from './settle.ts'
import { evaluateForms } from './forms.ts'
import { evaluate, type Report } from './evaluate.ts'

export function replaceWeapon(profile:LoadoutProfile, build:Build, id:number):Build {
  const weapon = profile.weaponById.get(id)
  if (!weapon) throw new Error('该角色不能使用这把武器。')
  if (id === build.weaponId) return build
  const weaponAscension = Math.min(build.weaponAscension,weapon.maxAscension)
  const weaponLevel = Math.min(build.weaponLevel,ascensionRanges[weaponAscension]![1])
  return { ...build, weaponId:id, weaponLevel, weaponAscension, refinement:1, weaponTriggers:undefined,
    weaponConditions:undefined, equipmentBuffs:undefined }
}

export function activeSets(build:Build) {
  return Object.entries(setCounts(build)).flatMap(([id,count]) => {
    const set = sets.find(s => s.id === id)
    if (!set || id === 'none') return []
    const effects = [{pieces:1,description:set.one},{pieces:2,description:set.two},{pieces:4,description:set.four}]
      .filter(e => e.pieces <= count && e.description)
    return effects.length ? [{title:set.name, set, effects, count, items:[]}] : []
  }).sort((a,b) => b.count-a.count)
}

export const statText = (key:Stat,n:number) => statLabels[key].includes('%') ? (n*100).toFixed(1)+'%' : Math.round(n).toLocaleString('zh-CN')
export const statTitle = (key:Stat) => statLabels[key].replace(' %','')
export const rollValues = (rows:ReturnType<typeof trialRolls>):Partial<Panel> =>
  Object.fromEntries(rows.filter(row => row.n).map(row => [row.k,row.value]))

// Keep a build's own triggers when comparing different sets. Explicit changes
// to equipment conditions are shared only between sets with the same item ID.
export function trialScene(current:Scene, reference:Scene, groups:string[]):Scene {
  const values = {...current.values}
  for (const key of new Set([...Object.keys(current.values),...Object.keys(reference.values)])) {
    const group = key.startsWith('weapon.') ? 'weapon' : key.startsWith('artifact.') ? 'artifact'
      : key.startsWith('party.') || key === 'geoShred' || (current.fullBuffs && (key === 'shield' || key === 'backstage')) ? 'party'
      : key === 'doubleSwirl' ? 'reaction'
      : key.startsWith('enemy.') || key === 'superconduct' ? 'enemy' : 'actor'
    if (!groups.includes(group)) continue
    if (Object.hasOwn(reference.values,key)) values[key] = reference.values[key]!
    else delete values[key]
  }
  return {...current, values,
    ...(groups.includes('party') ? {partyElements:reference.partyElements,partyTraits:reference.partyTraits,teamEnabled:reference.teamEnabled} : {}),
    ...(groups.includes('enemy') ? {level:reference.level,resistance:reference.resistance,immune:reference.immune} : {}),
    ...(groups.includes('reaction') ? {aura:reference.aura,auras:reference.auras,reactions:reference.reactions,counts:reference.counts} : {}),
  }
}
export function gainsFor(report:Report, rolls:ReturnType<typeof trialRolls>, row:DamageLine|SupportRow|undefined, metric:DamageMetric) {
  const support = row && 'value' in row
  const before = support ? row.value : row?.[metric]
  const extras = rollValues(rolls)
  return rolls.map(({k,avg}) => {
    if (!row || !before) return '—'
    if (!support && (k === 'cr' || k === 'cd')) {
      if (row.noCrit || row.split === 'reaction') return '不适用'
      if (k === 'cr') {
        if (row.forceCrit) return '必定暴击'
        if (row.details?.cr === 1) return '已满暴'
        if (metric === 'crit') return '仅影响期望'
      }
    }
    const scene = report.formReports?.get(row.id)?.scene ?? report.scene
    const calculate = support && row.id.startsWith('crystal.') ? evaluateForms : evaluate
    const next = calculate(report.profile,report.build,scene,{ ...extras,[k]:(extras[k] ?? 0)+avg })
    const after = support ? next.support.find(r => r.id === row.id)?.value : next.rows.find(r => r.id === (row.originalId ?? row.id))?.[metric]
    if (after == null) return '—'
    const delta = (after-before)/before*100
    return Math.abs(delta) < 1e-8 ? '无收益' : {delta,after}
  })
}

export function unionRows(reports:Report[]) {
  const rows = new Map<string,DamageLine>()
  for (const report of reports) for (const row of report.rows) if (!rows.has(row.id)) rows.set(row.id,row)
  return [...rows.values()]
}
export function compareRows(reports:Report[], id:string, metric:DamageMetric) {
  return reports.map((report,index) => {
    const row = report.rows.find(r => r.id === id)
    return { report, index, row, value:row?.[metric] }
  }).sort((a,b) => (b.value ?? -1)-(a.value ?? -1))
}
