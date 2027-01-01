import type { Build } from '../../engine.ts'
import type { LoadoutProfile } from '../../loadout.ts'
import type { Control, Hit, Modifier, Panel, Rules, Scene } from '../contract.ts'
import { witchCharacters } from '../config/unlocks.ts'

export type Gear = {
  profile: LoadoutProfile
  build: Build
  scene: Scene
  rules: Rules & Required<Pick<Rules, 'reactionBonus' | 'shred'>>
  effects: ((hit: Hit, panel: Panel) => Modifier | undefined)[]
}

export function reaction({ rules }: Gear, names: string[], amount: number) {
  if (!amount) return
  for (const key of names) rules.reactionBonus[key] = (rules.reactionBonus[key] ?? 0) + amount
}

export function input({ rules, scene }: Gear, group: Control['group'], key: string, label: string,
  max = 1, fallback = 0, options: Partial<Control> = {}) {
  const raw = scene.values[key] ?? fallback
  const value = Math.max(options.min ?? 0, Math.min(max, options.limit ?? max, Number.isFinite(raw) ? Math.trunc(raw) : 0))
  rules.controls.push({ group, key, label, value, max, ...options })
  return value
}

export function canStudy(gear: Pick<Gear, 'profile'>) {
  return witchCharacters.has(gear.profile.character.id)
}
export function hasNightsoul({ profile: { character: c } }: Pick<Gear, 'profile'>) {
  return (['10000005', '10000007'].includes(c.id) && c.element === '火')
    || (c.id >= '10000100' && c.id <= '10000107') || ['10000110', '10000111', '10000113'].includes(c.id)
}

// Defaults describe the current rotation. A manual equipment setting remains
// independent, e.g. an earlier Nightsoul expenditure can still be within 6 s.
export function nightsoulActive(gear: Gear) {
  if (!hasNightsoul(gear)) return false
  const { character } = gear.profile
  const values = gear.scene.values
  switch (character.id) {
    case '10000005': case '10000007': return gear.build.constellation < 1 || values['actor.nightsoul'] !== 0
    case '10000103': return values['actor.skates'] !== 0
    case '10000105': return gear.build.ascension >= 1 && (values['actor.soul'] ?? 40) >= 10
    case '10000106': return values['actor.armament'] !== 0
    case '10000107': return gear.build.constellation >= 6 || values['actor.soul'] !== 0
    case '10000110': return values['actor.soul'] !== 0
    case '10000111': return values['actor.passion'] !== 0
    default: return true
  }
}

export function affected(aura: string, element: string) {
  return aura === element || (aura === 'burning' && element === 'pyro')
    || (aura.startsWith('frozen') && element === 'cryo')
    || (aura === 'frozen_hydro' && element === 'hydro')
    || (aura === 'electro_charged' && (element === 'hydro' || element === 'electro'))
}
