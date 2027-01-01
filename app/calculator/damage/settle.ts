import { convertsStellar } from './config/stellar.ts'
import { supportsLunar } from './config/lunar.ts'
import { isBlunt } from './config/blunt.ts'
import { applyHighlights } from './config/highlights.ts'
import { directStellar } from './mechanics/direct.ts'
import { directLunar } from './mechanics/lunar.ts'
import { resistanceMultiplier } from '../engine.ts'
import { reactionFor } from './reactions.ts'
import { elementNames } from './scene.ts'
import type { Context, Element, Hit, Modifier, Rules } from './contract.ts'

const clamp = (v:number, max = 1) => Math.min(max, Math.max(0, v))
// All crit rates, resistances and bonuses use fractions here. Scene resistance
// and the equipment editor are the two boundaries with human-readable percents.
export function settle(ctx:Context, rules:Rules, hit:Hit, equipment:Modifier[] = []) {
  const {scene, panel, base, build, profile} = ctx
  // Only the archive can supply a total. It has its own full coefficient,
  // with no assumption about reaction coverage or flat bonuses per hit.
  const mods = [...hit.modifiers ?? [], ...equipment].map(mod =>
    hit.talentTotal && mod.flat ? { ...mod, flat:undefined } : mod)
  const sum = (key:Exclude<keyof Modifier,'name'>) => mods.reduce((n,m) => n + (m[key] ?? 0),0)
  const lunar = hit.lunar && directLunar(hit.lunar,panel.em,sum('baseBonus'),
    sum('reactionBonus')+(rules.reactionBonus?.[hit.lunar] ?? 0),sum('elevate'))
  const independentMultiplier = mods.reduce((n,m) => n * (m.multiplier ?? 1),1)
  const stellar = hit.stellar && directStellar(hit.stellar,rules.polestar,panel.em,sum('baseBonus'),
    sum('reactionBonus')+(rules.reactionBonus?.[hit.stellar] ?? 0),sum('elevate'),independentMultiplier)
  const talentReaction = lunar ?? stellar
  const multiplier = stellar ? 1+stellar.elevate : independentMultiplier*(1+(lunar?.elevate ?? 0))
  const terms = hit.terms.map(t => ({...t, value:t.stat === 'flat' ? 1 : t.stat === 'baseAtk' ? base.atk : panel[t.stat]}))
  const flat = sum('flat')
  // Direct talent reactions add their designated flat bonuses after EM scaling.
  const raw = Math.max(0, talentReaction
    ? terms.reduce((n,t) => n+t.value*t.ratio,0)*talentReaction.factor+flat
    : terms.reduce((n,t) => n+t.value*t.ratio,flat))
  const bonus = hit.ignoreBonus ? 0 : panel[hit.element] + sum('bonus')
  const defDown = clamp((rules.defenseDown ?? 0) + sum('defDown'), .9)
  const ignore = clamp(sum('ignoreDef'))
  const defense = hit.ignoreDefense ? 1 : (build.level + 100) /
    (build.level + 100 + (scene.level + 100) * (1-defDown) * (1-ignore))
  const shred = (element:Element) => (rules.shred?.[element] ?? 0) +
    (element === 'physical' && (scene.values.superconduct || rules.polestar != null) ? .4 : 0)
  function resist(element:Element, extra=0) {
    return scene.immune[element] ? 0 : resistanceMultiplier(scene.resistance[element]/100 - shred(element) - extra)
  }
  const resistance = resist(hit.element,sum('shred'))
  const frozen = scene.aura.startsWith('frozen')
  const heavy = frozen && isBlunt(profile.character, hit, rules)
  let convertedLunar: 'lunarCharged' | 'lunarCrystallize' | undefined
  function apply(aura:string) {
    if (hit.talentTotal || scene.reactions[hit.id] === 0) return
    const reaction = reactionFor(hit,aura,heavy,build.level,panel.em,rules,resist)
    // Thundercloud and Moondrift are party events, not a normal EC tick or
    // Hydro shard owned by this hit. Lunar Bloom still produces an ordinary
    // core. Keep that core separate from talent damage and its lunar bonuses.
    // https://keqingmains.com/misc/lunar-reactions/
    if (reaction?.id === 'electroCharged' && supportsLunar(profile.character.id, 'lunarCharged')) {
      convertedLunar = 'lunarCharged'
      return
    }
    if (reaction?.id === 'crystallize' && aura === 'hydro' && supportsLunar(profile.character.id, 'lunarCrystallize')) {
      convertedLunar = 'lunarCrystallize'
      return
    }
    if (reaction?.id === 'superconduct' &&
        (rules.polestar != null || convertsStellar(profile.character.key, 'starSuperconduct'))) return
    if (reaction?.id === 'swirl' && reaction.element === 'cryo' &&
        (rules.hits.some(h => h.stellar === 'starSwirl') || convertsStellar(profile.character.key, 'starSwirl'))) return
    return reaction
  }
  const primary = apply(frozen ? 'frozen' : scene.aura)
  // Two underlying auras may react on one application. Anemo needs enough
  // gauge to reach the second aura. Never add the original owner's EC tick.
  let secondary:ReturnType<typeof apply>
  if (scene.aura === 'electro_charged') {
    if (hit.element === 'pyro') secondary = apply('electro')
    // Cryo can freeze alongside Superconduct, and Dendro can start Quicken
    // alongside Bloom. No Aggravate/Spread until a subsequent application.
    // https://keqingmains.com/misc/dendro/
    if (hit.element === 'cryo') secondary = apply('hydro')
    if (hit.element === 'dendro') secondary = apply('electro')
    if (hit.element === 'anemo' && scene.values.doubleSwirl) secondary = apply('hydro')
  }
  if (frozen && scene.aura !== 'frozen' && (primary?.id === 'shatter' ||
      hit.element === 'anemo' && scene.values.doubleSwirl && scene.aura === 'frozen_hydro')) {
    secondary = apply(scene.aura.slice(7))
  }
  const reactions = [primary,secondary].filter(r => !!r)
  // Stellar conversion can take just the Cryo reaction, leaving Hydro Swirl.
  const reaction = reactions[0]
  // The archive's ×N describes the attack. Per-hit amounts and effects
  // are independent of legacy hit counts saved by older calculator versions.
  const count = scene.counts[hit.id] === 0 ? 0 : 1
  const reacted = reaction ? count : 0
  const cr = hit.noCrit ? 0 : hit.forceCrit ? 1 : clamp(panel.cr + sum('cr'))
  const cd = hit.noCrit ? 0 : Math.max(0,panel.cd + sum('cd'))
  const factor = Math.max(0,1+bonus) * multiplier * defense * resistance
  const plain = raw * factor
  const active = (raw + (reaction?.addition ?? 0)) * factor * (primary?.factor ?? 1) * (secondary?.factor ?? 1)
  const direct = count ? active : 0
  const procs = reactions.filter(r=>r.separate).map(r => ({
    ...r, nonCrit:r.independent*reacted, crit:r.independent*reacted*(1+r.cd), expected:r.independent*reacted*(1+r.cr*r.cd),
  }))
  const independent = procs.reduce((sum,r)=>sum+r.nonCrit,0)
  const reactionExpected = procs.reduce((sum,r)=>sum+r.expected,0)
  const reactionName = reactions.map(r=>r.id === 'swirl' && reactions.length > 1 ? elementNames[r.element]+r.name : r.name).join('＋')
  const details = { ...(lunar ? { lunar } : {}), ...(stellar ? { stellar } : {}),
    ...(convertedLunar && count ? { convertedLunar } : {}),
    aura:scene.aura, reactions, reactionName, procs, mods, terms, raw, flat, multiplier, bonus, defDown, ignore, defense, resistance,
    shred:shred(hit.element)+sum('shred'), cr, cd, plain, active, direct, reaction, reacted, independent, reactionExpected }
  // Transformative damage has its own resistance and crit rules.
  return {...hit, count, details, nonCrit:direct, crit:direct*(1+cd), expected:direct*(1+cr*cd)}
}
type Part = ReturnType<typeof settle>
export type DamageLine = Part & {
  split?: 'reaction'
  sourceId?: string
  formTag?: string
  formQuantity?: { tag:string, value:number, unit:string }
  originalId?: string
}

export function aggregate(hits:Part[], characterKey?:string, controls:Rules['controls'] = [], constellation = 0):DamageLine[] {
  const rows:DamageLine[] = [...hits]
  if (characterKey) applyHighlights(characterKey, rows, controls, constellation)
  // Independent reactions have their own damage type and formula.
  for (const p of hits) {
    const d = p.details
    if (!d.procs.length || !d.reacted) continue
    for (const r of d.procs) {
      rows.push({...p,id:p.id+'.reaction.'+r.id+'.'+r.element,split:'reaction',talentRepeat:undefined,main:false,sourceId:p.id,
        label:p.label+' · '+r.name+'（'+elementNames[r.element]+'伤）',count:d.reacted,element:r.element,noCrit:!r.cr,
        nonCrit:r.nonCrit,crit:r.crit,expected:r.expected})
    }
  }
  return rows
}
