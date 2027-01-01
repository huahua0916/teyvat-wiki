import assert from 'node:assert/strict'
import test from 'node:test'
import { defaultBuild } from '../app/calculator/engine.ts'
import { loadoutProfile, newLoadout } from '../app/calculator/loadout.ts'
import { artifactGroups } from '../app/calculator/damage/config/artifacts/groups.ts'
import { artifactBenefitLines, artifactBenefitText, artifactPassiveLines } from '../app/calculator/damage/config/artifacts/benefits.ts'
import { artifactConfigs } from '../app/calculator/damage/config/artifacts/index.ts'
import { equipmentRules } from '../app/calculator/damage/equipment.ts'
import { createScene } from '../app/calculator/damage/scene.ts'
import { rosterSession } from '../app/calculator/damage/single.js'
import { comparisonBuffControls, equipmentKeys, equipmentParty } from '../app/calculator/ganyu/combat.js'
import { damageSetup } from '../app/calculator/ganyu/damage-report.ts'
import { changes, createConfig, evaluate, restoreSection, updateConfig } from '../app/calculator/ganyu/single-report.js'

function setTrial(id: string, values: Record<string, number>, key = '10000123') {
  const profile = loadoutProfile(key, 'calculator')
  const build = newLoadout(profile)
  for (const piece of build.artifacts.slice(0, 4)) piece.set = id
  const scene = createScene({ a:build })
  for (const [k, v] of Object.entries(values)) scene.values['artifact.' + id + '.' + k] = v
  const gear = equipmentRules(profile, build, scene)
  const fields = gear.rules.controls.filter(c => c.group === 'artifact')
  const lines = fields.flatMap(c => artifactBenefitLines(c, gear.panel))
  return { ...gear, fields, lines }
}

test('逐套核对条件说明、可见收益与数值范围，甘雨和通用页均不显示无效数字', () => {
  const owners: Record<string, string> = { 15002:'10000047',15037:'10000107',15038:'10000107',
    15041:'10000120',15042:'10000120',15043:'10000120',15047:'10000150',15048:'10000150',15049:'10000150' }
  for (const { id } of Object.values(artifactConfigs)) {
    const values: Record<string, number> = {}
    for (let level = 0; level <= 3; level++) {
      const { fields, panel, lines } = setTrial(id, values, owners[id])
      for (const field of fields) {
        assert.ok(field.hint, field.key)
        values[field.key.split('.').at(-1)!] = level < 2 ? 1 : field.max
      }
      if (fields.length && level > 0) assert.ok(lines.length, id)
      assert.doesNotMatch([...lines,...artifactPassiveLines(id, panel)].join(''), /NaN|undefined|Infinity/, id)
    }
    const build = { ...defaultBuild(), weaponId:15303 }
    for (const piece of build.artifacts.slice(0, 4)) piece.set = id
    const [set] = comparisonBuffControls(build, equipmentParty({})).filter(g => g.set?.id === id)
    for (const c of set?.items ?? []) {
      assert.ok(c.hint, c.key)
      assert.doesNotMatch(artifactBenefitLines(c).join(''), /NaN|undefined|Infinity/, c.key)
    }
  }
})

test('辰砂、苍白、水仙和花海按阶梯计算当前值、满层值与缺口', () => {
  assert.deepEqual(setTrial('15023',{burst:1,layers:2}).lines, ['当前攻击力 +28% / 48%', '距满增益还差 2 次生命降低'])
  assert.deepEqual(setTrial('15018',{layers:1}).lines, ['当前攻击力 +9% / 18%', '额外物伤 +0% / 25%', '距满增益还差 1 层'])
  assert.deepEqual(setTrial('15029',{layers:2}).lines, ['当前攻击力 +16% / 25%', '水伤 +9% / 15%', '距满增益还差 1 层'])
  assert.deepEqual(setTrial('15030',{layers:0}).lines, ['当前战技和爆发伤害 +10% / 50%', '距满增益还差 5 层'])
  assert.deepEqual(setTrial('15030',{layers:9}).lines, ['当前战技和爆发伤害 +50% / 50%（已满）'])
  const lunar = setTrial('15028',{layers:2},'10000119')
  assert.ok(Math.abs(lunar.rules.reactionBonus.lunarBloom! - .15) < 1e-8)
  assert.deepEqual(lunar.lines, ['当前绽放、超绽放和烈绽放伤害 +60% / 80%', '月绽放伤害 +15% / 20%', '距满增益还差 2 层'])
})

test('治疗量和攻击力换算只显示本次附加值，绝缘按充能封顶', () => {
  const clam = setTrial('15022', {heal:10000})
  assert.equal(clam.rules.hits.find(h => h.id === 'artifact.15022')!.terms[0]!.ratio,9000)
  assert.deepEqual(clam.lines,['当前记录治疗量 10,000 / 30,000','泡沫基础伤害 9,000 / 27,000','距满增益还差 20,000 点治疗量'])
  assert.deepEqual(setTrial('15033',{heal:16000}).lines,['当前记录治疗量 15,000 / 15,000','本次伤害附加值 +1,200 / 1,200（已满）'])
  const echo = setTrial('15024',{echo:1})
  assert.deepEqual(artifactBenefitLines(echo.fields[0]!,{atk:2000}),['当前攻击力 2,000','本次普攻附加值 +1,400'])
  assert.deepEqual(artifactPassiveLines('emblem',{er:2}),['当前元素充能效率 200% / 300%','元素爆发伤害 +50% / 75%','距满增益还差 100% 元素充能效率'])
  assert.deepEqual(artifactPassiveLines('emblem',{er:3.5}),['当前元素充能效率 350% / 300%','元素爆发伤害 +75% / 75%（已满）'])
  for (const weaponId of [15502,15303]) {
    const build = { ...defaultBuild(), weaponId, equipmentBuffs:{clamHeal:10000} }
    for (const piece of build.artifacts.slice(0,4)) piece.set = '15022'
    const [set] = evaluate(createConfig(build, damageSetup({a:build})),build).suits
    assert.deepEqual(artifactBenefitLines(set.items[0]),weaponId === 15303 ? clam.lines : [])
  }
})

test('独立目标减抗与夜魂触发逐项给收益，肇史之遗正确标注冰伤星烁暴击率', () => {
  const vv = setTrial('15002',{pyro:1,cryo:1,hydro:0,electro:0},'10000047')
  assert.deepEqual(vv.lines,['当前敌人火抗 −40%','当前敌人冰抗 −40%'])
  const codex = setTrial('15038',{night:1,spent:1},'10000107')
  assert.deepEqual(codex.lines,['当前伤害 +15%','当前暴击率 +40%'])
  const scroll = setTrial('15037',{night:1,reaction:0,other:1},'10000107')
  assert.deepEqual(scroll.lines,['当前冰伤 +28% · 火伤 +28%'])
  const spark = setTrial('15049',{spark:1},'10000150')
  assert.match(spark.fields[0]!.hint!,/星烁伤害的暴击率/)
  assert.deepEqual(spark.lines,['当前冰伤暴击率 +20% · 冰伤星烁暴击率 +40%'])
})

test('分组底部只显示本次四件套收益，不把两件套、其他装备和不适用的反应算进去', () => {
  for (const [key, id, values, summary] of [
    ['10000026', '15023', {layers:3}, '当前攻击力 +38%'],
    ['10000073', '15026', {same:1, other:2}, '当前攻击力 +14% · 精通 +100'],
    ['10000091', '15034', {crystal:1}, '当前岩伤 +50%'],
    ['10000091', '15034', {crystal:0}, '当前岩伤 +20%'],
    ['10000114', '15040', {normal:1, burst:0}, '当前普攻伤害 +60% · 爆发伤害 +0%'],
    ['10000114', '15040', {normal:0, burst:1}, '当前普攻伤害 +0% · 爆发伤害 +60%'],
    ['10000120', '15041', {moon:2, lunar:1}, '当前暴击率 +30% · 月曜反应伤害 +10%'],
    ['10000120', '15042', {moon:1, elemental:1}, '当前精通 +60 · 月曜反应伤害 +10%'],
    ['10000120', '15042', {moon:1, elemental:0}, '当前精通 +0 · 月曜反应伤害 +0%'],
    ['10000046', '15041', {moon:1, lunar:1}, '当前暴击率 +15%'],
    ['10000123', '15044', {witch:1}, '当前攻击力 +25% · 暴击率 +20%'],
    ['10000046', '15044', {}, '当前攻击力 +25%'],
    ['10000123', '15045', {hex:1}, '当前火伤 +40%'],
    ['10000123', '15045', {skill:0, hex:1}, '当前火伤 +0%'],
  ] as const) {
    const profile = loadoutProfile(key, 'calculator')
    const session = rosterSession(profile)
    const build = newLoadout(profile)
    for (const piece of build.artifacts.slice(0, 4)) piece.set = id
    const scene = createScene({ a: build })
    for (const [k, v] of Object.entries(values)) scene.values['artifact.' + id + '.' + k] = v
    const run = () => session.evaluate(session.createConfig(build, scene), build).suits[0].items
    const [main, ...children] = run()
    assert.equal(artifactBenefitText(main.gains), summary, id)
    assert.ok(children.every(c => !c.gains))
    scene.values[main.key] = 0
    assert.equal(artifactBenefitText(run()[0].gains), '')
  }
})

test('甘雨辰砂与深廊沿用原有存档含义，月兆直接使用已有提示', () => {
  for (const [id, equipmentBuffs, summary] of [
    ['15023', {vermillion:1, vermillionStacks:2}, '当前攻击力 +28%'],
    ['15040', {finaleZero:1, finaleNormal:0, finaleBurst:1}, '当前普攻伤害 +0% · 爆发伤害 +60%'],
    ['15041', {ptMoonCritLevel:1, ptMoonCrit:1}, '初辉 · 暴击率 +15%'],
    ['15042', {ptMoonEMLevel:2, ptMoonEM:1}, '满辉 · 精通 +120'],
  ] as const) {
    const build = { ...defaultBuild(), equipmentBuffs }
    for (const piece of build.artifacts.slice(0, 4)) piece.set = id
    const [set] = evaluate(createConfig(build, damageSetup({ a:build })), build).suits
    assert.deepEqual([set.note, artifactBenefitText(set.items[0].gains)].filter(Boolean), [summary])
  }
})

test('圣遗物单套与对比共用条件，关闭主项隐藏所有下级，重开保留原值', () => {
  const profile = loadoutProfile('10000123', 'calculator')
  const session = rosterSession(profile)
  for (const [id, parent, children] of [
    ['15023', 'burst', { layers: 3 }],
    ['15026', 'reaction', { same: 1, other: 2 }],
    ['15034', 'skill', { crystal: 1 }],
    ['15040', 'empty', { normal: 1, burst: 0 }],
    ['15041', 'moon', { lunar: 0 }],
    ['15042', 'moon', { elemental: 0 }],
    ['15044', 'hit', { witch: 0 }],
    ['15045', 'witch', { skill: 1, hex: 0 }],
  ] as const) {
    const build = newLoadout(profile)
    for (const piece of build.artifacts.slice(0, 4)) piece.set = id
    const prefix = 'artifact.' + id + '.'
    const main = prefix + parent
    const initial = session.createConfig(build, createScene({ a: build }))
    const edit = (base: typeof initial, key: string, value: number) => session.updateConfig(base, 'equipment', key, value, build)
    let active = edit(initial, main, parent === 'moon' ? 2 : 1)
    for (const [key, value] of Object.entries(children)) {
      const parentKey = id === '15045' && key === 'hex' ? prefix + 'skill' : main
      assert.equal(artifactGroups[prefix + key]?.parent, parentKey)
      active = edit(active, prefix + key, value)
    }
    const off = edit(active, main, 0)
    const hidden = session.evaluate(off, build)
    const restored = session.evaluate(edit(off, main, active.scene.values[main]), build)
    assert.deepEqual(hidden.suits[0].items.map(c => c.key), [main])
    assert.deepEqual(hidden.panel, session.evaluate(edit(initial, main, 0), build).panel)
    for (const [key, value] of Object.entries(children)) {
      assert.equal(hidden.controls.some(c => c.key === prefix + key), false)
      assert.equal(restored.ev[prefix + key], value)
    }
    if (id === '15045') {
      const middle = session.evaluate(edit(active, prefix + 'skill', 0), build)
      assert.deepEqual(middle.suits[0].items.map(c => c.key), [main, prefix + 'skill'])
    }
  }
})

test('甘雨保留旧存档键，单套和对比同步隐藏子项，还原时覆盖之前隐藏的值', () => {
  for (const [id, parent, child, before, after] of [
    ['15023', 'vermillion', 'vermillionStacks', 1, 3],
    ['15026', 'ptGilded', 'ptGildedSame', 1, 2],
    ['15026', 'ptGilded', 'ptGildedOther', 2, 1],
    ['15040', 'finaleZero', 'finaleNormal', 1, 0],
    ['15040', 'finaleZero', 'finaleBurst', 0, 1],
    ['15041', 'ptMoonCritLevel', 'ptMoonCrit', 0, 1],
    ['15042', 'ptMoonEMLevel', 'ptMoonEM', 1, 0],
  ] as const) {
    assert.equal(artifactGroups[child]?.parent, parent)
    const build = { ...defaultBuild(), equipmentBuffs: { [parent]: 0, [child]: before } }
    for (const piece of build.artifacts.slice(0, 4)) piece.set = id
    const baseline = createConfig(build, damageSetup({ a: build }))
    const on = updateConfig(baseline, 'equipment', parent, 1)
    const edited = updateConfig(on, 'equipment', child, after)
    const off = updateConfig(edited, 'equipment', parent, 0)
    const current = evaluate(off, build)
    const previous = evaluate(baseline, build)
    assert.deepEqual(current.suits[0].items.map(c => c.key), [parent])
    assert.deepEqual(current.r.panel, previous.r.panel)
    assert.equal(changes(off, baseline, baseline, current, previous).artifact, false)
    const comparison = comparisonBuffControls({ ...build, equipmentBuffs: off.equipment }, equipmentParty({}))
    const group = comparison.find(g => g.set?.id === id)!
    assert.deepEqual(group.items.map(c => c.key), [parent])
    assert.ok(equipmentKeys(group.items).has(child))
    const reopen = config => evaluate(updateConfig(config, 'equipment', parent, 1), build).ev[child]
    assert.equal(reopen(off), after)
    assert.equal(reopen(restoreSection('artifact', off, baseline, baseline, current, previous)), before)
  }
})

test('甘雨的武器和圣遗物月兆分别记忆，隐藏时不会单独触发配装对比', () => {
  const build = { ...defaultBuild(), weaponId: 15433, equipmentBuffs: { snare: 0, netMoon: 1, ptMoonEMLevel: 1 } }
  for (const piece of build.artifacts.slice(0, 4)) piece.set = '15042'
  const initial = createConfig(build, damageSetup({ a: build }))
  const edited = updateConfig(initial, 'stacks', 'netMoon', 2)
  const current = evaluate(edited, build)
  const previous = evaluate(initial, build)
  assert.equal(changes(edited, initial, initial, current, previous).weapon, false)
  assert.equal(current.r.panel.em, previous.r.panel.em)
  assert.equal(current.ev.ptMoonEMLevel, 1)
  assert.equal(restoreSection('weapon', edited, initial, initial, current, previous).stacks.netMoon, 1)
})
