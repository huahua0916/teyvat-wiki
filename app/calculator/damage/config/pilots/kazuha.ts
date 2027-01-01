import { actor, combo, hit, identity, plunge, term } from './shared.ts'
import { kazuhaLogic, colors, absorbed } from '../../special/pilots/kazuha.ts'
import type { Profile } from '../../special/pilots/runtime.ts'

export const kazuha: Profile = {
  ...identity('10000047', 'anemo'),
  controls: [
    actor('hold', '千早振施放方式', '长按时起跳伤害更高，坠地高度可单独选择', { choices: ['点按', '长按'], full: 1 }),
    actor('height', '乱岚拨止坠地高度', '高空坠地时风伤更高，转化附伤不变', { choices: ['低空', '高空'], value: 1 }),
    actor('skillElement', '千早振 · 施放时接触元素', '乱岚拨止额外造成一次对应元素伤害，按下落攻击结算',
      { choices: ['无', ...colors], ascension: 1 }),
    actor('burstElement', '流风秋野 · 首次转化元素', '流风秋野额外造成对应元素伤害', { choices: ['无', ...colors] }),
    actor('field', '二命 · 流风秋野持续期间', '提高万叶的元素精通，与领域内的加成不重复叠加', { constellation: 2, full: 1 }),
    ...absorbed.map((el, i) => actor('swirl.' + el, '风物之诗咏 · 8 秒内已扩散' + colors[i],
      '每点元素精通使对应元素伤害提高 0.04%', { ascension: 4, when: 'absorbed.' + el })),
    actor('crimson', '六命 · 施放千早振或万叶之一刀后 5 秒内', '获得风元素附魔，每点精通使普攻、重击和下落攻击伤害提高 0.2%',
      { constellation: 6, full: 1 }),
  ],
  hits: [
    ...combo('physical', [1, 2, [3, 4], 5]),
    hit('normal', 6, '普攻五段', 'physical'),
    ...[7, 8].map(n => hit('normal', n, '重击第 ' + (n - 6) + ' 击', 'physical', { kind: 'charged' })),
    ...plunge('physical', 10),
    hit('skill', 1, '千早振 · 点按', 'anemo', { main: true, when: '!actor.hold' }),
    hit('skill', 3, '千早振 · 长按', 'anemo', { main: true, when: 'actor.hold' }),
    {
      id: 'skill.midare.collision', label: '乱岚拨止 · 下坠期间', group: 'skill', kind: 'plunge', element: 'anemo',
      terms: [term('normal', 10)], note: '仅计算下落路径上碰到敌人时的一次伤害。',
    },
    {
      id: 'skill.midare', label: '乱岚拨止 · 低空', group: 'skill', kind: 'plunge', element: 'anemo',
      terms: [term('normal', 11)], main: true, note: '取普通攻击天赋的下落倍率，按下落攻击增伤结算。',
    },
    {
      id: 'skill.absorb', label: '相闻之剑法 · 转化附伤', group: 'skill', kind: 'plunge', element: 'anemo',
      terms: [{ stat: 'atk', ratio: 2 }], when: 'actor.skillElement', main: true, note: '仅计一次接触元素转化，扩散反应单独计算。',
    },
    hit('burst', 1, '万叶之一刀 · 斩击', 'anemo', { main: true }),
    hit('burst', 2, '流风秋野 · 持续风伤', 'anemo', { main: true }),
    hit('burst', 3, '流风秋野 · 转化附伤', 'anemo', { main: true, when: 'actor.burstElement' }),
  ],
  effects: [
    { name: '二命 · 山岚残芯', type: 'beforeWeapon', constellation: 2, control: 'actor.field', stat: 'em', amount: 200 },
    { name: '乱岚拨止 · 高空', type: 'alternate', control: 'actor.height', target: 'skill.midare', talent: 'normal', param: 12 },
    { name: '相闻之剑法', type: 'absorb', control: 'actor.skillElement', target: 'skill.absorb' },
    { name: '流风秋野', type: 'absorb', control: 'actor.burstElement', target: 'burst.3' },
    { name: '风物之诗咏', type: 'swirl', ascension: 4, stat: 'em', amount: .0004 },
    { name: '血赤叶红', type: 'infusion', constellation: 6, control: 'actor.crimson' },
    { name: '六命 · 血赤叶红', type: 'crimson', constellation: 6, control: 'actor.crimson', stat: 'em', amount: .002 },
    { name: '万叶之一刀施放面板差额', type: 'autumnField', target: 'burst' },
    { name: '流风秋野的直接伤害取施放时面板，扩散取命中时精通。', type: 'note' },
  ],
  logic: kazuhaLogic,
}
