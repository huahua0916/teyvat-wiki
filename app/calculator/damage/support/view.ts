import type { SupportRow } from './types.ts'
import { elementNames } from '../scene.ts'

export const supportNames = { heal:'治疗量', shield:'护盾吸收量', buff:'辅助增益', energy:'能量恢复', reduction:'减伤' }
// Gear grants remain in the calculation and audit. Only talent effects
// belong in the skill list, even when a weapon also deals its own damage.
export const isSkillEffect = (row: SupportRow) => row.group !== 'extra'
export function supportElement(element: string) {
  return Object.keys(elementNames).find(k => elementNames[k as keyof typeof elementNames] === element)!
}
const points = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1 })
const fine = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 })
export function formatSupport(row: SupportRow, value = row.value) {
  const fmt = row.unit === '%' || row.kind === 'energy' ? fine : points
  return fmt.format(value) + (row.unit ?? '')
}
export function supportDelta(row: SupportRow, delta: number) {
  const label = formatSupport(row, Math.abs(delta))
  if (label === formatSupport(row,0)) return '不变'
  return (delta > 0 ? '+' : '−') + label
}
export function supportColumn(row: SupportRow, element: string) {
  return { id: row.id, title: row.label, short: row.label, label: row.label, group: row.group,
    element, kind: supportNames[row.kind], support: row }
}
type Result = { support?: SupportRow[] }
/** Match equipment, unlocks and counterpart skills by stable ID, never by
 * translated label. An effect absent on one side is distinct from zero. */
export function supportHits(after: Result, before: Result, view: string, element: string) {
  const previous = new Map(before.support?.map(row => [row.id, row]))
  const current = new Map(after.support?.map(row => [row.id, row]))
  const visible = (row: SupportRow) => isSkillEffect(row) && (view === 'main' ? row.main : row.group === view)
  return [...new Map([...current, ...previous]).keys()].flatMap(id => {
    const left = previous.get(id)
    const right = current.get(id)
    if (!(left && visible(left)) && !(right && visible(right))) return []
    return [{ ...supportColumn(right ?? left!, element), previous: left && supportColumn(left, element),
      vanished: !right, separate: !left || !right }]
  })
}
