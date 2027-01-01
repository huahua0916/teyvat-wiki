import assert from 'node:assert/strict'
import { test } from 'node:test'
import { loadoutCharacters, loadoutProfile, newLoadout } from '../app/calculator/loadout.ts'
import { createScene } from '../app/calculator/damage/scene.ts'
import { evaluate } from '../app/calculator/damage/evaluate.ts'
import { weaponLayout } from '../app/calculator/damage/weapon-view.ts'
import { weaponConfigs } from '../app/calculator/damage/config/weapons/index.ts'
import { damageSetup } from '../app/calculator/ganyu/damage-report.ts'
import { createConfig, evaluate as evaluateGanyu } from '../app/calculator/ganyu/single-report.js'
import { passiveLayout } from '../app/calculator/ganyu/damage-weapon.js'
import { weaponById } from '../app/calculator/ganyu/combat.js'

function setup(key: string, weapon: number, set = 'none', second = set) {
  const profile = loadoutProfile(key, 'calculator')
  const build = newLoadout(profile)
  build.weaponId = weapon
  build.artifacts.slice(0, 4).forEach((piece, i) => { piece.set = i < 2 ? set : second })
  const scene = createScene({ a: build })
  const run = (values: Record<string,number> = {}) => evaluate(profile, build, { ...scene, values })
  const field = (id: string, values = {}) => run(values).controls.find(c => c.key === id)?.value
  return { build, scene, run, field }
}
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-8, a + ' ≠ ' + b)

test('黑曜秘典两件套可独立触发、切换前后台，混搭不获得四件套暴击率', () => {
  for (const [first, second] of [['15038', 'wanderer'], ['wanderer', '15038']] as const) {
    const { field, run, scene } = setup('10000102', 14516, first, second)
    assert.equal(field('backstage'), 0)
    assert.equal(field('artifact.15038.spent'), undefined)
    assert.equal(field('artifact.15038.night'), 1)
    assert.equal(field('artifact.15038.night', { backstage: 1 }), undefined)
    const mod = (values = {}) => run(values).rows.find(r => r.id === 'skill.1')!.details!.mods
      .find(m => m.name === '黑曜秘典 2件')?.bonus
    assert.equal(mod(), .15)
    assert.equal(mod({ backstage: 1 }), undefined)
    assert.equal(mod({ 'artifact.15038.night': 0 }), undefined)
    scene.fullBuffs = false
    assert.equal(mod(), undefined)
  }
  const other = setup('10000029', 14516, '15038')
  assert.equal(other.field('artifact.15038.night'), undefined)
  assert.equal(other.field('artifact.15038.spent'), undefined)
  assert.equal(other.field('backstage'), undefined)
})

test('黑曜秘典四件按夜魂状态预设，保留独立的已消耗夜魂值选项', () => {
  const { field, run } = setup('10000106', 12514, '15038')
  close(run().panel.cr - run({ 'artifact.15038.spent': 0 }).panel.cr, .4)
  assert.equal(field('artifact.15038.night', { 'actor.armament': 0 }), 0)
  assert.equal(field('artifact.15038.spent', { 'actor.armament': 0 }), 0)
  assert.equal(field('artifact.15038.spent', { 'actor.armament': 0, 'artifact.15038.spent': 1 }), 1)
  const traveler = setup('10000005-火', 11521, '15038')
  traveler.build.constellation = 1
  assert.equal(traveler.field('artifact.15038.night', { 'actor.nightsoul': 0 }), 0)
  assert.equal(setup('10000005-冰', 11521, '15038').field('artifact.15038.night'), undefined)
  const citlali = setup('10000107', 14517, '15038')
  assert.equal(citlali.field('artifact.15038.spent', { 'actor.soul': 20 }), 0)
  assert.equal(citlali.field('artifact.15038.spent', { 'actor.soul': 20, 'actor.white': 1 }), 1)
  assert.equal(citlali.field('artifact.15038.spent', { 'actor.soul': 0 }), 0)
  citlali.build.constellation = 6
  assert.equal(citlali.field('artifact.15038.spent', { 'actor.soul': 0 }), 1)
})

test('烬城按可触发反应和夜魂状态预设，额外加成可独立延续', () => {
  const { field, scene, run } = setup('10000103', 11516, '15037')
  assert.equal(field('artifact.15037.night'), 0)
  scene.aura = 'hydro'
  close(run().panel.hydro - run({ 'actor.skates': 0 }).panel.hydro, .28)
  close(run().panel.hydro - run({ 'artifact.15037.reaction': 0 }).panel.hydro, .40)
  close(run().panel.hydro - run({ 'artifact.15037.reaction': 0, 'artifact.15037.night': 1 }).panel.hydro, .12)
})

test('角色自身消耗生命、生命之契及无能量上限时才预设对应套装增益', () => {
  const xiao = setup('10000026', 13505, '15023')
  assert.equal(xiao.field('artifact.15023.layers'), 4)
  assert.equal(xiao.field('artifact.15023.layers', { 'actor.mask': 0 }), 0)
  for (const [id, w] of [['10000087', 14514], ['10000086', 14513], ['10000084', 15512], ['10000089', 11513]] as const) {
    const { run } = setup(id, w, '15031')
    close(run().panel.cr - run({ 'artifact.15031.layers': 0 }).panel.cr, .36)
  }
  const wrio = setup('10000086', 14513, '15031')
  assert.equal(wrio.field('artifact.15031.layers', { 'actor.sentence': 0 }), 0)
  for (const [id, w] of [['10000096', 13512], ['10000098', 11515]] as const) {
    const { field } = setup(id, w, '15035')
    assert.equal(field('artifact.15035.layers'), 3)
    assert.equal(field('artifact.15035.layers', { 'actor.bond': 0 }), 0)
    assert.equal(field('artifact.15035.layers', { 'artifact.15035.layers': 1 }), 1)
  }
  const skirk = setup('10000114', 11517, '15040')
  assert.equal(skirk.field('artifact.15040.empty'), 1)
  const mod = (values = {}) => skirk.run(values).rows.find(r => r.kind === 'normal')!.details!.mods.find(m => m.name === '深廊终曲 4件')
  assert.equal(mod()?.bonus, .6)
  assert.equal(mod({ 'artifact.15040.burst': 1 }), undefined)
  assert.equal(mod({ 'artifact.15040.empty': 0 }), undefined)
})

test('肇史之遗仅在当前技能能打出冰伤时显示星火开关并给冰伤加暴击', () => {
  const venti = setup('10000022', 15515, '15049')
  const chasca = setup('10000104', 15514, '15049')
  assert.equal(venti.field('artifact.15049.spark'), undefined)
  assert.equal(venti.field('artifact.15049.spark', { 'actor.absorb': 4 }), 1)
  assert.equal(chasca.field('artifact.15049.spark'), undefined)
  chasca.scene.partyElements = ['冰', '水']
  assert.equal(chasca.field('artifact.15049.spark'), 1)
  for (const { element, details } of chasca.run().rows.filter(r => r.details)) {
    assert.equal(details!.mods.find(m => m.name === '肇史之遗 4件')?.cr, element === 'cryo' ? .2 : undefined)
  }
  chasca.scene.teamEnabled = false
  assert.equal(chasca.field('artifact.15049.spark'), undefined)
})

test('全单手剑角色各命座的雾切和裁叶预设与真实普通攻击伤害类型一致', () => {
  for (const { key } of loadoutCharacters.filter(c => c.weaponType === '单手剑')) {
    const { build, run, field } = setup(key, 11509)
    for (let constellation = 0; constellation <= 6; constellation++) {
      build.constellation = constellation
      build.weaponId = 11509
      const report = run()
      const elemental = report.rows.some(row => row.kind === 'normal' && row.element !== 'physical' && !row.split)
      assert.equal(report.controls.find(c => c.key === 'weapon.11509.layers')?.value, elemental ? 3 : 2, key)
      build.weaponId = 11512
      assert.equal(field('weapon.11512.leaf'), Number(elemental), key)
    }
  }
  const bennett = setup('10000032', 11509)
  bennett.build.constellation = 6
  assert.equal(bennett.field('weapon.11509.layers', { 'actor.inspire': 0 }), 2)
  assert.equal(bennett.field('weapon.11509.layers', { backstage: 1 }), 2)
  assert.equal(setup('10000126', 11512).field('weapon.11512.leaf', { 'actor.moonShift': 0 }), 0)
})

test('纺夜天镜限定水草战技，队友月绽放精通独立，柔灯挽歌仅预设可燃烧的角色', () => {
  const catalyst = setup('10000029', 14520)
  assert.equal(catalyst.field('weapon.14520.north'), undefined)
  assert.equal(catalyst.run({ 'weapon.14520.north': 1 }).weaponSource.bonuses.em, undefined)
  assert.equal(catalyst.run({ 'weapon.14520.moon': 1 }).weaponSource.bonuses.em, 60)
  assert.equal(setup('10000102', 14520).field('weapon.14520.north'), undefined)
  const lanYan = setup('10000108', 14520)
  assert.equal(lanYan.field('weapon.14520.north', { 'actor.shieldElement': 2 }), 1)
  lanYan.build.ascension = 0
  lanYan.build.level = 20
  assert.equal(lanYan.field('weapon.14520.north', { 'actor.shieldElement': 2 }), undefined)
  assert.equal(lanYan.run({ 'weapon.14520.north': 1 }).weaponSource.bonuses.em, undefined)
  const emilie = setup('10000099', 13513)
  emilie.scene.aura = 'dendro'
  assert.equal(emilie.field('weapon.13513.layers'), 0)
  emilie.scene.aura = 'pyro'
  assert.equal(emilie.field('weapon.13513.layers'), 2)
  const zhongli = setup('10000030', 13513)
  zhongli.scene.aura = 'burning'
  assert.equal(zhongli.field('weapon.13513.layers'), 0)
})

test('星鹫赤羽适用冰系星扩散角色，冻结底层水激活水附着武器', () => {
  const archer = setup('10000149', 15514)
  assert.equal(archer.field('weapon.15514.swirl'), 0)
  for (let rank = 1; rank <= 5; rank++) {
    archer.build.refinement = rank
    close(archer.run({ 'weapon.15514.swirl': 1 }).weaponSource.bonuses.atkPct!, weaponConfigs[15514]!.ranks[rank-1]!.values[0]! / 100)
  }
  assert.equal(setup('10000060', 15514).field('weapon.15514.swirl'), undefined)
  const huTao = setup('10000046', 13401)
  huTao.scene.aura = 'frozen_hydro'
  assert.equal(huTao.run().weaponSource.damage.target, .2)
  huTao.scene.aura = 'frozen_cryo'
  assert.equal(huTao.run().weaponSource.damage.target, undefined)
})

test('神乐舞对丽莎计入战技与元素增伤，只有能造成星超导的角色显示对应增益', () => {
  for (const [key, stellar] of [['10000006', false], ['10000109', false], ['10000086', true]] as const) {
    const { build, run } = setup(key, 14509)
    for (let rank = 1; rank <= 5; rank++) {
      build.refinement = rank
      const report = run()
      const layout = weaponLayout(report.profile.weaponById.get(14509)!, report)
      const layers = layout.fields.find(f => f.key === 'weapon.14509.layers')!
      assert.doesNotMatch([layout.note, ...report.notes].join(''), /暂未计入|月曜与星烁/)
      assert.equal(layers.value, 3)
      const amount = 9 + rank * 3
      assert.deepEqual(layers.benefits.find(([label]) => label === '全元素伤害'), ['全元素伤害', '+' + amount + '%'])
      assert.deepEqual(layers.benefits.find(([label]) => label === '星超导增伤'), stellar ? ['星超导增伤', '+' + 3 * amount + '%'] : undefined)
      if (key === '10000006') {
        const skill = report.rows.find(r => r.kind === 'skill' && r.details)
        close(skill!.details!.mods.find(m => m.name === '神乐之真意')!.bonus!, 3 * amount / 100)
      }
    }
  }
})

test('神射手之誓仅为瞄准箭增伤并必定暴击，其他重击、附加箭和近战保持原伤害', () => {
  for (const { key } of loadoutCharacters.filter(c => c.weaponType === '弓' && c.id !== '10000037')) {
    const { build, run } = setup(key, 15302)
    const trigger = key === '10000060' ? 'actor.weakspot' : 'weapon.15302.weak'
    for (const constellation of [0, 6]) {
      build.constellation = constellation
      const before = run({ 'actor.stance': 0, [trigger]: 0 })
      const after = run({ 'actor.stance': 0, [trigger]: 1 })
      const hits = after.rows.filter(r => r.details && !r.split)
      assert.ok(hits.filter(h => h.forceCrit).length >= 2, key)
      for (const hit of hits) {
        const original = before.rows.find(h => h.id === hit.id)!
        if (/^(?:(?:满蓄力|一段蓄力)?瞄准射击|隐具魔术箭伤害|花筥箭伤害|贯影箭伤害)$/.test(hit.label)) {
          assert.equal(hit.expected, hit.crit)
          close(hit.details!.mods.find(m => m.name === '神射手之誓')!.bonus!, .24)
        } else {
          assert.equal(hit.expected, original.expected, key + ' ' + hit.id)
        }
      }
    }
  }
  const tartaglia = setup('10000033', 15302)
  const melee = { 'actor.stance': 1, 'weapon.15302.weak': 1 }
  assert.equal(tartaglia.field('weapon.15302.weak', melee), undefined)
  assert.ok(!tartaglia.run(melee).rows.some(r => r.forceCrit))
})

test('霜妖精的报恩区分岩伤与月结晶，其他元素弓手只有常驻防御', () => {
  const archer = setup('10000060', 15516)
  assert.equal(archer.field('weapon.15516.favor'), undefined)
  assert.deepEqual(archer.run({ 'weapon.15516.favor': 1 }).weaponSource.bonuses, { defPct: .16 })
  for (const key of ['10000055', '10000130']) {
    const { run } = setup(key, 15516)
    const report = run()
    const layout = weaponLayout(report.profile.weaponById.get(15516)!, report)
    const favor = layout.fields.find(f => f.key === 'weapon.15516.favor')!
    assert.equal(favor.value, 1)
    close(report.weaponSource.bonuses.geo!, .4)
    assert.equal(favor.benefits.some(([name]) => name === '月结晶增伤'), key === '10000130')
    assert.equal(run({ 'weapon.15516.favor': 0 }).weaponSource.bonuses.geo, undefined)
  }
})

test('甘雨的柔风游弦和霜结的誓金枝保留常驻面板，队友收益随独立开关切换且不改变甘雨伤害', () => {
  for (const [weaponId, stat, amount] of [[15437, '元素充能效率', 20], [15516, '防御力', 16]] as const) {
    const a = { ...newLoadout(loadoutProfile('10000037', 'calculator')), weaponId }
    const now = createConfig(a, damageSetup({ a }))
    const key = weaponId === 15437 ? 'venom' : 'cage'
    now.equipment[key] = 1
    const on = evaluateGanyu(now, a)
    const layout = passiveLayout(weaponById.get(weaponId), 1, now.stacks, on)
    assert.deepEqual(layout.fixed, [[stat, '+' + amount + '%']])
    assert.deepEqual(layout.fields.map((f: {key:string}) => f.key), [key])
    assert.deepEqual(layout.fields[0].options.map((o: {text:string}) => o.text),
      weaponId === 15437 ? ['未生效', '已生效'] : ['否', '是'])
    assert.deepEqual(layout.fields[0].benefits, weaponId === 15437
      ? [['全队星烁增伤', '+24%']] : [['队友岩伤', '+20%'], ['队友月结晶增伤', '+20%']])
    assert.deepEqual(layout.totals, [])
    now.equipment[key] = 0
    const off = evaluateGanyu(now, a)
    const hits = (r: typeof on) => r.r.rows.map(({ id, expected, crit }) => [id, expected, crit])
    assert.deepEqual(hits(on), hits(off))
    assert.deepEqual(on.r.panel, off.r.panel)
    const grants = (r: typeof on) => r.support.filter(s => s.id.startsWith('gear.weapon.')).map(s => s.value)
    assert.deepEqual(grants(on), weaponId === 15437 ? [24] : [20, 20])
    assert.deepEqual(grants(off), weaponId === 15437 ? [0] : [0, 0])
  }
})
