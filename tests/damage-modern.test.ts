import assert from 'node:assert/strict'
import {test} from 'node:test'
import {loadoutProfile, newLoadout} from '../app/calculator/loadout.ts'
import {createScene} from '../app/calculator/damage/scene.ts'
import {evaluate} from '../app/calculator/damage/evaluate.ts'
import {replaceWeapon} from '../app/calculator/damage/trial.ts'
import {talentParam} from '../app/calculator/damage/basic.ts'
import {modern} from '../app/calculator/damage/config/characters/modern.ts'

function near(actual:number,expected:number) {
  assert.ok(Math.abs(actual-expected) < Math.max(1e-6,Math.abs(expected)*1e-8),actual+' vs '+expected)
}
function sample(id:number,values:Record<string,number>={},c=0,team=['冰','水','火'],aura='none') {
  const key = '10000'+id
  const profile = loadoutProfile(key,'calculator')
  const build = replaceWeapon(profile,newLoadout(profile),profile.weapons.find(w=>w.rarity===1)!.id)
  build.constellation = c
  build.talents = {normal:1,skill:1,burst:1}
  build.talentMode = 'effective'
  const scene = createScene({a:build,partyElements:team})
  scene.values = {'party.moon':2,...Object.fromEntries(Object.entries(values).map(([k,v])=>[k.includes('.')?k:'actor.'+k,v]))}
  scene.aura = aura
  const r = evaluate(profile,build,scene,{em:500})
  const has = (row:string) => r.rows.some(h=>h.id===row)
  function hit(row:string) {
    const h = r.rows.find(h=>h.id===row)
    assert.ok(h?.details,key+' missing '+row)
    return {...h,details:h.details}
  }
  return {...r,hit,has,detail:(row:string)=>hit(row).details}
}
const emBonus = (em:number) => 6*em/(2000+em)

test('all forty modern profiles resolve concrete rules, finite damage and visible hints',()=>{
  assert.equal(Object.keys(modern).length,40)
  for(const id of Object.keys(modern)) for(const constellation of [0,6]) {
    const r=sample(Number(id),{},constellation)
    assert.ok(r.rows.length && r.rows.every(h=>Number.isFinite(h.expected)&&h.expected>=0),id)
    assert.equal(new Set(r.rows.map(h=>h.id)).size,r.rows.length,id)
    assert.ok(r.controls.filter(f=>f.group==='actor'&&f.key.startsWith('actor.')).every(f=>f.hint),id)
  }
})

test('Natlan alternate attacks, single target limits and per-element projectiles',()=>{
  for(const turbo of [0,1]) {
    const r=sample(100,{turbo,replaceShield:1},6)
    near(r.detail(turbo?'skill.1':'skill.2').flat,.2*r.panel.def)
    near(r.detail('skill.shatter').raw,2*r.panel.def)
    assert.equal(r.has(turbo?'skill.2':'skill.1'),false)
  }
  const cannon=sample(101,{prey:2,hunt:2},6)
  assert.equal(cannon.hit('skill.1').kind,'skill')
  assert.equal(cannon.hit('skill.1').talentRepeat,2)
  assert.ok(!cannon.has('skill.follow'))
  near(cannon.detail('skill.bounce').raw,cannon.panel.atk*(7+6.4))
  assert.equal(sample(101,{prey:1},6).has('skill.bounce'),false)
  const shark=sample(102,{waves:3})
  near(shark.detail('burst.1').flat,.45*shark.panel.hp)
  assert.equal(shark.hit('skill.1').kind,'normal')
  assert.ok(shark.detail('skill.1').flat>sample(102,{waves:2}).detail('skill.1').flat)
  assert.equal(sample(103,{},0,['火']).hit('burst.5').count,1)
  assert.equal(sample(103,{},0,['火','水']).has('burst.5'),false)
  const volley=sample(104,{magazine:6},2,['水','水','水'])
  assert.deepEqual(volley.rows.filter(h=>h.id.startsWith('skill.shot')).map(h=>h.id),
    ['skill.shot2'])
  assert.deepEqual(volley.rows.filter(h=>h.id.startsWith('burst.shell')).map(h=>h.id),['burst.shell1'])
  assert.equal(volley.hit('skill.3').element,'anemo')
  assert.equal(volley.hit('burst.2').element,'anemo')
  const mixed=sample(104,{magazine:0},6,['冰','火','雷'])
  for(const [n,el] of [[0,'pyro'],[2,'electro'],[3,'cryo']] as const){
    const shot=mixed.hit('skill.shot'+(n+1)),shell=mixed.hit('burst.shell'+n)
    assert.equal(shot.element,el)
    assert.equal(shell.element,el)
    near(shot.terms[0]!.ratio,talentParam('10000104','skill',4,1))
    near(shell.terms[0]!.ratio,talentParam('10000104','burst',3,1))
    near(shot.details.cd,mixed.hit('skill.3').details.cd)
  }
  assert.equal(volley.hit('skill.c2').count,1)
  assert.equal(volley.hit('skill.c2').element,'hydro')
  assert.equal(volley.hit('skill.2').kind,'normal')
  assert.equal(sample(105,{soul:9}).has('skill.sense'),false)
  near(sample(105,{soul:10}).hit('skill.sense').terms[0]!.ratio,1.6)
})

test('Fighting Spirit, base attack and Nightsoul mode thresholds use the right stat and slot',()=>{
  const ring=sample(106,{armament:1},2)
  const bike=sample(106,{armament:2},2)
  near(bike.base.atk-sample(106,{armament:0},2).base.atk,200)
  near(bike.base.atk,ring.base.atk)
  near(ring.detail('burst.1').defDown,.2)
  near(bike.detail('burst.1').defDown,0)
  const less=sample(106,{spirit:100},2)
  for(const [row,p] of [['burst.1',3],['skill.4',4],['skill.10',5]] as const)
    near(bike.detail(row).flat-less.detail(row).flat,100*talentParam('10000106','burst',p,1)*bike.panel.atk)
  assert.equal(sample(107,{soul:49}).has('skill.5'),false)
  const white=sample(107,{soul:50})
  near(white.detail('skill.5').flat,.9*white.panel.em)
  near(white.detail('burst.1').flat,12*white.panel.em)
  const fan=sample(108,{shieldElement:1})
  assert.equal(fan.hit('skill.1').element,'anemo')
  assert.equal(fan.hit('skill.absorb').element,'pyro')
  near(fan.detail('skill.absorb').multiplier,.5)
  near(fan.detail('skill.1').flat,3.09*fan.panel.em)
  near(fan.detail('burst.1').flat,7.74*fan.panel.em)
})

test('independent Swirl crit, ATK conversion tiers and special plunge scaling',()=>{
  const dream=sample(109,{next:1,radiance:1},6,[],'pyro')
  const proc=dream.detail('skill.1').procs[0]!
  near(proc.cr,.3)
  near(proc.cd,1)
  near(dream.detail('skill.1').flat,10*dream.panel.em)
  assert.equal(dream.has('skill.c1'),false)
  near(dream.hit('skill.moon').terms[0]!.ratio,4)
  near(dream.detail('skill.dream').raw,10*dream.panel.em*(1+emBonus(dream.panel.em)+.018*dream.panel.em/100))
  const baseline=sample(110,{soul:0}).panel.atk
  for(const soul of [41,42])near(sample(110,{soul}).panel.atk-baseline,Math.min(330,baseline*(soul===41?.005*41:.27)))
  assert.equal(sample(111,{drive:1}).hit('burst.5').kind,'plunge')
  for(const c of [0,1]){
    const plunge=sample(111,{passion:0},c)
    near(plunge.detail('normal.8').flat,plunge.panel.atk*(c?1.8:.5))
  }
  near(sample(112,{},0,['水','冰']).detail('skill.2').shred,.15)
  near(sample(112,{},0,['水','冰','水']).detail('skill.2').shred,.55)
  assert.equal(sample(112,{parfait:7},6).hit('skill.special').count,1)
  const aid=sample(113,{rescue:80,sustain:1},6,[],'hydro')
  near(aid.detail('skill.1').reaction!.scaling,1+16*aid.panel.em/(2000+aid.panel.em)+.015*160)
  assert.equal(aid.hit('skill.extra').kind,'normal')
  assert.equal(sample(113,{sustain:0},6).has('skill.extra'),false)
  for(const c of [0,2]) {
    const slash=sample(114,{seven:0,cunning:100},c)
    near(slash.detail('burst.1').flat,(c?22:12)*talentParam('10000114','burst',3,1)*slash.panel.atk)
  }
  assert.equal(sample(114,{seven:1}).has('burst.1'),false)
  near(sample(114,{wither:0}).detail('skill.1').bonus,0)
  assert.equal(sample(115,{contact:0}).has('skill.1'),false)
  near(sample(115,{contact:1},6).detail('normal.1').raw,sample(115).detail('normal.1').raw)
})

test('Ineffa, Lauma and Flins use direct lunar damage without enemy defense or ordinary aura reactions',()=>{
  const robot=sample(116,{pulse:3},0,[],'hydro')
  const cloud=robot.hit('skill.cloud')
  const {atk,em}=robot.panel
  near(cloud.details.raw,.65*atk*3*(1+Math.min(.14,.00007*atk))*(1+emBonus(em)))
  assert.equal(cloud.count,1)
  near(cloud.details.defense,1)
  near(cloud.details.bonus,0)
  assert.equal(cloud.details.reaction,undefined)
  assert.equal(sample(116,{cloud:0},6).has('skill.current'),false)
  near(sample(116,{cloud:1},6).hit('skill.current').terms[0]!.ratio,1.35)
  const long=sample(119,{dew:3})
  const mastery=long.panel.em
  near(long.detail('skill.dew').raw,3*1.52*mastery*(1+Math.min(.14,.000175*mastery))*(1+emBonus(mastery))+2.2224*mastery)
  assert.ok(long.has('skill.2')&&!long.has('skill.1'))
  assert.equal(sample(119,{dew:0}).has('skill.dew'),false)
  assert.equal(sample(119,{forestActive:1},6).has('skill.forest'),true)
  assert.equal(sample(119,{forestActive:0},6).has('skill.forest'),false)
  for(const cloud of [0,1]) {
    const regular=sample(120,{cloud},6)
    assert.equal(regular.hit('burst.middle').count,1)
    assert.equal(regular.hit('burst.last').count,1)
    near(regular.detail('burst.last').multiplier,1.45)
    const special=sample(120,{cloud,flame:2},6)
    assert.ok(special.has('burst.symphony')&&!special.has('burst.1')&&!special.has('burst.last'))
    assert.equal(special.has('burst.thunder'),!!cloud)
  }
  assert.equal(sample(120,{cloud:1},6,[]).hit('burst.middle').count,1)
})

test('Aino, Nefer, Durin and Jahoda do not double count mutually exclusive effects',()=>{
  const aino=sample(121,{device:1},1)
  near(aino.panel.em-sample(121,{device:0},1).panel.em,80)
  near(aino.detail('burst.1').flat,.5*aino.panel.em)
  near(aino.detail('skill.1').flat,0)
  for(const dance of [0,1,3])assert.equal(sample(122,{dance},6).has('skill.shadow1'),false)
  const shade=sample(122,{dance:2},6)
  assert.ok(!shade.has('skill.7')&&shade.has('skill.real2')&&shade.has('skill.finish'))
  assert.equal(shade.rows.filter(h=>h.id.startsWith('skill.shadow')).length,3)
  for(const aspect of [0,1,2]) {
    const dragon=sample(123,{aspect},6)
    const black=aspect===2
    assert.equal(dragon.has('burst.7'),!black)
    assert.equal(dragon.has('burst.8'),black)
    near(dragon.detail(black?'burst.8':'burst.7').ignore,black?.7:.3)
    near(dragon.detail(black?'burst.8':'burst.7').defDown,black?0:.3)
  }
  const bottle=sample(124,{bottle:2,ball:1},0,['水','火'])
  near(bottle.detail('burst.2').multiplier,1.3)
  assert.ok(bottle.has('skill.ball')&&!bottle.has('skill.3'))
})

test('Columbina, Zibai, Illuga and Linnea obey lunar branch and hit limits',()=>{
  for(const gravity of [1,2,3]) {
    const r=sample(125,{gravity,lure:4})
    const rows=r.rows.filter(h=>h.group==='skill'&&h.lunar)
    assert.equal(rows.length,1)
    assert.equal(rows[0]!.lunar,['lunarCharged','lunarBloom','lunarCrystallize'][gravity-1])
    assert.equal(rows[0]!.count,1)
    assert.equal(rows[0]!.talentRepeat,gravity===2?5:undefined)
    near(r.panel.cr-sample(125,{gravity,lure:0}).panel.cr,.15)
  }
  const horse=sample(126,{moonfall:1})
  const def=horse.panel.def
  near(horse.detail('skill.stride').raw,1.40968*def*1.6*(1+Math.min(.14,.00007*def))*(1+emBonus(horse.panel.em))+.6*def)
  near(horse.detail('skill.1').flat,0)
  assert.ok(horse.has('skill.fourth'))
  assert.equal(sample(126,{radiance:69}).has('skill.stride'),false)
  const first=sample(126,{first:1},1), next=sample(126,{first:0},1)
  near(first.detail('skill.stride').lunar!.scaling-next.detail('skill.stride').lunar!.scaling,2.2)
  const song=sample(127,{song:1},6)
  near(song.detail('skill.1').flat,(.336+.14)*song.panel.em)
  assert.equal(sample(127,{aim:1}).has('skill.1'),false)
  const strong=sample(130,{lumi:2})
  assert.equal(strong.hit('skill.megaton').count,1)
  assert.ok(!strong.has('skill.1')&&!strong.has('skill.hammer'))
  near(strong.detail('skill.megaton').shred,.3)
  near(sample(130,{lumi:1},0,[]).detail('skill.1').shred,.15)
  near(sample(130,{lumi:0}).detail('normal.5').shred,0)
})

test('Varka, Lohen, Nicole and Brünni separate hit ownership, elemental conversion and multipliers',()=>{
  for(const wine of [1,2]) {
    const wind=sample(128,{wine},1,['火','水'])
    assert.equal(wind.hit('skill.blade14').element,'pyro')
    assert.equal(wind.hit('skill.blade15').element,'anemo')
    assert.equal(wind.hit('skill.blade16').talentRepeat,2)
    assert.equal(wind.hit('burst.1').element,'pyro')
    near(wind.detail('skill.blade14').multiplier,wine===1?2:1)
    near(wind.detail('skill.blade16').multiplier,wine===2?2:1)
  }
  const blade=sample(129,{willC1:400,ride:1},1)
  near(blade.detail('skill.17').multiplier,1+300*talentParam('10000129','skill',18,2))
  near(blade.detail('burst.1').multiplier,1+300*talentParam('10000129','burst',2,1))
  assert.equal(sample(131,{shadow:0,unity:0},1).has('burst.shadow'),true)
  const shadow=sample(131,{shadow:5,unity:1},1)
  assert.equal(shadow.hit('burst.shadow').count,1)
  near(shadow.detail('burst.unity').raw,6*shadow.panel.atk)
  const hammer=sample(132,{hunter:2,bell:1})
  assert.equal(hammer.has('skill.1'),false)
  assert.equal(hammer.hit('skill.hammer').element,'hydro')
  assert.equal(hammer.hit('burst.hammer').element,'pyro')
  assert.equal(hammer.hit('burst.hammer').kind,'burst')
})

test('Sandrone and Mitya apply Stellar-Conduct before flat damage, preserve the power threshold and beacon caps',()=>{
  const threshold=sample(133,{power:50,radiance:1,polestar:4})
  const active=sample(133,{power:51,radiance:1,polestar:4})
  const {atk,em}=threshold.panel
  near(threshold.detail('skill.prism').raw,.216*atk*1.6*(1+Math.min(.14,.00007*atk))*(1+emBonus(em)))
  near(active.detail('skill.prism').raw,4*threshold.detail('skill.prism').raw)
  assert.equal(active.hit('skill.1').count,1)
  assert.equal(sample(133,{radiance:0}).hit('skill.1').count,1)
  const rays=sample(133,{beam:9,radiance:2},6)
  assert.equal(rays.hit('normal.beam').count,1)
  assert.equal(rays.hit('normal.beam').stellar,'starSwirl')
  assert.equal(rays.has('normal.5'),false)
  assert.equal(sample(133,{power:100,beam:4},6).has('normal.beam'),false)
  const steady=sample(136,{beacons:9})
  near(steady.panel.em-sample(136,{beacons:0}).panel.em,120)
  assert.equal(steady.hit('skill.overflow').stellar,'starSuperconduct')
  near(steady.hit('skill.detonate').terms[0]!.ratio,4*.92)
  const overload=sample(136,{core:2,beaconsC1:6},6)
  assert.equal(overload.hit('normal.detonate').count,1)
  assert.ok(!overload.has('normal.4')&&!overload.has('skill.detonate'))
  near(sample(136,{core:1},6).detail('skill.3').multiplier,1.15)
})

test('Valeriy, Voyanisa, Vesna and Danika switch stances without stale additive bonuses',()=>{
  const low=sample(137,{impact:39})
  const high=sample(137,{impact:40})
  assert.ok(low.has('normal.4')&&!low.has('normal.mortar'))
  assert.ok(high.has('normal.mortar')&&!high.has('normal.4'))
  assert.equal(high.hit('normal.mortar').element,'electro')
  near(high.detail('burst.2').flat,high.panel.atk*(.2432+40*.003))
  const horn=sample(140,{healed:1},1)
  near(horn.panel.atk-sample(140,{healed:0},1).panel.atk,.008*horn.panel.hp)
  near(horn.detail('skill.4').shred,.165)
  const spirit=sample(143,{tier:2,radiance:1,maxGaleC1:9},1)
  assert.equal(spirit.hit('normal.1').element,'anemo')
  assert.ok(!spirit.has('skill.6')&&spirit.has('skill.10'))
  assert.equal(spirit.hit('skill.third').count,1)
  assert.equal(spirit.hit('skill.third').talentRepeat,4)
  assert.equal(spirit.hit('skill.last').count,1)
  assert.equal(spirit.hit('skill.last').stellar,'starSwirl')
  const anchor=sample(147,{anchor:1,near:1,radiance:1,attendant:2})
  assert.ok(!anchor.rows.some(h=>h.kind==='charged'||h.kind==='plunge'))
  assert.ok(anchor.has('skill.sweep')&&!anchor.has('skill.guard'))
  near(anchor.detail('skill.7').shred,.3)
  assert.equal(anchor.hit('burst.first').stellar,'starSuperconduct')
  assert.equal(sample(147,{anchor:2,allyHit:0}).has('skill.4'),false)
  assert.equal(sample(147,{anchor:2,allyHit:1}).has('skill.4'),true)
})

test('瓦列里与阿罗夏可单独开启辉域，攻斥指令不会叠加两种模式',()=>{
  for (const id of [137,148]) {
    const ordinary=sample(id)
    const field=sample(id,{polarField:1,polestar:12})
    assert.ok(!ordinary.controls.some(c=>c.key==='actor.polestar'))
    near(field.panel.electro-ordinary.panel.electro,.4)
    assert.ok(!field.rows.some(row=>row.stellar))
  }
  assert.ok(sample(137,{impact:40}).detail('burst.2').flat>0)
  for (const impact of [39,40,100]) {
    const field=sample(137,{impact,polarField:1,directive:1})
    assert.ok(field.controls.some(c=>c.key==='actor.polestar'))
    assert.ok(!field.controls.some(c=>c.key==='actor.directive'))
    near(field.detail('burst.2').flat,0)
  }
})

test('Arosha, Anastasia and Odetta enforce stack limits, mutually exclusive seals and stellar finisher coefficients',()=>{
  near(sample(148,{preyC6:3},6).panel.em-sample(148,{preyC6:1},6).panel.em,100)
  const mercy=sample(149,{grace:0,radiance:1,release:1})
  assert.ok(mercy.has('burst.triumph')&&!mercy.has('burst.night'))
  assert.equal(mercy.hit('skill.3').count,1)
  assert.ok(!sample(149,{grace:0,release:0}).has('burst.triumph'))
  const glory=sample(149,{grace:1,radiance:2,release:1,sealed:3},1)
  assert.ok(glory.has('burst.sentence1')&&!glory.has('burst.1')&&!glory.has('burst.triumph'))
  assert.ok(!glory.has('skill.6')&&glory.has('skill.spear1'))
  assert.equal(glory.hit('skill.9').count,1)
  near(glory.panel.cd-sample(149,{grace:1,medal:0},1).panel.cd,.48)
  assert.ok(!sample(149,{grace:1,release:0}).has('burst.9'))
  const solo=sample(150,{duet:0},1)
  assert.ok(!solo.has('skill.c1')&&solo.has('skill.5')&&solo.has('skill.8'))
  const step=sample(150,{duet:1,radiance:0},1)
  near(step.hit('skill.c1').terms[0]!.ratio,3)
  assert.equal(step.hit('skill.c1').stellar,'starSuperconduct')
  const dance=sample(150,{duet:1,radiance:2,dream:0,shineC1:0},1)
  assert.equal(dance.hit('skill.c1').stellar,'starSwirl')
  const {atk,em}=dance.panel
  near(dance.detail('skill.c1').raw,4.5*atk*(1+Math.min(.14,.00007*atk))*(1+emBonus(em))*
    (1+Math.min(.3,Math.max(0,atk-1000)*.00015)))
})

test('party-gated conversions, consumption and talents ignore stale controls after switching modes',()=>{
  const clean=sample(114,{},0,['水','冰'])
  near(clean.hit('skill.1').terms[0]!.ratio,talentParam('10000114','skill',1,2))
  near(sample(114,{},0,['水','雷']).hit('skill.1').terms[0]!.ratio,talentParam('10000114','skill',1,1))
  assert.equal(sample(124,{coordinator:1},0,[]).has('burst.2'),false)
  assert.equal(sample(124,{coordinator:4}).hit('burst.2').element,'cryo')
  assert.equal(sample(127,{song:0},2).has('burst.adon'),false)
  assert.equal(sample(127,{song:1},2).hit('burst.adon').count,1)
  near(sample(131,{blessing:1},6).detail('burst.shadow').ignore,.4)
  near(sample(131,{gift:0,blessing:1},6).detail('burst.shadow').ignore,0)
  assert.equal(sample(149,{radiance:1,polestar:0}).detail('skill.crown').stellar!.applications,1)
  assert.equal(sample(149,{grace:1}).hit('burst.9').kind,'skill')
})
