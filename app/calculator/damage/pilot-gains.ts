import { pilotConfigs } from './config/pilots/index.ts'
import { unlocked } from './config/pilots/shared.ts'
import { awakeningBonus } from './special/pilots/nahida.ts'
import { missing, number } from './special/pilots/runtime.ts'
import type { Control } from './contract.ts'
import type { Report } from './evaluate.ts'

type Gains = NonNullable<Control['gains']>

// Snapshot conversions are recorded by the effect while its original input
// is known. For ordinary bonuses read the applied change, not a nominal buff
// from a constellation or ascension the build may not have unlocked.
export function pilotGains(control: Control, report: Report): Gains {
  if (control.gains) return control.gains
  const entry = pilotConfigs[report.profile.character.key]
  if (!entry || !report.pilot || !control.value) return []
  const result: Gains = []
  if (control.key === 'actor.karmic') {
    const hit = report.rows.find(r => r.id === 'skill.karmic')
    if (hit?.details) result.push({
      stat: 'flat', label: '每次业障除基础伤害', value: hit.details.raw,
      basis: ['攻击力 ' + number(report.panel.atk), '精通 ' + number(report.panel.em)],
    })
  }
  for (const effect of entry.effects) {
    if (effect.type === 'awakening' && (control.key === 'actor.marks' || control.key === 'actor.marked')
      && unlocked(report.build, effect)) {
      const mod = report.rows.find(r => r.id === 'skill.3')?.modifiers?.find(m => m.name === effect.name)
      const limit = effect.offset! + effect.cap!
      const basis = ['结算精通 ' + number(report.panel.em), '仅计超过 ' + effect.offset + ' 点的部分']
      const cap = awakeningBonus(effect.cap!)
      result.push({
        stat: 'bonus', label: '灭净三业增伤', value: mod?.bonus ?? 0, cap: cap.bonus, basis,
        gap: missing(limit, report.panel.em, '点精通'),
      }, { stat: 'cr', label: '灭净三业暴击率', value: mod?.cr ?? 0, cap: cap.cr, basis })
    }
    if (effect.control !== control.key) continue
    if (effect.type === 'beforeWeapon' && effect.stat) {
      const stat = effect.stat as keyof Report['panel']
      const value = report.effects.find(e => e.name === effect.name)?.bonuses[stat]
      if (value == null) continue
      const cap = control.max > 1 ? control.max * effect.amount! + (effect.offset ?? 0) : undefined
      result.push({
        stat, value, cap,
        gap: cap ? missing(control.max, control.value, stat === 'em' ? '名标记目标' : '个标记') : undefined,
      })
    } else if (effect.type === 'stat' && effect.stat) {
      const stat = effect.stat as keyof Report['panel']
      const value = report.changes.find(c => c.name === effect.name)?.bonuses[stat]
      if (value != null) result.push({ stat, value })
    } else if (effect.type === 'baseAtk') {
      const value = report.changes.find(c => c.name === effect.name)?.bonuses.atk
      if (value != null) result.push({
        stat: 'atk', value, cap: report.base.atk * control.max * effect.amount!,
        basis: ['基础攻击力 ' + number(report.base.atk)], gap: missing(control.max, control.value, '层'),
      })
    } else if (effect.type === 'bonus') {
      // Diluc's two timed steps share a name, so match the skill step or attack kind too.
      const hit = report.rows.find(row => (row.kind === effect.target || row.id === effect.target)
        && row.modifiers?.some(m => m.name === effect.name))
      const value = hit?.modifiers?.find(m => m.name === effect.name)?.bonus
      if (value != null) result.push({ stat: 'bonus', label: effect.target === 'normal' ? '本次普攻增伤' : '本段战技增伤', value })
    } else if (effect.type === 'defense') {
      result.push({ stat: 'defDown', label: '目标防御力', value: effect.amount! })
    }
  }
  return result
}
