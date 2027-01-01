import type { PassiveContext } from '../../../weapon-passive.ts'
import type { Stat } from '../../../engine.ts'
import type { Gear } from '../../equipment/shared.ts'
import type { PresetContext } from '../../equipment/weapon-defaults.ts'
import type { Lunar, Stellar } from '../../contract.ts'

export type WeaponRank = { description: string, values: number[] }
export type WeaponPartyRule = 'sameOther' | 'cryoElectro' | 'liyue' | 'hydro' | 'elements' |
  'totalEnergy' | 'moon' | 'magicHand' | 'vulture' | 'chain'

type Trigger = {
  character: Gear['profile']['character']
  scene: Gear['scene']
  values: Record<string, number>
}

// Parameter references are one-based, in the same order as the weapon's
// original refinement description. Only fixed, non-scaling hits use percent.
type Proc = ({ param: number; cryoParam?: number } | { percent: number }) & {
  stat?: 'atk' | 'hp'
  forceCrit?: boolean
  when?: (trigger: Trigger) => boolean
}

type Values = Record<string, number>
export interface WeaponRule {
  /** Resolve modes before stacks. A stat may belong to one trigger even
   * when a second trigger changes its strength. Label external effects separately. */
  display?: { mode?: string; statOwner?: Partial<Record<Stat, string>>; external?: string }
  convertsEm?: boolean
  // Read legacy loadout values only when their original source still applies.
  accountKey?: (actorId: string) => 'support' | 'platform' | undefined
  restore?: (saved: Values) => Values
  hpCheck?: (hp: number, rank: WeaponRank) => Values
  weakspot?: { actorControl: string; secondCharge: string[] }
  independentShield?: boolean
  clearInNeutral?: boolean
  otherStat?: 'element' | 'atkPct'
  inactive?: 'utility' | 'noPassive'
  defaults?: Values | ((ctx: PresetContext) => Values)
  hints?: Record<string, string>
  exclusion?: { fields: string[], note: string, unlessWitch?: boolean }
  party?: WeaponPartyRule
  lunar?: { type: Lunar | 'all'; defaults?: Values }
  stellar?: { type: Stellar | 'all'; defaults?: Values; hide?: string[]; fieldHint?: string }
  aura?: string[]
  shieldHint?: string
  fieldHint?: string
  clearOnExit?: string[]
  proc?: Proc
  apply?: (ctx: PassiveContext) => void
}
