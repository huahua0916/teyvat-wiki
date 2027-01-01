import type { Control, Panel, Talent } from '../contract.ts'
import type { Amount, CharacterConfig, Effect, Scope, State } from '../config/schema.ts'

const attributes: Record<string,string> = {
  hp:'生命上限', atk:'攻击力', def:'防御力', em:'元素精通', er:'充能效率', healing:'治疗加成',
}
const slots = { normal:'普攻', skill:'战技', burst:'爆发' }
const elements: Record<string,string> = { hydro:'水', cryo:'冰', pyro:'火', anemo:'风', geo:'岩', dendro:'草', electro:'雷', physical:'物' }
const scopes: Record<string,string> = {
  ...slots, charged:'重击', plunge:'下落攻击', extra:'追击', A:'普通攻击', E:'战技', Q:'爆发',
  attacks:'普攻、重击与下落', all:'全伤害', stellar:'星烁', starSuperconduct:'星超导', starSwirl:'星扩散',
  bloom:'绽放', hyperbloom:'超绽放', burgeon:'烈绽放', electroCharged:'感电', melt:'融化', spread:'蔓激化',
  superconduct:'超导', swirl:'扩散', burning:'燃烧', vaporize:'蒸发',
}
const effects: Record<string,string> = {
  flat:'附加值', bonus:'增伤', multiplier:'原伤害提升', cr:'暴击率', cd:'暴击伤害', shred:'抗性',
  defDown:'防御力', ignoreDef:'无视防御', reactionBonus:'增伤', elevate:'伤害擢升', baseBonus:'基础伤害提升',
}
const integer = new Intl.NumberFormat('zh-CN',{maximumFractionDigits:0})
const percent = new Intl.NumberFormat('zh-CN',{style:'percent',maximumFractionDigits:2})
const resolve = (value:Amount, s:State) => typeof value === 'number' ? value : value(s)

function scopeName(scope: Scope, config: CharacterConfig) {
  const names = new Set([scope].flat().map(key => {
    if (elements[key]) return elements[key] + '伤'
    if (scopes[key]) return scopes[key]
    const slot = key.split('.')[0] as Talent
    const hit = config.hits.find(h=>h.id === key)
    if (!Array.isArray(scope) && hit?.label) {
      const name = hit.label.replace(/(?:基础)?伤害$/,'')
      return name && name !== '技能' ? name : slots[slot]
    }
    return slots[slot]
  }))
  return [...names].join('、')
}

function effectLabel(e:Effect, stat:string, config:CharacterConfig) {
  if (e.display?.label) return e.display.label
  if (e.type === 'modifier' && e.target === 'all' && stat === 'shred') return '目标抗性'
  if (e.type === 'resistance') return elements[e.target] + '抗'
  if (e.type === 'baseAttack') return '基础攻击力'
  if (stat === 'defDown' || e.type === 'defense') return '目标防御力'
  if (e.type === 'reaction' || e.type === 'reactionFlat' || e.type === 'reactionCrit') {
    const name = scopes[e.target] ?? '反应'
    return name + effects[stat]
  }
  if (e.type !== 'modifier') return
  const scope = scopeName(e.target,config)
  if (e.stat === 'bonus' && scope.endsWith('伤')) return scope
  if (e.target === 'all') return e.stat === 'bonus' ? '全伤害加成' : effects[stat]
  return scope + effects[stat]
}

// Capture only the inputs read by the active formula. A later conversion
// can change a stat, so looking at the finished panel here would be wrong.
export function gainRecorder(config:CharacterConfig, controls:Control[], s:State, levels:Record<Talent,number>) {
  const inputs = new Map<string,string>()
  const watch = (panel:Panel, prefix:string) => new Proxy(panel,{
    get(target, key:keyof Panel) {
      const value = target[key]
      if (attributes[key]) {
        const name = prefix + attributes[key]
        inputs.set(name, name + ' ' + (key === 'er' || key === 'healing' ? percent : integer).format(value))
      }
      return value
    },
  })
  const tracked:State = {
    ...s, panel:watch(s.panel,''), base:watch(s.base,'基础'),
    convertibleEm() {
      const value = s.convertibleEm()
      inputs.set('convertibleEm','可转化精通 ' + integer.format(value))
      return value
    },
    param(slot,i) {
      inputs.set(slot, slots[slot] + ' Lv.' + levels[slot])
      return s.param(slot,i)
    },
  }
  return function apply(e:Effect, source:string|undefined, stat:string, formula:Amount, transform?:(value:number)=>number) {
    const owner = e.display?.control
    const control = owner ? controls.find(c=>[owner].flat().some(key=>c.key==='actor.'+key))
      : source ? controls.find(c=>c.key===source) : undefined
    if (!control) return resolve(formula,s)
    inputs.clear()
    tracked.n = s.n
    const raw = resolve(formula,tracked)
    const value = transform ? transform(raw) : raw
    const meta = typeof formula === 'function' ? formula : undefined
    const cap = e.display?.cap != null ? resolve(e.display.cap,s) : meta?.cap ??
      (meta?.per != null ? meta.per * (control.limit ?? control.max) : undefined)
    const input = e.display?.input ?? meta?.input
    let gap: string | undefined
    if (input) {
      const current = s.panel[input.stat]
      const full = resolve(input.full,s)
      const name = attributes[input.stat]!
      const unit = input.stat === 'er' ? percent : integer
      if (full > 0 && Number.isFinite(full)) {
        const threshold = unit === integer ? Math.ceil(full-1e-8) : full
        inputs.set(name,name + ' ' + unit.format(current) + ' / ' + unit.format(threshold))
        if (current < full - 1e-8) {
          gap = '距满还需 ' + (unit === percent ? percent.format(full-current) : integer.format(Math.ceil(full-current-1e-8))+' 点') + name
          if (input.start && current <= input.start) gap = '未超过转化门槛，' + gap
        }
      }
    }
    if (e.type === 'panel' && inputs.has(attributes[e.stat]!)) {
      const name = attributes[e.stat]!
      inputs.set(name,'转化前' + inputs.get(name))
    }
    const basis = [...inputs.values()].sort((a,b)=>Number(b.includes('Lv.'))-Number(a.includes('Lv.')))
    let label = effectLabel(e,stat,config)
    // Bloom, Hyperbloom and Burgeon have identical, fixed reaction stats
    // when one rule grants all three. Keep Lunar-Bloom separate.
    if ((e.type === 'reactionCrit' || e.type === 'reactionFlat') && ['bloom','hyperbloom','burgeon'].includes(e.target)) {
      label = '绽放类' + effects[stat]
    }
    if (e.type === 'reactionCrit') stat = 'fixedCrit'
    const gains = control.gains ??= []
    // A single formula may target several reactions. Explicit group labels
    // already name the other reactions, so omit only covered siblings.
    if (e.type === 'reaction' && !e.display && gains.some(g=>g.stat===stat && g.value===value &&
      g.label?.includes(scopes[e.target] ?? e.target))) return raw
    const previous = stat === 'shred' && gains.find(g=>g.stat===stat && g.value===value &&
      g.basis?.join()===basis.join() && g.label?.endsWith('抗') && label?.endsWith('抗'))
    if (previous) previous.label += '、' + label
    else gains.push({stat,value,label,cap,basis,gap})
    return raw
  }
}
