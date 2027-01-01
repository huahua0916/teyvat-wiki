import { actor, combo, hit, identity, party, plunge } from './shared.ts'
import { raidenLogic } from '../../special/pilots/raiden.ts'
import type { Profile } from '../../special/pilots/runtime.ts'

export const raiden: Profile = {
  ...identity('10000052', 'electro'),
  controls: [
    actor('eye', '雷罚恶曜之眼生效', '按爆发能量消耗提高梦想一刀和梦想一心的伤害', { full: 1 }),
    party('gather', '按队友消耗与微粒估算愿力', { when: 'canGather', hint: '自动计算愿力，关闭后可在角色页手动设置' }),
    party('electroEnergy', '雷元素队友爆发累计消耗', { when: 'electroAlly', max: 600, unit: '点',
      hint: c => '不含雷电将军自身' + (c >= 1 ? '，一命起每点能量获得的愿力提高 80%' : '') }),
    party('otherEnergy', '其他元素队友爆发累计消耗', { when: 'otherAlly', max: 600, unit: '点',
      hint: c => '合计非雷元素队友的消耗' + (c >= 1 ? '，一命起每点能量获得的愿力提高 20%' : '') }),
    party('wishes', '万千的愿望有效触发次数', { when: 'party.gather', ascension: 1, max: 30, hint: '仅统计满足 3 秒间隔的次数' }),
    actor('resolve', '爆发施放时的愿力', '每层增加梦想一刀和梦想一心的攻击力倍率', { when: '!party.gather', max: 60, full: 60, unit: '层' }),
    actor('musou', '二命 · 战技及武器追加伤害在梦想一心期间命中', '让战技和武器附伤也享受斩铁断金，爆发伤害始终生效',
      { when: 'onField', constellation: 2, full: 1 }),
    party('visitor', '联机 · 其他玩家触发协同攻击', { hint: '该次协同攻击造成原伤害的 20%' }),
  ],
  hits: [
    ...combo('physical', [1, 2, 3, [4, 5], 6]),
    hit('normal', 7, '长枪重击', 'physical', { kind: 'charged' }),
    ...plunge('physical', 9),
    hit('skill', 1, '神变·恶曜开眼', 'electro', { main: true }),
    hit('skill', 2, '雷罚恶曜之眼 · 协同攻击', 'electro', { main: true, note: '每 0.9 秒至多一次，单列一次实际触发的伤害。' }),
    hit('burst', 1, '梦想一刀', 'electro', { main: true }),
    ...combo('electro', [5, 6, 7, [8, 9], 10], 'burst'),
    hit('burst', 11, '梦想一心 · 重击第一击', 'electro'),
    hit('burst', 12, '梦想一心 · 重击第二击', 'electro'),
    ...plunge('electro', 14, 'burst'),
  ],
  effects: [
    { name: '诸愿百眼之轮', type: 'resolve', target: 'burst', talent: 'burst', param: 4, cap: 60 },
    { name: '雷罚恶曜之眼', type: 'eye', control: 'actor.eye', target: 'burst', talent: 'skill', param: 4 },
    { name: '二命 · 斩铁断金', type: 'pierce', constellation: 2, amount: .6 },
    { name: '队伍外角色触发', type: 'visitor', control: 'party.visitor', target: 'skill.2', amount: .2 },
  ],
  logic: raidenLogic,
}
