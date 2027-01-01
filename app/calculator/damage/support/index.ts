import { talentParam } from '../basic.ts'
import type { Context, Control } from '../contract.ts'
import type { SupportContext } from './types.ts'
import { applySustainBonuses, sustain } from './sustain.ts'
import { utility } from './utility.ts'
import { gear } from './gear.ts'

/** Evaluate once per build, outside the damage pipeline. These values cannot
 * receive enemy multipliers, reactions, critical hits or contribute to hit totals. */
export function evaluateSupport(
  context: Context, controls: Control[], effects: SupportContext['effects'],
  weaponSource?: SupportContext['weaponSource'],
) {
  const { build, panel, scene } = context
  const key = context.profile.character.key
  const readings = new Map(controls.map(c => [c.key, c.value]))
  const ctx: SupportContext = {
    ...context, key, controls, effects, weaponSource,
    healBonus: panel.healing, incoming: 0, shieldBonus: 0,
    param: (slot, n) => talentParam(key, slot, n, build.talents[slot]),
    value: (name, fallback = 0) => readings.get(name) ?? scene.values[name] ?? fallback,
    field(control) {
      const current = readings.get(control.key)
      if (current != null) return current
      const raw = scene.values[control.key]
      const value = Math.min(control.limit ?? control.max, Math.max(control.min ?? 0,
        Number.isSafeInteger(raw) ? raw! : control.value))
      const group = control.key.startsWith('weapon.') ? 'weapon'
        : control.key.startsWith('artifact.') ? 'artifact' : 'actor'
      controls.push({ group, ...control, value })
      readings.set(control.key, value)
      return value
    },
  }
  applySustainBonuses(ctx)
  const equipment = gear(ctx)
  return { support: [...sustain(ctx), ...utility(ctx), ...equipment], shieldBonus: ctx.shieldBonus }
}
