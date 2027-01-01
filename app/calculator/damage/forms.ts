import type { Control, Scene } from './contract.ts'
import { evaluate, type Report } from './evaluate.ts'
import { formPlan } from './config/forms/index.ts'
import { fieldKey, includesHit, type AttackForm, type FormPlan } from './config/forms/types.ts'
import type { DamageLine } from './settle.ts'
import { crystalShields } from './support/crystal.ts'
import { specialNames } from './reaction-view.ts'

// A saved pre-migration selector must not silently choose the form of the
// panel. Only selectors that have become row-local are removed here.
function panelScene(scene: Scene, hidden: Set<string>, plan: FormPlan) {
  const values = {...scene.values}
  for (const key of hidden) delete values[key]
  for (const [key,n] of Object.entries(plan.defaults ?? {})) values[fieldKey(key)] ??= n
  for (const [key,n] of Object.entries(plan.minimum ?? {})) {
    const id = fieldKey(key)
    if (values[id] != null) values[id] = Math.max(n,values[id])
  }
  return {...scene, values}
}

function branchScene(base:Report, form:AttackForm, suffix:string, repeated:(id:string)=>boolean) {
  const scene = base.scene
  const values = {...scene.values}
  for (const [key,n] of Object.entries(form.defaults ?? {})) values[fieldKey(key)] ??= n
  for (const [key,n] of Object.entries(form.values)) values[fieldKey(key)] = n
  // Keep the user's selection in the scene, but never apply a hidden buff to
  // a preview that temporarily enables its parent (e.g. Faruzan's C6).
  for (const key of form.panelOnly ?? []) {
    const id = fieldKey(key)
    values[id] = base.controls.find(c => c.key === id)?.value ?? 0
  }
  for (const [key,n] of Object.entries(form.minimum ?? {})) {
    const id = fieldKey(key)
    const current = values[id] ?? base.controls.find(c=>c.key===id)?.value
    if (current != null && current < n) values[id] = n
  }
  // Two forms can reuse an archive parameter. Accept independent
  // auras without changing the ids the talent and equipment rules read.
  function forBranch<T>(source:Record<string,T>) {
    if (!Object.keys(source).length) return source
    const result = {...source}
    for (const key of Object.keys(source)) if (repeated(key)) delete result[key]
    for (const [key,value] of Object.entries(source)) {
      if (key.endsWith(suffix)) result[key.slice(0,-suffix.length)] = value
    }
    return result
  }
  return {...scene, values, auras:scene.auras && forBranch(scene.auras),
    counts:forBranch(scene.counts), reactions:forBranch(scene.reactions)}
}

function selectRows(branch:Report, form:AttackForm, fallback:Set<string>) {
  const ids = new Set<string>()
  for (const row of branch.rows) {
    if (row.split || !includesHit(form,row.id) && !(row.sequence && includesHit(form,row.sequence))) continue
    if (!form.fallback || !fallback.has(row.id)) ids.add(row.id)
  }
  return branch.rows.filter(row=>ids.has(row.sourceId ?? row.id))
}

function groupOrder(row: DamageLine) {
  return ['normal','skill','burst','extra'].indexOf(row.group)
}

// The ordinary engine evaluates one legal scene at a time. Projection into
// the table happens after settlement: gear conditions are never
// evaluated with incompatible stances active simultaneously.
export function evaluateForms(...args: Parameters<typeof evaluate>): Report {
  const [profile,build,scene,substats] = args
  const plan = formPlan(profile.character.key)
  if (!plan) return evaluate(...args)
  const hidden = new Set(plan.hide?.map(fieldKey))
  for (const [key,rank] of Object.entries(plan.hideBelow ?? {})) if (build.constellation < rank) hidden.add(fieldKey(key))
  const base = evaluate(profile,build,panelScene(scene,hidden,plan),substats)
  const formReports = new Map<string,Report>()
  const forms: DamageLine[] = []
  const owned = new Set<string>()
  const initial = new Set(base.rows.map(r=>r.id))
  const controls = new Map<string,Control>(base.controls.map(c=>[c.key,c]))
  const reactionNotes = new Set(base.reactionNotes)
  // Several adjacent rows may use the very same stance. Cache within this
  // evaluation only, after remapping per-hit overrides to their source ids.
  const scenes = new Map<string,Report>()
  for (const [i,form] of plan.forms.entries()) {
    if (build.constellation < (form.minC ?? 0) || build.constellation > (form.maxC ?? 6)
        || build.ascension < (form.minA ?? 0)) continue
    const repeated = (id:string) => plan.forms.some((prior,j)=>j<i && includesHit(prior,id) &&
      (prior.maxC ?? 6)>=(form.minC ?? 0) && (form.maxC ?? 6)>=(prior.minC ?? 0))
    const suffix = '@' + (i+1)
    const local = branchScene(base,form,suffix,repeated)
    const signature = JSON.stringify([local.values,local.auras,local.counts,local.reactions])
    const branch = scenes.get(signature) ?? evaluate(profile,build,local,substats)
    scenes.set(signature,branch)
    if (form.requires && !branch.controls.some(c=>c.key===fieldKey(form.requires!))) continue
    const selected = selectRows(branch,form,initial)
    // A fallback previews a missing attack at its minimum requirements.
    // It must not turn those requirements into active panel controls.
    if (!form.fallback) for (const c of branch.controls) {
      if (c.key.startsWith('actor.') && !controls.has(c.key) &&
          !form.panelOnly?.some(key => fieldKey(key) === c.key)) controls.set(c.key,c)
    }
    if (!selected.length) continue
    for (const note of branch.reactionNotes) reactionNotes.add(note)
    const resource = form.quantityUnit && Object.keys(form.minimum ?? {}).map(fieldKey)
      .map(key=>branch.controls.find(c=>c.key===key)).find(Boolean)
    const quantity = resource && form.quantityUnit
      ? { tag:form.tag, value:resource.value, unit:form.quantityUnit } : undefined
    const preview = resource && (controls.get(resource.key)?.value ?? resource.value) < resource.value
    const tagName = preview && form.minimumTag ? form.minimumTag : form.tag
    const scopedId = (id:string) => repeated(id) ? id + suffix : id
    for (const row of selected) {
      owned.add(row.id)
      const source = row.sourceId ?? row.id
      const scoped = row.sequence && repeated(row.sequence) ? source + suffix : scopedId(source)
      const id = scoped + row.id.slice(source.length)
      const tag = !row.split && (form.hideTag || row.label.includes(tagName)) ? '' : tagName
      // Plain-text selectors need the reaction name. Tables render it once
      // as a badge and use reactionTitle to remove the textual prefix.
      const title = !row.split && form.label || row.label
      const reaction = row.stellar && specialNames[row.stellar]
      const label = reaction && form.hideTag && !title.includes(reaction) ? reaction + ' · ' + title : title
      const item:DamageLine = {...row, id, label, formTag:tag, originalId:row.id}
      if (quantity && !row.split) item.formQuantity = quantity
      if (row.sourceId) item.sourceId = scoped
      if (form.main != null && !row.split) item.main = form.main
      formReports.set(id,branch)
      forms.push(item)
    }
  }
  const rows = [...base.rows.filter(r=>!owned.has(r.sourceId ?? r.id)), ...forms]
  for (const [key,min] of Object.entries(plan.minimum ?? {})) {
    const id = fieldKey(key)
    const c = controls.get(id)
    if (c) controls.set(id,{...c,min:Math.max(min,c.min ?? 0)})
  }
  rows.sort((a,b)=>groupOrder(a)-groupOrder(b))
  const support = scene.aura !== 'none' || scene.auras
    ? [...base.support.filter(r => !r.id.startsWith('crystal.')), ...crystalShields(rows,build.level,base,formReports)]
    : base.support
  return {...base,rows,support,formReports,reactionNotes:[...reactionNotes],
    controls:[...controls.values()].filter(c=>!hidden.has(c.key))}
}
