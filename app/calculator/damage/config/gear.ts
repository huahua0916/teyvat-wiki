import type { Build, Enemy, Stat, DamageTrial } from '../../engine.ts'

export interface GearControl {
  key: string;
  label: string;
  max: number;
  note?: string;
  options?: string[];
  default?: number;
}
export interface Rule {
  note: string;
  controls: GearControl[];
}
export const toggle = (key: string, label: string, note?: string): GearControl => ({
  key,
  label,
  max: 1,
  note,
});
export const stacks = (
  key: string,
  label: string,
  max: number,
  note?: string,
): GearControl => ({ key, label, max, note });
export const rule = (note: string, ...controls: GearControl[]): Rule => ({
  note,
  controls,
});

export interface GanyuGearContext {
  result: {
    stats: Partial<Record<Stat, number>>
    all: number
    elemental: number
    normal: number
    charged: number
    plunge: number
    skill: number
    burst: number
    targetCR: number
    cryoCR: number
    chargedCR: number
    burstCR: number
    melt: number
    superconduct: number
    flat: number
    normalAtkFlat: number
  }
  add: (stat: Stat, value: number) => void
  v: (key: string) => number
  canSelfHeal: (build: Build) => boolean
  b: Build
  e: Enemy
  r: number
  scale: number
}

export type GanyuPartyContext = GanyuGearContext & {
  p: NonNullable<Build['equipmentParty']>
  triggers: Record<string, number>
  bow?: DamageTrial['weaponParty']
}

export type GanyuProc = (
  id: string, name: string, ratio: number, note: string,
  extra?: { scaling?: "生命值" | "治疗量"; forceCrit?: boolean; clam?: boolean },
) => void

export interface GanyuHit {
  id: string
  c: Build['conditions']
  r: number
  isNormal: boolean
  isCharged: boolean
  isPlunge: boolean
  isBurst: boolean
  er: number
  em: number
  value(key: string): number
}

export interface GanyuBowEffects {
  selfHeal?: boolean
  hp?: (rank: number) => number
  arrow?: (hit: GanyuHit) => number
  bonus?: (hit: GanyuHit) => number
  flat?: (hit: GanyuHit) => number
  aura?: (pyro: boolean, hydro: boolean, rank: number) => number
  burstCR?: (build: Build, canSelfHeal: (build: Build) => boolean) => number | undefined
  proc?: (ctx: { proc: GanyuProc, c: Build['conditions'], r: number, scale: number }) => void
}

export interface GanyuSetEffects {
  selfHeal?: boolean
  panel?: [Stat, number]
  castAtk?: (state: Build['conditions']['current']) => number
  twoBurst?: number
  bonus?: (hit: GanyuHit) => number
  aura?: (pyro: boolean, electro: boolean) => number
  frozenCrit?: (frozen: boolean, cryo: boolean) => number
  superconductCrit?: number
  proc?: (proc: GanyuProc) => void
  two?: (ctx: GanyuGearContext) => void
  four?: (ctx: GanyuGearContext) => void
  team?: (ctx: GanyuPartyContext) => void
}
