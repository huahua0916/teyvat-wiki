import assert from 'node:assert/strict'
import { test } from 'node:test'
import { defaultEnemy } from '../app/calculator/engine.ts'
import { loadoutProfile, newLoadout } from '../app/calculator/loadout.ts'
import { evaluate } from '../app/calculator/damage/evaluate.ts'
import { createScene } from '../app/calculator/damage/scene.ts'
import { weaponLayout } from '../app/calculator/damage/weapon-view.ts'
import { weaponGroups } from '../app/calculator/damage/config/weapons/groups.ts'
import { damageSetup } from '../app/calculator/ganyu/damage-report.ts'
import { changes, createConfig, evaluate as evaluateGanyu, updateConfig } from '../app/calculator/ganyu/single-report.js'
import { passiveLayout } from '../app/calculator/ganyu/damage-weapon.js'
import { weaponById } from '../app/calculator/ganyu/combat.js'

const wearers: Record<number, string> = {
  11433: '10000123', 11435: '10000123', 11437: '10000005-冰', 11517: '10000114', 11518: '10000123',
  12433: '10000106', 12514: '10000106', 12515: '10000106', 14430: '10000136', 14523: '10000029', 14524: '10000140',
  14525: '10000136', 15415: '10000031', 15433: '10000031', 15513: '10000060', 15515: '10000022',
}

test('武器附属条件跟随当前配装显隐，关掉时没有加成，重新开启时保留试算值', () => {
  for (const [key, { parent }] of Object.entries(weaponGroups)) {
    if (!key.startsWith('weapon.')) continue
    const weaponId = Number(key.split('.')[1])
    const profile = loadoutProfile(wearers[weaponId]!, 'calculator')
    const build = { ...newLoadout(profile), weaponId }
    const weapon = profile.weaponById.get(weaponId)!
    const scene = createScene({ a: build, partyElements: ['水', '水', '雷'] })
    const child = key.endsWith('.progress') ? 42 : key.endsWith('.layers') || key.endsWith('.moon') ? 2 : 1
    const active = weaponId === 15513 ? 0 : 1
    const inactive = weaponId === 15513 ? 3 : 0
    scene.values[key] = child
    const run = (v: number, override = child) => {
      const report = evaluate(profile, build, { ...scene, values: { ...scene.values, [parent]: v, [key]: override } })
      const fields = weaponLayout(weapon, report).fields
      assert.deepEqual(fields.map(c => c.key), report.controls.filter(c => c.group === 'weapon').map(c => c.key))
      assert.ok(fields.some(c => c.key === parent), parent)
      if (weaponId === 11517) assert.equal(fields.find(c => c.key === parent)?.label, '已施放元素战技')
      return { row: fields.find(c => c.key === key), source: report.weaponSource }
    }
    const enabled = run(active)
    assert.equal(enabled.row?.value, child, key)
    const off = run(inactive), neutral = run(inactive, 0)
    assert.equal(off.row, undefined, key)
    assert.deepEqual(off.source.bonuses, neutral.source.bonuses, key)
    assert.deepEqual(off.source.damage, neutral.source.damage, key)
    assert.equal(scene.values[key], child)
    assert.deepEqual(run(active), enabled, key)
  }
})

test('秘星典谕零层没有星超导增益，灾悔只要任一强化有效就保留共享秘仪', () => {
  const fields = (actor: string, weaponId: number, values: Record<string, number>) => {
    const profile = loadoutProfile(actor, 'calculator')
    const a = { ...newLoadout(profile), weaponId }
    const report = evaluate(profile, a, { ...createScene({ a }), values })
    return report.controls.filter(c => c.group === 'weapon').map(c => c.key.split('.').at(-1))
  }
  assert.deepEqual(fields('10000136', 14525, { 'weapon.14525.layers': 0 }), ['skill', 'layers'])
  for (const normal of [0, 1]) for (const skill of [0, 1]) {
    const shown = fields('10000046', 13517, { 'weapon.13517.normal': normal, 'weapon.13517.skill': skill })
    assert.equal(shown.includes('hex'), !!(normal || skill))
  }
  assert.deepEqual(fields('10000073', 14511, {}), ['same', 'other'])
  assert.deepEqual(fields('10000122', 14521, { 'weapon.14521.skill': 0 }), ['skill', 'lunar'])
})

test('同武器的两套配装各自保留月兆，关闭反应只隐藏本套的月兆', () => {
  const profile = loadoutProfile('10000031', 'calculator')
  const build = (reaction: number, moon: number) => ({
    ...newLoadout(profile), weaponId: 15433, weaponTriggers: { enabled: true, values: { reaction, moon } },
  })
  const a = build(0, 2), b = build(1, 0)
  const scene = createScene({ a, partyElements: ['水', '水', '水'] })
  const moon = (gear: typeof a) => evaluate(profile, gear, scene).controls.find(c => c.key === 'weapon.15433.moon')?.value
  assert.equal(moon(a), undefined)
  assert.equal(moon(b), 0)
  scene.values['weapon.15433.reaction'] = 1
  assert.equal(moon(a), 2)
  assert.equal(moon(b), 0)
  assert.equal(evaluate(profile, a, scene).weaponSource.bonuses.em, 120)
  assert.equal(evaluate(profile, b, scene).weaponSource.bonuses.em, 60)
})

test('甘雨弓类保留原始存档键，单人和对比条件使用同一套显隐规则', () => {
  const profile = loadoutProfile('10000037', 'calculator')
  for (const [weaponId, key, value] of [[15415, 'predator', 2], [15433, 'netMoon', 2], [15511, 'huntArrow', 1], [15515, 'ptHex', 1]] as const) {
    const parent = weaponGroups[key]!.parent
    const a = { ...newLoadout(profile), weaponId, equipmentBuffs: { [parent]: 1, [key]: value } }
    const now = createConfig(a, damageSetup({ a, enemy: defaultEnemy() }))
    const get = (config: typeof now) => {
      const result = passiveLayout(weaponById.get(weaponId), 1, config.stacks, evaluateGanyu(config, a))
      return result.fields.find(field => field.key === key)
    }
    const row = get(now)
    assert.equal(row?.value, value, key)
    const off = updateConfig(now, 'equipment', parent, 0)
    assert.equal(get(off), undefined)
    assert.deepEqual(get(updateConfig(off, 'equipment', parent, 1)), row)
    const other = updateConfig(off, key === 'netMoon' ? 'stacks' : 'equipment', key, 0)
    const diff = changes(off, other, other, evaluateGanyu(off, a), evaluateGanyu(other, a))
    assert.equal(diff.weapon, false, '关闭时不应仅因隐藏字段不同进入武器对比')
  }
  const a = { ...newLoadout(profile), weaponId: 15513, equipmentBuffs: { heartSkill: 1, heartBond: 1, heartGrace: 1 } }
  for (const piece of a.artifacts) piece.set = '10010' // 自身可以触发治疗
  const now = createConfig(a, damageSetup({ a, enemy: defaultEnemy() }))
  for (const heal of [0, 1]) {
    const trial = updateConfig(now, 'equipment', 'heartHeal', heal)
    const { fields } = passiveLayout(weaponById.get(15513), 1, trial.stacks, evaluateGanyu(trial, a))
    assert.equal(fields.some(c => c.key === 'heartGrace'), !heal)
  }
})
