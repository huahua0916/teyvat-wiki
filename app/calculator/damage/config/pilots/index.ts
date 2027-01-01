import { ganyu } from './ganyu.ts'
import { diluc } from './diluc.ts'
import { yelan } from './yelan.ts'
import { noelle } from './noelle.ts'
import { nahida } from './nahida.ts'
import { raiden } from './raiden.ts'
import { kazuha } from './kazuha.ts'
import { hutao } from './hutao.ts'
import type { Profile } from '../../special/pilots/runtime.ts'

// The registry is also imported by the validation and workbook exporters.
// Its keys match archive entries, including Ganyu's original character ID.
const pilots = [ganyu, diluc, yelan, noelle, nahida, raiden, kazuha, hutao]
// Numeric string keys are reordered by Object.keys. Preserve the preview tabs.
export const pilotOrder = pilots.map(config=>config.key)
export const pilotConfigs: Readonly<Record<string, Profile>> = Object.freeze(Object.fromEntries(
  pilots.map(config => [config.key, config]),
))
