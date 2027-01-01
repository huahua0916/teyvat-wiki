import { characterConfigs } from './characters/index.ts'
import { travelerResonances } from './attributes.ts'
import type { ConditionLinks, Subcondition } from '../condition-list.ts'

// These links describe the layout only. A condition's own rule still decides
// when it applies. Beidou accepts manual counter stacks only when her automatic
// full-stack trigger is disabled or has yet to unlock.
const groups: Record<string, ConditionLinks> = {
  24: {
    'actor.counter': { parent: 'actor.perfect' },
    'actor.stellar': { parent: 'actor.breaker' },
  },
  26: { 'actor.evil': { parent: 'actor.mask', label: '降魔·平妖大圣层数' } },
  32: { 'actor.above70': { parent: 'actor.inspire' } },
  38: {
    'actor.leap': { parent: 'actor.silver', label: '四命 · 跳跃摧毁' },
    'actor.destroy': { parent: 'actor.silver', label: '六命 · 爆发摧毁' },
  },
  52: {
    'party.electroEnergy': { parent: 'party.gather', label: '雷元素队友爆发总消耗' },
    'party.otherEnergy': { parent: 'party.gather', label: '其他元素队友爆发总消耗' },
    'party.wishes': { parent: 'party.gather', label: '万千的愿望触发次数' },
  },
  60: { 'actor.diceTime': { parent: 'actor.dice', label: '已持续时间' } },
  62: { 'actor.rush': { parent: 'actor.coil' } },
  63: { 'actor.quillActive': { parent: 'actor.quill' } },
  70: {
    'actor.seed': { parent: 'actor.chalice' },
    'actor.moon': { parent: 'actor.chalice' },
    'actor.bloom': { parent: 'actor.chalice' },
  },
  76: { 'actor.wisdom': { parent: 'actor.prayer' } },
  80: { 'actor.detect': { parent: 'actor.wind' } },
  81: { 'actor.craft': { parent: 'actor.dome', label: '工艺家的奇想层数' } },
  102: { 'actor.first': { parent: 'actor.waves', label: '一命 · 首次巨浪鲨鲨撕咬' } },
  107: { 'actor.white': { parent: 'actor.soul' } },
  131: {
    'actor.blessing': { parent: 'actor.gift' },
    'actor.pioneer': { parent: 'actor.blessing' },
  },
  132: { 'actor.huntHits': { parent: 'actor.hunt', label: '饵铃与转化誓锤命中次数' } },
  149: { 'actor.sealed': { parent: 'actor.medal', label: '仍在均分荣勋的队友数' } },
  风: { 'actor.firstCut': { parent: 'actor.skillElement' } },
  冰: { 'actor.crystal': { parent: 'actor.polarField' } },
}

export function characterGroups(key: string): ConditionLinks {
  const [id, variant] = key.split('-')
  const code = Number(id) - 10000000
  const links: Record<string, Subcondition> = { ...groups[variant ?? code] }
  const spec = characterConfigs[key]
  if (spec?.rules.some(rule => rule.control?.key === 'actor.polestar')) {
    // Parallel attack forms use polarField independently of radiance. Only
    // Beidou, Diona and Mitya expose the original trigger in their controls.
    const parent = code === 24 ? 'actor.stellar' : code === 39 || code === 136 ? 'actor.radiance' : 'actor.polarField'
    links['actor.polestar'] = { parent, label: '冰雷附着次数' }
  }
  if (spec?.party?.witch) {
    links['party.witchAlly'] = { parent: 'party.witch', hint: '该队友也需完成课业' }
  }
  if (variant && (code === 5 || code === 7)) {
    for (const el of Object.keys(travelerResonances)) {
      if (el !== variant) links['party.visited' + el] = { parent: 'party.travelerUnlocked' }
    }
  }
  return links
}
