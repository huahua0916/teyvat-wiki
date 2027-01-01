// Both damage views use the same tiers and bonuses. Their saved trigger
// keys differ, so the adapters keep those keys local to each view.
export const moonOptions = ['无月兆', '初辉', '满辉']
export const fullMoonLevel = moonOptions.length - 1

export const moonBuffs = {
  15041: {
    stat: 'cr', step: .15, label: '4 秒内在场获得蓄念',
    hint: '仅影响本套装，初辉加 15% 暴击率，满辉加 30%',
  },
  15042: {
    stat: 'em', step: 60, label: '8 秒内已造成元素伤害',
    hint: '仅影响本套装，初辉加 60 点精通，满辉加 120 点',
  },
} as const
