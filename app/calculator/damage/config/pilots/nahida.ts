import { actor, combo, hit, identity, party, plunge, term } from './shared.ts'
import { nahidaLogic } from '../../special/pilots/nahida.ts'
import type { Profile } from '../../special/pilots/runtime.ts'

export const nahida: Profile = {
  ...identity('10000073', 'dendro'),
  controls: [
    actor('marks', '四命 · 蕴种印目标数', '首个标记提高 100 点精通，每多标记一名再提高 20 点', {
      constellation: 4, choices: ['无标记', '1 名', '2 名', '3 名', '4 名及以上'], value: 1, full: 4,
    }),
    actor('marked', '目标带有蕴种印', '目标受到元素反应影响或草原核伤害时，触发灭净三业', { when: 'beforeC4', value: 1 }),
    actor('palace', '队伍处于摩耶之殿内', c => '火提高灭净三业伤害，雷缩短触发间隔，水延长领域'
      + (c >= 1 ? '，一命各多计一人' : ''), { full: 1 }),
    party('highestEm', '队友最高精通', { ascension: 1, when: 'alliedPalace', max: 5000, hint: '取队内最高精通的 25% 提供给场上角色，最多 250 点' }),
    actor('catalyzed', '二命 · 标记目标在 8 秒内已受到激化影响', '降低带有蕴种印的目标的防御力', { constellation: 2, when: 'marked' }),
    actor('karmic', '六命 · 爆发后 10 秒内普攻或重击命中标记目标', '业障除每次按 200% 攻击力与 400% 元素精通造成战技伤害',
      { constellation: 6, when: 'markedOnField', full: 1 }),
  ],
  hits: [
    ...combo('dendro', [1, 2, 3, 4]),
    hit('normal', 5, '行相 · 重击', 'dendro', { kind: 'charged' }),
    ...plunge('dendro', 7),
    hit('skill', 1, '所闻遍计 · 点按', 'dendro', { main: true }),
    hit('skill', 2, '所闻遍计 · 长按', 'dendro', { main: true }),
    hit('skill', 3, '灭净三业', 'dendro', {
      main: true, when: 'marked', terms: [term('skill', 3), term('skill', 4, 'em')],
      note: '按标记目标触发反应或受到草原核伤害后，单次触发计算。',
    }),
    {
      id: 'skill.karmic', label: '六命 · 灭净三业·业障除', group: 'skill', kind: 'skill', element: 'dendro',
      constellation: 6, when: 'actor.karmic', terms: [{ stat: 'atk', ratio: 2 }, { stat: 'em', ratio: 4 }],
      note: '每 0.2 秒最多一次，单个目标至多六次，不随附近标记数量翻倍。',
    },
  ],
  effects: [
    { name: '四命 · 比量现行之茎', type: 'beforeWeapon', constellation: 4, control: 'actor.marks', stat: 'em', offset: 80, amount: 20 },
    { name: '净善摄受明论', type: 'insight', ascension: 1, control: 'actor.palace', when: 'onField', amount: .25, cap: 250 },
    { name: '二命 · 正等善见之根', type: 'coreCrit', constellation: 2, when: 'marked', amount: .2 },
    { name: '二命 · 激化减防', type: 'defense', constellation: 2, control: 'actor.catalyzed', amount: .3 },
    { name: '慧明缘觉智论', type: 'awakening', ascension: 4, when: 'marked', offset: 200, cap: 800 },
    { name: '摩耶之殿 · 火', type: 'palace', talent: 'burst', param: 1 },
  ],
  logic: nahidaLogic,
}
