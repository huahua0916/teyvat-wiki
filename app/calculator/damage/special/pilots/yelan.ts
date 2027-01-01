import { missing, modify, record, type Logic } from './runtime.ts'

export const yelanLogic: Logic = {
  when: {
    onField: ({ scene }) => !scene.values.backstage,
  },
  inputs: {
    'actor.diceTime': ({ param, scene }) => {
      const max = Math.ceil(param('burst', 3)) - 1
      return { max, value: scene.fullBuffs ? max : 0 }
    },
    'actor.weakspot': ({ build }) => ({
      value: +(build.weaponId === 15302 && !!(build.weaponTriggers?.enabled && build.weaponTriggers.values.weak)),
    }),
  },
  effects: {
    adapt({ rules, values }, e) {
      const seconds = values['actor.diceTime'] ?? 0
      const bonus = Math.min(e.cap!, e.offset! + seconds * e.amount!)
      const buff = values['actor.dice'] ? { name: e.name, bonus } : undefined
      if (buff) {
        rules.extraModifiers = [buff]
        record(rules, 'actor.diceTime', {
          stat: 'bonus', label: '妙转随心增伤', value: bonus, cap: e.cap,
          gap: missing((e.cap! - e.offset!) / e.amount!, seconds, '秒'),
        })
      }
      for (const row of rules.hits) {
        if (row.id === 'normal.5' || row.id === 'normal.6') row.forceCrit = !!values['actor.weakspot']
        // The cast resets the old bonus. Evaluate each subsequent hit at the selected second.
        if (buff && row.id !== 'burst.1') modify(row, buff)
      }
    },
  },
}
