import type { Hit, Rules } from '../contract.ts'
import type { LoadoutProfile } from '../../loadout.ts'

// Shatter is a property of the attack, not the elemental damage type or
// which passive boosts its damage. A claymore's remote hits can be non-blunt.
// https://library.keqingmains.com/combat-mechanics/elemental-effects/transformative-reactions
// https://github.com/genshinsim/gcsim/tree/main/internal/characters
type Strike = (hit: Hit, rules: Rules) => boolean | undefined
const overrides: Record<string, Strike> = {
  // Razor's press and the wolf's coordinated strikes are slashes. The hold
  // and initial burst cast remain blunt.
  10000020: hit => hit.id === 'skill.1' || hit.id.startsWith('burst.wolf') ? false : undefined,
  10000024: hit => hit.group === 'burst' ? false : undefined, // 北斗 · 斫雷与闪雷
  // Klee's bouncing bomb and its later mines have different strike types.
  10000029: hit => hit.group === 'normal' || hit.id === 'skill.1',
  // Yanfei's A4 is bonus damage classified as charged, not a Scarlet Seal.
  10000048: hit => hit.id === 'skill.1' || hit.id === 'burst.1' ||
    hit.kind === 'charged' && hit.id !== 'normal.eye',
  10000101: hit => hit.group === 'skill' ? false : undefined, // 基尼奇 · 环绕射击与迴猎贯鳞炮
  10000106: (hit, rules) => {
    if (hit.id === 'skill.1') return rules.controls.find(c => c.key === 'actor.armament')?.value === 2
    if (hit.id === 'skill.2' || hit.id === 'skill.flare') return false // 玛薇卡 · 焚曜之环
  },
  10000121: hit => hit.group === 'burst' ? false : undefined, // 爱诺 · 水弹
}

export function isBlunt(character: LoadoutProfile['character'], hit: Hit, rules: Rules) {
  if (hit.kind === 'plunge') return true
  if (hit.group === 'extra') return false
  return overrides[character.key]?.(hit, rules) ?? (character.weaponType === '双手剑' && hit.kind !== 'extra')
}
