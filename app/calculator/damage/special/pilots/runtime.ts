import { resolveHits, talentParam } from '../../basic.ts'
import type { Context, Control, Hit, Modifier, Panel, Rules, Talent } from '../../contract.ts'
import { unlocked } from '../../config/pilots/shared.ts'
import type { ControlSpec, EffectSpec, PilotConfig, Requirement } from '../../config/pilots/types.ts'

type Setup = Pick<Context, 'build' | 'scene' | 'profile'>
export type Actor = Context & {
  profileElement: PilotConfig['element']
  rules: Rules
  values: Record<string, number>
  team: string[]
  param: (talent: Talent, param: number) => number
  legacy: (id: string, fallback?: number, min?: number, max?: number) => number
  snapshot: (id: string, current: number) => number
  change: (name: string, bonuses: Partial<Panel>) => void
}
export type Logic = {
  when?: Record<string, (a: Actor) => boolean>
  inputs?: Record<string, (a: Actor, c: Control) => Partial<Control>>
  effects?: Record<string, (a: Actor, e: EffectSpec) => void>
}
export type Profile = PilotConfig & { logic?: Logic }

function clamp(n: number | undefined, fallback: number, min: number, max: number) {
  return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.trunc(n!))) : fallback
}

function controlFor({ scene, build }: Setup, spec: ControlSpec): Control {
  const { key, full, value, label, max, min, unit, group, choices } = spec
  const hint = spec.hintAt?.(build.constellation, build.ascension) ?? spec.hint
  const fallback = scene.fullBuffs ? full ?? value : value
  const c: Control = { key, label, max, value: fallback }
  if (min != null) c.min = min
  if (hint) c.hint = hint
  if (unit) c.unit = unit
  if (choices) c.choices = choices
  if (group) c.group = group
  if (group === 'party') c.value = clamp(scene.values['actor.' + key.slice(6)], fallback, min ?? 0, max)
  // A pre-C4 save may still carry the old mark switch.
  if (key === 'actor.marks' && scene.values['actor.marked'] === 0) c.value = 0
  return c
}

function read(scene: Context['scene'], c: Control) {
  return clamp(scene.values[c.key], c.value, c.min ?? 0, c.max)
}

// This phase runs before HP/EM-based weapon conversions. Its controls are
// resolved identically in the actor form, but the bonus is never added twice.
export function beforeWeapon(profile: Profile, setup: Setup): NonNullable<Rules['changes']> {
  const changes: NonNullable<Rules['changes']> = []
  for (const effect of profile.effects) {
    if (effect.type !== 'beforeWeapon' || !unlocked(setup.build, effect)) continue
    const spec = profile.controls.find(c => c.key === effect.control)!
    const stacks = read(setup.scene, controlFor(setup, spec))
    if (stacks) changes.push({
      name: effect.name,
      bonuses: { [effect.stat!]: effect.amount! * stacks + (effect.offset ?? 0) },
    })
  }
  return changes
}

function createActor(ctx: Context, profileElement: PilotConfig['element']): Actor {
  const { scene, build, profile } = ctx
  const rules: Rules = { hits: [], controls: [], notes: [], changes: [] }
  const legacy = (key: string, fallback = 0, min = 0, max = 999999) =>
    clamp(scene.values['actor.' + key], fallback, min, max)
  return {
    ...ctx, profileElement, rules, legacy, values: {},
    team: scene.teamEnabled === false ? [] : (scene.partyElements ?? []).filter(Boolean),
    param: (talent, param) => talentParam(profile.character.key, talent, param, build.talents[talent]),
    snapshot: (key, current) => legacy(key) || current,
    change: (name, bonuses) => rules.changes!.push({ name, bonuses }),
  }
}

function enabled(a: Actor, logic: Logic, spec: Requirement) {
  if (!unlocked(a.build, spec)) return false
  const condition = spec.when
  if (!condition) return true
  const predicate = logic.when?.[condition]
  if (predicate) return predicate(a)
  if (condition.startsWith('!')) return !a.values[condition.slice(1)]
  return !!a.values[condition]
}

export function modify(row: Hit, modifier: Modifier) {
  row.modifiers ??= []
  row.modifiers.push(modifier)
}

function apply(a: Actor, logic: Logic, e: EffectSpec) {
  const amount = e.amount ?? 0
  const count = e.control ? a.values[e.control] ?? 0 : 1
  if (!count) return
  const rows = a.rules.hits
  const name = e.name
  switch (e.type) {
    case 'alternate': {
      const hit = rows.find(h => h.id === e.target)!
      hit.label = name
      hit.terms[0]!.ratio = a.param(e.talent!, e.param!)
      if (e.talent === 'burst') {
        const control = a.rules.controls.find(c => c.key === e.control)
        if (control) control.basis = ['爆发 Lv.' + a.build.talents.burst + ' · 攻击力倍率 ' + percent(hit.terms[0]!.ratio)]
      }
      return
    }
    case 'defense': a.rules.defenseDown = amount; return
    case 'stat': return a.change(name, { [e.stat!]: amount * count })
    case 'infusion':
      for (const hit of rows) if (hit.group === 'normal') hit.element = a.profileElement
      return
    case 'bonus':
      for (const hit of rows) {
        if (hit.kind === e.target || hit.id === e.target) modify(hit, { name, bonus: amount })
      }
      return
    case 'note': a.rules.notes.push(name); return
    default: {
      const effect = logic.effects?.[e.type]
      if (!effect) throw new Error('未定义的角色效果 ' + e.type)
      effect(a, e)
    }
  }
}

export function resolvePilot(ctx: Context, profile: Profile): Rules {
  const a = createActor(ctx, profile.element)
  const logic = profile.logic ?? {}
  for (const spec of profile.controls) {
    if (!enabled(a, logic, spec)) continue
    const c = controlFor(a, spec)
    Object.assign(c, logic.inputs?.[c.key]?.(a, c))
    c.value = a.values[c.key] = read(a.scene, c)
    a.rules.controls.push(c)
  }
  const hits = profile.hits.filter(h => enabled(a, logic, h))
    .map(({ when, constellation, ascension, ...row }) => row)
  a.rules.hits = resolveHits(hits, profile.key, a.build.talents)
  for (const effect of profile.effects) {
    if (effect.type !== 'beforeWeapon' && enabled(a, logic, effect)) apply(a, logic, effect)
  }
  return a.rules
}

export const percent = (ratio: number) => Number((ratio * 100).toFixed(4)) + '%'
const panelNumber = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1 })
export const number = (value: number) => panelNumber.format(value)

// Attach a conversion at the point where its input is still available.
// Later, the final panel may already include this very bonus.
export function record(rules: Rules, key: string, ...gains: NonNullable<Control['gains']>) {
  const control = rules.controls.find(c => c.key === key)
  if (control) (control.gains ??= []).push(...gains)
}

export function missing(required: number, current: number, unit: string) {
  const amount = Math.ceil(required - current - 1e-8)
  return amount > 0 ? '还需 ' + number(amount) + ' ' + unit : undefined
}
