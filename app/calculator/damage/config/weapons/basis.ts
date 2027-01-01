import type { Panel } from '../../contract.ts'
import type { Report } from '../../evaluate.ts'
import { burstCost, elementKeys } from '../../../weapon-passive.ts'
import { auraNames } from '../../scene.ts'
import { supportsStellar } from '../stellar.ts'
import { daybreakLevel } from './daybreak.ts'
import { weaponConfigs } from './index.ts'

// The benefit is always settled by the passive / hit engine. These lines
// identify the source of that benefit, including thresholds before rounding.
type Field = {
  key: string; value: number; min: number; max: number; unit?: string; choices?: string[]
  benefits: [string, string][]; basis: string[]
}
type Input = {
  id: number; refinement: number; fields: Field[]; panel: Partial<Panel>
  report?: Report; idle?: Partial<Panel>; fixed: [string, string][]; totals: [string, string][]
  bowProc?: { scaling: string; atk: number; ratio: number }
}
const decimal = (value: number) => String(Number(value.toFixed(4)))
const numberFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
const points = (value: number) => numberFormat.format(value)
const pct = (value: number) => decimal(value) + '%'
const panelPct = (value: number) => pct(Math.round(value * 10) / 10)
const current = (name: string, value: number, rate: number) =>
  '当前' + name + ' ' + points(value) + ' × ' + pct(rate)
const precision = (value: number) => Math.ceil(value - 1e-7)

function limit(name: string, amount: number, required: number, cap: string, unit = '点') {
  const missing = required - amount
  const gap = unit === '%' ? pct(precision(missing * 10) / 10) : points(precision(missing)) + ' ' + unit
  return '上限 ' + cap + (missing <= 1e-7 ? '（已满）' : ' · 还需 ' + gap + name)
}
function progress(value: number, max: number, unit: string) {
  return '当前 ' + value + ' / ' + max + ' ' + unit + (value >= max ? '（已满）' : '')
}

// Ganyu uses a separate save format. Only the presentation keys are shared.
const bowKeys: Record<string, string> = {
  stoneSame: 'same', stoneOther: 'other', amos: 'layers', huntActive: 'hunt',
  dayNormal: 'normal', daySkill: 'skill', dayBurst: 'burst', ptDayHit: 'dayHit', ptHex: 'hex',
}

export function weaponBasis({ id, refinement, fields, panel, report, idle, fixed, totals, bowProc }: Input) {
  const fixedBasis: string[] = [], totalBasis: string[] = []
  const config = weaponConfigs[id]!
  const [a = 0, b = 0, c = 0, d = 0] = config.ranks[refinement - 1]?.values ?? []
  const source = report?.weaponSource
  const measured = source?.conversionStats ?? {}
  const applied = source?.damage ?? {}
  const element = report?.profile.character.element ?? '冰'
  const byKey = new Map(fields.map(f => [report ? f.key.split('.').at(-1)! : bowKeys[f.key] ?? f.key, f]))
  const count = (key: string) => byKey.get(key)?.value ?? 0
  const add = (key: string, ...lines: string[]) => byKey.get(key)?.basis.push(...lines)
  const backstage = !!report?.scene.values.backstage
  const party = config.party
  // Only real counters get a progress indicator. A three-option state
  // (for example an anthem or health bracket) is not a stack count.
  for (const [key, f] of byKey) {
    if (f.max < 2 || f.choices || f.max > 15 || f.unit && !['层', '枚', '档'].includes(f.unit)) continue
    if (!report && ['slingshot', 'slingshotBloom', 'twilight', 'hunt', 'netMoon', 'dayHit', 'same', 'other'].includes(key)) continue
    if (['chain', 'vulture', 'magicHand'].includes(key) || id === 15515 || id === 15502) continue
    f.basis.unshift(progress(f.value, f.max, f.unit ?? (key === 'rangeGauge' ? '枚' : '层')))
  }
  if (party === 'sameOther') {
    const n = count('same') + count('other')
    add('same', count('same') + ' 人 × ' + decimal(a) + ' 点精通')
    add('other', count('other') + ' 人 × ' + pct(b) + (config.otherStat === 'element' ? ' ' + element + '伤' : ' 攻击力'))
    add('other', '已计 ' + n + ' / 3 名队友' + (n === 3 ? '（已满）' : ''))
  } else if (party === 'totalEnergy') {
    const n = count('totalEnergy')
    const max = byKey.get('totalEnergy')?.max ?? 0
    add('totalEnergy', '当前总能量 ' + n + ' × ' + pct(a), max * a < b - 1e-7
      ? '当前配装最多 ' + max + ' 点 · 可获得 ' + pct(max * a)
      : limit('总能量', n, b / a, pct(b)))
  } else if (party === 'hydro') {
    const n = count('hydro') + Number(element === '水')
    add('hydro', (element === '水' ? '含自身计 ' : '计入 ') + Math.min(n, c / b) + ' 人 × ' + pct(b) + (n * b >= c ? '（已满）' : ''))
  } else if (party === 'liyue' || party === 'chain') {
    const own = !!idle?.atkPct
    const n = count(party) + Number(own)
    if (own) fixedBasis.push('装备者自身计 1 人')
    add(party, (own ? '含自身共 ' : '共 ') + n + ' 人 · 每人攻击力 +' + pct(a) + (party === 'liyue'
      ? '、暴击率 +' + pct(b) : ' · ' + (n >= 3 ? '已达 3 人' : '还需 ' + (3 - n) + ' 人解锁精通')))
  } else if (party === 'elements') {
    const n = count('elements')
    add('elements', '当前 ' + n + ' 种元素 · ' + (n >= 3 ? '已满足 3 种要求' : '还需 ' + (3 - n) + ' 种元素'))
  } else if (party === 'cryoElectro') {
    for (const [key, el] of [['cryo', '冰'], ['electro', '雷']] as const) {
      const n = count(key) + Number(element === el)
      const bonus = count('starlight') ? '精通 +' + c + '、星烁增伤 +' + pct(d) : key === 'cryo' ? '精通 +' + a : '攻击力 +' + pct(b)
      add(key, (element === el ? '含自身共 ' : '共 ') + n + ' 人 · 每人' + bonus)
    }
  } else if (party === 'magicHand') {
    add('magicHand', '自身 1 层 + 同元素队友 ' + (count('magicHand') - 1) + ' 层' + (count('magicHand') >= 3 ? '（已满）' : ''))
  } else if (party === 'vulture') {
    add('vulture', '异元素队友 ' + count('vulture') + ' / 2 人' + (count('vulture') === 2 ? '（已满）' : ''))
  } else if (party === 'moon') {
    const key = report ? 'moon' : 'netMoon'
    add(key, count(key) === 2 ? '满辉 · 已计入额外加成' : '未达满辉，额外加成未生效')
  }

  switch (id) {
    case 11415:
      if (applied.skillDef) add('spindle', current('防御力', panel.def!, a))
      break
    case 11418:
      fixedBasis.push(current('精通', measured.em!, a))
      break
    case 11425:
    case 14425: {
      const n = count('cleared')
      add('cleared', '已清除 ' + points(n) + (id === 11425 ? ' × ' : ' ÷ 1,000 × ') + pct(b),
        limit('生命之契', n, c * (id === 11425 ? 100 : 1000) / b, id === 11425 ? c + ' 点攻击力' : pct(c)))
      break
    }
    case 11430:
      if (applied.normalAtk) add('sprint', current('攻击力', panel.atk!, a))
      break
    case 11434:
      if (report) fixedBasis.push('元素爆发能量上限 ' + burstCost(report.profile.character) + ' 点')
      break
    case 11435:
      add('progress', '攻击力最高 +' + pct(b) + (count('progress') === 100 ? '（已满）' : ' · 还需 ' + (100 - count('progress')) + '% 进度'))
      break
    case 11505:
    case 13501:
      fixedBasis.push(current('生命上限', measured.hp!, b))
      if (count('low')) add('low', current('生命上限', measured.hp!, c))
      break
    case 11511:
      add('layers', '当前生命上限 ' + points(measured.hp!) + ' · 每层转化 ' + pct(b) + (count('layers') === 3 ? '，满层额外 ' + pct(c) : ''))
      break
    case 11512:
      if (applied.normalSkillEm) add('leaf', current('精通', panel.em!, b))
      break
    case 11516:
      if (measured.def != null) add('layers', '当前防御力 ' + points(measured.def) + ' · 每千点额外 +' + pct(c),
        '额外' + limit('防御力', measured.def, d * 1000 / c, pct(d)))
      break
    case 11521:
      if (byKey.has('visited')) {
        fixedBasis.push('当前' + element + '元素计 1 种')
        add('visited', '含当前元素共 ' + (1 + count('visited')) + ' / 7 种')
      }
      if (!byKey.has('hit')) totalBasis.push('仅旅行者可触发')
      break
    case 12435:
      if (count('song') === 2 && !byKey.get('song')?.benefits.length) add('song', '当前角色无星烁伤害')
      if (count('repeat') === 3 && !byKey.get('repeat')?.benefits.length) add('repeat', '当前角色无星烁伤害')
      break
    case 12415:
    case 14416:
      fixedBasis.push(current('精通', measured.em!, a))
      break
    case 12426:
      add('support', '额外攻击力上限 ' + pct(b) + (count('support') === 100 ? '（已满）' : ' · 还需 ' + (100 - count('support')) + '% 进度'))
      break
    case 12510:
      fixedBasis.push(current('防御力', panel.def!, b))
      break
    case 12517:
      if (count('oath') && report) {
        if (!supportsStellar(report.profile.character.key, 'starSuperconduct')) add('oath', '当前角色无星超导伤害')
        else if (backstage) add('oath', '后台不享受星超导增伤')
      }
      break
    case 13509: {
      const er = measured.er! * 100
      const initial = idle!.er! * 100
      const cap = (n: number) => limit('充能效率', n, 100 + b * 100 / a, pct(b), '%')
      fixedBasis.push('充能效率 ' + panelPct(initial) + ' · 超出 100% 的部分 × ' + pct(a))
      if (count('burst')) add('burst', '当前充能效率 ' + panelPct(er), cap(er))
      else fixedBasis.push(cap(initial))
      break
    }
    case 13511:
      fixedBasis.push(current('精通', measured.em!, a))
      add('layers', current('精通', measured.em!, b) + ' × ' + count('layers') + ' 层')
      break
    case 14431:
    case 14505:
    case 14523: {
      const key = id === 14431 ? 'skill' : id === 14505 ? 'jade' : 'light'
      const name = id === 14523 ? '攻击力' : '生命上限'
      const amount = id === 14523 ? measured.atk : measured.hp
      const [ratio, cap] = id === 14431 ? [a, b] : [b, c]
      if (amount != null && count(key)) {
        if (id === 14523 && backstage && !byKey.get('hex')?.benefits.length) add(key, '当前在后台，未获得场上增伤')
        else {
          const factor = id === 14523 && backstage ? .5 : 1
          add(key, '当前' + name + ' ' + points(amount) + ' · 每千点 +' + pct(ratio * factor),
            limit(name, amount, cap * 1000 / ratio, pct(cap * factor)))
        }
        if (id === 14523 && !backstage && count('hex')) add('hex', '当前在场，未额外计入后台增伤')
      }
      break
    }
    case 14506:
      fixedBasis.push(current('生命上限', panel.hp!, b))
      break
    case 14512: {
      const bonus = (applied.normal ?? 0) * 100
      add('seconds', '每秒 +' + pct(b))
      add('hits', '每次 +' + pct(c) + ' · 合计 ' + pct(bonus) + ' / ' + pct(d) + (bonus >= d - 1e-7 ? '（已满）' : ''))
      break
    }
    case 14524:
      if (measured.hp != null && count('layers')) {
        const key = count('freeze') ? 'freeze' : 'layers'
        // The HP and ATK effects use the same enhanced stack multiplier.
        const factor = source!.bonuses.hpPct! * 100 / b
        add(key, '当前生命上限 ' + points(measured.hp) + ' · 超出 40,000 后每千点 +' + pct(c * factor),
          '攻击力' + limit('生命上限', measured.hp, 40000 + d * 1000 / c, pct(d * factor)))
      }
      break
    case 15502: {
      const layers = count('layers')
      add('layers', (report ? '飞行 ' + layers : '箭矢 ' + layers + ' 层 · 绽发 ' + Math.min(5, layers + 3)) + ' 层 · 每层 +' + pct(b))
      break
    }
    case 15511:
      if (count('hunt') && panel.em != null) add('hunt', current('精通', panel.em, b))
      break
    case 15513:
      if (!report) {
        const n = count('heartSkill') + count('heartBond') + count('heartHeal')
        add('heartSkill', '疗护合计 ' + n + ' / 3 层' + (n === 3 ? '（已满）' : ''))
      }
      break
    case 15515:
      for (const [i, key] of ['normal', 'skill', 'burst'].entries()) {
        const n = daybreakLevel(count(key), i + 1, count('dayHit'), count('hex'))
        add(key, '结算 ' + n + ' / 6 档 · 每档 +' + pct(b))
      }
      break
  }
  // These effects can be selected on compatible weapons even when the
  // current stance or character has no corresponding damaging hit.
  if (report) {
    if (backstage && config.clearOnExit && config.fieldHint && !fields.length) totalBasis.push(config.fieldHint)
    if (backstage && id === 14517 && count('mirror')) add('mirror', config.fieldHint!)
    if (!fixed.length && [11413, 12414, 13414].includes(id)) totalBasis.push('当前没有可受益的战技伤害')
    if (!fixed.length && id === 13415) totalBasis.push('当前没有可受益的爆发伤害')
    if (id === 15302 && !byKey.has('weak') && !totals.length) {
      totalBasis.push(config.weakspot?.actorControl === report.profile.character.id
        ? '在角色条件中选择是否命中要害' : '当前形态没有可命中要害的瞄准箭')
    }
    if (id === 15302 && count('weak') && !byKey.get('weak')?.benefits.length) add('weak', '仅命中要害的瞄准箭增伤 +' + pct(a))
    if (id === 15305 && !report.rows.some(r => r.id === 'weapon.15305')) totalBasis.push('未命中要害，未触发附伤')
    if (id === 11428 && !report.rows.some(r => r.id === 'weapon.11428')) totalBasis.push('装备者已有始基力，未触发附伤')
    const kinds: Record<string, string> = {
      'weapon.12301.low': '重击', 'weapon.12431.pyro': '战技', 'weapon.13430.ally': '战技',
      'weapon.14413.normal': '重击', 'weapon.15412.normal': '战技', 'weapon.15412.skillHit': '普攻',
      'weapon.15513.grace': '爆发',
    }
    for (const f of fields) {
      const kind = kinds[f.key]
      if (kind && f.value && !f.benefits.length) f.basis.push('当前没有可受益的' + kind + '伤害')
    }
  }
  if (report && config.aura) {
    const elements = Object.keys(elementKeys).filter(key => config.aura!.includes(elementKeys[key]!)).join('或')
    totalBasis.push('当前' + auraNames[report.scene.aura] + (totals.length ? '' : ' · 需' + elements + '元素附着'))
  }
  if (report && totals.length) {
    if (config.shieldHint && source?.conditions?.shield) totalBasis.push('受护盾保护')
    if (config.display?.external === '装备者自身') totalBasis.push('含装备者自身 1 人')
  }
  if (config.shieldHint && !fields.length && !source?.conditions?.shield) totalBasis.push('未受护盾保护，当前无加成')
  if (config.shieldHint && count('layers') && source?.conditions?.shield) add('layers', '护盾保护下攻击力加成翻倍')
  if (id === 13507 && source?.conditions?.backstage && count('layers')) add('layers', '已计入后台双倍加成')
  // A triggered weapon hit has its own settled term. Do not describe that
  // ratio as a bonus to the attack that triggered it, or apply its chance.
  const term = config.proc && report?.rows.find(row => row.id === 'weapon.' + id)?.details?.terms[0]
  if (term || bowProc) {
    const stat = term ? term.stat === 'hp' ? '生命上限' : '攻击力' : bowProc!.scaling
    const value = term ? term.value : bowProc!.atk
    const ratio = term ? term.ratio : bowProc!.ratio
    const text = '单次附伤 · ' + stat + ' ' + points(value) + ' × ' + pct(ratio * 100)
    const owner = config.proc?.when && fields.length === 1 ? fields[0] : undefined
    if (owner) owner.basis.push(text)
    else totalBasis.push(text)
  }
  return { fixedBasis, totalBasis }
}
