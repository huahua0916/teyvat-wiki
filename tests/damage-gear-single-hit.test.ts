import assert from 'node:assert/strict'
import { test } from 'node:test'
import { defaultBuild } from '../app/calculator/engine.ts'
import { loadoutProfile, newLoadout } from '../app/calculator/loadout.ts'
import { createScene } from '../app/calculator/damage/scene.ts'
import { evaluate } from '../app/calculator/damage/evaluate.ts'
import { weaponLayout } from '../app/calculator/damage/weapon-view.ts'
import { artifactBenefitLines } from '../app/calculator/damage/config/artifacts/benefits.ts'
import { damageSetup } from '../app/calculator/ganyu/damage-report.ts'
import { createConfig, evaluate as evaluateGanyu, updateConfig } from '../app/calculator/ganyu/single-report.js'
import { passiveLayout } from '../app/calculator/ganyu/damage-weapon.js'
import { weaponById } from '../app/calculator/ganyu/combat.js'

test('限定次数的武器附加值以本次开关为准，开启时只加一次，关闭时不显示转化收益', () => {
  for (const [weaponId, id, key, hitId, stat, ratio] of [
    [11415, '10000002', 'spindle', 'skill.1', 'def', .4],
    [11430, '10000002', 'sprint', 'normal.1', 'atk', .16],
    [11512, '10000002', 'leaf', 'normal.1', 'em', 1.2],
    [15511, '10000060', 'hunt', 'normal.5', 'em', 1.6],
  ] as const) {
    const profile = loadoutProfile(id, 'calculator')
    const weapon = profile.weaponById.get(weaponId)!
    const a = { ...newLoadout(profile), weaponId, refinement: 1 }
    const scene = createScene({ a })
    scene.counts[hitId] = 7
    const name = 'weapon.' + weaponId + '.' + key
    for (const active of [1, 0, 1]) {
      const result = evaluate(profile, a, scene, { em: 180 })
      const field = weaponLayout(weapon, result).fields.find(f => f.key === name)!
      assert.equal(field.value, active, weapon.name)
      assert.equal(field.max, 1)
      assert.equal(!!field.basis.length, !!active)
      assert.equal(!!field.benefits.length, !!active)
      const hit = result.rows.find(r => r.id === hitId)!
      const extra = hit.details!.mods.find(m => m.name === weapon.name)?.flat ?? 0
      assert.equal(hit.count, 1)
      assert.ok(Math.abs(extra - result.panel[stat] * ratio * active) < 1e-7, weapon.name)
      scene.values[name] = 1 - active
    }
  }
})

test('昔时之歌多段攻击按单次附加，关掉浪潮保留记录治疗量，后台只强化场上队友', () => {
  const profile = loadoutProfile('10000087', 'calculator')
  const a = newLoadout(profile)
  for (const piece of a.artifacts.slice(0, 4)) piece.set = '15033'
  const scene = createScene({ a })
  const wave = 'artifact.15033.wave', heal = 'artifact.15033.heal'
  scene.values[heal] = 12000
  scene.counts['normal.5'] = 8
  for (const [active, backstage] of [[1, 0], [0, 0], [1, 0], [1, 1], [0, 1]] as const) {
    scene.values[wave] = active
    scene.values.backstage = backstage
    const result = evaluate(profile, a, scene)
    const charged = result.rows.find(r => r.id === 'normal.5')!
    assert.equal(charged.count, 1)
    assert.equal(charged.details!.flat, !backstage && active ? 960 : 0)
    assert.equal(result.support.find(r => r.id === 'gear.artifact.15033.flat')!.value, active * 960)
    assert.equal(result.controls.find(c => c.key === heal)?.value, active ? 12000 : undefined)
    const lines = artifactBenefitLines(result.controls.find(c => c.key === wave)!)
    if (active) assert.match(lines.join(' '), backstage ? /场上角色伤害附加值 \+960/ : /本次伤害附加值 \+960/)
    else assert.deepEqual(lines, [])
  }
})

test('图鉴总倍率不重复套用昔时之歌，单次命中按当前开关和元素附着计算', () => {
  const profile = loadoutProfile('10000021', 'calculator')
  const a = newLoadout(profile)
  for (const piece of a.artifacts.slice(0, 4)) piece.set = '15033'
  const scene = createScene({ a })
  scene.aura = 'hydro'
  const attack = (wave:number) => evaluate(profile, a, { ...scene, values: {
    'artifact.15033.wave': wave, 'artifact.15033.heal': 12000,
  } }).rows.filter(row => row.group === 'burst')
  const on = attack(1), off = attack(0)
  const single = on.find(row => row.id === 'burst.1')!
  const total = on.find(row => row.id === 'burst.4')!
  assert.equal(single.details!.flat, 960)
  assert.equal(single.details!.reaction?.id, 'vaporize')
  assert.equal(total.details!.flat, 0)
  assert.equal(total.details!.reacted, 0)
  assert.equal(total.expected, off.find(row => row.id === total.id)!.expected)
})

test('甘雨猎人之径兼容旧触发时机，关闭主开关同时停用箭矢和绽发', () => {
  for (const [hunter, damage] of [[0, [0, 0]], [1, [0, 280]], [2, [280, 280]]] as const) {
    const a = { ...defaultBuild(), weaponId: 15511, equipmentBuffs: { hunter } }
    const config = createConfig(a, damageSetup({ a }))
    const values = (cfg: typeof config) => evaluateGanyu(cfg, a, { em: 175 }).r.rows
      .filter(r => r.id === 'arrow' || r.id === 'bloom').map(r => r.flatDamage)
    assert.deepEqual(values(config), damage)
    const off = updateConfig(config, 'equipment', 'huntActive', 0)
    assert.deepEqual(values(off), [0, 0])
    const layout = (cfg: typeof config) => passiveLayout(weaponById.get(15511), 1, cfg.stacks, evaluateGanyu(cfg, a, { em: 175 }))
    assert.deepEqual(layout(off).totals, [])
    assert.deepEqual(layout(off).fields[0].benefits, [])
    if (hunter) assert.deepEqual(layout(config).fields[0].benefits, [['箭矢', '+' + damage[0]], ['绽发', '+' + damage[1]]])
    assert.deepEqual(values(updateConfig(off, 'equipment', 'huntActive', 1)), hunter === 1 ? [0, 280] : [280, 280])
  }
})

test('甘雨昔时之歌主开关同步控制箭矢、绽发和辅助值', () => {
  const a = { ...defaultBuild(), weaponId: 15303, equipmentBuffs: { songHeal: 12000 } }
  for (const piece of a.artifacts.slice(0, 4)) piece.set = '15033'
  let config = createConfig(a, damageSetup({ a }))
  for (const active of [1, 0, 1]) {
    const result = evaluateGanyu(config, a)
    assert.equal(result.ev.songHeal, active ? 12000 : undefined)
    for (const id of ['arrow', 'bloom']) assert.equal(result.r.rows.find(r => r.id === id)!.flatDamage, active * 960)
    assert.equal(result.support.find(s => s.id === 'gear.artifact.15033.flat')!.value, active * 960)
    config = updateConfig(config, 'equipment', 'songWave', 1 - active)
  }
})
