import { characterConfigs } from './config/characters/index.ts'
import { beforeEquipment } from './mechanics/resolve.ts'
import { attributeConfigs, travelerResonances } from './config/attributes.ts'
import { weaponConfigs } from './config/weapons/index.ts'
import { setCounts, sets, statLabels, type Build, type Stat } from '../engine.ts'
import { equipmentParty, loadoutMoonSign, soloParty, type PartyInput } from '../equipment-party.ts'
import { loadoutPanel, type LoadoutProfile } from '../loadout.ts'
import type { Control, Hit, Modifier, Panel, Scene } from './contract.ts'
import { preConversionChanges } from './characters.ts'
import { bindArtifacts, artifactConditions } from './equipment/artifacts.ts'
import { canStudy, input, type Gear } from './equipment/shared.ts'
import { aimedHits, bindWeapon, weaponConditions } from './equipment/weapons.ts'
import { weaponPartyFor } from './equipment/weapon-party.ts'
import { equipmentHint } from './equipment/hints.ts'

function partyConditions(gear: Gear) {
  const { profile: { character }, scene } = gear
  const source = scene.teamEnabled === false ? soloParty(scene) : scene
  const party = equipmentParty(source, character.element)
  const traits = { ...source.partyTraits }
  function field(key: string, name: string, max: number, min = 0) {
    if (max > min) traits[key] = input(gear, 'party', 'party.' + key, name, max, traits[key], { min })
  }
  const attrs = attributeConfigs[character.id]
  if (attrs?.fontaineAt && gear.build.ascension >= attrs.fontaineAt) field('fontaine', '枫丹队友人数', party.count)
  if (attrs?.traveler) {
    traits.travelerUnlocked = input(gear, 'party', 'party.travelerUnlocked', '已完成「空月之歌」第八幕', 1,
      traits.travelerUnlocked, { hint: '解锁特殊重击与历次共鸣加成，已计入当前元素' })
    if (traits.travelerUnlocked) {
      for (const [el, { hint }] of Object.entries(travelerResonances)) {
        if (el === character.element) continue
        const key = 'visited' + el
        traits[key] = input(gear, 'party', 'party.' + key, '曾与' + el + '元素共鸣', 1,
          traits[key], { hint })
      }
    }
  }
  const needs = characterConfigs[character.key]?.party
  if (needs?.moon) {
    const { min, max } = loadoutMoonSign(character.id, party)
    if (max === min) traits.moon = min
    else field('moon', '队伍月兆等级（含自身）', max, min)
  }
  if (needs?.witch && canStudy(gear)) {
    field('witch', '已完成魔女的课业', 1)
    if (traits.witch && party.count) {
      traits.witchAlly = input(gear, 'party', 'party.witchAlly', '队友中有其他魔导角色', 1, traits.witchAlly,
        {hint:'与另一名已完成课业的魔导角色组队，激活魔导·秘仪'})
    } else traits.witchAlly = 0
  }
  // Even without teammates, Yelan's ascension passive still counts the wearer.
  return { teamEnabled: true, partyElements: source.partyElements, partyTraits: traits } satisfies PartyInput
}

export function equipmentRules(profile: LoadoutProfile, source: Build, scene: Scene, substats: Partial<Panel> = {}) {
  const build = { ...source }
  const gear: Gear = {
    profile, build, scene, effects: [],
    rules: { hits: [], controls: [], notes: [], reactionBonus: {}, shred: {} },
  }
  const counts = setCounts(build)
  const party = partyConditions(gear)
  const config = weaponConditions(gear)
  const artifactStats = artifactConditions(gear, counts)
  const spec = characterConfigs[profile.character.key]
  // UI fields for team composition are clamped per build. Never reuse
  // invalid raw counts after removing teammates or switching characters.
  const actorScene = spec ? {...scene,partyTraits:party.partyTraits,values:{...scene.values}} : scene
  if (spec) for (const key of ['moon','witch','witchAlly']) delete actorScene.values['party.'+key]
  const inputs = preConversionChanges(profile, build, scene)
  if (Object.keys(artifactStats).length) {
    const set = sets.find(s => (counts[s.id] ?? 0) >= 4)!
    inputs.push({ name: set.name + ' 4件', bonuses: artifactStats })
  }
  const additions: Partial<Panel> = {}
  for (const { bonuses } of inputs) {
    for (const stat of Object.keys(bonuses) as Stat[]) additions[stat] = (additions[stat] ?? 0) + bonuses[stat]!
  }
  for (const stat of Object.keys(substats) as Stat[]) {
    if (!Object.hasOwn(statLabels, stat) || !Number.isFinite(substats[stat])) continue
    additions[stat] = (additions[stat] ?? 0) + substats[stat]! / (statLabels[stat].includes('%') ? 100 : 1)
  }
  const { counts: weaponParty, controls: partyControls } = weaponPartyFor(gear)
  let earlyGains: ReturnType<typeof beforeEquipment>['gains'] | undefined
  const { panel, base, passive, weaponInput, effects } = loadoutPanel(profile, build, party, {
    additions, weaponParty,
    beforeWeapon:spec ? (base,panel) => {
      const early = beforeEquipment(spec,{profile,build,scene:actorScene},base,panel)
      gear.rules.polestar = early.polestar
      earlyGains = early.gains
      return early
    } : undefined,
  })
  for (const input of inputs) effects.push({ ...input, other: {}, team: false })
  bindWeapon(gear, passive, config)
  gear.rules.controls.push(...partyControls)
  bindArtifacts(gear, counts, panel)
  for (const control of gear.rules.controls) {
    const hint = equipmentHint(control.key)
    if (hint) control.hint ??= hint
  }

  // Flat additions such as Redhorn's use the damage-time attributes.
  function modifiers(hit: Hit, current: Panel) {
    const result: Modifier[] = []
    if (hit.ignoreBonus && hit.noCrit) return result
    for (const effect of gear.effects) {
      const change = effect(hit, current)
      if (change) result.push(change)
    }
    return result
  }
  // Key of Khaj-Nisut grants EM in proportion to HP. It still affects damage
  // and reactions but cannot be converted again by Kazuha's team bonus.
  const convertedEm = weaponConfigs[build.weaponId]?.convertsEm ? passive.bonuses.em ?? 0 : 0
  const weaponSource = {
    input: weaponInput!, bonuses: passive.bonuses, damage: passive.damage,
    conversionStats: passive.conversionStats,
    conditions: build.weaponConditions,
  }
  function withWeaponHits(hits: Hit[], controls: Control[]) {
    return [...aimedHits(hits, controls, profile.character.id, config), ...gear.rules.hits]
  }
  return { panel, base, effects, actorScene, earlyGains, rules: gear.rules, modifiers, convertedEm, weaponSource, withWeaponHits }
}
