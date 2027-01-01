import { pilotConfigs } from './config/pilots/index.ts'
import { boostLevels } from './config/pilots/shared.ts'
import { talentConfigs } from './config/talents/index.ts'
import { beforeWeapon, resolvePilot } from './special/pilots/runtime.ts'
import type { Context, Rules } from './contract.ts'

// The caller applies these only to old saves. Trial and showcase talent
// levels already include constellation bonuses.
export function talentBoosts(key: string, constellation: number) {
  return boostLevels(talentConfigs[key]?.boosts ?? [], constellation)
}

export function preConversionChanges(
  profile: Context['profile'], build: Context['build'], scene: Context['scene'],
): NonNullable<Rules['changes']> {
  const config = pilotConfigs[profile.character.key]
  return config ? beforeWeapon(config, { profile, build, scene }) : []
}

export function characterRules(ctx: Context): Rules {
  const config = pilotConfigs[ctx.profile.character.key]
  if (!config || ctx.profile.avatarKey === 'ganyu') throw new Error('该角色尚未注册通用伤害规则。')
  return resolvePilot(ctx, config)
}
