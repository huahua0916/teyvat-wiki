import levels from '../reaction-levels.json' with {type:'json'}
import type { Element, Hit, Rules } from './contract.ts'

// Coefficients, including the 5.2 transformative reaction changes:
// https://library.keqingmains.com/combat-mechanics/elemental-effects/transformative-reactions
// https://library.keqingmains.com/combat-mechanics/elemental-effects/additive-reactions
// https://library.keqingmains.com/combat-mechanics/damage/damage-formula
type Reaction = {
  id:string, name:string, factor:number, addition:number, independent:number,
  element:Element, cr:number, cd:number, coefficient:number, scaling:number, resistance:number, separate?:boolean, flat?:number
}
export function reactionFor(
  hit:Hit, aura:string, heavy:boolean, level:number, em:number, rules:Rules, resistance:(e:Element)=>number,
): Reaction | undefined {
  if (hit.noReaction || aura === 'none') return
  const el = hit.element
  const mastery = Math.max(0, em)
  const bonus = (key:string) => rules.reactionBonus?.[key] ?? 0
  const base = levels[level]!
  function state(id:string, name:string):Reaction {
    return { id, name, factor:1, addition:0, independent:0, element:el, cr:0, cd:0, coefficient:0, scaling:1, resistance:1 }
  }
  function amp(id:string, name:string, coefficient:number) {
    const scaling = 1 + 2.78 * mastery / (1400 + mastery) + bonus(id)
    return { ...state(id,name), coefficient, scaling, factor:coefficient * scaling }
  }
  function add(id:string, name:string, coefficient:number) {
    const scaling = 1 + 5 * mastery / (1200 + mastery) + bonus(id)
    return { ...state(id,name), coefficient, scaling, addition:base * coefficient * scaling }
  }
  function separate(id:string, name:string, coefficient:number, element:Element) {
    const scaling = 1 + 16 * mastery / (2000 + mastery) + bonus(id)
    const res = resistance(element)
    const flat = rules.reactionFlat?.[id] ?? 0
    return { ...state(id,name), separate:true, ...rules.reactionCrit?.[id], element, coefficient, scaling, resistance:res, flat,
      independent:(base * coefficient + flat) * scaling * res }
  }
  if (aura === 'dendro_core') {
    if (el === 'pyro') return separate('burgeon','烈绽放',3,'dendro')
    if (el === 'electro') return separate('hyperbloom','超绽放',3,'dendro')
    return
  }
  if (aura === 'frozen' && (heavy || el === 'geo')) return separate('shatter','碎冰',3,'physical')
  const fire = aura === 'pyro' || aura === 'burning'
  const ice = aura === 'cryo' || aura === 'frozen'
  const water = aura === 'hydro' || aura === 'electro_charged'
  const lightning = aura === 'electro' || aura === 'electro_charged'
  const grass = aura === 'dendro' || aura === 'quicken'
  if (el === 'hydro' && fire) return amp('vaporize','蒸发',2)
  if (el === 'pyro' && water) return amp('vaporize','蒸发',1.5)
  if (el === 'pyro' && ice) return amp('melt','融化',2)
  if (el === 'cryo' && fire) return amp('melt','融化',1.5)
  if (aura === 'quicken' && el === 'dendro') return add('spread','蔓激化',1.25)
  if (aura === 'quicken' && el === 'electro') return add('aggravate','超激化',1.15)
  if (el === 'electro' && fire || el === 'pyro' && lightning) return separate('overload','超载',2.75,'pyro')
  if (el === 'electro' && ice || el === 'cryo' && lightning) return separate('superconduct','超导',1.5,'cryo')
  if (el === 'electro' && water || el === 'hydro' && lightning) return separate('electroCharged','感电',2,'electro')
  if (el === 'dendro' && water || el === 'hydro' && grass) return separate('bloom','绽放',2,'dendro')
  if (el === 'dendro' && fire || el === 'pyro' && grass) return separate('burning','燃烧',.25,'pyro')
  if (el === 'dendro' && lightning || el === 'electro' && grass) return state('quicken','原激化')
  if (el === 'cryo' && water || el === 'hydro' && aura === 'cryo') return state('freeze','冻结')
  const absorb = fire ? 'pyro' : ice ? 'cryo' : lightning ? 'electro' : water ? 'hydro' : undefined
  if (el === 'anemo' && absorb) return separate('swirl','扩散',.6,absorb)
  // Keep the shard's element even if this is the second reaction after Shatter.
  if (el === 'geo' && absorb) return { ...state('crystallize','结晶'), element:absorb }
}
