import assert from 'node:assert/strict'
import { test } from 'node:test'
import { loadoutProfile, newLoadout } from '../app/calculator/loadout.ts'
import { breakdownTrace } from '../app/calculator/damage/breakdown.ts'
import { evaluate, type Report } from '../app/calculator/damage/evaluate.ts'
import { createScene } from '../app/calculator/damage/scene.ts'

function instructor(key: string, weaponId?: number) {
  const profile = loadoutProfile(key, 'calculator')
  const a = newLoadout(profile)
  if (weaponId) a.weaponId = weaponId
  for (const piece of a.artifacts.slice(0, 4)) piece.set = '10007'
  return (aura: string, auras?: Record<string, string>) =>
    evaluate(profile, a, { ...createScene({ a }), aura, auras })
}

function detail(report: Report, id: string, baseline?: Report) {
  const row = report.rows.find(r => r.id === id)
  assert.ok(row, id)
  return breakdownTrace(row, report, baseline, report.rows, false).sides
}

test('杜林逐段蒸发和独立超载按实际附着列出教官精通，其他段沿用全局面板', () => {
  const run = instructor('10000123')
  const report = run('none', { 'skill.1': 'hydro', 'burst.1': 'electro', 'burst.2': 'electro' })
  assert.equal(report.panel.em, 80)
  assert.deepEqual(Object.keys(report.auraPanels!).sort(), ['electro', 'hydro'])
  for (const [id, aura] of [['skill.1', 'hydro'], ['burst.1.reaction.overload.pyro', 'electro']] as const) {
    const side = detail(report, id)[0]!
    assert.equal(side.groups.reaction!.lines['元素精通合计'], '200')
    assert.equal(side.groups.reaction!.lines['教官 4件'], '120')
    assert.deepEqual(side, detail(run(aura), id)[0])
  }
  assert.deepEqual(detail(report, 'burst.2')[0]!.applied.filter(([name]) => name === '教官 4件'),
    [['教官 4件', '元素精通 120']])
  assert.deepEqual(detail(report, 'burst.3'), detail(run('none'), 'burst.3'))
})

test('香菱赤沙之杖普攻对比按各自附着展示精通转攻击，单段可取消全局加成', () => {
  const run = instructor('10000023', 13511)
  const before = run('none', { 'normal.1': 'hydro' })
  const after = run('hydro', { 'normal.1': 'none' })
  const [active, idle] = detail(after, 'normal.1', before)
  assert.ok(active!.expected > idle!.expected)
  assert.deepEqual(active, detail(run('hydro'), 'normal.1')[0])
  assert.deepEqual(idle, detail(run('none'), 'normal.1')[0])
  assert.notEqual(active!.groups.base!.lines['蜃气尽头的热梦 · 攻击力'], idle!.groups.base!.lines['蜃气尽头的热梦 · 攻击力'])
})
