import { directReaction } from './direct.ts'
import type { Lunar } from '../contract.ts'

// Single-owner damage explicitly designated as Lunar by a talent.
// Separate from the shared, multi-owner reaction triggered by an aura.
// https://keqingmains.com/misc/lunar-reactions/
// https://github.com/Anyrainel/GenshinTools/blob/main/docs/DmgResearch.md#36-lunar-reactions--direct-single-ability
const factors = { lunarCharged:3, lunarBloom:1, lunarCrystallize:1.6 }
export function directLunar(reaction:Lunar, em:number, baseBonus:number, reactionBonus:number, elevate:number) {
  return directReaction(reaction,factors[reaction],em,baseBonus,reactionBonus,elevate)
}
