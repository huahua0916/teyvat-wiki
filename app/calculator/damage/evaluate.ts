import { isStoredBuild, type Build, type Stat } from '../engine.ts'
import { equipmentParty, soloParty } from '../equipment-party.ts'
import type { LoadoutProfile } from '../loadout.ts'
import { crystalShields } from './support/crystal.ts'
import { evaluateSupport } from './support/index.ts'
import { characterRules, talentBoosts } from './characters.ts'
import { damageConfigs } from './config/index.ts'
import { configuredRules } from './mechanics/resolve.ts'
import { equipmentRules } from './equipment.ts'
import { environmentControls } from './environment.ts'
import { aggregate, settle } from './settle.ts'
import { auraNames, elementNames } from './scene.ts'
import type { Context, Control, Element, Modifier, Panel, Rules, Scene, Talent } from './contract.ts'

type AuraPanel = Pick<Context, 'base' | 'panel'> & Pick<ReturnType<typeof prepare>, 'effects' | 'changes'>

export function effectiveBuild(profile:LoadoutProfile, source:Build):Build {
  if (source.talentMode === 'effective') return source
  const boost = talentBoosts(profile.character.key,source.constellation)
  const talents = { ...source.talents }
  for (const k of Object.keys(talents) as Talent[]) talents[k] += boost[k]
  return { ...source, talents, talentMode:'effective' }
}
function combine<K extends string>(a:Partial<Record<K,number>> = {}, b:Partial<Record<K,number>> = {}) {
  const result = {...a}
  for (const k of Object.keys(b) as K[]) result[k] = (result[k] ?? 0) + (b[k] ?? 0)
  return result
}

export function evaluate(profile:LoadoutProfile, source:Build, scene:Scene, substats:Partial<Panel> = {}) {
  if (profile.avatarKey === 'ganyu') throw new Error('甘雨请使用霜华矢专属计算。')
  if (!source.weaponId || !isStoredBuild(source,profile)) throw new Error('角色、武器或套装数据不匹配。')
  if (!Number.isInteger(scene.level) || scene.level < 1 || scene.level > 200 ||
      !Object.hasOwn(auraNames,scene.aura) || Object.keys(elementNames).some(key => {
        const value = scene.resistance[key as Element]
        return !Number.isFinite(value) || value < -100 || value > 1000
      })) throw new RangeError('敌人等级、抗性或元素状态无效。')
  const build = effectiveBuild(profile,source)
  // Two effects use the same strict enemy HP threshold. Translate the switch
  // for the numeric rules without saving a synthetic percentage in the trial.
  const above = scene.values['enemy.aboveHalf']
  const combat = above == null ? scene : { ...scene, values: { ...scene.values, 'enemy.hp': above ? 100 : 50 } }
  const main = prepare(profile,build,combat,substats)
  const variants = new Map([[scene.aura,main]])
  // Keep only the panel and its sources for the detail dialog, once per
  // alternate aura. The combat rules and resolver can be released after settlement.
  let auraPanels: Record<string, AuraPanel> | undefined
  const hits = main.rules.hits.map(hit => {
    const aura = scene.auras?.[hit.id] ?? scene.aura
    if (!Object.hasOwn(auraNames,aura)) throw new RangeError('该段的附着状态无效。')
    let variant = variants.get(aura)
    if (!variant) {
      variant = prepare(profile,build,{...combat,aura},substats)
      variants.set(aura,variant)
      const { ctx: { base, panel }, effects, changes } = variant
      auraPanels ??= {}
      auraPanels[aura] = { base, panel, effects, changes }
    }
    return variant.resolve(variant === main ? hit : variant.rules.hits.find(r=>r.id===hit.id) ?? hit)
  })
  const rows = aggregate(hits, profile.character.key, main.rules.controls, build.constellation)
  const reactionNotes: string[] = []
  if (hits.some(h => h.details.convertedLunar === 'lunarCharged'))
    reactionNotes.push('感电已转为月感电。单人试算只计天赋造成的月感电伤害，不计队伍雷暴云的雷击。')
  if (hits.some(h => h.details.convertedLunar === 'lunarCrystallize'))
    reactionNotes.push('水元素结晶已转为月结晶。单人试算只计天赋造成的月结晶伤害，不计队伍月笼的攻击。')
  const { support, shieldBonus } = evaluateSupport({ ...main.ctx, scene:main.actorScene }, main.rules.controls, main.effects, main.weaponSource)
  if (scene.aura !== 'none' || scene.auras) support.push(...crystalShields(rows,build.level,{panel:main.ctx.panel,shieldBonus,auraPanels}))
  return { ...main.ctx, scene, rows, support, shieldBonus, auraPanels, controls:main.rules.controls, reactionNotes, notes:[...main.rules.notes,...reactionNotes],
    changes:main.changes, effects:main.effects, weaponSource:main.weaponSource, resonance:main.resonance, pilot:main.pilot }
}

// A different pre-hit aura changes resonance and conditional equipment too.
// Share the prepared context for all hits with the same aura.
function prepare(profile:LoadoutProfile, build:Build, scene:Scene, substats:Partial<Panel>) {
  const gear = equipmentRules(profile,build,scene,substats)
  const panel = {...gear.panel}
  const ctx:Context = {build,profile,scene,panel,base:gear.base,convertedEm:gear.convertedEm}
  const entry = damageConfigs[profile.character.key]
  if (!entry || entry.engine === 'ganyu') throw new Error('角色伤害配置与计算入口不匹配。')
  const pilot = entry.engine === 'pilot'
  const actor = entry.engine === 'configured'
    ? configuredRules(entry.spec,{...ctx,scene:gear.actorScene}) : characterRules(ctx)
  if (gear.earlyGains?.size) for (const control of actor.controls) {
    const early = gear.earlyGains.get(control.key)
    if (early) control.gains = [...control.gains ?? [], ...early]
  }
  const changes = [...actor.changes ?? [], ...gear.rules.changes ?? []]
  for (const change of changes) {
    for (const k of Object.keys(change.bonuses) as Stat[]) panel[k] += change.bonuses[k]!
  }

  const controls = [...actor.controls,...gear.rules.controls]
  function control(key:string, label:string, max=1, value=0, group:Control['group']='actor', min=0) {
    if (!controls.some(c => c.key === key)) {
      controls.push({key,label,group,max,value:scene.values[key] ?? value,min,unit:max === 100 ? '%' : ''})
    }
  }
  const resonance = equipmentParty(scene.teamEnabled === false ? soloParty(scene) : scene,profile.character.element).resonance
  const geo = resonance.effects.some(r => r.name === '坚定之岩')
  const hits = gear.withWeaponHits(actor.hits, controls)
  environmentControls(ctx,controls,hits,geo)
  const common:Modifier[] = []
  const shred = combine<Element>(actor.shred,gear.rules.shred)
  if (profile.character.element === '风' && (scene.aura === 'electro_charged' || scene.aura === 'frozen_hydro' ||
      Object.values(scene.auras ?? {}).some(a => a === 'electro_charged' || a === 'frozen_hydro'))) {
    control('doubleSwirl','风附着足以同时扩散两种元素',1,0,'reaction')
  }
  if (resonance.cryo && (scene.aura === 'cryo' || scene.aura.startsWith('frozen'))) common.push({name:'粉碎之冰',cr:.15})
  if (geo) {
    if (scene.values.shield) common.push({name:'坚定之岩',bonus:.15})
    if (scene.values.geoShred) shred.geo = (shred.geo ?? 0) + .2
  }
  const rules:Rules = {
    controls, hits, changes, shred, polestar:actor.polestar,
    notes:[...actor.notes,...gear.rules.notes],
    defenseDown:(actor.defenseDown ?? 0)+(gear.rules.defenseDown ?? 0),
    reactionFlat:combine<string>(actor.reactionFlat,gear.rules.reactionFlat) as Record<string,number>,
    reactionBonus:combine<string>(actor.reactionBonus,gear.rules.reactionBonus) as Record<string,number>,
    reactionCrit:{...gear.rules.reactionCrit,...actor.reactionCrit},
  }
  function resolve(hit:Rules['hits'][number]) {
    const extras = hit.kind === 'extra' && !hit.ignoreBonus ? actor.extraModifiers ?? [] : []
    return settle(ctx,rules,hit,[...common,...extras,...gear.modifiers(hit,panel)])
  }
  return { ctx, actorScene:gear.actorScene, rules, changes, effects:gear.effects, weaponSource:gear.weaponSource, resonance, pilot, resolve }
}

export type Report = ReturnType<typeof evaluate> & { formReports?: Map<string, Report> }
