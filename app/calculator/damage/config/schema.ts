import type { Stat } from '../../engine.ts'
import type { Context, Element, Hit, Kind, Lunar, Stellar, Modifier, Panel, Talent, Term } from '../contract.ts'
import type { ControlSpec, HitSpec } from './pilots/types.ts'
import { describeHint, type ControlHint } from './control-hints.ts'
import { polestarEffect, polestarLimit } from '../mechanics/direct.ts'

export type { ControlSpec, HitSpec, ControlHint }
export type Gate = 'a1'|'a4'|'c1'|'c2'|'c3'|'c4'|'c5'|'c6'
export type Target = Kind | Element | Stellar | 'stellar' | 'attacks' | 'all' | 'A' | 'E' | 'Q' | `${Talent}.${string}`
export type Scope = Target | Target[]
export type State = Context & {
  n: number
  c: number
  a: number
  team: string[]
  get: (key:string) => number
  param: (talent:Talent, index:number) => number
  convertibleEm: () => number
}
type Conversion = { stat:keyof Panel; full:Amount; start?:number }
export type Amount = number | (((s:State) => number) & { input?:Conversion; cap?:number; per?:number; source?:[Talent,number] })
type Predicate = (s:State) => boolean
type Mod = Exclude<keyof Modifier, 'name'>
export type Action =
  | { type:'modifier', target:Scope, stat:Mod, amount:Amount }
  | { type:'panel', stat:Stat, amount:Amount, stage?:'late' }
  | { type:'talentLevel', talent:Talent, amount:number }
  | { type:'kind', target:Scope, kind:Kind }
  | { type:'reaction'|'reactionFlat', target:string, amount:Amount }
  | { type:'resistance', target:Element, amount:Amount }
  | { type:'defense'|'baseAttack', amount:Amount }
  | { type:'reactionCrit', target:string, cr:Amount, cd:Amount }
  | { type:'infuse', target:Scope, element:Element }
  | { type:'hide', target:Scope }
  | { type:'copy', target:Scope, factor:Amount, id:string, label:string, group?:Talent, kind?:Kind, element?:Element }
  | { type:'polestar', amount:Amount }
  | { type:'strike', lunar?:Lunar, stellar?:Stellar, id:string, label:string, group:Talent, kind:Kind, actionKind?:Kind, element:Element, stat:Term['stat'], amount:Amount }
  | { type:'select', target:Target[], index:Amount }
  | { type:'note', text:string|((s:State)=>string) }
export type Effect = Action & {
  gate?:Gate
  test?:Predicate
  // Constellations may replace the control that owns a shared effect.
  display?: { label: string; cap?: Amount; control?: string | string[]; input?: Conversion }
}
export type Condition = {
  name:string
  control?:ControlSpec
  limit?:(s:State)=>number
  effects:Effect[]
  gate?:Gate
  test?:Predicate
}
export type RuleBook = Record<number, Condition[]>
export type CharacterConfig = {
  key:string
  name:string
  element:Element
  hits:HitSpec[]
  boosts:readonly {constellation:number;talent:Talent;levels:number}[]
  rules:Condition[]
  notes:string[]
  party?:{ moon?:boolean; witch?:boolean; field?:FieldHint }
}
export type FieldHint = {
  requiresFullMoon?: boolean
  control?: string
  constellation?: number
  ascension?: number
  hint: string | ((constellation:number, ascension:number)=>string)
}

// Scope by damage category, element, slot or stable source id. A stance
// can use a burst parameter while still receiving normal attack bonuses.
export function matches(hit:Hit, scope:Scope):boolean {
  if (Array.isArray(scope)) return scope.some(target => matches(hit,target))
  if (scope === 'all') return true
  if (scope === 'stellar') return !!hit.stellar
  if (scope === hit.stellar) return true
  if (scope === 'attacks') return ['normal','charged','plunge'].includes(hit.kind)
  if (scope === 'A') return hit.group === 'normal'
  if (scope === 'E') return hit.group === 'skill'
  if (scope === 'Q') return hit.group === 'burst'
  return hit.id === scope || hit.kind === scope || hit.element === scope
}

export const A = (n:number):Target => 'normal.' + n as Target
export const E = (n:number):Target => 'skill.' + n as Target
export const Q = (n:number):Target => 'burst.' + n as Target
export const talent = (t:Talent, i:number, factor=1):Amount =>
  Object.assign((s:State)=>s.param(t,i)*factor,{source:[t,i] as [Talent,number]})
export function scale(stat:keyof Panel, ratio:number, cap?:number, start=0):Amount {
  const read = (s:State) => (start ? Math.max(0,s.panel[stat]-start) : s.panel[stat])*ratio
  if (cap == null) return read
  return Object.assign((s:State)=>Math.min(cap,read(s)),{cap,input:{stat,start,full:start+cap/ratio}})
}
export const per = (amount:number):Amount => Object.assign((s:State) => s.n*amount,{per:amount})
export const gate = (gate:Gate, effect:Effect):Effect => ({...effect,gate})
export const when = (test:Predicate, effect:Effect):Effect => ({...effect,test})
// Attach the resolved amount to its condition, even for effects declared
// later in a passive. Caps use the same state / talent levels as the effect.
export const display = (effect: Effect, label: string, cap?: Amount, control?: string | string[], input?: Conversion): Effect =>
  ({ ...effect, display: { label, cap, control, input } })
export const mod = (target:Scope,stat:Mod,amount:Amount):Effect => ({type:'modifier',target,stat,amount})
export const bonus = (target:Scope,amount:Amount) => mod(target,'bonus',amount)
export const flat = (target:Scope,amount:Amount) => mod(target,'flat',amount)
export const multi = (target:Scope,amount:Amount) => mod(target,'multiplier',amount)
export const stat = (stat:Stat,amount:Amount,stage?:'late'):Effect => ({type:'panel',stat,amount,stage})
export const talentLevel = (talent:Talent,amount:number):Effect => ({type:'talentLevel',talent,amount})
export const kind = (target:Scope,kind:Kind):Effect => ({type:'kind',target,kind})
export const reactFlat = (target:string,amount:Amount):Effect => ({type:'reactionFlat',target,amount})
export const shred = (target:Element,amount:Amount):Effect => ({type:'resistance',target,amount})
export const defDown = (amount:Amount):Effect => ({type:'defense',amount})
export const baseAttack = (amount:Amount):Effect => ({type:'baseAttack',amount})
export const reactionCrit = (target:string,cr:Amount,cd:Amount):Effect => ({type:'reactionCrit',target,cr,cd})
export const react = (target:string,amount:Amount):Effect => ({type:'reaction',target,amount})
export const infuse = (element:Element,target:Scope='attacks'):Effect => ({type:'infuse',target,element})
export const hide = (target:Scope):Effect => ({type:'hide',target})
export const select = (target:Target[], index:Amount=s=>s.n):Effect => ({type:'select',target,index})
export const note = (text:string|((s:State)=>string)):Effect => ({type:'note',text})
export const copy = (target:Scope,id:string,label:string,factor:Amount=1,
  options:Partial<Pick<HitSpec,'group'|'kind'|'element'>>={}):Effect =>
  ({type:'copy',target,id,label,factor,...options})
export const strike = (id:string,label:string,group:Talent,element:Element,amount:Amount,
  stat:Term['stat']='atk',kind:Kind=group):Effect =>
  ({type:'strike',id,label,group,kind,element,stat,amount})

export const lunarStrike = (id:string,label:string,group:Talent,lunar:Lunar,amount:Amount,stat:Term['stat']='atk'):Effect => {
  const elements = { lunarCharged:'electro',lunarBloom:'dendro',lunarCrystallize:'geo' } as const
  return { type:'strike',lunar,id,label,group,kind:'extra',element:elements[lunar],stat,amount }
}

export const stellarStrike = (id:string,label:string,group:Talent,stellar:Stellar,element:Element,
  amount:Amount,stat:Term['stat']='atk'):Effect =>
  ({type:'strike',stellar,id,label,group,kind:'extra',element,stat,amount})

// Keep the input under 重击 even when the resulting hit is independent
// reaction damage and cannot benefit from charged-attack bonuses.
export function chargedAction(effect:Effect):Effect {
  if (effect.type !== 'strike') throw new Error('重击动作只适用于新增伤害段')
  return { ...effect, actionKind:'charged' }
}

export const passive = (name:string,...effects:Effect[]):Condition => ({name,effects})
export const unlock = (gate:Gate,rule:Condition):Condition => ({...rule,gate})
export const active = (test:Predicate,rule:Condition):Condition => ({...rule,test})
export const gated = (gate:Gate,name:string,...effects:Effect[]) => unlock(gate,passive(name,...effects))
export function field(key:string,label:string,hint:ControlHint,max:number,full:number,effects:Effect[],
  options:Partial<ControlSpec>={}):Condition {
  return {name:label,control:{group:'actor',key:'actor.'+key,label,...describeHint(hint),max,value:options.min??0,full,...options},effects}
}
export const toggle = (key:string,label:string,hint:ControlHint,...effects:Effect[]) => field(key,label,hint,1,1,effects)
export const optional = (key:string,label:string,hint:ControlHint,...effects:Effect[]) => field(key,label,hint,1,0,effects)
export const stacks = (key:string,label:string,hint:ControlHint,max:number,...effects:Effect[]) =>
  field(key,label,hint,max,max,effects,{unit:'层'})
// Single-scene callers derive the field from the chosen reaction. In a
// multi-form report, the field is a separate input shared by all branches.
export const inPolarField = (s:State) => s.scene.values['actor.polarField'] == null
  ? s.get('radiance') === 1 : !!s.get('polarField')
export function independentPolestar(extra?: (s:State) => number): Condition[] {
  return [
    active(s=>s.scene.values['actor.polarField'] != null,
      toggle('polarField','处于极星辉域','强化星超导，提高冰伤和雷伤，降低敌人物抗 40%')),
    active(inPolarField,polestar(extra)),
  ]
}
// The field's ordinary damage
// bonus applies to conventional hits, not to the Stellar damage itself.
// Anastasya's A4 contributes one extra application, including at cast.
// https://mobalytics.gg/genshin-impact/characters/anastasya-build-guide
// https://www.hoyolab.com/article/47815648
export function polestar(extra?: (s:State) => number):Condition {
  const fieldEffect = (s:State) => polestarEffect(s.n + (extra?.(s) ?? 0))
  const bonus = (s:State) => fieldEffect(s).bonus
  const hint = '统计前 4 秒的附着，最多 ' + polestarLimit + ' 次'
  const a4Hint = '统计前 4 秒的附着，未挽的悼亡额外计 1 次，合计最多 ' + polestarLimit + ' 次'
  return field('polestar','极星辉域 · 冰雷附着次数',extra ? a4Hint : hint,polestarLimit,polestarLimit,[
    stat('cryo',bonus),stat('electro',bonus),
    display({type:'polestar',amount:s=>fieldEffect(s).applications},'星超导基础反应系数',polestarEffect(polestarLimit).coefficient),
  ],{unit:'次',hintAt:extra ? (_,ascension=4)=>ascension>=4 ? a4Hint : hint : undefined})
}
export const choice = (key:string,label:string,hint:ControlHint,choices:string[],full:number,...effects:Effect[]) =>
  field(key,label,hint,choices.length-1,full,effects,{choices})
