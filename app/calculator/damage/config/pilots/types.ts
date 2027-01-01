import type { Control, Element, Hit, Talent, Term } from '../../contract.ts'

/** A named predicate is only needed if rank alone is insufficient. */
export type Requirement = {
  constellation?: number
  ascension?: number
  when?: string
}

export type ControlSpec = Control & Requirement & {
  /** Resolve on each trial before handing plain text to the UI. */
  hintAt?: (constellation: number, ascension?: number) => string
  /** Default used in a full-buff trial. Explicit zeroes always win. */
  full?: number
  /** Keep shared comparisons independent of the first build's talent level. */
  compareHint?: string
}

export type TermSpec = {
  stat: Term['stat']
  talent?: Talent
  param?: number
  ratio?: number
  factor?: number
}

export type HitSpec = Omit<Hit, 'terms' | 'modifiers'> & Requirement & {
  group: Talent
  terms: TermSpec[]
}

export type EffectSpec = Requirement & {
  name: string
  type: string
  control?: string
  target?: string
  stat?: string
  amount?: number
  offset?: number
  talent?: Talent
  param?: number
  cap?: number
}

export type PilotConfig = {
  key: string
  name: string
  element: Element
  boosts: readonly { constellation: number; talent: Talent; levels: number }[]
  controls: ControlSpec[]
  hits: HitSpec[]
  effects: EffectSpec[]
}
