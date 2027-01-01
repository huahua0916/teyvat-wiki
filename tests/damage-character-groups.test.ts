import assert from 'node:assert/strict'
import test from 'node:test'
import { loadoutCharacters, loadoutProfile, newLoadout } from '../app/calculator/loadout.ts'
import { actorBenefit, actorHint } from '../app/calculator/damage/actor-hints.ts'
import { conditionList } from '../app/calculator/damage/condition-list.ts'
import { characterGroups } from '../app/calculator/damage/config/character-groups.ts'
import { characterConfigs } from '../app/calculator/damage/config/characters/index.ts'
import { evaluateForms } from '../app/calculator/damage/forms.ts'
import { createScene } from '../app/calculator/damage/scene.ts'
import { rosterSession } from '../app/calculator/damage/single.js'

function setup(key: string, constellation: number, values: Record<string, number> = {}) {
  const profile = loadoutProfile(key, 'calculator')
  const build = { ...newLoadout(profile), constellation }
  const scene = createScene({
    a: build, partyElements: key === '10000070' ? ['草', '水', '草'] : ['雷', '水', '冰'],
    partyTraits: { witch: 1, witchAlly: 1 },
  })
  scene.values = values
  return { profile, build, scene, report: evaluateForms(profile, build, scene) }
}

test('角色和队伍分组只引用同一栏的有效条件，显隐与提示跟随命座和主项', () => {
  for (const { key, name } of loadoutCharacters) {
    const links = characterGroups(key)
    if (characterConfigs[key]?.rules.some(r => r.control?.key === 'actor.polestar')) {
      assert.equal(links['actor.polestar']?.label, '冰雷附着次数', name)
    }
    const pending = new Set(Object.keys(links))
    if (!pending.size) continue
    for (let rank = 0; rank <= 6; rank++) {
      if (key === '10000062' && rank) continue
      const { report, profile, build, scene } = setup(key, rank, {
        'actor.soul': 32, 'actor.skillElement': 1, 'actor.stellar': 1,
        'actor.polarField': 1, 'actor.radiance': 1, 'party.gather': 1,
      })
      const fields = new Map(report.controls.map(c => [c.key, c]))
      const hidden = new Map<string, Set<string>>()
      for (const [child, link] of Object.entries(links)) {
        const parent = fields.get(link.parent)
        const field = fields.get(child)
        if (!field || !parent) continue
        pending.delete(child)
        assert.equal(field.group, parent.group, name + ' ' + child)
        if (!hidden.has(link.parent)) {
          const autoFull = link.parent === 'actor.perfect'
          const values = { ...scene.values, [link.parent]: Number(autoFull) }
          const off = evaluateForms(profile, build, { ...scene, values })
          hidden.set(link.parent, new Set(off.controls.map(c => c.key)))
        }
        assert.ok(!hidden.get(link.parent)!.has(child), name + ' ' + rank + ' 命 · ' + child)
        if (child === 'actor.polestar') {
          assert.match(parent.hint!, /物抗降低 40%|降低敌人物抗 40%/, name)
          assert.doesNotMatch(field.hint!, /物抗/, name)
          assert.match(field.hint!, /前 4 秒/, name)
        }
        const seen = new Set([child])
        for (let id = link.parent; links[id]; id = links[id]!.parent) {
          assert.ok(!seen.has(id), name + ' 循环从属关系 ' + child)
          seen.add(id)
        }
        const text = [link.label ?? field.label, link.hint ?? actorHint(field, report) ?? field.hint].join(' ')
        for (const [, n] of text.matchAll(/([一二三四五六])命/g)) {
          assert.ok('零一二三四五六'.indexOf(n!) <= rank, name + ' ' + text)
        }
      }
    }
    assert.deepEqual([...pending], [], name + ' 未匹配到父子条件')
  }
})

test('主条件关闭时不带出隐藏参数，切回后恢复上次输入，包括反向开关和六命并列攻击', () => {
  const cases = [
    [24, 6, 'perfect', 0, 'counter', 1],
    [24, 6, 'stellar', 1, 'polestar', 7],
    [26, 0, 'mask', 1, 'evil', 2],
    [52, 1, 'party.gather', 1, 'party.otherEnergy', 130],
    [60, 0, 'dice', 1, 'diceTime', 8],
    [62, 0, 'coil', 4, 'rush', 3],
    [63, 0, 'quill', 2, 'quillActive', 0],
    [76, 6, 'prayer', 1, 'wisdom', 0],
    [80, 0, 'wind', 1, 'detect', 3],
    [81, 6, 'dome', 1, 'craft', 2],
    [132, 2, 'hunt', 1, 'huntHits', 4],
    [149, 0, 'medal', 1, 'sealed', 2],
  ] as const
  for (const [id, rank, parentName, on, childName, value] of cases) {
    const key = String(10000000 + id)
    const parent = parentName.includes('.') ? parentName : 'actor.' + parentName
    const child = childName.includes('.') ? childName : 'actor.' + childName
    const { profile, build, scene } = setup(key, rank, { [parent]: on })
    const session = rosterSession(profile)
    const start = session.createConfig(build, scene)
    const edited = session.updateConfig(start, 'equipment', child, value, build)
    const hidden = session.updateConfig(edited, 'equipment', parent, Number(!on), build)
    const restored = session.updateConfig(hidden, 'equipment', parent, on, build)
    const title = profile.character.name + ' ' + child
    assert.equal(characterGroups(key)[child]?.parent, parent, title)
    assert.equal(session.evaluate(edited, build).ev[child], value, title)
    assert.equal(session.evaluate(hidden, build).ev[child], undefined, title)
    assert.equal(session.evaluate(restored, build).ev[child], value, title)
  }
})

test('保留独立条件、手动层数和随当前配置变化的提示', () => {
  for (const rank of [0,6]) {
    const { report } = setup('10000006', rank, { 'actor.entry':1, 'actor.conductive':2 })
    assert.ok(!report.controls.some(c => ['actor.entry','actor.conductive'].includes(c.key)))
    assert.deepEqual(report.rows.filter(r => r.group==='skill').map(r => r.id),
      ['skill.6','skill.1','skill.2','skill.3','skill.4'])
  }
  const beidou = conditionList(setup('10000024', 6, { 'actor.stellar': 1 }).report.controls, characterGroups('10000024'))
  assert.deepEqual(beidou.find(c => c.main.key === 'actor.breaker')?.rows.map(c => c.key),
    ['actor.breaker', 'actor.stellar', 'actor.polestar'])
  const { report } = setup('10000060', 0, { 'actor.interval': 2, 'actor.diceTime': 5 })
  const yelan = characterGroups('10000060')
  assert.ok(!yelan['actor.interval'])
  assert.equal(yelan['actor.diceTime']!.hint, undefined)
  assert.match(actorBenefit(report.controls.find(c => c.key === 'actor.diceTime')!, report), /妙转随心增伤.*18\.5%/)
  assert.ok(!characterGroups('10000063')['actor.quillStacks'])
  assert.ok(!characterGroups('10000073')['party.highestEm'])
  assert.ok(!characterGroups('10000136')['actor.beacons'])
  const brunni = setup('10000132', 2).report.controls
  assert.equal(brunni.find(c => c.key === 'actor.huntHits')?.unit, '次')
})

test('极星辉域提示跟随安娜丝塔夏四突破、米提亚二命，不在其他配装上提前出现', () => {
  const { profile, build, scene } = setup('10000149', 0, { 'actor.polestar': 0 })
  const hints = (ascension: number) => {
    const report = evaluateForms(profile, { ...build, level: 60, ascension }, scene)
    const count = report.controls.find(c => c.key === 'actor.polestar')!
    return actorHint(count, report, true)!
  }
  assert.doesNotMatch(hints(3), /未挽的悼亡|额外计/)
  assert.match(hints(4), /未挽的悼亡额外计 1 次/)
  const fieldHint = (rank: number) => setup('10000136', rank).report.controls.find(c => c.key === 'actor.radiance')!.hint!
  assert.doesNotMatch(fieldHint(1), /二命/)
  assert.match(fieldHint(2), /二命.*雷抗和冰抗/)
})

test('同组两个来源的增伤和附加值标明各自来源', () => {
  for (const [key, root, child, first, second] of [
    ['10000026', 'mask', 'evil', '普攻、重击与下落增伤', '天赋增伤'],
    ['10000102', 'waves', 'first', '浪势附加值', '首次撕咬附加值'],
  ] as const) {
    const { report } = setup(key, 1, {})
    const title = (id: string) => report.controls.find(c => c.key === 'actor.' + id)?.gains?.[0]?.label
    assert.equal(title(root), first)
    assert.equal(title(child), second)
  }
})
