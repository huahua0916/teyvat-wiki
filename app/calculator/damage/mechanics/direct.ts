import type { Lunar, Stellar } from '../contract.ts'

// Direct talent damage only. The shared reaction of the party is a separate
// event and is not counted again as a second damage source.
export function directReaction<T extends Lunar | Stellar>(
  reaction: T, coefficient: number, em: number, baseBonus: number, reactionBonus: number, elevate: number,
) {
  const mastery = Math.max(0, em)
  const scaling = 1 + 6 * mastery / (2000 + mastery) + reactionBonus
  return { reaction, coefficient, scaling, baseBonus, elevate, factor: coefficient * (1 + baseBonus) * scaling }
}

// https://keqingmains.com/misc/stellar/ (Polestar Field table, Damage Formulas)
// https://meropide.cn/chs/reference/伤害公式/ (星烁基础系数, 直伤星烁伤害)
// https://wiki.biligame.com/ys/元素反应 (星超导, 星扩散)
export const polestarLimit = 12
// An active field with no applications still grants ordinary elemental DMG.
// A missing field has neither that bonus nor an enhanced reaction coefficient.
export function polestarEffect(stacks: number | undefined) {
  const applications = Math.min(polestarLimit, Math.max(0, Math.trunc(stacks ?? 0)))
  const coefficient = applications ? (140 + 5 * applications) / 100 : 1
  const bonus = stacks == null ? 0 : applications ? (28 + applications) / 100 : .20
  return { applications, coefficient, bonus }
}

export function directStellar(
  reaction: Stellar, stacks: number | undefined, em: number, baseBonus: number,
  reactionBonus: number, elevate: number, talentMultiplier: number,
) {
  const { applications, coefficient: conduct } = polestarEffect(stacks)
  const coefficient = reaction === 'starSuperconduct' ? conduct : 1
  const result = directReaction(reaction, coefficient, em, baseBonus, reactionBonus, elevate)
  return { ...result, applications, talentMultiplier, factor: result.factor * talentMultiplier }
}
