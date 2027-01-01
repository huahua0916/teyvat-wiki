type Values = Record<string, number>
type Options = {
  minC?: number
  maxC?: number
  minA?: number
  main?: boolean
  defaults?: Values
  minimum?: Values
  /** Optional buffs that cannot be enabled by the preview's forced state. */
  panelOnly?: string[]
  quantityUnit?: string
  requires?: string
  fallback?: boolean
  /** The skill name or reaction badge already identifies this branch. */
  hideTag?: boolean
  /** Short title for a single archive parameter whose name lacks the attack. */
  label?: string
}
export type AttackForm = Options & {
  tag: string
  minimumTag?: string
  values: Values
  rows: string[]
}
export type FormPlan = Pick<Options,'defaults'|'minimum'> & {
  hide?: string[]
  hideBelow?: Values
  forms: AttackForm[]
}
export type FormTable = Record<string, FormPlan>

// A form owns specific source hits. Totals and independent reactions inherit
// the same context, and must never be summed across mutually exclusive forms.
export function form(tag: string, values: Values, rows: string[], options: Options = {}): AttackForm {
  const min = Object.values(options.minimum ?? {})[0]
  const minimumTag = options.quantityUnit && min != null ? tag + ' · ' + min + ' ' + options.quantityUnit : undefined
  return { tag, values, rows, ...options, minimumTag }
}
export function fieldKey(key: string) {
  return key === 'backstage' || key.includes('.') ? key : 'actor.' + key
}
export function includesHit(form: AttackForm, id: string) {
  return form.rows.some(key => key.endsWith('*') ? id.startsWith(key.slice(0,-1)) : key === id)
}
