import assert from 'node:assert/strict'
import { test } from 'node:test'
import { talentParam } from '../app/calculator/damage/basic.ts'
import { pilotConfigs } from '../app/calculator/damage/config/pilots/index.ts'
import { talentConfigs } from '../app/calculator/damage/config/talents/index.ts'
import { evaluate } from '../app/calculator/damage/evaluate.ts'
import { previewBuilds } from './fixtures/damage-pilots.ts'
import { createScene } from '../app/calculator/damage/scene.ts'
import { damageSetup } from '../app/calculator/ganyu/damage-report.ts'
import { createConfig, evaluate as ganyu } from '../app/calculator/ganyu/single-report.js'
import { loadoutProfile } from '../app/calculator/loadout.ts'

// Single-hit expected damage in display order, excluding inferred combo totals.
// Each pair is the existing preview with its two weapons and no teammates.
const baseline: Record<string, number[][]> = {
  '10000016': [
    [9579.97, 9359.53, 10553.58, 14310.25, 7348.01, 13318.27, 9559.39, 19114.73, 23875.33, 9180.69, 9491.9, 12526.19, 19839.62, 5835.18, 19839.62],
    [9277.81, 9064.32, 10220.71, 13858.89, 7116.25, 12898.2, 9257.88, 18511.84, 23122.29, 8891.12, 9192.52, 12131.11, 19213.87, 5651.14, 19213.87],
  ],
  '10000034': [
    [10638.99, 10006.54, 11422.47, 14405.36, 7523.94, 11885.01, 8186.9, 16370.34, 20447.44, 10554.96, 2460.74, 3398.17],
    [7601.21, 7047.65, 8286.98, 10897.83, 4874.69, 8691.82, 7165.8, 14328.56, 17897.14, 9302.86, 2127.88, 2938.5],
  ],
  '10000037': [
    [2353.1, 2640.07, 3373.42, 3373.42, 3577.48, 4272.57, 4001.13, 13969, 16748.01, 28471.62, 2772.3, 5543.43, 6924.05, 9768.85, 9768.85, 5200.58],
    [1552.15, 1741.43, 2225.16, 2225.16, 2359.77, 2818.26, 2896.08, 11133.76, 13348.72, 22692.83, 2779.56, 5557.94, 6942.17, 9794.42, 9794.42, 5214.19],
  ],
  '10000046': [
    [7931.65, 8162.99, 10327.68, 11104.31, 5628.83, 5954.69, 14541.36, 23000.01, 11066.8, 22128.91, 27640.2, 10923.26, 58545.65],
    [4919.94, 5063.44, 6406.18, 6887.92, 3491.52, 3693.65, 9019.9, 14266.73, 6864.65, 13726.39, 17145.01, 6775.62, 36315.42],
  ],
  '10000047': [
    [1331.74, 1339.38, 763.9, 916.68, 1797.72, 751.17, 1273.17, 2210.23, 2422.98, 4844.94, 6051.59, 6975.71, 2711.43, 6772.01, 7018.5, 3209.68],
    [962.33, 967.85, 552.01, 662.41, 1299.05, 542.81, 920.01, 1597.13, 1750.87, 3501, 4372.94, 5761.54, 1985.36, 4958.6, 5796.89, 2651.02],
  ],
  '10000052': [
    [1571.56, 1574.97, 1977.23, 1148.84, 1148.84, 2594.27, 3947.65, 2534.27, 5067.46, 6329.53, 10056.29, 3603.79, 77752.16, 10779.95, 10684.97, 11884.03, 9096.71, 9107.41, 14329.63, 12829.4, 14380.22, 13951.93, 22557.58, 26845.02],
    [1060.13, 1062.43, 1333.78, 774.97, 774.97, 1750.01, 2662.96, 1709.54, 3418.35, 4269.71, 6336.35, 2270.7, 54300.68, 7528.52, 7462.19, 8299.59, 6352.98, 6360.45, 10007.55, 8959.81, 10042.88, 9743.77, 15753.8, 18748.07],
  ],
  '10000060': [
    [2007.28, 1926.65, 2546.23, 1604.13, 2164.3, 7099.08, 20663.84, 2804.25, 5607.32, 7003.84, 40366.63, 12611.12, 10414.99],
    [1210.46, 1161.84, 1535.47, 967.34, 1305.15, 4403.79, 12987.56, 1691.06, 3381.4, 4223.56, 25371.08, 8537.18, 7081.6],
  ],
  '10000073': [
    [1608.04, 1475.17, 1830.25, 2330.24, 5266.42, 2489.93, 4978.81, 6218.8, 3925.87, 5202.58, 15953.25],
    [1481.28, 1358.88, 1685.97, 2146.54, 4851.24, 2293.64, 4586.31, 5728.55, 3616.38, 4792.44, 14340.9],
  ],
}

test('pilot controls, talent references and custom effects resolve in their own profile', () => {
  assert.deepEqual(Object.keys(pilotConfigs).sort(), Object.keys(baseline).sort())
  for (const [key, p] of Object.entries(pilotConfigs)) {
    assert.equal(p.key, key)
    assert.deepEqual(p.boosts, talentConfigs[key]!.boosts)
    const controls = new Set(p.controls.map(c => c.key))
    assert.equal(controls.size, p.controls.length)
    assert.equal(new Set(p.hits.map(h => h.id)).size, p.hits.length)
    for (const c of p.controls) {
      for (const value of [c.value, c.full ?? c.value]) {
        assert.ok(value >= (c.min ?? 0) && value <= c.max, key + ' ' + c.key)
      }
      if (c.choices) assert.equal(c.choices.length, c.max + 1)
      if (c.group !== 'party') assert.ok(c.hint, key + ' ' + c.label)
    }
    for (const h of p.hits) {
      assert.ok(h.terms.length)
      for (const t of h.terms) {
        const value = t.ratio ?? talentParam(key, t.talent ?? h.group, t.param!, 1)
        assert.ok(Number.isFinite(value), key + ' ' + h.id)
      }
    }
    for (const e of p.effects) {
      if (e.control) assert.ok(controls.has(e.control), key + ' ' + e.control)
      if (e.talent && e.param) assert.ok(Number.isFinite(talentParam(key, e.talent, e.param, 1)))
    }
    for (const row of [...p.controls, ...p.hits, ...p.effects]) {
      if (!row.when) continue
      const name = row.when.replace(/^!/, '')
      assert.ok(controls.has(name) || p.logic?.when?.[name] || (key === '10000037' && ['pyro','electro'].includes(name)),
        key + ' ' + row.when)
    }
  }
})

test('每个代表角色的直伤与转化附伤都能追溯到图鉴倍率，包含分档和独立命中', () => {
  for (const [key, p] of Object.entries(pilotConfigs)) {
    const sources = new Set(p.hits.flatMap(h => h.terms
      .filter(t => t.param != null)
      .map(t => (t.talent ?? h.group) + '.' + t.param)))
    for (const e of p.effects) if (e.type === 'alternate') {
      assert.ok(p.hits.some(h => h.id === e.target))
      sources.add(e.talent + '.' + e.param)
    }
    for (const [slot, rows] of Object.entries(talentConfigs[key]!.rows)) {
      for (const row of rows) {
        if (row.kind === 'other' || row.kind === 'modifier') continue
        for (const param of row.params) {
          const id = slot + '.' + param
          assert.ok(sources.has(id), p.name + ' ' + row.label + ' 缺少 ' + id)
        }
      }
    }
  }
})

for (const [key, expected] of Object.entries(baseline)) {
  test('both weapon previews match the single-hit values for ' + pilotConfigs[key]!.name, () => {
    const profile = loadoutProfile(key, 'calculator')
    const builds = previewBuilds(key)
    assert.equal(builds.length, expected.length)
    for (const [i, saved] of builds.entries()) {
      const a = { ...saved, constellation: 0 }
      const rows = profile.avatarKey === 'ganyu'
        ? ganyu(createConfig(a, damageSetup({ a })), a).r.rows
        : evaluate(profile, a, createScene({ a })).rows
      const damage = rows.map((r: { expected: number }) => Math.round(r.expected * 100) / 100)
      assert.deepEqual(damage, expected[i])
    }
  })
}
