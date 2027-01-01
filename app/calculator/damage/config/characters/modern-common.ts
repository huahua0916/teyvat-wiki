import { choice, field, infuse, when, type ControlHint, type Effect, type Scope, type State } from '../schema.ts'

export const colors = ['火','水','雷','冰']
export const elements = ['pyro','hydro','electro','cryo'] as const
export const convertible = (s:State) => s.team.filter(el => colors.includes(el))
export const fullMoon = (s:State) => s.scene.teamEnabled !== false &&
  (s.scene.values['party.moon'] ?? s.scene.partyTraits?.moon ?? 0) >= 2
export const points = (key:string, label:string, hint:ControlHint, max:number, initial:number, ...effects:Effect[]) =>
  field(key,label,hint,max,initial,effects,{unit:'点'})
export const enemies = (key:string,label:string,hint:string,max:number,...effects:Effect[]) =>
  field(key,label,hint,max,1,effects,{min:1,unit:'名'})
export const convert = (target:Scope, pick:(s:State) => string|undefined) => elements.map((el,i) =>
  when(s=>pick(s)===colors[i],infuse(el,target)))
export const absorption = (key:string,label:string,hint:ControlHint,target:Scope,...effects:Effect[]) =>
  choice(key,label,hint,['未转化',...colors],0,...effects,...convert(target,s=>colors[s.n-1]))
