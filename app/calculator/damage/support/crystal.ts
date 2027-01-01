import type { DamageLine } from '../settle.ts'
import type { SupportRow } from './types.ts'
import type { Panel } from '../contract.ts'
import { elementNames } from '../scene.ts'
import levels from './crystal-levels.json' with { type: 'json' }

// Levels 1–100, indexed by the trigger's level (array index 0 is padding).
// https://github.com/KQM-git/TCL/blob/master/src/data/elemental_curves/shield.json
// https://library.keqingmains.com/combat-mechanics/damage/shields#crystallize
type Snapshot = { panel: Panel; shieldBonus: number; auraPanels?: Record<string,{panel:Panel}> }

/** Use the settled application, including form-local overrides. Multiple hits
 * preview the same shield once per skill, not a sum of overlapping shields. */
export function crystalShields(
  rows: DamageLine[], level: number, base: Snapshot, forms?: Map<string,Snapshot>,
): SupportRow[] {
  const result = new Map<string,SupportRow>()
  for (const row of rows) {
    const d = row.details
    if (!d?.reacted || row.split) continue
    const shard = d.reactions.find(r => r.id === 'crystallize')
    if (!shard) continue
    const el = elementNames[shard.element]
    const report = forms?.get(row.id) ?? base
    const em = Math.max(0,(report.auraPanels?.[d.aura]?.panel ?? report.panel).em)
    const bonus = 40 / 9 * em / (1400 + em)
    const raw = levels[level]!
    const value = raw * (1 + bonus) * (1 + report.shieldBonus)
    const id = ['crystal',row.group,el].join('.')
    if (result.has(id)) continue
    const n = (v:number) => Number(v.toFixed(2))
    const note = '触发者 Lv.' + level + '，基础吸收量 ' + n(raw) + '，精通 ' + n(em) + ' 提高 ' + n(bonus*100)
      + '%。按本人拾取一枚晶片，护盾强效 ' + n(report.shieldBonus*100) + '%。对' + el + '伤可吸收 '
      + n(value*2.5) + ' 点，同类护盾不累加。'
    result.set(id,{id,group:row.group,label:el+'结晶盾 · 单枚吸收量',kind:'shield',value,note})
  }
  return [...result.values()]
}
