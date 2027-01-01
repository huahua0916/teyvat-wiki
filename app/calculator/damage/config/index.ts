import { characterConfigs } from './characters/index.ts'
import { pilotConfigs } from './pilots/index.ts'
import { GANYU_ID } from '../../../domain/my-characters.ts'
import type { CharacterConfig } from './schema.ts'
import type { Profile } from '../special/pilots/runtime.ts'

export type Entry =
  | { engine:'ganyu'|'pilot', spec:Profile }
  | { engine:'configured', spec:CharacterConfig }

export const damageConfigs:Readonly<Record<string,Entry>> = Object.freeze(Object.fromEntries([
  ...Object.entries(pilotConfigs).map(([key,spec])=>[key,{engine:key===GANYU_ID?'ganyu':'pilot',spec}] as const),
  ...Object.entries(characterConfigs).map(([key,spec])=>[key,{engine:'configured',spec}] as const),
]))
export { weaponConfigs } from './weapons/index.ts'
export { artifactConfigs } from './artifacts/index.ts'
export { talentConfigs } from './talents/index.ts'
export { attributeConfigs, travelerResonances } from './attributes.ts'
export { specialConfigs } from './special.ts'
