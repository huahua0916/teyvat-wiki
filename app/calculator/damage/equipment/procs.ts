import { weaponConfigs } from '../config/weapons/index.ts'
import { affected, type Gear } from './shared.ts'

export function weaponRank({ weaponId, refinement }: Gear['build']) {
  return weaponConfigs[weaponId]?.ranks[refinement - 1]
}

// A proc is a separate hit, not a bonus to its triggering attack.
export function weaponProc({ profile, build, scene, rules }: Gear, values: Record<string, number>) {
  const config = weaponConfigs[build.weaponId]
  const proc = config?.proc, rank = weaponRank(build)
  if (!config || !proc || !rank || proc.when && !proc.when({ character: profile.character, scene, values })) return
  const percent = 'percent' in proc ? proc.percent
    : rank.values[(proc.cryoParam && affected(scene.aura, 'cryo') ? proc.cryoParam : proc.param) - 1]!
  rules.hits.push({
    id: 'weapon.' + config.id, group: 'extra', kind: 'extra', element: 'physical',
    label: config.name + ' · ' + config.passiveName, terms: [{ stat: proc.stat ?? 'atk', ratio: percent / 100 }],
    forceCrit: !!proc.forceCrit, noReaction: true,
    note: '按已触发的单次命中计算，未折算触发概率。' + rank.description,
  })
}
