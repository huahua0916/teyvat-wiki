import { partyElementTypes } from '../../equipment-party.ts'

export const witchCharacters = new Set([
  '10000020', '10000022', '10000029', '10000031', '10000038', '10000041', '10000043',
  '10000123', '10000128', '10000129', '10000131', '10000132',
])

// Trial defaults describe permanent progress only. They never create a teammate,
// activate a resonance, or overwrite an explicit choice in a saved build.
export function progressDefaults(avatarKey: string): Record<string, number> {
  if (witchCharacters.has(avatarKey)) return { witch: 1 }
  if (/^1000000[57]-/.test(avatarKey)) {
    return { travelerUnlocked: 1, ...Object.fromEntries(partyElementTypes.map(el => ['visited' + el, 1])) }
  }
  return {}
}
