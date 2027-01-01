import type { Talent } from '../../contract.ts'
import registry from './registry.json' with { type: 'json' }

export type TalentBoost = { constellation: number, talent: Talent, levels: number }
export type TalentRow = {
  label: string
  /** One-based source parameters in expression order, including repeated hits. */
  params: number[]
  kind: 'direct' | 'other' | 'modifier' | 'aggregate' | 'derived' | 'conversion' | 'reaction'
}
export type TalentConfig = {
  key: string
  name: string
  icons: Record<string,string>
  boosts: TalentBoost[]
  rows: Record<Talent, TalentRow[]>
}

// Generated alongside talents.json. Use the full character key so that the
// two travelers and each of their elements retain the correct constellation.
export const talentConfigs = registry as Record<string, TalentConfig>
