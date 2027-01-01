import assert from 'node:assert/strict'
import { test } from 'node:test'
import { loadoutProfile, newLoadout } from '../app/calculator/loadout.ts'
import { talentBoosts } from '../app/calculator/damage/characters.ts'
import { actorBenefit, actorHint } from '../app/calculator/damage/actor-hints.ts'
import { createScene, pilotKeys } from '../app/calculator/damage/scene.ts'
import { evaluate, type Report } from '../app/calculator/damage/evaluate.ts'
import type { Panel } from '../app/calculator/damage/contract.ts'

// Lv.90 vs Lv.90, 10% resistance, no set effects and no weapon passive.
// Constants are independent Lv.10 source parameters, before UI rounding.
const direct = .5 * .9
const close = (actual: number, expected: number) =>
  assert.ok(Math.abs(actual - expected) <= Math.max(1e-6, Math.abs(expected) * 1e-8), actual + ' ≠ ' + expected)

function setup(key: string, constellation = 0) {
  const profile = loadoutProfile(key, 'calculator')
  const build = {
    ...newLoadout(profile), constellation,
    weaponId: profile.weapons.find(w => w.rarity === 1)!.id,
    weaponAscension: 4, weaponLevel: 70,
  }
  const scene = createScene()
  function run(values: Record<string, number> = {}, substats?: Partial<Panel>) {
    const report = evaluate(profile, build, { ...scene, values: { ...scene.values, ...values } }, substats)
    const find = (id: string) => report.rows.find(row => row.id === id)
    const hit = (id: string) => {
      const row = find(id)
      assert.ok(row, key + ' 缺少 ' + id)
      return row
    }
    return { ...report, hit, find }
  }
  return { build, scene, run, profile }
}

test('赛索斯的瞑弦矢保留普攻操作来源，伤害类型切换为重击', () => {
  const { run } = setup('10000097')
  const active = run({ 'actor.dusk': 1 })
  const inactive = run({ 'actor.dusk': 0 })
  for (const id of ['normal.1', 'normal.2', 'normal.3', 'normal.4']) {
    assert.equal(active.hit(id).actionKind, 'normal')
    assert.equal(active.hit(id).kind, 'charged')
    assert.equal(active.hit(id).element, 'electro')
    assert.equal(inactive.hit(id).kind, 'normal')
  }
  assert.equal(active.hit('normal.5').kind, 'charged')
  assert.equal(active.hit('normal.5').actionKind, undefined)
})

test('legacy talent boosts follow each pilot’s C3/C5 order and effective levels stay fixed', () => {
  for (const key of pilotKeys.slice(1)) {
    const qFirst = key === '10000060' || key === '10000052'
    assert.deepEqual(talentBoosts(key, 2), { normal: 0, skill: 0, burst: 0 })
    assert.deepEqual(talentBoosts(key, 3), { normal: 0, skill: qFirst ? 0 : 3, burst: qFirst ? 3 : 0 })
    assert.deepEqual(talentBoosts(key, 5), { normal: 0, skill: 3, burst: 3 })
    const { build, run } = setup(key, 5)
    const saved = structuredClone(build)
    const effective = run()
    assert.deepEqual(build, saved)
    build.talents = { normal: 10, skill: 7, burst: 7 }
    delete build.talentMode
    const legacy = run()
    for (const row of effective.rows) close(legacy.hit(row.id).expected, row.expected)
  }
})

test('Diluc switches infusion after the extended window and times the second and third E independently', () => {
  const { run } = setup('10000016', 4)
  const active = run({ 'actor.dawnTime': 9 })
  const expired = run({ 'actor.dawnTime': 13 })
  assert.equal(active.hit('normal.1').element, 'pyro')
  assert.equal(expired.hit('normal.1').element, 'physical')
  close(active.panel.pyro - expired.panel.pyro, .2)
  for (const n of [1, 2, 3]) {
    const id = 'burst.' + n
    close(expired.hit(id).details!.bonus, .2 + .15)
    close(expired.hit(id).nonCrit, active.hit(id).nonCrit)
  }
  const quick = run({ 'actor.skillGap2': 1, 'enemy.hp': 50 })
  const timed = run({ 'actor.skillGap2': 3, 'enemy.hp': 50 })
  close(timed.hit('skill.1').nonCrit, quick.hit('skill.1').nonCrit)
  close(timed.hit('skill.2').nonCrit, quick.hit('skill.2').nonCrit * 1.4)
  close(timed.hit('skill.3').nonCrit, quick.hit('skill.3').nonCrit)
  close(quick.hit('skill.2').nonCrit, 1.7568 * quick.panel.atk * direct)
  close(run({ 'enemy.hp': 51 }).hit('skill.2').nonCrit, quick.hit('skill.2').nonCrit * 1.15)
  close(run().hit('normal.5').nonCrit, quick.hit('normal.5').nonCrit * 1.15)
  close(run({ 'actor.embers': 4 }).panel.atk, quick.base.atk * 1.3)
  const blade = setup('10000016', 6).run({ 'actor.blade': 1, 'enemy.hp': 50 })
  close(blade.hit('normal.5').nonCrit, quick.hit('normal.5').nonCrit)
  for (let n = 1; n <= 4; n++) {
    const id = 'normal.' + n
    close(blade.hit(id).nonCrit, quick.hit(id).nonCrit * 1.3)
  }
})

test('Yelan scales one coordinated hit with HP and keeps the C2 arrow independent', () => {
  const { run } = setup('10000060', 2)
  const one = run({ 'actor.interval': 1 })
  const two = run({ 'actor.interval': 2 })
  const extra = run({ 'actor.interval': 1 }, { hp: 1000 })
  close(extra.hit('normal.1').nonCrit, one.hit('normal.1').nonCrit)
  close(extra.hit('normal.7').nonCrit - one.hit('normal.7').nonCrit, 1000 * .208368 * direct)
  close(extra.hit('skill.1').nonCrit - one.hit('skill.1').nonCrit, 1000 * .407045 * direct)
  assert.equal(one.hit('burst.2').count, 1)
  assert.equal(one.hit('burst.2').talentRepeat, 3)
  assert.equal(one.hit('normal.4').count, 1)
  close(extra.hit('burst.2').nonCrit - one.hit('burst.2').nonCrit, 1000 * .087696 * direct)
  close(one.hit('burst.arrow').nonCrit, one.panel.hp * .14 * direct)
  assert.equal(one.find('burst.arrow.next'), undefined)
  assert.equal(two.find('burst.arrow.next'), undefined)
  close(two.hit('burst.arrow').nonCrit, one.hit('burst.arrow').nonCrit)
  const expired = run({ 'actor.dice': 1, 'actor.diceTime': 14, 'actor.interval': 1 })
  close(expired.hit('burst.2').nonCrit, one.hit('burst.2').nonCrit * 1.5)
  assert.equal(expired.find('burst.2.next'), undefined)
  close(expired.hit('burst.1').nonCrit, one.hit('burst.1').nonCrit)
  const backstage = run({ 'actor.dice': 1, 'actor.diceTime': 14, backstage: 1 })
  close(backstage.hit('burst.2').nonCrit, one.hit('burst.2').nonCrit)
  const c6 = setup('10000060', 6).run({ 'actor.lifeline': 4 })
  close(c6.panel.hp, c6.base.hp * 1.46)
  assert.equal(c6.hit('normal.mastermind').kind, 'charged')
  close(c6.hit('normal.mastermind').nonCrit, c6.hit('normal.7').nonCrit * 1.56)
})

test('夜兰玄掷玲珑的三发只标注次数，火附着对当前一发独立蒸发', () => {
  const { scene, run } = setup('10000060', 2)
  const plain = run()
  scene.aura = 'pyro'
  const vaporized = run()
  for (const id of ['burst.2', 'burst.arrow']) {
    const row = vaporized.hit(id)
    assert.equal(row.count, 1)
    close(row.nonCrit, plain.hit(id).nonCrit * 2)
    close(row.expected, plain.hit(id).expected * 2)
    close(row.crit, plain.hit(id).crit * 2)
  }
  assert.equal(vaporized.hit('burst.2').talentRepeat, 3)
  assert.equal(vaporized.hit('burst.arrow').talentRepeat, undefined)
})

test('Noelle separates DEF on creation from ATK on shield break and snapshots the burst conversion', () => {
  const { build, run } = setup('10000034', 5)
  const start = run()
  close(start.hit('skill.6').nonCrit, start.panel.def * 2.16 * direct)
  assert.equal(start.find('skill.break'), undefined)
  for (const shieldEnd of [1, 2]) {
    const ended = run({ 'actor.shieldEnd': shieldEnd })
    close(ended.hit('skill.break').nonCrit, ended.panel.atk * 4 * direct)
    assert.equal(ended.rows.filter(row => row.id === 'skill.break').length, 1)
  }
  const c5 = run({ 'actor.sweeping': 1 })
  build.constellation = 6
  const c6 = run({ 'actor.sweeping': 1 })
  assert.equal(c6.hit('normal.1').element, 'geo')
  close(c5.panel.atk - start.panel.atk, start.panel.def * .72)
  close(c6.panel.atk - c5.panel.atk, c5.panel.def * .5)
  close(run().panel.atk, start.panel.atk)
  const fixed = run({ 'actor.sweeping': 1, 'actor.castDef': 1500 }, { def: 100 })
  close(fixed.panel.atk - start.panel.atk, 1500 * 1.22)
  close(start.hit('normal.5').nonCrit, start.panel.atk * 1.003 * 1.15 * direct)
  const brokenDuringBurst = run({ 'actor.shieldEnd': 1, 'actor.sweeping': 1 })
  close(brokenDuringBurst.hit('skill.break').nonCrit, c6.panel.atk * 4 * direct)
  close(brokenDuringBurst.hit('skill.6').nonCrit, start.hit('skill.6').nonCrit)
})

test('Nahida caps the A4 bonuses at 1000 EM but the talent still scales with EM', () => {
  const { run } = setup('10000073')
  const em = run().panel.em
  for (const value of [200, 1000, 1100]) {
    const current = run({}, { em: value - em })
    const row = current.hit('skill.3')
    const bonus = value === 200 ? 0 : .8
    const cr = value === 200 ? 0 : .24
    const raw = (current.panel.atk * 1.8576 + value * 3.7152) * (1 + bonus) * direct
    close(row.nonCrit, raw)
    close(row.expected, raw * (1 + (current.panel.cr + cr) * current.panel.cd))
  }
  assert.equal(run({ 'actor.marks': 0 }).find('skill.3'), undefined)
})

test('Nahida C2 only enables fixed core crit against marked targets and C6 is skill damage', () => {
  const { run, scene } = setup('10000073', 2)
  const { panel } = run()
  scene.aura = 'hydro'
  const marked = run().hit('normal.1').details!
  const geared = run({}, { cr: 60, cd: 100 }).hit('normal.1').details!
  assert.equal(marked.reaction?.id, 'bloom')
  assert.equal(marked.reaction?.cr, .2)
  assert.equal(marked.reaction?.cd, 1)
  close(marked.reactionExpected, marked.independent * 1.2)
  close(geared.reactionExpected, marked.reactionExpected)
  const plain = run({ 'actor.marks': 0 }).hit('normal.1').details!
  close(plain.reactionExpected, plain.independent)
  scene.aura = 'quicken'
  const spread = run({ 'actor.catalyzed': 1 }).hit('normal.1').details!
  assert.equal(spread.reaction?.cr, 0)
  close(spread.defDown, .3)
  close(run({ 'actor.marks': 0, 'actor.catalyzed': 1 }).hit('normal.1').details!.defDown, 0)
  const c6 = setup('10000073', 6)
  const karmic = c6.run({ 'actor.karmic': 1, 'actor.marks': 4 })
  assert.equal(karmic.hit('skill.karmic').kind, 'skill')
  close(karmic.panel.em, panel.em + 160)
  const palace = { 'actor.palace': 1, 'actor.highestEm': 1200 }
  const linked = c6.run({ ...palace, 'actor.karmic': 1 })
  close(linked.hit('skill.karmic').details!.bonus, linked.hit('skill.3').details!.bonus)
  close(linked.hit('skill.karmic').details!.cr, linked.hit('skill.3').details!.cr)
  close(linked.hit('skill.karmic').details!.raw, linked.panel.atk * 2 + linked.panel.em * 4)
  scene.partyElements = ['水']
  close(run(palace).panel.em - panel.em, 250)
  close(run({ ...palace, backstage: 1 }).panel.em, panel.em)
  scene.teamEnabled = false
  close(run(palace).panel.em, panel.em * 1.25)
})

test('Raiden uses distinct Resolve coefficients and her C2 never affects ordinary spear hits', () => {
  const { run, build } = setup('10000052')
  const zero = run()
  const full = run({ 'actor.resolve': 60 })
  const factor = (1 + zero.panel.electro) * zero.panel.atk * direct
  close(full.hit('burst.1').nonCrit - zero.hit('burst.1').nonCrit, factor * .069984 * 60)
  close(full.hit('burst.5').nonCrit - zero.hit('burst.5').nonCrit, factor * .013071 * 60)
  for (const id of ['burst.5', 'burst.11', 'burst.15']) assert.equal(full.hit(id).kind, 'burst')
  build.constellation = 2
  const c2 = run()
  close(c2.hit('normal.1').nonCrit, zero.hit('normal.1').nonCrit)
  close(c2.hit('burst.1').nonCrit, zero.hit('burst.1').nonCrit * 2 / 1.4)
  close(c2.hit('burst.5').nonCrit, zero.hit('burst.5').nonCrit * 2 / 1.4)
  const eye = run({ 'actor.eye': 1 })
  close(eye.hit('burst.1').nonCrit, c2.panel.atk * 7.2144 * (1 + c2.panel.electro + .27) * .9 / 1.4)
  close(eye.hit('skill.1').nonCrit, c2.hit('skill.1').nonCrit)
  const gathered = run({ 'actor.gather': 1, 'actor.electroEnergy': 50, 'actor.otherEnergy': 50, 'actor.wishes': 1 })
  close(gathered.hit('burst.1').nonCrit, run({ 'actor.resolve': 32 }).hit('burst.1').nonCrit)
})

test('Raiden C2 affects skill and weapon damage during Musou Isshin, without a second boost to the burst', () => {
  const { build, run } = setup('10000052', 2)
  build.weaponId = 13502
  const idle = run()
  const active = run({ 'actor.musou': 1 })
  for (const id of ['skill.1', 'skill.2', 'weapon.13502']) {
    close(active.hit(id).nonCrit, idle.hit(id).nonCrit * 2 / 1.4)
  }
  for (const id of ['normal.1', 'burst.1', 'burst.5']) close(active.hit(id).nonCrit, idle.hit(id).nonCrit)
  const backstage = run({ 'actor.musou': 1, backstage: 1, 'actor.visitor': 1 })
  close(backstage.hit('skill.2').nonCrit, idle.hit('skill.2').nonCrit * .2)
})

test('Kazuha uses normal plunge data for Midare, separates absorption from swirl and never doubles C2', () => {
  const { run, build } = setup('10000047')
  const press = run()
  const hold = run({ 'actor.hold': 1, 'actor.skillElement': 2 })
  assert.ok(hold.hit('skill.3').nonCrit > press.hit('skill.1').nonCrit)
  close(hold.hit('skill.midare').nonCrit, press.hit('skill.midare').nonCrit)
  close(hold.hit('skill.midare').nonCrit, hold.panel.atk * 4.040179 * direct)
  assert.equal(hold.hit('skill.absorb').element, 'hydro')
  assert.equal(hold.hit('skill.absorb').kind, 'plunge')
  close(hold.hit('skill.absorb').nonCrit, hold.panel.atk * 2 * direct)
  close(hold.hit('skill.midare.collision').nonCrit, hold.panel.atk * 1.617638 * direct)
  assert.equal(hold.hit('skill.midare.collision').element, 'anemo')
  assert.equal(press.find('skill.absorb'), undefined)
  build.constellation = 6
  const field = run({ 'actor.field': 1, 'actor.crimson': 1, 'actor.swirl.pyro': 1, 'actor.swirl.hydro': 1 })
  close(field.panel.em, press.panel.em + 200)
  close(field.panel.hydro, field.panel.em * .0004)
  close(field.panel.pyro, field.panel.em * .0004)
  assert.equal(field.hit('normal.1').element, 'anemo')
})

test('Hu Tao snapshots entry HP, independently snapshots C2, and distinguishes Homa below 50% from A4 at 50%', () => {
  const { run, build } = setup('10000046', 2)
  const idle = run()
  const active = run({ 'actor.paramita': 1 })
  assert.equal(active.hit('normal.1').element, 'pyro')
  close(active.panel.atk - idle.panel.atk, idle.panel.hp * .06256)
  const fixed = run({ 'actor.paramita': 1, 'actor.castHp': 12000, 'actor.markedHp': 9000 }, { hp: 2000 })
  close(fixed.panel.atk - idle.panel.atk, 12000 * .06256)
  close(fixed.hit('skill.3').nonCrit, (fixed.panel.atk * 1.152 + 900) * direct)
  const capped = run({ 'actor.paramita': 1, 'actor.castHp': 80000 })
  close(capped.panel.atk - idle.panel.atk, idle.base.atk * 4)
  build.weaponId = 13501
  const high = run({ 'actor.hp': 51 })
  const half = run({ 'actor.hp': 50 })
  const low = run({ 'actor.hp': 49 })
  close(half.panel.pyro - high.panel.pyro, .33)
  close(half.panel.atk, high.panel.atk)
  close(low.panel.atk - half.panel.atk, half.panel.hp * .01)
  close(high.hit('burst.1').nonCrit, high.panel.atk * 4.93952 * direct)
  close(half.hit('burst.1').nonCrit, half.panel.atk * 6.1744 * 1.33 * direct)
})

test('Kazuha A4 keeps the EM of each Swirl and excludes EM converted by Key of Khaj-Nisut', () => {
  const { build, scene, run } = setup('10000047', 2)
  build.weaponId = 11511
  scene.aura = 'pyro'
  const settings = { 'actor.swirl.pyro': 1, 'actor.swirl.hydro': 1, 'actor.swirlEm.hydro': 450 }
  const idle = run(settings)
  const active = run({ ...settings, 'weapon.11511.layers': 3 })
  close(active.panel.em - idle.panel.em, active.panel.hp * .0056)
  close(active.panel.hydro, .0004 * 450)
  close(active.panel.pyro, idle.panel.pyro)
  close(active.panel.pyro, idle.panel.em * .0004)
  assert.ok(active.hit('skill.1').details!.independent > idle.hit('skill.1').details!.independent)
})

test('Kazuha field snapshots direct stats, resolves Swirl from current EM and allows late absorption', () => {
  const { run, scene } = setup('10000047')
  scene.aura = 'hydro'
  const cast = {
    'actor.burstElement': 2, 'actor.swirl.hydro': 1, 'actor.castStats': 1,
    'actor.castAtk': 1500, 'actor.castCr': 60, 'actor.castCd': 150,
    'actor.castAnemo': 40, 'actor.castBonus.hydro': 0,
  }
  const field = run(cast)
  const changed = run(cast, { atk: 200, em: 100, cr: 10, cd: 20, hydro: 30 })
  const wind = field.hit('burst.2').details!
  close(wind.direct, 1500 * 2.16 * 1.4 * direct)
  close(wind.cr, .6)
  close(wind.cd, 1.5)
  close(changed.hit('burst.2').details!.direct, wind.direct)
  assert.ok(changed.hit('burst.2').details!.independent > wind.independent)
  const hydro = field.hit('burst.3')
  close(hydro.expected, 1500 * .648 * direct * (1 + .6 * 1.5))
  close(changed.hit('burst.3').expected, hydro.expected)
})

test('Yelan weak spots force crit only on aimed shots and trigger the selected bow passive', () => {
  const { build, run } = setup('10000060', 6)
  build.weaponId = 15302
  build.weaponTriggers = { enabled: true, values: { weak: 1 } }
  const aimed = run()
  const normal = run({ 'actor.weakspot': 0 })
  for (const id of ['normal.5', 'normal.6']) {
    close(aimed.hit(id).nonCrit, normal.hit(id).nonCrit * 1.24)
    close(aimed.hit(id).expected, aimed.hit(id).crit)
    assert.ok(normal.hit(id).expected < normal.hit(id).crit)
  }
  for (const id of ['normal.7', 'normal.mastermind', 'skill.1']) {
    close(aimed.hit(id).expected, normal.hit(id).expected)
  }
  build.weaponId = 15305
  delete build.weaponTriggers
  assert.equal(run().find('weapon.15305'), undefined)
  const hit = run({ 'actor.weakspot': 1 }).hit('weapon.15305')
  close(hit.expected, hit.crit)
})

test('Diluc and Yelan general damage buffs apply to weapon procs without enhancing Clam bubbles', () => {
  const diluc = setup('10000016', 1)
  diluc.build.weaponId = 12406
  const noC1 = diluc.run({ 'enemy.hp': 50 }).hit('weapon.12406')
  close(diluc.run().hit('weapon.12406').nonCrit, noC1.nonCrit * 1.15)
  const yelan = setup('10000060')
  yelan.build.weaponId = 15501
  for (const piece of yelan.build.artifacts) piece.set = '15022'
  const idle = yelan.run({ 'artifact.15022.heal': 20000 })
  const active = yelan.run({ 'actor.dice': 1, 'actor.diceTime': 14, 'artifact.15022.heal': 20000 })
  close(active.hit('weapon.15501').nonCrit, idle.hit('weapon.15501').nonCrit * 1.5)
  close(active.hit('artifact.15022').nonCrit, idle.hit('artifact.15022').nonCrit)
})

function trial(key: string, constellation = 6) {
  const setupResult = setup(key, constellation)
  Object.assign(setupResult.scene, createScene({ a: setupResult.build }))
  assert.equal(setupResult.scene.fullBuffs, true)
  return setupResult
}

test('Full-buff trials expose only applicable actor conditions, without manual snapshot fields', () => {
  const presets: Record<string, Record<string, number>> = {
    '10000016': { dawn: 1, embers: 0, blade: 1, timed2: 1, timed3: 1 },
    '10000060': { lifeline: 4, dice: 1, diceTime: 14, weakspot: 0 },
    '10000034': { sweeping: 1, shieldEnd: 1 },
    '10000073': { marks: 4, palace: 1, catalyzed: 0, karmic: 1 },
    '10000052': { eye: 1, resolve: 60, musou: 1 },
    '10000047': { hold: 1, height: 1, skillElement: 0, burstElement: 0, field: 1, crimson: 1 },
    '10000046': { low: 1, paramita: 1, butterfly: 0 },
  }
  for (const [key, defaults] of Object.entries(presets)) {
    const { run, scene } = trial(key)
    const saved = structuredClone(scene)
    const report = run()
    const actors = report.controls.filter(c => c.key.startsWith('actor.'))
    assert.deepEqual(Object.fromEntries(actors.map(c => [c.key.slice(6), c.value])), defaults, key)
    assert.ok(actors.every(c => c.max === 1 || c.choices || !!c.unit))
    assert.deepEqual(scene, saved)
    assert.equal(report.rows.some(r => r.details?.reacted), false)
    assert.equal(report.resonance.effects.length, 0)
  }
})

test('Hu Tao uses a single HP threshold and derives both HP conversions from the simulated panel', () => {
  const { run, build } = trial('10000046', 2)
  const low = run()
  const healthy = run({ 'actor.low': 0, 'actor.hp': 49 })
  const off = run({ 'actor.low': 0, 'actor.paramita': 0 })
  close(low.panel.pyro - healthy.panel.pyro, .33)
  close(run({ 'actor.hp': 51 }).panel.pyro, healthy.panel.pyro)
  close(run({ 'actor.hp': 50 }).panel.pyro, low.panel.pyro)
  close(run({ 'actor.low': 1, 'actor.hp': 51 }).panel.pyro, low.panel.pyro)
  close(low.panel.atk - off.panel.atk, low.panel.hp * .06256)
  assert.equal(low.hit('normal.8').element, 'pyro')
  assert.equal(off.hit('normal.8').element, 'physical')
  const rolled = run({}, { hp: 1000 })
  close(rolled.panel.atk - low.panel.atk, 1000 * .06256)
  close(rolled.hit('skill.3').details!.flat - low.hit('skill.3').details!.flat, 100)
  assert.match(actorBenefit(low.controls.find(c => c.key === 'actor.low')!, low), /火伤 \+33%/)
  build.ascension = 3
  build.level = 60
  const young = run()
  assert.doesNotMatch(young.controls.find(c => c.key === 'actor.low')!.hint!, /33%/)
  assert.doesNotMatch(actorBenefit(young.controls.find(c => c.key === 'actor.low')!, young), /火伤 \+33%/)
  close(young.panel.pyro, run({ 'actor.low': 0 }).panel.pyro)
  assert.ok(young.hit('burst.1').nonCrit > run({ 'actor.low': 0 }).hit('burst.1').nonCrit)
})

test('Diluc timing toggles are independent, and Noelle automatically snapshots the simulated DEF', () => {
  const diluc = trial('10000016').run
  const day = diluc()
  const night = diluc({ 'actor.dawn': 0, 'actor.dawnTime': 9 })
  assert.equal(day.hit('normal.1').element, 'pyro')
  assert.equal(night.hit('normal.1').element, 'physical')
  for (const n of [2, 3]) {
    const late = diluc({ ['actor.timed' + n]: 0, ['actor.skillGap' + n]: 3 })
    close(day.hit('skill.' + n).details!.bonus - late.hit('skill.' + n).details!.bonus, .4)
    close(day.hit('skill.' + (5 - n)).nonCrit, late.hit('skill.' + (5 - n)).nonCrit)
  }
  const noelle = trial('10000034').run
  const normal = noelle()
  const rolled = noelle({}, { def: 100 })
  close(rolled.panel.atk - normal.panel.atk, 122)
  close(rolled.hit('skill.break').nonCrit, rolled.panel.atk * 4 * direct)
  assert.equal(noelle({ 'actor.shieldEnd': 0 }).find('skill.break'), undefined)
})

test('Yelan clamps the on-field duration without restoring extra rows from a legacy interval', () => {
  const { run } = trial('10000060')
  const active = run()
  close(active.panel.hp, active.base.hp * 1.46)
  close(active.hit('burst.2').details!.bonus, .5)
  for (const interval of [1, 2, 3]) {
    const saved = run({ 'actor.interval': interval })
    assert.equal(saved.controls.find(c => c.key === 'actor.diceTime')?.value, 14)
    assert.equal(saved.controls.find(c => c.key === 'actor.interval'), undefined)
    assert.deepEqual(saved.rows.filter(r => r.group === 'burst').map(r => r.id), ['burst.1', 'burst.2', 'burst.arrow'])
    close(saved.hit('burst.2').expected, active.hit('burst.2').expected)
  }
  const backstage = run({ backstage: 1 })
  close(backstage.hit('burst.2').details!.bonus, 0)
  assert.equal(backstage.controls.some(c => c.key === 'actor.diceTime'), false)
  assert.ok(backstage.controls.some(c => c.key === 'backstage'))
})

test('Nahida only needs a mark switch before C4, and a teammate must exist for party EM', () => {
  const { scene, run, build } = trial('10000073', 0)
  assert.ok(run().controls.some(c => c.key === 'actor.marked' && c.value === 1 && c.max === 1))
  assert.equal(run({ 'actor.marked': 0 }).find('skill.3'), undefined)
  assert.equal(run().controls.some(c => c.key === 'party.highestEm'), false)
  const personal = run({ 'actor.palace': 0 }).panel.em
  close(run({ 'party.highestEm': 1000 }).panel.em, personal * 1.25)
  scene.partyElements = ['水']
  const supported = run({ 'party.highestEm': 1000 })
  assert.equal(supported.controls.find(c => c.key === 'party.highestEm')?.group, 'party')
  close(supported.panel.em, personal + 250)
  build.constellation = 6
  close(run().panel.em, (personal + 160) * 1.25)
  assert.equal(run().hit('skill.3').details!.defDown, 0)
  assert.ok(run().find('skill.karmic'))
  assert.equal(run({ backstage: 1 }).find('skill.karmic'), undefined)
  assert.equal(run({ 'actor.marks': 0 }).find('skill.karmic'), undefined)
})

test('Raiden only estimates Resolve on request, using configured teammate elements and A1', () => {
  const { scene, run } = trial('10000052')
  assert.ok(run().controls.filter(c => c.key.startsWith('party.')).every(c => c.group === 'party' && !c.value))
  scene.partyElements = ['雷', '水']
  const manual = { 'party.gather': 1, 'party.electroEnergy': 50, 'party.otherEnergy': 50, 'party.wishes': 1 }
  const gathered = run(manual)
  assert.equal(gathered.controls.some(c => c.key === 'actor.resolve'), false)
  close(gathered.hit('burst.1').expected, run({ 'actor.resolve': 32 }).hit('burst.1').expected)
  scene.partyElements = ['水']
  close(run(manual).hit('burst.1').expected, run({ 'actor.resolve': 14 }).hit('burst.1').expected)
  close(run({ 'party.visitor': 1 }).hit('skill.2').nonCrit, run().hit('skill.2').nonCrit * .2)
})

test('Kazuha needs an explicit absorbed element and prior swirl, never a hand-entered panel', () => {
  const { run } = trial('10000047')
  const regular = run()
  assert.ok(regular.find('skill.3'))
  assert.equal(regular.find('skill.absorb'), undefined)
  assert.equal(regular.find('burst.3'), undefined)
  const converted = run({ 'actor.skillElement': 2 })
  close(converted.panel.hydro, 0)
  assert.deepEqual(converted.controls.filter(c => c.key.startsWith('actor.swirl.')).map(c => c.key), ['actor.swirl.hydro'])
  const active = run({ 'actor.skillElement': 2, 'actor.swirl.hydro': 1 }, { em: 100 })
  close(active.panel.hydro, active.panel.em * .0004)
  assert.equal(active.controls.some(c => c.key.startsWith('actor.cast') || c.key.startsWith('actor.swirlEm')), false)
})

test('all seven actor panels explain their available conditions in single and comparison views', () => {
  for (const key of pilotKeys.slice(1)) {
    for (const rank of [0, 2, 4, 6]) {
      const { run } = trial(key, rank)
      for (const element of [1, 3]) {
        const report = run({ 'actor.skillElement': element, 'actor.burstElement': element + 1 })
        for (const c of report.controls) {
          for (const compare of [false, true]) {
            const hint = actorHint(c, report, compare)
            if (c.key.startsWith('actor.')) assert.ok(hint && hint !== c.label, key + ' ' + c.key)
            else assert.equal(hint, undefined)
          }
        }
      }
    }
  }
})

test('actor hints explain Kazuha’s C2 and C6 and keep timing or talent gains separate for each build', () => {
  function hint(report: Report, key: string, compare = false) {
    const control = report.controls.find(c => c.key === 'actor.' + key)!
    return actorHint(control, report, compare)!
  }
  const gain = (report: Report, key: string) => actorBenefit(report.controls.find(c => c.key === 'actor.' + key)!, report)
  const kazuha = trial('10000047').run({ 'actor.skillElement': 3 })
  assert.match(hint(kazuha, 'field'), /元素精通.*不重复叠加/)
  assert.match(gain(kazuha, 'field'), /精通 \+200/)
  assert.match(hint(kazuha, 'crimson'), /风元素附魔.*普攻.*重击.*下落攻击.*0\.2%/)
  assert.match(hint(kazuha, 'swirl.electro'), /0\.04%/)
  const pair = trial('10000060').run({ 'actor.diceTime': 13 })
  assert.match(gain(pair, 'diceTime'), /46\.5%/)
  assert.doesNotMatch(hint(pair, 'diceTime', true), /46\.5%/)
  const raiden = trial('10000052')
  assert.match(gain(raiden.run(), 'eye'), /27%/)
  raiden.build.talents.skill = 1
  assert.match(gain(raiden.run(), 'eye'), /19\.8%/)
  assert.doesNotMatch(hint(raiden.run(), 'eye', true), /19\.8%/)
})
