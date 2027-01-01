import type { ConditionLinks } from '../../condition-list.ts'

// Use the same keys as the damage controls. Ganyu's dedicated bow calculator
// keeps its original save keys, including netMoon in the separate stacks bag.
export const weaponGroups: ConditionLinks = {
  'weapon.11435.progress': { parent: 'weapon.11435.skill', label: '移动进度（%）', hint: '' },
  'weapon.14525.layers': { parent: 'weapon.14525.skill', label: '炬中法度', hint: '触发元素反应时叠加' },
  'weapon.14525.star': { parent: 'weapon.14525.skill', label: '辉映·星超导', hint: '每层额外提高星超导暴击伤害' },
  'weapon.15415.layers': { parent: 'weapon.15415.platform', label: '冰伤命中层数', hint: '每层持续 6 秒' },
  'weapon.14430.hydro': { parent: 'weapon.14430.skill', hint: '含自身最多计 2 人' },
  'weapon.11433.moon': { parent: 'weapon.11433.reaction', hint: '' },
  'weapon.12433.moon': { parent: 'weapon.12433.reaction', hint: '' },
  'weapon.15433.moon': { parent: 'weapon.15433.reaction', hint: '' },
  'weapon.11517.empty': { parent: 'weapon.11517.cast', hint: '额外提高攻击力和暴击伤害' },
  'weapon.11518.hex': { parent: 'weapon.11518.blade', label: '魔导·秘仪', hint: '攻击力加成提高 75%' },
  'weapon.12514.night': { parent: 'weapon.12514.blaze', label: '夜魂加持', hint: '两项加成提高 75%' },
  'weapon.12515.hex': { parent: 'weapon.12515.layers', label: '魔导·秘仪', hint: '每层额外提高暴击伤害' },
  'weapon.14523.hex': { parent: 'weapon.14523.light', label: '魔导·秘仪', hint: '后台魔导角色获得一半增伤' },
  'weapon.15515.hex': { parent: 'weapon.15515.dayHit', label: '魔导·秘仪', hint: '命中后三类攻击各提升 2 档' },
  'weapon.14524.freeze': { parent: 'weapon.14524.layers', hint: '两项加成提高 75%，持续 5 秒' },
  'weapon.11437.starlight': { parent: 'weapon.11437.layers', label: '辉映·星烁', hint: '每层改为提高攻击力和星烁伤害' },
  'weapon.15513.grace': { parent: 'weapon.15513.layers', label: '失去满层未满 4 秒', hint: '保留爆发暴击率加成' },
  predator: { parent: 'playstation', label: '冰伤命中层数', hint: '每层持续 6 秒' },
  huntArrow: { parent: 'huntActive', label: '由本次箭矢触发' },
  netMoon: { parent: 'snare', hint: '' },
  ptHex: { parent: 'ptDayHit', hint: '命中后三类攻击各提升 2 档' },
}

// Filter only the calculated rows. A closed condition must not clear the
// user's selections in the build or trial, including in a comparison.
export function weaponFieldVisible(key: string, value: (key: string) => number) {
  // White Rain's grace is relevant even at zero stacks, but never at three.
  // Ganyu models each source of a stack separately instead of a single counter.
  if (key === 'heartGrace') return value('heartSkill') + value('heartBond') + value('heartHeal') < 3
  if (key === 'weapon.15513.grace') return value('weapon.15513.layers') < 3
  if (key === 'weapon.14525.star' && !value('weapon.14525.layers')) return false
  const group = weaponGroups[key]
  return !group || value(group.parent) > 0
}

export function visibleWeaponFields<T extends { key: string; value: number }>(fields: T[]): T[] {
  const value = (key: string) => fields.find(field => field.key === key)?.value ?? 0
  return fields.filter(field => weaponFieldVisible(field.key, value))
}
