import assert from 'node:assert/strict'
import test from 'node:test'
import { loadoutCharacters, loadoutProfile, newLoadout } from '../app/calculator/loadout.ts'
import { actorBenefit, actorHint } from '../app/calculator/damage/actor-hints.ts'
import { sharedBuffControls, restoreEnemy } from '../app/calculator/ganyu/combat.js'
import { actionControls, actionValue } from '../app/calculator/damage/config/conditions.ts'
import { witchCharacters } from '../app/calculator/damage/config/unlocks.ts'
import { evaluate } from '../app/calculator/damage/evaluate.ts'
import { createScene } from '../app/calculator/damage/scene.ts'
import { rosterSession } from '../app/calculator/damage/single.js'

function benefits(key:string, constellation:number, values:Record<string,number>={}, partyElements:string[]=[]) {
  const profile = loadoutProfile(key,'calculator')
  const a = {...newLoadout(profile),constellation}
  const report = evaluate(profile,a,{...createScene({a}),values,partyElements})
  const control = (name:string) => report.controls.find(c=>c.key==='actor.'+name)!
  return {control, report, text:(name:string)=>actorBenefit(control(name),report)}
}

test('所有角色的可见条件、选项、收益和计算说明不提前展示未解锁命座', () => {
  for (const {key, name} of loadoutCharacters) {
    const profile = loadoutProfile(key, 'calculator')
    const sample = newLoadout(profile)
    for (let rank = key === '10000062' ? 0 : 6; rank >= 0; rank--) {
      const build = {...sample, constellation:rank}
      const check = (lines:unknown[]) => {
        for (const [,n] of lines.join(' ').matchAll(/([一二三四五六1-6])命/g)) {
          const required = Number(n) || '零一二三四五六'.indexOf(n!)
          assert.ok(required <= rank, name + ' ' + rank + ' 命 · ' + lines.join(' '))
        }
      }
      if (profile.avatarKey === 'ganyu') {
        for (const group of sharedBuffControls(build,restoreEnemy({aura:'pyro'}))) {
          for (const item of group.items) check([item.label,item.hint])
        }
        continue
      }
      const scene = createScene({a:build, partyElements:['雷','水','冰'], partyTraits:{witch:1,witchAlly:1,moon:2}})
      const variants: Record<string,number>[] = [
        {}, {backstage:1}, {'party.gather':1,'party.witchAlly':1},
        {'actor.seven':0,'actor.moonShift':1,'actor.radiance':100,'actor.lumi':2,'actor.scheme':1},
        {'actor.radiance':1,'actor.dream':1,'actor.next':1,'actor.duet':1,'actor.tier':2},
      ]
      for (const values of variants) {
        const report = evaluate(profile,build,{...scene,values})
        check(report.notes)
        for (const c of report.controls) {
          check([c.key,c.label,c.hint,...c.choices??[],actorHint(c,report),actorHint(c,report,true),actorBenefit(c,report)])
        }
      }
    }
  }
})

test('同一条件分档解锁，四命保留四命提示但不展示六命加成', () => {
  const omen = (rank:number) => benefits('10000041',rank).control('omen').hint!
  assert.equal(omen(0),'提高目标受到的伤害')
  assert.match(omen(4),/四命提高暴击率$/)
  assert.match(omen(6),/四命.*六命/)
  assert.match(benefits('10000085',4).control('ice').hint!,/最多两层$/)
  assert.match(benefits('10000085',6).control('ice').hint!,/六命.*最多三层/)
  for (const rank of [6,0]) {
    const detect = benefits('10000080',rank,{'actor.detect':5}).control('detect')
    assert.equal(detect.value,rank === 6 ? 5 : 4)
    assert.equal(detect.limit,detect.value)
  }
})

test('后台开关不暗示尚未解锁的附魔、冰元素暴伤或精通效果', () => {
  const hint = (key:string, rank:number) => benefits(key,rank,{backstage:1}).report.controls.find(c=>c.key==='backstage')!.hint!
  assert.doesNotMatch(hint('10000032',5),/火附魔/)
  assert.match(hint('10000032',6),/火附魔/)
  assert.doesNotMatch(hint('10000063',1),/暴伤/)
  assert.match(hint('10000063',2),/暴伤/)
  for (const key of ['10000014','10000024','10000039','10000005-冰','10000007-火']) {
    assert.doesNotMatch(hint(key,0),/歌声之环|辉映·星超导|最烈特调|冰晶命中|夜魂加持/)
  }
})

test('条件收益跟随可见命座、形态和武器换算前的属性，不重复叠加',()=>{
  const c0 = benefits('10000136',0)
  assert.equal(c0.text('beacons'),'精通 +120 / 120（已满）')
  const three = benefits('10000136',1,{'actor.beaconsC1':3})
  const zero = benefits('10000136',1,{'actor.beaconsC1':0})
  assert.equal(three.text('beaconsC1'),'精通 +90 / 150')
  assert.equal(three.report.panel.em-zero.report.panel.em,90)
  assert.equal(benefits('10000136',1,{'actor.core':2}).text('beaconsC1'),'')
  assert.match(benefits('10000073',4,{'actor.marks':2}).text('marks'),/精通 \+120 \/ 160[\s\S]*结算精通.*[\s\S]*灭净三业增伤/)
  assert.equal(benefits('10000060',4).text('lifeline'),'生命上限 +40% / 40%（已满）')
  assert.equal(benefits('10000150',2,{'actor.duet':1,'actor.shineC1':4}).text('shineC1'),
    '星烁增伤 +60% / 90% · 攻击力 +28% / 42%')
  for (const radiance of [0,1]) assert.equal(benefits('10000143',0,{'actor.radiance':radiance}).text('order'),'灵剑增伤 +60% / 60%（已满）')
  assert.equal(benefits('10000126',6,{'actor.radiance':85}).text('radiance'),'月结晶伤害擢升 +24% / 48%')
  assert.match(benefits('10000129',4,{'actor.willC1':10}).text('willC1'),/战技 Lv\.\d+.*镂骨彻心增伤 [^（]+爆发 Lv\.\d+.*裁罚遂成增伤 .*（已满）$/s)
})

test('安娜丝塔夏荣勋封存人数不超过实际队友，移除队友和切回慈爱后不保留额外均分',()=>{
  const values = {'actor.grace':1,'actor.sealed':3}
  const one = benefits('10000149',1,values,['水','',''])
  assert.equal(one.control('sealed').value,1)
  assert.equal(one.control('sealed').limit,1)
  assert.equal(one.text('medal'),'暴击伤害 +24% · 攻击力 +30%')
  assert.equal(benefits('10000149',1,values).text('medal'),'暴击伤害 +12% · 攻击力 +15%')
  assert.equal(benefits('10000149',1,{...values,'actor.grace':0},['水']).control('sealed'),undefined)
})

test('所有攻击形态由基准和当前配装共用，切换本身不触发配装对比，角色重置后还原', () => {
  for (const {key, name} of loadoutCharacters) {
    const fields = actionControls(key)
    if (!fields.size) continue
    const profile = loadoutProfile(key, 'calculator')
    const build = { ...newLoadout(profile), constellation: 6 }
    const session = rosterSession(profile)
    const initial = session.createConfig(build, createScene({a:build}))
    for (const field of fields.values()) {
      const title = name + ' · ' + field.label
      const other = actionValue(initial.scene, field) === field.max ? field.min ?? 0 : field.max
      const current = session.updateConfig(initial, 'equipment', field.key, other, build)
      const reference = session.withEnvironment(initial, current)
      assert.equal(reference.scene.values[field.key], other, title)
      const result = session.evaluate(current, build)
      const baseline = session.evaluate(reference, build)
      const dirty = session.changes(current, initial, initial, result, baseline)
      assert.ok(dirty.actor && dirty.environment && !dirty.gear, title)
      assert.deepEqual(result.rows.map(r=>[r.id,r.expected]), baseline.rows.map(r=>[r.id,r.expected]), title)
      assert.deepEqual(session.restoreSection('actor', current, initial, initial), initial, title)
      assert.deepEqual(session.withEnvironment(current, initial).scene, initial.scene, title + ' 从已保存的基准切回')
      assert.deepEqual(initial.scene.values, {})
    }
  }
})

test('辉映、蓄力和功率过载并列显示各形态，旧装填数不再重复生成追影弹', () => {
  const cases: [string, Record<string, number>, string, string?, string?][] = [
    ['10000005-冰', { 'actor.radiance': 1, 'actor.blade': 0 }, 'burst.starSuperconduct', 'normal.starSuperconduct6'],
    ['10000058', { 'actor.radiance': 1 }, 'skill.starBolt'],
    ['10000071', { 'actor.radiance': 1 }, 'skill.stars'],
    ['10000076', { 'actor.manifest': 0 }, 'skill.1', 'skill.2'],
    ['10000086', { 'actor.radiance': 1 }, 'normal.rebuke'],
    ['10000093', { 'actor.ladder': 1 }, 'skill.2'],
    ['10000095', { 'actor.charge': 0 }, 'skill.1', 'skill.big'],
    ['10000104', { 'actor.magazine': 2 }, 'skill.3', 'burst.2', 'skill.shot6'],
    ['10000112', { 'actor.refrigerate': 0 }, 'skill.1', 'skill.2'],
    ['10000119', { 'actor.dew': 1 }, 'skill.2'],
    ['10000133', { 'actor.power': 100 }, 'normal.7'],
    ['10000133', { 'actor.power': 50, 'actor.overheated': 1 }, 'normal.7'],
    ['10000133', { 'actor.power': 49, 'actor.overheated': 1 }, 'normal.4'],
    ['10000147', { 'actor.radiance': 0 }, 'burst.1', 'burst.first'],
  ]
  for (const [key, values, id, alternate, hidden] of cases) {
    const profile = loadoutProfile(key, 'calculator')
    const build = { ...newLoadout(profile), constellation: 6 }
    const session = rosterSession(profile)
    const initial = session.createConfig(build, createScene({ a: build }))
    const current = { ...initial, scene: { ...initial.scene, values } }
    const result = session.evaluate(current, build)
    const baseline = session.evaluate(session.withEnvironment(initial, current), build)
    const rows = session.reportHits(result, baseline, 'main')
    assert.ok(rows.some(row => row.id === id && !row.vanished), key + ' ' + id)
    if (alternate) assert.ok(rows.some(row => row.id === alternate && !row.vanished), key + ' ' + alternate)
    if (hidden) assert.ok(!rows.some(row => row.id === hidden), key + ' ' + hidden)
    assert.ok(rows.every(row => !row.separate), key)
    assert.equal(session.changes(current, initial, initial, result, baseline).gear, false, key)
  }
})

test('杜林兼容旧形态存档，双龙沿用各自配装的武器与天赋', () => {
  const profile = loadoutProfile('10000123', 'calculator')
  const build = newLoadout(profile)
  const session = rosterSession(profile)
  const initial = session.createConfig(build, createScene({ a: build }))
  const saved = session.updateConfig(initial, 'actor', 'burst', 7, build)
  const reference = session.updateConfig(saved, 'equipment', 'actor.aspect', 2, build)
  const current = session.updateConfig(initial, 'bow', 'refinement', 2, build)
  const shared = session.withEnvironment(reference, current)
  const baseline = session.evaluate(shared, session.buildFor(build, shared))
  const result = session.evaluate(current, session.buildFor(build, current))
  const dirty = session.changes(current, reference, initial, result, baseline)
  assert.ok(dirty.gear && dirty.actor && dirty.weapon)
  assert.equal(baseline.build.talents.burst, 7)
  assert.equal(baseline.build.refinement, 1)
  const rows = session.reportHits(result, baseline, 'main')
  assert.ok(rows.every(row => !row.separate))
  assert.ok(rows.find(row => row.id === 'burst.8')?.previous)
  const dragon = rows.find(row => row.id === 'burst.7')
  assert.ok(dragon?.previous)
  assert.ok(dragon.expected > dragon.previous.expected)
  assert.equal(reference.scene.values['actor.aspect'], 2)
})

test('试算默认解锁永久进度，保留显式关闭和空队伍，不影响空白公式场景', () => {
  for (const {key,variantElement} of loadoutCharacters) {
    const a = newLoadout(loadoutProfile(key, 'calculator'))
    const scene = createScene({a})
    assert.ok(!scene.partyElements?.some(Boolean))
    assert.equal(scene.partyTraits?.witch, witchCharacters.has(key) ? 1 : undefined, key)
    assert.equal(scene.partyTraits?.travelerUnlocked, variantElement ? 1 : undefined, key)
    if (variantElement) assert.equal(Object.keys(scene.partyTraits!).filter(k=>k.startsWith('visited')).length,7)
    const explicit = createScene({a,partyTraits:{witch:0,travelerUnlocked:0}})
    assert.equal(explicit.partyTraits?.witch,0)
    assert.equal(explicit.partyTraits?.travelerUnlocked,0)
  }
  assert.deepEqual(createScene().partyTraits,{})
})

test('杜林间歇增伤读取结算面板，低于上限、封顶、关闭分别显示', () => {
  const profile = loadoutProfile('10000123', 'calculator')
  const a = newLoadout(profile)
  const scene = createScene({a})
  for (const atk of [0,3000]) {
    const report = evaluate(profile,a,scene,{atk})
    const control = report.controls.find(c=>c.key === 'actor.forge')!
    const bonus = Math.min(.75,report.panel.atk * .0003)
    assert.equal(bonus === .75,atk > 0)
    assert.ok(Math.abs(control.gains![0]!.value - bonus) < 1e-9)
    assert.equal(control.gains![0]!.cap,.75)
    const [input, result, gap] = actorBenefit(control,report).split('\n')
    assert.equal(input, '攻击力 ' + Math.round(report.panel.atk).toLocaleString('zh-CN') + ' / 2,500')
    assert.equal(gap, atk ? undefined : '距满还需 ' + Math.ceil(2500-report.panel.atk).toLocaleString('zh-CN') + ' 点攻击力')
    assert.equal(result, '间歇攻击增伤 +' + Number((bonus*100).toFixed(2)) + '% / 75%' + (atk ? '（已满）' : ''))
  }
  const off = evaluate(profile,a,{...scene,values:{'actor.forge':0}})
  assert.equal(actorBenefit(off.controls.find(c=>c.key === 'actor.forge')!,off),'')
})

test('沃雅妮莎按实际技能等级显示增伤与减抗，水冰附加值取转化前生命并按门槛封顶', () => {
  const profile = loadoutProfile('10000140','calculator')
  const build = newLoadout(profile)
  const scene = createScene({a:build})
  const base = evaluate(profile,build,scene)
  const text = (report:typeof base, key:string) =>
    actorBenefit(report.controls.find(c=>c.key==='actor.'+key)!,report)
  assert.equal(text(base,'horn'),'战技 Lv.10 · 水抗、冰抗 −30%')
  assert.equal(text(base,'song'),'爆发 Lv.10 · 爆发增伤 +86.4%')
  const lower = evaluate(profile,{...build,talents:{normal:1,skill:9,burst:9}},scene)
  assert.equal(text(lower,'horn'),'战技 Lv.9 · 水抗、冰抗 −28.5%')
  assert.equal(text(lower,'song'),'爆发 Lv.9 · 爆发增伤 +81.6%')
  for (const [hp,value,gap] of [[37500,0,27500],[40000,0,25000],[60000,2800,5000],[65000,3500,0],[69000,3500,0]] as const) {
    const report = evaluate(profile,build,scene,{hp:hp-base.panel.hp})
    const lines = text(report,'chorus').split('\n')
    const shown = (n:number)=>n.toLocaleString('zh-CN')
    assert.equal(lines[0],'生命上限 '+shown(hp)+' / 65,000')
    assert.equal(lines[1],'水冰伤害附加值 +'+shown(value)+' / 3,500'+(gap?'':'（已满）'))
    assert.equal(lines[2],gap?(hp<=40000?'未超过转化门槛，':'')+'距满还需 '+shown(gap)+' 点生命上限':undefined)
    const mod = report.rows.find(r=>r.id==='burst.1')!.details!.mods.find(m=>m.name.startsWith('领唱'))
    assert.ok(Math.abs((mod?.flat??0)-value)<1e-6)
  }
  for (const rank of [2,5,6]) for (const backstage of [0,1]) for (const duet of [0,1,2]) {
    const trial = evaluate(profile,{...build,constellation:rank},{...scene,values:{backstage,'actor.duet':duet}})
    const on = duet===1 && (!backstage || rank===6)
    assert.equal(text(trial,'duet'),on?'水伤、冰伤暴击伤害 +50%':'')
    assert.equal(trial.rows.find(r=>r.id==='skill.1')!.details!.mods.some(m=>m.cd===.5),on)
    assert.equal(text(trial,'song').includes('水伤、冰伤 +60%'),rank===6)
  }
})

test('伊安珊不使用加攻后的面板反推收益，瑞希区分可转化精通和命中时精通', () => {
  const trial = benefits('10000110',0)
  const gain = trial.control('soul').gains![0]!
  const before = trial.report.panel.atk - gain.value
  assert.ok(Math.abs(before * .27 - gain.value)<1e-8)
  assert.ok(trial.text('soul').includes('转化前攻击力 '+Math.round(before).toLocaleString('zh-CN')+' / '))
  const dream = benefits('10000109',0)
  const [em,swirl] = dream.control('dream').gains!
  assert.ok(em?.basis?.[0]?.startsWith('可转化精通 '))
  assert.ok(swirl?.basis?.includes('元素精通 '+Math.round(dream.report.panel.em).toLocaleString('zh-CN')))
  assert.ok(Math.abs(em!.value*11 - dream.report.panel.em)<1e-7)
})

test('哥伦比娅二命保留生命提升，只有满辉且在前台才能获得对应生命转化', () => {
  for (const [reaction,stat,rate] of [[1,'atk',.01],[2,'em',.0035],[3,'def',.01]] as const) {
    for (const moon of [1,2]) for (const backstage of [0,1]) {
      const trial = benefits('10000125',2,{'actor.gravity':reaction,'party.moon':moon,backstage},['雷'])
      const gains = trial.control('halo').gains!
      assert.equal(gains.find(g=>g.stat==='hpPct')?.value,.4)
      const input = trial.report.panel.hp
      const converted = gains.find(g=>g.stat===stat)
      if (moon===2 && !backstage) {
        assert.ok(Math.abs(converted!.value-input*rate)<1e-7)
        assert.ok(converted!.basis?.includes('生命上限 '+Math.round(input).toLocaleString('zh-CN')))
      } else assert.equal(converted,undefined)
      assert.match(trial.text('domain'),/爆发 Lv\.10 · 月曜反应增伤/)
    }
  }
})
