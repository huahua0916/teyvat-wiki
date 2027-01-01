import catalog from '../../../../data/catalog.json' with { type: 'json' }
import stats from '../../../loadout-stats.json' with { type: 'json' }
import { weaponRules } from './ganyu.ts'
import type { WeaponRule, WeaponRank } from './schema.ts'
import { swords } from './swords.ts'
import { claymores } from './claymores.ts'
import { polearms } from './polearms.ts'
import { catalysts } from './catalysts.ts'
import { bows } from './bows.ts'

export interface WeaponConfig extends WeaponRule {
  id: number
  name: string
  weaponType: string
  passiveName: string
  maxRefinement: number
  ranks: WeaponRank[]
  ganyu?: typeof weaponRules[number]
}

const rules: Record<number, WeaponRule> = { ...swords, ...claymores, ...polearms, ...catalysts, ...bows }
const equipment: Record<string, Pick<WeaponConfig, 'passiveName' | 'maxRefinement' | 'ranks'>> = stats.equipment

// Join by stable weapon ID. The source archives own all numerical refinements.
export const weaponConfigs: Record<number, WeaponConfig> = Object.fromEntries(
  catalog.entries.filter(entry => entry.kind === 'weapons' && !entry.hidden).map(entry => {
    const id = Number(entry.id)
    const source = equipment[id], rule = rules[id]
    if (!rule || !source) throw new Error('缺少武器配置 ' + id)
    const { passiveName, maxRefinement, ranks } = source
    return [id, {
      id, name: entry.name, weaponType: entry.weaponType, passiveName, maxRefinement, ranks,
      ...rule, ganyu: weaponRules[id],
    }]
  }),
)
