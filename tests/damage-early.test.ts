import assert from 'node:assert/strict'
import { test } from 'node:test'
import { loadoutProfile, newLoadout } from '../app/calculator/loadout.ts'
import { createScene } from '../app/calculator/damage/scene.ts'
import { evaluate } from '../app/calculator/damage/evaluate.ts'

function close(actual:number, expected:number) {
  assert.ok(Math.abs(actual-expected)<1e-6, actual+' ≠ '+expected)
}

// No passive weapon, no set effects. Inputs are independent of the default
// buff preset, including a previously saved party with Hexerei unlocked.
function run(id:number, values:Record<string,number> = {}, options:{
  constellation?:number, witch?:boolean, solo?:boolean, backstage?:boolean, aura?:string, normal?:number,
} = {}) {
  const profile = loadoutProfile(String(10000000+id),'calculator')
  const a = { ...newLoadout(profile), constellation:options.constellation ?? 6,
    weaponId:profile.weapons.find(w=>w.rarity===1)!.id, weaponAscension:4, weaponLevel:70,
    talents:{normal:options.normal??1,skill:1,burst:1} }
  const scene = createScene({teamEnabled:!options.solo,partyElements:['水'],
    partyTraits:{witch:Number(!!options.witch),witchAlly:1}})
  scene.values = Object.fromEntries(Object.entries(values).map(([k,v])=>['actor.'+k,v]))
  if (options.backstage) scene.values.backstage = 1
  if (options.aura) scene.aura = options.aura
  const report = evaluate(profile,a,scene)
  const find = (id:string) => report.rows.find(row=>row.id===id)
  const hit = (id:string) => {
    const row = find(id)
    assert.ok(row?.details,profile.character.name+' 缺少 '+id)
    return {...row,details:row.details}
  }
  return {...report,find,hit}
}

test('Razor needs only his own lesson for the wolf, but two Hexerei members for excess sigils',()=>{
  const values = {wolf:1,overflow:1,sigils:1,bolt:1,prey:1}
  const solo = run(20,values,{witch:true,solo:true})
  const team = run(20,values,{witch:true})
  const before = run(20,values)
  close(solo.hit('burst.wolf1').details.raw - before.hit('burst.wolf1').details.raw,.7*solo.panel.atk)
  assert.ok(!solo.find('skill.overflow'))
  close(team.hit('skill.overflow').details.raw,1.5*team.panel.atk)
  close(team.hit('normal.bolt').details.raw,team.panel.atk)
  close(team.hit('normal.1').details.cr-team.base.cr,.2)
  close(team.hit('normal.1').details.cd-team.base.cd,.5)
  close(team.hit('normal.bolt').details.cr-team.base.cr,.2)
})

test('Venti can shred both Physical and Anemo, while only his transferred damage gets the additional resistance reduction',()=>{
  const values = {breeze:1,liberty:1,windHit:1,absorb:1,hurricane:1,eyeSwirl:1}
  const r = run(22,values)
  close(r.hit('skill.1').details.shred,.44)
  close(r.hit('normal.1').details.shred,.24)
  close(r.hit('burst.absorb').details.shred,.2)
  close(r.hit('skill.1').details.bonus,.25)
  close(r.hit('skill.1').details.cd-r.base.cd,1)
  const active = run(22,values,{witch:true})
  const retired = run(22,values,{witch:true,backstage:true})
  close(active.hit('burst.1').details.bonus-retired.hit('burst.1').details.bonus,.5)
  close(retired.hit('burst.absorb').details.multiplier,1.35)
  assert.equal(active.hit('normal.1').element,'anemo')
  assert.equal(run(22,values,{witch:true,solo:true}).hit('normal.1').element,'physical')
})

test('Klee’s extra spark and ATK bonus belong to C1 and her personal Pyro bonus to C6',()=>{
  const values = {chain:1,delight:1,spark:1,medals:3,third:1}
  const r = run(29,values,{witch:true})
  close(r.panel.atk,r.base.atk*1.6)
  close(r.hit('burst.chain').details.raw,r.panel.atk*.4264*1.2)
  close(r.panel.pyro-r.base.pyro,.5)
  close(r.hit('normal.third').nonCrit,r.hit('normal.4').nonCrit)
  assert.equal(r.hit('normal.4').details.multiplier,1.5)
  const locked = run(29,values,{constellation:0})
  assert.ok(!locked.find('burst.chain'))
  assert.ok(!locked.find('normal.third'))
  close(locked.panel.pyro,locked.base.pyro)
})

test('Fischl can aim at Oz, with independent overload and charged buffs doubled after a C6 follow-up',()=>{
  const values = {oz:1,aimOz:1,ozOverload:1,ozHex:1,ozFollow:1}
  const r = run(31,values,{witch:true})
  const solo = run(31,values,{witch:true,solo:true})
  close(r.panel.atk-solo.panel.atk,.45*r.base.atk)
  close(r.panel.em-solo.panel.em,180)
  close(r.hit('normal.sky').details.plain,r.hit('normal.7').details.plain*1.527)
  close(run(31,{...values,ozFollow:0},{witch:true}).panel.em-solo.panel.em,90)
  assert.ok(!run(31,{...values,oz:0},{witch:true}).find('normal.sky'))
})

test('Albedo spends Fatal Reckoning in exactly one mode and retains the background flowers as Burst damage',()=>{
  const values = {guard:1,reckoning:4}
  const front = run(38,values)
  const rear = run(38,values,{backstage:true})
  close(front.panel.def,front.base.def*1.5)
  for (const id of ['burst.1','burst.2']) {
    close(front.hit(id).details.flat,1.2*front.panel.def)
    close(rear.hit(id).details.flat,0)
  }
  assert.ok(!front.find('burst.extraFlowers'))
  assert.equal(rear.hit('burst.extraFlowers').count,1)
  close(rear.hit('burst.extraFlowers').details.raw,3*rear.panel.def)
  const buffed = run(38,{...values,flower:1,silver:1},{backstage:true,witch:true})
  close(buffed.hit('burst.extraFlowers').details.bonus-buffed.panel.geo,.00014*buffed.panel.def)
  const silver = run(38,{reckoning:0,silver:1,destroy:1},{witch:true})
  close(silver.hit('burst.2').details.flat,3.7*silver.panel.def)
  close(silver.hit('skill.2').details.flat,0)
})

test('Mona doubles both her normal and automatic Charged Attack on Omen targets, including the C1 off-field benefit',()=>{
  const values = {omen:1,automatic:1,omenHit:1,phantom:1}
  const r = run(41,values,{witch:true,solo:true,aura:'pyro'})
  close(r.hit('normal.5').details.multiplier,2)
  close(r.hit('normal.auto').details.multiplier,2)
  close(r.hit('normal.auto').details.cd-r.panel.cd,.15)
  close(r.hit('skill.phantom').details.raw,r.hit('skill.2').details.raw)
  close(r.hit('skill.phantom').details.plain,r.hit('skill.2').details.plain*.5)
  close(r.hit('burst.2').details.reaction!.scaling,1.15)
  close(run(41,values,{backstage:true,aura:'pyro'}).hit('burst.2').details.reaction!.scaling,1.24)
})

test('additional elemental hits, charged finishers, Pyro arrows and rolling kicks use their own multipliers',()=>{
  assert.equal(run(36).hit('normal.ice').count,1)
  assert.equal(run(42).hit('skill.blink').count,1)
  assert.ok(!run(42,{thunderclap:2,stiletto:1}).find('skill.blink'))
  close(run(43,{absorb:1},{witch:true,solo:true}).hit('burst.absorb').details.bonus,.2857142)
  const xinyan = run(44)
  close(xinyan.hit('normal.5').details.flat,.625455*.5*xinyan.panel.def)
  close(xinyan.hit('normal.6').details.flat,1.1309*.5*xinyan.panel.def)
  const yoimiya = run(49,{fireDance:1,gold:1,extraArrow:1})
  close(yoimiya.panel.atk,1.2*yoimiya.base.atk)
  close(yoimiya.hit('normal.extra.normal.1').details.plain,.6*yoimiya.hit('normal.1').details.plain)
  const sayu = run(53,{rolling:20})
  close(sayu.hit('skill.3').details.bonus,.033)
  close(sayu.hit('skill.4').details.bonus,.66)
})

test('C4 revenge, charged extra hits and C2 Sakura rank bonuses use the correct source',()=>{
  const beidou = run(24,{revenge:1})
  close(beidou.hit('normal.revenge').details.raw,.2*beidou.panel.atk)
  assert.ok(!run(24,{revenge:1},{constellation:3}).find('normal.revenge'))
  const yanfei = run(48,{brilliance:1,sealCrit:1,seals:2})
  close(yanfei.hit('normal.6').details.bonus,yanfei.hit('normal.eye').details.bonus)
  for(const [index,em] of [90,120,200].entries()){
    const value = {sakura:index+1}
    close(run(58,value,{constellation:2}).panel.em-run(58,value,{constellation:1}).panel.em,em)
  }
})

test('Master of Weaponry never double counts effective normal talent levels above the base cap',()=>{
  close(run(33).hit('normal.1').terms[0]!.ratio,.4128)
  close(run(33,{mastery:1}).hit('normal.1').terms[0]!.ratio,.4464)
  const imported = run(33,{mastery:1},{normal:11})
  assert.ok(!imported.controls.some(c=>c.key==='actor.mastery'))
  close(imported.hit('normal.1').details.raw,run(33,{},{normal:11}).hit('normal.1').details.raw)
})

test('off-field limits, team and self stat gains apply once and respect their rank',()=>{
  const values = {inspire:1}
  const bennett = run(32,values)
  assert.equal(bennett.hit('normal.1').element,'pyro')
  assert.equal(run(32,values,{backstage:true}).hit('normal.1').element,'physical')
  const itto = run(57,{lastKing:1})
  close(itto.panel.atk,1.2*itto.base.atk)
  close(itto.panel.def,1.2*itto.base.def)
  close(run(63,{quillStacks:50}).hit('skill.1').details.bonus,2.5)
  close(run(63,{divine:1},{backstage:true}).panel.cryo,0)
  close(run(65,{undying:1}).panel.em-run(65,{}).panel.em,150)
})
