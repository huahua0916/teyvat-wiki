import type { SupportContext, SupportRow } from './types.ts'

const fmt = (v: number) => Number(v.toFixed(3)).toLocaleString('zh-CN')
export type GearRule = (source: ReturnType<typeof gearSource>) => void

/** The solo report can describe an ally's grant, but must never add it to the wearer's stats. */
export function gearSource(ctx: SupportContext, rows: SupportRow[], group: 'weapon'|'artifact',
  id: number|string, name: string, values: number[] = []) {
  const bow = ctx.profile.avatarKey === 'ganyu'
  const prefix = group + '.' + id + '.'
  const owner = group === 'weapon' ? name + ' · 精炼 ' + ctx.build.refinement + ' 阶' : name
  const get = (key: string, alias = key) => ctx.value(bow ? alias : prefix + key)
  function field(key: string, label: string, hint: string, max = 1, unit?: string, alias = key) {
    if (bow) return get(key, alias)
    if (ctx.controls.some(c => c.key === prefix + key)) return get(key)
    const saved = group === 'weapon' ? ctx.build.weaponTriggers : undefined
    const value = saved?.enabled ? saved.values[key] : undefined
    return ctx.field({ key:prefix + key, label:name + ' · ' + label, hint, max, value:value ?? max, group, unit })
  }
  function row(key: string, label: string, kind: SupportRow['kind'], value: number, note: string, unit?: SupportRow['unit']) {
    rows.push({ id:'gear.' + prefix + key, label:name + ' · ' + label, group:'extra', kind, value, unit, note:owner + '。' + note })
  }
  function buff(key: string, label: string, value: number, note: string, unit: SupportRow['unit'] = '%') {
    row(key, label, 'buff', value, note, unit)
  }
  function energy(value: number, note: string, label = '单次回能', key = 'energy') {
    row(key, label, 'energy', value, note, '点')
  }
  function heal(base: number, note: string, label = '自身回复', key = 'heal') {
    const bonus = ctx.healBonus + ctx.incoming
    row(key, label, 'heal', base * (1 + bonus), note + '。基础回复 ' + fmt(base) +
      '，治疗加成 ' + fmt(ctx.healBonus * 100) + '%，受治疗加成 ' + fmt(ctx.incoming * 100) + '%。')
  }
  const [a = 0, b = 0, c = 0, d = 0, e = 0] = values
  return { ctx, get, field, row, buff, energy, heal, a, b, c, d, e, bow, fmt }
}
