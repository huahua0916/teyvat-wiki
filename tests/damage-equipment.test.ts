import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sets } from '../app/calculator/engine.ts'
import { loadoutCharacters, loadoutPanel, loadoutProfile, newLoadout } from '../app/calculator/loadout.ts'
import { equipmentRules } from '../app/calculator/damage/equipment.ts'
import { evaluate } from '../app/calculator/damage/evaluate.ts'
import { createScene } from '../app/calculator/damage/scene.ts'
import { weaponLayout } from '../app/calculator/damage/weapon-view.ts'
import { rosterSession } from '../app/calculator/damage/single.js'
import { weaponPassive } from '../app/calculator/weapon-passive.ts'
import type { Hit, Kind, Modifier, Panel } from '../app/calculator/damage/contract.ts'

const close = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-7, actual + ' ≠ ' + expected)
function setup(key: string, weaponId: number, set = 'none') {
  const profile = loadoutProfile(key, 'calculator')
  const build = newLoadout(profile)
  build.weaponId = weaponId
  for (const piece of build.artifacts.slice(0, 4)) piece.set = set
  const scene = createScene()
  function run(values: Record<string, number> = {}, substats?: Partial<Panel>) {
    const gear = equipmentRules(profile, build, { ...scene, values: { ...scene.values, ...values } }, substats)
    function sum(kind: Kind, stat: keyof Omit<Modifier, 'name'> = 'bonus', panel = gear.panel) {
      const hit: Hit = { id: 'hit', label: '命中', group: 'normal', kind, element: 'physical', terms: [] }
      return gear.modifiers(hit, panel).reduce((n, mod) => n + (mod[stat] ?? 0), 0)
    }
    return { ...gear, sum }
  }
  return { run, profile, build, scene }
}

test('Hu Tao and Homa keep separate HP thresholds and trial rolls feed conversions once', () => {
  const { run, profile, build } = setup('10000046', 13501, '15006')
  build.weaponTriggers = { enabled: true, values: { low: 1 } }
  build.panelConditions = { low: 1, 15006: 1 }
  const saved = structuredClone(build)
  const old = loadoutPanel(profile, build)
  close(old.panel.pyro, .15 + .075 + .33)
  const half = run({ 'actor.hp': 50 }), low = run({ 'actor.hp': 49 })
  close(low.panel.pyro, .225)
  close(half.panel.atk, half.base.atk + half.panel.hp * .008)
  close(low.panel.atk - half.panel.atk, half.panel.hp * .01)
  const trial = run({ 'actor.hp': 49, 'artifact.15006.layers': 3 }, { hpPct: 5.8, atkPct: 5.8, hp: 100 })
  close(trial.panel.pyro, .15 + 3 * .075)
  close(trial.panel.atk - low.panel.atk, low.base.atk * .058 + (.058 * low.base.hp + 100) * .018)
  close(trial.rules.reactionBonus!.melt!, .15)
  close(trial.rules.reactionBonus!.vaporize!, .15)
  close(trial.rules.reactionBonus!.burgeon!, .4)
  close(run({ 'artifact.15006.layers': 0 }).panel.pyro, .15)
  assert.deepEqual(build, saved)
})

test('Homa has a separate switch, strict legacy threshold and refinement-specific conversion', () => {
  const { profile, build, scene, run } = setup('10000046', 13501)
  scene.fullBuffs = true
  const key = 'weapon.13501.low'
  for (const [rank, base, extra] of [[1, .008, .01], [5, .016, .018]] as const) {
    build.refinement = rank
    const report = evaluate(profile, build, scene)
    const weapon = profile.weaponById.get(13501)!
    const { fixed, fields: [field], totals } = weaponLayout(weapon, report)
    assert.equal(field?.key, key)
    assert.equal(field.label, '命中时生命值低于 50%')
    assert.equal(field.value, 1)
    assert.equal(field.max, 1)
    assert.equal(field.choices, undefined)
    assert.match(field.hint!, /正好 50% 时不触发/)
    assert.deepEqual(fixed, [['生命值', rank === 1 ? '+20%' : '+40%'], ['攻击力', '+' + Math.round(report.panel.hp * base)]])
    assert.deepEqual(field.benefits, [['额外攻击力', '+' + Math.round(report.panel.hp * extra)]])
    assert.deepEqual(totals, [])
    const off = weaponLayout(weapon, evaluate(profile, build, { ...scene, values: { [key]: 0 } }))
    assert.deepEqual(off.fixed, fixed)
    assert.deepEqual(off.fields[0]!.benefits, [])
    assert.equal(off.fields[0]!.hint, field.hint)
    assert.deepEqual(off.totals, [])
    const full = run({ 'actor.low': 0 }), half = run({ 'actor.low': 1, [key]: 0 })
    close(full.panel.atk - half.panel.atk, full.panel.hp * extra)
    close(half.panel.atk, half.base.atk + half.panel.hp * base)
    close(run({ 'actor.hp': 50 }).panel.atk, half.panel.atk)
    close(run({ 'actor.hp': 49 }).panel.atk, full.panel.atk)
    close(run({ 'actor.hp': 49, [key]: 0 }).panel.atk, half.panel.atk)
  }
  build.weaponTriggers = { enabled: true, values: { low: 0 } }
  const saved = structuredClone(build)
  close(run().panel.atk, run({ [key]: 0 }).panel.atk)
  assert.ok(run({ [key]: 1 }).panel.atk > run().panel.atk)
  close(run({ 'actor.hp': 49 }).panel.atk, run({ [key]: 1 }).panel.atk)
  assert.deepEqual(build, saved)
})

test('weapon summaries split fixed and active stats, including capped conversions and mixed hit modifiers', () => {
  function layout(actor: string, id: number, values: Record<string, number> = {}, trial?: Partial<Panel>) {
    const { profile, build } = setup(actor, id)
    const scene = createScene({ a: build })
    scene.values = values
    const report = evaluate(profile, build, scene, trial)
    return weaponLayout(profile.weaponById.get(id)!, report)
  }
  const wolf = layout('10000016', 12502, { 'weapon.12502.wolf': 1 })
  assert.deepEqual(wolf.fixed, [['攻击力', '+20%']])
  assert.deepEqual(wolf.fields[0]!.benefits, [['额外攻击力', '+40%']])
  const catchPole = layout('10000052', 13415)
  assert.deepEqual(catchPole.fixed, [['爆发增伤', '+16%'], ['爆发暴击率', '+6%']])
  assert.deepEqual([catchPole.fields, catchPole.totals], [[], []])
  const engulfing = layout('10000052', 13509, {}, { er: 300 })
  assert.deepEqual(engulfing.fixed, [['攻击力', '+80%']])
  assert.deepEqual(engulfing.fields[0]!.benefits, [['元素充能', '+30%']])
  const aqua = layout('10000060', 15508)
  assert.deepEqual(aqua.fixed, [['生命值', '+16%']])
  assert.deepEqual(aqua.fields[0]!.benefits, [['增伤', '+20%']])
  const amos = layout('10000060', 15502)
  assert.deepEqual(amos.fixed, [['普攻、重击增伤', '+12%']])
  assert.deepEqual(amos.fields[0]!.benefits, [['额外普攻、重击增伤', '+40%']])
  const mistsplitter = layout('10000047', 11509)
  assert.deepEqual(mistsplitter.fixed, [['全元素伤害', '+12%']])
  assert.deepEqual(mistsplitter.fields[0]!.benefits, [['风元素伤害', '+16%']])
  assert.deepEqual(layout('10000052', 13433).fixed, [['感电增伤', '+48%']])
  const deathmatch = layout('10000046', 13405, { 'weapon.13405.enemies': 0 })
  assert.deepEqual(deathmatch.fixed, [])
  assert.deepEqual(deathmatch.fields[0]!.benefits, [['攻击力', '+24%']])
  const slingshot = layout('10000060', 15304, { 'weapon.15304.close': 0 })
  assert.deepEqual(slingshot.fixed, [])
  assert.deepEqual(slingshot.fields[0]!.benefits, [['普攻、重击增伤', '-10%']])
})

test('weapon-only HP checks stay with the weapon and follow the selected rank', () => {
  const sword = setup('10000047', 11302), claymore = setup('10000034', 12301)
  sword.scene.fullBuffs = claymore.scene.fullBuffs = true
  close(sword.run().panel.cr - sword.run({ 'weapon.11302.healthy': 0 }).panel.cr, .14)
  close(sword.run({ 'actor.hp': 90 }).panel.cr, sword.run({ 'weapon.11302.healthy': 0 }).panel.cr)
  close(claymore.run().sum('charged'), .30)
  close(claymore.run({ 'actor.hp': 70 }).sum('charged'), 0)
  claymore.build.refinement = 5
  close(claymore.run({ 'actor.hp': 70 }).sum('charged'), .50)
  close(claymore.run({ 'actor.hp': 90 }).sum('charged'), 0)
  close(claymore.run({ 'weapon.12301.low': 0 }).sum('charged'), 0)
})

test('weapon presets fill only missing keys for supported trials, retaining zero and partial stacks', () => {
  const { scene, build, run } = setup('10000034', 12407)
  const neutral = run()
  scene.fullBuffs = true
  close(run().panel.def - neutral.panel.def, neutral.base.def * .24)
  close(run({ 'weapon.12407.layers': 0 }).panel.def, neutral.panel.def)
  build.weaponTriggers = { enabled: true, values: { layers: 2 } }
  close(run().panel.def - neutral.panel.def, neutral.base.def * .12)
  close(run({ 'weapon.12407.layers': 4 }).panel.def - neutral.panel.def, neutral.base.def * .24)
  build.weaponTriggers = { enabled: false, values: { layers: 2 } }
  close(run().panel.def, neutral.panel.def)
  build.weaponTriggers = { enabled: false, values: {} }
  close(run().panel.def - neutral.panel.def, neutral.base.def * .24)
  const other = setup('10000005-风', 11406)
  const baseline = other.run().panel
  other.scene.fullBuffs = true
  close(other.run().panel.atk - baseline.atk, other.run().base.atk * .16)
  assert.deepEqual(other.run({ 'weapon.11406.layers': 0 }).panel, baseline)
})

test('weapon presets respect field position, shield, hit type, cooldowns and optional external effects', () => {
  function trial(key: string, weapon: number) {
    const { run, scene, build } = setup(key, weapon)
    scene.fullBuffs = true
    function value(id: number, field: string, values: Record<string, number> = {}) {
      build.weaponId = id
      return run(values).rules.controls.find(c => c.key === 'weapon.' + id + '.' + field)?.value
    }
    return { run, build, value }
  }
  const diluc = trial('10000016', 12504)
  const plain = diluc.run()
  close(plain.panel.atk - diluc.run({ 'weapon.12504.layers': 0 }).panel.atk, plain.base.atk * .20)
  close(diluc.run({ shield: 1 }).panel.atk - plain.panel.atk, plain.base.atk * .20)
  assert.equal(diluc.value(12513, 'layers'), 3)
  assert.equal(diluc.value(12502, 'wolf'), 0)
  assert.equal(diluc.value(12408, 'layers'), 0)
  assert.equal(diluc.value(12426, 'support'), 0)
  const yelan = trial('10000060', 15508)
  close(yelan.run().sum('burst'), .20)
  assert.equal(yelan.value(15502, 'layers'), 5)
  assert.equal(yelan.value(15513, 'layers'), 1)
  assert.equal(diluc.value(12438, 'spark'), 1)
  assert.equal(yelan.value(15410, 'layers'), 10)
  assert.equal(yelan.value(15410, 'layers', { backstage: 1 }), 10)
  assert.equal(yelan.value(15434, 'rainbow'), 1)
  assert.equal(yelan.value(15434, 'rainbow', { 'actor.dice': 0 }), 0)
  assert.equal(yelan.value(15417, 'squire', { backstage: 1 }), undefined)
  const kazuha = trial('10000047', 11503)
  close(kazuha.run().sum('plunge'), .26)
  assert.equal(kazuha.value(11510, 'layers'), 0)
  assert.equal(kazuha.value(11509, 'layers'), 2)
  kazuha.build.constellation = 6
  assert.equal(kazuha.value(11509, 'layers'), 3)
  assert.equal(kazuha.value(11512, 'leaf', { 'actor.crimson': 0 }), 0)
  const raiden = trial('10000052', 13509)
  close(raiden.run().panel.er - raiden.run({ 'weapon.13509.burst': 0 }).panel.er, .30)
  assert.equal(raiden.value(13402, 'layers'), 2)
  assert.equal(trial('10000046', 13402).value(13402, 'layers'), 1)
  const nahida = trial('10000073', 14502)
  close(nahida.run().panel.dendro - nahida.run({ backstage: 1 }).panel.dendro, .32)
  assert.equal(nahida.value(14509, 'layers'), 3)
  assert.equal(nahida.value(14518, 'burstHit'), 0)
  assert.equal(nahida.value(14402, 'song'), 0)
  assert.equal(nahida.value(14417, 'layers'), 0)
  assert.equal(nahida.value(14424, 'jade'), 1)
})

test('representative trials explain unsupported weapon clauses while keeping effective switches and saved inputs', () => {
  for (const [actor, id, hidden, visible] of [
    ['10000047', 11436, ['star'], ['reaction']],
    ['10000047', 11519, ['skill'], []],
    ['10000047', 11522, ['defiance'], ['loyalty', 'harvest']],
    ['10000016', 12516, ['layers'], []],
    ['10000034', 12516, ['layers'], []],
    ['10000046', 13515, ['shield'], ['cast']],
    ['10000052', 13516, ['burst'], ['lunar']],
    ['10000073', 14436, ['star'], ['reaction']],
    ['10000073', 14523, ['hex'], ['light']],
    ['10000073', 14525, ['star'], ['skill', 'layers']],
    ['10000060', 15437, [], ['venom']],
  ] as const) {
    const { scene, profile, build } = setup(actor, id)
    const prefix = 'weapon.' + id + '.'
    const weapon = profile.weaponById.get(id)!
    build.weaponTriggers = { enabled: true, values: Object.fromEntries([...hidden, ...visible].map(k => [k, 1])) }
    const saved = structuredClone(build)
    const legacy = evaluate(profile, build, scene)
    for (const k of hidden) assert.ok(legacy.controls.some(c => c.key === prefix + k && c.value === 1))
    scene.fullBuffs = true
    const report = evaluate(profile, build, scene)
    const layout = weaponLayout(weapon, report)
    assert.deepEqual(layout.fields.map(f => f.key), visible.map(k => prefix + k))
    assert.ok(layout.note && report.notes.some(n => n.includes(layout.note)))
    for (const k of hidden) scene.values[prefix + k] = 0
    const inactive = evaluate(profile, build, scene)
    assert.deepEqual(inactive.rows.map(r => r.expected), report.rows.map(r => r.expected))
    assert.deepEqual(inactive.panel, report.panel)
    assert.deepEqual(build, saved)
  }
  const raiden = setup('10000052', 13516)
  raiden.scene.fullBuffs = true
  close(raiden.run({ 'weapon.13516.lunar': 1 }).panel.cd - raiden.run().panel.cd, .28)
  const traveler = setup('10000005-风', 11522)
  assert.ok(traveler.run().rules.controls.some(c => c.key === 'weapon.11522.defiance'))
  traveler.scene.fullBuffs = true
  assert.ok(!traveler.run().rules.controls.some(c => c.key === 'weapon.11522.defiance'))
})

test('Raiden ER feeds Engulfing, ascension and Emblem once, while the Eye stays with the actor', () => {
  const { run, build } = setup('10000052', 13509, 'emblem')
  build.panelConditions = { eye: 1 }
  build.weaponTriggers = { enabled: true, values: { burst: 1 } }
  const active = run(), off = run({ 'weapon.13509.burst': 0 })
  close(active.panel.er - off.panel.er, .30)
  close(active.panel.electro, (active.panel.er - 1) * .40)
  close(active.panel.atk, active.base.atk * (1 + (active.panel.er - 1) * .28))
  close(active.sum('burst'), active.panel.er * .25)
  close(active.sum('normal'), 0)
  const capped = run({}, { er: 300 })
  close(capped.sum('burst'), .75)
  close(capped.panel.atk, capped.base.atk * 1.8)
  build.weaponId = 13415
  const catchPole = run()
  close(catchPole.sum('burst'), catchPole.panel.er * .25 + .16)
  close(catchPole.sum('burst', 'cr'), .06)
  close(catchPole.sum('skill', 'cr'), 0)
})

test('Noelle Husk stacks change DEF and Geo, Redhorn uses current DEF for normals and charged only', () => {
  const { run } = setup('10000034', 12510, '15021')
  const empty = run(), full = run({ 'artifact.15021.layers': 4 })
  close(full.panel.def - empty.panel.def, .24 * full.base.def)
  close(full.panel.geo - empty.panel.geo, .24)
  close(full.sum('normal', 'flat'), .4 * full.panel.def)
  close(full.sum('charged', 'flat', { ...full.panel, def: 1000 }), 400)
  for (const kind of ['plunge', 'skill', 'burst', 'extra'] as const) close(full.sum(kind, 'flat'), 0)
})

test('星锋剑从精二起独立设置额外共鸣种类，与旅行者任务和历次共鸣互不改变', () => {
  for (const key of ['10000005-冰', '10000007-草']) {
    const { scene, build, run } = setup(key, 11521)
    scene.fullBuffs = true
    const count = 'weapon.11521.visited'
    assert.ok(!run({ [count]: 6 }).rules.controls.some(c => c.key === count))
    for (build.refinement = 2; build.refinement <= 5; build.refinement++) {
      const full = run()
      assert.equal(full.rules.controls.find(c => c.key === count)?.value, 6)
      assert.ok(!full.rules.controls.some(c => c.key.startsWith('party.visited')))
      close(full.weaponSource.bonuses.cd!, .42)
      for (let i = 0; i <= 6; i++) {
        const weapon = run({ [count]: i })
        const unlocked = run({ [count]: i, 'party.travelerUnlocked': 1, 'party.visited风': 1, 'party.visited岩': 1 })
        close(weapon.weaponSource.bonuses.cd!, (i + 1) * .06)
        assert.deepEqual(unlocked.weaponSource.bonuses, weapon.weaponSource.bonuses)
        assert.equal(unlocked.rules.controls.filter(c => c.key.startsWith('party.visited')).length, 6)
      }
    }
  }
  const other = setup('10000089', 11521)
  other.build.refinement = 5
  assert.deepEqual(other.run({ 'weapon.11521.visited': 6 }).weaponSource.bonuses, {})
})

test('黎明破晓之史独立判定上次命中和秘仪，各类最多六档，重击不享受', () => {
  const { scene, run, build } = setup('10000022', 15515)
  scene.fullBuffs = true
  const kinds = ['normal', 'skill', 'burst'] as const
  for (const kind of kinds) close(run().sum(kind), .6)
  const tiers = [2, 0, 5]
  for (let rank = 1; rank <= 5; rank++) {
    build.refinement = rank
    for (const hex of [0, 1]) for (const hit of [0, 1, 2, 3]) {
      const values = {
        'weapon.15515.normal': 2, 'weapon.15515.skill': 0, 'weapon.15515.burst': 5,
        'weapon.15515.dayHit': hit, 'weapon.15515.hex': hex,
      }
      const r = run(values)
      kinds.forEach((kind, i) => {
        const delta = hit && hex ? 2 : hit === i + 1 ? 1 : 0
        close(r.sum(kind), Math.min(6, tiers[i]! + delta) * (.10 + (rank - 1) * .025))
      })
      close(r.sum('charged'), 0)
      assert.deepEqual(run({ ...values, 'party.witch': 1, 'party.witchAlly': 1 }).weaponSource.damage, r.weaponSource.damage)
    }
  }
})

test('饰金之梦在空队独立计数，不含自身，同异元素人数之和最多三人', () => {
  const { scene, run, build } = setup('10000073', 14511, '15026')
  scene.fullBuffs = true
  const idle = run()
  for (let same = 0; same <= 3; same++) {
    for (let other = 0; other <= 3; other++) {
      const active = run({ 'artifact.15026.same': same, 'artifact.15026.other': other })
      const capped = Math.min(other, 3 - same)
      const fields = active.rules.controls.filter(c => c.group === 'artifact')
      for (const [key, title, count, limit] of [
        ['same', '同元素队友', same, 3 - capped], ['other', '异元素队友', capped, 3 - same],
      ] as const) {
        const field = fields.find(c => c.key === 'artifact.15026.' + key)
        assert.ok(field)
        assert.equal(field.label, '饰金之梦 · ' + title)
        assert.equal(field.max, 3)
        assert.equal(field.value, count)
        assert.equal(field.limit, limit)
      }
      close(active.panel.em - idle.panel.em, 50 * capped)
      close(active.panel.atk - idle.panel.atk, active.base.atk * .14 * same)
      assert.deepEqual(active.weaponSource.bonuses, {})
    }
  }
  for (const piece of build.artifacts.slice(2)) piece.set = 'none'
  const two = run({ 'artifact.15026.same': 1, 'artifact.15026.other': 2 })
  assert.ok(!two.rules.controls.some(c => c.key.startsWith('artifact.15026.')))
  close(two.panel.em, idle.panel.em)
  close(two.panel.atk, idle.panel.atk)
})

test('饰金之梦、千夜浮梦与草元素共鸣分别计算，关闭触发保留套装人数', () => {
  const { scene, run, build } = setup('10000073', 14511, '15026')
  scene.fullBuffs = true
  scene.partyElements = ['草', '草', '雷']
  scene.values = {
    'weapon.14511.same': 0, 'weapon.14511.other': 3,
    'artifact.15026.same': 1, 'artifact.15026.other': 2,
  }
  const active = run(), idle = run({ 'artifact.15026.reaction': 0 })
  for (const [key, value, gain] of [['same', 1, '+14%'], ['other', 2, '+100']] as const) {
    const count = (r: typeof active) => r.rules.controls.find(c => c.key === 'artifact.15026.' + key)
    assert.equal(count(idle), undefined)
    assert.equal(scene.values['artifact.15026.' + key], value)
    assert.ok(count(active)?.hint?.includes(gain))
    assert.equal(count(run({ 'artifact.15026.reaction': 1 }))?.value, value)
  }
  close(active.panel.em - idle.panel.em, 100)
  close(active.panel.atk - idle.panel.atk, active.base.atk * .14)
  close(active.panel.dendro, .3)
  assert.deepEqual(idle.weaponSource.bonuses, active.weaponSource.bonuses)
  const more = run({ 'weapon.14511.same': 3, 'weapon.14511.other': 0 })
  close(more.panel.em - active.panel.em, 96)
  close(more.panel.atk, active.panel.atk)
  close(more.panel.dendro, 0)
  scene.teamEnabled = false
  const solo = run()
  close(active.panel.em - solo.panel.em, 50)
  close(solo.panel.atk, active.panel.atk)
  close(solo.panel.dendro, .3)
  scene.fullBuffs = false
  for (const piece of build.artifacts) piece.set = '15025'
  assert.ok(!run().rules.controls.some(c => c.key.startsWith('artifact.15026.')))
  assert.deepEqual(run({ 'artifact.15025.hit': 1 }).rules.shred, { dendro: .3 })
  assert.deepEqual(run().rules.shred, {})
})

test('饰金人数按圣遗物保存到基准，重置队伍或武器不影响计数，词条模拟只叠加一次', () => {
  const { profile, build } = setup('10000073', 14511, '15026')
  const saved = structuredClone(build)
  const session = rosterSession(profile)
  const initial = session.createConfig(build, createScene({ a: build }))
  const reference = session.updateConfig(initial, 'equipment', 'weapon.14511.same', 2, build)
  const first = session.updateConfig(reference, 'equipment', 'artifact.15026.same', 1, build)
  const current = session.updateConfig(first, 'equipment', 'artifact.15026.other', 2, build)
  const before = session.evaluate(session.withEnvironment(reference, current), build)
  const now = session.evaluate(current, build)
  const dirty = session.changes(current, reference, initial, now, before)
  assert.ok(dirty.artifact && !dirty.weapon && !dirty.party && !dirty.actor)
  assert.deepEqual(now.weaponSource.bonuses, { em: 64 })
  assert.deepEqual(now.resonance, before.resonance)
  close(now.panel.atk - before.panel.atk, now.base.atk * .14)
  close(now.panel.em - before.panel.em, 125) // 纳西妲在场时额外获得 25% 精通
  close(session.evaluate(current, build, { em: 80 }).panel.em - now.panel.em, 100)
  const team = { ...current, scene: { ...current.scene, partyElements: ['草', '水', '雷'] } }
  assert.deepEqual(session.restoreSection('party', team, reference, initial).scene, current.scene)
  const weaponReset = session.restoreSection('weapon', team, initial, initial)
  assert.deepEqual(weaponReset.scene.values, { 'artifact.15026.same': 1, 'artifact.15026.other': 2 })
  const reset = session.restoreSection('artifact', team, reference, initial)
  assert.deepEqual(reset.scene.values, reference.scene.values)
  assert.deepEqual(reset.scene.partyElements, team.scene.partyElements)
  assert.deepEqual(build, saved)
})

test('Floating Dreams grants only the wearer’s selected bonuses, independent of saved and active team slots', () => {
  const { profile, build } = setup('10000073', 14511)
  const weapon = profile.weaponById.get(build.weaponId)!
  const scene = createScene({ a: build, partyElements: ['草', '水', '水'] })
  const initial = evaluate(profile, build, scene)
  assert.deepEqual(initial.weaponSource.bonuses, {})
  // The loadout editor still reads the real party.
  const passive = weaponPassive(profile.character, build, scene, initial.base, initial.weaponSource.input)
  assert.deepEqual(passive.bonuses, { em: 32, dendro: .2 })
  for (const [same, other] of [[0, 0], [1, 0], [0, 2], [3, 0], [0, 3], [1, 2]] as const) {
    scene.values = { 'weapon.14511.same': same, 'weapon.14511.other': other }
    const report = evaluate(profile, build, scene)
    const layout = weaponLayout(weapon, report)
    assert.deepEqual(Object.fromEntries(layout.fields.map(c => [c.key, c.value])), scene.values)
    assert.deepEqual(layout.fields.flatMap(c => c.benefits), [
      ['元素精通', '+' + 32 * same], ['草元素伤害', '+' + 10 * other + '%'],
    ])
    assert.deepEqual([layout.fixed, layout.totals], [[], []])
    assert.deepEqual(layout.fields.map(c => c.limit), [3 - other, 3 - same])
    assert.deepEqual(report.resonance, initial.resonance)
    assert.deepEqual(report.controls.filter(c => c.group === 'party'), initial.controls.filter(c => c.group === 'party'))
    close(report.weaponSource.bonuses.em ?? 0, 32 * same)
    close(report.weaponSource.bonuses.dendro ?? 0, .1 * other)
    const off = evaluate(profile, build, { ...scene, teamEnabled: false })
    assert.deepEqual(off.weaponSource.bonuses, report.weaponSource.bonuses)
    assert.equal(off.resonance.effects.length, 0)
    const refined = evaluate(profile, { ...build, refinement: 5 }, scene)
    close(refined.weaponSource.bonuses.em ?? 0, 64 * same)
    close(refined.weaponSource.bonuses.dendro ?? 0, .26 * other)
  }
  const mona = setup('10000041', 14511)
  const hydro = evaluate(mona.profile, mona.build, {
    ...mona.scene, values: { 'weapon.14511.same': 2, 'weapon.14511.other': 1 },
  })
  assert.deepEqual(hydro.weaponSource.bonuses, { em: 64, hydro: .1 })
})

test('matching weapon IDs retain saved counts until an explicit shared choice, including zero', () => {
  const { profile, build } = setup('10000073', 14511)
  build.weaponTriggers = { enabled: true, values: { same: 3, other: 0 } }
  const second = { ...build, refinement: 5, weaponTriggers: { enabled: true, values: { same: 0, other: 3 } } }
  const scene = createScene({ a: build })
  const saved = structuredClone([build, second])
  assert.deepEqual(evaluate(profile, build, scene).weaponSource.bonuses, { em: 96 })
  close(evaluate(profile, second, scene).weaponSource.bonuses.dendro!, .78)
  scene.values = { 'weapon.14511.same': 0, 'weapon.14511.other': 2 }
  assert.deepEqual(evaluate(profile, build, scene).weaponSource.bonuses, { dendro: .2 })
  assert.deepEqual(evaluate(profile, second, scene).weaponSource.bonuses, { dendro: .52 })
  assert.deepEqual([build, second], saved)
})

test('weapon party edits belong to gear for baselines, rolls and resets and are scoped to the weapon ID', () => {
  const { profile, build } = setup('10000073', 14511)
  const session = rosterSession(profile)
  const initial = session.createConfig(build, createScene({ a: build }))
  const first = session.updateConfig(initial, 'equipment', 'weapon.14511.same', 1, build)
  const current = session.updateConfig(first, 'equipment', 'weapon.14511.other', 2, build)
  const reference = session.evaluate(session.withEnvironment(initial, current), build)
  const result = session.evaluate(current, build)
  const dirty = session.changes(current, initial, initial, result, reference)
  assert.ok(dirty.gear && dirty.weapon && !dirty.party)
  assert.deepEqual(reference.weaponSource.bonuses, {})
  assert.deepEqual(result.weaponSource.bonuses, { em: 32, dendro: .2 })
  const simulated = session.evaluate(current, build, { em: 80 })
  close(simulated.panel.em - result.panel.em, 100) // Also feeds Nahida's on-field 25% EM bonus.
  assert.deepEqual(simulated.weaponSource.bonuses, result.weaponSource.bonuses)
  const changed = { ...current, scene: { ...current.scene, partyElements: ['火', '水', '雷'] } }
  const neutral = session.restoreSection('party', changed, initial, initial)
  assert.deepEqual(neutral.scene, current.scene)
  const reset = session.restoreSection('weapon', changed, initial, initial)
  assert.deepEqual(reset.scene.values, {})
  assert.deepEqual(reset.scene.partyElements, changed.scene.partyElements)
  const restored = session.withEnvironment(current, reset)
  assert.deepEqual(restored.scene, changed.scene)
  assert.deepEqual(session.evaluate(restored, build).weaponSource.bonuses, result.weaponSource.bonuses)
  const alternative = evaluate(profile, { ...build, weaponId: 14437 }, current.scene)
  assert.deepEqual(alternative.weaponSource.bonuses, {})
  assert.deepEqual(initial.scene.values, {})
})

test('real party slots, traits and stale party controls never grant independent weapon stacks', () => {
  for (const [actor, id, defaults] of [
    ['10000047', 11433, { moon: 0 }], ['10000016', 12433, { moon: 0 }], ['10000060', 15433, { moon: 0 }],
    ['10000016', 12410, { liyue: 0 }], ['10000052', 13406, { liyue: 0 }], ['10000052', 13424, { elements: 1 }],
    ['10000073', 14430, { hydro: 0 }], ['10000073', 14437, { cryo: 0, electro: 0 }],
    ['10000073', 14511, { same: 0, other: 0 }], ['10000060', 15435, { same: 0, other: 0 }],
    ['10000060', 15431, { chain: 0 }], ['10000060', 15512, { magicHand: 1 }], ['10000060', 15514, { vulture: 0 }],
    ['10000016', 12416, { totalEnergy: 40 }], ['10000052', 13416, { totalEnergy: 90 }], ['10000060', 15416, { totalEnergy: 70 }],
    ['10000052', 13433, {}], ['10000073', 14433, {}],
  ] as const) {
    const { profile, build } = setup(actor, id)
    for (const fullBuffs of [false, true]) {
      const scene = { ...createScene(), fullBuffs }
      const solo = evaluate(profile, build, scene)
      const team = evaluate(profile, build, {
        ...scene, partyElements: [profile.character.element!, '水', '雷'],
        partyTraits: { energy: 270, moon: 2, liyue: 3, natlan: 1 },
        values: { 'party.energy': 250, 'party.moon': 2, 'party.liyue': 3, 'party.natlan': 1 },
      })
      assert.deepEqual(team.weaponSource.bonuses, solo.weaponSource.bonuses, String(id))
      assert.deepEqual(team.weaponSource.damage, solo.weaponSource.damage, String(id))
      assert.ok(!team.controls.some(c => ['party.energy', 'party.moon', 'party.liyue', 'party.natlan'].includes(c.key)), String(id))
      for (const [field, value] of Object.entries(defaults)) {
        const key = 'weapon.' + id + '.' + field
        const control = team.controls.find(c => c.key === key)
        if (!fullBuffs && (field === 'moon' || field === 'hydro')) {
          assert.equal(control, undefined, key)
          continue
        }
        assert.equal(control?.group, 'weapon', key)
        assert.equal(control.value, value, key)
      }
      if (id === 13433 || id === 14433) {
        assert.ok(!team.controls.some(c => c.key === 'weapon.' + id + '.moon'))
        assert.match(team.notes.join(''), /月曜|月感电|月绽放/)
        close(team.weaponSource.damage[id === 13433 ? 'electroCharged' : 'bloom']!, .48)
      }
    }
  }
})

test('weapon party caps and wearer inclusion match the individual passive and refinement', () => {
  function gains(actor: string, weapon: number, fields: Record<string, number>, rank = 1) {
    const { run, build } = setup(actor, weapon)
    build.refinement = rank
    const values = Object.fromEntries(Object.entries(fields).map(([k, v]) => ['weapon.' + weapon + '.' + k, v]))
    return run(values).weaponSource
  }
  const nahida = '10000073', huTao = '10000046', yelan = '10000060'
  // Lithic counts the wearer's region once. Ballad counts the wearer's element in the selector.
  close(gains(huTao, 13406, { liyue: 0 }).bonuses.atkPct!, .07)
  assert.deepEqual(gains('10000052', 13406, { liyue: 0 }).bonuses, {})
  close(gains(huTao, 13406, { liyue: 3 }, 5).bonuses.cr!, .28)
  close(gains('10000016', 12410, { liyue: 3 }).bonuses.atkPct!, .21)
  assert.deepEqual(gains(huTao, 13424, { elements: 2 }).bonuses, {})
  close(gains(huTao, 13424, { elements: 3 }).bonuses.em!, 120)
  close(gains(huTao, 13424, { elements: 4 }, 5).bonuses.em!, 240)
  close(gains(nahida, 14430, { skill: 1, hydro: 0 }).bonuses.hpPct!, .20)
  close(gains('10000041', 14430, { skill: 1, hydro: 0 }).bonuses.hpPct!, .32)
  close(gains(nahida, 14430, { skill: 1, hydro: 3 }, 5).bonuses.hpPct!, .88)
  assert.deepEqual(gains(nahida, 14430, { skill: 0, hydro: 3 }).bonuses, {})
  for (const rank of [1, 5]) {
    const scale = rank === 1 ? 1 : 2
    const stones = gains(yelan, 15435, { same: 2, other: 3 }, rank)
    close(stones.bonuses.em!, 128 * scale)
    close(stones.bonuses.atkPct!, .12 * scale)
    const frost = gains(nahida, 14437, { cryo: 1, electro: 2 }, rank)
    close(frost.bonuses.em!, 24 * scale)
    close(frost.bonuses.atkPct!, .096 * scale)
    const magic = gains(yelan, 15512, { magicHand: 3 }, rank)
    close(magic.bonuses.atkPct!, .48 * scale)
    close(magic.damage.charged!, .16 * scale)
    const feathers = gains(yelan, 15514, { vulture: 2 }, rank)
    close(feathers.damage.charged!, .48 * scale)
    close(feathers.damage.burst!, .24 * scale)
    const chain = gains(yelan, 15431, { chain: 3 }, rank)
    close(chain.bonuses.em!, 24 * scale)
    close(chain.bonuses.atkPct!, .144 * scale)
  }
  assert.equal(gains(yelan, 15431, { chain: 2 }).bonuses.em ?? 0, 0)
  close(gains(yelan, 15514, { vulture: 1 }).damage.burst!, .1)
  close(gains(yelan, 15512, {}).bonuses.atkPct!, .16)
  const overflow = gains(nahida, 14511, { same: 2, other: 3 }).bonuses
  close((overflow.em ?? 0) / 32 + (overflow.dendro ?? 0) / .1, 3)
  const mixed = gains(nahida, 14437, { cryo: 3, electro: 2 }).bonuses
  close((mixed.em ?? 0) / 24 + (mixed.atkPct ?? 0) / .048, 3)
})

test('Watatsumi weapons use total energy including the wearer once, with separate caps by refinement', () => {
  for (const [actor, id, own] of [
    ['10000016', 12416, 40], ['10000034', 12416, 60], ['10000060', 15416, 70], ['10000052', 13416, 90],
  ] as const) {
    const { run, build } = setup(actor, id)
    const field = 'weapon.' + id + '.totalEnergy'
    const control = run().rules.controls.find(c => c.key === field)
    assert.equal(control?.min, own)
    assert.equal(control.max, own + 300)
    for (const [rank, ratio, cap] of [[1, .0012, .4], [5, .0024, .8]] as const) {
      build.refinement = rank
      close(run().sum('burst'), own * ratio)
      close(run({ [field]: 333 }).sum('burst'), 333 * ratio)
      close(run({ [field]: 334 }).sum('burst'), cap)
      close(run({ [field]: own + 300 }).sum('skill'), 0)
    }
  }
})

test('the weapon Moon Sign never sets the artifact Moon Sign or bypasses the reaction trigger', () => {
  for (const [actor, id] of [['10000047', 11433], ['10000016', 12433], ['10000060', 15433]] as const) {
    const { run, scene, build } = setup(actor, id, '15042')
    const stat = id === 11433 ? 'hpPct' : 'em'
    scene.partyElements = ['雷', '水']
    const values = { ['weapon.' + id + '.reaction']: 1, 'artifact.15042.elemental': 1, 'artifact.15042.moon': 0 }
    const moon = 'weapon.' + id + '.moon'
    for (const rank of [1, 5]) {
      build.refinement = rank
      const unit = (stat === 'hpPct' ? .16 : 60) * (rank === 1 ? 1 : 2)
      const first = run({ ...values, [moon]: 1 })
      const full = run({ ...values, [moon]: 2 })
      close(first.weaponSource.bonuses[stat]!, unit)
      close(full.weaponSource.bonuses[stat]!, unit * 2)
      close(full.panel[stat] - first.panel[stat], unit)
      const team = run({ ...values, [moon]: 1, 'party.moon': 2 })
      close(team.panel.em, first.panel.em)
      const set = run({ ...values, [moon]: 1, 'artifact.15042.moon': 2 })
      close(set.panel.em - first.panel.em, 120)
      assert.deepEqual(set.weaponSource.bonuses, first.weaponSource.bonuses)
      const inactive = run({ [moon]: 2, ['weapon.' + id + '.reaction']: 0 })
      assert.deepEqual(inactive.weaponSource.bonuses, {})
    }
  }
})

test('月兆四件套空队默认满辉，切换档位和触发条件只改变套装收益', () => {
  for (const [id, trigger, stat, step] of [
    ['15041', 'lunar', 'cr', .15], ['15042', 'elemental', 'em', 60],
  ] as const) {
    const { run, scene, profile, build } = setup('10000120', 13433, id)
    scene.fullBuffs = true
    scene.teamEnabled = false
    const moon = 'artifact.' + id + '.moon'
    const active = 'artifact.' + id + '.' + trigger
    const full = run(), off = run({ [active]: 0 })
    const choice = full.rules.controls.find(c => c.key === moon)
    assert.equal(choice?.group, 'artifact')
    assert.equal(choice.value, 2)
    assert.deepEqual(choice.choices, ['无月兆', '初辉', '满辉'])
    close(full.panel[stat] - off.panel[stat], 2 * step)
    close(full.rules.reactionBonus.lunarCharged!, .12 + .1)
    close(off.rules.reactionBonus.lunarCharged!, .12)
    for (const level of [0, 1, 2]) {
      const gear = run({ [moon]: level })
      close(gear.panel[stat] - off.panel[stat], level * step)
      close(gear.rules.reactionBonus.lunarCharged!, level ? .12 + .1 : .12)
      const report = evaluate(profile, build, { ...scene, values: { [moon]: level } })
      assert.equal(report.rows.find(row => row.id === 'burst.middle')?.count, 1)
    }
    const nonLunar = setup('10000046', 13501, id)
    nonLunar.scene.fullBuffs = true
    nonLunar.scene.partyElements = ['雷', '水']
    assert.ok(!nonLunar.run().rules.controls.some(c => c.key === 'party.moon'))
    close(nonLunar.run().panel[stat] - nonLunar.run({ [active]: 0 }).panel[stat], 2 * step)
  }
})

test('魔女课业与秘仪只影响各自的四件套，不替代角色、武器或套装触发条件', () => {
  const { run, scene, profile, build } = setup('10000123', 11518, '15045')
  scene.fullBuffs = true
  scene.partyTraits = { witch: 0, witchAlly: 0 }
  const full = run()
  for (const field of ['witch', 'hex', 'skill']) {
    assert.equal(full.rules.controls.find(c => c.key === 'artifact.15045.' + field)?.value, 1)
  }
  close(full.panel.pyro, .4)
  close(full.weaponSource.bonuses.atkPct!, .2)
  close(evaluate(profile, build, scene).rows.find(row => row.id === 'skill.1')!.details!.shred, .2)
  close(run({ 'artifact.15045.witch': 0 }).panel.pyro, 0)
  close(run({ 'artifact.15045.skill': 0 }).panel.pyro, 0)
  scene.partyElements = ['雷']
  scene.values = { 'party.witch': 1, 'party.witchAlly': 1, 'weapon.11518.hex': 1, 'artifact.15045.hex': 0 }
  const basic = run()
  close(basic.panel.pyro, .2)
  close(basic.weaponSource.bonuses.atkPct!, .35)
  close(evaluate(profile, build, scene).rows.find(row => row.id === 'skill.1')!.details!.shred, .35)

  const wind = setup('10000123', 11518, '15044')
  wind.scene.fullBuffs = true
  wind.scene.partyTraits = { witch: 0 }
  const ordinary = wind.run({ 'artifact.15044.witch': 0 })
  close(wind.run().panel.cr - ordinary.panel.cr, .2)
  close(wind.run({ 'artifact.15044.hit': 0 }).panel.cr, ordinary.panel.cr)
  close(ordinary.panel.atkPct - wind.run({ 'artifact.15044.hit': 0 }).panel.atkPct, .25)
  for (const set of ['15044', '15045']) {
    const other = setup('10000046', 13501, set)
    other.scene.fullBuffs = true
    const gear = other.run({ ['artifact.' + set + '.witch']: 1, ['artifact.' + set + '.hex']: 1 })
    assert.ok(!gear.rules.controls.some(c => /\.(witch|hex)$/.test(c.key)))
    close(gear.panel.cr, .05)
    close(gear.panel.pyro, 0)
  }
})

test('圣遗物月兆与基准分别计算，切换四件套和重置时按套装保留独立条件', () => {
  const { profile, build } = setup('10000120', 13433, '15041')
  const session = rosterSession(profile)
  const initial = session.createConfig(build, createScene({ a: build, partyElements: ['水'] }))
  const current = session.updateConfig(initial, 'equipment', 'artifact.15041.moon', 1, build)
  const baseline = session.evaluate(session.withEnvironment(initial, current), build)
  const now = session.evaluate(current, build)
  const changes = session.changes(current, initial, initial, now, baseline)
  assert.ok(changes.artifact && !changes.party && !changes.weapon && !changes.actor)
  close(baseline.panel.cr - now.panel.cr, .15)
  const next = structuredClone(build)
  for (const piece of next.artifacts.slice(0, 4)) piece.set = '15042'
  const updated = session.updateConfig(current, 'equipment', 'artifact.15042.moon', 0, build)
  close(session.evaluate(current, next).panel.em - session.evaluate(updated, next).panel.em, 120)
  close(session.evaluate(updated, build).panel.cr, now.panel.cr)
  const partial = structuredClone(next)
  partial.artifacts[3]!.set = 'none'
  assert.ok(!session.evaluate(current, partial).controls.some(c => c.key.startsWith('artifact.15042.')))
  close(session.evaluate(current, partial).panel.em, session.evaluate(updated, next).panel.em)
  const reset = session.restoreSection('artifact', updated, initial, initial)
  close(session.evaluate(reset, build).panel.cr, baseline.panel.cr)
  close(session.evaluate(reset, next).panel.em, session.evaluate(initial, next).panel.em)
  assert.deepEqual(initial.scene.values, {})
})

test('Kazuha Sworn song, Viridescent Venerer and prior swirl have independent scopes', () => {
  const { run } = setup('10000047', 11503, '15002')
  const active = run({ 'weapon.11503.song': 1, 'artifact.15002.hydro': 1, 'artifact.15002.pyro': 1 })
  close(active.sum('normal'), .26)
  close(active.sum('charged'), .26)
  close(active.sum('plunge'), .26)
  close(active.sum('skill'), .1)
  close(active.panel.atk, active.base.atk * 1.2)
  assert.deepEqual(active.rules.shred, { hydro: .4, pyro: .4 })
  close(active.rules.reactionBonus!.swirl!, .60)
  close(run().rules.reactionBonus!.swirl!, .60)
  assert.deepEqual(run().rules.shred, {})
})

test('fixed constellation stats enter the weapon conversion before the remaining actor rules', () => {
  const kazuha = setup('10000047', 11418, 'emblem')
  kazuha.build.constellation = 2
  const field = kazuha.run({ 'actor.field': 1 })
  close(field.panel.er - kazuha.run().panel.er, 200 * .00036)
  close(field.sum('burst'), field.panel.er * .25)

  const nahida = setup('10000073', 14416)
  nahida.build.constellation = 4
  const marks = nahida.run({ 'actor.marks': 4 })
  close(marks.panel.atk - nahida.run({ 'actor.marks': 0 }).panel.atk, 160 * .24)
  close(marks.panel.em - nahida.run().panel.em, 60)

  const yelan = setup('10000060', 15508)
  yelan.build.constellation = 4
  const full = yelan.run({ 'actor.lifeline': 4 })
  close(full.panel.hp - yelan.run().panel.hp, full.base.hp * .4)
  close(full.panel.hpPct, .16 + .06 + .4)
})

test('Yelan counts herself even solo and differentiates nearby enemies, target aura and backstage', () => {
  const { scene, run, build } = setup('10000060', 15508, '15032')
  scene.teamEnabled = false
  const active = run({ 'weapon.15508.aqua': 1, backstage: 1 })
  close(active.panel.hp, active.base.hp * 1.22)
  close(active.sum('skill'), .9)
  close(active.sum('burst'), .2)
  close(run().sum('skill'), .45)
  build.weaponId = 15416
  close(run().sum('burst'), .0012 * 70)
  scene.teamEnabled = true
  scene.partyElements = ['火', '水', '风']
  close(run({ 'party.energy': 230 }).sum('burst'), .0012 * 70)
  close(run({ 'weapon.15416.totalEnergy': 300 }).sum('burst'), .36)
  build.weaponId = 15512
  const hand = { 'weapon.15512.magicHand': 3 }
  close(run(hand).panel.hpPct, .18 + .25) // Three actual elements and Hydro resonance.
  scene.teamEnabled = false
  close(run(hand).panel.hpPct, .06)
  close(run(hand).weaponSource.bonuses.atkPct!, .48)
  build.weaponId = 15301
  scene.aura = 'electro_charged'
  close(run().sum('burst'), .12)
  scene.aura = 'cryo'
  close(run().sum('burst'), 0)
})

test('Diluc can compare a shielded set, independent frost procs and the saved panel switch', () => {
  const { run, scene, build } = setup('10000016', 12411, '15015')
  const idle = run()
  close(idle.rules.hits[0]!.terms[0]!.ratio, .8)
  scene.aura = 'frozen'
  const shielded = run({ shield: 1 })
  const [frost] = shielded.rules.hits
  assert.ok(frost?.noReaction && frost.kind === 'extra' && frost.element === 'physical')
  close(frost.terms[0]!.ratio, 2)
  close(shielded.sum('normal'), .4)
  close(shielded.sum('extra'), 0)
  for (const piece of build.artifacts) piece.set = 'noblesse'
  build.panelConditions = { noblesse: 1 }
  close(run().panel.atk, idle.base.atk * 1.2)
  close(run({ 'artifact.noblesse.active': 0 }).panel.atk, idle.base.atk)
  close(run().sum('burst'), .2)
})

test('offensive procs are separate from their triggering hits and Clam ignores ordinary modifiers', () => {
  const { run, build } = setup('10000060', 15432, '15022')
  const gear = run({ 'artifact.15022.heal': 40000 })
  const bubble = gear.rules.hits.find(hit => hit.id === 'artifact.15022')
  assert.ok(bubble?.ignoreDefense && bubble.ignoreBonus && bubble.noCrit && bubble.noReaction)
  assert.deepEqual(bubble.terms, [{ stat: 'flat', ratio: 27000 }])
  assert.deepEqual(gear.rules.hits.find(hit => hit.id === 'weapon.15432')!.terms, [{ stat: 'hp', ratio: .4 }])
  build.weaponId = 15501
  assert.deepEqual(run().rules.hits[0]!.terms, [{ stat: 'atk', ratio: 1.25 }])
  const pike = setup('10000046', 13403)
  assert.equal(pike.run().rules.hits.length, 0)
  const active = pike.run({ 'weapon.13403.energy': 1 })
  close(active.sum('normal', 'flat'), 0)
  close(active.rules.hits[0]!.terms[0]!.ratio, .2)
})

test('two-piece pairs apply independently, four-piece restrictions check the weapon and reaction family', () => {
  const { run, build } = setup('10000060', 15402, 'gladiator')
  close(run().sum('normal'), 0)
  for (const piece of build.artifacts.slice(0, 2)) piece.set = 'noblesse'
  for (const piece of build.artifacts.slice(2, 4)) piece.set = '15032'
  close(run().sum('skill'), .44)
  close(run().sum('burst'), .44)
  const flower = setup('10000073', 14520, '15028').run({
    'artifact.15028.layers': 4, 'weapon.14520.north': 1, 'weapon.14520.moon': 1,
  })
  close(flower.rules.reactionBonus!.bloom!, 2)
  close(flower.rules.reactionBonus!.burgeon!, 1.6)
  close(flower.rules.reactionBonus!.hyperbloom!, 1.6)
  assert.equal(flower.rules.reactionBonus!.burning, undefined)
})

test('全角色通用武器和圣遗物开关都有简短效果说明，包含开启后才出现的条件', () => {
  const seen = new Set<string>()
  for (const { key } of loadoutCharacters) {
    const profile = loadoutProfile(key, 'calculator')
    if (profile.avatarKey === 'ganyu') continue
    const build = newLoadout(profile)
    function check() {
      const scene = createScene({ a: build, partyElements: ['水', '雷', '火'], partyTraits: { moon: 2 } })
      scene.fullBuffs = true
      scene.values['actor.burstElement'] = 4
      for (let step = 0; step < 2; step++) {
        const { rules } = equipmentRules(profile, build, scene)
        for (const c of rules.controls) {
          if (c.group !== 'weapon' && c.group !== 'artifact') continue
          scene.values[c.key] = c.max
          if (c.choices || c.max !== 1 || c.min) continue
          assert.ok(c.hint?.trim() && c.hint !== c.label, key + ' · ' + c.key + ' · ' + c.label)
          seen.add(c.key)
        }
      }
    }
    for (const weapon of profile.weapons) {
      build.weaponId = weapon.id
      build.weaponAscension = weapon.maxAscension
      build.weaponLevel = weapon.rarity <= 2 ? 70 : 90
      check()
    }
    for (const set of sets.filter(s => s.four && s.slots.length >= 4)) {
      for (const piece of build.artifacts.slice(0, 4)) piece.set = set.id
      check()
    }
  }
  for (const key of [
    'weapon.11517.empty', 'weapon.13501.low', 'artifact.15025.hit', 'artifact.15040.burst',
    'weapon.15302.weak', 'weapon.11521.hit', 'weapon.14523.hex', 'weapon.12514.night', 'weapon.15514.swirl',
    'artifact.15044.witch', 'artifact.15045.witch', 'artifact.15045.hex',
  ]) {
    assert.ok(seen.has(key), key)
  }
})

test('all weapon controls stay independent of actual teammate slots across the roster', () => {
  const weapons = new Set<number>(), adjustable = new Set<number>()
  for (const { key } of loadoutCharacters) {
    const profile = loadoutProfile(key, 'calculator')
    if (profile.avatarKey === 'ganyu') continue // Dedicated bow tests cover this engine.
    const build = newLoadout(profile)
    for (const weapon of profile.weapons) {
      build.weaponId = weapon.id
      build.weaponAscension = weapon.maxAscension
      build.weaponLevel = weapon.rarity <= 2 ? 70 : 90
      weapons.add(weapon.id)
      const solo = createScene({ a: build, teamEnabled: false })
      const team = createScene({ a: build, partyElements: [profile.character.element, '水', '冰'],
        partyTraits: { moon: 2, energy: 270, liyue: 3, natlan: 1 } })
      const fields = (scene: typeof solo) => equipmentRules(profile, build, scene).rules.controls.filter(c => c.group === 'weapon')
      const initial = fields(solo)
      assert.deepEqual(fields(team), initial, key + '/' + weapon.name)
      for (const c of initial) {
        if (c.manual) adjustable.add(weapon.id)
        solo.values[c.key] = team.values[c.key] = c.max
      }
      assert.deepEqual(fields(team), fields(solo), key + '/' + weapon.name)
    }
  }
  assert.equal(weapons.size, 259)
  assert.equal(adjustable.size, 18)
})

test('every compatible weapon and refinement produces finite panels and unique controls', () => {
  let combinations = 0
  for (const { key } of loadoutCharacters) {
    const profile = loadoutProfile(key)
    const build = newLoadout(profile)
    const scene = createScene({ partyElements: ['岩', '雷', '火'] })
    for (const weapon of profile.weapons) {
      build.weaponId = weapon.id
      build.weaponAscension = weapon.maxAscension
      build.weaponLevel = weapon.rarity <= 2 ? 70 : 90
      for (let r = 1; r <= weapon.maxRefinement; r++) {
        build.refinement = r
        const { panel, rules } = equipmentRules(profile, build, scene)
        assert.ok(Object.values(panel).every(Number.isFinite), key + '/' + weapon.name + '/' + r)
        assert.equal(new Set(rules.controls.map(c => c.key)).size, rules.controls.length)
        combinations++
      }
    }
  }
  assert.equal(combinations, 34803)
})

test('every non-Ganyu character and weapon evaluates with active equipment, rotating all legal set types', () => {
  const procs = new Set<string>()
  let count = 0
  for (const { key } of loadoutCharacters) {
    const profile = loadoutProfile(key, 'calculator')
    if (profile.avatarKey === 'ganyu') continue
    const build = newLoadout(profile)
    for (const weapon of profile.weapons) {
      build.weaponId = weapon.id
      build.refinement = weapon.maxRefinement
      build.weaponAscension = weapon.maxAscension
      build.weaponLevel = weapon.rarity <= 2 ? 70 : 90
      const set = sets[count++ % sets.length]!
      for (const [i, piece] of build.artifacts.entries()) {
        piece.set = (set.one ? i === 4 : i < 4) ? set.id : 'none'
      }
      const scene = createScene({ partyElements: ['雷', '火', '冰'] })
      // A first choice may expose further conditions such as stack counts.
      for (let step = 0; step < 2; step++) {
        const { rules } = equipmentRules(profile, build, scene)
        for (const control of rules.controls) scene.values[control.key] = control.max
      }
      const report = evaluate(profile, build, scene)
      const { panel, rows, controls } = report
      const { fixed, fields, totals } = weaponLayout(weapon, report)
      for (const [label, value] of [...fixed, ...fields.flatMap(f => f.benefits), ...totals]) {
        assert.ok(label && /^[+-]?[\d,]+(?:\.\d+)?%?$/.test(value), key + '/' + weapon.name + '/' + label + value)
      }
      assert.ok(Object.values(panel).every(Number.isFinite), key + '/' + set.id)
      assert.equal(new Set(controls.map(c => c.key)).size, controls.length)
      for (const row of rows) {
        assert.ok(Number.isFinite(row.expected), key + '/' + set.id + '/' + row.id)
        if (row.id.startsWith('weapon.')) procs.add(row.id)
      }
    }
  }
  assert.equal(procs.size, 31)
})
