import assert from 'node:assert/strict'
import { test } from 'node:test'
import { loadoutCharacters, loadoutProfile, newLoadout } from '../app/calculator/loadout.ts'
import { actionControls } from '../app/calculator/damage/config/conditions.ts'
import { breakdownTrace } from '../app/calculator/damage/breakdown.ts'
import { highlightConfigs, highlightIds } from '../app/calculator/damage/config/highlights.ts'
import { createScene } from '../app/calculator/damage/scene.ts'
import { evaluate, type Report } from '../app/calculator/damage/evaluate.ts'
import { rosterSession } from '../app/calculator/damage/single.js'
import type { Scene } from '../app/calculator/damage/contract.ts'

function setup(key: string, constellation = 6) {
  const profile = loadoutProfile(key, 'calculator')
  const build = { ...newLoadout(profile), constellation }
  const scene = createScene({ a: build })
  const run = (values: Scene['values'] = {}, overrides: Partial<Scene> = {}) =>
    evaluate(profile, build, { ...scene, values, ...overrides })
  return { run, session: rosterSession(profile) }
}

function check(reports: Report[], title: string) {
  const ids = highlightIds(reports)
  assert.ok(ids.size, title + ' 缺少主要攻击')
  for (const report of reports) {
    const selected = report.rows.filter(row => ids.has(row.id))
    const labels = new Set<string>()
    for (const row of selected) {
      assert.ok(!row.split)
      assert.notEqual(row.id, 'normal.1', title + ' 将普通攻击第一段作为主要攻击')
      assert.doesNotMatch(row.label, /^(?:[一二三四五六]段伤害|技能伤害)$|^(.{2,}) · \1/)
      assert.ok(!labels.has(row.label), title + ' 重复 ' + row.label)
      labels.add(row.label)
      assert.ok(!('members' in row))
    }
  }
}

test('每个角色的主要攻击有独立配置，单套与对比共用当前形态的有效攻击', () => {
  assert.deepEqual(Object.keys(highlightConfigs).sort(), loadoutCharacters.map(c => c.key).sort())
  assert.deepEqual([...highlightConfigs['10000037']!.keys()], ['arrow', 'bloom', 'skillCast', 'skillBloom', 'burst'])
  for (const { key, name } of loadoutCharacters) {
    if (key === '10000037') continue
    const { run, session } = setup(key)
    const zero = setup(key, 0).run()
    const full = run()
    for (const report of [zero,full,run({}, {fullBuffs:false})]) {
      check([report], name)
      const ids = highlightIds([report])
      for (const effect of report.support) if (effect.main) ids.add(effect.id)
      const single = session.reportHits(report, report, 'main')
      assert.deepEqual(new Set(single.map(row => row.id)), ids, name)
      assert.equal(single.length, ids.size)
      assert.ok(report.rows.some(r => ids.has(r.id) && !r.split && r.group !== 'extra' && r.count > 0), name)
    }
    check([zero,full], name + ' 跨命座')
    assert.deepEqual(new Set(session.reportHits(full,zero,'main').map(r => r.id)), new Set([...highlightIds([zero,full]), ...[...zero.support,...full.support].filter(r=>r.main).map(r=>r.id)]))
    for (const field of actionControls(key).values()) {
      const start = field.min ?? 0
      const states = field.choices ? field.choices.map((_,i) => i) : [start,field.max]
      for (const value of states) {
        const current = run({[field.key]:value})
        const starter = evaluate(zero.profile, {...zero.build, level:1, ascension:0}, current.scene)
        const title = name + ' ' + field.label + ' ' + value
        check([current], title)
        check([starter, current], title + ' 跨突破')
      }
    }
  }
})

test('杜林每次转变和爆发的各击独立取值，保留龙的间歇伤害', () => {
  const {run,session} = setup('10000123')
  const white = ['burst.1','burst.2','burst.3','burst.7']
  const black = ['skill.2','skill.3','skill.4','burst.4','burst.5','burst.6','burst.8']
  for (const [aspect, expected] of [white,['skill.1',...white],black].entries()) {
    const report = run({'actor.aspect':aspect})
    const rows = session.reportHits(report,report,'main').filter(row => !row.support && row.raw.group !== 'extra')
    assert.deepEqual(rows.map(row => row.id),expected)
    for (const row of rows) {
      const details = session.reportHits(report,report,row.raw.group)
      assert.equal(details.find(r=>r.id===row.id)?.expected,row.expected)
    }
  }
})

test('技能页使用原始直伤和独立反应行，触发反应不新增攻击分组', () => {
  const {run,session} = setup('10000016')
  const now = run({}, {aura:'electro'})
  const ids = highlightIds([now])
  for (const id of ['skill.1','skill.2','skill.3']) assert.ok(ids.has(id))
  assert.deepEqual(session.options(now,now),session.options(run(),run()))
  assert.ok(!now.rows.some(row => row.id.endsWith('.direct')))
  const skill = session.reportHits(now,now,'skill')
  assert.equal(skill.filter(row=>row.id==='skill.1').length,1)
  assert.equal(skill.filter(row=>!row.support && row.raw.split==='reaction').length,1)
  const off = run({}, {counts:{'skill.1':0,'skill.2':0,'skill.3':0}})
  assert.ok(!highlightIds([off]).has('skill.1'))
  assert.ok(highlightIds([off,now]).has('skill.1'))
  assert.ok(session.reportHits(off,off,'skill').some(row => row.id === 'skill.1' && row.missed))
})

test('杜林主要攻击全部未命中时保留当前形态的明细入口，不用普攻补位', () => {
  const {run, session} = setup('10000123')
  const values = {'actor.aspect': 2}
  const original = run(values)
  const counts = Object.fromEntries(original.rows.filter(row => row.group !== 'normal').map(row => [row.id, 0]))
  const missed = run(values, {counts})
  const rows = session.reportHits(missed, missed, 'main')
  assert.deepEqual(rows.map(row => row.id), [...highlightIds([original])])
  assert.ok(rows.every(row => row.missed && row.raw.group !== 'normal'))
  assert.ok(session.reportHits(missed, missed, 'skill').some(row => row.id === 'skill.2' && row.missed))
  const restored = run(values, {counts: {...counts, 'burst.8': 1}})
  assert.deepEqual([...highlightIds([restored])], ['burst.8'])
})

test('没有可用战技或爆发时只启用该形态的指定后备攻击', () => {
  const ice = setup('10000114', 0).run({'actor.seven':0,'actor.cunning':0})
  const geo = setup('10000130', 0).run({'actor.lumi':0})
  assert.deepEqual(ice.rows.filter(r => r.main && r.group !== 'extra').map(r => r.id), ['normal.7'])
  assert.deepEqual(geo.rows.filter(r => r.main && r.group !== 'extra').map(r => r.id), ['normal.5'])
})

test('万叶跨突破对比的乱岚拨止只展示一次，未解锁相闻之剑法时不计附伤', () => {
  const {run, session} = setup('10000047', 0)
  const values = {'actor.skillElement': 1}
  const high = run(values)
  const low = evaluate(high.profile, {...high.build, level: 1, ascension: 0}, high.scene)
  const landing = 'skill.midare'
  check([low, high], '万叶跨突破')
  for (const [current, reference] of [[low, high], [high, low]] as const) {
    const main = session.reportHits(current, reference, 'main')
    const rows = main.filter(row => row.id === landing)
    assert.equal(rows.length, 1)
    assert.equal(rows[0]!.id, landing)
    assert.ok(rows[0]!.previous && !rows[0]!.vanished)
  }
  for (const report of [low, high]) {
    const parts = report.rows.filter(row => row.id === 'skill.midare' || row.id === 'skill.absorb')
    assert.equal(parts.length, report === low ? 1 : 2)
    assert.ok(parts.every(row => row.expected > 0 && row.count === 1))
  }
  assert.ok(highlightIds([run({'actor.skillElement': 0})]).has('skill.midare'))
})

test('宵宫与赛索斯的强化普攻随形态切换，普通物理段只保留在普攻明细', () => {
  for (const [key, field, label, ids] of [
    ['10000049', 'actor.fireDance', '炽焰箭', ['normal.3', 'normal.5']],
    ['10000097', 'actor.dusk', '瞑弦矢', ['normal.2','normal.3']],
  ] as const) {
    const {run, session} = setup(key)
    const on = run({[field]:1}), off = run({[field]:0})
    for (const id of ids) {
      assert.ok(session.reportHits(on,on,'main').some(row => row.id === id && row.label.includes(label)))
      assert.ok(!highlightIds([off]).has(id))
      assert.ok(session.reportHits(off,off,'normal').some(row => row.id === id && row.element === 'physical'))
    }
    const charged = key === '10000049' ? 'normal.8' : 'normal.7'
    assert.ok(highlightIds([off]).has(charged))
    if (key === '10000049') assert.ok(!highlightIds([on]).has(charged))
  }
})

test('奈芙尔无草露或次数耗尽时仍展示战技本身，不再展示幻戏', () => {
  const {run} = setup('10000122')
  for (const dance of [0, 1, 3]) {
    const report = run({'actor.dance':dance})
    const ids = [...highlightIds([report])].filter(id => id.startsWith('skill.'))
    assert.deepEqual(ids, ['skill.1'])
  }
})

test('旅行者只有启用对应的特殊重击才展示两击，其他来源的附魔不能代替开关', () => {
  for (const {key,variantElement} of loadoutCharacters) {
    if (!variantElement) continue
    const {run} = setup(key)
    const field = variantElement === '风' ? 'actor.windBlades' : 'actor.blade'
    const enabled = run({[field]:1})
    const disabled = run({[field]:0,'actor.radiance':1,'actor.crystal':1})
    const charged = (r:Report) => r.rows.filter(h => h.main && h.sequence === 'normal.6')
    assert.equal(charged(enabled).length, 2, key)
    assert.equal(charged(disabled).length, 0, key)
    assert.ok(disabled.rows.some(h => h.id === 'normal.6'), key)
  }
})

test('按重击触发的月曜、星烁伤害归入普通攻击，伤害类型仍按独立反应结算', () => {
  const cases: [string, Scene['values'], string[]][] = [
    ['10000086', {'actor.radiance':1}, ['normal.rebuke','normal.skyIce']],
    ['10000125', {'actor.dew':1}, ['normal.dew']],
    ['10000133', {'actor.radiance':1}, ['normal.beamStar','normal.beam']],
    ['10000136', {'actor.core':2}, ['normal.detonate']],
    ['10000005-冰', {'actor.radiance':1,'actor.blade':1}, ['normal.starSuperconduct6','normal.starSuperconduct7']],
    ['10000007-冰', {'actor.radiance':2,'actor.blade':1}, ['normal.starSwirl6','normal.starSwirl7']],
  ]
  for (const [key, values, ids] of cases) {
    const {run,session} = setup(key)
    const report = run(values)
    for (const id of ids) {
      const charged = session.reportHits(report,report,'normal').find(r => r.id === id)
      assert.equal(charged?.raw.kind, 'extra', key + id)
      assert.equal(charged?.raw.actionKind, 'charged', key + id)
    }
  }
})

test('追加攻击只在对应形态或命座解锁后进入主要攻击', () => {
  const cases: [string, Scene['values'], string[]][] = [
    ['10000149', {'actor.grace':1,'actor.radiance':1,'actor.release':1},
      ['skill.10','skill.spear5','burst.sentence1','burst.sentence2','burst.sentence3']],
    ['10000150', {'actor.duet':1,'actor.radiance':1}, ['skill.feather','skill.wing','skill.c4']],
    ['10000133', {'actor.radiance':1}, ['skill.assist']],
    ['10000109', {'actor.next':1,'actor.radiance':1}, ['skill.dream']],
  ]
  for (const [key, values, ids] of cases) {
    const active = highlightIds([setup(key).run(values)])
    const inactive = highlightIds([setup(key,0).run()])
    for (const id of ids) {
      assert.ok(active.has(id), key + id)
      assert.ok(!inactive.has(id), key + id)
    }
  }
  for (const [key,field,id] of [
    ['10000089','actor.center','normal.4'],
    ['10000094','','normal.5'],
    ['10000099','actor.trace','normal.5'],
  ] as const) {
    assert.ok(!highlightIds([setup(key,5).run({[field]:1})]).has(id), key)
    assert.ok(highlightIds([setup(key,6).run({[field]:1})]).has(id), key)
    if (field) assert.ok(!highlightIds([setup(key,6).run({[field]:0})]).has(id), key)
  }
})

test('恰斯卡的风伤和各种转化伤害分别展示，同元素只列一次', () => {
  const {run} = setup('10000104')
  for (const partyElements of [['火','水','雷'],['火','火','冰'],['冰','冰','冰']] as const) {
    const n = new Set(partyElements).size
    const report = run({}, {partyElements:[...partyElements]})
    const ids = [...highlightIds([report])]
    assert.equal(ids.filter(id => id.startsWith('skill.shot')).length, n)
    assert.equal(ids.filter(id => id.startsWith('burst.shell')).length, n)
    assert.ok(ids.includes('burst.2') && ids.includes('skill.3'))
  }
})

test('安柏单发和天赋总倍率分列，只有单发参与蒸发，旧次数不进入表格或详情', () => {
  const {run,session} = setup('10000021')
  const full = run()
  const trial = run({}, {counts:{'burst.1':3},aura:'hydro',reactions:{'burst.1':3}})
  const rows = session.reportHits(trial,full,'main')
  const arrow = rows.find(row => row.id === 'burst.1')!
  const total = rows.find(row => row.id === 'burst.4')!
  assert.equal(arrow.label, '箭雨单次伤害')
  assert.equal(arrow.reactionTag, '蒸发')
  assert.equal(total.label, '箭雨总伤害')
  assert.equal(total.reactionTag, '')
  assert.equal(total.expected,total.previous!.expected)
  const trace = breakdownTrace(arrow.raw,trial,undefined,trial.rows,false)
  assert.equal(trace.choices.find(c=>c.value === 'burst.1')?.label, '箭雨单次伤害')
})

test('覆盖条件隐藏失效输入，命座改变时重新计算上限', () => {
  const field = (r: Report, name: string) => r.controls.find(c => c.key === 'actor.' + name)
  for (const [key, trigger, overridden] of [
    ['10000024','perfect','counter'], ['10000044','shieldBurst','targets'],
  ] as const) {
    const {run} = setup(key)
    const auto = run({['actor.'+trigger]:1,['actor.'+overridden]:0})
    const manual = run({['actor.'+trigger]:0,['actor.'+overridden]:3})
    assert.equal(field(auto,overridden),undefined)
    assert.ok(field(manual,overridden))
    const skill = (r:Report) => r.rows.filter(row=>row.group==='skill').map(row=>[row.id,row.expected])
    assert.deepEqual(skill(auto),skill(manual),key)
  }
  for (const c of [4,5,6]) {
    assert.equal(field(setup('10000085',c).run({'actor.ice':3}),'ice')?.value,c===6?3:2)
    assert.equal(!!field(setup('10000078',c).run({'actor.consumed':3}),'light'), c===6)
    assert.equal(!!field(setup('10000107',c).run(),'soul'), c<6)
  }
  const solo = {'actor.duet':0,'actor.assist':0}
  assert.ok(!field(setup('10000150',0).run(solo),'shine'))
  assert.ok(!field(setup('10000150',0).run(solo),'dream'))
  assert.ok(field(setup('10000150',2).run(solo),'shineC1'))
})
