import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadoutCharacters, loadoutProfile, newLoadout } from '../app/calculator/loadout.ts'
import { evaluate, effectiveBuild } from '../app/calculator/damage/evaluate.ts'
import { talentParam } from '../app/calculator/damage/basic.ts'
import { createScene } from '../app/calculator/damage/scene.ts'
import { compareRows, replaceWeapon, trialScene, unionRows } from '../app/calculator/damage/trial.ts'
import { artifactConfigs, damageConfigs } from '../app/calculator/damage/config/index.ts'
import { conditionImage } from '../app/calculator/damage/config/condition-images.ts'
import type { Panel } from '../app/calculator/damage/contract.ts'

const near = (a:number,b:number)=>assert.ok(Math.abs(a-b)<Math.max(1e-7,Math.abs(b)*1e-9),a+' vs '+b)
function sample(id:number,c=0,opts:Record<string,number>={},extra:Partial<Panel>={},team:string[]=[],aura='none') {
  const profile=loadoutProfile(String(10000000+id),'calculator')
  const build=replaceWeapon(profile,newLoadout(profile),profile.weapons.find(w=>w.rarity===1)!.id)
  build.constellation=c
  build.artifacts.forEach((a,i)=>a.set=Object.keys(artifactConfigs)[i]!)
  const scene=createScene({a:build,partyElements:team})
  for(const [k,v] of Object.entries(opts)) scene.values[k.includes('.')?k:'actor.'+k]=v
  scene.aura=aura
  const r=evaluate(profile,build,scene,extra)
  function hit(key:string){
    const row=r.rows.find(row=>row.id===key)
    assert.ok(row?.details,r.profile.character.name+' '+key)
    return {...row,details:row.details}
  }
  return {...r,hit,has:(key:string)=>r.rows.some(h=>h.id===key)}
}

test('every configured character uses real equipment at all seven ranks without mutating the trial',()=>{
  assert.equal(Object.keys(damageConfigs).length,138)
  for(const {key} of loadoutCharacters){
    const entry=damageConfigs[key]!
    if(entry.engine==='ganyu')continue
    const profile=loadoutProfile(key,'calculator')
    const b=newLoadout(profile)
    const scene=createScene({a:b,partyElements:['水','雷','冰']})
    assert.equal(scene.fullBuffs,true,key)
    const snapshot=structuredClone(scene)
    for(let c=0;c<=6;c++){
      const build={...b,constellation:c}
      const before=structuredClone(build)
      const r=evaluate(profile,build,scene)
      assert.deepEqual(scene,snapshot)
      assert.deepEqual(build,before)
      assert.ok(r.rows.length>0,key)
      assert.equal(new Set(r.rows.map(h=>h.id)).size,r.rows.length,key)
      assert.equal(new Set(r.controls.map(h=>h.key)).size,r.controls.length,key)
      assert.equal(r.notes.some(n=>n.includes('暂未计算')),false,key)
      for(const h of r.rows) assert.ok([h.nonCrit,h.crit,h.expected].every(n=>Number.isFinite(n)&&n>=0),key+' '+h.id)
      if(entry.engine==='configured'){
        for(const control of r.controls.filter(item=>item.key.startsWith('actor.'))){
          assert.ok(control.hint,key+' '+control.key)
          assert.match(conditionImage(key,control.key),/^\/images\//,key)
        }
      }
      assert.equal(effectiveBuild(profile,build),build)
      const legacy=effectiveBuild(profile,{...build,talentMode:undefined})
      for(const t of ['normal','skill','burst'] as const){
        const delta=entry.spec.boosts.filter(q=>q.talent===t&&c>=q.constellation).reduce((a,q)=>a+q.levels,0)
        assert.equal(legacy.talents[t],b.talents[t]+delta,key)
      }
    }
  }
})

test('ranks, cooldown gates and old values cannot leak into the selected stance',()=>{
  const unowned=sample(25,3,{raincutter:1})
  assert.ok(!unowned.controls.some(c=>c.key==='actor.raincutter'))
  const active=sample(25,4), idle=sample(25,4,{raincutter:0})
  for(const id of ['skill.1','skill.2'])near(active.hit(id).expected,idle.hit(id).expected*1.5)
  near(active.hit('normal.1').expected,idle.hit('normal.1').expected)
  near(sample(27,0,{jades:0}).hit('normal.3').expected,sample(27,0,{jades:7}).hit('normal.3').expected)
  assert.equal(sample(27,0,{jades:7}).hit('normal.3').count,1)
  assert.equal(sample(27,6).hit('normal.3').count,1)
  const melee=sample(33,4),ranged=sample(33,4,{stance:0})
  assert.ok(!melee.has('normal.1')&&!melee.has('burst.3')&&!melee.rows.some(h=>h.kind==='plunge'))
  assert.ok(melee.has('skill.slash')&&melee.has('burst.2')&&!ranged.has('skill.slash'))
  assert.equal(ranged.hit('normal.flash').count,1)
  assert.ok(!sample(33,4,{riptide:0,autoMark:1}).has('skill.slash'))
})

test('talent scaling, resistance and added hits stay inside their intended damage types',()=>{
  const ayaka=sample(2,2)
  assert.equal(ayaka.hit('burst.1').count,1)
  near(ayaka.hit('burst.stormCut').expected,ayaka.hit('burst.1').expected*.2)
  const a=sample(51,0,{grimheart:1,lightfall:0})
  const b=sample(51,0,{grimheart:2,lightfall:30})
  assert.ok(!a.has('burst.partial'))
  assert.equal(b.hit('skill.3').count,1)
  near(a.hit('burst.1').details.raw,b.hit('burst.1').details.raw)
  near(b.hit('burst.2').details.flat,b.panel.atk*1.4824*30)
  const skill=sample(61,4),hp=sample(61,4,{}, {hp:1000})
  near(hp.hit('skill.9').details.bonus-skill.hit('skill.9').details.bonus,.004)
  near(hp.hit('burst.1').details.bonus-skill.hit('burst.1').details.bonus,.003)
  near(hp.hit('burst.nutmeg').details.raw,hp.panel.atk*2)
  const kusa=sample(65,0),high=sample(65,0,{lowCast:0},{em:100})
  near(high.hit('skill.4').details.raw-kusa.hit('skill.4').details.raw,25)
  near(kusa.hit('burst.1').expected,high.hit('burst.1').expected)
  for (const n of [1,2,3]) {
    const rate=talentParam('10000065','burst',n,kusa.build.talents.burst)
    near(kusa.hit('burst.'+n).details.raw,rate*kusa.panel.hp)
  }
})

test('凯亚一命跟随每击冰附着，二命、六命与旧命中设置均不重复计算单次冰棱',()=>{
  const base = sample(15,1)
  const hit = (aura:string) => sample(15,1,{}, {},[],aura).hit
  for (const aura of ['cryo','frozen','frozen_cryo','frozen_hydro']) {
    const ice = hit(aura)
    for(const row of base.rows.filter(r=>!!r.details)) {
      const bonus = row.kind==='normal'||row.kind==='charged'?.15:0
      near(ice(row.id).details.cr-base.hit(row.id).details.cr,bonus)
    }
  }
  assert.equal(base.hit('burst.1').count,1)
  near(sample(15,2,{defeats:2}).hit('burst.1').expected,base.hit('burst.1').expected)
  const full = sample(15,6)
  assert.equal(full.hit('burst.1').count,1)
  near(sample(15,6,{defeats:3}).hit('burst.1').expected,full.hit('burst.1').expected)
  const manual = evaluate(full.profile,full.build,{...full.scene,counts:{'burst.1':5}})
  near(manual.rows.find(r=>r.id==='burst.1')!.expected,full.hit('burst.1').expected)
})

test('柯莱二命保证新叶，延长时间不改变单次伤害，六命飞叶轮命中时才触发额外草伤',()=>{
  assert.ok(!sample(67,1,{sprout:0}).has('skill.sprout'))
  assert.equal(sample(67,1,{sprout:1}).hit('skill.sprout').count,1)
  assert.equal(sample(67,2,{sprout:0,extendedSprout:0}).hit('skill.sprout').count,1)
  assert.equal(sample(67,2,{extendedSprout:1}).hit('skill.sprout').count,1)
  for(const extensions of [0,1,2,3]) assert.equal(sample(67,0,{extensions}).hit('burst.2').count,1)
  assert.ok(!sample(67,5).has('skill.mini'))
  const full = sample(67,6)
  assert.equal(full.hit('skill.mini').count,1)
  assert.equal(full.hit('skill.mini').kind,'extra')
  const missed = evaluate(full.profile,full.build,{...full.scene,counts:{'skill.1':0}})
  assert.ok(!missed.rows.some(r=>r.id==='skill.mini'))
})

test('Collei, Dori, Layla, Alhaitham and Dehya use individual hit counts and mixed scaling',()=>{
  const leaf=sample(67,6)
  assert.equal(leaf.hit('skill.1').count,1)
  near(leaf.hit('skill.mini').details.raw,leaf.panel.atk*2)
  assert.equal(sample(68).hit('skill.2').count,1)
  const dori=sample(68,2)
  assert.equal(dori.hit('skill.2').count,1)
  near(dori.hit('burst.shot').details.raw,dori.panel.atk*.5)
  assert.ok(!sample(74,0,{stars:3}).has('skill.2'))
  near(sample(74,0,{}, {hp:1000}).hit('skill.2').details.raw-sample(74).hit('skill.2').details.raw,15)
  for(const mirrors of [0,1,2,3]){
    const r=sample(78,0,{mirrors,consumed:mirrors})
    assert.equal(r.hit('burst.1').count,1)
    const light=r.rows.filter(h=>h.label.includes('光幕'))
    assert.equal(light.length,Number(!!mirrors))
    if(mirrors){
      assert.equal(light[0]!.count,1)
      assert.equal(light[0]!.talentRepeat,mirrors>1?mirrors:undefined)
    }
  }
  const dehya=sample(79,1)
  near(dehya.hit('skill.1').details.flat,dehya.panel.hp*.036)
  near(dehya.hit('burst.1').details.flat,dehya.panel.hp*.06)
  near(sample(79).hit('skill.1').details.flat,0)
})

test('element selection and team-only bonuses cannot bleed into other builds',()=>{
  const valid=sample(70,0,{dance:1,chalice:1},{hp:30000},['草'],'dendro')
  const invalid=sample(70,0,{dance:0,chalice:1},{hp:30000},['草','火'],'dendro')
  assert.ok(valid.has('skill.5')&&!valid.has('skill.4'))
  assert.ok(invalid.has('skill.4')&&!invalid.has('skill.5'))
  assert.ok(!invalid.controls.some(c=>c.key==='actor.chalice'))
  assert.ok(valid.hit('skill.1').details.reaction!.scaling>invalid.hit('skill.1').details.reaction!.scaling)
  const extra=sample(83,2,{absorb:1})
  assert.equal(extra.hit('burst.ribbon').count,1)
  assert.equal(extra.hit('burst.ribbon').element,'pyro')
  assert.equal(extra.hit('burst.2').element,'anemo')
  const fury=sample(89,2,{fanfare:400}),boost=sample(89,2,{fanfare:500})
  near(boost.panel.hp-fury.panel.hp,fury.base.hp*.35)
  near(boost.hit('burst.1').details.bonus,fury.hit('burst.1').details.bonus)
  assert.ok(!sample(89,2,{arkhe:1}).rows.some(h=>h.group==='skill'))
  const singer=sample(89,6,{arkhe:1})
  near(singer.hit('normal.10').details.flat,0)
  near(singer.hit('normal.1').details.flat,singer.panel.hp*.43)
  near(singer.hit('normal.7').details.flat,singer.panel.hp*.18)
})

test('thresholds use the inclusive endpoints and the correct skill category',()=>{
  const trial=sample(87,0,{dragons:0}),max=sample(87)
  near(max.hit('normal.5').expected,trial.hit('normal.5').expected*1.6)
  near(max.hit('normal.4').expected,trial.hit('normal.4').expected)
  const shot=sample(90,2,{shot:2})
  assert.ok(!shot.has('skill.1')&&!shot.has('skill.2'))
  assert.equal(shot.hit('skill.explosion').count,1)
  const xianyun=sample(93,2,{}, {atk:9000})
  near(xianyun.hit('normal.7').details.flat,0)
  near(xianyun.hit('skill.4').details.flat,18000)
  const bubble=sample(95)
  near(bubble.hit('skill.big').details.bonus-bubble.hit('skill.1').details.bonus,.1)
  const medium=sample(95,0,{charge:1})
  near(medium.hit('skill.medium').details.bonus-medium.hit('skill.1').details.bonus,.05)
  assert.ok(!bubble.has('skill.medium')&&!medium.has('skill.big'))
  const low=sample(96,0,{bond:29}),high=sample(96,0,{bond:30})
  assert.equal(low.hit('normal.1').element,'physical')
  assert.equal(high.hit('normal.1').element,'pyro')
  near(high.hit('normal.1').details.flat,high.panel.atk*2.38*.30)
  near(high.hit('normal.7').details.flat,0)
  assert.equal(sample(97).hit('normal.1').kind,'charged')
  assert.equal(sample(98,0,{bond:99}).hit('skill.5').count,1)
  assert.equal(sample(98,0,{bond:100}).hit('skill.7').count,1)
  for(const c of [0,2])near(sample(98,c,{}, {atk:5000}).hit('skill.7').details.flat,c===2?2700:1800)
  assert.equal(sample(99).hit('skill.fragrance').kind,'extra')
})

test('direct star hits replace or supplement only the specific source row',()=>{
  const qiqi=sample(35,2,{radiance:1})
  assert.ok(qiqi.has('burst.3')&&qiqi.has('burst.star'))
  assert.equal(qiqi.hit('burst.star').details.defense,1)
  near(qiqi.hit('burst.star').details.stellar!.scaling,1.5+6*qiqi.panel.em/(2000+qiqi.panel.em))
  const miko=sample(58,0,{radiance:1,rite:1})
  near(miko.hit('skill.3').details.flat,miko.panel.atk*.8)
  near(miko.hit('skill.rite').terms[0]!.ratio,2)
  const cyno=sample(71,0,{radiance:1})
  assert.ok(!cyno.has('skill.dust'))
  assert.equal(cyno.hit('skill.stars').count,1)
  near(cyno.hit('skill.stars').details.flat,cyno.panel.em*6)
  assert.ok(!sample(71,0,{pact:0,judgment:1,radiance:1}).has('skill.stars'))
  const normal=sample(86,6),star=sample(86,6,{radiance:1})
  assert.ok(normal.has('normal.icicle')&&!star.has('normal.icicle'))
  assert.ok(star.has('normal.fifthIce')&&star.has('normal.skyIce'))
  assert.equal(star.hit('normal.third').stellar,'starSuperconduct')
  assert.ok(!star.has('normal.3'))
  assert.equal(unionRows([normal,star]).filter(row=>row.id==='normal.fifthIce').length,1)
  assert.equal(compareRows([normal,star],'normal.skyIce','expected')[1]!.value,undefined)
  const restored=trialScene(star.scene,normal.scene,['actor'])
  near(evaluate(star.profile,star.build,restored).rows.find(r=>r.id==='normal.icicle')!.expected,normal.hit('normal.icicle').expected)
})
test('follow-up hits inherit the intended source term and never multiply the source count twice',()=>{
  const lyney=sample(84,6)
  assert.equal(lyney.hit('normal.15').count,1)
  assert.equal(lyney.hit('normal.reprise').count,1)
  near(lyney.hit('normal.reprise').details.multiplier,.8)
  const chiori=sample(94,2,{tailor:2})
  assert.deepEqual(chiori.hit('skill.tapestry').terms,chiori.hit('skill.5').terms)
  assert.deepEqual(chiori.hit('skill.silk').terms,chiori.hit('skill.1').terms)
  assert.equal(chiori.hit('skill.tapestry').count,1)
  assert.equal(chiori.hit('skill.silk').count,1)
  const skirk=sample(114,6,{seven:1,bladeTrigger:1})
  assert.equal(skirk.hit('skill.counter').kind,'charged')
  assert.equal(skirk.hit('skill.counter').count,1)
  near(skirk.hit('skill.counter').details.raw,skirk.panel.atk*1.8)
  assert.ok(!skirk.has('skill.coop')&&!skirk.has('burst.coop'))
  near(sample(114,6,{seven:1,bladeTrigger:1,slash:0}).hit('skill.counter').expected,skirk.hit('skill.counter').expected)
  const before=sample(109,0,{dream:0},{em:1000})
  const after=sample(109,0,{dream:1},{em:1000})
  near(after.panel.em,before.panel.em*1.1)
})
test('Sumeru thresholds, EM caps, infusions and altered hit categories stay local to the matching talent',()=>{
  const t=sample(69,6,{}, {em:1200})
  near(t.hit('normal.7').details.bonus-t.panel.dendro,.6)
  near(t.hit('burst.1').details.bonus-t.panel.dendro,.6)
  near(t.hit('skill.1').details.bonus,t.panel.dendro)
  near(t.hit('normal.cluster').details.raw,t.panel.atk*1.5)
  near(t.hit('normal.cluster').details.bonus,t.hit('normal.8').details.bonus)
  near(t.hit('normal.cluster').details.cr,t.hit('normal.8').details.cr)
  const candace=sample(72,6)
  assert.equal(candace.hit('normal.1').element,'hydro')
  assert.ok(!candace.has('skill.3')&&candace.has('skill.4'))
  assert.ok(!candace.rows.some(r=>r.label.includes('衍潮冲击')))
  const wander=sample(75,2,{spent:60})
  near(wander.hit('normal.1').details.multiplier,1.5372)
  near(wander.hit('normal.5').details.multiplier,1.42976)
  near(wander.hit('burst.1').details.bonus-wander.panel.anemo,2)
  const faruzan=sample(76)
  near(faruzan.hit('normal.6').details.flat,faruzan.base.atk*.32)
  near(sample(76,0,{wisdom:0}).hit('normal.6').details.flat,0)
  const yao=sample(77,6,{adept:0})
  assert.ok(!yao.has('burst.1'))
  near(yao.hit('skill.radish').details.raw,.75*yao.panel.atk)
  assert.ok(!sample(77,6,{adept:1}).has('skill.1'))
  const mika=sample(80,6,{aim:1})
  assert.ok(mika.has('skill.2')&&!mika.has('skill.3'))
  near(mika.hit('normal.1').details.cd-mika.hit('skill.2').details.cd,.6)
  const kaveh=sample(81,6)
  assert.equal(kaveh.hit('normal.1').element,'dendro')
  near(kaveh.hit('burst.garden').details.raw,kaveh.panel.atk*.618)
  assert.ok(!sample(81,6,{dome:0}).has('burst.garden'))
  const baizhu=sample(82,2)
  near(baizhu.panel.dendro-sample(82,2,{balance:0}).panel.dendro,.25)
  near(baizhu.hit('skill.cut').details.raw,2.5*baizhu.panel.atk)
})

test('Fontaine alternatives, critical caps and plunge classifications use authored rules',()=>{
  for(let n=0;n<=4;n++){
    const r=sample(85,0,{pressure:n})
    const el=r.rows.filter(h=>h.details&&h.label.includes('高压粉碎')).map(h=>h.element)
    assert.deepEqual(el,n===0?['cryo']:n===4?['physical']:['cryo','physical'])
  }
  const focused=sample(88,6),short=sample(88,6,{frame:0})
  assert.ok(focused.has('skill.6')&&!focused.has('skill.3')&&!short.has('skill.6'))
  near(focused.hit('burst.follow').details.raw,1.8*focused.panel.atk)
  assert.ok(!short.has('burst.follow'))
  const navia=sample(91,2)
  near(navia.hit('skill.1').details.multiplier,2)
  near(navia.hit('skill.1').details.cr,sample(91,2,{shrapnel:3}).hit('skill.1').details.cr)
  assert.equal(navia.hit('burst.support').kind,'burst')
  const land=sample(92)
  assert.equal(land.hit('skill.1').kind,'plunge')
  near(land.hit('skill.1').details.bonus-sample(92,0,{healthy:0}).hit('skill.1').details.bonus,.2)
  const sig=sample(95,6,{heal:1},{hp:60000})
  near(sig.hit('burst.1').details.cd-sig.hit('skill.1').details.cd,1.1)
  near(sig.hit('burst.1').details.cr-sig.hit('skill.1').details.cr,.2)
})
