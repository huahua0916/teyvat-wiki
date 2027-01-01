import type { Stellar } from '../contract.ts'

// Direct talent hits only. Use character.key so a different traveler element
// never unlocks a Stellar weapon passive or set bonus.
const conduct: Stellar[] = ['starSuperconduct']
const swirl: Stellar[] = ['starSwirl']
const both: Stellar[] = [...conduct, ...swirl]
export const stellarByActor: Record<string, Stellar[]> = {
  '10000005-冰': both,
  '10000007-冰': both,
  10000035: conduct,
  10000058: conduct,
  10000071: conduct,
  10000086: conduct,
  10000109: swirl,
  10000133: both,
  10000136: conduct,
  10000143: swirl,
  10000147: conduct,
  10000149: both,
  10000150: both,
}

// These characters change an incoming aura reaction even before they enter
// Radiance. A converted reaction cannot also deal ordinary Superconduct or
// Cryo Swirl damage. Contributions from teammates are outside solo trials.
const converters: Record<string, Stellar[]> = {
  '10000005-冰': both, '10000007-冰': both, 10000133: both, 10000136: conduct,
  10000143: swirl, 10000147: conduct, 10000149: both, 10000150: both,
}
export function convertsStellar(key: string, type: Stellar): boolean {
  return !!converters[key]?.includes(type)
}

export function supportsStellar(key: string, type?: Stellar): boolean {
  const hits = stellarByActor[key]
  return !!hits && (!type || hits.includes(type))
}
