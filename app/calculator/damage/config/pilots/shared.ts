import type { Element, Talent, Term } from '../../contract.ts'
import { talentConfigs } from '../talents/index.ts'
import { describeHint, type ControlHint } from '../control-hints.ts'
import type { ControlSpec, HitSpec, Requirement } from './types.ts'

export function identity(key: string, element: Element) {
  const { name, boosts } = talentConfigs[key]!
  return { key, name, boosts, element }
}

export function boostLevels(boosts: ReturnType<typeof identity>['boosts'], constellation: number) {
  const raised = { normal: 0, skill: 0, burst: 0 }
  for (const { talent, levels, constellation: rank } of boosts) {
    if (constellation >= rank) raised[talent] += levels
  }
  return raised
}

type ControlOpts = Omit<Partial<ControlSpec>, 'key' | 'label' | 'hint'>

export function actor(key: string, label: string, hint: ControlHint, options: ControlOpts = {}): ControlSpec {
  return { key: 'actor.' + key, label, ...describeHint(hint), value: 0, max: options.choices ? options.choices.length - 1 : 1, ...options }
}

export function party(key: string, label: string, { hint, ...options }: ControlOpts & { hint: ControlHint }): ControlSpec {
  return { key: 'party.' + key, label, ...describeHint(hint), value: 0, max: 1, group: 'party', ...options }
}

export function term(talent: Talent, param: number, stat: Term['stat'] = 'atk') {
  return { talent, param, stat }
}

export function hit(group: Talent, param: number, label: string, element: Element,
  options: Partial<HitSpec> = {}, stat: Term['stat'] = 'atk'): HitSpec {
  return {
    id: group + '.' + param, label, group, kind: group, element,
    terms: [term(group, param, stat)], ...options,
  }
}

export const numerals = ['一', '二', '三', '四', '五', '六']
export function combo(element: Element, steps: (number | [number, number])[], group: Talent = 'normal') {
  const prefix = group === 'burst' ? '梦想一心' : '普攻'
  return steps.flatMap((step, i) => (typeof step === 'number' ? [step] : step).map((param, j, parts) => {
    const suffix = parts.length === 1 ? '' : ' · 第 ' + (j + 1) + ' 击'
    return hit(group, param, prefix + numerals[i] + '段' + suffix, element)
  }))
}

export function plunge(element: Element, first: number, group: Talent = 'normal') {
  return ['下坠期间', '低空坠地', '高空坠地'].map((label, i) =>
    hit(group, first + i, (group === 'burst' ? '梦想一心 · ' : '') + label,
      element, { kind: group === 'burst' ? 'burst' : 'plunge' }))
}

export function claymore() {
  return [
    ...combo('physical', [1, 2, 3, 4]),
    hit('normal', 5, '重击循环', 'physical', { kind: 'charged' }),
    hit('normal', 6, '重击终结', 'physical', { kind: 'charged' }),
    ...plunge('physical', 9),
  ]
}

export function unlocked({ ascension, constellation }: { ascension: number; constellation: number }, spec: Requirement) {
  return ascension >= (spec.ascension ?? 0) && constellation >= (spec.constellation ?? 0)
}
