import type { Talent } from '../contract.ts'
import type { SupportContext, SupportRow } from './types.ts'

export const E = 'skill', Q = 'burst', A = 'normal'
const statNames = { atk: '攻击力', hp: '生命上限', def: '防御力', em: '元素精通' }
const talents = { normal: '普攻', skill: '战技', burst: '爆发' }
type Stat = keyof typeof statNames
export type Amount = { amount: number, detail: string }
export const number = (n: number) => String(Number(n.toFixed(2)))
export const pct = (n: number) => Number((n * 100).toFixed(4)) + '%'
export const scale = (v: Amount, factor: number, reason: string): Amount => ({
  amount: v.amount * factor, detail: v.detail + '，' + reason + ' × ' + pct(factor),
})
export const plus = (v: Amount, n: number, reason: string): Amount => ({
  amount: v.amount + n, detail: v.detail + '，' + reason + ' +' + number(n),
})
export function coefficients(ctx: SupportContext) {
  const stat = (attr: Stat, ratio: number, flat = 0): Amount => ({
    amount: ctx.panel[attr] * ratio + flat,
    detail: statNames[attr] + ' ' + number(ctx.panel[attr]) + ' × ' + pct(ratio) + (flat ? ' + ' + number(flat) : ''),
  })
  // Slot and parameter numbers are those in the character's talent data. The
  // flat term sometimes precedes the ratio (e.g. 早柚, 米卡, 沃雅妮莎).
  const formula = (slot: Talent, attr: Stat, ratio: number, flat?: number): Amount => {
    const value = stat(attr, ctx.param(slot, ratio), flat ? ctx.param(slot, flat) : 0)
    value.detail = talents[slot] + ' Lv.' + ctx.build.talents[slot] + '，' + value.detail
    return value
  }
  const get = (id: string, fallback = 0) => ctx.value('actor.' + id, fallback)
  const field = (id: string, label: string, hint: string, max = 1, value = max, unit = '') =>
    ctx.field({ key: 'actor.' + id, group: 'actor', label, hint, max, value, unit, ...(max > 50 && { manual: true }) })
  function gain(id: string, label: string, value: number, cap?: number, basis?: string, flat = false) {
    const control = ctx.controls.find(c => c.key === 'actor.' + id)
    if (control) control.gains = [{ stat:flat ? 'flat' : 'support', label, value, cap, basis:basis ? [basis] : undefined }]
    return value
  }
  return { stat, formula, get, field, gain }
}

export function team(ctx: SupportContext) {
  const enabled = ctx.scene.teamEnabled !== false
  const elements = enabled ? ctx.scene.partyElements ?? [] : []
  const fullMoon = enabled && (ctx.scene.values['party.moon'] ?? ctx.scene.partyTraits?.moon ?? 0) >= 2
  return { elements, fullMoon }
}

export type Output = (row: SupportRow) => void
