import type { loadoutPanel } from '../../loadout.ts'
import type { equipmentRules } from '../equipment.ts'
import type { Context, Control, Talent } from '../contract.ts'

/** Separate from a damage hit. Percentages use display units (15 for 15%). */
export type SupportRow = {
  id: string
  label: string
  group: Talent | 'extra'
  action?: 'normal' | 'charged' | 'plunge'
  kind: 'heal' | 'shield' | 'buff' | 'energy' | 'reduction'
  value: number
  unit?: '%' | '点' | '秒' | '层' | '次'
  main?: boolean
  note: string
}

export interface SupportContext extends Context {
  key: string
  controls: Control[]
  effects: ReturnType<typeof loadoutPanel>['effects']
  weaponSource?: ReturnType<typeof equipmentRules>['weaponSource']
  healBonus: number
  incoming: number
  shieldBonus: number
  param(group: Talent, n: number): number
  value(key: string, fallback?: number): number
  field(control: Control): number
}
