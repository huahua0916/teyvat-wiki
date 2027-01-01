import type { Build, Stat } from '../engine.ts'
import type { LoadoutProfile } from '../loadout.ts'
import type { PartyInput } from '../equipment-party.ts'

export type Element = 'cryo'|'pyro'|'hydro'|'electro'|'geo'|'anemo'|'dendro'|'physical'
export type Talent = 'normal'|'skill'|'burst'
export type Kind = Talent|'charged'|'plunge'|'extra'
export type Panel = Record<Stat, number>
export type Term = { stat: Stat|'baseAtk'|'flat', ratio: number }
export type Control = {
  key: string
  label: string
  max: number
  value: number
  min?: number
  unit?: string
  choices?: string[]
  hint?: string
  manual?: boolean
  limit?: number
  group?: 'actor'|'weapon'|'artifact'|'party'|'reaction'
  /** Actual contributions resolved for this build, before formatting. */
  basis?: string[]
  gains?: { stat: string; value: number; label?: string; cap?: number; basis?: string[]; gap?: string }[]
}
export type Modifier = {
  name: string
  bonus?: number
  flat?: number
  cr?: number
  cd?: number
  ignoreDef?: number
  defDown?: number
  shred?: number
  multiplier?: number
  reactionBonus?: number
  elevate?: number
  baseBonus?: number
}
export type Stellar = 'starSuperconduct'|'starSwirl'
export type Lunar = 'lunarCharged'|'lunarBloom'|'lunarCrystallize'
export type Hit = {
  stellar?: Stellar
  lunar?: Lunar
  id: string
  label: string
  group: Talent|'extra'
  kind: Kind
  /** Original attack input when a stance changes the damage bonus category. */
  actionKind?: Kind
  element: Element
  terms: Term[]
  /** Archive suffix, e.g. a single die projectile from a volley of three. */
  talentRepeat?: number
  /** An explicit total coefficient supplied by the talent, without reactions. */
  talentTotal?: boolean
  /** First parameter of a multi-coefficient row. Keeps sibling hits in one form. */
  sequence?: string
  main?: boolean
  note?: string
  modifiers?: Modifier[]
  forceCrit?: boolean
  noCrit?: boolean
  ignoreBonus?: boolean
  ignoreDefense?: boolean
  noReaction?: boolean
}
export type Scene = PartyInput & {
  /** Use the representative character's ordinary combat defaults for unset conditions. */
  fullBuffs?: boolean
  values: Record<string,number>
  aura: string
  auras?: Record<string,string>
  level: number
  resistance: Record<Element,number>
  immune: Partial<Record<Element,boolean>>
  counts: Record<string,number>
  reactions: Record<string,number>
}
export interface Context {
  profile: LoadoutProfile
  build: Build
  scene: Scene
  panel: Panel
  base: Panel
  convertedEm?: number
}
export type Rules = {
  hits: Hit[]
  controls: Control[]
  notes: string[]
  // Direct panel deltas from active combat conditions, in internal units.
  changes?: {name: string, bonuses: Partial<Panel>}[]
  /** Last completed interval's Cryo/Electro applications inside the field. */
  polestar?: number
  reactionFlat?: Record<string,number>
  reactionBonus?: Record<string, number>
  reactionCrit?: Record<string, {cr:number, cd:number}>
  shred?: Partial<Record<Element,number>>
  extraModifiers?: Modifier[]
  defenseDown?: number
}
