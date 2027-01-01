// Run without loading the damage page. Fail closed on missing keys, stale
// exports, invalid source ids, unreachable hit references and non-finite math.
import assert from 'node:assert/strict'
import { combatTalents } from './lib/combat-talents.mjs'
import catalog from '../app/data/catalog.json' with { type:'json' }
import talentData from '../app/calculator/damage/talents.json' with { type:'json' }
import { damageConfigs, talentConfigs, weaponConfigs, artifactConfigs } from '../app/calculator/damage/config/index.ts'
import { highlightConfigs, highlightIds, standbyAttacks } from '../app/calculator/damage/config/highlights.ts'
import { damageKeys, talentParam } from '../app/calculator/damage/basic.ts'
import { loadoutCharacters, loadoutProfile, newLoadout, loadoutPanel } from '../app/calculator/loadout.ts'
import { elementNames, createScene } from '../app/calculator/damage/scene.ts'
import { beforeEquipment, configuredRules } from '../app/calculator/damage/mechanics/resolve.ts'
import { resolvePilot } from '../app/calculator/damage/special/pilots/runtime.ts'
import { calculate, defaultEnemy } from '../app/calculator/engine.ts'
import { aggregate, settle } from '../app/calculator/damage/settle.ts'

const errors = new Set()
const check = (ok, message) => { if (!ok) errors.add(message) }
const sorted = items=>[...items].sort()
const roster = sorted(loadoutCharacters.map(c=>c.key))
for (const list of [damageKeys,Object.keys(talentConfigs),Object.keys(damageConfigs),Object.keys(highlightConfigs)]) assert.deepEqual(sorted(list),roster)
const source = await combatTalents(catalog)
assert.deepEqual(source.data,talentData,'Run npm run calculator:data to update talent parameters')
assert.deepEqual(source.configs,talentConfigs,'Run npm run calculator:data to update talent classifications')
const ids = kind=>sorted(catalog.entries.filter(e=>!e.hidden&&e.kind===kind).map(e=>String(e.id)))
assert.deepEqual(ids('weapons'),sorted(Object.keys(weaponConfigs)))
assert.deepEqual(ids('artifacts'),sorted(Object.values(artifactConfigs).map(e=>String(e.catalogId))))
let rows=0, runs=0, hits=0, controls=0, samples=0, gainChecks=0
const omissions = []
for (const key of roster) {
  const {spec,engine} = damageConfigs[key]
  const checkFor = (pass,issue)=>check(pass,key+' '+spec.name+' '+issue)
  const profile=loadoutProfile(key,'calculator')
  checkFor(key===spec.key && profile.character.element===elementNames[spec.element],'identity/element')
  assert.deepEqual(spec.boosts,talentConfigs[key].boosts)
  const groups = Object.entries(talentConfigs[key].rows)
  for (const [slot,items] of groups) for (const item of items) {
    rows++
    for (const idx of item.params) for (let level=1;level<=15;level++) {
      checkFor(Number.isFinite(talentParam(key,slot,idx,level)),slot+'.'+idx)
    }
  }
  const ids = spec.hits.map(h=>h.id)
  checkFor(ids.length && new Set(ids).size===ids.length,'missing/duplicate direct hits')
  const selected = highlightConfigs[key]
  checkFor(selected.size>0,'missing main attacks')
  const extra = spec.rules?.flatMap(r=>r.effects).filter(e=>['strike','copy'].includes(e.type)) ?? []
  const generated = extra.map(e=>e.id)
  for (const id of selected.keys()) {
    // A category copy expands into one ID per matching source attack.
    const copied = extra.some(e=>e.type==='copy' && id.startsWith(e.id+'.') && ids.includes(id.slice(e.id.length+1)))
    checkFor(ids.includes(id)||generated.includes(id)||copied,'unknown main attack '+id)
  }
  if (standbyAttacks[key]) checkFor(ids.includes(standbyAttacks[key]),'unknown standby attack')
  if (engine==='configured') {
    checkFor(spec.rules.length>0,'missing rule book')
    const controlKeys = new Set(spec.rules.map(r=>r.control?.key).filter(Boolean))
    for (const rule of spec.rules) {
      const field = rule.control
      if (field) {
        controls++
        const min=field.min??0
        checkFor(field.label && field.hint && field.key.startsWith('actor.'),field.key+' missing text/key')
        checkFor([field.value,field.full??field.value].every(n=>Number.isInteger(n)&&n>=min&&n<=field.max),field.key+' default')
        checkFor(!field.choices||field.choices.length===field.max+1,field.key+' choices')
      }
      for (const e of rule.effects) {
        for (const owner of [e.display?.control ?? []].flat()) {
          checkFor(controlKeys.has('actor.'+owner),rule.name+' unknown benefit owner '+owner)
        }
        for(const target of [e.target].flat()) {
          if (typeof target==='string' && target.includes('.')) checkFor(ids.includes(target)||generated.includes(target),rule.name+' unknown target '+target)
        }
      }
    }
    if(spec.notes.some(n=>n.includes('暂未计算'))) omissions.push(key+' '+spec.name)
  } else {
    controls+=spec.controls.length
    for (const field of spec.controls) {
      checkFor(field.label?.trim() && field.hint?.trim(),field.key+' missing control description')
    }
  }

  const sample = newLoadout(profile)
  if (engine==='ganyu') {
    for(let c=0;c<=6;c++) {
      const result=calculate({...sample,constellation:c},defaultEnemy())
      checkFor(result.rows.length&&result.rows.every(r=>Number.isFinite(r.expected)),'Ganyu baseline')
      runs++
      hits+=result.rows.length
    }
    continue
  }
  function verifyGains(id,gains) {
    for (const g of gains ?? []) {
      const name = id + ' ' + g.stat
      checkFor(Number.isFinite(g.value), name+' invalid gain')
      checkFor(g.cap == null || Number.isFinite(g.cap) && g.value<=g.cap+1e-6, name+' invalid gain cap')
      checkFor(![g.label,g.gap,...g.basis??[]].some(v=>v!=null && (!v.trim() || /NaN|Infinity|undefined|\[object /.test(v))), name+' invalid gain text')
      gainChecks++
    }
  }
  const seen = new Set()
  function inspect(c,full,team,overrides={},level=10,ascension=6) {
    const build={...sample,ascension,level:ascension===0?1:90,constellation:c,talents:{normal:level,skill:level,burst:level}}
    const scene=createScene()
    scene.fullBuffs=full
    scene.partyElements=team
    scene.aura=full?'burning':'none'
    scene.values={...overrides}
    if(team.length)scene.partyTraits={moon:2,witch:1,witchAlly:1,travelerUnlocked:1}
    if (team.length) Object.assign(scene.values,{'party.moon':2,'party.witch':1,'party.witchAlly':1,'party.travelerUnlocked':1})
    try {
      const sheet=loadoutPanel(profile,build,scene)
      const ctx={profile,build,scene,panel:{...sheet.panel},base:{...sheet.base}}
      if(engine==='configured'){
        const before=beforeEquipment(spec,ctx,ctx.base,ctx.panel)
        checkFor(Number.isFinite(before.baseAttack),'base attack')
        for (const [id,gains] of before.gains) verifyGains(id,gains)
        for(const {bonuses} of before.changes) checkFor(Object.values(bonuses).every(Number.isFinite),'input stat')
      }
      const rules=engine==='configured'?configuredRules(spec,ctx):resolvePilot(ctx,spec)
      checkFor(rules.hits.length&&new Set(rules.hits.map(h=>h.id)).size===rules.hits.length,'no hits or duplicated hit')
      checkFor(new Set(rules.controls.map(h=>h.key)).size===rules.controls.length,'duplicated control')
      for (const control of rules.controls) {
        seen.add(control.key)
        verifyGains(control.key,control.gains)
        checkFor(control.value >= (control.min ?? 0) && control.value <= (control.limit ?? control.max),control.key+' effective value')
      }
      for(const change of rules.changes??[])for(const [stat,n]of Object.entries(change.bonuses))ctx.panel[stat]+=n
      const parts = rules.hits.map(hit=>{
        hits++
        const part = settle(ctx,rules,hit)
        const {expected,nonCrit,crit}=part
        checkFor([expected,nonCrit,crit].every(n=>Number.isFinite(n)&&n>=0),'invalid result '+hit.id)
        const d=part.details
        checkFor(nonCrit===d.direct && crit===d.direct*(1+d.cd) && expected===d.direct*(1+d.cr*d.cd),hit.id+' includes independent damage')
        checkFor(part.count===1 && !('count' in hit || 'maxCount' in hit),hit.id+' unexpected hit count')
        checkFor(!hit.talentRepeat || (Number.isInteger(hit.talentRepeat) && hit.talentRepeat>1),hit.id+' invalid repeat')
        if(hit.talentTotal)checkFor(!d.reacted && !d.procs.length,hit.id+' total applied a reaction')
        return part
      })
      const lines = aggregate(parts,key,rules.controls,build.constellation)
      const primary = highlightIds([{rows:lines}])
      const actions = lines.filter(h=>primary.has(h.id))
      checkFor(actions.length>0,'empty main attacks '+JSON.stringify(overrides))
      checkFor(new Set(actions.map(h=>h.label)).size===actions.length,'duplicate main labels '+actions.map(h=>h.label))
      checkFor(!lines.some(h=>'members' in h || h.id.includes('.total.')),'computed attack sum')
      runs++
    }catch(error){checkFor(false,error.message)}
  }
  const team=['火','水','雷']
  for(let c=0;c<=6;c++)for(const full of [false,true])inspect(c,full,full?team:[])
  inspect(0,true,[],{},1,0)
  inspect(6,true,['岩','草','冰'],{},15)
  for (const party of [['草','水'],['雷','火'],['岩','岩','岩'],['风','冰','水']])inspect(6,true,party)
  if (engine==='configured') {
    for (const {control:f} of spec.rules) if(f) {
      const min=f.min??0
      const options=f.max<=12?Array.from({length:f.max-min+1},(_,i)=>min+i):[min,min+1,Math.floor(f.max/2),f.max-1,f.max]
      for (const n of options) {
        inspect(6,true,team,{[f.key]:n})
        inspect(0,false,[],{[f.key]:n})
        samples+=2
      }
    }
    for (const {control:f} of spec.rules) if(f&&!seen.has(f.key)) {
      const values=Object.fromEntries(spec.rules.flatMap(r=>r.control?[[r.control.key,r.control.max]]:[]))
      inspect(6,true,team,{...values,backstage:1})
      inspect(6,true,team,values)
      checkFor(seen.has(f.key),'unreached control '+f.key)
    }
  }
}
console.log({profiles:roster.length,rows,controls,weapons:Object.keys(weaponConfigs).length,sets:Object.keys(artifactConfigs).length,runs,samples,hits,gainChecks})
check(!omissions.length, 'Unresolved talent rows: '+omissions.join(', '))
if(errors.size)throw Error([...errors].join('\n'))
