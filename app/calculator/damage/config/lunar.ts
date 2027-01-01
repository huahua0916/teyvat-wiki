import type { Lunar } from '../contract.ts'

// Explicit Lunar talent damage. Ordinary aura reactions are resolved separately.
export const lunarByActor: Record<string, Lunar[]> = {
  '10000116': ['lunarCharged'],
  '10000119': ['lunarBloom'],
  '10000120': ['lunarCharged'],
  '10000122': ['lunarBloom'],
  '10000125': ['lunarCharged', 'lunarBloom', 'lunarCrystallize'],
  '10000126': ['lunarCrystallize'],
  '10000130': ['lunarCrystallize'],
}

export function supportsLunar(id: string, type?: Lunar): boolean {
  const attacks = lunarByActor[id]
  return !!attacks && (!type || attacks.includes(type))
}
