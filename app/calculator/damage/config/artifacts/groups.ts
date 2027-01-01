import type { ConditionLinks } from '../../condition-list.ts'

// Both damage views keep their existing saved keys. Only fields whose effect
// requires a nonzero parent belong here. The two Scroll buffs can expire
// separately and share an element picker, so neither is a child of the other.
export const artifactGroups: ConditionLinks = {
  'artifact.15023.layers': { parent: 'artifact.15023.burst', label: '生命降低次数' },
  'artifact.15026.same': { parent: 'artifact.15026.reaction', label: '同元素队友' },
  'artifact.15026.other': { parent: 'artifact.15026.reaction', label: '异元素队友' },
  'artifact.15033.heal': { parent: 'artifact.15033.wave', label: '已记录治疗量' },
  'artifact.15034.crystal': { parent: 'artifact.15034.skill', label: '结晶盾或月笼强化' },
  'artifact.15040.burst': { parent: 'artifact.15040.empty', label: '6 秒内造成爆发伤害' },
  'artifact.15040.normal': { parent: 'artifact.15040.empty', label: '6 秒内造成普攻伤害' },
  'artifact.15041.lunar': { parent: 'artifact.15041.moon', label: '4 秒内在场获得蓄念' },
  'artifact.15042.elemental': { parent: 'artifact.15042.moon', label: '8 秒内已造成元素伤害' },
  'artifact.15044.witch': { parent: 'artifact.15044.hit', label: '已完成魔女的课业' },
  'artifact.15045.skill': { parent: 'artifact.15045.witch', label: '20 秒内已施放战技' },
  'artifact.15045.hex': { parent: 'artifact.15045.skill', label: '魔导·秘仪生效' },

  vermillionStacks: { parent: 'vermillion', label: '生命降低次数' },
  ptGildedSame: { parent: 'ptGilded', label: '同元素队友' },
  ptGildedOther: { parent: 'ptGilded', label: '异元素队友' },
  songHeal: { parent: 'songWave', label: '已记录治疗量' },
  // Ganyu sets whether each gain is available. The roster sets whether a
  // recent hit has cancelled the opposite gain. Keep the labels distinct.
  finaleNormal: { parent: 'finaleZero', label: '普攻增益可用' },
  finaleBurst: { parent: 'finaleZero', label: '爆发增益可用' },
  ptMoonCrit: { parent: 'ptMoonCritLevel', label: '4 秒内在场获得蓄念' },
  ptMoonEM: { parent: 'ptMoonEMLevel', label: '8 秒内已造成元素伤害' },
}
