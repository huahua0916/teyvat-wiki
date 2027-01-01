import { resolveHits, talentParam, talentRepeat } from '../basic.ts'
import { gainRecorder } from './gains.ts'
import { polestarEffect } from './direct.ts'
import type { Context, Control, Panel, Rules } from '../contract.ts'
import { matches, type Amount, type CharacterConfig, type Effect, type Gate, type State } from '../config/schema.ts'

type Source = Pick<Context, 'profile' | 'scene' | 'build'>
type Buff = NonNullable<Rules['changes']>[number]
type Step = { name:string; effect:Effect; n:number; source?:string }
const enabled = (state:State, gate?:Gate) => !gate || (gate[0] === 'a' ? state.a : state.c) >= Number(gate[1])
const amount = (value:Amount, state:State) => typeof value === 'number' ? value : value(state)

function prepare(config:CharacterConfig, ctx:Context) {
  const {build, scene} = ctx
  const talents = {...build.talents}
  const values = new Map<string,number>()
  const controls:Control[] = []
  const steps:Step[] = []
  const s:State = {
    ...ctx, panel:{...ctx.panel}, a:build.ascension, c:build.constellation, n:1,
    team:scene.teamEnabled === false ? [] : (scene.partyElements ?? []).filter(Boolean),
    get:key => values.get(key.includes('.') ? key : 'actor.'+key) ?? 0,
    convertibleEm:()=>Math.max(0,s.panel.em-(s.convertedEm ?? 0)),
    param:(slot,i) => talentParam(config.key,slot,i,talents[slot]),
  }
  // Read declared controls in order. Ignore hidden fields, including stale
  // saved values for a locked constellation or a disabled parent.
  for (const rule of config.rules) {
    s.n = 1
    if (!enabled(s,rule.gate) || (rule.test && !rule.test(s))) continue
    const field = rule.control
    if (field) {
      const { key, max, min=0, value, full=value, hintAt, ...rest } = field
      if (hintAt) rest.hint = hintAt(s.c, s.a)
      const fallback = scene.fullBuffs ? full : value
      const raw = scene.values[key]
      const limit = rule.limit ? Math.max(min, Math.min(max, rule.limit(s))) : rest.limit
      s.n = Math.max(min, Math.min(limit ?? max, Number.isFinite(raw) ? Math.trunc(raw!) : fallback))
      controls.push({...rest,key,max,min,value:s.n,...(limit == null ? {} : { limit })})
      values.set(key,s.n)
      if (max === 1 && !field.choices && !s.n) continue
    }
    for (const effect of rule.effects) {
      if (enabled(s,effect.gate)) steps.push({name:rule.name,effect,n:s.n,source:field?.key})
    }
  }
  for (const {effect,n,source} of steps) {
    if (effect.type !== 'talentLevel') continue
    s.n = n
    if (effect.test && !effect.test(s)) continue
    const slot = effect.talent
    const from = talents[slot]
    talents[slot] = Math.min(15,from+effect.amount)
    const owner = controls.find(c=>c.key===source)
    if (owner) owner.basis = [({normal:'普攻',skill:'战技',burst:'爆发'})[slot]+' Lv.'+from+' → Lv.'+talents[slot]]
  }
  return { s,controls,steps,talents }
}

// Fixed attribute increases must participate in weapon conversions and the
// percentage-to-flat step. The late pass is for finished-sheet conversions.
function early(effect:Effect) {
  return effect.type === 'baseAttack' || effect.type === 'panel' && !effect.stage &&
    (['hpPct','atkPct','defPct','em','er'].includes(effect.stat) || typeof effect.amount === 'number')
}

export function beforeEquipment(config: CharacterConfig, ctx:Source, base:Panel, panel:Panel) {
  const { s,steps,controls,talents } = prepare(config,{...ctx,base,panel})
  const apply = gainRecorder(config,controls,s,talents)
  const changes:Buff[] = []
  const gains = new Map<string, NonNullable<Control['gains']>>()
  let baseAttack = 0
  let polestar: number | undefined
  for (const {name,effect,n,source} of steps) {
    if (!early(effect) && effect.type !== 'polestar') continue
    s.n = n
    if (effect.test && !effect.test(s)) continue
    if (effect.type === 'polestar') polestar = amount(effect.amount,s)
    if (effect.type === 'baseAttack') baseAttack += apply(effect,source,'atk',effect.amount)
    if (effect.type === 'panel') {
      const delta = apply(effect,source,effect.stat,effect.amount)
      if (delta) changes.push({name,bonuses:{[effect.stat]:delta}})
    }
  }
  for (const c of controls) if (c.gains) gains.set(c.key,c.gains)
  return {changes,baseAttack,polestar,gains}
}

export function configuredRules(config:CharacterConfig, ctx:Context):Rules {
  const {s, controls,steps,talents} = prepare(config,ctx)
  const apply = gainRecorder(config,controls,s,talents)
  const hits = resolveHits(config.hits,config.key,talents)
  const rules:Rules = { controls, hits, notes:[...config.notes], changes:[], reactionFlat:{}, reactionBonus:{}, reactionCrit:{}, shred:{} }
  for (const {name,effect:e,n,source} of steps) {
    if (early(e)) continue
    s.n = n
    if (e.test && !e.test(s)) continue
    const value = (v:Amount) => amount(v,s)
    let modifier: number | undefined
    switch (e.type) {
      case 'note': rules.notes.push(typeof e.text === 'string' ? e.text : e.text(s)); break
      case 'panel': {
        const delta = apply(e,source,e.stat,e.amount)
        if (!delta) break
        s.panel[e.stat] += delta
        rules.changes!.push({name,bonuses:{[e.stat]:delta}})
        break
      }
      case 'resistance': {
        const delta = apply(e,source,'shred',e.amount)
        rules.shred![e.target] = (rules.shred![e.target] ?? 0) + delta
        break
      }
      case 'defense': rules.defenseDown = (rules.defenseDown ?? 0) + apply(e,source,'defDown',e.amount); break
      case 'reactionCrit': rules.reactionCrit![e.target] = {cr:apply(e,source,'cr',e.cr),cd:apply(e,source,'cd',e.cd)}; break
      case 'reactionFlat': {
        const delta = apply(e,source,'flat',e.amount)
        rules.reactionFlat![e.target] = (rules.reactionFlat![e.target] ?? 0) + delta
        break
      }
      case 'reaction': {
        const delta = apply(e,source,'reactionBonus',e.amount)
        rules.reactionBonus![e.target] = (rules.reactionBonus![e.target] ?? 0) + delta
        break
      }
      case 'polestar':
        rules.polestar = apply(e,source,'polestar',e.amount,n=>polestarEffect(n).coefficient)
        break
      case 'strike': {
        const ratio = value(e.amount)
        const source = typeof e.amount === 'function' && e.amount.source
        if (ratio) hits.push({id:e.id,label:e.label,group:e.group,kind:e.kind,element:e.element,
          ...(e.actionKind ? {actionKind:e.actionKind} : {}),
          ...(e.lunar?{lunar:e.lunar,ignoreDefense:true,ignoreBonus:true,noReaction:true}:{}),
          ...(e.stellar?{stellar:e.stellar,ignoreDefense:true,ignoreBonus:true,noReaction:true}:{}),
          terms:[{stat:e.stat,ratio}], talentRepeat:source ? talentRepeat(config.key,...source) : undefined})
        break
      }
      case 'copy': {
        const originals = hits.filter(hit => matches(hit,e.target))
        for (const row of originals) {
          const factor = value(e.factor)
          if (!factor) continue
          hits.push({...row, id:e.id+(originals.length > 1 ? '.'+row.id : ''),
            label:e.label+(originals.length > 1 ? ' · '+row.label : ''),
            group:e.group ?? row.group, kind:e.kind ?? row.kind, element:e.element ?? row.element,
            modifiers:[...row.modifiers ?? [],{name,multiplier:factor}],
            sequence:undefined, talentRepeat:undefined})
        }
        break
      }
      case 'hide': case 'select': {
        const keep = e.type === 'select' ? e.target[value(e.index)] : undefined
        for (let i=hits.length-1; i>=0; i--) {
          const hit = hits[i]!
          if (matches(hit,e.target) && !(keep && matches(hit,keep))) hits.splice(i,1)
        }
        break
      }
      case 'kind': case 'infuse': case 'modifier':
        for (const hit of hits) {
          if (!matches(hit,e.target)) continue
          if (e.type === 'kind') {
            hit.actionKind ??= hit.kind
            hit.kind = e.kind
          }
          else if (e.type === 'infuse') hit.element = e.element
          else if (e.type === 'modifier') {
            // The formula depends on state, never on the matched hit. Record once.
            const delta = modifier ??= apply(e,source,e.stat,e.amount,e.stat==='multiplier' ? n=>n-1 : undefined)
            if (delta !== (e.stat === 'multiplier' ? 1 : 0)) {
              hit.modifiers ??= []
              hit.modifiers.push({name,[e.stat]:delta})
            }
          }
        }
    }
  }
  const order = { normal:0, skill:1, burst:2, extra:3 }
  hits.sort((a,b)=>order[a.group]-order[b.group])
  return rules
}
