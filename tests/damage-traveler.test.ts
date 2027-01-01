import assert from 'node:assert/strict'
import { test } from 'node:test'
import { loadoutProfile, newLoadout } from '../app/calculator/loadout.ts'
import { traveler } from '../app/calculator/damage/config/characters/traveler.ts'
import { characterConfigs } from '../app/calculator/damage/config/characters/index.ts'
import { evaluate } from '../app/calculator/damage/evaluate.ts'
import { breakdownTrace } from '../app/calculator/damage/breakdown.ts'
import { createScene } from '../app/calculator/damage/scene.ts'
import type { Panel } from '../app/calculator/damage/contract.ts'

function close(a: number, b: number) {
  assert.ok(Math.abs(a - b) < 1e-6, a + ' ≠ ' + b)
}

function run(key: string, actor: Record<string, number> = {}, substats: Partial<Panel> = {}, unlocked = true) {
  const profile = loadoutProfile(key, 'calculator')
  const build = { ...newLoadout(profile), constellation: 6, weaponId: 11101, weaponAscension: 4,
    weaponLevel: 70, talents: { normal: 1, skill: 1, burst: 1 } }
  const scene = createScene({ teamEnabled: false, partyTraits: { travelerUnlocked: 1 } })
  scene.values = Object.fromEntries(Object.entries(actor).map(([id, value]) => ['actor.' + id, value]))
  if (!unlocked) scene.values['party.travelerUnlocked'] = 0
  const report = evaluate(profile, build, scene, substats)
  const { rows } = report
  const find = (id: string) => rows.find(h => h.id === id)
  const hit = (id: string) => {
    const row = find(id)
    assert.ok(row, key + ' 缺少 ' + id)
    assert.ok(row.details)
    return { ...row, details: row.details }
  }
  return { ...report, find, hit }
}

test('both travelers have seven distinct talent sheets and reject saved blade controls when the quest is locked', () => {
  assert.equal(Object.keys(traveler).length, 14)
  for (const key of Object.keys(traveler)) {
    const off = run(key, { blade: 1, windBlades: 1 }, {}, false)
    const row = off.hit('normal.7')
    assert.equal(row.element, 'physical')
    close(row.terms[0]!.ratio, key.startsWith('10000005') ? .60716 : .7224)
    assert.equal(row.details.flat, 0)
    assert.ok(!off.controls.some(c => ['actor.blade', 'actor.windBlades'].includes(c.key)))
    assert.ok(!off.controls.some(c => c.key.startsWith('party.visited')))
    const on = run(key, { blade: 1, windBlades: 1 })
    assert.equal(on.controls.filter(c => c.key.startsWith('party.visited')).length, 6)
    assert.equal(on.hit('normal.7').element, characterConfigs[key]!.element)
    assert.ok(on.hit('normal.7').details.flat > 0)
  }
})

for (const id of ['10000005-', '10000007-']) {
  test(id + '风 · 剑风与龙卷转化互相独立，六命只降低风和对应转化元素抗性', () => {
    const r = run(id + '风', { windBlades: 1, gust: 1, burstElement: 1 })
    close(r.hit('burst.1').details.shred, .2)
    close(r.hit('normal.wind.pyro').details.shred, .2)
    close(r.hit('normal.wind.hydro').details.shred, 0)
    close(r.hit('normal.6').details.flat, r.panel.atk * .6)
    for (const el of ['pyro', 'hydro']) {
      const wind = r.hit('normal.wind.' + el)
      assert.deepEqual([wind.element, wind.kind, wind.count], [el, 'charged', 1])
      close(wind.details.raw, r.panel.atk * .5)
    }
    assert.equal(r.hit('burst.absorb').element, 'pyro')
    assert.equal(r.hit('burst.absorb').terms[0]!.ratio, .248)
  })

  test(id + '风 · 风涡剑独立转化，切割与爆风按各自倍率附加四分之一', () => {
    const r = run(id + '风', { skillElement: 4, firstCut: 1, burstElement: 2 })
    assert.deepEqual([r.hit('skill.1').count, r.hit('skill.2').count], [1, 1])
    for (let index = 0; index < 4; index++) {
      const extra = r.hit('skill.absorb' + (index + 1))
      assert.deepEqual([extra.element, extra.count], ['cryo', 1])
      close(extra.terms[0]!.ratio, r.hit('skill.' + (index + 1)).terms[0]!.ratio / 4)
    }
    assert.equal(r.hit('burst.absorb').element, 'hydro')
    assert.ok(!run(id + '风', { skillElement: 4, firstCut: 0 }).find('skill.absorb1'))
    assert.ok(!run(id + '风', { firstCut: 1 }).find('skill.absorb4'))
  })

  test(id + '岩 · 二命摧毁爆炸沿用星陨剑倍率，不影响震荡波', () => {
    const r = run(id + '岩', { blade: 1, destroyed: 1 })
    const off = run(id + '岩')
    close(r.hit('normal.7').details.flat, r.panel.atk * 1.2)
    close(r.hit('skill.explosion').nonCrit, r.hit('skill.1').nonCrit)
    assert.equal(off.find('skill.explosion'), undefined)
    close(r.hit('burst.1').nonCrit, off.hit('burst.1').nonCrit)
  })

  test(id + '雷 · 雷岚追加落雷是重击，威光落雷只翻倍每第三次', () => {
    const r = run(id + '雷', { blade: 1, bolts: 3 })
    const off = run(id + '雷', { bolts: 2 })
    assert.equal(r.hit('normal.thunder').kind, 'charged')
    close(r.hit('normal.thunder').details.raw, 2 * r.panel.atk)
    close(r.hit('burst.1').nonCrit, off.hit('burst.1').nonCrit)
    close(off.hit('burst.strong').nonCrit, r.hit('burst.strong').nonCrit)
    assert.equal(r.hit('burst.2').count, 1)
    assert.equal(r.hit('burst.strong').count, 1)
    close(r.hit('burst.strong').details.plain, 2 * r.hit('burst.2').details.plain)
  })

  test(id + '草 · 莲台按单次重击计，精通分别提高草缘剑与偃草若化', () => {
    const r = run(id + '草', { blade: 1 })
    assert.equal(r.hit('normal.lotus').kind, 'charged')
    assert.equal(r.hit('normal.lotus').count, 1)
    close(r.hit('normal.lotus').details.raw, 1.2 * r.panel.atk)
    const plus = run(id + '草', { blade: 1 }, { em: 100 })
    close(plus.hit('skill.1').details.bonus - r.hit('skill.1').details.bonus, .15)
    close(plus.hit('burst.1').details.bonus - r.hit('burst.1').details.bonus, .1)
  })

  test(id + '水 · 水狱生命阈值与充盈耗血独立，长按加成有上限', () => {
    const high = run(id + '水', { blade: 1, waterHalf: 1, torrent: 1, drain: 6 })
    const low = run(id + '水', { blade: 1, drain: 6 })
    for (const key of ['normal.6', 'normal.7']) {
      close(high.hit(key).details.flat - low.hit(key).details.flat, high.panel.atk)
    }
    close(high.hit('skill.2').details.flat, .45 * 6 * .04 * high.panel.hp)
    assert.equal(low.hit('skill.2').details.flat, 0)
    assert.equal(low.find('skill.1'), undefined)
    const capped = run(id + '水', { torrent: 1, drain: 6 }, { hp: 50000 })
    close(capped.hit('skill.2').details.flat, 5000)
  })

  test(id + '火 · 火噬和夜魂加持独立，六命不增加流火剑暴伤', () => {
    const blade = run(id + '火', { blade: 1 })
    close(blade.hit('normal.7').details.flat, 2 * blade.panel.atk)
    const on = run(id + '火', { nightsoul: 1 })
    const off = run(id + '火')
    for (const key of ['normal.1', 'normal.6', 'normal.10']) {
      assert.equal(on.hit(key).element, 'pyro')
      close(on.hit(key).details.cd - off.hit(key).details.cd, .4)
    }
    close(on.hit('skill.1').details.cd, off.hit('skill.1').details.cd)
  })

  test(id + '冰 · 冰凝只加两层寒辉，满八层仍展示单次投矛', () => {
    const r = run(id + '冰', { blade: 1, frost: 5 })
    close(r.hit('normal.7').details.flat, 1.4 * r.panel.atk)
    assert.equal(r.hit('burst.1').count, 1)
    close(r.hit('burst.1').details.raw, (.55131 + .027565 * 7) * r.panel.atk)
    const full = run(id + '冰', { blade: 1, frost: 6 })
    assert.equal(full.hit('burst.1').count, 1)
    close(full.hit('burst.1').details.raw, (.55131 + .027565 * 8) * full.panel.atk)
    const star = run(id + '冰', { blade: 1, frost: 6, radiance: 1, crystal: 1 })
    close(star.hit('normal.1').details.flat, .8 * star.panel.atk)
    assert.equal(star.find('burst.1'), undefined)
    const javelin = star.hit('burst.starSuperconduct')
    assert.equal(javelin.count, 1)
    close(javelin.terms[0]!.ratio, .36754 + 8 * .018377)
    close(star.hit('normal.starSuperconduct6').terms[0]!.ratio, .559 + 1.4)
    assert.equal(star.find('normal.6'), undefined)
    const swirl = run(id + '冰', { blade: 1, frost: 6, radiance: 2, crystal: 1 })
    close(swirl.hit('burst.starSwirl').terms[0]!.ratio, .55131 + 8 * .027565)
    assert.equal(swirl.hit('normal.1').element, 'physical')
  })
}

test('Stellar-Conduct stacks affect the correct damage buckets and their source is visible in the breakdown', () => {
  for (const [polestar, coefficient, cryo] of [[0, 1, .2], [1, 1.45, .29], [12, 2, .4]] as const) {
    const r = run('10000005-冰', { radiance: 1, polestar, frost: 8 })
    const row = r.hit('burst.starSuperconduct')
    const { atk, em, cr, cd } = r.panel
    const raw = (.36754 + .018377 * 8) * atk * coefficient * (1 + Math.min(.07, atk * .000035))
      * (1 + 6 * em / (2000 + em))
    close(row.details.raw, raw)
    close(row.details.bonus, 0)
    close(row.details.defense, 1)
    close(row.nonCrit, raw * .9)
    close(row.expected, raw * .9 * (1 + cr * cd))
    close(r.hit('skill.1').details.bonus, cryo)
    close(r.hit('normal.1').details.shred, .4)
    const trace = breakdownTrace(row, r, undefined, r.rows, false)
    const lines = trace.sides[0]!.groups.base!.lines
    assert.equal(lines['星超导系数'], '×' + coefficient)
    assert.equal(lines['冰雷附着次数'], String(polestar))
  }
})

test('Polestar field and a saved Superconduct toggle never stack or create an extra ordinary reaction', () => {
  const profile = loadoutProfile('10000007-冰', 'calculator')
  const build = { ...newLoadout(profile), weaponId: 11101, weaponAscension: 4, weaponLevel: 70 }
  for (const piece of build.artifacts) piece.set = '15046'
  const scene = createScene()
  scene.aura = 'electro'
  scene.values = { 'actor.radiance': 1, 'actor.polestar': 12, superconduct: 1 }
  const r = evaluate(profile, build, scene)
  const details = (id: string) => r.rows.find(h => h.id === id)!.details!
  close(details('normal.1').shred, .4)
  close(details('burst.starSuperconduct').cr, r.panel.cr + .16)
  close(details('burst.starSuperconduct').stellar!.scaling, 1 + 6 * r.panel.em / (2000 + r.panel.em) + .4)
  assert.equal(details('skill.1').reaction, undefined)
  assert.ok(!r.controls.some(c => c.key === 'superconduct'))
})
