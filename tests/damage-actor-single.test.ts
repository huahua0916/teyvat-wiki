import assert from 'node:assert/strict'
import { test } from 'node:test'
import { loadoutProfile, newLoadout } from '../app/calculator/loadout.ts'
import { talentParam } from '../app/calculator/damage/basic.ts'
import { characterConfigs } from '../app/calculator/damage/config/characters/index.ts'
import { evaluateForms } from '../app/calculator/damage/forms.ts'
import { createScene } from '../app/calculator/damage/scene.ts'

function sample(id:number, constellation=0, values:Record<string, number>={}) {
  const profile=loadoutProfile(String(10000000+id),'calculator')
  const build={...newLoadout(profile),constellation}
  const scene=createScene({a:build})
  for(const [key,value] of Object.entries(values)) scene.values['actor.'+key]=value
  const result=evaluateForms(profile,build,scene)
  function hit(key:string){
    const row=result.rows.find(r=>r.id===key)
    assert.ok(row,profile.character.name+' '+key)
    return row
  }
  return {...result,hit,field:(key:string)=>result.controls.find(c=>c.key==='actor.'+key)}
}
function near(a:number,b:number) { assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b) }

test('未选中旧段数时仍有对应单次伤害，额外攻击不复制天赋的命中数量',()=>{
  const cases:[number,string,string][]=[
    [15,'defeats','burst.1'],[27,'jades','normal.3'],[39,'paws','skill.1'],
    [42,'thunderclap','skill.blink'],[67,'extensions','burst.2'],[84,'hats','normal.15'],
    [112,'parfait','skill.special'],[114,'slash','skill.counter'],[116,'pulse','skill.cloud'],
    [119,'forestHits','skill.forest'],[127,'adon','burst.adon'],[131,'shadow','burst.shadow'],
    [133,'beam','normal.beam'],[143,'maxGaleC1','skill.third'],
  ]
  for(const [id,field,row] of cases) {
    const low=sample(id,6,{[field]:0}),high=sample(id,6,{[field]:99})
    assert.equal(low.field(field),undefined,id+' '+field)
    assert.equal(low.hit(row).count,1)
    near(low.hit(row).expected,high.hit(row).expected)
  }
  for(const [key,spec] of Object.entries(characterConfigs)) {
    for(const rule of spec.rules) for(const effect of rule.effects) {
      if(effect.type==='copy'||effect.type==='strike') {
        assert.equal(effect.count??1,1,key+' '+effect.id)
      }
    }
  }
})

test('丝柯克前十次普攻与二命攻击力独立，均默认生效且不影响极恶技·灭',()=>{
  const base=sample(114,0,{c2Attack:1})
  assert.equal(base.field('c2Attack'),undefined)
  assert.equal(base.field('wither')?.value,1)
  const full=sample(114,2,{spent:10})
  const exhausted=sample(114,2,{wither:0})
  const expired=sample(114,2,{wither:0,c2Attack:0})
  assert.equal(full.field('spent'),undefined)
  assert.equal(full.field('c2Attack')?.value,1)
  const amount=talentParam('10000114','burst',4+full.field('rifts')!.value,full.build.talents.burst)
  near(full.hit('skill.1').details.bonus-exhausted.hit('skill.1').details.bonus,amount)
  near(full.hit('skill.8').expected,exhausted.hit('skill.8').expected)
  near(full.panel.atk,exhausted.panel.atk)
  near(exhausted.panel.atk-expired.panel.atk,.7*full.base.atk)
  near(full.hit('burst.1').expected,expired.hit('burst.1').expected)
})

test('冰翎开关只控制当次附加值，施放方式带来的增伤及其他护盾档位独立保留',()=>{
  const on=sample(63,0,{quill:2}),off=sample(63,0,{quill:2,quillActive:0})
  assert.equal(on.field('quillIndex'),undefined)
  assert.equal(on.field('quillActive')?.value,1)
  for (const id of ['skill.1','skill.2','burst.1']) {
    near(on.hit(id).details.flat, on.panel.atk*talentParam('10000063','skill',3,on.build.talents.skill))
    near(off.hit(id).details.flat,0)
  }
  near(on.hit('normal.1').expected,off.hit('normal.1').expected)
  assert.ok(off.hit('normal.1').expected>sample(63,0,{quill:0}).hit('normal.1').expected)
  const diona=sample(39)
  assert.equal(diona.rows.filter(r=>r.id.startsWith('skill.1')).length,1)
  for(const id of ['sustain.pawTap','sustain.pawHold']) assert.ok(diona.support.some(r=>r.id===id))
})

test('胡桃两档爆发、烟绯重击及杀生樱各自按对应状态和解锁的倍率试算',()=>{
  const tao=sample(46),high=sample(46,0,{low:0})
  for(const row of ['burst.1','burst.1@2']) near(tao.hit(row).expected,high.hit(row).expected)
  assert.ok(tao.hit('burst.1@2').expected>tao.hit('burst.1').expected)
  const yanfei=sample(48,6,{seals:0})
  for(let n=0;n<=4;n++) near(yanfei.hit('normal.'+(n+4)).details.bonus-yanfei.hit('normal.4').details.bonus,n*.05)
  assert.ok(!sample(48,5).rows.some(r=>r.id==='normal.8'))
  const fox=sample(58,2,{sakura:1})
  assert.ok(!fox.rows.some(r=>r.id==='skill.1'))
  near(fox.hit('skill.4').details.bonus-fox.hit('skill.2').details.bonus,(200-90)*.0015)
  assert.equal(fox.support.find(r=>r.id==='utility.energy.sakura')?.value,8)
  assert.equal(sample(58).field('sakura'),undefined)
})

test('芙宁娜六命下坠期间只列共同强化，坠地冲击保留两种始基力的差异',()=>{
  const r=sample(89,6)
  function rows(id:string){ return r.rows.filter(x=>x.originalId===id) }
  assert.equal(rows('normal.7').length,2)
  for(const id of ['normal.8','normal.9']) {
    const variants=rows(id)
    assert.equal(variants.length,3)
    assert.ok(variants[2]!.expected>variants[1]!.expected)
  }
})
