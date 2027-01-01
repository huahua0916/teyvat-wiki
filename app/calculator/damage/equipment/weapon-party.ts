import { weaponConfigs } from '../config/weapons/index.ts'
import { weaponFieldVisible } from '../config/weapons/groups.ts'
import { lunarPassive } from './weapon-defaults.ts'
import { burstCost, type WeaponParty } from '../../weapon-passive.ts'
import { loadoutMoonSign } from '../../equipment-party.ts'
import type { Control } from '../contract.ts'
import type { Gear } from './shared.ts'

// Match Ganyu's weapon trials. Missing settings describe the wearer alone,
// even when every actual party slot is occupied. weaponConditions has
// already merged saved values and this weapon's scene overrides.
export function weaponPartyFor({ profile, build }: Pick<Gear, 'profile' | 'build'>) {
  const controls: Control[] = []
  const { element, name, id } = profile.character
  const weapon = profile.weaponById.get(build.weaponId)!
  const prefix = 'weapon.' + weapon.id + '.'
  const setting = (key: string) => build.weaponTriggers?.values[key.slice(prefix.length)] ?? 0
  const counts: WeaponParty = {
    same: 0, other: 0, chain: 0, liyue: 0, hydro: 0, cryo: 0, electro: 0,
    elements: 1, moon: 0, totalEnergy: burstCost(profile.character),
  }
  function field(key: string, label: string, hint: string, unit = '人', min = 0, max = 3, choices?: string[]) {
    const raw = build.weaponTriggers?.values[key] ?? min
    const value = Number.isInteger(raw) ? Math.max(min, Math.min(max, raw)) : min
    const control: Control = {
      group: 'weapon', key: prefix + key, label: weapon.name + ' · ' + label,
      manual: true, min, max, value, choices, unit, hint,
    }
    // Party counters are separate from the weapon's normal triggers. Reuse
    // the merged trial settings, not the actual team's elements or Moon Sign.
    if (!weaponFieldVisible(control.key, setting)) return { ...control, value: min }
    controls.push(control)
    return control
  }
  function pair(first: Control, second: Control) {
    // Also enforce the cap on restored or externally supplied values.
    second.limit = 3 - first.value
    second.value = Math.min(second.value, second.limit)
    first.limit = 3 - second.value
    return [first.value, second.value] as const
  }

  const rule = weaponConfigs[weapon.id]
  switch (rule?.party) {
    case 'sameOther': {
      const [same, other] = pair(
        field('same', '同元素队友', '仅计' + element + '元素队友，不含' + name),
        field('other', '异元素队友', '每名非' + element + '元素队友提高' + (rule.otherStat === 'element' ? element + '伤' : '攻击力')),
      )
      counts.same = same
      counts.other = other
      break
    }
    case 'cryoElectro': {
      const [cryo, electro] = pair(
        field('cryo', '冰元素队友', '每名冰元素角色提高元素精通'),
        field('electro', '雷元素队友', '提高攻击力，辉映·星烁下改为提高精通'),
      )
      counts.cryo = cryo
      counts.electro = electro
      break
    }
    case 'liyue':
      counts.liyue = field('liyue', '璃月队友', '每人提高攻击力和暴击率，装备者另计').value
      break
    case 'hydro':
      counts.hydro = field('hydro', '水元素队友', '施放战技后额外提高生命上限，最多计 2 人').value
      break
    case 'elements':
      counts.elements = field('elements', '队伍元素种类', '包含自身，至少 3 种时提高元素精通', '种', 1, 4).value
      break
    case 'totalEnergy': {
      const cost = counts.totalEnergy
      counts.totalEnergy = field('totalEnergy', '队伍能量上限总和', '含' + name + '的 ' + cost + ' 点', '点', cost, cost + 300).value
      break
    }
    case 'moon': {
      if (rule.lunar && !lunarPassive({ profile, build })) break
      const min = loadoutMoonSign(id, { count: 0, moon: 0 }).min
      const hint = rule.lunar ? '满辉使武器的月曜反应增伤翻倍' : '触发元素反应后，满辉使加成翻倍'
      counts.moon = field('moon', '月兆状态', hint, '', min, 2, ['无月兆', '初辉', '满辉']).value
      break
    }
    case 'magicHand':
      counts.same = field('magicHand', '手法层数', '每名' + element + '元素角色计 1 层，包括' + name, '层', 1).value - 1
      break
    case 'vulture':
      counts.other = field('vulture', '异元素增益', '每名非' + element + '元素队友计 1 层', '层', 0, 2).value
      break
    case 'chain':
      counts.chain = field('chain', '碎链层数', '纳塔或非' + element + '元素队友每人计 1 层，纳塔装备者另计', '层').value
      break
  }
  return { counts, controls }
}
