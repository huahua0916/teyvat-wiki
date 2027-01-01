import { actor, combo, hit, identity, plunge } from './shared.ts'
import { hutaoLogic } from '../../special/pilots/hutao.ts'
import type { Profile } from '../../special/pilots/runtime.ts'

export const hutao: Profile = {
  ...identity('10000046', 'pyro'),
  controls: [
    actor('low', '生命值不高于 50%', '安神秘法的回复量提高，伤害分两档展示', { full: 1 }),
    actor('paramita', '处于彼岸蝶舞状态', '普攻、重击和下落攻击转为火伤，按开启时生命上限提高攻击力，最多为基础攻击力的 4 倍', { full: 1 }),
    actor('butterfly', '六命 · 降至 25% 以下或承受致命伤后的 10 秒内', '提高暴击率，每 60 秒最多触发一次', { constellation: 6 }),
  ],
  hits: [
    ...combo('physical', [1, 2, 3, 4, [5, 6], 7]),
    hit('normal', 8, '往生秘传枪法 · 重击', 'physical', { kind: 'charged', main: true }),
    ...plunge('physical', 10),
    hit('skill', 3, '血梅香', 'pyro', {
      main: true, note: '同一目标只能有一个血梅香，每 4 秒一次。',
    }),
    hit('burst', 1, '安神秘法', 'pyro', {
      main: true, note: '按命中时生命值判定，恰好 50% 也使用低血量倍率。',
    }),
  ],
  effects: [
    { name: '彼岸蝶舞 · 生命转攻击', type: 'paramita', control: 'actor.paramita', stat: 'hp', talent: 'skill', param: 2, cap: 4 },
    { name: '彼岸蝶舞取开启时生命上限，转化的攻击力不超过基础攻击力的四倍。', type: 'note', control: 'actor.paramita' },
    { name: '彼岸蝶舞', type: 'infusion', control: 'actor.paramita' },
    { name: '血之灶火', type: 'stat', control: 'actor.low', ascension: 4, stat: 'pyro', amount: .33 },
    { name: '六命 · 幽蝶能留一缕芳', type: 'stat', control: 'actor.butterfly', constellation: 6, stat: 'cr', amount: 1 },
    { name: '二命 · 最不安神晴又复雨', type: 'bloodBlossom', constellation: 2, target: 'skill.3', stat: 'hp', amount: .1 },
    { name: '安神秘法 · 低血量', type: 'alternate', control: 'actor.low', target: 'burst.1', talent: 'burst', param: 2 },
  ],
  logic: hutaoLogic,
}
