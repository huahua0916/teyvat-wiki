import { modify, number, percent, record, type Logic } from './runtime.ts'

export const noelleLogic: Logic = {
  effects: {
    // Burst snapshots DEF. Both cast hits use the pre-conversion ATK,
    // while a later shield break uses the active ATK at the time of impact.
    // https://library.keqingmains.com/evidence/characters/geo/noelle
    sweeping({ build, rules, panel, param, snapshot, change }, e) {
      const c6 = build.constellation >= 6
      const def = snapshot('castDef', panel.def)
      const ratio = param(e.talent!, e.param!) + (c6 ? e.amount! : 0)
      const converted = def * ratio
      change(c6 ? '大扫除与六命防御转攻击' : e.name, { atk: converted })
      record(rules, e.control!, {
        stat: 'atk', value: converted,
        basis: ['爆发 Lv.' + build.talents.burst, '施放时防御力 ' + number(def), '转化率 ' + percent(ratio)],
      })
      for (const row of rules.hits) if (row.group === 'burst' && converted) {
        modify(row, { name: '施放时尚未转化的攻击力', flat: -converted * row.terms[0]!.ratio })
      }
    },
  },
}
