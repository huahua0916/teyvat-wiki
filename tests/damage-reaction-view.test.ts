import assert from 'node:assert/strict'
import { test } from 'node:test'
import { loadoutCharacters, loadoutProfile, newLoadout } from '../app/calculator/loadout.ts'
import { auraNames, createScene } from '../app/calculator/damage/scene.ts'
import { evaluate, type Report } from '../app/calculator/damage/evaluate.ts'
import { aggregate } from '../app/calculator/damage/settle.ts'
import { damageTone, reactionView } from '../app/calculator/damage/reaction-view.ts'
import { breakdownTrace } from '../app/calculator/damage/breakdown.ts'
import { rosterSession } from '../app/calculator/damage/single.js'
import { defaultBuild, defaultEnemy } from '../app/calculator/engine.ts'
import { damageGroups, damageSetup } from '../app/calculator/ganyu/damage-report.ts'
import { fullBuffDamage, restoreEnemy } from '../app/calculator/ganyu/combat.js'
import * as ganyu from '../app/calculator/ganyu/single-report.js'
import { traceAura } from '../app/calculator/ganyu/damage-details.js'
import type { Scene } from '../app/calculator/damage/contract.ts'

function scenario(key: string, override: Partial<Scene> = {}) {
  const profile = loadoutProfile(key, 'calculator')
  const build = { ...newLoadout(profile), constellation:6 }
  return evaluate(profile, build, { ...createScene({ a:build }), ...override })
}
function hit(report: Report, id: string) {
  const row = report.rows.find(r => r.id === id)
  assert.ok(row, id)
  return row
}

test('全角色逐项切换附着，剧变伤害只进入独立反应行，各段独立计算直伤',()=>{
  const seen = new Set<string>()
  for (const {key} of loadoutCharacters) {
    if (key==='10000037') continue // 霜华矢用专用报表，下方单独验证
    const profile = loadoutProfile(key,'calculator')
    const a = {...newLoadout(profile),constellation:key==='10000062'?0:6}
    const scene = createScene({a})
    for (const aura of Object.keys(auraNames)) {
      const report = evaluate(profile,a,{...scene,aura,values:{doubleSwirl:1}})
      const byId = new Map(report.rows.map(r=>[r.id,r]))
      for (const row of report.rows) {
        if (row.split) continue
        const why = [key,aura,row.id].join(' · ')
        assert.ok(!('members' in row),why)
        assert.ok(row.count <= 1,why)
        const d = row.details
        if (!d.procs.length) continue
        assert.equal(row.nonCrit,d.direct,why)
        assert.equal(row.crit,d.direct*(1+d.cd),why)
        assert.equal(row.expected,d.direct*(1+d.cr*d.cd),why)
        for (const proc of d.procs) {
          const separate = byId.get(row.id+'.reaction.'+proc.id+'.'+proc.element)
          if (!d.reacted) { assert.ok(!separate,why); continue }
          seen.add(proc.id)
          assert.equal(separate?.sourceId,row.id,why)
          assert.equal(separate?.count,d.reacted,why)
          assert.ok(!reactionView(row).reactionTag.includes(proc.name),why)
          assert.ok(reactionView(separate!).reactionTag.includes(proc.name),why)
          for(const k of ['nonCrit','crit','expected'] as const) assert.equal(separate?.[k],proc[k],why)
        }
      }
    }
  }
  assert.deepEqual(seen,new Set(['overload','electroCharged','superconduct','swirl','shatter','burning','bloom','hyperbloom','burgeon']))
})

test('杜林切换至黑度之否时，每段各自显示融化，公式中没有连击合计', () => {
  const before = scenario('10000123', { aura:'cryo', values:{ 'actor.aspect':1 } })
  const black = scenario('10000123', { aura:'cryo', values:{ 'actor.aspect':2 } })
  const rows = rosterSession(black.profile).reportHits(black, before, 'main')
  for (const id of ['skill.2','skill.3','skill.4','burst.4','burst.5','burst.6','burst.8']) {
    const row = rows.find(r=>r.id===id)!
    assert.ok(row.separate && !row.previous)
    assert.equal(row.reactionTag,'融化')
    const trace = breakdownTrace(row.raw, black, before, black.rows, false)
    assert.equal(trace.sides[0]!.status, '无此项')
    assert.equal(trace.sides[1]!.reactionTag, '融化')
    assert.doesNotMatch(JSON.stringify(trace.sides[1]!.formula),/命中次数|合计/)
  }
  assert.equal(reactionView(hit(black, 'normal.1')).reactionTag, '')
})

test('各段独立判定附着，未命中和未触发的段不产生标记', () => {
  const report = scenario('10000123', { aura:'cryo', values:{ 'actor.aspect':2 },
    auras:{ 'skill.3':'hydro' }, reactions:{ 'skill.4':0 }, counts:{ 'burst.5':0 } })
  for (const [id,label] of [['skill.2','融化'],['skill.3','蒸发'],['skill.4',''],['burst.5','']] as const)
    assert.equal(reactionView(hit(report,id)).reactionTag,label)
})

test('感电中分出蒸发直伤和超载附伤，双扩散标明各自的被扩散元素', () => {
  const pyro = scenario('10000016', { aura:'electro_charged' })
  assert.equal(reactionView(hit(pyro, 'skill.1')).reactionTag, '蒸发')
  assert.ok(!pyro.rows.some(row=>row.id==='skill.1.direct'))
  assert.equal(reactionView(hit(pyro, 'skill.1.reaction.overload.pyro')).reactionTag, '超载')
  const wind = scenario('10000047', { aura:'electro_charged', values:{ doubleSwirl:1 } })
  const swirl = wind.rows.find(r => !r.split && r.details?.procs.length === 2)!
  assert.equal(reactionView(swirl).reactionTag, '')
  for (const [el,name] of [['electro','雷扩散'],['hydro','水扩散']]) {
    assert.equal(reactionView(hit(wind, swirl.id + '.reaction.swirl.' + el)).reactionTag, name)
  }
})

test('感电目标的水雷共存分别触发冻结与超导、原激化与绽放，分段附着和次数仍独立', () => {
  for (const [actor, state, proc] of [
    ['10000002','冻结','superconduct.cryo'],
    ['10000073','原激化','bloom.dendro'],
  ] as const) {
    const plain = scenario(actor)
    const id = plain.rows.find(r => r.details && r.element === (actor === '10000002' ? 'cryo' : 'dendro') && !r.noReaction)!.id
    const auras = { [id]: 'electro_charged' }
    const report = scenario(actor, { auras })
    const row = hit(report,id)
    assert.equal(row.details!.reactions.length,2)
    assert.equal(row.details!.reacted,1)
    assert.ok(reactionView(row).reactionTag.startsWith(state))
    assert.ok(hit(report,id+'.reaction.'+proc).expected>0)
    assert.equal(report.rows.filter(r => r.split).length,1)
    assert.equal(row.details!.active, row.details!.plain)
    const off = scenario(actor, { auras, reactions:{[id]:0} })
    assert.equal(reactionView(hit(off,id)).reactionTag,'')
    assert.ok(!off.rows.some(r => r.split))
  }
  const star = scenario('10000149', { aura:'electro_charged' })
  assert.equal(reactionView(hit(star,'skill.1')).reactionTag,'冻结')
  assert.ok(!star.rows.some(r => r.id.includes('.reaction.superconduct.')))
})

test('月感电与月结晶替代对应普通反应，不给技能额外结算队伍反应，月绽放仍可产生草原核', () => {
  for (const [key, aura, type] of [
    ['10000116','hydro','lunarCharged'],
    ['10000120','hydro','lunarCharged'],
    ['10000125','electro','lunarCharged'],
    ['10000126','hydro','lunarCrystallize'],
    ['10000130','hydro','lunarCrystallize'],
  ] as const) {
    const report = scenario(key,{aura})
    const changed = report.rows.filter(r => r.details?.convertedLunar === type)
    assert.ok(changed.length, key)
    assert.ok(changed.every(r=>!r.split&&!r.lunar&&!r.details?.reaction&&!reactionView(r).reactionTag))
    assert.ok(!report.rows.some(r=>r.details?.reactions.some(x=>x.id==='electroCharged'||x.id==='crystallize')))
    assert.ok(report.notes.some(note=>note.includes(type==='lunarCharged'?'雷暴云':'月笼')))
    const one = changed[0]!.id
    const override = scenario(key,{auras:{[one]:aura}})
    assert.equal(hit(override, one).details?.convertedLunar,type)
    assert.ok(override.rows.every(r=>r.id===one||!r.details?.convertedLunar))
    const missed = scenario(key,{auras:{[one]:aura},counts:{[one]:0}})
    assert.equal(hit(missed, one).details?.convertedLunar,undefined)
    assert.deepEqual(missed.reactionNotes,[])
  }
  assert.ok(scenario('10000052',{aura:'hydro'}).rows.some(r=>r.id.includes('.reaction.electroCharged.')))
  assert.ok(scenario('10000126',{aura:'pyro'}).rows.some(r=>r.details?.reaction?.id==='crystallize'))
  assert.ok(scenario('10000125',{aura:'dendro'}).rows.some(r=>r.id.includes('.reaction.bloom.')))
})

test('杜林两种形态的技能与合计只计直伤，感电中保留蒸发，超载既不进直伤也不乘暴伤', () => {
  for (const aspect of [1,2]) {
    const run = (aura:string) => scenario('10000123', {aura, values:{'actor.aspect':aspect}})
    const [plain, electric, wet, both] = ['none','electro','hydro','electro_charged'].map(run)
    for (const [base,active] of [[plain!, electric!], [wet!, both!]] as const) {
      const adapter = rosterSession(active.profile)
      const extra = adapter.reportHits(active,base,'main').filter(h=>!h.support && h.raw.split === 'reaction')
      assert.equal(extra.length,1)
      assert.equal(extra[0]!.reactionTag,'超载')
      assert.equal(extra[0]!.previous,undefined)
      for (const row of active.rows.filter(h=>!h.split && (h.group==='skill'||h.group==='burst'))) {
        const before = hit(base,row.id)
        assert.equal(reactionView(row).reactionTag, reactionView(before).reactionTag, row.id)
        for (const k of ['nonCrit','crit','expected'] as const) assert.equal(row[k],before[k],row.id+' '+k)
        if (!row.details) continue
        const overload = hit(active,row.id+'.reaction.overload.pyro')
        assert.ok(overload.noCrit && overload.expected>0)
        assert.equal(overload.expected,row.details.reactionExpected)
        assert.equal(overload.crit,overload.nonCrit)
        const independent = breakdownTrace(overload,active,undefined,active.rows,false)
        assert.equal(independent.single,true)
        assert.deepEqual(independent.sides[0]!.formula.map(([label])=>label), ['超载 · 期望伤害'])
        const trace = breakdownTrace(row,active,undefined,active.rows,false).sides[0]!
        assert.equal(trace.groups.reaction?.value,active===both ? '蒸发' : undefined)
        assert.doesNotMatch(JSON.stringify(trace.formula),/超载|独立反应|反应期望/)
      }
    }
    const ice = run('cryo')
    const first = aspect === 2 ? 'skill.2' : 'skill.1'
    assert.ok(hit(ice, first).expected > hit(plain!, first).expected)
  }
})

test('星扩散转换冰扩散后，冻结底层的水扩散仍独立触发，次数设零时不显示', () => {
  const aura = 'frozen_hydro'
  const values = {doubleSwirl:1,'actor.radiance':1}
  const wind = scenario('10000143', {aura, values})
  const row = hit(wind,'normal.1')
  assert.equal(row.details!.reaction?.element,'hydro')
  assert.equal(row.details!.reacted,1)
  assert.ok(hit(wind,row.id+'.reaction.swirl.hydro').expected>0)
  assert.ok(!wind.rows.some(r=>r.id===row.id+'.reaction.swirl.cryo'))
  const off = scenario('10000143',{aura,values,reactions:{[row.id]:0}})
  assert.ok(!off.rows.some(r=>r.sourceId===row.id))
  assert.equal(hit(off,row.id).expected,row.expected)
})

test('冰冻目标按实际攻击段判定碎冰，法器钝击和双手剑远程攻击不能一概而论', () => {
  for (const [key, blunt, other, otherReaction] of [
    ['10000020','skill.2','skill.1','superconduct'],
    ['10000020','burst.1','burst.wolf1','superconduct'],
    ['10000024','normal.1','burst.2','superconduct'],
    ['10000029','normal.1','burst.1','melt'],
    ['10000029','skill.1','skill.4','melt'],
    ['10000048','normal.8','normal.1','melt'],
    ['10000048','skill.1','normal.1','melt'],
    ['10000101','normal.1','skill.2',undefined],
    ['10000121','normal.1','burst.1',undefined],
  ] as const) {
    const frozen = scenario(key, {aura:'frozen'})
    assert.equal(hit(frozen,blunt).details!.reaction?.id,'shatter',key)
    assert.equal(reactionView(hit(frozen,blunt)).reactionTag,'')
    assert.ok(hit(frozen,blunt+'.reaction.shatter.physical').expected>0)
    assert.equal(hit(frozen,other).details!.reaction?.id,otherReaction,key)
  }
  const ring = scenario('10000106',{aura:'frozen',values:{'actor.armament':1}})
  const bike = scenario('10000106',{aura:'frozen',values:{'actor.armament':2}})
  assert.equal(hit(ring,'skill.1').details!.reaction?.id,'melt')
  assert.equal(hit(bike,'skill.1').details!.reaction?.id,'shatter')
  const water = scenario('10000029',{aura:'frozen_hydro'})
  const row = hit(water,'normal.4')
  assert.deepEqual(row.details!.reactions.map(r=>r.id),['shatter','vaporize'])
  assert.equal(reactionView(row).reactionTag,'蒸发')
  assert.equal(row.nonCrit,row.details!.direct)
})

test('带固定暴击的剧变反应按自己的倍率、附加值和次数结算',()=>{
  const report = scenario('10000119',{aura:'hydro'})
  const bloom = report.rows.find(r=>r.split==='reaction' && r.id.endsWith('.bloom.dendro'))!
  const source = hit(report,bloom.sourceId!)
  const proc = source.details!.procs[0]!
  assert.ok(proc.cr && proc.flat && proc.flat>0)
  assert.equal(bloom.expected,proc.expected)
  assert.equal(bloom.crit,proc.crit)
  assert.equal(source.nonCrit,source.details!.direct)
  const trace=breakdownTrace(bloom,report,undefined,report.rows,false).sides[0]!
  assert.deepEqual(trace.formula.map(([label])=>label), ['绽放 · 期望伤害','绽放 · 暴击伤害'])
  assert.match(trace.formula[0]![3],/固定暴击率 × 固定暴伤/)
  assert.match(trace.formula[0]![3],/基础附加值/)
  assert.ok(trace.groups.reaction!.lines['绽放 · 草伤基础附加值'])
  assert.ok(!trace.groups.def && !trace.groups.bonus && !trace.groups.crit)
})

test('五种月曜和星烁伤害采用独立反应配色，保留原抗性元素与两侧的公式', () => {
  for (const [key,id,mode,name,element,family] of [
    ['10000125','normal.dew',0,'月绽放','dendro','lunar'],
    ['10000125','skill.charge',0,'月感电','electro','lunar'],
    ['10000126','burst.crystal',0,'月结晶','geo','lunar'],
    ['10000133','normal.beam',1,'星超导','cryo','stellar'],
    ['10000133','normal.beam',2,'星扩散','cryo','stellar'],
  ] as const) {
    const before = scenario(key)
    const report = scenario(key, { aura:'pyro', values:{ 'actor.radiance':mode } })
    const row = hit(report, id)
    assert.deepEqual(reactionView(row), { reactionFamily:family, reactionTag:name })
    assert.equal(row.element, element)
    const trace = breakdownTrace(row, report, before, report.rows, true)
    assert.equal(trace.sides[1]!.reactionFamily, family)
    assert.equal(trace.sides[1]!.reactionTag, name)
    assert.equal(trace.sides[1]!.element, element)
    assert.equal(trace.sides[0]!.reactionFamily, mode ? undefined : family)
    assert.equal(trace.sides[1]!.expected, row.expected)
    const current = trace.sides[1]!
    assert.ok(current.groups.base!.lines[name.split(' ')[0] + '系数'])
    assert.doesNotMatch(JSON.stringify(current.formula), /未反应|防御系数|触发反应的直伤/)
    assert.deepEqual(current.formula.map(([label]) => label), ['期望伤害','暴击伤害'])
    assert.doesNotMatch(JSON.stringify([current.formula,current.groups]),/非暴击|× 命中次数/)
    assert.equal(row.count,1)
  }
})

test('普通伤害和月曜伤害分列且独立着色', () => {
  const report = scenario('10000125')
  const parts = ['skill.1','skill.charge'].map(id => {
    const row = hit(report,id)
    assert.ok(row.details)
    return { ...row, details:row.details }
  })
  const rows = aggregate(parts)
  assert.equal(rows.length,2)
  const mixed = rows[0]!
  assert.equal(reactionView(mixed).reactionTag,'')
  assert.equal(damageTone({element:mixed.element,...reactionView(mixed)}),mixed.element)
  const lunar = rows[1]!
  assert.deepEqual(reactionView(lunar), { reactionFamily:'lunar', reactionTag:'月感电' })
  assert.equal(damageTone({element:lunar.element,...reactionView(lunar)}),'lunarCharged')
})

test('浅底跳字区分三种月曜与四种星烁元素组合，计次不改变色彩', () => {
  for (const [element, reactionTag, expected] of [
    ['cryo','星超导 × 4','starSuperconductCryo'], ['electro','星超导','starSuperconduct'],
    ['cryo','星扩散','starSwirlCryo'], ['anemo','星扩散 × 2','starSwirl'],
    ['dendro','月绽放 × 3','lunarBloom'], ['electro','月感电','lunarCharged'], ['geo','月结晶','lunarCrystallize'],
  ] as const) {
    const reactionFamily = reactionTag.startsWith('星') ? 'stellar' : 'lunar'
    assert.equal(damageTone({element,reactionTag,reactionFamily}), expected)
  }
  assert.equal(damageTone({element:'cryo',reactionTag:'超导'}),'cryo')
  assert.equal(damageTone(undefined),undefined)
})

test('仅独立的剧变数字按反应单独着色，合计与扩散保留实际伤害元素', () => {
  for (const [element,reactionTag,tone] of [
    ['pyro','超载','overload'], ['dendro','绽放','bloom'], ['dendro','超绽放','hyperbloom'],
    ['dendro','烈绽放','burgeon'], ['hydro','水扩散','hydro'], ['physical','碎冰','physical'],
  ] as const) {
    assert.equal(damageTone({element,reactionTag}),element)
    assert.equal(damageTone({element,reactionTag,split:'reaction'}),tone)
    assert.equal(damageTone({element,reactionTag,raw:{split:'reaction'}}),tone)
  }
})

test('甘雨蓄力各段跟随实际命中的反应，不将霜华绽发识别为草元素绽放', () => {
  const build = defaultBuild()
  for (const [aura, name] of [['none',''],['pyro','融化'],['hydro','冻结'],['electro',''],['electro_charged','冻结']] as const) {
    const result = fullBuffDamage(build, { ...defaultEnemy(), aura }, build)
    const group = damageGroups(result,true)[0]!.rows
    assert.equal(group[0]!.reactionTag, name)
    assert.equal(group[1]!.reactionTag, aura === 'pyro' ? '融化' : '')
    if (aura === 'electro_charged') {
      assert.equal(group[0]!.reactionLabel, '超导')
      const immune = fullBuffDamage(build, { ...defaultEnemy(), aura, freezeImmune:true }, build)
      assert.equal(damageGroups(immune,true)[0]!.rows[1]!.reactionTag, '')
    }
    assert.equal(damageGroups(result,false)[0]!.rows[0]!.reactionTag, '')
  }
})

test('甘雨保留燃烧与复合附着，霜华矢冻结后绽发只根据残余雷附着判定超导', () => {
  const build = defaultBuild()
  for (const piece of build.artifacts) piece.set = 'blizzard'
  function trial(aura:'electro_charged'|'quicken_electro'|'burning', shared:Record<string,number> = {}) {
    const enemy = restoreEnemy({aura})
    const config = ganyu.createConfig(build,damageSetup({a:build,enemy}))
    assert.equal(config.enemy.aura,aura)
    const current = ganyu.evaluate({...config,shared},build)
    const rows = ganyu.reportHits(current,current,'main')
    const arrow = rows.find(r=>r.id==='arrow')!
    const bloom = rows.find(r=>r.id==='bloom')!
    return { arrow, bloom, extra:rows.filter(r=>r.independent), aura:traceAura(bloom,enemy) }
  }
  for (const bloomElectro of [0,1]) {
    const {arrow,bloom,extra,aura}=trial('electro_charged',{bloomElectro})
    assert.equal(arrow.reactionTag,'冻结')
    assert.equal(bloom.reactionTag,'')
    assert.equal(bloom.reaction>0,!!bloomElectro)
    assert.equal(bloom.raw.cr,arrow.raw.cr+.4)
    assert.equal(aura,bloomElectro?'已冻结 · 仍有雷附着':'已冻结')
    assert.equal(extra.length,1)
    assert.equal(extra[0]!.reactionTag,'超导')
    assert.equal(extra[0]!.reactionTitle,'单次额外伤害')
    assert.equal(trial('quicken_electro',{bloomElectro}).bloom.reaction>0,!!bloomElectro)
  }
  const miss=trial('electro_charged',{arrowHits:0})
  assert.equal(miss.bloom.reactionTag,'冻结')
  assert.ok(miss.bloom.reaction>0)
  assert.equal(trial('burning',{bloomPyro:1}).bloom.reactionTag,'融化')
  assert.equal(trial('burning',{bloomPyro:0}).bloom.reactionTag,'')
})
