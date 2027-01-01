import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { combatTalents } from '../scripts/lib/combat-talents.mjs'
import catalog from '../app/data/catalog.json' with { type: 'json' }
import legacy from '../app/calculator/data.json' with { type: 'json' }
import { loadoutCharacters, loadoutPanel, loadoutProfile, newLoadout } from '../app/calculator/loadout.ts'
import { basicRules, damageKeys, talentInfo, talentParam } from '../app/calculator/damage/basic.ts'
import { createScene, elementNames } from '../app/calculator/damage/scene.ts'

const slots = ['normal', 'skill', 'burst'] as const

function setup(key: string) {
  const profile = loadoutProfile(key, 'calculator')
  const build = newLoadout(profile)
  build.talents = { normal: 1, skill: 1, burst: 1 }
  const { base, panel } = loadoutPanel(profile, build)
  return { profile, build, base, panel, scene: createScene() }
}

function preview(key: string) {
  const rules = basicRules(setup(key))
  function hit(id: string) {
    const row = rules.hits.find(h => h.id === id)
    assert.ok(row, key + ' 缺少 ' + id)
    return row
  }
  return { ...rules, hit }
}

test('raw tables reproduce the export and every visible talent row has a reviewed classification', async () => {
  const { data, coverage } = await combatTalents(catalog)
  const exported = await readFile(new URL('../app/calculator/damage/talents.json', import.meta.url), 'utf8')
  assert.ok(JSON.stringify(data) + '\n' === exported, '天赋数据与本地图鉴不一致，请重新执行 npm run calculator:data')
  const counts: Record<string, number> = {}
  const rows = coverage as Record<string, Record<string, string[]>>
  for (const actor of Object.values(rows)) {
    for (const slot of slots) {
      for (const category of actor[slot]!) counts[category] = (counts[category] ?? 0) + 1
    }
  }
  assert.deepEqual(counts, {
    direct: 1608, other: 1009, derived: 8, aggregate: 2, conversion: 22, modifier: 59, reaction: 52,
  })
})

test('all 138 profile keys have stable, finite direct hits and three source talents at levels 1–15', () => {
  assert.equal(damageKeys.length, 138)
  assert.deepEqual([...damageKeys].sort(), loadoutCharacters.map(c => c.key).sort())
  let segments = 0
  for (const key of damageKeys) {
    const ctx = setup(key)
    const info = talentInfo(key)
    for (const slot of slots) {
      assert.ok(info[slot].name && info[slot].id > 0)
      assert.match(info[slot].image, /^\/images\//)
    }
    const ids = basicRules(ctx).hits.map(hit => hit.id)
    segments += ids.length
    assert.ok(ids.length && new Set(ids).size === ids.length, key)
    for (let level = 1; level <= 15; level++) {
      ctx.build.talents = { normal: level, skill: level, burst: level }
      const { hits } = basicRules(ctx)
      assert.deepEqual(hits.map(h => h.id), ids)
      for (const hit of hits) {
        assert.ok(Object.hasOwn(elementNames, hit.element))
        assert.ok(hit.terms.length > 0 && hit.terms.every(t => Number.isFinite(t.ratio) && t.ratio > 0))
        assert.ok(!('count' in hit || 'maxCount' in hit))
        assert.ok(hit.id.startsWith(hit.group + '.'))
      }
    }
  }
  assert.equal(segments, 1873)
})

test('beacon consumption uses Stellar-Conduct, while the unsealing attack uses skill damage bonuses',()=>{
  const core = preview('10000136')
  assert.deepEqual(core.hits.filter(h=>h.group==='skill').map(h=>h.id),['skill.1','skill.2','skill.3'])
  assert.match(core.notes.join(''), /稳态炉心消耗递变信标伤害、稳态炉心引爆伤害/)
  const unsealed = preview('10000149').hit('burst.9')
  assert.equal(unsealed.kind,'skill')
  assert.equal(unsealed.talentRepeat,5)
})

test('Ganyu raw curves retain full precision and enhancements use their actual parameter numbers', () => {
  const originals = [legacy.talents.combat1, legacy.talents.combat2, legacy.talents.combat3]
  slots.forEach((slot, i) => {
    for (const [name, values] of Object.entries(originals[i]!)) {
      const param = Number(name.slice(5))
      values.forEach((value: number, j: number) => assert.equal(talentParam('10000037', slot, param, j + 1), value))
    }
  })
  const qiqi = preview('10000035')
  assert.equal(qiqi.hit('skill.9').label, '寒病鬼差协同攻击伤害')
  assert.equal(talentParam('10000035', 'skill', 9, 10), .432)
  assert.equal(talentParam('10000058', 'burst', 2, 10), 6.008688)
  assert.equal(talentInfo('10000002').burst.name, '神里流·霜灭')
})

test('twins use distinct skill depots and charged attack curves in every element', () => {
  for (const element of '风岩雷草水火冰') {
    const aether = '10000005-' + element
    const lumine = '10000007-' + element
    assert.equal(talentParam(aether, 'normal', 7, 1), .60716)
    assert.equal(talentParam(lumine, 'normal', 7, 1), .7224)
    assert.notEqual(talentInfo(aether).normal.id, talentInfo(lumine).normal.id)
    assert.equal(preview(aether).hit('normal.6').sequence, preview(aether).hit('normal.7').sequence)
  }
  assert.equal(talentInfo('10000005-风').skill.id, 10067)
  for (const key of ['10000005', '10000007-无', 'ganyu', 'toString']) assert.throws(() => talentInfo(key), RangeError)
  for (const level of [0, 1.5, 16, NaN]) assert.throws(() => talentParam('10000037', 'skill', 2, level), RangeError)
  assert.throws(() => talentParam('10000037', 'skill', 99, 1), RangeError)
})

test('mixed scaling adds stats for one hit, distinct alternatives never sum', () => {
  assert.deepEqual(preview('10000034').hit('skill.6').terms, [{ stat: 'def', ratio: 1.2 }])
  assert.deepEqual(preview('10000073').hit('skill.3').terms, [{ stat: 'atk', ratio: 1.032 }, { stat: 'em', ratio: 2.064 }])
  assert.deepEqual(preview('10000079').hit('burst.1').terms, [{ stat: 'atk', ratio: .987 }, { stat: 'hp', ratio: .01692 }])
  assert.deepEqual(preview('10000094').hit('skill.1').terms, [{ stat: 'atk', ratio: .8208 }, { stat: 'def', ratio: 1.026 }])
  const mirror = preview('10000078').hit('skill.8')
  assert.deepEqual(mirror.terms, [{ stat: 'atk', ratio: .672 }, { stat: 'em', ratio: 1.344 }])
  assert.equal(mirror.talentRepeat, 3)
  assert.equal(preview('10000060').hit('normal.4').talentRepeat, 2)
  const nilou = preview('10000070')
  assert.deepEqual(nilou.hit('skill.6').terms, [{ stat: 'hp', ratio: .045525 }])
  assert.deepEqual(nilou.hit('skill.2').terms, [{ stat: 'hp', ratio: .032619 }])
  assert.equal(nilou.hit('skill.6').sequence, undefined)
  assert.equal(nilou.hit('skill.2').sequence, undefined)
})

test('hit elements and damage buckets are independent of the level source', () => {
  const freminet = preview('10000085')
  assert.equal(freminet.hit('skill.5').element, 'cryo')
  assert.equal(freminet.hit('skill.6').element, 'physical')
  assert.ok(freminet.hit('skill.5').sequence)
  assert.equal(freminet.hit('skill.5').sequence, freminet.hit('skill.6').sequence)
  assert.equal(preview('10000052').hit('burst.5').kind, 'burst')
  assert.equal(preview('10000111').hit('burst.5').kind, 'plunge')
  const gaming = setup('10000092')
  gaming.build.talents = { normal: 2, skill: 6, burst: 10 }
  const plunge = basicRules(gaming).hits.find(h => h.id === 'skill.1')!
  assert.equal(plunge.kind, 'plunge')
  assert.equal(plunge.element, 'pyro')
  assert.equal(plunge.terms[0]!.ratio, talentParam('10000092', 'skill', 1, 6))
})

test('only the archive supplies repeat annotations and explicit total ratios', () => {
  for (const [key,id] of [
    ['10000021','burst.1'], ['10000039','skill.1'], ['10000065','burst.1'],
    ['10000078','burst.1'], ['10000005-冰','burst.1'], ['10000007-冰','burst.1'],
    ['10000002','burst.1'], ['10000104','skill.3'],
  ] as const) assert.equal(preview(key).hit(id).talentRepeat, undefined, key)
  for (const [key,n] of [['10000021',4],['10000065',2],['10000065',3]] as const) {
    const total = preview(key).hit('burst.'+n)
    assert.ok(total.talentTotal)
    assert.equal(total.terms[0]!.ratio,talentParam(key,'burst',n,1))
  }
  assert.deepEqual(preview('10000065').hit('burst.1').terms, [{ stat: 'hp', ratio: .036048 }])
})

test('heals, shield strength, special reactions and derived multipliers are never independent attacks', () => {
  for (const key of ['10000014', '10000026', '10000073', '10000080']) {
    assert.equal(preview(key).hits.some(h => h.group === 'burst'), false)
  }
  assert.deepEqual(preview('10000034').hits.filter(h => h.group === 'skill').map(h => h.id), ['skill.6'])
  assert.deepEqual(preview('10000021').hits.filter(h => h.group === 'burst').map(h => h.id), ['burst.1', 'burst.4'])
  const yoimiya = preview('10000049')
  assert.ok(!yoimiya.hits.some(h => h.group === 'skill'))
  assert.match(yoimiya.notes.join(''), /炽焰箭伤害/)
  const danika = preview('10000147')
  assert.deepEqual(danika.hits.filter(h => h.group === 'burst').map(h => h.id), ['burst.1', 'burst.3', 'burst.4'])
  assert.equal(danika.hit('burst.3').talentRepeat, undefined)
  assert.match(danika.notes.join(''), /星超导/)
  assert.match(preview('10000149').notes.join(''), /星扩散/)
})
