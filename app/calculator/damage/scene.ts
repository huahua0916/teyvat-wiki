import { pilotOrder } from './config/pilots/index.ts'
import { progressDefaults } from './config/unlocks.ts'
import { elementSlots, type PartyInput } from '../equipment-party.ts'
import { defaultEnemy, type Build, type Enemy } from '../engine.ts'
import { GANYU_ID } from '../../domain/my-characters.ts'
import type { Scene } from './contract.ts'

export const pilotKeys = pilotOrder
export const isPilot = (key: string) => pilotKeys.includes(key)
export const attackLabels = { main:'主要攻击', normal:'普通攻击', skill:'元素战技', burst:'元素爆发', extra:'装备附伤' }
export const elementNames = { physical:'物理', pyro:'火', hydro:'水', electro:'雷', cryo:'冰', dendro:'草', geo:'岩', anemo:'风' }
export const auraNames: Record<string,string> = {
  none:'无附着', pyro:'火附着', hydro:'水附着', electro:'雷附着', cryo:'冰附着', frozen:'已冻结', dendro:'草附着',
  quicken:'原激化', burning:'燃烧中', electro_charged:'感电中', dendro_core:'草原核',
  frozen_hydro:'冻结 · 底层水', frozen_cryo:'冻结 · 底层冰',
}

export function createScene(snapshot: PartyInput & {enemy?:Partial<Enemy>, a?:Build} = {}): Scene {
  const enemy = { ...defaultEnemy(), ...snapshot.enemy }
  const build = snapshot.a
  const values: Scene['values'] = {}
  // An unbound scene is neutral for individual formula checks. In a trial,
  // resolve unset bonuses per equipped item, never from a different set.
  const fullBuffs = !!build?.avatarKey && build.avatarKey !== 'ganyu' && build.avatarKey !== GANYU_ID
  if (!fullBuffs) {
    if (build?.panelConditions?.low || build?.weaponTriggers?.enabled && build.weaponTriggers.values.low) values['actor.hp'] = 49
    if (build?.panelConditions?.eye) values['actor.eye'] = 1
  }
  if (enemy.superconductActive) values.superconduct = 1
  return {
    fullBuffs,
    partyElements:elementSlots(snapshot.partyElements),
    partyTraits:{...(fullBuffs ? progressDefaults(build!.avatarKey!) : {}), ...snapshot.partyTraits},
    teamEnabled:snapshot.teamEnabled ?? true, values, counts:{}, reactions:{},
    level:enemy.level, aura:Object.hasOwn(auraNames,enemy.aura) ? enemy.aura : 'none',
    resistance:{ physical:enemy.physicalRes, cryo:enemy.cryoRes, pyro:10, hydro:10, electro:10, anemo:10, geo:10, dendro:10 },
    immune:{cryo:enemy.cryoImmune},
  }
}
