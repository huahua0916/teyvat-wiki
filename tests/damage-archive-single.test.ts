import assert from 'node:assert/strict'
import { test } from 'node:test'
import { loadoutCharacters, loadoutProfile, newLoadout } from '../app/calculator/loadout.ts'
import { talentDefinitions, talentParam } from '../app/calculator/damage/basic.ts'
import { createScene } from '../app/calculator/damage/scene.ts'
import { evaluateForms } from '../app/calculator/damage/forms.ts'
import { rosterSession } from '../app/calculator/damage/single.js'
import { settle } from '../app/calculator/damage/settle.ts'
import { reactionView } from '../app/calculator/damage/reaction-view.ts'
import { ganyu } from '../app/calculator/damage/config/pilots/ganyu.ts'
import type { Scene } from '../app/calculator/damage/contract.ts'

function trial(key:string, constellation=0, overrides:Partial<Scene>={}) {
  const profile=loadoutProfile(key,'calculator')
  const a={...newLoadout(profile),constellation}
  return evaluateForms(profile,a,{...createScene({a}), ...overrides})
}

test('图鉴所有基础伤害项都能在技能栏找到对应的未舍入倍率和段数',()=>{
  let checked=0
  for(const {key,name} of loadoutCharacters){
    const { hits } = talentDefinitions(key)
    checked+=hits.length
    if(key==='10000037'){
      for(const h of hits) assert.ok(ganyu.hits.some(x=>x.group===h.group&&x.terms[0]?.param===h.terms[0]?.param),h.id)
      continue
    }
    const cases=[trial(key),trial(key,key==='10000062'?0:6,{
      partyElements:['水','火','雷'],teamEnabled:true,partyTraits:{witch:1,witchAlly:1},
      values:{'party.moon':2,'actor.ride':0,'actor.absorb':1,'actor.burstElement':1,'actor.skillElement':1},
    })]
    const session=rosterSession(cases[0]!.profile)
    const models=cases.flatMap(report=>session.options(report,report)
      .filter(option=>option.value!=='main')
      .flatMap(option=>session.reportHits(report,report,option.value))
      .filter(row=>!row.support&&!row.raw.split)
      .map(row=>({row,levels:report.build.talents})))
    for(const model of hits) {
      const matches=models.filter(({row})=>{
        const h=row.raw
        // 胡桃同一招式在两种生命档读取不同天赋参数。
        if(key==='10000046'&&h.id==='burst.1@2')return model.id==='burst.2'
        return (h.originalId??h.id)===model.id
      })
      assert.ok(matches.some(({row,levels})=>row.raw.count===1 &&
        row.raw.talentRepeat===model.talentRepeat &&
        (!model.talentRepeat||row.label.includes('× '+model.talentRepeat)) &&
        model.terms.every(({stat,param})=>row.raw.terms.some(term=>term.stat===stat&&
          term.ratio===talentParam(key,model.group,param!,levels[model.group])))),
      name+' '+model.id+' '+model.label)
    }
  }
  assert.equal(checked,1873)
})

test('箭雨与御咏鸣神刈山祭按独立总倍率结算，不把单次反应和附加值塞进总伤害',()=>{
  for(const [key,ids,aura] of [['10000021',[4],'hydro'],['10000065',[2,3],'pyro']] as const){
    const report=trial(key,0,{aura})
    const single=report.rows.find(h=>h.id==='burst.1')!
    assert.ok(single.details.reacted)
    for(const n of ids) {
      const total=report.rows.find(h=>h.id==='burst.'+n)!
      assert.ok(total.talentTotal)
      const ratio=talentParam(key,'burst',n,report.build.talents.burst)
      assert.equal(total.details.raw,report.panel[key==='10000021'?'atk':'hp']*ratio)
      assert.equal(total.details.reacted,0)
      assert.equal(reactionView(total).reactionTag,'')
      const rules={hits:[total],controls:[],notes:[]}
      const added=settle(report,rules,total,[{name:'单次附加',flat:999}])
      assert.equal(added.details.raw,total.details.raw)
    }
  }
})

test('那维莱特衡平推裁按一次蒸发计算，同目标水瀑和灵息之刺不重复蒸发',()=>{
  const dry=trial('10000087'), wet=trial('10000087',0,{aura:'pyro'})
  for(const id of ['normal.5','burst.1','burst.2','skill.2']) {
    const hit=wet.rows.find(h=>h.id===id)!
    assert.equal(hit.count,1)
    assert.equal(hit.talentRepeat,undefined)
    const reacts=id==='normal.5'||id==='burst.1'
    assert.equal(reactionView(hit).reactionTag,reacts?'蒸发':'')
    const base=dry.rows.find(h=>h.id===id)!
    assert.equal(hit.expected,base.expected*(reacts?hit.details.reaction!.factor:1))
  }
})
