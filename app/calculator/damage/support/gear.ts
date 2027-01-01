import { setCounts } from '../../engine.ts'
import { weaponConfigs } from '../config/weapons/index.ts'
import { artifactConfigs } from '../config/artifacts/index.ts'
import type { SupportContext, SupportRow } from './types.ts'
import { gearSource } from './gear-source.ts'
import { artifactSupportRules } from './gear-artifacts.ts'
import { weaponSupportRules } from './gear-weapons.ts'

export { weaponSupportRules, artifactSupportRules }

/** Apply availability, wearer and team layers once. Outgoing healing is
 * already in panel.healing; incoming healing and shield strength are not. */
export function gear(ctx: SupportContext): SupportRow[] {
  const rows: SupportRow[] = []
  for (const { other } of ctx.effects) {
    ctx.shieldBonus += (other['护盾强效'] ?? 0) / 100
    ctx.incoming += (other['受治疗加成'] ?? 0) / 100
  }
  // Resolve set changes (notably Maiden's receiving bonus) before weapon heals.
  const sets: SupportRow[] = []
  for (const [id, count] of Object.entries(setCounts(ctx.build))) {
    const rules = artifactSupportRules[id]
    if (!rules || count < 2) continue
    const source = gearSource(ctx, sets, 'artifact', id, artifactConfigs[id]!.name)
    rules.two?.(source)
    if (count >= 4) rules.four?.(source)
  }
  const { weaponId, refinement } = ctx.build
  const rule = weaponSupportRules[weaponId]
  if (rule) {
    const weapon = weaponConfigs[weaponId]!
    rule(gearSource(ctx, rows, 'weapon', weaponId, weapon.name, weapon.ranks[refinement - 1]!.values))
  }
  return rows.concat(sets)
}
