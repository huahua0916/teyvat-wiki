import assert from 'node:assert/strict'
import { test } from 'node:test'
import catalog from '../app/data/catalog.json' with { type: 'json' }
import data from '../app/calculator/data.json' with { type: 'json' }
import { createScene } from '../app/calculator/damage/scene.ts'
import { equipmentRules } from '../app/calculator/damage/equipment.ts'
import { loadoutProfile, newLoadout } from '../app/calculator/loadout.ts'
import { weaponConfigs } from '../app/calculator/damage/config/weapons/index.ts'
import { artifactConfigs } from '../app/calculator/damage/config/artifacts/index.ts'
import { ganyuSets } from '../app/calculator/damage/config/artifacts/ganyu.ts'
import { equipmentHint } from '../app/calculator/damage/equipment/hints.ts'
import { setRules, weaponRules } from '../app/calculator/gear.ts'
import type { Hit } from '../app/calculator/damage/contract.ts'

test('every catalog weapon resolves a rule, valid refinement parameters and the same Ganyu controls', () => {
  const weapons = catalog.entries.filter(entry => entry.kind === 'weapons' && !entry.hidden)
  assert.equal(Object.keys(weaponConfigs).length, weapons.length)
  for (const entry of weapons) {
    const rule = weaponConfigs[Number(entry.id)]!
    assert.equal(rule.name, entry.name)
    assert.equal(rule.weaponType, entry.weaponType)
    assert.ok(rule.apply || rule.proc || rule.inactive, rule.name)
    assert.equal(rule.ranks.length, rule.inactive === 'noPassive' ? 0 : rule.maxRefinement, rule.name)
    if (rule.weaponType === '弓') {
      assert.ok(rule.ganyu?.note, rule.name)
      assert.equal(rule.ganyu, weaponRules[rule.id])
    }
    for (const rank of rule.ranks) {
      assert.ok(rank.description, rule.name)
      assert.ok(rank.values.every(Number.isFinite), rule.name)
      const proc = rule.proc
      if (proc && 'param' in proc) {
        for (const index of [proc.param, proc.cryoParam ?? proc.param]) {
          assert.ok(rank.values[index - 1]! > 0, rule.name)
        }
      }
    }
    for (const [key, hint] of Object.entries(rule.hints ?? {})) {
      assert.equal(equipmentHint('weapon.' + rule.id + '.' + key), hint)
    }
  }
})

test('sets preserve legacy keys and two-piece stats, including non-damage utility', () => {
  assert.equal(Object.keys(artifactConfigs).length, data.sets.length)
  assert.equal(new Set(Object.values(artifactConfigs).map(set => set.catalogId)).size, data.sets.length)
  for (const set of data.sets) {
    const rule = artifactConfigs[set.id]!
    assert.equal(rule.name, set.name)
    assert.equal(rule.catalogId, set.catalogId)
    assert.equal(rule.ganyu, setRules[rule.id])
    assert.ok(rule.ganyu.note, set.name)
    if (set.two && set.id !== '15037') assert.ok(rule.stat || rule.other || rule.twoBonus || rule.applyTwo, set.name)
    const panel = ganyuSets[set.id]?.panel
    if (panel) assert.deepEqual(panel, rule.stat)
    for (const [key, hint] of Object.entries(rule.hints ?? {})) {
      assert.equal(equipmentHint('artifact.' + rule.id + '.' + key), hint)
    }
  }
})

test('non-pilot presets check the wearer before showing special weapon and set controls', () => {
  function controls(id: string, weapon: number) {
    const profile = loadoutProfile(id, 'calculator')
    const build = newLoadout(profile)
    build.weaponId = weapon
    for (const piece of build.artifacts.slice(0, 4)) piece.set = '15049'
    const scene = createScene()
    scene.fullBuffs = true
    scene.values['weapon.14523.light'] = 1
    return equipmentRules(profile, build, scene).rules.controls.map(control => control.key)
  }
  assert.ok(controls('10000029', 14523).includes('weapon.14523.hex'))
  assert.ok(!controls('10000014', 14523).includes('weapon.14523.hex'))
  assert.ok(controls('10000002', 11406).includes('artifact.15049.spark'))
  assert.ok(!controls('10000014', 14523).includes('artifact.15049.spark'))
})

function trial(key: string, weaponId: number, set = 'none') {
  const profile = loadoutProfile(key, 'calculator')
  const build = newLoadout(profile)
  build.weaponId = weaponId
  for (const piece of build.artifacts.slice(0, 4)) piece.set = set
  const scene = createScene({ partyElements: ['水'], partyTraits: { moon: 2 } })
  scene.fullBuffs = true
  return (values: Record<string, number> = {}, refinement = 1) =>
    equipmentRules(profile, { ...build, refinement }, { ...scene, values })
}

const close = (n: number, expected: number) => assert.ok(Math.abs(n - expected) < 1e-9, n + ' ≠ ' + expected)

test('Lunar weapon Moon Sign is independent of the set and actual party', () => {
  const run = trial('10000120', 13433, '15041')
  const asSaved = run()
  assert.equal(asSaved.rules.controls.find(c => c.key === 'weapon.13433.moon')?.value, 1)
  close(asSaved.rules.reactionBonus.lunarCharged!, .12 + .1)
  close(run({ 'weapon.13433.moon': 2 }).rules.reactionBonus.lunarCharged!, .24 + .1)
  close(run({ 'artifact.15041.lunar': 0 }).rules.reactionBonus.lunarCharged!, .12)
  const bloom = trial('10000119', 14433, '15028')
  close(bloom({ 'artifact.15028.layers': 4, 'weapon.14433.moon': 2 }).rules.reactionBonus.lunarBloom!, .24 + .2)
  const shield = trial('10000116', 13515, '15005')
  close(shield().rules.reactionBonus.lunarCharged!, .4 + .2)
  close(shield({ 'weapon.13515.shield': 0 }).rules.reactionBonus.lunarCharged!, .2)
})

test('Lunar weapon and set scopes respect field exit, reaction type and rank parameter order', () => {
  const run = trial('10000126', 11519, '15043')
  assert.equal(run().rules.controls.find(c => c.key === 'artifact.15043.moon')?.value, 2)
  close(run().rules.reactionBonus.lunarCrystallize!, .64)
  close(run({ backstage: 1 }).rules.reactionBonus.lunarCrystallize!, .64 + .6)
  close(run({ 'party.moon': 1, 'artifact.15043.recent': 1 }).rules.reactionBonus.lunarCrystallize!, .64 + .6)
  close(run({ 'artifact.15043.moon': 1, 'artifact.15043.recent': 1 }).rules.reactionBonus.lunarCrystallize!, .64 + .2)
  close(run({ 'artifact.15043.moon': 0, backstage: 1 }).rules.reactionBonus.lunarCrystallize!, .64 + .2)
  const other = trial('10000046', 13501, '15043')({ backstage: 1 })
  assert.ok(!other.rules.controls.some(c => c.key.startsWith('artifact.15043.')))
  const nocturne = trial('10000125', 14522)
  const normal: Hit = { id: 'n', kind: 'normal', group: 'normal', label: '普攻', terms: [], element: 'hydro' }
  for (const [rank, hp, cd] of [[1,.24,.6], [5,.4,1.4]] as const) {
    const gear = nocturne({}, rank)
    close(gear.weaponSource.bonuses.hpPct!, hp)
    assert.equal(gear.modifiers(normal, gear.panel).length, 0)
    const lunar = { ...normal, kind: 'extra' as const, lunar: 'lunarBloom' as const }
    close(gear.modifiers(lunar, gear.panel)[0]!.cd!, cd)
    assert.equal(nocturne({ 'weapon.14522.lunar': 0 }, rank).modifiers(lunar, gear.panel).length, 0)
  }
})

test('Stellar modifiers use the traveler element key and only apply to matching reaction damage', () => {
  const ice = trial('10000005-冰', 11436, '15048')()
  const wind = trial('10000005-风', 11436, '15048')()
  assert.equal(wind.rules.reactionBonus.starSuperconduct, undefined)
  assert.ok(!wind.rules.controls.some(c => c.key === 'weapon.11436.star'))
  close(ice.rules.reactionBonus.starSuperconduct!, .16 + .50)
  close(ice.rules.reactionBonus.starSwirl!, .16 + .50)
  const swirl = trial('10000143', 11522, '15047')
  close(swirl().rules.reactionBonus.starSwirl!, .36 + .4)
  close(swirl({ backstage: 1 }).rules.reactionBonus.starSwirl!, .4)
  const active = trial('10000147', 12517, '15046')
  close(active({ 'weapon.12517.oath': 2 }).rules.reactionBonus.starSuperconduct!, .4 + .4)
  close(active({ 'weapon.12517.oath': 2, backstage: 1 }).rules.reactionBonus.starSuperconduct!, .4)
  const gear = trial('10000149', 15517, '15049')()
  const hit: Hit = { id: 'test', kind: 'extra', group: 'skill', label: '冰伤', element: 'cryo', terms: [] }
  const sum = (h: Hit, key: 'cr' | 'cd') => gear.modifiers(h, gear.panel).reduce((n,m) => n + (m[key] ?? 0),0)
  close(sum(hit,'cr'), .2)
  close(sum(hit,'cd'), 0)
  close(sum({ ...hit, stellar: 'starSwirl' },'cr'), .4)
  close(sum({ ...hit, stellar: 'starSwirl' },'cd'), .4)
})
