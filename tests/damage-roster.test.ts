import {test} from 'node:test'
import assert from 'node:assert/strict'
import { loadoutCharacters, loadoutProfile, newLoadout } from '../app/calculator/loadout.ts'
import { calculate, defaultBuild, defaultEnemy, type Build } from '../app/calculator/engine.ts'
import { damageBuild } from '../app/calculator/ganyu/damage-report.ts'
import { trialRolls } from '../app/calculator/ganyu/damage-trial.ts'
import { createScene, pilotKeys, auraNames } from '../app/calculator/damage/scene.ts'
import { basicRules } from '../app/calculator/damage/basic.ts'
import { evaluate } from '../app/calculator/damage/evaluate.ts'
import { settle, aggregate } from '../app/calculator/damage/settle.ts'
import { replaceWeapon, gainsFor, rollValues, compareRows, unionRows, trialScene } from '../app/calculator/damage/trial.ts'
import type { Hit, Context, Element, Rules, Panel } from '../app/calculator/damage/contract.ts'
import {damageLink, damageRoute} from '../app/utils/damage-route.ts'
import {pageScrollTarget} from '../app/utils/page-scroll.ts'

function near(value:number,target:number) {
  assert.ok(Math.abs(value-target) < Math.max(1e-6,Math.abs(target)*1e-8),value+' vs '+target)
}
function fixture() {
  const profile = loadoutProfile('10000046','calculator')
  const build = newLoadout(profile)
  const scene = createScene()
  const panel = {atk:2000,pyro:.5,cr:.6,cd:1.2,em:0,hydro:0,anemo:0,cryo:0,electro:0,dendro:0,geo:0,physical:0} as Panel
  const ctx:Context = {profile,build,scene,panel,base:panel}
  const hit:Hit = {id:'x',label:'test',group:'normal',kind:'normal',element:'pyro',terms:[{stat:'atk',ratio:1.5}]}
  const rules:Rules = {hits:[hit],controls:[],notes:[]}
  return {ctx,hit,rules,scene,panel,profile,build,run:()=>settle(ctx,rules,hit)}
}

test('Ganyu baseline keeps legacy raw hits, missed arrow, A1 and C1 in the old calculator',()=>{
  const p = loadoutProfile('10000037','calculator')
  const old = defaultBuild()
  old.constellation = 1
  old.conditions.a1 = true
  const b = damageBuild(old,p)!
  const pair = calculate(b,defaultEnemy())
  const arrow = pair.rows.find(r=>r.id==='arrow')!
  const bloom = pair.rows.find(r=>r.id==='bloom')!
  near(arrow.expected,2000.2359756024998)
  near(bloom.expected,4702.538903752781)
  assert.ok(!('totals' in pair))
  b.conditions.arrowHits = false
  assert.equal(old.conditions.arrowHits,true)
  const miss = calculate(b,defaultEnemy())
  const missedBloom = miss.rows.find(r=>r.id==='bloom')!
  near(missedBloom.expected,bloom.expected * .9 / 1.025)
  assert.ok(missedBloom.expected < bloom.expected)
  assert.throws(()=>evaluate(p,b,createScene()))
})

test('profile validation, weapon compatibility and traveler isolation fail closed at the damage boundary',()=>{
  const {profile,build,scene} = fixture()
  for (const bad of ['10000005','10000007-无','ganyu','missing']) assert.throws(()=>loadoutProfile(bad,'calculator'))
  for (const b of [{...build,weaponId:0},{...build,weaponId:15502},{...build,avatarKey:'10000052'},defaultBuild()]) {
    assert.equal(damageBuild(b,profile),undefined)
    assert.throws(()=>evaluate(profile,b,scene))
  }
  const ice = loadoutProfile('10000007-冰','calculator')
  const hydro = loadoutProfile('10000007-水','calculator')
  assert.equal(damageBuild(newLoadout(ice),hydro),undefined)
  const weak = replaceWeapon(profile,{...build,refinement:5,weaponTriggers:{enabled:true,values:{low:1}}},profile.weapons.find(w=>w.rarity===1)!.id)
  assert.equal(weak.weaponLevel,70)
  assert.equal(weak.weaponAscension,4)
  assert.equal(weak.refinement,1)
  assert.equal(weak.weaponTriggers,undefined)
  assert.throws(()=>replaceWeapon(profile,build,15502))
  assert.throws(()=>evaluate(profile,build,{...scene,level:0}))
  assert.throws(()=>evaluate(profile,build,{...scene,resistance:{...scene.resistance,geo:NaN}}))
})

test('single, selection and comparison links retain the full variant key and navigate to top',()=>{
  const uid='123456789', avatar='10000007-冰'
  const keys=['showcase-3','local-2']
  const route = (path:string, fullPath:string) => ({path,fullPath,hash:''})
  for (const view of ['single','select','compare'] as const) {
    const {path,query} = damageLink(uid,view,keys,avatar)
    assert.equal(path,'/calculator/detail')
    assert.equal(query.avatar,avatar)
    assert.deepEqual(damageRoute(query),{uid,view,keys:view==='single'?keys.slice(0,1):keys})
    assert.deepEqual(pageScrollTarget(route(path,path+'?set=local-2'),route(path,path+'?set=local-1'),null),{left:0,top:0})
  }
})

test('hand-calculated 2,025 direct / 4,455 crit / 3,483 expected, immunity and separate defense modifiers',()=>{
  const {run,hit,scene,panel,rules}=fixture()
  near(run().nonCrit,2025)
  near(run().crit,4455)
  near(run().expected,3483)
  panel.cr=0
  near(run().expected,2025)
  panel.cr=2
  near(run().expected,4455)
  scene.immune.pyro=true
  assert.equal(run().expected,0)
  scene.immune.pyro=false
  scene.resistance.pyro=80
  near(run().details.resistance,1/4.2)
  scene.resistance.pyro=-30
  near(run().details.resistance,1.15)
  rules.defenseDown=.3
  hit.modifiers=[{name:'C2',ignoreDef:.6}]
  near(run().details.defense,1/(1+.7*.4))
})

test('amplification applies to one hit regardless of the displayed repeat and old positive counts',()=>{
  const {run,scene,hit,panel}=fixture()
  scene.aura='hydro'
  hit.talentRepeat=3
  near(run().expected,3483*1.5)
  scene.reactions.x=2
  near(run().expected,3483*1.5)
  scene.counts.x=1
  assert.equal(run().details.reacted,1)
  near(run().expected,3483*1.5)
  scene.aura='cryo'
  near(run().expected,3483*2)
  scene.aura='pyro'
  hit.element='cryo'
  near(run().details.reaction!.factor,1.5)
  hit.element='hydro'
  panel.em=800
  near(run().details.reaction!.factor,2*(1+2.78*800/2200))
  const a=run()
  scene.counts.x=0
  const b=run()
  assert.equal(b.expected,0)
  near(aggregate([a,b])[0]!.expected,a.expected)
})

test('transformative damage uses its own resistance and mastery, additive damage uses defense and crit',()=>{
  const {hit,scene,panel,run}=fixture()
  const level=1446.8535
  panel.em=500
  for (const [element,aura,coefficient,target] of [
    ['anemo','pyro',.6,'pyro'], ['pyro','electro',2.75,'pyro'], ['electro','hydro',2,'electro'],
    ['electro','cryo',1.5,'cryo'],['pyro','dendro',.25,'pyro'],['dendro','hydro',2,'dendro'],
    ['pyro','dendro_core',3,'dendro'],['electro','dendro_core',3,'dendro'],['geo','frozen',3,'physical'],
  ] as [Element,string,number,Element][]) {
    scene.aura=aura
    hit.element=element
    scene.resistance[target]=25
    const reacted = run()
    const extra = level*coefficient*(1+16*500/2500)*.75
    near(reacted.details.reactionExpected,extra)
    near(aggregate([reacted]).find(r=>r.split==='reaction')!.expected,extra)
    scene.aura='none'
    const plain=run()
    for (const metric of ['expected','crit','nonCrit'] as const) near(reacted[metric],plain[metric])
    scene.aura=aura
    scene.immune[target]=true
    assert.equal(run().details.reactionExpected,0)
    scene.immune[target]=false
    scene.resistance[target]=10
  }
  scene.aura='quicken'
  for (const [element,k] of [['electro',1.15],['dendro',1.25]] as const) {
    hit.element=element
    near(run().expected,(3000+level*k*(1+5*500/1700))*.5*.9*(1+.6*1.2))
  }
})

test('same set and scene are immutable during trial and mixed-constellation comparisons',()=>{
  const p=loadoutProfile('10000060','calculator')
  const a=newLoadout(p),b:Build={...a,constellation:2}
  const scene=createScene()
  scene.aura='pyro'
  const before=structuredClone({a,b,scene})
  const reports=[evaluate(p,a,scene),evaluate(p,b,scene)]
  const id='burst.arrow'
  assert.equal(unionRows(reports).filter(r=>r.id===id).length,1)
  const ranking=compareRows(reports,id,'expected')
  assert.deepEqual(ranking.map(v=>v.index),[1,0])
  assert.equal(ranking[1]!.value,undefined)
  const trial=trialRolls(a.artifacts,{hpPct:1})
  const simulated=evaluate(p,a,scene,rollValues(trial))
  const gains=gainsFor(simulated,trial,simulated.rows.find(r=>r.id==='burst.2'),'expected')
  assert.equal(gains.length,10)
  assert.ok(typeof gains[trial.findIndex(r=>r.k==='hpPct')]==='object')
  assert.equal(gains[trial.findIndex(r=>r.k==='atk')],'无收益')
  assert.deepEqual({a,b,scene},before)
  const current={...scene,values:{'actor.hp':50,'weapon.15502.layers':5,'enemy.hp':10}}
  assert.deepEqual(trialScene(current,scene,['actor','weapon']).values,{'enemy.hp':10})
})

test('every routed profile has finite output, with all pilot constellations and enemy states covered',()=>{
  const pilots=loadoutCharacters.filter(c=>pilotKeys.includes(c.key))
  assert.equal(pilots.length,8)
  assert.equal(new Set(pilots.map(p=>p.weaponType)).size,5)
  assert.equal(new Set(pilots.map(p=>p.element)).size,7)
  for (const c of loadoutCharacters) {
    const p=loadoutProfile(c.key,'calculator')
    const b=damageBuild(newLoadout(p),p)!
    assert.ok(b,c.key)
    if (c.id==='10000037') continue
    const pilot=pilotKeys.includes(c.key)
    for (let i=0;i<=(pilot?6:0);i++) for (const aura of pilot?Object.keys(auraNames):['none']) {
      const r=evaluate(p,{...b,constellation:i},{...createScene(),aura})
      assert.equal(r.pilot,pilot)
      assert.ok(r.rows.some(h=>h.expected>0),c.key)
      assert.equal(r.rows.length,new Set(r.rows.map(h=>h.id)).size,c.key)
      assert.equal(r.controls.length,new Set(r.controls.map(t=>t.key)).size,c.key)
      assert.ok(r.rows.every(h=>[h.nonCrit,h.crit,h.expected].every(n=>Number.isFinite(n) && n>=0)),c.key)
    }
  }
})

test('cross-check each pilot direct hit against separately exported raw talent rows at three levels',()=>{
  for (const key of pilotKeys.slice(1)) {
    const p=loadoutProfile(key,'calculator')
    for (const level of [1,6,10]) {
      const build={...newLoadout(p),weaponId:p.weapons.find(w=>w.rarity===1)!.id,weaponLevel:70,weaponAscension:4,
        constellation:0,talents:{normal:level,skill:level,burst:level}}
      const report=evaluate(p,build,createScene())
      const raw=basicRules(report).hits
      for (const row of report.rows.filter(r=>r.details)) {
        const srcId=({'skill.midare':'normal.12','skill.midare.collision':'normal.10'} as Record<string,string>)[row.id] || row.id
        const ref=raw.find(r=>r.id===srcId)!
        assert.ok(ref,key+' '+row.id)
        const el=row.id.startsWith('skill.midare') ? 'anemo' : ref.element
        const bonus=key==='10000016' && row.group==='burst' ? .2 : 0
        const base=ref.terms.reduce((n,t)=>n+t.ratio*report.panel[t.stat as keyof Panel],0)
        const nonCrit=base*(1+report.panel[el]+bonus)*.5*.9
        assert.equal(row.element,el)
        assert.equal(row.kind,ref.kind)
        near(row.nonCrit,nonCrit)
        near(row.crit,nonCrit*(1+report.panel.cd))
        near(row.expected,nonCrit*(1+report.panel.cr*report.panel.cd))
      }
    }
  }
})

test('overvape, double swirl and shatter use separate damage elements and never duplicate a proc',()=>{
  const {scene,hit,run}=fixture()
  scene.aura='electro_charged'
  const combined=run()
  const rows=aggregate([combined])
  assert.deepEqual(rows.map(r=>r.id),['x','x.reaction.overload.pyro'])
  const direct=rows.find(r=>r.id===hit.id)!
  const overload=rows.find(r=>r.split==='reaction')!
  near(direct.expected,3483*1.5)
  near(overload.expected,1446.8535*2.75*.9)
  for(const metric of ['expected','crit','nonCrit'] as const) {
    near(rows[0]![metric],direct[metric])
  }
  hit.element='anemo'
  assert.equal(run().details.procs.length,1)
  scene.values.doubleSwirl=1
  scene.resistance.hydro=40
  assert.deepEqual(run().details.procs.map(p=>p.element),['electro','hydro'])
  near(run().details.independent,1446.8535*.6*(.9+.6))
  scene.aura='frozen_hydro'
  hit.element='pyro'
  hit.kind='plunge'
  near(run().details.direct,2025*1.5)
  near(run().nonCrit,2025*1.5)
  near(run().details.independent,1446.8535*3*.9)
})

test('a per-hit aura updates the actual reaction, resonance and conditional weapon for that hit only',()=>{
  const {profile,build,scene}=fixture()
  build.weaponId=13401
  scene.values['actor.paramita']=1
  scene.partyElements=['冰','冰','雷']
  scene.auras={'normal.1':'hydro','normal.2':'cryo'}
  const rows=evaluate(profile,build,scene).rows
  const details=(id:string)=>rows.find(row=>row.id===id)!.details!
  assert.equal(details('normal.1').reaction?.name,'蒸发')
  assert.equal(details('normal.2').reaction?.name,'融化')
  assert.equal(details('normal.3').reaction,undefined)
  near(details('normal.2').cr-details('normal.1').cr,.15)
  near(details('normal.1').bonus-details('normal.2').bonus,.20)
})

test('lunar and stellar clauses are visible as pending and excluded from basic damage totals',()=>{
  for(const [key,pattern] of [['10000125',/引力干涉·月感电/],['10000133',/棱晶弹星超导/]] as const) {
    const p=loadoutProfile(key,'calculator')
    const report=evaluate(p,newLoadout(p),createScene())
    assert.equal(report.pilot,false)
    assert.match(report.notes.join(''),pattern)
    assert.ok(!report.rows.some(r=>pattern.test(r.label)))
  }
})
