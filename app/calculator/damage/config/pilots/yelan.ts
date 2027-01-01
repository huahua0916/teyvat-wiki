import { actor, hit, identity, numerals, plunge } from './shared.ts'
import { yelanLogic } from '../../special/pilots/yelan.ts'
import type { Profile } from '../../special/pilots/runtime.ts'

export const yelan: Profile = {
  ...identity('10000060', 'hydro'),
  controls: [
    actor('lifeline', '四命 · 25 秒内已引爆标记数', '每引爆一个标记，生命上限提高 10%',
      { constellation: 4, max: 4, full: 4, unit: '个' }),
    actor('dice', '玄掷玲珑持续中', '场上角色伤害提高 1%，每秒再提高 3.5%，不影响爆发施放伤害', {
      when: 'onField', ascension: 4, full: 1,
    }),
    actor('diceTime', '玄掷玲珑已持续', '妙转随心按命中时的整秒数计算', {
      when: 'actor.dice', unit: '秒', max: 14, full: 14,
    }),
    actor('weakspot', '瞄准射击命中弱点（含满蓄力）', '瞄准射击必定暴击，破局矢除外'),
  ],
  hits: [
    ...[1, 2, 3, 4].map(n => hit('normal', n, '普攻' + numerals[n - 1] + '段', 'physical')),
    hit('normal', 5, '瞄准射击', 'physical', { kind: 'charged' }),
    hit('normal', 6, '满蓄力瞄准射击', 'hydro', { kind: 'charged' }),
    hit('normal', 7, '破局矢', 'hydro', { kind: 'charged', main: true }, 'hp'),
    {
      id: 'normal.mastermind', group: 'normal', kind: 'charged', element: 'hydro', label: '六命 · 特殊破局矢',
      constellation: 6, terms: [{ stat: 'hp', talent: 'normal', param: 7, factor: 1.56 }], main: true,
      note: '施放爆发后 20 秒内替代常态普攻，至多发射 5 枚，各按破局矢的 156% 计重击。',
    },
    ...plunge('physical', 8),
    hit('skill', 1, '络命丝爆发', 'hydro', { main: true }, 'hp'),
    hit('burst', 1, '渊图玲珑骰 · 施放', 'hydro', { note: '施放时重置妙转随心的旧增益。' }, 'hp'),
    hit('burst', 2, '玄掷玲珑伤害', 'hydro', { main: true }, 'hp'),
    {
      id: 'burst.arrow', group: 'burst', kind: 'burst', element: 'hydro', label: '二命 · 额外水箭',
      constellation: 2, terms: [{ stat: 'hp', ratio: .14 }], main: true, note: '每 1.8 秒至多触发一次。',
    },
  ],
  effects: [
    { name: '四命 · 诓惑者，接树移花', type: 'beforeWeapon', constellation: 4, control: 'actor.lifeline', stat: 'hpPct', amount: .1 },
    { name: '妙转随心', type: 'adapt', offset: .01, amount: .035, cap: .5 },
  ],
  logic: yelanLogic,
}
