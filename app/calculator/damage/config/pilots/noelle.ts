import { actor, claymore, hit, identity } from './shared.ts'
import { noelleLogic } from '../../special/pilots/noelle.ts'
import type { Profile } from '../../special/pilots/runtime.ts'

export const noelle: Profile = {
  ...identity('10000034', 'geo'),
  controls: [
    actor('sweeping', '大扫除强化生效', c => '普攻、重击和下落攻击转为岩伤。防御转攻击不影响施放时的两段伤害'
      + (c >= 6 ? '。六命额外转化 50% 防御力' : ''), { full: 1 }),
    actor('shieldEnd', '四命 · 护心铠破碎或到期', '造成一次相当于攻击力 400% 的岩元素伤害', { constellation: 4, full: 1 }),
  ],
  hits: [
    ...claymore(),
    hit('skill', 6, '护心铠 · 生成', 'geo', { main: true }, 'def'),
    {
      id: 'skill.break', group: 'skill', kind: 'skill', label: '四命 · 护心铠爆裂', element: 'geo',
      terms: [{ stat: 'atk', ratio: 4 }], when: 'actor.shieldEnd', constellation: 4,
      note: '护盾破碎或到期时，按当时攻击力仅结算一次。',
    },
    hit('burst', 1, '大扫除 · 爆发伤害', 'geo', { main: true }),
    hit('burst', 2, '大扫除 · 技能伤害', 'geo', { main: true }),
  ],
  effects: [
    { name: '大扫除防御转攻击', control: 'actor.sweeping', type: 'sweeping', stat: 'def', talent: 'burst', param: 3, amount: .5 },
    { name: '大扫除', type: 'infusion', control: 'actor.sweeping' },
    { name: '二命 · 旋风女仆', type: 'bonus', constellation: 2, target: 'charged', amount: .15 },
  ],
  logic: noelleLogic,
}
