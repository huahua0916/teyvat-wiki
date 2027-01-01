import assert from 'node:assert/strict'
import test from 'node:test'
import { loadoutProfile, newLoadout } from '../app/calculator/loadout.ts'
import { createScene } from '../app/calculator/damage/scene.ts'
import { evaluate } from '../app/calculator/damage/evaluate.ts'
import { artifactConfigs, weaponConfigs } from '../app/calculator/damage/config/index.ts'
import { weaponSupportRules, artifactSupportRules } from '../app/calculator/damage/support/gear.ts'
import { artifactBenefitLines } from '../app/calculator/damage/config/artifacts/benefits.ts'
import { weaponLayout } from '../app/calculator/damage/weapon-view.ts'
import { damageSetup } from '../app/calculator/ganyu/damage-report.ts'
import { createConfig, evaluate as evaluateGanyu } from '../app/calculator/ganyu/single-report.js'

function setup(key: string, weaponId: number, set = 'none', second = set) {
  const profile = loadoutProfile(key, 'calculator')
  const build = { ...newLoadout(profile), weaponId }
  build.artifacts.forEach((piece, i) => { piece.set = i < 2 ? set : i < 4 ? second : 'none' })
  const scene = createScene({ a:build })
  const report = (values = {}, rolls = {}) => evaluate(profile, build, { ...scene, values }, rolls)
  return { build, scene, report }
}
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-7, a + ' ≠ ' + b)
const value = (r:ReturnType<typeof evaluate>, suffix:string) =>
  r.support.find(row => row.id === 'gear.' + suffix)!.value
const weapon = (r: ReturnType<typeof evaluate>) => weaponLayout(r.profile.weaponById.get(r.build.weaponId)!, r)

test('治疗与受治疗加成只各计一次，少女四件提高全队回复，游医仅作用于自身', () => {
  const { build, report } = setup('10000054', 14406, '14004')
  for (const [rank, ratio] of [[1, 4], [5, 6]] as const) {
    build.refinement = rank
    for (const flag of [0, 1]) {
      const r = report({ 'artifact.14004.cast':flag })
      const rate = 3 * ratio * (1 + r.panel.healing + .2 * flag)
      close(value(r,'weapon.14406.energy'), 3 * ratio)
      close(value(r,'weapon.14406.heal'), r.panel.hp * rate / 100)
      close(value(r,'weapon.14406.allyHeal'), rate)
      const lines = artifactBenefitLines(r.controls.find(c => c.key === 'artifact.14004.cast')!)
      assert.deepEqual(lines, flag ? ['当前全队受治疗加成 +20%'] : [])
    }
  }
  const pair = setup('10000054',14406,'14004','10013').report({ 'artifact.14004.cast':1 })
  close(value(pair,'weapon.14406.heal'), pair.panel.hp * .12 * (1 + pair.panel.healing + .2))
  close(value(pair,'weapon.14406.allyHeal'), 12 * (1 + pair.panel.healing))
  assert.ok(!pair.controls.some(c=>c.key==='artifact.14004.cast'))
  const doctor = setup('10000054',14506,'10013').report()
  close(value(doctor,'artifact.10013.heal'), doctor.panel.hp * .2 * (1 + doctor.panel.healing + .2))
  close(value(doctor,'weapon.14506.energy'), .6)
})

test('钟剑吸收量按自身生命，千岩与双岩共鸣的护盾强效相加且不乘入基础盾量', () => {
  const { report, scene } = setup('10000034',12402,'15017')
  scene.partyElements = ['岩','雷','火']
  for (const flag of [0,1]) {
    const r = report({ 'artifact.15017.active':flag }, { hp:1000 })
    close(value(r, 'weapon.12402.base'), r.panel.hp * .2)
    close(value(r, 'weapon.12402.shield'), r.panel.hp * .2 * (1 + .15 + .3 * flag))
    close(value(r, 'artifact.15017.strength'), 30 * flag)
  }
  const bolide = setup('10000034',12402,'15015').report()
  close(value(bolide, 'weapon.12402.shield'), bolide.panel.hp * .2 * 1.35)
})

test('受充能效率影响的西风接球与固定回能分开。天目、星锋剑按实际精炼表取值', () => {
  const fav = setup('10000060',15401,'10009')
  for (const er of [0, 100]) {
    const r = fav.report({}, { er })
    close(value(r,'weapon.15401.energy'), 6 * r.panel.er)
    close(value(r,'artifact.10009.energy'), 6)
  }
  const amenoma = setup('10000047',11414)
  amenoma.build.refinement = 2
  for (const n of [0,1,2,3]) {
    const r = amenoma.report({ 'weapon.11414.seeds': n })
    close(value(r,'weapon.11414.energy'), 7.5 * n)
    if (n) assert.deepEqual(weapon(r).fields[0]!.benefits, [['胤种回能','+' + 7.5 * n]])
  }
  const traveler = setup('10000005-冰',11521)
  for (const rank of [1,2,3,4,5]) {
    traveler.build.refinement = rank
    close(value(traveler.report(),'weapon.11521.energy'), rank < 3 ? 3 : 5)
  }
  assert.ok(!setup('10000047',11521).report().support.some(r => r.id === 'gear.weapon.11521.energy'))
})

test('黑蚀区分持有者和场上队友，圣显之钥和西福斯按武器转化前面板计算队友收益', () => {
  const blade = setup('10000123',11518)
  for (const hex of [0,1]) {
    const r = blade.report({ 'weapon.11518.blade':1, 'weapon.11518.hex':hex })
    close(value(r,'weapon.11518.atk'), 16 * (1 + hex * .75))
    close(r.weaponSource.bonuses.atkPct!, .2 * (1 + hex * .75))
  }
  const key = setup('10000089',11511)
  const r = key.report({ 'weapon.11511.layers':3 }, { hp:3000 })
  close(value(r,'weapon.11511.em'), r.weaponSource.conversionStats.hp! * .002)
  close(value(key.report({ 'weapon.11511.layers':2 }),'weapon.11511.em'), 0)
  const x = setup('10000047',11418).report({}, { em:555 })
  close(value(x,'weapon.11418.er'), x.weaponSource.conversionStats.em! * .036 * .3)
})

test('甘雨专用路径沿用独立装备开关，受治疗加成进入反曲弓自身回复', () => {
  const a = { ...newLoadout(loadoutProfile('10000037','calculator')), weaponId:15303 }
  for (const p of a.artifacts) p.set = '14004'
  const now = createConfig(a, damageSetup({ a }))
  for (const flag of [0, 1]) {
    now.equipment.maiden = flag
    const r = evaluateGanyu(now, a)
    const hp = r.r.panel!.hp
    close(r.support.find(x=>x.id==='gear.weapon.15303.heal')!.value, hp * .08 * (1.15 + .2 * flag))
    const group = r.suits.find((x:{ set:{id:string} })=>x.set.id==='14004')
    assert.deepEqual(artifactBenefitLines(group.items[0]), flag ? ['当前全队受治疗加成 +20%'] : [])
  }
})

test('所有武器精炼与套装轮换，统计收益与命中记录分离，所有含直接回复、回能、护盾与队伍增益的装备均有对应规则', () => {
  const seen = new Set<number>()
  const sets = Object.values(artifactConfigs)
  const suits = new Set<string>()
  let index = 0
  for (const key of ['10000005-冰','10000034','10000030','10000054','10000060']) {
    const profile = loadoutProfile(key,'calculator')
    const build = newLoadout(profile)
    for (const w of profile.weapons) {
      seen.add(w.id)
      const spec = weaponConfigs[w.id]!
      if (spec.inactive === 'utility' || /恢复|回复|护盾强效|吸收量|接替角色|全队|队伍中附近的所有角色/.test(spec.ranks[0]?.description ?? '')) {
        assert.ok(weaponSupportRules[w.id], w.name)
      }
      for (let rank = 1; rank <= w.maxRefinement; rank++) {
        build.weaponId = w.id
        build.refinement = rank
        build.weaponAscension = w.maxAscension
        build.weaponLevel = w.rarity < 3 ? 70 : 90
        const set = sets[index++ % sets.length]!
        suits.add(set.id)
        build.artifacts.forEach((p,i)=>{p.set=(set.one ? i === 4 : i < 4) ? set.id : 'none'})
        const r = evaluate(profile,build,createScene({a:build}))
        const grants = r.support.filter(s => s.id.startsWith('gear.'))
        assert.equal(new Set(grants.map(s=>s.id)).size, grants.length)
        assert.ok(!r.rows.some(h => h.id.startsWith('gear.')))
        for (const s of grants) {
          assert.ok(Number.isFinite(s.value) && s.value >= 0, s.id)
          assert.equal(s.group,'extra')
          assert.doesNotMatch(s.note + s.label, /NaN|undefined|null|Infinity|∞/, s.id)
        }
      }
    }
  }
  for (const s of sets) if (/治疗|回复|恢复|护盾强效|全队|队伍中附近的所有角色/.test(s.two + s.four)) {
    assert.ok(artifactSupportRules[s.id], s.name)
  }
  assert.equal(seen.size,Object.keys(weaponConfigs).length)
  assert.equal(suits.size,sets.length)
})
