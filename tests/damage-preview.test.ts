import { test } from 'node:test'
import assert from 'node:assert/strict'
import { artifactMainValue, planRolls, resolveRoll } from '../app/domain/artifact-rolls.ts'
import { defaultEnemy, isStoredBuild, setCounts, sets } from '../app/calculator/engine.ts'
import { loadoutProfile } from '../app/calculator/loadout.ts'
import { damageBuild, damageSetup } from '../app/calculator/ganyu/damage-report.ts'
import * as ganyu from '../app/calculator/ganyu/single-report.js'
import { createScene, pilotKeys } from '../app/calculator/damage/scene.ts'
import { evaluate } from '../app/calculator/damage/evaluate.ts'
import { previewBuilds } from './fixtures/damage-pilots.ts'

const examples = [
  ['10000037', '阿莫斯之弓', 'wanderer', 'bloom'],
  ['10000016', '狼的末路', '15006', 'skill.3'],
  ['10000060', '若水', 'emblem', 'burst.2'],
  ['10000034', '赤角石溃杵', '15021', 'normal.1'],
  ['10000073', '千夜浮梦', '15025', 'skill.3'],
  ['10000052', '薙草之稻光', 'emblem', 'burst.1'],
  ['10000047', '苍古自由之誓', '15002', 'skill.midare'],
  ['10000046', '护摩之杖', '15006', 'normal.8'],
] as const

test('preview pairs cover the eight pilots only and share legal, fully upgraded artifacts', () => {
  assert.deepEqual(examples.map(([id]) => id), pilotKeys)
  assert.deepEqual(previewBuilds('10000002'), [])
  assert.deepEqual(previewBuilds('missing'), [])
  for (const [key, signature, set] of examples) {
    const profile = loadoutProfile(key, 'calculator')
    const builds = previewBuilds(key)
    assert.equal(builds.length, 2)
    assert.equal(builds[0]!.name, signature)
    assert.deepEqual({ ...builds[0], name: '', weaponId: 0 }, { ...builds[1], name: '', weaponId: 0 })
    for (const [index, build] of builds.entries()) {
      assert.ok(isStoredBuild(build, profile), key)
      const weapon = profile.weaponById.get(build.weaponId)!
      assert.equal(weapon.rarity, index ? 4 : 5)
      assert.equal(build.name, weapon.name)
      assert.deepEqual([build.level, build.weaponLevel, build.constellation, build.refinement], [90, 90, 0, 1])
      assert.deepEqual(build.talents, { normal: 10, skill: 10, burst: 10 })
      assert.equal(setCounts(build)[set], 4)
      for (const piece of build.artifacts) {
        assert.equal(sets.find(s => s.id === piece.set)?.rarity, 5)
        assert.deepEqual([piece.rarity, piece.level, piece.source], [5, 20, undefined])
        assert.equal(piece.main.value, artifactMainValue(5, 20, piece.main.stat))
        const counts = piece.subs.map(s => resolveRoll(5, 20, s.stat, s.value)?.counts ?? [])
        assert.ok(planRolls(5, 20, counts).valid, key + ' · ' + piece.main.stat)
      }
    }
  }
})

test('editing one preview cannot mutate its comparison or any later preview', () => {
  for (const key of pilotKeys) {
    const pair = previewBuilds(key)
    const original = structuredClone(pair)
    const first = pair[0]!
    first.talents.skill = 1
    first.artifacts[0]!.main.value = 1
    first.artifacts[1]!.subs[0]!.value = 0
    first.conditions.current.a4 = true
    assert.deepEqual(pair[1], original[1])
    assert.deepEqual(previewBuilds(key), original)
  }
})

test('each preview changes a representative hit when switching weapons in the damage calculator', () => {
  for (const [key, , , hit] of examples) {
    const profile = loadoutProfile(key, 'calculator')
    const expected = previewBuilds(key).map(source => {
      const build = damageBuild(source, profile)
      assert.ok(build, key)
      const rows = profile.avatarKey === 'ganyu'
        ? ganyu.evaluate(ganyu.createConfig(build, damageSetup({ a: build, enemy: defaultEnemy() })), build).r.rows
        : evaluate(profile, build, createScene({ a: build })).rows
      const value = rows.find(row => row.id === hit)?.expected
      assert.ok(value && Number.isFinite(value) && value > 0, source.name)
      return Math.round(value)
    })
    assert.notEqual(expected[0], expected[1], key + ' · ' + hit)
  }
})
