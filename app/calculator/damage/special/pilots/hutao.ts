import { missing, modify, number, percent, record, type Logic } from './runtime.ts'

export const hutaoLogic: Logic = {
  inputs: {
    'actor.low': ({ scene, build }, c) => {
      const hp = scene.values['actor.hp']
      return {
        value: hp == null ? c.value : +(hp <= 50),
        hint: c.hint + (build.ascension >= 4 ? '，血之灶火提高火伤' : ''),
      }
    },
  },
  effects: {
    paramita({ change, base, panel, snapshot, param, rules, build }, e) {
      const hp = snapshot('castHp', panel.hp)
      const ratio = param(e.talent!, e.param!)
      const cap = e.cap! * base.atk
      const atk = Math.min(cap, hp * ratio)
      change(e.name, { atk })
      record(rules, e.control!, {
        stat: 'atk', value: atk, cap, gap: missing(cap / ratio, hp, '点生命上限'),
        basis: ['战技 Lv.' + build.talents.skill, '生命上限 ' + number(hp), '转化率 ' + percent(ratio),
          '基础攻击力 ' + number(base.atk)],
      })
    },
    bloodBlossom({ rules, snapshot, panel }, e) {
      const hit = rules.hits.find(h => h.id === e.target)!
      modify(hit, { name: e.name, flat: snapshot('markedHp', panel.hp) * e.amount! })
      hit.note += '二命的安神秘法也可施加或刷新标记。'
    },
  },
}
