import assert from 'node:assert/strict'
import { test } from 'node:test'
import { defaultEnemy } from '../app/calculator/engine.ts'
import { loadoutProfile, newLoadout } from '../app/calculator/loadout.ts'
import { weaponConfigs } from '../app/calculator/damage/config/weapons/index.ts'
import { evaluate } from '../app/calculator/damage/evaluate.ts'
import { createScene } from '../app/calculator/damage/scene.ts'
import { weaponLayout } from '../app/calculator/damage/weapon-view.ts'
import { passiveLayout } from '../app/calculator/ganyu/damage-weapon.js'
import { damageSetup } from '../app/calculator/ganyu/damage-report.ts'
import { createConfig, evaluate as evaluateGanyu } from '../app/calculator/ganyu/single-report.js'

const readNumber = (x: number) => x.toLocaleString('en-US', { maximumFractionDigits: 1 })
const pct = (x: number) => Number(x.toFixed(4)) + '%'
function inspect(actor: string, weaponId: number, refinement = 1, values: Record<string, number> = {}, extra = {}) {
  const profile = loadoutProfile(actor, 'calculator')
  const a = { ...newLoadout(profile), weaponId, refinement }
  const report = evaluate(profile, a, { ...createScene({ a }), values }, extra)
  const layout = weaponLayout(profile.weaponById.get(weaponId)!, report)
  const field = (key: string) => layout.fields.find(f => f.key.endsWith('.' + key))!
  return { ...layout, report, field }
}

test('护摩、圣显与赤沙按实际转化输入解释常驻与叠层收益，精炼和试算词条同步更新', () => {
  for (let r = 1; r <= 5; r++) {
    const homa = inspect('10000046', 13501, r, {}, { hp: 1234 })
    const [, base, low] = weaponConfigs[13501]!.ranks[r - 1]!.values
    const hp = homa.report.weaponSource.conversionStats.hp!
    assert.equal(homa.fixedBasis[0], '当前生命上限 ' + readNumber(hp) + ' × ' + pct(base!))
    assert.equal(homa.field('low').basis[0], '当前生命上限 ' + readNumber(hp) + ' × ' + pct(low!))
    const off = inspect('10000046', 13501, r, { 'weapon.13501.low': 0 }, { hp: 1234 })
    assert.deepEqual(off.fixedBasis, homa.fixedBasis)
    assert.deepEqual(off.field('low').basis, [])
    const key = inspect('10000089', 11511, r)
    assert.match(key.field('layers').basis.join(' '), /当前生命上限.*每层转化.*满层额外/)
    const sands = inspect('10000046', 13511, r, { 'weapon.13511.layers': 2 }, { em: 300 })
    assert.match(sands.fixedBasis[0]!, /当前精通 300 ×/)
    assert.match(sands.field('layers').basis.join(' '), /当前精通 300 × .* × 2 层/)
  }
})

test('转化上限按实际数值判断，充能、攻击力、生命之契与总能量各自使用正确的单位', () => {
  const low = inspect('10000052', 13509)
  assert.match(low.field('burst').basis.join(' '), /上限 80% · 还需 [\d.]+%充能效率/)
  const cap = inspect('10000052', 13509, 5, {}, { er: 300 })
  assert.match(cap.field('burst').basis.join(' '), /上限 120%（已满）/)
  const light = inspect('10000029', 14523, 1, { 'weapon.14523.light': 1 }, { atk: 4000 })
  assert.match(light.field('light').basis.join(' '), /当前攻击力.*上限 26%（已满）/)
  for (const n of [6249, 6250]) {
    const cleared = inspect('10000123', 11425, 1, { 'weapon.11425.cleared': n })
    assert.match(cleared.field('cleared').basis.join(' '), n === 6249 ? /还需 1 点生命之契/ : /150 点攻击力（已满）/)
  }
  const total = (n: number) => inspect('10000052', 13416, 1, { 'weapon.13416.totalEnergy': n }).field('totalEnergy')
  assert.match(total(333).basis.join(' '), /还需 1 点总能量/)
  assert.match(total(334).basis.join(' '), /上限 40%（已满）/)
  assert.match(inspect('10000106', 12416).field('totalEnergy').basis.join(' '), /最多 300 点.*36%/)
})

test('满层预览使用真实最高档，实际收益只含当前档，独立附伤与普通增伤分开', () => {
  const polar = inspect('10000022', 15507, 1, { 'weapon.15507.layers': 2 }).field('layers')
  assert.deepEqual(polar.benefits, [['攻击力', '+20%']])
  assert.match(polar.basis.join(' '), /2 \/ 4 层.*满层可得攻击力 \+48%/)
  const pike = inspect('10000046', 13403, 5)
  assert.match(pike.field('energy').basis.join(' '), /单次附伤 · 攻击力 .* × 40%/)
  assert.deepEqual(pike.field('energy').benefits, [])
  const tide = inspect('10000140', 14524, 1, { 'weapon.14524.layers': 3, 'weapon.14524.freeze': 1 }, { hp: 70000 })
  assert.match(tide.field('freeze').basis.join(' '), /每千点 \+2.1%.*攻击力上限 42%（已满）/)
  const team = inspect('10000073', 14511, 5, { 'weapon.14511.same': 2, 'weapon.14511.other': 1 })
  assert.match(team.field('same').basis.join(' '), /2 人 × 64 点精通/)
  assert.match(team.field('other').basis.join(' '), /1 人 × 26% 草伤.*已满/)
})

test('全武器所有精炼等级的默认及上限试算均有有效依据，非伤害被动不虚构数字', () => {
  const ids = new Set<number>()
  let trials = 0
  for (const key of ['10000123', '10000106', '10000046', '10000136', '10000022', '10000037']) {
    const profile = loadoutProfile(key, 'calculator')
    for (const w of profile.weapons) for (let refinement = 1; refinement <= w.maxRefinement; refinement++) {
      ids.add(w.id)
      const a = { ...newLoadout(profile), weaponId: w.id, refinement,
        weaponLevel: w.rarity < 3 ? 70 : 90, weaponAscension: w.maxAscension }
      const scene = createScene({ a })
      const ganyu = key === '10000037'
      const setup = ganyu ? createConfig(a, damageSetup({ a, enemy: defaultEnemy() })) : undefined
      for (const stage of ['默认', '上限']) {
        const layout = ganyu
          ? passiveLayout(w, refinement, setup!.stacks, evaluateGanyu(setup, a))
          : weaponLayout(w, evaluate(profile, a, scene))
        const label = [key, w.name, refinement, stage].join(' · ')
        const lines: string[] = [...layout.fixedBasis, ...layout.totalBasis, ...layout.fixed.flat(), ...layout.totals.flat()]
        for (const f of layout.fields) {
          lines.push(...f.basis, ...f.benefits.flat())
          if (!ganyu && f.max > 1 && !('choices' in f && f.choices)) assert.ok(f.basis.length, label + ' ' + f.key)
          if (ganyu) {
            if (f.source === 'stacks') setup!.stacks[f.key] = f.max
            else setup!.equipment[f.key] = f.max
          } else scene.values[f.key] = f.max
        }
        assert.doesNotMatch(lines.join(' '), /NaN|undefined|null|Infinity|∞|(?:pyro|hydro|cryo|electro)/, label)
        if (weaponConfigs[w.id]!.inactive && !ganyu) {
          if (w.id === 11414) {
            const perSeed = weaponConfigs[w.id]!.ranks[refinement - 1]!.values[0]!
            assert.deepEqual(layout.fields[0]!.benefits, [['胤种回能', '+' + (3 * perSeed)]], label)
          } else assert.deepEqual(lines, [], label)
        }
        trials++
      }
    }
  }
  assert.equal(ids.size, Object.keys(weaponConfigs).length)
  assert.ok(trials >= ids.size * 2)
})
