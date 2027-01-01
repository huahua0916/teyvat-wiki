import { weaponConfigs } from '../config/weapons/index.ts'
import { supportsLunar } from '../config/lunar.ts'
import { supportsStellar } from '../config/stellar.ts'
import { affected, canStudy, type Gear } from './shared.ts'

type WeaponContext = Pick<Gear, 'profile' | 'scene' | 'build'>

export function hasWeaponPreset({ profile, scene }: WeaponContext) {
  return !!scene.fullBuffs && profile.avatarKey !== 'ganyu'
}

export function lunarPassive({ profile, build }: Pick<Gear, 'profile' | 'build'>) {
  const lunar = weaponConfigs[build.weaponId]?.lunar
  if (lunar && supportsLunar(profile.character.id, lunar.type === 'all' ? undefined : lunar.type)) return lunar
}

export function stellarPassive({ profile, build }: Pick<Gear, 'profile' | 'build'>) {
  const stellar = weaponConfigs[build.weaponId]?.stellar
  if (stellar && supportsStellar(profile.character.key, stellar.type === 'all' ? undefined : stellar.type)) return stellar
}

// Filter controls that exclusively affect damage the wearer cannot deal.
// The legacy mode keeps its saved triggers, but still explains Moon Sign
// effects whose selectors are unavailable in both modes.
export function weaponExclusion(ctx: WeaponContext) {
  if (lunarPassive(ctx) || stellarPassive(ctx)) return
  const exclusion = weaponConfigs[ctx.build.weaponId]?.exclusion
  if (!hasWeaponPreset(ctx) && exclusion?.fields.length) return
  return exclusion?.unlessWitch && canStudy(ctx) ? undefined : exclusion
}

function presetContext({ profile, build, scene }: Gear) {
  const character = profile.character
  const { id } = profile.character
  const raiden = id === '10000052'
  const noelle = id === '10000034'
  const crimson = id === '10000047' && build.constellation >= 6 && scene.values['actor.crimson'] !== 0
  // These sword passives require an elemental *normal* hit. Don't use
  // the wearer's element alone or assume an infusion from a teammate.
  const value = (field:string, fallback=1) => scene.values['actor.' + field] ?? fallback
  const travelerNormal = character.variantElement === '风' && build.ascension >= 1 ||
    character.variantElement === '岩' && build.ascension >= 4 ||
    character.variantElement === '火' && build.constellation >= 6 && !!value('nightsoul')
  const elementalNormal = crimson || travelerNormal ||
    id === '10000002' && !!value('sprint') ||
    id === '10000032' && build.constellation >= 6 && !!value('inspire') && !scene.values.backstage ||
    id === '10000042' && build.ascension >= 1 && !value('stiletto',0) ||
    id === '10000066' || id === '10000078' && !!value('mirrors') ||
    id === '10000083' && build.constellation >= 6 && !!value('shadow') ||
    id === '10000089' && build.constellation >= 6 && !!value('center') ||
    id === '10000094' && build.ascension >= 1 && value('tailor') === 1 ||
    id === '10000098' || id === '10000103' && !!value('skates') ||
    id === '10000114' && !!value('seven') || id === '10000126' && !!value('moonShift') ||
    id === '10000143' && !!value('gale')
  const hasAura = (element: string) => affected(scene.aura, element)
  const dendroReaction = ['dendro', 'dendro_core', 'quicken'].includes(scene.aura)
  return { character, id, build, scene, raiden, noelle, elementalNormal, value, hasAura, dendroReaction }
}
export type PresetContext = ReturnType<typeof presetContext>

export function weaponDefaults(gear: Gear): Record<string, number> {
  const defaults = weaponConfigs[gear.build.weaponId]?.defaults
  // weaponConditions overlays saved values on this object. Never mutate the table.
  const values = typeof defaults === 'function' ? defaults(presetContext(gear)) : defaults
  return { ...values, ...lunarPassive(gear)?.defaults, ...stellarPassive(gear)?.defaults }
}
