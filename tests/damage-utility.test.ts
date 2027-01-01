import assert from 'node:assert/strict'
import test from 'node:test'
import { loadoutProfile, newLoadout } from '../app/calculator/loadout.ts'
import { evaluate } from '../app/calculator/damage/evaluate.ts'
import { talentParam } from '../app/calculator/damage/basic.ts'
import { createScene } from '../app/calculator/damage/scene.ts'
import { ganyuSupport } from '../app/calculator/damage/support/ganyu.ts'
import type { Panel } from '../app/calculator/damage/contract.ts'

function actor(n:number|string, constellation=0) {
  const key=typeof n==='number'?String(n+1e7):n
  const profile=loadoutProfile(key,'calculator')
  const build={...newLoadout(profile),constellation}
  const scene=createScene({a:build})
  function run(values:Record<string,number>={}, stats:Partial<Panel>={}){
    const result=evaluate(profile,build,{...scene,values},stats)
    const get=(id:string)=>result.support.find(r=>r.id==='utility.'+id)
    function row(id:string) {
      const effect=get(id)
      assert.ok(effect,profile.character.name+' missing '+id)
      return effect
    }
    return {result,row,get}
  }
  return {scene,build,run}
}
const near=(actual:number,expected:number)=>assert.ok(Math.abs(actual-expected)<1e-6,actual+' != '+expected)

test('莫娜的水星天辉光由魔导队伍解锁，只加成其他队员下次蒸发',()=>{
  const m=actor(41)
  m.scene.aura='pyro'
  const values={'party.witch':1,'party.witchAlly':1}
  assert.equal(m.run(values).get('mercury'),undefined)
  m.scene.partyElements=['火']
  for(const disabled of ['party.witch','party.witchAlly']){
    const off=m.run({...values,[disabled]:0,'actor.mercury':3})
    assert.equal(off.get('mercury'),undefined)
    assert.ok(!off.result.controls.some(v=>v.key==='actor.mercury'))
  }
  const direct=m.run(values).result.rows.map(r=>r.expected)
  for(let stacks=0;stacks<=3;stacks++){
    const r=m.run({...values,'actor.mercury':stacks})
    near(r.row('mercury').value,stacks*5)
    assert.deepEqual(r.result.rows.map(hit=>hit.expected),direct)
    near(r.result.controls.find(c=>c.key==='actor.mercury')!.gains![0]!.value,stacks*5/100)
  }
})

test('菈乌玛战技双暴辅助遵循初辉与满辉各自的触发开关',()=>{
  const l=actor(119,2)
  l.scene.partyElements=['水']
  const full={'party.moon':2,'actor.gleam':1,'actor.light':1}
  const on=l.run(full)
  near(on.row('moonCr').value,10)
  near(on.row('moonCd').value,20)
  assert.equal(on.get('lightCr'),undefined)
  const off=l.run({...full,'actor.gleam':0})
  assert.equal(off.get('moonCr'),undefined)
  assert.equal(off.get('moonCd'),undefined)
  near(off.row('moonBloom').value,40)
  const first=l.run({...full,'party.moon':1})
  assert.equal(first.get('moonCr'),undefined)
  near(first.row('lightCr').value,15)
  assert.equal(l.run({...full,'party.moon':1,'actor.light':0}).get('lightCr'),undefined)
})

test('雅珂达初辉不计满辉专属回能，装满、转化与六命双暴独立检查',()=>{
  const j=actor(124,6)
  j.scene.partyElements=['水']
  const full={'party.moon':2,'actor.bottle':2,'actor.ball':0,'actor.coordinator':1,'actor.fluff':1}
  const first=j.run({...full,'party.moon':1})
  for(const id of ['energy.refund0','energy.refund1','moonCr','moonCd'])assert.equal(first.get(id),undefined)
  const active=j.run(full)
  near(active.row('energy.refund0').value,2)
  near(active.row('energy.refund1').value,4)
  near(active.row('moonCr').value,5)
  near(active.row('moonCd').value,40)
  assert.equal(j.run({...full,'actor.bottle':1}).get('energy.refund0'),undefined)
  assert.equal(j.run({...full,'actor.coordinator':0}).get('energy.refund1'),undefined)
  const off=j.run({...full,'actor.fluff':0})
  assert.equal(off.get('moonCr'),undefined)
  assert.equal(off.get('moonCd'),undefined)
  near(off.row('energy.refund0').value,2)
})

test('叶洛亚按月兆与六命强化执灯之誓，队友专属效果不加给本人',()=>{
  for(const c of [0,5,6]){
    const y=actor(127,c)
    assert.equal(y.run({'party.moon':2}).get('vowEm'),undefined)
    y.scene.partyElements=['水']
    const first=y.run({'party.moon':1}), full=y.run({'party.moon':2})
    assert.ok(full.result.controls.some(x=>x.key==='party.moon'&&x.value===2))
    assert.equal(first.get('vowEm'),undefined)
    near(full.row('vowEm').value,c===6?80:50)
    near(full.row('vowCr').value,c===6?10:5)
    near(full.row('vowCd').value,c===6?30:10)
    assert.deepEqual(full.result.panel,first.result.panel)
    assert.deepEqual(full.result.rows.map(x=>x.expected),first.result.rows.map(x=>x.expected))
  }
})

test('伊涅芙不显示无实际收益的月兆等级，月感电天赋继续结算',()=>{
  const i=actor(116,6)
  i.scene.partyElements=['水']
  const second=i.run({'party.moon':2})
  assert.ok(!second.result.controls.some(c=>c.key==='party.moon'))
  assert.ok(second.result.rows.some(r=>r.id==='skill.cloud'&&r.expected>0))
  assert.deepEqual(second.result.rows.map(r=>r.expected),i.run({'party.moon':1}).result.rows.map(r=>r.expected))
})

test('鼓舞领域取基础攻击力，低生命零命失效，一命解除门槛，非伤害项与暴击隔离',()=>{
  const zero=actor(32)
  const high=zero.run()
  assert.equal(high.row('inspiration').group,'burst')
  assert.equal(high.row('inspiration').main,true)
  near(high.row('inspiration').value,high.result.base.atk*1.008)
  near(zero.run({},{atk:1000,cd:1,cr:1}).row('inspiration').value,high.row('inspiration').value)
  assert.equal(zero.run({'actor.above70':0}).row('inspiration').value,0)
  assert.equal(zero.run({'actor.inspire':0}).row('inspiration').value,0)
  const unlocked=actor(32,1).run({'actor.above70':0})
  near(unlocked.row('inspiration').value,unlocked.result.base.atk*1.208)
  assert.ok(unlocked.result.rows.every(r=>!r.id.startsWith('utility.')))
})
test('雷神按梦想一心倍率和超过 100% 的充能恢复，单次与五次结果分列',()=>{
  const profile=actor(52)
  const {row,result}=profile.run({}, {er:100})
  const per=2.5*(1+.6*(result.panel.er-1))
  near(row('energy.musou').value,per)
  near(row('energy.musouTotal').value,5*per)
  assert.equal(row('energy.musouTotal').kind,'energy')
  assert.ok(row('energy.musouTotal').main)
  const dori=actor(68)
  near(dori.run({},{er:400}).row('energy.interest').value,15)
  near(dori.run({},{er:400}).row('energy.lamp').value,2.5)
})
test('万叶的适用元素使用扩散快照，圣显之钥转化的精通不能二次增伤',()=>{
  const k=actor(47,2)
  k.build.weaponId=11511
  const {row,result,get}=k.run({'actor.skillElement':1,'actor.burstElement':2,'actor.swirl.pyro':1,'actor.swirl.hydro':1,
    'actor.swirlEm.hydro':450,'weapon.11511.layers':3})
  near(row('swirl.pyro').value,(result.panel.em-result.convertedEm!)*.04)
  near(row('swirl.hydro').value,18)
  assert.equal(row('swirl.hydro').group,'burst')
  assert.equal(row('field').value,200)
  assert.equal(get('swirl'),undefined)
})
test('申鹤和云堇按当前技能与队伍结算附加值，冰翎次数耗尽即移除',()=>{
  const shenhe=actor(63)
  const ice=shenhe.run({'actor.quill':1,'actor.quillActive':1})
  near(ice.row('quillActive.flat').value,ice.result.panel.atk*.821808)
  assert.equal(shenhe.run({'actor.quill':1,'actor.quillActive':0}).get('quillActive.flat'),undefined)
  const yunjin=actor(64)
  yunjin.scene.partyElements=['冰','水','火']
  const flag=yunjin.run()
  near(flag.row('formation.flat').value,flag.result.panel.def*(.57888+.115))
  assert.equal(yunjin.run({'actor.formation':0}).get('formation.flat'),undefined)
})
test('芙宁娜气氛超过增伤上限时仅提高生命，受治疗加成与增伤均封顶',()=>{
  const a=actor(89,2)
  const full=a.run({'actor.fanfare':400}),excess=a.run({'actor.fanfare':800})
  near(full.row('fanfare.bonus').value,100)
  near(full.row('care').value,40)
  near(excess.row('care').value,40)
  near(excess.row('fanfare.bonus').value,100)
  assert.ok(excess.result.panel.hp>full.result.panel.hp)
})
test('伊安珊直接使用转化前贡献，行秋额外免伤不超过 24%',()=>{
  const a=actor(110)
  const {row,result}=a.run({'actor.soul':10})
  const buff=row('soul.atk')
  near(buff.value,(result.panel.atk-buff.value)*.05)
  assert.match(buff.note,/转化前攻击力/)
  const x=actor(25).run({}, {hydro:200})
  near(x.row('rainSword').value,29+24)
  assert.equal(x.row('rainSword').kind,'reduction')
})
test('雷主六命每第三次落雷多回复一点，甘雨霜华矢无论命中几次仅计一次回能',()=>{
  for(const traveler of ['10000005-雷','10000007-雷']){
    const {row,result}=actor(traveler,6).run({'actor.bolts':7})
    const energy=talentParam(traveler,'burst',3,result.build.talents.burst)
    near(row('energy.bolts').value,energy)
    near(row('energy.strongBolt').value,energy+1)
  }
  const p=loadoutProfile()
  const b={...newLoadout(p),constellation:4}
  const rows=ganyuSupport(b,createScene({a:b}),{a4:1,c1:1,c4:3,arrowHits:1},{hp:30000})
  const energy=rows.filter(r=>r.kind==='energy'&&r.id.startsWith('utility.'))
  assert.equal(energy.length,1)
  assert.equal(energy[0]!.action,'charged')
  near(energy[0]!.value,2)
  near(rows.find(r=>r.id==='utility.summon')!.value,30000*talentParam('10000037','skill',1,b.talents.skill))
  near(rows.find(r=>r.id==='utility.west')!.value,15)
})
test('哥伦比娅三、五命也提供 1.5% 月曜擢升，所有命座的伤害和辅助结果使用同一倍率',()=>{
  for(const [c,percent] of [0,1.5,8.5,10,11.5,13,20].entries()){
    for(const [gravity,id] of ['skill.charge','skill.bloom','skill.crystal'].entries()){
      const {get,result}=actor(125,c).run({'actor.gravity':gravity+1})
      const hit=result.rows.find(row=>row.id===id)!
      near((hit.details.lunar?.elevate??0)*100,percent)
      near(get('moonElevation')?.value??0,percent)
    }
  }
})
test('赤鬃之血与净焰剑狱分别列出，丝柯克六命只列七相一闪的单次受击减伤',()=>{
  const d=actor(79).run()
  near(d.row('mitigation').value,50)
  near(d.row('redmaneReduction').value,60)
  const s=actor(114,6)
  assert.equal(s.run({'actor.seven':0}).get('slash'),undefined)
  assert.equal(actor(114,5).run({'actor.seven':1}).get('slash'),undefined)
  near(s.run({'actor.seven':1,'actor.slash':0}).row('slash').value,80)
  near(s.run({'actor.seven':1,'actor.slash':1}).row('slash').value,80)
})
