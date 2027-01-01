import { modify, number, percent, record, type Actor, type Logic } from './runtime.ts'

export const absorbed = ['pyro', 'hydro', 'electro', 'cryo'] as const
export const colors = ['火', '水', '雷', '冰']
const element = (a: Actor, key: string) => absorbed[(a.values[key] ?? 0) - 1]

export const kazuhaLogic: Logic = {
  when: Object.fromEntries(absorbed.map(el => ['absorbed.' + el, (a: Actor) =>
    el === element(a, 'actor.skillElement') || el === element(a, 'actor.burstElement') ||
      (!a.scene.fullBuffs && !!a.scene.values['actor.swirl.' + el])])),
  effects: {
    absorb(a, e) {
      const row = a.rules.hits.find(h => h.id === e.target)!
      row.element = element(a, e.control!)!
      const control = a.rules.controls.find(c => c.key === e.control)!
      const level = row.group === 'burst' ? '爆发 Lv.' + a.build.talents.burst + ' · ' : ''
      control.basis = [level + colors[control.value - 1] + '元素附伤每次为攻击力的 ' + percent(row.terms[0]!.ratio)]
    },
    // Key's proportional EM cannot be converted a second time.
    // https://library.keqingmains.com/evidence/characters/anemo/kazuha/
    swirl({ panel, convertedEm = 0, rules, change, snapshot, values }, e) {
      if (convertedEm) rules.notes.push('圣显之钥按生命值转化的精通不计入风物之诗咏，仍计入扩散反应。')
      for (const [i, el] of absorbed.entries()) {
        if (!values['actor.swirl.' + el]) continue
        const em = snapshot('swirlEm.' + el, panel.em - convertedEm)
        const value = e.amount! * em
        change(e.name + ' · ' + colors[i], { [el]: value })
        record(rules, 'actor.swirl.' + el, {
          stat: el, value, basis: ['扩散时有效精通 ' + number(em)],
        })
      }
    },
    crimson({ panel, rules }, e) {
      const bonus = panel.em * e.amount!
      record(rules, e.control!, {
        stat: 'bonus', label: '普攻、重击与下落增伤', value: bonus, basis: ['精通 ' + number(panel.em)],
      })
      for (const row of rules.hits) if (row.group === 'normal' || row.kind === 'plunge') {
        modify(row, { name: e.name, bonus })
      }
    },
    // Direct damage uses cast-time attributes, while Swirl uses live EM.
    // https://keqingmains.com/kazuha/
    autumnField(a, e) {
      const { rules, panel, legacy, snapshot } = a
      if (!legacy('castStats')) return
      function percent(key: string, current: number) {
        const value = legacy(key, -1, -1, 2000)
        return value < 0 ? 0 : value / 100 - current
      }
      const atk = snapshot('castAtk', panel.atk) - panel.atk
      const cr = percent('castCr', panel.cr)
      const cd = percent('castCd', panel.cd)
      for (const row of rules.hits) if (row.group === e.target) {
        const el = row.element
        const swirl = rules.changes!.reduce((n, x) => n + (x.bonuses[el] ?? 0), 0)
        const bonus = el === 'anemo' ? percent('castAnemo', panel.anemo)
          : percent('castBonus.' + el, panel[el] + swirl)
        modify(row, { name: e.name, flat: atk * row.terms[0]!.ratio, cr, cd, bonus })
      }
    },
  },
}
