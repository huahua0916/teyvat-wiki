import { modify, type Actor, type Logic } from './runtime.ts'

function timed(n: number) {
  return ({ scene }: Actor) => {
    const gap = scene.values['actor.skillGap' + n]
    return gap == null ? {} : { value: +(gap >= 2 && gap < 4) }
  }
}

export const dilucLogic: Logic = {
  when: { healthyEnemy: ({ scene }) => (scene.values['enemy.hp'] ?? 100) > 50 },
  inputs: {
    'actor.dawn': ({ param, build, scene }, c) => {
      const a4 = build.ascension >= 4
      const duration = param('burst', 5) + (a4 ? 4 : 0)
      const elapsed = scene.values['actor.dawnTime']
      return {
        value: elapsed == null ? c.value : +(elapsed > 0 && elapsed <= duration),
        hint: c.hint + '，持续 ' + duration + ' 秒' + (a4 ? '。黎明自身始终享受熔毁之翼加成' : ''),
      }
    },
    'actor.timed2': timed(2),
    'actor.timed3': timed(3),
  },
  effects: {
    baseAtk({ change, base, values }, e) {
      change(e.name, { atk: base.atk * e.amount! * values[e.control!]! })
    },
    conviction({ rules }, e) {
      const modifier = { name: e.name, bonus: e.amount }
      rules.extraModifiers = [modifier]
      for (const row of rules.hits) modify(row, modifier)
    },
  },
}
