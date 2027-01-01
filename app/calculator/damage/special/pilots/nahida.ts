import { missing, modify, number, percent, record, type Logic, type Actor } from './runtime.ts'

const marked = ({ values }: Actor) => !!(values['actor.marked'] || values['actor.marks'])
const onField = ({ scene }: Actor) => !scene.values.backstage
const palace = ({ values }: Actor) => !!values['actor.palace']
// Karmic Oblivion shares the Burst and A4 bonuses with Tri-Karma.
// https://library.keqingmains.com/nahida/
const triKarma = ({ rules }: Actor) => rules.hits.filter(r => r.id === 'skill.3' || r.id === 'skill.karmic')
export const awakeningBonus = (extra: number) => ({ bonus: extra * .001, cr: extra * .0003 })

export const nahidaLogic: Logic = {
  when: {
    beforeC4: ({ build }) => build.constellation < 4,
    marked, onField,
    markedOnField: a => marked(a) && onField(a),
    alliedPalace: a => palace(a) && onField(a) && a.team.length > 0,
  },
  inputs: {
    'actor.marked': ({ scene }) => ({ value: +(scene.values['actor.marks'] !== 0) }),
    'actor.karmic': a => ({ value: +(!!a.scene.fullBuffs && palace(a)) }),
  },
  effects: {
    insight({ change, panel, values, rules }, e) {
      const ally = values['party.highestEm'] ?? 0
      const highest = Math.max(panel.em, ally)
      const em = Math.min(e.cap!, highest * e.amount!)
      change(e.name, { em })
      record(rules, e.control!, {
        stat: 'em', value: em, cap: e.cap,
        basis: [(ally > panel.em ? '队友最高精通 ' : '自身转化前精通 ') + number(highest), '转化率 ' + percent(e.amount!)],
        gap: em < e.cap! ? '队内最高精通还差 ' + number(Math.ceil(e.cap! / e.amount! - highest)) + ' 点' : undefined,
      })
    },
    coreCrit({ rules }, e) {
      const crit = { cr: e.amount!, cd: 1 }
      rules.reactionCrit = { burning: crit, bloom: crit, hyperbloom: crit, burgeon: crit }
      rules.notes.push('二命使标记目标受到的燃烧及草原核系列反应按 20% 暴击率、100% 暴击伤害计算。')
    },
    awakening(a, e) {
      const em = a.rules.changes!.reduce((n, x) => n + (x.bonuses.em ?? 0), a.panel.em)
      const extra = Math.min(e.cap!, em - e.offset!)
      if (extra > 0) for (const hit of triKarma(a)) {
        modify(hit, { name: e.name, ...awakeningBonus(extra) })
      }
    },
    palace(a, e) {
      const { rules, team, build, param } = a
      const count = (element: string) => team.filter(el => el === element).length + Number(build.constellation >= 1)
      const bonus = (element: string, start: number) => {
        const n = count(element)
        return palace(a) && n ? param('burst', start + (n >= 2 ? 1 : 0)) : 0
      }
      const duration = param('burst', 7) + bonus('水', 5)
      const interval = param('skill', 5) - bonus('雷', 3)
      rules.notes.push(palace(a)
        ? '心景幻成无直接伤害。领域持续 ' + +duration.toFixed(3) + ' 秒，灭净三业触发间隔 ' + +interval.toFixed(4) + ' 秒。'
        : '心景幻成无直接伤害。开启摩耶之殿后按队伍火、雷、水人数计算增益。')
      const pyro = bonus('火', e.param!)
      const field = rules.controls.find(c => c.key === 'actor.palace')
      if (field?.value) {
        field.basis = ['爆发 Lv.' + build.talents.burst + ' · 领域持续 ' + +duration.toFixed(3)
          + ' 秒 · 灭净三业间隔 ' + +interval.toFixed(4) + ' 秒']
        if (pyro) record(rules, field.key, {
          stat: 'bonus', label: '灭净三业增伤', value: pyro, cap: param('burst', e.param! + 1),
          basis: ['火元素计 ' + Math.min(2, count('火')) + ' 人'], gap: missing(2, count('火'), '名火元素队友'),
        })
      }
      if (pyro) for (const row of triKarma(a)) modify(row, { name: e.name, bonus: pyro })
    },
  },
}
