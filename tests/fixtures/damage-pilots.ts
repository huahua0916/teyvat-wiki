import { artifactMainValue } from '../../app/domain/artifact-rolls.ts'
import values from '../../app/domain/artifact-values.json' with { type: 'json' }
import type { Artifact, Build, Stat } from '../../app/calculator/engine.ts'
import { loadoutProfile, newLoadout } from '../../app/calculator/loadout.ts'

type Substat = keyof typeof values.sub[5]
type Preview = {
  weapons: [number, number]
  set: string
  mains: [Stat, Stat, Stat]
  scaling: Substat
}

// Each pair changes only the weapon. The goblet is the off-set piece.
const previews = new Map<string, Preview>([
  ['10000037', { weapons: [15502, 15406], set: 'wanderer', mains: ['atkPct', 'cryo', 'cr'], scaling: 'atkPct' }],
  ['10000016', { weapons: [12502, 12409], set: '15006', mains: ['atkPct', 'pyro', 'cd'], scaling: 'atkPct' }],
  ['10000060', { weapons: [15508, 15401], set: 'emblem', mains: ['hpPct', 'hydro', 'cr'], scaling: 'hpPct' }],
  ['10000034', { weapons: [12510, 12407], set: '15021', mains: ['defPct', 'geo', 'cr'], scaling: 'defPct' }],
  ['10000073', { weapons: [14511, 14403], set: '15025', mains: ['em', 'dendro', 'cr'], scaling: 'em' }],
  ['10000052', { weapons: [13509, 13415], set: 'emblem', mains: ['er', 'electro', 'cr'], scaling: 'atkPct' }],
  ['10000047', { weapons: [11503, 11407], set: '15002', mains: ['em', 'em', 'em'], scaling: 'em' }],
  ['10000046', { weapons: [13501, 13401], set: '15006', mains: ['hpPct', 'pyro', 'cr'], scaling: 'hpPct' }],
])

// Indices into the same four roll tiers used by the artifact editor.
// Each +20 piece has eight or nine rolls including the starting stats.
const rolls = [
  [[1, 2, 3], [2, 1], [1, 2], [2]],
  [[2, 2], [2, 1, 3], [2, 1], [1, 2]],
  [[1, 2], [2, 2], [2, 3], [2, 1]],
  [[2, 3], [1, 2, 2], [1], [1, 2]],
  [[2, 1, 3], [2, 2], [1, 2], [3]],
]

function artifacts({ set, mains, scaling }: Preview): Artifact[] {
  const stats: Stat[] = ['hp', 'atk', ...mains]
  const priorities = new Set<Substat>(['cr', 'cd', scaling, 'er', 'em', 'atkPct'])
  return stats.map((main, slot) => ({
    set: slot === 3 ? 'gladiator' : set, rarity: 5, level: 20,
    main: { stat: main, value: artifactMainValue(5, 20, main) },
    subs: [...priorities].filter(stat => stat !== main).slice(0, 4).map((stat, index) => {
      const tiers = rolls[slot]![index]!
      const value = tiers.reduce((sum, tier) => sum + values.sub[5][stat][tier]!, 0) / 100
      return { stat, value, precision: 'resolved', upgrades: tiers.length - 1 }
    }),
  }))
}

export function previewBuilds(avatar: string): Build[] {
  const preview = previews.get(avatar)
  if (!preview) return []
  const profile = loadoutProfile(avatar, 'calculator')
  return preview.weapons.map(weaponId => ({
    ...newLoadout(profile),
    name: profile.weaponById.get(weaponId)!.name,
    weaponId,
    artifacts: artifacts(preview),
  }))
}
