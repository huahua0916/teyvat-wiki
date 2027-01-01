import { slots, statLabels, type Stat } from '../engine.ts'
import { loadoutWeaponStats } from '../loadout.ts'
import { damageMetrics, damageNames, formatDamage } from '../ganyu/damage-report.ts'
import type { trialRolls } from '../ganyu/damage-trial.ts'
import levels from '../reaction-levels.json' with { type: 'json' }
import { elementNames, auraNames } from './scene.ts'
import { hitCountSuffix } from './config/highlights.ts'
import { reactionFamilyNames, reactionView, specialNames, type ReactionFamily } from './reaction-view.ts'
import type { Modifier, Panel } from './contract.ts'
import type { Report } from './evaluate.ts'
import type { DamageLine, settle } from './settle.ts'

// Project already-settled rows onto the same presentation model as DamageDetails.
// Preserve calculated results at full precision, including independent reactions.
type Hit = ReturnType<typeof settle>
type Rolls = ReturnType<typeof trialRolls>
type Pair = [string, string]
type Block = { value: string, note: string, calc: string, lines: Record<string, string> }
type Side = {
  element?: DamageLine['element']
  split?: DamageLine['split']
  damageName?: string
  reactionFamily?: ReactionFamily
  reactionTag?: string
  groups: Record<string, Block>
  formula: [string, string, string, string, DamageLine['element'], string?][]
  applied: Pair[]
  status: string
  note: string
  aura: string
  expected: number
  crit: number
}
const fmt = (n: number) => String(+n.toFixed(4))
const pct = (n: number) => fmt(n * 100) + '%'
const factor = (n: number) => '×' + fmt(n)
const kinds = { normal: '普攻', charged: '重击', plunge: '下落', skill: '战技', burst: '爆发', extra: '独立附伤' }
const titles: Record<string, string> = {
  base: '基础伤害', bonus: '伤害加成', def: '防御系数', res: '抗性系数', reaction: '元素反应',
  rate: '实际暴击率', crit: '暴伤加成', ...Object.fromEntries(
    Object.entries(damageMetrics).map(([key, label]) => ['sum.' + key, label]),
  ),
}
const fields = {
  bonus: '伤害加成', cr: '暴击率', cd: '暴击伤害', ignoreDef: '无视防御', defDown: '降低防御',
  reactionBonus: '月曜反应加成', baseBonus:'月曜反应基础伤害提升', elevate:'月曜反应擢升',
  shred: '降低抗性', flat: '基础伤害调整', multiplier: '独立倍率',
}

function describe(mod: Modifier, stellar = false) {
  return (Object.keys(fields) as (keyof typeof fields)[])
    .filter(k => mod[k] != null && mod[k] !== (k === 'multiplier' ? 1 : 0))
    .map(k => (stellar ? fields[k].replace('月曜', '星烁') : fields[k]) + ' ' + (k === 'flat' ? fmt(mod[k]!) : pct(mod[k]!))).join(' · ')
}

function stats(bonuses: Partial<Panel>) {
  return (Object.keys(bonuses) as Stat[]).filter(k => bonuses[k] && statLabels[k]).map(k => {
    const format = statLabels[k].includes('%') ? pct : fmt
    return statLabels[k].replace(' %', '') + ' ' + format(bonuses[k]!)
  }).join(' · ')
}

function traceSide(report: Report, row?: DamageLine, rolls: Rolls = []): Side {
  if (row) report = report.formReports?.get(row.id) ?? report
  const side: Side = {
    element: row?.element, split: row?.split, groups: {}, formula: [], applied: [], status: !row ? '无此项' : row.count ? '' : '未命中',
    note: '', aura: auraNames[report.scene.aura]!,
    expected: row?.expected ?? 0, crit: row?.crit ?? 0,
  }
  if (!row) return side
  Object.assign(side, reactionView(row))
  side.damageName = side.reactionFamily ? reactionFamilyNames[side.reactionFamily] : damageNames[row.element]
  if (!row.count) return side
  const { build, scene, profile } = report
  function addBlock(key: string, value: string, lines: Record<string, string>, note = '', calc = '') {
    side.groups[key] = { value, lines, note, calc }
  }
  function step(label: string, words: string, numbers: string, value: number, proc?: Hit['details']['procs'][number]) {
    side.formula.push([label, numbers, formatDamage(value), words, proc?.element ?? row!.element, proc?.name])
  }
  const applied = new Map<string, Set<string>>()
  function add(name: string, description: string) {
    if (!description) return
    if (!applied.has(name)) applied.set(name, new Set())
    applied.get(name)!.add(description)
  }
  const reactionOnly = row.split === 'reaction'
  const panelFor = (hit: Hit) => report.auraPanels?.[hit.details.aura] ?? report
  const context = panelFor(row)
  const buffs = [...context.effects, ...context.changes]
  for (const buff of buffs) add(buff.name, stats(reactionOnly ? { em: buff.bonuses.em } : buff.bonuses))
  if (!reactionOnly) {
    for (const mod of row.details.mods) add(mod.name, describe(mod, !!row.stellar))
    if (row.forceCrit) add('命中要害', '必定暴击')
  }
  side.applied = [...applied].map(([key, values]) => [key, [...values].join(' · ')])
  const weapon = profile.weaponById.get(build.weaponId)!
  side.note = [profile.character.name, weapon.name, !reactionOnly && row.note].filter(Boolean).join(' · ')
  if (!reactionOnly && row.details.reacted && row.details.procs.length) {
    side.note += '。剧变反应伤害单独结算，不计入此项。'
  }
  if (row.talentTotal) side.note += '。按天赋总倍率计算，不计元素反应和单次命中的附加值。'
  else if (row.talentRepeat) side.note += '。天赋标注 ×' + row.talentRepeat + '，这里显示单次命中的伤害。'
  if (profile.character.key === '10000087' && row.id === 'burst.2')
    side.note += '。按同一目标已被爆发初击命中计算，水瀑不再触发蒸发。'
  const d = row.details
  const { base, panel } = panelFor(row)
  const directReaction = d.stellar ?? d.lunar
  const directName = directReaction && specialNames[directReaction.reaction]
  const procs = reactionOnly ? d.procs.filter(r => row.element === r.element) : []
  const reactions = reactionOnly ? procs : d.reactions.filter(r => !r.separate)
  const reacted = reactions.length ? d.reacted : 0
  const names = reactions.map(r => r.id === 'swirl' && reactions.length > 1 ? elementNames[r.element] + r.name : r.name).join('＋')
  side.aura = [auraNames[d.aura], !reactionOnly && !side.reactionFamily && kinds[row.kind]]
    .filter(Boolean).join(' · ')

  function adjustments(key: keyof typeof fields) {
    return Object.fromEntries(d.mods.filter(m => m[key]).map(m => [m.name, key === 'flat' ? fmt(m[key]!) : pct(m[key]!)]))
  }
  const { attack, secondary } = loadoutWeaponStats(build)
  function sources(...keys: Stat[]) {
    const lines: Record<string, string> = {}
    const put = (label: string, key: Stat, value = 0) => {
      if (!value || !keys.includes(key)) return
      const format = statLabels[key].includes('%') ? pct : fmt
      const title = keys.length > 1 ? label + ' · ' + statLabels[key].replace(' %', '比例') : label
      lines[title] = format(value)
    }
    for (const k of keys) put(profile.character.name + ' · Lv.' + build.level, k, base[k] - (k === 'atk' ? attack : 0))
    put(weapon.name + ' · Lv.' + build.weaponLevel, 'atk', attack)
    if (secondary) put(weapon.name + ' · 副属性', secondary.stat, secondary.value)
    for (const [i, piece] of build.artifacts.entries()) {
      for (const a of [piece.main, ...piece.subs]) {
        put(slots[i] + (a === piece.main ? ' · 主词条' : ' · 副词条'), a.stat,
          a.value / (statLabels[a.stat].includes('%') ? 100 : 1))
      }
    }
    for (const buff of buffs) for (const k of keys) put(buff.name, k, buff.bonuses[k])
    for (const roll of rolls) put('模拟词条', roll.k, roll.value / (roll.percent ? 100 : 1))
    return lines
  }
  if (!reactionOnly) {
    const terms = d.terms.map((t, i) => {
      const amount = t.stat === 'flat' ? fmt(t.ratio) : fmt(t.value) + ' × ' + pct(t.ratio)
      const name = t.stat === 'flat' ? '固定值' : t.stat === 'baseAtk' ? '基础攻击力' : statLabels[t.stat].replace(' %', '')
      return [(d.terms.length === 1 ? '' : (i + 1) + ' · ') + name, amount] as Pair
    })
    const expr = terms.map(([, value]) => value)
    const reactionScaling: Record<string,string> = {}
    if (directReaction && directName) {
      const { coefficient, baseBonus, scaling, factor: total, elevate } = directReaction
      Object.assign(reactionScaling, {
        [directName + '系数']:factor(coefficient), '基础伤害提升':pct(baseBonus),
        '元素精通':fmt(panel.em), '精通与反应加成':factor(scaling), '擢升':pct(elevate),
      })
      if (d.stellar) {
        if (row.stellar === 'starSuperconduct') reactionScaling['冰雷附着次数'] = String(d.stellar.applications)
        reactionScaling['天赋独立倍率'] = factor(d.stellar.talentMultiplier)
      }
      expr.splice(0,expr.length,'('+expr.join(' + ')+') × '+fmt(total))
    }
    if (d.flat) expr.push('(' + fmt(d.flat) + ')')
    const keys = new Set<Stat>()
    for (const t of d.terms) {
      if (t.stat === 'baseAtk' || t.stat === 'flat') continue
      keys.add(t.stat)
      if (t.stat === 'hp' || t.stat === 'atk' || t.stat === 'def') keys.add(`${t.stat}Pct`)
    }
    addBlock('base', fmt(d.raw), { ...sources(...keys), ...Object.fromEntries(terms), ...reactionScaling, ...adjustments('flat') },
      terms.length > 1 ? '混合倍率' : terms[0]?.[0], expr.join(' + ') + ' ≈ ' + fmt(d.raw))
    if (!row.ignoreBonus) {
      addBlock('bonus', factor(1 + d.bonus), {
        ...sources(row.element), [damageNames[row.element] + '加成']: pct(panel[row.element]), ...adjustments('bonus'),
        '本段增伤': pct(d.bonus), '独立倍率': factor(d.multiplier),
      }, pct(d.bonus))
    }
    if (!row.ignoreDefense) {
      const a = build.level + 100, b = scene.level + 100
      addBlock('def', factor(d.defense), {
        '角色等级': 'Lv.' + build.level, '敌人等级': 'Lv.' + scene.level,
        '减防': pct(d.defDown), '无视防御': pct(d.ignore),
      }, 'Lv.' + build.level + ' / Lv.' + scene.level,
      a + ' ÷ (' + a + ' + ' + b + ' × ' + fmt(1 - d.defDown) + ' × ' + fmt(1 - d.ignore) + ')')
    }
    const start = scene.resistance[row.element] / 100
    addBlock('res', factor(d.resistance), {
      '初始抗性': pct(start), '减抗': pct(d.shred), '实际抗性': pct(start - d.shred),
    }, scene.immune[row.element] ? '免疫' : pct(start - d.shred))
  }
  if (names && reacted) {
    const lines: Record<string, string> = { ...sources('em'), '元素精通合计': fmt(panel.em) }
    const calc: string[] = []
    for (const r of reactions) {
      const name = r.separate ? r.name + ' · ' + elementNames[r.element] + '伤' : r.name
      if (r.factor !== 1) {
        lines['增幅倍率'] = factor(r.factor)
        calc.push(name + '倍率 = ' + r.coefficient + ' × ' + fmt(r.scaling))
      }
      if (r.addition) {
        lines['激化基础加值'] = fmt(r.addition)
        calc.push(name + '加值 = ' + fmt(levels[build.level]!) + ' × ' + r.coefficient + ' × ' + fmt(r.scaling))
      }
      if (r.separate) {
        lines[name + '倍率'] = factor(r.coefficient)
        if (r.flat) lines[name + '基础附加值'] = fmt(r.flat)
        lines[name + '反应加成'] = factor(r.scaling)
        lines[name + '抗性系数'] = factor(r.resistance)
        lines[name + '暴击率'] = r.cr ? pct(r.cr) : '不可暴击'
        if (r.cr) lines[name + '暴击伤害'] = pct(r.cd)
      }
    }
    addBlock('reaction', names, lines, '', calc.join('\n'))
  }
  if (!row.noCrit && !reactionOnly) {
    addBlock('rate', pct(d.cr), { ...sources('cr'), '面板暴击率': pct(panel.cr), ...adjustments('cr'), '实际暴击率': pct(d.cr) },
      row.forceCrit ? '必定暴击' : '')
    addBlock('crit', pct(d.cd), { ...sources('cd'), '面板暴击伤害': pct(panel.cd), ...adjustments('cd') }, factor(1 + d.cd))
  }

  // Apply the selected critical metric to this hit or talent total.
  const finish = (words:string, numbers:string, proc?:typeof procs[number]) => {
    const {cr,cd} = proc ?? d
    const prefix = proc ? proc.name + ' · ' : ''
    if (row.noCrit) {
      step(prefix + damageMetrics.expected,words,numbers,row.expected,proc)
      return
    }
    const rate = proc ? '固定暴击率' : '实际暴击率'
    const crit = proc ? '固定暴伤' : '暴伤加成'
    step(prefix + damageMetrics.expected, words + ' × (1 + ' + rate + ' × ' + crit + ')',
      numbers + ' × (1 + ' + pct(cr) + ' × ' + pct(cd) + ')', row.expected,proc)
    step(prefix + damageMetrics.crit, words + ' × (1 + ' + crit + ')',
      numbers + ' × (1 + ' + pct(cd) + ')', row.crit,proc)
  }
  if (reactionOnly) {
    for (const r of procs) {
      const base = fmt(levels[build.level]!) + ' × ' + fmt(r.coefficient)
      finish((r.flat ? '(等级系数 × 反应倍率 + 基础附加值)' : '等级系数 × 反应倍率') + ' × 反应加成 × 抗性系数',
        [r.flat ? '('+base+' + '+fmt(r.flat)+')' : base, fmt(r.scaling), fmt(r.resistance)].join(' × '),r)
    }
  } else if (directName) {
    const multiplier = d.stellar ? '(1 + 擢升)' : '独立倍率（含擢升）'
    finish('基础伤害 × ' + multiplier + ' × 抗性系数',
      [d.raw,d.multiplier,d.resistance].map(fmt).join(' × '))
  } else {
    let words = '基础伤害', numbers = fmt(d.raw)
    if (reacted) {
      if (d.reaction?.addition) {
        words = '(基础伤害 + 激化加值)'
        numbers = '(' + numbers + ' + ' + fmt(d.reaction.addition) + ')'
      }
      for (const r of reactions) if (r.factor !== 1) {
        words += ' × 增幅倍率'
        numbers += ' × ' + fmt(r.factor)
      }
    }
    finish(words + ' × (1 + 伤害加成) × 独立倍率 × 防御系数 × 抗性系数',
      [numbers,fmt(Math.max(0,1+d.bonus)),fmt(d.multiplier),fmt(d.defense),fmt(d.resistance)].join(' × '))
  }
  return side
}

export function breakdownTrace(row: DamageLine, report: Report, baseline: Report | undefined,
  rows: DamageLine[], sim: boolean, rolls?: Rolls) {
  const compare = !!baseline
  const current = report.rows.find(r => r.id === row.id)
  const previous = baseline?.rows.find(r => r.id === row.id)
  const selected = traceSide(report, baseline ? current : current ?? row, sim ? rolls : [])
  const sides = baseline ? [traceSide(baseline, previous), selected] : [selected]
  const headers = compare ? sim ? ['模拟前', '模拟后'] : ['基准', '当前'] : ['当前']
  const keys = [...new Set(sides.flatMap(s => Object.keys(s.groups)))]
  const changed = compare ? keys.filter(k => {
    const [a, b] = sides.map(s => s.groups[k])
    return a?.value !== b?.value || (k === 'reaction' && JSON.stringify(a?.lines) !== JSON.stringify(b?.lines))
  }) : []
  const difference = changed.map(k => titles[k]).join('、')
  const reason = !compare ? '' : !previous ? '当前配置新增此项伤害' : !current ? '当前配置无此项伤害'
    : difference ? '变化来自' + difference : sim ? '本次调整未改变这项伤害的有效乘区' : ''
  const element = selected.damageName ?? sides[0]!.damageName
  const available = new Map(rows.map(r => [r.id, r]))
  // Equal procs share one table row. Keep each triggering hit's formula
  // accessible through the detail selector, including baseline-only procs.
  for (const source of [report, baseline]) {
    for (const proc of source?.rows ?? []) {
      if (proc.sourceId && available.has(proc.sourceId) && !available.has(proc.id)) available.set(proc.id,proc)
    }
  }
  available.set(row.id, row)
  const choices = [...available.values()].map(r => ({ value: r.id,
    label: (r.formTag ? r.formTag + ' · ' : '') + r.label + hitCountSuffix(r) }))
  const single = !!row.noCrit
  return {
    row, sides, headers, keys, changed, compare, single, reason, titles, element, choices,
    rule: row.split === 'reaction' ? '反应 · 独立结算' : '装备 · 独立结算',
    ruleNote: row.ignoreDefense || row.split === 'reaction' ? '不可暴击，忽略防御' : '不可暴击',
  }
}
