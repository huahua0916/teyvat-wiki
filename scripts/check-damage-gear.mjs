// node --experimental-strip-types scripts/check-damage-gear.mjs
// Ganyu's dedicated gear engine is covered in calculator.test.ts. Exercise
// all other wearers twice, allowing the first pass to reveal nested inputs.
import assert from 'node:assert/strict'
import { loadoutProfile, loadoutCharacters, newLoadout } from '../app/calculator/loadout.ts'
import { artifactConfigs, weaponConfigs } from '../app/calculator/damage/config/index.ts'
import { equipmentRules } from '../app/calculator/damage/equipment.ts'
import { evaluate } from '../app/calculator/damage/evaluate.ts'
import { createScene } from '../app/calculator/damage/scene.ts'
import { artifactBenefitLines, artifactPassiveLines } from '../app/calculator/damage/config/artifacts/benefits.ts'
import { weaponLayout } from '../app/calculator/damage/weapon-view.ts'

const seen = new Set()
const manual = new Set()
const sets = Object.values(artifactConfigs).filter(set => set.four && set.slots.length >= 4)
let wearers = 0, runs = 0, layouts = 0
for (const { key } of loadoutCharacters) {
  const profile = loadoutProfile(key, 'calculator')
  if (profile.avatarKey === 'ganyu') continue
  wearers++
  const build = newLoadout(profile)
  build.constellation = 6
  function check(set) {
    const weapon = profile.weaponById.get(build.weaponId)
    const scene = createScene({ a: build, partyElements: ['雷','草','水'], partyTraits: { witch: 1, moon: 2 } })
    scene.fullBuffs = true
    scene.aura = 'hydro'
    const original = JSON.stringify(build)
    for (const mode of ['预设','上限']) {
      const label = [key, weapon.name, set?.name ?? '散件', mode].join(' / ')
      const gear = equipmentRules(profile, build, scene)
      const fields = new Set()
      const overrides = {}
      for (const c of gear.rules.controls) {
        if (c.group !== 'weapon' && c.group !== 'artifact') continue
        const source = label + ' / ' + c.key
        assert.ok(!fields.has(c.key), '重复条件 ' + source)
        fields.add(c.key)
        assert.ok(Number.isFinite(c.value) && c.value >= (c.min ?? 0) && c.value <= c.max, '条件越界 ' + source)
        if (!c.choices && c.max === 1 && !c.min) {
          assert.ok(c.hint?.trim() && c.hint !== c.label, '缺少开关说明 ' + source)
        }
        if (c.manual) manual.add(weapon.id)
        overrides[c.key] = c.max
      }
      assert.ok(Object.values(gear.panel).every(Number.isFinite), '面板异常 ' + label)
      assert.ok(Object.values(gear.rules.reactionBonus).every(Number.isFinite), '反应加成异常 ' + label)
      {
        const report = evaluate(profile, build, scene)
        const layout = weaponLayout(weapon, report)
        assert.ok(report.rows.length && report.rows.every(r => Number.isFinite(r.expected)), '伤害异常 ' + label)
        for (const row of report.rows) {
          if (!row.id.startsWith('weapon.') && row.id !== 'artifact.15022') continue
          assert.equal(row.count, 1, '装备追击重复计算 ' + label)
          assert.ok(row.noReaction && !row.details?.reacted && !row.talentRepeat, '装备追击继承技能反应或段数 ' + label)
        }
        assert.equal(new Set(layout.fields.map(f => f.key)).size, layout.fields.length, '重复武器选项 ' + label)
        const rendered = [layout.fixedBasis,layout.fixed,layout.totalBasis,layout.totals,
          ...layout.fields.flatMap(f=>[f.basis,f.benefits]),
          ...report.controls.filter(c=>c.group==='artifact').map(c=>artifactBenefitLines(c,report.panel)),
          ...artifactPassiveLines(set?.id,report.panel)]
        for (const text of rendered.flat(Infinity)) {
          assert.ok(typeof text === 'string' && text.trim() && !/NaN|Infinity|undefined|\[object /.test(text),'收益格式异常 '+label+' '+text)
        }
        layouts++
      }
      assert.equal(JSON.stringify(build), original, '试算修改了存档 ' + label)
      Object.assign(scene.values, overrides)
      runs++
    }
  }
  for (const weapon of profile.weapons) {
    build.weaponId = weapon.id
    build.weaponLevel = weapon.rarity <= 2 ? 70 : 90
    build.weaponAscension = weapon.maxAscension
    build.refinement = weapon.maxRefinement
    seen.add(weapon.id)
    check()
  }
  // Keep one compatible weapon fixed while testing each four-piece rule.
  for (const set of sets) {
    for (const piece of build.artifacts.slice(0,4)) piece.set = set.id
    check(set)
  }
}
assert.equal(seen.size, Object.keys(weaponConfigs).length)
assert.deepEqual(manual, new Set(Object.values(weaponConfigs).filter(w => w.party).map(w => w.id)))
console.log({ wearers, weapons: seen.size, independentPartyControls: manual.size, fourPieceSets: sets.length, runs, layouts })
