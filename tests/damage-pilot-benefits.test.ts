import assert from 'node:assert/strict'
import test from 'node:test'
import { loadoutProfile, newLoadout } from '../app/calculator/loadout.ts'
import { actorBenefit, actorBenefitLines, actorHint } from '../app/calculator/damage/actor-hints.ts'
import { ganyuActorBenefit } from '../app/calculator/damage/config/pilots/ganyu.ts'
import type { Panel } from '../app/calculator/damage/contract.ts'
import { evaluateForms } from '../app/calculator/damage/forms.ts'
import { pilotGains } from '../app/calculator/damage/pilot-gains.ts'
import { createScene } from '../app/calculator/damage/scene.ts'

function setup(id: number, constellation = 0) {
  const profile = loadoutProfile(String(10000000 + id), 'calculator')
  const build = { ...newLoadout(profile), constellation }
  const scene = createScene({ a: build })
  function run(values: Record<string, number> = {}, substats?: Partial<Panel>) {
    const report = evaluateForms(profile, build, { ...scene, values }, substats)
    const field = (name: string) => report.controls.find(c => c.key === (name.startsWith('party.') ? name : 'actor.' + name))!
    return {
      report, field, gains: (name: string) => pilotGains(field(name), report),
      text: (name: string) => actorBenefit(field(name), report),
    }
  }
  return { build, scene, run }
}

test('胡桃读取开启时生命和基础攻击力，按当前战技换算封顶所需生命，单人及对比各用自己的面板', () => {
  const { build, run } = setup(46)
  const first = run({ 'actor.castHp': 20500 })
  const gain = first.gains('paramita')[0]!
  assert.equal(gain.value, 20500 * .06256)
  assert.equal(gain.cap, first.report.base.atk * 4)
  assert.match(first.text('paramita'), /战技 Lv\.10.*生命上限 20,500.*6\.256%.*基础攻击力/s)
  const gap = Math.ceil(gain.cap! / .06256 - 20500)
  assert.equal(gain.gap, '还需 ' + gap.toLocaleString('zh-CN') + ' 点生命上限')
  assert.match(first.text('low'), /爆发 Lv\.10 · 攻击力倍率 617\.44%/)
  const cap = run({ 'actor.castHp': 99999 })
  assert.equal(cap.gains('paramita')[0]!.value, gain.cap)
  assert.match(cap.text('paramita'), /已满/)
  assert.doesNotMatch(cap.text('paramita'), /还需/)
  build.talents.skill = 1
  const second = run({ 'actor.castHp': 12000 })
  const comparison = actorBenefitLines(second.field('paramita'), second.report, '配装二 · ').join('\n')
  assert.match(comparison, /配装二 · 战技 Lv\.1 · 生命上限 12,000/)
  assert.doesNotMatch(comparison, /20,500/)
  assert.equal(run({ 'actor.paramita': 0 }).text('paramita'), '')
})

test('诺艾尔六命额外转化只计一次，爆发施放伤害使用转化前攻击力', () => {
  const active = setup(34, 6).run({ 'actor.castDef': 2000 })
  const base = setup(34, 0).run({ 'actor.castDef': 2000 })
  assert.equal(active.gains('sweeping')[0]!.value - base.gains('sweeping')[0]!.value, 1000)
  assert.match(active.text('sweeping'), /爆发 Lv\.10.*防御力 2,000.*122%/s)
  assert.match(active.field('sweeping').hint!, /不影响施放时的两段伤害.*六命/)
  assert.doesNotMatch(base.field('sweeping').hint!, /六命/)
})

test('万叶显示实际用于扩散的精通，六命、二命与元素转化的收益互不代替', () => {
  const { build, run } = setup(47, 6)
  build.weaponId = 11511
  const r = run({ 'actor.skillElement': 1, 'actor.burstElement': 2, 'actor.swirl.pyro': 1,
    'actor.swirl.hydro': 1, 'actor.swirlEm.hydro': 450, 'weapon.11511.layers': 3 })
  assert.equal(r.gains('swirl.pyro')[0]!.value, (r.report.panel.em - r.report.convertedEm!) * .0004)
  assert.equal(r.gains('swirl.hydro')[0]!.value, 450 * .0004)
  assert.match(r.text('swirl.hydro'), /有效精通 450.*水伤 \+18%/)
  assert.equal(r.gains('crimson')[0]!.value, r.report.panel.em * .002)
  assert.equal(r.gains('field')[0]!.value, 200)
  assert.match(r.text('skillElement'), /火元素附伤.*200%/)
  assert.match(r.text('burstElement'), /爆发 Lv\.10.*水元素附伤/)
})

test('纳西妲用转化前队内最高精通计算领域加成，用结算精通计算灭净三业', () => {
  const { scene, run } = setup(73, 4)
  scene.partyElements = ['水', '火', '']
  const r = run({ 'party.highestEm': 800, 'actor.marks': 2 })
  assert.equal(r.gains('palace')[0]!.value, 200)
  assert.match(r.text('palace'), /队友最高精通 800.*25%/)
  assert.match(r.text('palace'), /队内最高精通还差 200 点/)
  assert.match(r.text('marks'), /精通 \+120 \/ 160/)
  assert.match(r.text('marks'), /还需 2 名标记目标/)
  assert.equal(r.gains('marks').find(g => g.stat === 'bonus')!.value, (r.report.panel.em - 200) * .001)
  assert.equal(r.gains('marks').find(g => g.stat === 'cr')!.value, (r.report.panel.em - 200) * .0003)
  const full = run({ 'party.highestEm': 1200 }, { em: 1000 })
  assert.equal(full.gains('palace')[0]!.value, 250)
  assert.doesNotMatch(full.text('marks'), /还需/)
  assert.equal(run({ 'actor.marks': 0 }).text('marks'), '')
  assert.ok(!run({ backstage: 1 }).gains('palace').some(g => g.stat === 'em'))
})

test('夜兰按当前秒数计算一次增伤，旧的协同间隔不影响单次试算', () => {
  const { run } = setup(60, 4)
  const first = run({ 'actor.diceTime': 0, 'actor.lifeline': 2 })
  assert.equal(first.gains('diceTime')[0]!.value, .01)
  assert.equal(first.gains('lifeline')[0]!.gap, '还需 2 个标记')
  const pair = run({ 'actor.interval': 2, 'actor.diceTime': 5 })
  assert.deepEqual(pair.gains('diceTime').map(g => +g.value.toFixed(3)), [.185])
  assert.match(pair.text('diceTime'), /还需 9 秒/)
  assert.doesNotMatch(actorHint(pair.field('diceTime'), pair.report, true)!, /18\.5%|22%/)
  assert.ok(!run({ 'actor.dice': 0 }).field('diceTime'))
})

test('迪卢克二命使用基础攻击力，四命两段分别生效，六命只控制本次普攻强化', () => {
  const r = setup(16, 6).run({ 'actor.embers': 2, 'actor.timed2': 0, 'actor.timed3': 1, 'actor.blade': 1 })
  assert.equal(r.gains('embers')[0]!.value, r.report.base.atk * .2)
  assert.equal(r.gains('embers')[0]!.gap, '还需 1 层')
  assert.equal(r.text('timed2'), '')
  assert.equal(r.gains('timed3')[0]!.value, .4)
  assert.deepEqual(r.gains('blade').map(g => g.value), [.3])
  assert.match(r.text('blade'), /本次普攻增伤/)
  assert.equal(r.field('blade').max, 1)
})

test('雷电将军按实际消耗与天赋等级换算，手填及队伍估算的倍率一致', () => {
  const { run, scene } = setup(52, 2)
  scene.partyElements = ['雷', '水', '']
  const auto = run({ 'party.gather': 1, 'party.electroEnergy': 50, 'party.otherEnergy': 50, 'party.wishes': 1 })
  const manual = run({ 'actor.resolve': 32 })
  assert.equal(auto.gains('party.gather').find(g => g.stat === 'resolve')!.value, 32)
  assert.deepEqual(auto.gains('party.gather').filter(g => g.stat === 'bonus').map(g => g.value), manual.gains('resolve').map(g => g.value))
  assert.match(auto.text('party.gather'), /还差 28 层愿力/)
  assert.match(auto.text('eye'), /战技 Lv\.10.*90 点.*0\.3%/)
  assert.equal(auto.gains('musou')[0]!.value, .6)
})

test('甘雨按命座和直接命中区分饮露生效范围，西狩列出实际差值和上限', () => {
  const build = { ascension: 6, constellation: 4 }
  assert.match(ganyuActorBenefit('a1', 1, true, build), /霜华矢及绽发暴击率 \+20%/)
  assert.equal(ganyuActorBenefit('a4', 1, true, { ...build, ascension: 3 }), '')
  assert.match(ganyuActorBenefit('c1', 0, true, build), /仅本次绽发.*15%/)
  assert.equal(ganyuActorBenefit('c1', 0, false, build), '')
  assert.equal(ganyuActorBenefit('c4', 5, true, { ...build, constellation: 3 }), '')
  assert.match(ganyuActorBenefit('c4', 3, true, build), /15% \/ 25%（还差 2 层）/)
  assert.match(ganyuActorBenefit('c4', 5, true, build), /25% \/ 25%（已满）/)
})
