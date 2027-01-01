import type { Build, Stat } from '../../engine.ts'
import type { PartyInput, equipmentParty } from '../../equipment-party.ts'
import type { PanelCondition } from '../../panel-conditions.ts'
import { elementKeys } from '../../weapon-passive.ts'
import { ganyuEffects } from './pilots/ganyu.ts'

type Bonuses = Partial<Record<Stat, number>>
type AttributeState = {
  element: string
  build: Build
  party: ReturnType<typeof equipmentParty>
  input: PartyInput
  panel: Record<Stat, number>
  visited: string[]
  count: (element: string) => number
  /** Attack without the weapon's ATK conversion. Available after the weapon pass. */
  attack: number
}
export type Attribute = {
  name: string
  /** Human-readable summary for conversions that have no fixed bonus. */
  auditHint?: string
  onlyElement?: string
  requires?: 'party.travelerUnlocked'
  ascension?: number
  constellation?: number
  team?: boolean
  when?: (state: AttributeState) => boolean
  bonuses?: Bonuses | ((state: AttributeState) => Bonuses)
  other?: (state: AttributeState) => Record<string, number>
}
type AttributeProfile = {
  before?: Attribute[]
  after?: Attribute[]
  traveler?: boolean
  fontaineAt?: number
  // Only the standalone loadout uses saved panel conditions. Combat reads
  // the character's active conditions separately when resolving its hits.
  condition?: {
    ascension?: number
    key: string
    label: string
    name: string
    options: (build: Build) => Partial<PanelCondition>
  }
}

const onlyElement = (element:string) => ({
  onlyElement:element, when:(s:AttributeState) => s.element === element,
})

export const travelerResonances: Record<string, { bonuses: Bonuses, hint: string }> = {
  风: { bonuses: { cr: .10 }, hint: '暴击率提高 10%' },
  岩: { bonuses: { defPct: .20 }, hint: '防御力提高 20%' },
  雷: { bonuses: { er: .20 }, hint: '元素充能效率提高 20%' },
  草: { bonuses: { em: 60 }, hint: '元素精通提高 60 点' },
  水: { bonuses: { hpPct: .20 }, hint: '生命上限提高 20%' },
  火: { bonuses: { atkPct: .20 }, hint: '攻击力提高 20%' },
  冰: { bonuses: { cd: .20 }, hint: '暴击伤害提高 20%' },
}
const traveler: AttributeProfile = {
  traveler: true,
  before: [
    { name: '旅行者 · 历次共鸣', requires: 'party.travelerUnlocked', when: s => s.input.partyTraits?.travelerUnlocked === 1,
      bonuses: s => Object.assign({}, ...s.visited.map(el => travelerResonances[el]!.bonuses)) },
    { name: '风主 2 命', constellation: 2, ...onlyElement('风'), bonuses: { er: .16 } },
  ],
  after: [
    { name: '通明的冽冰', ascension: 4, ...onlyElement('冰'), auditHint: '攻击力的 8% 转为元素精通，上限 160 点。',
      bonuses: s => ({ em: Math.min(160, .08 * s.attack) }) },
  ],
}

const elements = ['火', '水', '雷', '冰']
export const attributeConfigs: Record<string, AttributeProfile> = {
  10000005: traveler,
  10000007: traveler,
  10000025: { before: [{ name: '虚实工笔', ascension: 4, bonuses: { hydro: .20 } }] },
  10000037: { condition: {
    key: 'field', label: '处于降众天华领域内', name: ganyuEffects.a4.name, ascension: ganyuEffects.a4.ascension,
    options: () => ({ bonuses: { cryo: ganyuEffects.a4.amount } }),
  } },
  10000039: { before: [{ name: '迪奥娜 6 命', constellation: 6, bonuses: { hpPct: .25 } }] },
  10000041: { after: [{ name: '托付于命运吧！', ascension: 4, auditHint: '元素充能效率的 20% 转为水元素伤害加成。',
    bonuses: s => ({ hydro: .20 * s.panel.er }) }] },
  10000046: { condition: {
    key: 'low', label: '生命值低于 50%', name: '血之灶火', ascension: 4,
    options: b => ({ linked: b.weaponId === 13501, bonuses: { pyro: .33 } }),
  } },
  10000052: {
    after: [{ name: '殊胜之御体', ascension: 4, auditHint: '元素充能效率超过 100% 的部分，按 40% 转为雷元素伤害加成。',
      bonuses: s => ({ electro: .40 * Math.max(0, s.panel.er - 1) }) }],
    condition: {
      key: 'eye', label: '雷罚恶曜之眼生效', name: '神变·恶曜开眼',
      options: b => ({ special: { 元素爆发伤害: Math.min(30, 21 + b.talents.skill) * .9 } }),
    },
  },
  10000054: { before: [{ name: '庙算无遗', bonuses: { cr: -1, healing: .25 } }] },
  10000060: { before: [{
    name: '猜先有方', ascension: 1, team: true, when: s => s.input.teamEnabled !== false,
    auditHint: '队伍包含 1 至 4 种元素时，生命上限分别提高 6%、12%、18%、30%。',
    bonuses: s => ({ hpPct: [.06, .12, .18, .30][s.party.elements.length - 1]! }),
  }] },
  10000070: { after: [{ name: '妮露 6 命', constellation: 6, auditHint: '每 1,000 点生命上限提高 0.6% 暴击率和 1.2% 暴击伤害，最多计入 50,000 点生命上限。', bonuses: s => {
    const hp = Math.min(50000, s.panel.hp)
    return { cr: hp * .000006, cd: hp * .000012 }
  } }] },
  10000079: { before: [{ name: '迪希雅 1 命', constellation: 1, bonuses: { hpPct: .20 } }] },
  10000088: {
    fontaineAt: 4,
    before: [{ name: '多样性调查', ascension: 4, team: true, auditHint: '每名枫丹队友提高 5% 治疗加成，每名其他队友提高 5% 冰元素伤害。', bonuses: ({ party }) => ({
      healing: .05 * party.fontaine, cryo: .05 * (party.count - party.fontaine),
    }) }],
  },
  10000091: { before: [{
    name: '互助关系网', ascension: 4, team: true,
    auditHint: '火、水、雷、冰元素队友每人提高 20% 攻击力，最多计 2 人。',
    bonuses: s => ({ atkPct: .20 * Math.min(2, elements.reduce((n, el) => n + s.count(el), 0)) }),
  }] },
  10000096: { after: [{ name: '唯力量可守护', ascension: 4, auditHint: '攻击力超过 1,000 点后，每 100 点提高 1% 所有元素抗性和物理抗性，最多 20%。', other: s => {
    const resist = Math.min(20, Math.max(0, (s.attack - 1000) / 100))
    return { 所有元素抗性: resist, 物理抗性: resist }
  } }] },
  10000107: { before: [{ name: '茜特菈莉 2 命', constellation: 2, bonuses: { em: 125 } }] },
  10000109: { after: [{ name: '梦见月瑞希 6 命', constellation: 6, auditHint: '元素精通超过 500 点后，每点提高 0.04% 暴击率和 0.16% 暴击伤害，额外精通最多计 500 点。', bonuses: s => {
    const em = Math.min(500, Math.max(0, s.panel.em - 500))
    return { cr: em * .0004, cd: em * .0016 }
  } }] },
  10000120: {
    before: [{ name: '菲林斯 4 命', constellation: 4, bonuses: { atkPct: .20 } }],
    after: [{ name: '幽焰的呢喃', ascension: 4, auditHint: '攻击力的 8% 转为元素精通，上限 160 点。四命起转化比例为 10%，上限 220 点。', bonuses: s => ({
      em: s.build.constellation >= 4 ? Math.min(220, .10 * s.attack) : Math.min(160, .08 * s.attack),
    }) }],
  },
  10000126: { before: [{
    name: '叠嶂峦岫出云', ascension: 4, team: true,
    auditHint: '每名岩元素队友提高 15% 防御力，每名水元素队友提高 60 点元素精通。',
    bonuses: s => ({ defPct: .15 * s.count('岩'), em: 60 * s.count('水') }),
  }] },
  10000128: { after: [{ name: '晓风的行军', ascension: 1, team: true, auditHint: '按火、水、雷、冰顺序选中队友的一种元素。每点攻击力提高 0.01% 风元素和所选元素伤害，上限 25%。', bonuses: s => {
    const el = elements.find(e => s.count(e))
    const amount = Math.min(.25, s.attack * .0001)
    return el ? { anemo: amount, [elementKeys[el]!]: amount } : {}
  } }] },
  10000130: { after: [{ name: '万类博物图鉴', ascension: 4, auditHint: '防御力的 5% 转为元素精通。', bonuses: s => ({ em: .05 * s.panel.def }) }] },
  10000133: { after: [{ name: '淑女的行事准则', ascension: 4, auditHint: '攻击力的 8% 转为元素精通，上限 160 点。', bonuses: s => ({ em: Math.min(160, .08 * s.attack) }) }] },
}
