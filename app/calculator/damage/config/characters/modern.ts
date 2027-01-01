import type { RuleBook } from '../schema.ts'
import { natlan } from './natlan.ts'
import { lateNatlan } from './late-natlan.ts'
import { nodKrai } from './nod-krai.ts'
import { lateNodKrai } from './late-nod-krai.ts'
import { stellar } from './stellar.ts'

export const modern:RuleBook = {
  ...natlan,
  ...lateNatlan,
  ...nodKrai,
  ...lateNodKrai,
  ...stellar,
}
