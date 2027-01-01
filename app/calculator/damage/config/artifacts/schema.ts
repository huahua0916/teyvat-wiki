import type { Stat } from '../../../engine.ts'
import type { PanelCondition } from '../../../panel-conditions.ts'
import type { ArtifactEffect } from '../../../special-bonuses.ts'
import type { Control, Element, Kind, Panel } from '../../contract.ts'
import type { Gear } from '../../equipment/shared.ts'
import type { elementNames } from '../../scene.ts'

export interface ArtifactPreset {
  gear: Gear
  character: Gear['profile']['character']
  scene: Gear['scene']
  id: string
}

type Values = Record<string, number>
export interface ArtifactContext extends Pick<ArtifactPreset, 'gear' | 'character' | 'scene'>, Pick<Gear, 'build' | 'rules' | 'effects'> {
  name: string
  title: string
  gains: NonNullable<Control['gains']>
  backstage: boolean
  defaults: Values
  saved?: PanelCondition
  field(key: string, label: string, max?: number, options?: Partial<Control>, fallback?: number): number
  layers(label: string, max: number): number
  element(label: string): Element | undefined
  bonus(amount: number, kinds?: Kind[]): void
  add(stat: Stat, amount: number): void
  elementNames: typeof elementNames
}

interface PanelContext {
  set: string
  name: string
  field(key: string, label: string, name: string, options: Partial<PanelCondition>, max?: number): PanelCondition
}

interface Bonus {
  keys: ArtifactEffect[]
  value: number | ((panel: Panel) => number)
  weapons?: string[]
}

export interface ArtifactRule {
  // Panel stats use ratios. Special bonuses and other stats are percentage points.
  stat?: [Stat, number]
  other?: [string, number]
  partyResistance?: number
  twoBonus?: Bonus[]
  fourBonus?: Bonus[]
  panel?: (ctx: PanelContext) => void
  overridePanel?: boolean
  defaults?: Values | ((ctx: ArtifactPreset) => Values)
  hints?: Record<string, string>
  controlElement?: Element
  shieldHint?: string
  fieldHint?: string
  twoFieldHint?: (gear: Pick<Gear, 'profile' | 'build'>) => string | undefined
  lunarFieldHint?: string
  highHint?: string
  superconductHint?: string
  applyTwo?: (ctx: ArtifactContext) => void
  apply?: (ctx: ArtifactContext) => void
}
