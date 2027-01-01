import { modify, percent, record, type Logic } from './runtime.ts'

export const raidenLogic: Logic = {
  when: {
    canGather: ({ build, team, legacy }) => !!(build.ascension >= 1 || team.length || legacy('gather')),
    electroAlly: ({ values, team }) => !!values['party.gather'] && team.includes('雷'),
    otherAlly: ({ values, team }) => !!values['party.gather'] && team.some(el => el !== '雷'),
    onField: ({ scene }) => !scene.values.backstage,
  },
  effects: {
    resolve({ values, param, rules, legacy, build }, e) {
      let resolve = values['actor.resolve'] ?? 0
      const basis = ['爆发 Lv.' + build.talents.burst]
      const owner = values['party.gather'] ? 'party.gather' : 'actor.resolve'
      if (values['party.gather']) {
        const electro = values['party.electroEnergy'] ?? legacy('electroEnergy', 0, 0, 600)
        const other = values['party.otherEnergy'] ?? legacy('otherEnergy', 0, 0, 600)
        const wishes = values['party.wishes'] ?? 0
        const energy = build.constellation >= 1 ? electro * 1.8 + other * 1.2 : electro + other
        resolve = Math.min(e.cap!, energy * param('burst', e.param!) + wishes * 2)
        basis.push('每点能量基础愿力 ' + param('burst', e.param!))
        if (wishes) basis.push('微粒与晶球贡献 ' + wishes * 2 + ' 层')
        record(rules, 'party.gather', {
          stat: 'resolve', label: '愿力', value: resolve, cap: e.cap,
        })
        rules.notes.push('本次消耗 ' + +resolve.toFixed(4) + ' 层愿力，不含雷电将军自己的爆发消耗。')
      }
      const rest = +(e.cap! - resolve).toFixed(4)
      const slash = param('burst', 2), sword = param('burst', 3)
      record(rules, owner, {
        stat: 'bonus', label: '梦想一刀倍率', value: slash * resolve, cap: slash * e.cap!,
        basis, gap: rest > 0 ? '还差 ' + rest + ' 层愿力' : undefined,
      }, { stat: 'bonus', label: '梦想一心每击倍率', value: sword * resolve, cap: sword * e.cap!, basis })
      rules.extraModifiers = []
      if (resolve) for (const row of rules.hits) if (row.group === e.target) {
        const initial = row.id === 'burst.1'
        row.terms.push({ stat: 'atk', ratio: (initial ? slash : sword) * resolve })
        row.note = '愿力按' + (initial ? '梦想一刀' : '梦想一心') + '的每层系数计入攻击力倍率。'
      }
    },
    eye({ param, rules, build }, e) {
      const ratio = param('skill', e.param!), cost = param('burst', 20)
      const bonus = ratio * cost
      record(rules, e.control!, {
        stat: 'bonus', label: '爆发增伤', value: bonus,
        basis: ['战技 Lv.' + build.talents.skill, '爆发能量 ' + cost + ' 点', '每点增伤 ' + percent(ratio)],
      })
      for (const row of rules.hits) if (row.group === e.target) modify(row, { name: e.name, bonus })
    },
    // https://library.keqingmains.com/characters/electro/raiden-shogun
    pierce({ values, rules }, e) {
      const modifier = { name: e.name, ignoreDef: e.amount }
      if (values['actor.musou']) {
        rules.extraModifiers = [modifier]
        record(rules, 'actor.musou', { stat: 'ignoreDef', label: '战技与武器附伤无视防御', value: e.amount! })
      }
      for (const row of rules.hits) {
        if (row.group === 'burst' || (row.group === 'skill' && values['actor.musou'])) modify(row, modifier)
      }
    },
    visitor({ rules }, e) {
      modify(rules.hits.find(h => h.id === e.target)!, { name: e.name, multiplier: e.amount })
    },
  },
}
