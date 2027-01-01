import assert from 'node:assert/strict'
import { test } from 'node:test'
import { loadoutProfile, newLoadout } from '../app/calculator/loadout.ts'
import { createScene } from '../app/calculator/damage/scene.ts'
import { equipmentRules } from '../app/calculator/damage/equipment.ts'

function setup(key: string, set: string) {
  const profile = loadoutProfile(key, 'calculator')
  const build = newLoadout(profile)
  for (const piece of build.artifacts.slice(0, 4)) piece.set = set
  const scene = createScene({ a: build })
  const run = () => equipmentRules(profile, build, scene)
  const control = (name: string) => run().rules.controls.find(c => c.key === 'artifact.' + set + '.' + name)?.value
  return { build, scene, run, control }
}

test('representative defaults respect explicit saved values, scene overrides and neutral formula checks', () => {
  for (const id of ['noblesse', 'shimenawa', '15017']) {
    const { control, scene, build } = setup('10000016', id)
    assert.equal(control('active'), 1)
    build.panelConditions = { [id]: 0 }
    assert.equal(control('active'), 0)
    scene.values['artifact.' + id + '.active'] = 1
    assert.equal(control('active'), 1)
    assert.deepEqual(build.panelConditions, { [id]: 0 })
  }
  const { control, build, scene } = setup('10000016', '15006')
  assert.equal(control('layers'), 3)
  build.panelConditions = { 15006: 1 }
  assert.equal(control('layers'), 1)
  scene.values['artifact.15006.layers'] = 0
  assert.equal(control('layers'), 0)
  delete scene.values['artifact.15006.layers']
  delete build.panelConditions
  scene.fullBuffs = false
  assert.equal(control('layers'), 0)
  for (const key of ['10000002', '10000037']) {
    const other = setup(key, '15006')
    other.scene.fullBuffs = true
    assert.equal(other.control('layers'), key === '10000037' ? 0 : 1)
  }
})

test('Crimson Witch counts casts and Pale Flame counts separate hits within the applicable window', () => {
  for (const [id, casts, hits] of [
    ['10000016', 3, 2], ['10000046', 1, 2], ['10000052', 1, 2], ['10000034', 1, 1],
    ['10000060', 1, 1], ['10000047', 2, 1], ['10000073', 2, 2],
  ] as const) {
    assert.equal(setup(id, '15006').control('layers'), casts, id)
    assert.equal(setup(id, '15018').control('layers'), hits, id)
  }
  const yelan = setup('10000060', '15006')
  yelan.build.constellation = 1
  assert.equal(yelan.control('layers'), 2)
  const kazuha = setup('10000047', '15018')
  kazuha.scene.values['actor.hold'] = 0
  assert.equal(kazuha.control('layers'), 2)
  kazuha.scene.values['actor.hold'] = 1
  assert.equal(kazuha.control('layers'), 1)
  kazuha.build.constellation = 1
  assert.equal(kazuha.control('layers'), 2)
})

test('Berserker owns its threshold switch and legacy HP still uses a strict comparison', () => {
  const { control, run, scene } = setup('10000046', '10005')
  const full = run().panel.cr
  assert.equal(control('low'), 1)
  scene.values['actor.hp'] = 70
  assert.equal(control('low'), 0)
  assert.ok(Math.abs(full - run().panel.cr - .24) < 1e-9)
  scene.values['actor.hp'] = 69
  assert.equal(control('low'), 1)
  scene.values['artifact.10005.low'] = 0
  assert.equal(control('low'), 0)
  scene.values = { 'actor.low': 0 }
  assert.equal(control('low'), 1)
})

test('Cryo-only crit is offered when Kazuha selects a Cryo conversion', () => {
  assert.equal(setup('10000034', '15049').control('spark'), undefined)
  const { scene, control } = setup('10000047', '15049')
  assert.equal(control('spark'), undefined)
  scene.values['actor.skillElement'] = 4
  assert.equal(control('spark'), 1)
  scene.values['artifact.15049.spark'] = 0
  assert.equal(control('spark'), 0)
})

test('routine actions and per-hit grants start active, without assuming kills, recent swaps or bubble damage', () => {
  for (const [id, key] of [
    ['10006', 'skill'], ['15016', 'skill'], ['15023', 'burst'], ['15025', 'hit'],
    ['15024', 'echo'], ['15027', 'charged'], ['15033', 'wave'], ['15034', 'skill'], ['15044', 'hit'],
  ] as const) {
    const { scene, control } = setup('10000034', id)
    assert.equal(control(key), 1, id)
    scene.values['artifact.' + id + '.' + key] = 0
    assert.equal(control(key), 0, id)
  }
  for (const [id, key] of [
    ['15008', 'kill'], ['15014', 'element'], ['15022', 'heal'], ['15023', 'layers'],
    ['15030', 'layers'], ['15031', 'layers'], ['15032', 'recent'], ['15034', 'crystal'],
    ['15035', 'layers'], ['15040', 'empty'], ['15047', 'starSwirl'], ['15048', 'star'],
  ] as const) assert.equal(setup('10000034', id).control(key), 0, id)
  assert.equal(setup('10000034', '15033').control('heal'), 15000)
  assert.equal(setup('10000034', '15021').control('layers'), 4)
  const husk = setup('10000060', '15021')
  assert.equal(husk.control('layers'), 0)
  husk.scene.values.backstage = 1
  assert.equal(husk.control('layers'), 4)
  assert.equal(setup('10000060', '15029').control('layers'), 3)
  assert.equal(setup('10000047', '15039').control('layers'), 5)
  const hunter = setup('10000046', '15031')
  assert.equal(hunter.control('layers'), 1)
  hunter.scene.values['actor.paramita'] = 0
  assert.equal(hunter.control('layers'), 0)
})

test('饰金之梦默认已触发，空队和满队均不预填同元素、异元素队友', () => {
  const { scene, control } = setup('10000073', '15026')
  const values = () => [control('reaction'), control('same'), control('other')]
  assert.deepEqual(values(), [1, 0, 0])
  scene.partyElements = ['草', '雷', '水']
  assert.deepEqual(values(), [1, 0, 0])
  scene.aura = 'quicken'
  assert.deepEqual(values(), [1, 0, 0])
  scene.values['artifact.15026.reaction'] = 0
  assert.equal(control('reaction'), 0)
  scene.values = {}
  scene.fullBuffs = false
  assert.equal(control('reaction'), 0)
})

test('reaction preparation respects the target and selected prior Swirls', () => {
  const flower = setup('10000052', '15028')
  assert.equal(flower.control('layers'), 0)
  flower.scene.aura = 'dendro_core'
  assert.equal(flower.control('layers'), 4)
  const vv = setup('10000047', '15002')
  vv.scene.values = { 'actor.burstElement': 2, 'actor.swirl.hydro': 1, 'actor.swirl.pyro': 1 }
  assert.deepEqual(vv.run().rules.shred, { hydro: .4 })
  vv.scene.values['artifact.15002.hydro'] = 0
  assert.deepEqual(vv.run().rules.shred, {})
  const scroll = setup('10000046', '15037')
  assert.equal(scroll.control('reaction'), 0)
  scroll.scene.aura = 'hydro'
  assert.equal(scroll.control('reaction'), 1)
  assert.equal(scroll.run().panel.hydro, .12)
})
