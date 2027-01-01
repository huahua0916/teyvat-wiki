import { actor, claymore, hit, identity, numerals } from './shared.ts'
import { dilucLogic } from '../../special/pilots/diluc.ts'
import type { Profile } from '../../special/pilots/runtime.ts'

const timing = '与上段相隔满 2 秒且不足 4 秒时，仅强化本段战技'

export const diluc: Profile = {
  ...identity('10000016', 'pyro'),
  controls: [
    actor('dawn', '黎明火元素附魔', '普攻、重击和下落攻击转为火伤', { full: 1 }),
    actor('embers', '二命 · 10 秒内有效受击层数', '每层提高 10% 攻击力和 5% 攻速，每 1.5 秒最多叠一层',
      { constellation: 2, max: 3, unit: '层' }),
    actor('blade', '六命 · 本次普攻享受战技强化', '施放战技后 6 秒内，接下来两次普攻的伤害和攻速提高 30%',
      { constellation: 6, full: 1 }),
    ...[2, 3].map(n => actor('timed' + n, '四命 · 第' + numerals[n - 1] + '段流火焦灼', timing,
      { constellation: 4, full: 1 })),
  ],
  hits: [
    ...claymore(),
    ...[1, 2, 3].map(n => hit('skill', n, '逆焰之刃 · 第' + numerals[n - 1] + '段', 'pyro', {
      main: true,
    })),
    hit('burst', 1, '黎明 · 斩击', 'pyro', { main: true }),
    hit('burst', 2, '黎明 · 持续伤害', 'pyro', { main: true }),
    hit('burst', 3, '黎明 · 爆裂', 'pyro', { main: true }),
  ],
  effects: [
    { name: '黎明', type: 'infusion', control: 'actor.dawn' },
    { name: '熔毁之翼', type: 'stat', control: 'actor.dawn', ascension: 4, stat: 'pyro', amount: .2 },
    { name: '二命 · 炙热余烬', type: 'baseAtk', constellation: 2, control: 'actor.embers', amount: .1 },
    { name: '六命 · 清算黑暗的炎之剑', type: 'bonus', target: 'normal', constellation: 6, control: 'actor.blade', amount: .3 },
    ...[2, 3].map(n => ({ name: '四命 · 流火焦灼', type: 'bonus', constellation: 4,
      control: 'actor.timed' + n, target: 'skill.' + n, amount: .4 })),
    // Dawn always gets A4 even if the separate preview of follow-up attacks is outside its window.
    { name: '熔毁之翼 · 黎明自身', type: 'bonus', when: '!actor.dawn', ascension: 4, target: 'burst', amount: .2 },
    { name: '一命 · 罪罚裁断', type: 'conviction', constellation: 1, when: 'healthyEnemy', amount: .15 },
  ],
  logic: dilucLogic,
}
