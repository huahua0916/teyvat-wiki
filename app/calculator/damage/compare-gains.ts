import { artifactBenefitLines } from './config/artifacts/benefits.ts'
import type { Report } from './evaluate.ts'
import { weaponLayout } from './weapon-view.ts'

type Row = { key:string; basis?:string[]; benefits?:string[][] }
type Layout = { fields:Row[]; totals:string[][]; totalBasis:string[] }
export function weaponComparisonLines(layout:Layout, refinement:number) {
  const lines = new Map<string,string[]>()
  const last = layout.fields.at(-1)
  for (const field of layout.fields) {
    const basis = [...field.basis ?? []]
    const values = (field.benefits ?? []).map(pair=>pair.join(' '))
    if (field === last) {
      basis.push(...layout.totalBasis)
      values.push(...layout.totals.map(pair=>pair.join(' ')))
    }
    if (values.length) basis.push('精炼 ' + refinement + ' · ' + values.join(' · '))
    if (basis.length) lines.set(field.key,basis)
  }
  return lines
}

// The selected value is shared, but each build has its own refinement,
// trigger limits, available equipment and conversion inputs.
export function equipmentComparisonLines(report:Report, category:string) {
  if (category === 'weapon') {
    const weapon = report.profile.weaponById.get(report.build.weaponId)!
    return weaponComparisonLines(weaponLayout(weapon,report),report.build.refinement)
  }
  const lines = new Map<string,string[]>()
  if (category === 'artifact') for (const c of report.controls) {
    if (c.group === category) lines.set(c.key,artifactBenefitLines(c,report.panel))
  }
  return lines
}
